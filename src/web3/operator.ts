import { ethers } from "ethers";
import { lt } from "../i18n/logs";
import { ctx } from "./context";
import { toast } from "../ui/dom";
import { UI } from "../story";
import { ensureGas } from "./gamewallet";

/**
 * Ví game LÀ người chơi (xem wallet.ts): nó ký mọi giao dịch của game nên không còn khái niệm "operator / session key" riêng.
 * Ví chính (MetaMask) chỉ xuất hiện ĐÚNG MỘT LẦN khi ví game gần cạn gas: nạp test-ETH cho ví game. Hợp đồng không đổi.
 */

/** Trước khi tạo game: đảm bảo ví game đủ gas. Trả về address(0) = không cần operator riêng (người chơi tự ký). */
export async function prepareOperator(): Promise<string> {
  toast(lt(UI.opSetup));
  await ensureGas((m) => toast(m));
  return ethers.ZeroAddress;
}

/** Sau khi game tạo xong: ví game đã là người chơi, không có gì để kích hoạt thêm. */
export async function activateOperator() {
  ctx.opGame = ctx.game; ctx.pvpKey = true;
  toast(lt(UI.opReady));
}

/** PvP: không cần đăng ký session key nữa — chỉ cần ví game đủ gas. */
export async function ensurePvpSession(_roomId?: bigint) {
  try { await ensureGas((m) => toast(m)); ctx.opGame = ctx.game; ctx.pvpKey = true; }
  catch (e: any) { toast(lt(UI.opFallback) + " (" + String(e.shortMessage || e.reason || e.message || "").slice(0, 60) + ")"); }
}
