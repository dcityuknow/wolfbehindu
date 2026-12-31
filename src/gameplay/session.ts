import { $, toast } from "../ui/dom";
import { applyLooks } from "../profile/apply";
import { rebuildForMatch } from "../profile/start";
import { G } from "../state";
import { connect } from "../web3/wallet";
import { createSoloGame, fetchMyRole, fetchStatuses } from "../web3/chain";
import { prepareOperator, activateOperator } from "../web3/operator";
import { showHud, setRoleLabel, roleSplash } from "../ui/hud";
import { spawnAll, markDead, entities } from "../world/characters";
import { clearBlood } from "../world/fx";
import { LAND } from "../world/cinePath";
import { groundAt } from "../world/island";
import { scheduleDummyAct, checkpoint, awaitDeal } from "./round";
import { locale } from "../i18n";
import { beginMatch } from "./awakening";
import { awakening } from "./awakeState";
import { playCutscene } from "../ui/cutscene";
import { resetHorses } from "../world/horses";

/** Luồng vào game: kết nối ví → cutscene mở đầu, song song tạo phòng Solo + chia vai FHE → hết phim (hoặc bỏ qua) là VÀO ĐẢO NGAY;
 *  vai trò giải mã xong lúc nào thì hiện lúc đó. */
let starting = false;
export async function startSolo() {
  if (starting || G.phase !== "menu") return;   // chặn vào ván 2 lần
  starting = true;
  const btn = $<HTMLButtonElement>("#bPlay"); btn.disabled = true;
  let cine: ReturnType<typeof playCutscene> | undefined;
  try {
    await connect();
    applyLooks();                                  // ngoại hình theo ví vừa đăng nhập (+ skin Bot ngẫu nhiên) — cutscene đã thấy đúng bộ đồ
    cine = playCutscene();                         // cutscene chạy song song lúc tạo phòng + chia vai trò FHE
    let created = false;                           // phòng đã tạo rồi thì thử lại chỉ giải mã vai, không tạo phòng mới
    const deal = async () => {
      if (!created) { await createSoloGame(await prepareOperator()); created = true; }
      await activateOperator();
      return fetchMyRole();
    };
    G.role = null;
    const dealDone = awaitDeal();
    const first = deal();
    let entered = false, early: unknown;
    first.catch((e) => { if (!entered) { early = e; cine?.stop(); } });   // lỗi khi còn đang xem phim: dừng phim, về menu như cũ
    await cine.done;
    if (early) throw early;
    entered = true;
    showHud(); setRoleDealing();
    window.bootLoad?.(true);                                              // dựng 11 nhân vật + thế giới có thể khựng → phủ màn Loading (chữ Z) cho mượt
    await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
    rebuildForMatch();                                                    // dựng lại 11 lính + tay/súng góc 1 theo ngoại hình
    clearBlood(); resetHorses(); spawnAll();
    entities.forEach((e, i) => { const l = LAND[i]; if (l) { e.x = l.x; e.z = l.z; e.y = groundAt(l.x, l.z); e.px = NaN; e.tx = e.x; e.tz = e.z; } });   // vào game đúng chỗ đã đáp xuống
    G.phase = "play"; G.callUsed = false; beginMatch();
    requestAnimationFrame(() => window.bootLoad?.(false));
    $("#bChk").onclick = () => checkpoint(true);
    const settle = async (p: Promise<0 | 1>) => {
      try {
        const role = await p;
        G.role = role; dealDone(); setRoleLabel(role); scheduleDummyAct();
        setInterval(pollSelfDeath, 9000);
        await roleSplash(role);
      } catch (e: any) { toast("✗ " + (e.message || e)); retryButton(() => void settle(deal())); }
    };
    void settle(first);
  } catch (e: any) { window.bootLoad?.(false); cine?.stop(); toast("✗ " + (e.message || e)); btn.disabled = false; starting = false; }
}
const vi = () => locale.lang === "vi";
export function setRoleDealing() { $("#role").textContent = vi() ? "🔐 Đang chia vai…" : "🔐 Dealing roles…"; }
/** Chia vai lỗi khi đã ở trong đảo (mạng / ví từ chối): giữ nguyên ván, cho bấm thử lại. */
export function retryButton(again: () => void) {
  const b = document.createElement("button");
  b.textContent = vi() ? "↻ Chia vai lỗi, bấm để thử lại (Esc để hiện chuột)" : "↻ Dealing failed, click to retry (Esc frees the mouse)";
  b.style.cssText = "position:fixed;left:50%;top:72px;transform:translateX(-50%);z-index:30";
  b.onclick = (e) => { e.stopPropagation(); b.remove(); again(); };
  document.body.appendChild(b);
}
/** Trạng thái của chính mình luôn được ACL cho phép -> phát hiện mình bị giết ngay trong lúc chơi. */
async function pollSelfDeath() {
  if (G.phase !== "play" || G.ghost || awakening()) return;
  try { const [s] = await fetchStatuses([G.slot]); if (s === 0) markDead(G.slot, toast); } catch { /* bỏ qua */ }
}
