import { Contract } from "ethers";
import { lt } from "../i18n/logs";
import { ctx } from "./context";
import { connect } from "./wallet";
import { stakingEnabled, tokenAddress, myTokenBalance } from "./pvp";

/**
 * cUSDT (ERC-7984, token bảo mật dùng để cược). Ví game là người chơi: cUSDT nằm ở ví game (StakeVault được duyệt làm operator khi vào bàn cược), muốn rút thì dùng withdrawCusdt. Số dư được mã hoá nên chỉ hiện khi người chơi bấm "Giải mã" (ví game tự ký EIP-712, đọc cục bộ qua FHE, không popup).
 */
export const cusdtEnabled = () => stakingEnabled();
export const UNIT = 1_000_000n;   // cUSDT có 6 chữ số thập phân
export const fmtC = (v: bigint) => (Number(v) / Number(UNIT)).toFixed(2);

/** Giải mã số dư cUSDT của ví chính (khởi tạo FHE lần đầu: vài giây). null = chưa bật cược. */
export async function revealCusdt(): Promise<bigint | null> { await connect(); return myTokenBalance(); }

const WRAP_ABI = ["function underlying() view returns (address)", "function wrap(address to, uint256 amount)"];
const ERC20_ABI = ["function balanceOf(address) view returns (uint256)", "function allowance(address,address) view returns (uint256)", "function mint(address to, uint256 amount)", "function approve(address spender, uint256 amount) returns (bool)"];
/** Token gốc (mock, ai cũng mint được, tối đa 1.000.000 mỗi lần) của cUSDTMock 0x4E7B…4491 theo docs.zama.org (Sepolia testnet addresses). Chỉ dùng nếu underlying() không đọc được. */
const UNDERLYING_FALLBACK = "0xa7dA08FafDC9097Cc0E7D4f113A61e31d7e8e9b0";
const errText = (e: any) => String(e?.shortMessage || e?.reason || e?.message || e).slice(0, 140);
/** Gửi giao dịch: thử ước lượng gas; nếu ước lượng thất bại (lỗi trống) thì vẫn gửi với gas cố định — nếu thật sự revert thì biên nhận on-chain sẽ báo lỗi rõ hơn. */
async function send(c: Contract, m: string, args: unknown[], fallbackGas: bigint) {
  const f = (c as any)[m]; let gas = fallbackGas;
  try { gas = ((await f.estimateGas(...args)) * 13n) / 10n; } catch { /* dùng gas cố định */ }
  return (await f(...args, { gasLimit: gas })).wait();
}
const sh = (a: string) => a.slice(0, 6) + "…" + a.slice(-4);
/** Lấy cUSDT THỬ NGHIỆM trên Sepolia theo đúng quy trình của Zama: mint token gốc (mock) → approve → wrap thành cUSDT bảo mật, vào ví chính.
 *  Chạy lại được từ bước còn dở. Approve kiểu USDT (đang có hạn mức khác 0 thì phải về 0 trước). Lỗi gắn tên bước + địa chỉ token gốc / số dư / hạn mức để dễ chẩn đoán. */
export async function getTestCusdt(units = 100n, step: (m: string) => void = () => {}) {
  const wrapperAddr = tokenAddress(), amount = units * UNIT, me = ctx.account;
  const w = new Contract(wrapperAddr, WRAP_ABI, ctx.signer);
  let under = UNDERLYING_FALLBACK, viaFallback = false; try { under = await w.underlying(); } catch { viaFallback = true; }
  const u = new Contract(under, ERC20_ABI, ctx.signer);
  const run = async <T>(name: string, fn: () => Promise<T>): Promise<T> => {
    step(lt(name));
    try { return await fn(); } catch (e: any) {
      let info = ""; try { info = ` · token ${sh(under)}${viaFallback ? "*" : ""} · bal ${await u.balanceOf(me)} · allow ${await u.allowance(me, wrapperAddr)}`; } catch { info = ` · token ${sh(under)}`; }
      throw new Error(`[${lt(name)}] ${errText(e)}${info}`);
    }
  };
  if ((await u.balanceOf(me)) < amount) await run("1/3 mint", () => send(u, "mint", [me, amount], 200_000n));
  const al: bigint = await u.allowance(me, wrapperAddr);
  if (al < amount) {
    if (al > 0n) await run("2/3 approve (reset 0)", () => send(u, "approve", [wrapperAddr, 0n], 120_000n));   // token kiểu USDT từ chối đổi hạn mức khác 0 → khác 0
    await run("2/3 approve", () => send(u, "approve", [wrapperAddr, amount], 120_000n));
  }
  await run("3/3 wrap", () => send(w, "wrap", [me, amount], 8_000_000n));   // wrap = chuyển token + đúc cUSDT mã hoá (FHE, nặng gas)
}

/** Rút cUSDT từ ví game về ví chính (confidentialTransfer ERC-7984; số lượng được mã hoá, ví game tự ký). amount = đơn vị gốc; mặc định rút hết. */
export async function withdrawCusdt(amount?: bigint): Promise<bigint> {
  await connect();
  const bal = (await myTokenBalance()) ?? 0n, v = amount ?? bal;
  if (v <= 0n) return 0n;
  if (v > bal) throw new Error(lt("Not enough cUSDT"));
  const addr = tokenAddress(), b = ctx.inst.createEncryptedInput(addr, ctx.account);
  b.add64(v);
  const e = await b.encrypt();
  const t = new Contract(addr, ["function confidentialTransfer(address to, bytes32 encryptedAmount, bytes inputProof) returns (bytes32)"], ctx.signer);
  await send(t, "confidentialTransfer", [ctx.mainAccount, e.handles[0], e.inputProof], 3_000_000n);
  return v;
}
