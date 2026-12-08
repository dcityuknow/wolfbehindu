// KEEPER chạy nền cho chợ đấu giá kín:  npm run keeper   (hoặc  node scripts/keeper.mjs  ·  KEEPER.bat)
// (npm start / CHAY.bat tự bật keeper cùng game — tắt bằng  KEEPER=0  hoặc  npm start -- --no-keeper)
//
// Mỗi phiên đấu giá là một máy trạng thái ĐỘC LẬP theo id:   Open ──(hết giờ)──► close ──► Closed ──(KMS)──► settle ──► Settled
//  · Có HẸN GIỜ RIÊNG cho từng phiên (đặt khi thấy sự kiện Listed, hoặc khi quét lại lúc khởi động) — không gom theo đợt / epoch.
//  · Tới giờ phiên nào thì đóng phiên đó. Nhiều phiên hết giờ sát nhau thì gom vào một giao dịch closeMany (tối đa 20) cho đỡ gas;
//    phiên lẻ dùng close(id).
//  · Sau khi đóng, MỖI phiên tự chạy tiếp: lấy bằng chứng KMS rồi settle(id). Nhiều phiên chạy SONG SONG (KEEPER_PAR, mặc định 4);
//    một phiên kẹt / lỗi chỉ thử lại riêng nó (chờ 5s, 10s, 20s… tối đa 2 phút), không làm chậm phiên khác.
//  · Nonce do một "bộ phát" duy nhất cấp (gửi tuần tự, chờ xác nhận song song) nên không bao giờ trùng nonce; giao dịch kẹt lâu thì tự thay bằng phí cao hơn.
//  · Cứ 30 giây quét lại một lần (và lúc mới bật) để vớt phiên bị sót khi keeper tắt / mạng rớt: không cần nhớ gì giữa các lần chạy.
// Ai cũng gọi được close / settle nên keeper có sập thì chợ KHÔNG hỏng: giao diện game tự làm hộ sau 90 giây, và bật lại keeper là nó làm nốt.
//
// Cần: src/config/deployment.json (có contract chợ) + .env có PRIVATE_KEY (ví có ít ETH Sepolia, dùng chính ví deploy cũng được; hoặc KEEPER_PRIVATE_KEY).
// Tuỳ chọn .env: RPC_URL · KEEPER_PAR (số phiên settle song song) · KEEPER_RECONCILE_S (giây giữa hai lần quét lại)
import fs from "fs";
import "dotenv/config";
import { ethers } from "ethers";

const PAR = Math.max(1, Number(process.env.KEEPER_PAR || 4));
const RECONCILE_MS = Math.max(10, Number(process.env.KEEPER_RECONCILE_S || 30)) * 1000;
const POLL_MS = 5000, MARGIN_MS = 1500, BATCH = 20, PAGE = 200, TX_TIMEOUT_MS = 240_000, KMS_TRIES = 6;
const GAS = { close: 2_000_000n, closeMany: 10_000_000n, settle: 12_000_000n };
const ST = { None: 0, Open: 1, Closed: 2, Settled: 3, Cancelled: 4 };

const ts = () => new Date().toLocaleTimeString();
const log = (...a) => console.log(ts(), ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const why = (e) => String(e?.shortMessage || e?.reason || e?.message || e).slice(0, 160);
const mmss = (s) => `${String(Math.floor(Math.max(0, s) / 60)).padStart(2, "0")}:${String(Math.max(0, s) % 60).padStart(2, "0")}`;
const bar = (p, label) => {   // thanh tiến độ % (quét phiên lúc khởi động)
  const w = 30, f = Math.round(Math.max(0, Math.min(1, p)) * w);
  process.stdout.write(`\r${label} [${"█".repeat(f)}${"░".repeat(w - f)}] ${String(Math.round(p * 100)).padStart(3)}%   ${p >= 1 ? "\n" : ""}`);
};

// ───────────────────────────── cấu hình ─────────────────────────────
let D;
try { D = JSON.parse(fs.readFileSync("src/config/deployment.json", "utf8")); }
catch { console.error("✗ Không đọc được src/config/deployment.json — chạy game một lần (CHAY.bat / npm start) để deploy trước."); process.exit(1); }
if (!D.modules?.market || !D.abis?.market) { console.error("✗ deployment.json chưa có contract chợ (market). Deploy lại bằng CHAY.bat (cần cUSDT)."); process.exit(1); }

const clean = (k) => (k || "").trim().replace(/^["']|["']$/g, "").replace(/^(?!0x)/, "0x");
const pk = clean(process.env.KEEPER_PRIVATE_KEY || process.env.PRIVATE_KEY);
if (!/^0x[0-9a-fA-F]{64}$/.test(pk)) { console.error("✗ Thiếu PRIVATE_KEY (64 ký tự hex) trong .env — ví này trả gas cho keeper (testnet, ít ETH Sepolia là đủ)."); process.exit(1); }
const RPC = process.env.RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com";
const provider = new ethers.JsonRpcProvider(RPC, undefined, { batchMaxCount: 1 });   // RPC công cộng hay từ chối request gộp
const wallet = new ethers.Wallet(pk, provider);
const market = new ethers.Contract(D.modules.market, D.abis.market, wallet);
const iface = market.interface;
const topic = { Listed: iface.getEvent("Listed").topicHash, Closed: iface.getEvent("Closed").topicHash, Settled: iface.getEvent("Settled").topicHash, Cancelled: iface.getEvent("Cancelled").topicHash };

// ───────────────────────────── đồng hồ chuỗi ─────────────────────────────
let skew = 0;   // giây: (giờ khối mới nhất) − (giờ máy) — hẹn giờ theo giờ CHUỖI chứ không theo giờ máy
async function syncClock() { const b = await provider.getBlock("latest"); if (b) skew = Number(b.timestamp) - Math.floor(Date.now() / 1000); }
const chainNow = () => Math.floor(Date.now() / 1000) + skew;

// ───────────────────────────── bộ phát giao dịch (nonce) ─────────────────────────────
let lockTail = Promise.resolve(), nextNonce = null;
const locked = (fn) => { const run = lockTail.then(fn, fn); lockTail = run.catch(() => {}); return run; };
const bump = (v, k = 130n) => (v == null ? v : (v * k) / 100n);

/** Thay mọi giao dịch đang kẹt (pending) bằng giao dịch 0 ETH cùng nonce, phí cao hơn nhiều. */
async function rescueStuck() {
  const latest = await provider.getTransactionCount(wallet.address, "latest"), pending = await provider.getTransactionCount(wallet.address, "pending");
  if (pending <= latest) return;
  log(`🔧 ${pending - latest} giao dịch kẹt (nonce ${latest}…${pending - 1}) — thay bằng giao dịch phí cao hơn…`);
  const fee = await provider.getFeeData(), g = (n) => ethers.parseUnits(String(n), "gwei");
  const prio = (fee.maxPriorityFeePerGas ?? g(1)) * 4n + g(2), max = (fee.maxFeePerGas ?? g(20)) * 4n + prio;
  const sent = [];
  for (let n = latest; n < pending; n++) { try { sent.push(await wallet.sendTransaction({ to: wallet.address, value: 0n, nonce: n, gasLimit: 21000, maxPriorityFeePerGas: prio, maxFeePerGas: max })); } catch (e) { log(`   nonce ${n}: ${why(e)}`); } }
  await Promise.race([Promise.allSettled(sent.map((t) => t.wait())), sleep(90_000)]);
}

/** Gửi một giao dịch: cấp nonce tuần tự (khoá), rồi chờ xác nhận SONG SONG với các giao dịch khác. `build(overrides)` → TransactionResponse. */
async function send(label, build) {
  const tx = await locked(async () => {
    if (nextNonce === null) nextNonce = await wallet.getNonce("pending");
    const fee = await provider.getFeeData();
    try {
      const t = await build({ nonce: nextNonce, maxFeePerGas: bump(fee.maxFeePerGas), maxPriorityFeePerGas: bump(fee.maxPriorityFeePerGas) });
      nextNonce++;
      return t;
    } catch (e) { nextNonce = null; throw e; }   // lỗi lúc gửi → lần sau hỏi lại nonce thật từ chuỗi
  });
  try {
    const rc = await tx.wait(1, TX_TIMEOUT_MS);
    if (!rc || rc.status !== 1) throw new Error(`giao dịch "${label}" bị revert (${tx.hash})`);
    return rc;
  } catch (e) {
    if (e?.code === "TIMEOUT") { log(`⚠ "${label}" chưa xác nhận sau ${TX_TIMEOUT_MS / 60000} phút (${tx.hash}) — gỡ kẹt…`); await locked(async () => { await rescueStuck(); nextNonce = null; }); }
    throw e;
  }
}

// ───────────────────────────── trạng thái từng phiên ─────────────────────────────
// id → { endsAt, timer, phase: "open" | "closing" | "closed" | "settling" | "done" }
const S = new Map();
const terminalIds = new Set();
let scanFrom = 1, boot = true;
const ready = new Set();   // phiên đã hết giờ, chờ gom vào lô close
let flushTimer = null, flushing = false;

function info(id) { let s = S.get(id); if (!s) S.set(id, (s = { id, endsAt: 0, timer: null, phase: "open", tries: 0 })); return s; }
function finish(id, note) { const s = info(id); clearTimeout(s.timer); s.phase = "done"; terminalIds.add(id); ready.delete(id); if (note) log(`✓ #${id} ${note}`); while (terminalIds.has(scanFrom)) scanFrom++; }

/** Đặt hẹn giờ RIÊNG cho phiên: tới endsAt (theo giờ chuỗi) thì đưa vào hàng đợi đóng. */
function schedule(id, endsAt) {
  const s = info(id);
  if (s.phase === "done" || s.phase === "closing" || s.phase === "settling") return;
  if (s.timer && s.endsAt === endsAt) return;   // đã hẹn đúng giờ này
  clearTimeout(s.timer);
  s.endsAt = endsAt; s.phase = "open";
  const wait = Math.max(0, (endsAt - chainNow()) * 1000) + MARGIN_MS;
  s.timer = setTimeout(() => { s.timer = null; ready.add(id); kickFlush(); }, wait);
  if (!boot) log(`⏱ #${id}: hẹn đóng sau ${mmss(Math.ceil(wait / 1000))}`);
}

/** Đợi 1,2 giây cho các phiên hết giờ sát nhau dồn lại thành một lô rồi đóng. */
function kickFlush() { if (flushTimer || flushing) return; flushTimer = setTimeout(() => { flushTimer = null; void flush(); }, 1200); }

async function flush() {
  if (flushing) return;
  flushing = true;
  try {
    while (ready.size) {
      const ids = [...ready].filter((i) => !["done", "settling"].includes(info(i).phase)).slice(0, BATCH);
      ready.forEach((i) => { if (ids.includes(i) || ["done", "settling"].includes(info(i).phase)) ready.delete(i); });   // bỏ phiên đã xong / đang settle (có người đóng hộ rồi)
      if (!ids.length) continue;
      ids.forEach((i) => (info(i).phase = "closing"));
      try {
        if (ids.length === 1) await send(`close #${ids[0]}`, (o) => market.close(ids[0], { gasLimit: GAS.close, ...o }));
        else await send(`closeMany ×${ids.length}`, (o) => market.closeMany(ids, { gasLimit: GAS.closeMany, ...o }));
        log(`🔒 đã đóng ${ids.map((i) => "#" + i).join(" ")}`);
      } catch (e) {
        log(`✗ đóng ${ids.map((i) => "#" + i).join(" ")}: ${why(e)} — thử lại sau 8 giây`);
        ids.forEach((i) => { info(i).phase = "open"; setTimeout(() => { ready.add(i); kickFlush(); }, 8000); });
        continue;
      }
      // sau khi đóng: mỗi phiên tự đi tiếp theo trạng thái thật trên chuỗi
      await Promise.all(ids.map(async (i) => {
        try {
          const a = await market.auctionInfo(i), st = Number(a.state);
          if (st === ST.Closed) enqueueSettle(i);
          else if (st === ST.Settled || st === ST.Cancelled) finish(i, "xong (không có ai bid → vật phẩm đã về người bán)");
          else { await syncClock(); info(i).phase = "open"; schedule(i, Number(a.endsAt)); }   // chưa tới giờ theo chuỗi (lệch đồng hồ) → hẹn lại
        } catch (e) { log(`✗ đọc #${i}: ${why(e)}`); ready.add(i); }
      }));
    }
  } finally { flushing = false; if (ready.size) kickFlush(); }
}

// ───────────────────────────── settle (KMS + giao dịch), song song, thử lại riêng từng phiên ─────────────────────────────
let inst = null;
async function getInst() {
  if (inst) return inst;
  let m;
  try { m = await Promise.all([import("@zama-fhe/sdk"), import("@zama-fhe/sdk/ethers"), import("@zama-fhe/sdk/node"), import("@zama-fhe/sdk/chains")]); }
  catch (e) { throw new Error("thiếu thư viện @zama-fhe/sdk (cần Node >= 22) — chạy `npm install --legacy-peer-deps` rồi bật lại keeper. (" + why(e) + ")"); }
  const [{ ZamaSDK }, { createConfig }, { node }, { sepolia }] = m;
  const chain = { ...sepolia, network: RPC };
  const zama = new ZamaSDK(createConfig({ chains: [chain], signer: wallet, relayers: { [chain.id]: node() } }));
  inst = { publicDecrypt: (hs) => zama.decryption.decryptPublicValues(hs) };   // { clearValues, abiEncodedClearValues, decryptionProof }
  return inst;
}
async function kms(handle) {
  let last;
  for (let k = 0; k < KMS_TRIES; k++) {
    try { return await (await getInst()).publicDecrypt([handle]); }
    catch (e) { last = e; await sleep(2500); }   // ngay sau giao dịch close, relayer thường chưa kịp đồng bộ → thử lại
  }
  throw last;
}

let running = 0; const waitQ = [];
const slot = async () => { if (running >= PAR) await new Promise((r) => waitQ.push(r)); running++; };
const release = () => { running--; waitQ.shift()?.(); };

function enqueueSettle(id) {
  const s = info(id);
  if (s.phase === "done" || s.phase === "settling") return;
  clearTimeout(s.timer); s.phase = "settling"; s.tries = s.tries || 0;
  void settleJob(id);
}
async function settleJob(id) {
  const s = info(id);
  for (;;) {
    let backoff = 0;
    await slot();   // tối đa PAR phiên cùng lấy bằng chứng KMS / gửi settle một lúc
    try {
      const a = await market.auctionInfo(id), st = Number(a.state);
      if (st !== ST.Closed) { finish(id, st === ST.Settled ? "đã được settle (có người làm trước)" : "không còn ở trạng thái Closed"); return; }
      const h = await market.winnerHandle(id);
      const r = await kms(h);
      const rc = await send(`settle #${id}`, (o) => market.settle(id, r.abiEncodedClearValues, r.decryptionProof, { gasLimit: GAS.settle, ...o }));
      const after = await market.auctionInfo(id);
      finish(id, `đã settle — ${/^0x0+$/.test(after.winner) ? "không ai đạt giá khởi điểm, vật phẩm về chỗ cũ" : "người thắng " + after.winner.slice(0, 8) + "…"} (gas ${rc.gasUsed})`);
      return;
    } catch (e) {
      s.tries++;
      backoff = Math.min(120_000, 5000 * 2 ** Math.min(s.tries - 1, 5));
      log(`✗ settle #${id} (lần ${s.tries}): ${why(e)} — thử lại riêng phiên này sau ${Math.round(backoff / 1000)} giây`);
    } finally { release(); }   // trả ô NGAY, rồi mới chờ: phiên lỗi không giữ chỗ của phiên khác
    await sleep(backoff);
  }
}

// ───────────────────────────── theo dõi sự kiện + quét lại ─────────────────────────────
let lastBlock = 0;
async function pollEvents() {
  const head = await provider.getBlockNumber();
  if (!lastBlock) { lastBlock = head; return; }
  for (let from = lastBlock + 1; from <= head; from += 1000) {
    const to = Math.min(head, from + 999);
    const logs = await provider.getLogs({ address: D.modules.market, fromBlock: from, toBlock: to, topics: [[topic.Listed, topic.Closed, topic.Settled, topic.Cancelled]] });
    for (const l of logs) {
      let ev; try { ev = iface.parseLog(l); } catch { continue; }
      const id = Number(ev.args.id);
      if (ev.name === "Listed") schedule(id, Number(ev.args.endsAt));
      else if (ev.name === "Closed") enqueueSettle(id);      // ai đó (người chơi / keeper khác) đã đóng → mình lo settle
      else finish(id);                                        // Settled / Cancelled
    }
  }
  lastBlock = head;
}

let reconciling = false;
/** Quét các phiên từ `scanFrom` tới hết: phiên Open → có hẹn giờ; phiên Closed → có việc settle; phiên xong → bỏ qua. */
async function reconcile(showBar = false) {
  if (reconciling) return; reconciling = true;
  try {
    await syncClock();
    const n = Number(await market.auctionCount()), from0 = scanFrom;
    let open = 0, closed = 0;
    for (let from = from0; from <= n; from += PAGE) {
      const r = await market.getAuctions(from, PAGE);
      for (let i = 0; i < r.ids.length; i++) {
        const id = Number(r.ids[i]), st = Number(r.states[i]);
        if (st === ST.Open) { schedule(id, Number(r.endsAts[i])); open++; }
        else if (st === ST.Closed) { enqueueSettle(id); closed++; }
        else if (st === ST.Settled || st === ST.Cancelled) finish(id);
      }
      if (showBar) bar(Math.min(1, (from + PAGE - from0) / Math.max(1, n - from0 + 1)), `Quét ${n} phiên`);
    }
    if (showBar && n < from0) bar(1, "Quét 0 phiên");
    return { n, open, closed };
  } finally { reconciling = false; }
}

function summary() {
  const now = chainNow(); let open = 0, next = Infinity, settling = 0;
  for (const s of S.values()) { if (s.phase === "open" && s.endsAt) { open++; next = Math.min(next, s.endsAt); } if (s.phase === "settling") settling++; }
  log(`👁 theo dõi ${open} phiên đang mở${next < Infinity ? ` · phiên gần nhất hết giờ sau ${mmss(next - now)}` : ""} · đang settle ${settling} · đã xong ${terminalIds.size}`);
}

// ───────────────────────────── chạy ─────────────────────────────
console.log("══════ KEEPER chợ đấu giá kín ══════");
log("chợ:", D.modules.market, "· ví keeper:", wallet.address);
try {
  const bal = await provider.getBalance(wallet.address);
  log("số dư ví keeper:", ethers.formatEther(bal), "ETH Sepolia");
  if (bal === 0n) { console.error("✗ Ví keeper có 0 ETH Sepolia — nạp ít ETH từ faucet rồi bật lại."); process.exit(1); }
} catch (e) { console.error("✗ Không kết nối được RPC (" + RPC + "): " + why(e) + "\n  Đặt RPC_URL khác trong .env (vd. https://sepolia.drpc.org) rồi chạy lại."); process.exit(1); }

await syncClock();
lastBlock = await provider.getBlockNumber();
const first = await reconcile(true);
boot = false;
log(`✓ sẵn sàng: ${first.n} phiên trên chuỗi · ${first.open} đang mở (mỗi phiên một hẹn giờ riêng) · ${first.closed} chờ settle. Ctrl+C để dừng.`);
getInst().then(() => log("✓ KMS / relayer SDK sẵn sàng"), (e) => log("⚠ chưa dùng được KMS lúc này:", why(e), "— vẫn đóng phiên, settle sẽ tự thử lại"));

const timers = [
  setInterval(() => void pollEvents().catch((e) => log("⚠ đọc sự kiện:", why(e))), POLL_MS),
  setInterval(() => void reconcile().catch((e) => log("⚠ quét lại:", why(e))), RECONCILE_MS),
  setInterval(summary, 60_000),
  setInterval(async () => { try { const b = await provider.getBalance(wallet.address); if (b < ethers.parseEther("0.005")) log("⚠ ví keeper sắp hết ETH Sepolia:", ethers.formatEther(b)); } catch { /* bỏ qua */ } }, 10 * 60_000),
];
const stop = () => { timers.forEach(clearInterval); for (const s of S.values()) clearTimeout(s.timer); log("keeper dừng."); process.exit(0); };
process.on("SIGINT", stop); process.on("SIGTERM", stop);
process.on("unhandledRejection", (e) => log("⚠ lỗi không bắt được:", why(e)));
