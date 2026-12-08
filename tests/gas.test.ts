import assert from "node:assert/strict";
import { ethers } from "ethers";
import { leanGas } from "../src/web3/gamewallet";

const ok = (m: string) => console.log("✓ " + m);
/** Ví giả: ghi lại giao dịch gửi đi; estimateGas trả `est` (hoặc ném lỗi nếu null). */
function mk(est: bigint | null, fees: any = async () => null, fund: any = async () => {}, failFirst = false) {
  const w = new ethers.Wallet("0x" + "11".repeat(32)) as ethers.Wallet, sent: ethers.TransactionRequest[] = [];
  let n = 0; (w as any).sendTransaction = async (tx: ethers.TransactionRequest) => { sent.push(tx); if (failFirst && n++ === 0) throw new Error("insufficient funds for gas * price + value"); return {} as any; };
  (w as any).estimateGas = async () => { if (est === null) throw new Error("revert"); return est; };
  leanGas(w, fees, fund); return { w, sent };
}
let t = mk(2_000_000n);
await t.w.sendTransaction({ to: ethers.ZeroAddress, gasLimit: 15_000_000n });
assert.equal(t.sent[0].gasLimit, 3_150_000n); ok("15 triệu → ước lượng 2 triệu × 1.5 + 150k = 3,15 triệu");
t = mk(2_000_000n); await t.w.sendTransaction({ to: ethers.ZeroAddress, gasLimit: 300_000n });
assert.equal(t.sent[0].gasLimit, 300_000n); ok("mức đặt thấp (≤ 2 triệu) giữ nguyên");
t = mk(null); await t.w.sendTransaction({ to: ethers.ZeroAddress, gasLimit: 12_000_000n });
assert.equal(t.sent[0].gasLimit, 12_000_000n); ok("ước lượng lỗi → giữ mức gas cũ");
t = mk(11_000_000n); await t.w.sendTransaction({ to: ethers.ZeroAddress, gasLimit: 12_000_000n });
assert.equal(t.sent[0].gasLimit, 12_000_000n); ok("ước lượng cao hơn mức đặt → không bao giờ tăng gas");
t = mk(5_000_000n); await t.w.sendTransaction({ to: ethers.ZeroAddress });
assert.equal(t.sent[0].gasLimit, undefined); ok("không đặt gasLimit → để nguyên cho ethers tự tính");
t = mk(2_000_000n, async () => ({ base: 10_000_000_000n, tip: 1_000_000_000n })); await t.w.sendTransaction({ to: ethers.ZeroAddress, gasLimit: 12_000_000n });
assert.equal(t.sent[0].maxFeePerGas, 13_500_000_000n); assert.equal(t.sent[0].maxPriorityFeePerGas, 1_000_000_000n); ok("maxFee = base × 1.25 + tip (không còn × 2)");
t = mk(2_000_000n, async () => ({ base: 10n, tip: 1n })); await t.w.sendTransaction({ to: ethers.ZeroAddress, gasLimit: 12_000_000n, maxFeePerGas: 99n });
assert.equal(t.sent[0].maxFeePerGas, 99n); ok("giao dịch tự đặt maxFee thì tôn trọng");
t = mk(2_000_000n, async () => ({ base: 1_000_000n, tip: 1_000_000_000n })); await t.w.sendTransaction({ to: ethers.ZeroAddress, gasLimit: 12_000_000n });
assert.equal(t.sent[0].maxPriorityFeePerGas, 1_000_000n); assert.equal(t.sent[0].maxFeePerGas, 2_250_000n); ok("gas rẻ (0.001 gwei): tip bị chặn → giữ trước chỉ ~vài chục nghìn tỷ wei, không phải 1 gwei");
console.log("GAS ĐẠT");
