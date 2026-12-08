import { t } from "../i18n";
import { ctx } from "./context";
import { toast } from "../ui/dom";
import { emit } from "./events";
import { showCrypt } from "../ui/cryptFx";
import { lt } from "../i18n/logs";
import { createEncryptedInput, userDecryptHandles, publicDecryptHandles } from "./zama";

/** Nhường trình duyệt vẽ xong khung hình hiện tại (hiệu ứng, toast) TRƯỚC khi bắt đầu mã hoá nặng — phần WASM đồng bộ sẽ chặn luồng chính. */
const frame = () => new Promise<void>((res) => requestAnimationFrame(() => setTimeout(res, 0)));
/** Mã hoá 1 giá trị uint8 phía client (vote / mục tiêu kill). */
export async function encrypt8(v: number, sender: string = ctx.account) {   // the proof is bound to the address that SENDS the tx (player wallet or its session wallet)
  await frame();
  const b = createEncryptedInput(ctx.address, sender);
  b.add8(v);
  return b.encrypt(); // { handles, inputProof }
}

/** Mã hoá NHIỀU giá trị uint8 trong CÙNG một input proof (phiếu của cả lô Bot: castBotVotes). */
export async function encryptMany(vs: number[], sender: string = ctx.account) {
  await frame();
  const b = createEncryptedInput(ctx.address, sender);
  vs.forEach((v) => b.add8(v));
  return b.encrypt(); // { handles[], inputProof }
}

/** User-decrypt: Zama SDK tự ký MỘT permit EIP-712 cho mỗi contract bằng ví game (không popup) và cache lại, rồi giải mã các handle mà ví này được ACL cho phép. */
export async function userDecryptAt(contract: string, handles: string[]): Promise<Record<string, bigint>> {
  return relayerRetry("USER_DECRYPT", () => userDecryptHandles(contract, handles));
}
/** Lỗi do CHÍNH relayer Zama (HTTP 5xx / "insufficient funds" ở ví nội bộ của relayer trên chuỗi Gateway) — KHÔNG phải ví người chơi thiếu gas.
 *  Địa chỉ trong log (vd 0xEA87…5298) là ví relayer gửi giao dịch lên Gateway nên tìm trên Sepolia Etherscan sẽ trống. Phía client không nạp tiền cho ví đó được. */
const chainText = (e: any, d = 0): string => (e && d < 4 ? [e.name, e.shortMessage, e.message, e.details, e.code, chainText(e.cause, d + 1)].filter(Boolean).map(String).join(" | ") : "");
/** Lỗi thật, gọn, để hiện cho người chơi: bỏ phần trùng lặp, cắt ở 300 ký tự. */
export const errDetail = (e: any) => { const seen = new Set<string>(); return chainText(e).split(" | ").filter((x) => !seen.has(x) && seen.add(x)).join(" — ").replace(/\s+/g, " ").slice(0, 300); };
export const isRelayerFunds = (e: any) => /insufficient funds for gas/i.test(chainText(e)) && /relayer|status: ?5\d\d|user-decrypt|USER_DECRYPT|input-proof/i.test(chainText(e));
const isRelayerDown = (e: any) => isRelayerFunds(e) || /status: ?5\d\d|\b50[0-4]\b|RELAYER_REQUEST_FAILED|DecryptionFailed|timeout|timed out|fetch failed|Failed to fetch|NetworkError/i.test(chainText(e));
/** Gọi relayer; khi relayer lỗi 5xx / hết gas nội bộ thì thử lại đúng 2 lần (chờ 3s rồi 6s), MỖI lần đều báo lỗi thật. Hết lượt → báo lỗi đầy đủ, không treo. */
export async function relayerRetry<T>(op: string, fn: () => Promise<T>, retries = 2): Promise<T> {
  for (let k = 0; ; k++) {
    try { return await fn(); }
    catch (e) {
      const d = errDetail(e);
      console.warn("[relayer] " + op + " lỗi (lần " + (k + 1) + "/" + (retries + 1) + "):", e);
      if (!isRelayerDown(e)) throw e;   // lỗi khác (chữ ký sai, handle không có quyền…) → báo ngay, không thử lại
      if (k >= retries) throw new Error(lt(isRelayerFunds(e) ? "Zama relayer is out of internal gas (Zama server-side issue — your wallet has enough ETH). Tried {0} times — {1}: {2}" : "Zama relayer error. Tried {0} times — {1}: {2}", retries + 1, op, d));
      toast(lt("⚠ {0} failed (try {1}/{2}): {3} — retrying in {4}s…", op, k + 1, retries + 1, d.slice(0, 160), 3 * (k + 1)));
      await new Promise((r) => setTimeout(r, 3000 * (k + 1)));
    }
  }
}

/** Decrypt handles owned by the GAME contract. */
export const userDecrypt = (handles: string[]) => userDecryptAt(ctx.address, handles);

/** Giải mã công khai các handle đang chờ trong contract -> { abiEncodedClearValues, decryptionProof }. */
export async function publicDecryptPending() {
  const hs: string[] = await ctx.game.getPendingHandles(ctx.roomId);
  return kms(hs, "death");
}

/** KMS public decrypt, tự thử lại khi relayer báo chưa sẵn sàng (ngay sau tx handle thường chưa kịp đồng bộ) — không bắt người chơi bấm Retry. */
export async function kms(hs: string[], step: string) {
  const done = showCrypt("KMS public decryption");
  try { return await kmsInner(hs, step); } finally { done(); }
}
async function kmsInner(hs: string[], step: string) {
  const TRIES = 3;   // 1 lần + thử lại 2 lần (ngay sau tx, relayer đôi khi chưa kịp đồng bộ handle)
  let lastMsg = "";
  for (let k = 0; ; k++) {
    toast(k ? lt("🔑 KMS decrypt — retry {0}/{1}…", k, TRIES - 1) : lt("🔑 KMS decrypting (FHE)…")); emit(k ? { kind: "kms", step, phase: "retry", n: k, msg: lastMsg } : { kind: "kms", step, phase: "go" });
    try { const r = await publicDecryptHandles([...hs]); toast(lt("✓ KMS decrypted")); emit({ kind: "kms", step, phase: "ok" }); return r; }
    catch (e) {
      console.warn("[relayer] PUBLIC_DECRYPT lỗi (lần " + (k + 1) + "/" + TRIES + "):", e);
      lastMsg = lt("⚠ KMS decrypt failed (try {0}/{1}): {2}", k + 1, TRIES, errDetail(e));
      if (k >= TRIES - 1) {
        const m = lt(isRelayerFunds(e) ? "Zama relayer is out of internal gas (Zama server-side issue — your wallet has enough ETH). Tried {0} times — {1}: {2}" : "Zama relayer error. Tried {0} times — {1}: {2}", TRIES, "PUBLIC_DECRYPT", errDetail(e));
        emit({ kind: "kms", step, phase: "fail", msg: "✗ " + m });
        throw new Error(m);
      }
      toast(lastMsg);
      await new Promise((res) => setTimeout(res, 2500));
    }
  }
}

/** Giải mã công khai một danh sách handle bất kỳ (đã được contract makePubliclyDecryptable) -> mảng số theo đúng thứ tự handle. */
export async function publicDecryptValues(handles: string[]): Promise<number[]> {
  const r = await kms(handles, "roles");
  const { AbiCoder } = await import("ethers");
  return (AbiCoder.defaultAbiCoder().decode(handles.map(() => "uint256"), r.abiEncodedClearValues) as unknown as bigint[]).map(Number);
}
