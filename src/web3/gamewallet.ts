import { ethers } from "ethers";
import { lt } from "../i18n/logs";
import { ctx } from "./context";
import { passkeyMode, passkeyWallet } from "../sponsored/wallet";

/**
 * VÍ GAME (thay cho "ví phiên" ngẫu nhiên lưu trong localStorage).
 *
 * Khoá của ví game được SINH TỪ CHỮ KÝ của ví chính (MetaMask…) lên một thông điệp cố định:
 *     key = keccak256("lost-island/game-wallet/v1" ‖ signature)
 * → cùng một ví chính luôn ra cùng một ví game, trên mọi trình duyệt / profile / máy, không cần server và không phải lưu khoá ở đâu cả.
 *
 * An toàn:
 *  · Ví game CHỈ trả gas và ký thay các bước kỹ thuật (operator). Tiền cược / tiền thưởng / danh tính vẫn ở ví chính → ví game lộ thì thiệt hại chỉ là vài xu test-ETH.
 *  · Chữ ký (= khoá) chỉ giữ trong bộ nhớ + sessionStorage của tab này, KHÔNG ghi vào localStorage, không gửi đi đâu.
 *  · Thông điệp ghi rõ "chỉ để tạo ví game, không chuyển tiền".
 *  · Ví hợp đồng (Safe, Coinbase Smart Wallet…) ký không cố định → ví game sẽ đổi giữa các lần: ta lưu địa chỉ lần đầu (localStorage) và cảnh báo nếu địa chỉ lệch.
 */
export const RPC = "https://ethereum-sepolia-rpc.publicnode.com";
export const FUND = "0.001";   // ví game trả gas cho MỌI thứ; Sepolia gas rất rẻ (~0.0001–0.0003 ETH / giao dịch) nên 0.001 là đủ (trước đây 0.05 → báo "needs 0.0520 ETH")
export const MIN = ethers.parseEther("0.001");   // ngưỡng "đủ gas" (ví thường). Trước đây 0.008
export const GUEST_MIN = ethers.parseEther("0.0005");   // chế độ khách: faucet cấp 0.002 ETH/lần nên ngưỡng "đủ gas" thấp hơn
export const GUEST_FUND = "0.002";   // phải khớp FAUCET_ETH của scripts/faucet.mjs (nút "+" hiển thị đúng số này)
/** Dưới mức này mới coi là "hết gas thật": ở trên mức này mà nạp (faucet) bị từ chối thì vẫn cho chơi tiếp. */
export const HARD_MIN = ethers.parseEther("0.0004");
const minGas = () => (ctx.guest ? GUEST_MIN : MIN);
export const fundAmount = () => (ctx.guest ? GUEST_FUND : FUND);
export const provider = new ethers.JsonRpcProvider(RPC);

const LEGACY_KEY = "li_session_key";   // ví phiên cũ (khoá ngẫu nhiên) — vẫn rút được tiền còn dư
const kKey = (a: string) => "li_gw2_key_" + a.toLowerCase();
const kAddr = (a: string) => "li_gw2_addr_" + a.toLowerCase();

let wallet: ethers.Wallet | null = null, owner = "";
/** drift = địa chỉ ví game lần này khác lần trước của cùng ví chính (ví ký không cố định). */
export const gwState = { drift: false };
/** Nơi nhận log gas để hiện lên game (chain.ts gắn toast vào). */
export const gasLog: { fn: (m: string) => void } = { fn: (m) => console.info(m) };
/** Claim faucet (khách) / xin ví chính nạp, có log trước và sau. */
async function topUpLogged(run: () => Promise<void>, note: (m: string) => void) {
  note(lt(ctx.guest ? "⛽ Claiming free ETH from the faucet automatically…" : "⛽ Asking your main wallet to top up the game wallet…"));
  try { await run(); } catch (e: any) { note(lt("✗ Top-up failed: {0}", String(e?.shortMessage || e?.message || e))); throw e; }
  note(lt("✓ ETH received by the game wallet"));
}

export const gwMessage = (account: string) => [
  "Lost Island - game wallet", "",
  "Sign ONCE to create / unlock your in-game wallet for this account.",
  "The game wallet signs in-game transactions by itself and holds your TEST-network game assets.",
  "This signature does NOT move any funds from your main wallet.", "",
  "Owner: " + account.toLowerCase(), "Chain: Sepolia (11155111)", "Version: 2",
].join("\n");

const ss = {
  get: (k: string) => { try { return sessionStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { sessionStorage.setItem(k, v); } catch { /* tab riêng tư */ } },
};
const ls = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* bỏ qua */ } },
};

export const gameWallet = () => wallet;
/** Có khoá đã mở khoá sẵn trong tab này cho ví chính `account` (không cần ký lại)? */
export const hasCachedKey = (account: string) => !!ss.get(kKey(account));

/**
 * GAS GỌN + TỰ NẠP CHO VÍ GAME. RPC giữ trước ETH = gasLimit × maxFeePerGas (+ value) rồi mới chạy; giao dịch FHE đặt cứng gasLimit 6–15 triệu và ethers mặc định
 * maxFeePerGas = 2 × baseFee + tip → ví còn ~0.1 ETH vẫn bị "insufficient funds for gas * price + value" khi giá gas Sepolia nhích lên. Ba lớp xử lý:
 *   1) gasLimit: ước lượng gas thật ×1.5 + 150k (chỉ khi thấp hơn mức đặt cứng và mức đó > 2 triệu; ước lượng lỗi → giữ mức cũ; không bao giờ tăng).
 *   2) maxFeePerGas: baseFee × 1.25 + tip thay vì × 2 (đủ cho 1–2 khối tăng giá; tiền gas thật trả vẫn theo giá khối, không đổi).
 *   3) vẫn thiếu: tự xin ví CHÍNH nạp đúng số thiếu (+0.01, 1 popup) rồi gửi lại 1 lần; thiếu quá lớn (> 0.3 ETH) thì báo lỗi kèm số liệu thật, không nạp bừa. Giá gas Sepolia hiện chỉ ~0.001–0.002 gwei, nên số ETH cần giữ trước rất nhỏ; tip bị chặn ≤ baseFee để mức giữ trước không bị đội lên 1 gwei mặc định của ethers.
 */
type FeeSrc = () => Promise<{ base: bigint; tip: bigint } | null>;
const liveFees: FeeSrc = async () => { const [b, f] = await Promise.all([provider.getBlock("latest"), provider.getFeeData()]); return b?.baseFeePerGas != null ? { base: b.baseFeePerGas, tip: f.maxPriorityFeePerGas ?? 1_000_000n } : null; };
const eth3 = (v: bigint) => Number(ethers.formatEther(v)).toPrecision(3);   // số nhỏ vẫn đọc được (fmtEth chỉ 4 chữ số thập phân)
const MIN_MAXFEE = 100_000_000n;   // sàn 0.1 gwei: Sepolia baseFee ~0.001 gwei nhưng có lúc nhảy vọt; giá quá sát baseFee thì giao dịch kẹt mempool vô thời hạn
const MAX_AUTOFUND = ethers.parseEther("0.3"), AUTOFUND_EXTRA = ethers.parseEther("0.001");
let funding: Promise<void> | null = null;
const isFunds = (e: any) => /insufficient funds/i.test(String(e?.shortMessage ?? "") + String(e?.message ?? "") + String(e?.info?.error?.message ?? ""));

export function leanGas(w: ethers.Wallet, fees: FeeSrc = liveFees, fund: (to: string, amount: bigint) => Promise<void> = fundFromMain): ethers.Wallet {
  const rawSend = w.sendTransaction.bind(w);
  // "already known" = nút RPC đã có đúng giao dịch này (bị phát lại) → không phải lỗi: lấy lại giao dịch theo hash rồi chờ như thường.
  const send = async (tx: ethers.TransactionRequest): Promise<ethers.TransactionResponse> => {
    try { return await rawSend(tx); }
    catch (e: any) {
      const raw = e?.payload?.params?.[0];
      if (typeof raw === "string" && /already known/i.test(String(e?.error?.message ?? e?.message))) {
        const hash = ethers.keccak256(raw);
        for (let i = 0; i < 10; i++) { const found = await provider.getTransaction(hash).catch(() => null); if (found) return found; await new Promise((r) => setTimeout(r, 800)); }
      }
      throw e;
    }
  };
  w.sendTransaction = async (tx: ethers.TransactionRequest) => {
    try {
      const cap = tx.gasLimit != null ? BigInt(tx.gasLimit as ethers.BigNumberish) : 0n;
      if (cap > 2_000_000n) {
        const est = await w.estimateGas({ ...tx, gasLimit: undefined }), lim = (est * 15n) / 10n + 150_000n;
        if (lim < cap) { tx = { ...tx, gasLimit: lim }; console.info("[gas] đặt " + lim + " thay vì " + cap + " (ước lượng " + est + ")"); }
      }
    } catch { /* ước lượng lỗi → giữ mức gas cũ, để mạng báo lỗi thật (nếu có) */ }
    try {
      if (tx.maxFeePerGas == null && tx.gasPrice == null) { const f = await fees(); if (f) { const room = f.base > 1_000_000n ? f.base : 1_000_000n, tip = f.tip < room ? f.tip : room; const fl = f.base * 2n > MIN_MAXFEE ? f.base * 2n : MIN_MAXFEE; tx = { ...tx, maxFeePerGas: fl + tip, maxPriorityFeePerGas: tip }; } }
    } catch { /* không lấy được giá → để ethers tự đặt */ }
    try { return await send(tx); }
    catch (e) {
      if (!isFunds(e)) throw e;
      const bal = await provider.getBalance(w.address), lim = tx.gasLimit != null ? BigInt(tx.gasLimit as ethers.BigNumberish) : 0n, mf = tx.maxFeePerGas != null ? BigInt(tx.maxFeePerGas as ethers.BigNumberish) : 0n;
      const need = lim > 0n && mf > 0n ? lim * mf + BigInt((tx.value as ethers.BigNumberish) ?? 0) : bal + ethers.parseEther(FUND);
      gasLog.fn(lt("⚠ Not enough gas fee: game wallet has {0} ETH, needs {1} ETH", eth3(bal), eth3(need)));
      // Số dư vẫn đủ trả giá gas THẬT, chỉ thiếu phần giữ trước → hạ maxFeePerGas vừa với ví và gửi lại, không cần xin thêm ETH (faucet khách chỉ cấp 1 lần / 48h).
      const value = BigInt((tx.value as ethers.BigNumberish) ?? 0);
      // gasLimit CHƯA đặt (vd lượt 10 nước đi của AI): RPC tính trần gas theo số dư ÷ maxFee. maxFee sàn 0.1 gwei cao gấp ~50 lần baseFee Sepolia thật
      // (~0.002 gwei) nên ví 0.0019 ETH cũng bị "insufficient funds" dù cả trận chỉ tốn ~0.0001. → gửi lại với maxFee sát baseFee (×1.5), KHÔNG xin faucet.
      if (lim === 0n && bal > value) {
        const base = (await fees().catch(() => null))?.base;
        if (base != null && (base * 3n) / 2n < mf) {
          const low = (base * 3n) / 2n, oldTip = BigInt((tx.maxPriorityFeePerGas as ethers.BigNumberish) ?? 0), room = low - base;
          gasLog.fn(lt("⚙ Lowering the max fee to fit the balance, resending…"));
          try { return await send({ ...tx, maxFeePerGas: low, maxPriorityFeePerGas: oldTip < room ? oldTip : room }); }
          catch (e1) { if (!isFunds(e1)) throw e1; }
        }
      }
      if (lim > 0n && bal > value) {
        const fit = (bal - value) / lim, base = (await fees().catch(() => null))?.base;
        if (base != null && fit < mf && fit >= (base * 3n) / 2n) {
          const oldTip = BigInt((tx.maxPriorityFeePerGas as ethers.BigNumberish) ?? 0), room = fit - base;
          gasLog.fn(lt("⚙ Lowering the max fee to fit the balance, resending…"));
          try { return await send({ ...tx, maxFeePerGas: fit, maxPriorityFeePerGas: oldTip < room ? oldTip : room }); }
          catch (e1) { if (!isFunds(e1)) throw e1; }
        }
      }
      const miss = need > bal ? need - bal : 0n, top = miss + AUTOFUND_EXTRA;
      console.warn("[gas] ví " + w.address + " thiếu ETH: có " + eth3(bal) + ", cần " + eth3(need) + " (gasLimit " + lim + ", maxFee " + mf + " wei)");
      if (top > MAX_AUTOFUND) throw new Error(lt("Game wallet {0} is low on ETH: has {1}, needs {2}. Top up the game wallet or try again later.", short(w.address), eth3(bal), eth3(need)));
      funding ??= topUpLogged(() => fund(w.address, top), gasLog.fn).finally(() => { funding = null; });
      await funding;
      for (let i = 0; i < 20 && (await provider.getBalance(w.address)) < need; i++) await new Promise((r) => setTimeout(r, 1000));
      try { return await send(tx); }
      catch (e2) { if (!isFunds(e2)) throw e2; throw new Error(lt("Game wallet {0} is low on ETH: has {1}, needs {2}. Top up the game wallet or try again later.", short(w.address), eth3(await provider.getBalance(w.address)), eth3(need))); }
    }
  };
  return w;
}
/** Ví chính gửi `amount` wei sang ví game (1 popup trong MetaMask) rồi đợi xác nhận. */
async function fundFromMain(to: string, amount: bigint) {
  console.info("[gas] ví game " + to + " thiếu ETH → xin ví chính nạp " + eth3(amount) + " ETH");
  await (await ctx.mainSigner.sendTransaction({ to, value: amount })).wait();
}

function adopt(account: string, key: string) {
  const w = leanGas(new ethers.Wallet(key, provider));
  const prev = ls.get(kAddr(account));
  gwState.drift = !!prev && prev.toLowerCase() !== w.address.toLowerCase();
  if (!prev) ls.set(kAddr(account), w.address);
  wallet = w; owner = account.toLowerCase();
  return w;
}

/** Mở khoá ví game của ví chính đang đăng nhập (ctx.account). Lần đầu trong tab: 1 chữ ký MetaMask; sau đó dùng lại. */
export async function unlockGameWallet(): Promise<ethers.Wallet> {
  if (passkeyMode()) {   // the passkey wallet IS the game wallet; gas is paid by the paymaster
    if (!wallet || owner !== "passkey") { wallet = await passkeyWallet(provider); owner = "passkey"; }
    return wallet;
  }
  const account = ctx.mainAccount; if (!account) throw new Error(lt("Connect your wallet first"));
  if (wallet && owner === account.toLowerCase()) return wallet;
  const cached = ss.get(kKey(account)); if (cached) return adopt(account, cached);
  const sig: string = await ctx.mainSigner.signMessage(gwMessage(account));
  const key = ethers.solidityPackedKeccak256(["string", "bytes"], ["lost-island/game-wallet/v2", sig]);
  ss.set(kKey(account), key);
  return adopt(account, key);
}

/** Số dư ETH công khai của một địa chỉ. (cUSDT là token bảo mật: số dư được mã hoá, đọc ở web3/ctoken.ts.) */
export const ethBalance = (addr: string) => provider.getBalance(addr);
export const fmtEth = (v: bigint) => Number(ethers.formatEther(v)).toFixed(4);
export const short = (a: string) => a.slice(0, 6) + "…" + a.slice(-4);

/** Ví chính chuyển một khoản test-ETH vào ví game (cần 1 lần bấm xác nhận trong MetaMask). */
export async function topUp(amount = FUND) {
  const w = await unlockGameWallet();
  return ctx.mainSigner.sendTransaction({ to: w.address, value: ethers.parseEther(ctx.guest ? GUEST_FUND : amount) });
}

/** Rút hết ETH còn dư từ ví game (và ví phiên cũ, nếu còn) về ví chính. Trả về các dòng mô tả. cUSDT không nằm ở ví game nên không cần rút. */
export async function withdrawAll(): Promise<string[]> {
  const out: string[] = [], dest = ctx.mainAccount, ws: ethers.Wallet[] = [await unlockGameWallet()];
  const old = ls.get(LEGACY_KEY); if (old) { try { ws.push(new ethers.Wallet(old, provider)); } catch { /* khoá cũ hỏng */ } }
  for (const w of ws) {
    const bal = await provider.getBalance(w.address), fee = await provider.getFeeData();
    const mf = ((fee.maxFeePerGas ?? fee.gasPrice ?? 0n) * 12n) / 10n, tip = fee.maxPriorityFeePerGas && fee.maxPriorityFeePerGas < mf ? fee.maxPriorityFeePerGas : mf / 10n;
    const reserve = mf * 21000n;
    if (bal > reserve) {
      await (await w.sendTransaction({ to: dest, value: bal - reserve, gasLimit: 21000n, maxFeePerGas: mf, maxPriorityFeePerGas: tip })).wait();
      out.push("ETH " + fmtEth(bal - reserve));
    }
  }
  return out;
}

/** Phí cho giao dịch thay thế 0 ETH (21000 gas): cao để chắc chắn đè được giao dịch kẹt. */
async function replaceFees() {
  const b = await provider.getBlock("latest"), base = b?.baseFeePerGas ?? 1_000_000n;
  const tip = ethers.parseUnits("3", "gwei"), maxFee = (base * 4n > ethers.parseUnits("10", "gwei") ? base * 4n : ethers.parseUnits("10", "gwei")) + tip;
  return { tip, maxFee, each: 21000n * maxFee };   // each = ETH tối đa mỗi giao dịch thay thế được giữ trước
}
const stuckNoEth = (n: number, bal: bigint, need: bigint) => lt("⚠ Game wallet has {0} stuck transaction(s) but not enough ETH to clear them: has {1} ETH, needs about {2} ETH. Please top up the game wallet.", String(n), eth3(bal), eth3(need));

/** GỠ KẸT NONCE: nếu ví game có giao dịch treo trong mempool (nonce pending > nonce đã mined) thì thay từng giao dịch đó bằng một giao dịch 0 ETH gửi cho chính nó,
 *  cùng nonce, phí cao (≥ 10% hơn giao dịch cũ chắc chắn, tốn < 0.0003 ETH mỗi cái). Trả về số giao dịch kẹt đã gỡ. */
export async function unstickGameWallet(onNote: (m: string) => void = () => {}): Promise<number> {
  const w = await unlockGameWallet();
  const [latest, pending] = await Promise.all([provider.getTransactionCount(w.address, "latest"), provider.getTransactionCount(w.address, "pending")]);
  if (pending <= latest) return 0;
  const stuck = pending - latest, { tip, maxFee, each } = await replaceFees(), bal = await provider.getBalance(w.address);
  // Mỗi giao dịch thay thế cần ETH giữ trước (~0.0003). Không đủ cho tất cả → báo rõ, chỉ gỡ số lượng đủ tiền (nonce thấp nhất trước); không đủ cho cái nào → dừng.
  const afford = Math.min(stuck, Number(bal / each));
  if (afford < stuck) { onNote(stuckNoEth(stuck, bal, each * BigInt(stuck))); if (afford === 0) return 0; }
  onNote(lt("🧹 Clearing {0} stuck transaction(s) of the game wallet…", String(afford)));
  const sent: ethers.TransactionResponse[] = [];
  for (let n = latest; n < latest + afford; n++) {
    try { sent.push(await ethers.Wallet.prototype.sendTransaction.call(w, { to: w.address, value: 0n, nonce: n, gasLimit: 21000n, maxFeePerGas: maxFee, maxPriorityFeePerGas: tip })); }
    catch (e) { console.warn("[unstick] nonce " + n, e); }
  }
  for (const t of sent) { try { await Promise.race([t.wait(), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 120_000))]); } catch (e) { console.warn("[unstick] wait", e); } }
  return afford;
}

/** Lấp một nonce bị bỏ trống (giao dịch song song có nonce cố định mà một cái lỗi → các nonce sau nằm chờ vô hạn) bằng giao dịch 0 ETH gửi cho chính ví. */
export async function fillNonce(w: ethers.Wallet, nonce: number): Promise<ethers.TransactionResponse | null> {
  try {
    const b = await provider.getBlock("latest"), base = b?.baseFeePerGas ?? 1_000_000n, tip = ethers.parseUnits("3", "gwei");
    const maxFee = (base * 4n > ethers.parseUnits("10", "gwei") ? base * 4n : ethers.parseUnits("10", "gwei")) + tip;
    return await ethers.Wallet.prototype.sendTransaction.call(w, { to: w.address, value: 0n, nonce, gasLimit: 21000n, maxFeePerGas: maxFee, maxPriorityFeePerGas: tip });
  } catch (e) { console.warn("[fillNonce] " + nonce, e); return null; }
}

/** Đảm bảo ví game đủ gas để tự ký: nếu thiếu thì ví chính chuyển FUND test-ETH (1 popup, chỉ khi ví game gần cạn), rồi chờ số dư về. */
export async function ensureGas(onNote: (m: string) => void = () => {}) {
  if (passkeyMode()) return;
  const w = await unlockGameWallet();
  const min = minGas();
  if ((await provider.getBalance(w.address)) >= min) { await unstickGameWallet(onNote).catch((e) => console.warn("[unstick]", e)); return; }
  onNote(lt("⚠ Not enough gas fee: game wallet has {0} ETH, needs {1} ETH", eth3(await provider.getBalance(w.address)), eth3(min)));
  try {
    await topUpLogged(async () => { await (await ctx.mainSigner.sendTransaction({ to: w.address, value: ethers.parseEther(fundAmount()) })).wait(); }, onNote);   // khách: mainSigner giả → faucet backend gửi ETH
    for (let i = 0; i < 40 && (await provider.getBalance(w.address)) < min; i++) await new Promise((r) => setTimeout(r, 1000));   // RPC công cộng có thể trễ
  } catch (e) {
    // Nạp thất bại (vd faucet 429 "đã xin trong 48h"). Nếu ví game vẫn còn đủ gas tối thiểu (Sepolia gas rẻ: mint/approve/wrap chỉ tốn ~0.0001–0.0003 ETH) thì KHÔNG chặn người chơi.
    if ((await provider.getBalance(w.address)) < HARD_MIN) throw e;
    console.warn("[gas] nạp thất bại nhưng ví game còn đủ gas tối thiểu → tiếp tục:", e);
  }
  if ((await provider.getBalance(w.address)) < HARD_MIN) throw new Error(lt("Game wallet has no gas yet"));
  await unstickGameWallet(onNote).catch((e) => console.warn("[unstick]", e));
}

/** Cổng vào PvP: ví game phải đủ gas VÀ không còn giao dịch kẹt (nonce pending == nonce đã mined). Nếu chưa sạch thì CHẶN (ném lỗi) — vào phòng với ví kẹt
 *  thì không vote / không chứng minh cái chết được và có thể làm cả phòng chờ. */
export async function ensureReady(onNote: (m: string) => void = () => {}): Promise<void> {
  if (passkeyMode()) return;
  await ensureGas(onNote);
  const w = await unlockGameWallet();
  const [latest, pending] = await Promise.all([provider.getTransactionCount(w.address, "latest"), provider.getTransactionCount(w.address, "pending")]);
  if (pending > latest) {
    const stuck = pending - latest, { each } = await replaceFees(), bal = await provider.getBalance(w.address);
    if (bal < each * BigInt(stuck)) throw new Error(stuckNoEth(stuck, bal, each * BigInt(stuck)));   // thiếu ETH để gỡ → bảo người chơi nạp thêm
    throw new Error(lt("Your game wallet still has {0} stuck transaction(s) that are being replaced. Wait a minute and try again.", String(stuck)));
  }
}
