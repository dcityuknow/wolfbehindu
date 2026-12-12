import { entities } from "../world/characters";
import { HORSE, HORSES, botFindHorse, botTame, botTameCancel, botMount, botRideStep, botDismount, botCanUse, type HorseT } from "../world/horses";
import { walkTo, pathTarget, resetWalk } from "./walk";
import { waypoints } from "../world/nav";
import { BOT_SPEED, seatPos } from "../config";
import { CAMP, losBlocked } from "../world/island";
import { nearestFreeSeat } from "./seats";
import { busy } from "./hostile";
import { G } from "../state";
import type { Entity } from "../types";

/**
 * BOT LÍNH + NGỰA (solo lẫn PvP — chạy trên máy đang chạy AI, xem aiHere ở net/state.ts):
 *   0 đi tuần ngẫu nhiên (bots.ts) → THẤY ngựa trong tầm (SEE m, không bị vật cản che) →
 *   1 chạy lại gần ngựa → 2 đứng yên thu phục (HORSE.tameTime giây, như người chơi) → 3 leo lên yên →
 *   4 phi ngẫu nhiên giữa các điểm tuần tra (tăng tốc dần tới x3, tự nhảy / nhảy qua vật cản, xem horses.ts › botRideStep) → ngồi đủ lâu thì xuống ngựa, đi bộ tiếp.
 * Có họp: bot đang cưỡi phi thẳng về lửa trại rồi xuống ngựa ngồi vào ghế (không bị oan là gián điệp vì về trễ). Bị bắn / bị choáng / chết / hết ván: xuống ngựa ngay.
 * Chỉ thu phục ngựa HOANG (ngựa người chơi đã thu phục thì bot không đụng tới); mỗi con ngựa chỉ một bot nhắm tới.
 * Tinh chỉnh: SEE (tầm thấy ngựa) · MAX_ENGAGED (tối đa bao nhiêu bot cùng chạy-thu phục-cưỡi, để không biến cả đội thành kỵ binh) · RIDE_T (thời gian cưỡi).
 */
const SEE = 32, MAX_ENGAGED = 5, RIDE_T: [number, number] = [28, 65], REST_T: [number, number] = [35, 85];
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
interface S { mode: 0 | 1 | 2 | 3 | 4; h: HorseT | null; cd: number; scan: number; t: number; ride: number; goal: number }
const st: S[] = entities.map(() => ({ mode: 0, h: null, cd: rnd(8, 24), scan: Math.random() * 0.6, t: 0, ride: 0, goal: 0 }));

/** Khoảng cách từ bot tới thân ngựa (3 vòng tròn dọc thân, giống nearHorse của người chơi). */
function dBody(e: Entity, h: HorseT) {
  let d = 1e9;
  for (const o of [-0.9, 0, 0.9]) d = Math.min(d, Math.hypot(e.x - (h.x + Math.sin(h.rot) * o), e.z - (h.z + Math.cos(h.rot) * o)));
  return d;
}
function release(e: Entity, s: S, forced: boolean, cd: number) {
  if (s.h) { if (s.mode === 2) botTameCancel(s.h); if (s.mode >= 3) botDismount(e.i, forced); }
  s.mode = 0; s.h = null; s.cd = cd; s.t = 0; resetWalk(e.i);
  if (!forced) { e.tx = e.x; e.tz = e.z; e.wait = 0; }   // tới đích giả → bots.ts chọn điểm tuần tra mới ngay
}
/** bots.ts gọi khi bot không còn hành động được (chết / bị choáng / ra khỏi ván / đang ngồi ghế): nhả ngựa. */
export function botHorseLost(e: Entity) { const s = st[e.i]; if (s.mode > 0 || s.h) release(e, s, true, rnd(...REST_T)); }
export const botHorseActive = (i: number) => st[i].mode > 0;

/**
 * Gọi cho từng bot còn hành động được, TRƯỚC logic họp / tuần tra của bots.ts. Trả về true nếu bot đang bận với ngựa trong khung này
 * (bots.ts bỏ qua phần đi bộ). Trả về false: bots.ts xử lý như thường (đi tuần, hoặc — vừa xuống ngựa để dự họp — chạy tới ghế).
 */
export function botHorseUpdate(e: Entity, dt: number): boolean {
  const s = st[e.i], meeting = !!G.call || G.reporter === e.i;
  if (G.phase !== "play") { if (s.mode > 0) release(e, s, true, 10); return false; }
  if (s.mode > 0) {   // kiểm tra còn hợp lệ không
    if (!s.h || !HORSES.includes(s.h) || s.h.dead) { release(e, s, true, rnd(...REST_T)); return false; }
    if (busy(e.i)) { release(e, s, true, rnd(...REST_T)); return false; }                             // cảnh giác / thù địch: bỏ ngựa lo chiến đấu
    if (s.mode <= 2 && !botCanUse(s.h, e.i)) { release(e, s, false, rnd(10, 20)); return false; }     // ngựa đã bị người / bot khác lấy mất
    if (s.mode >= 3 && s.h.bot !== e.i) { release(e, s, true, rnd(10, 20)); return false; }           // người chơi giành ngựa giữa chừng
  }
  if (s.mode === 0) {
    s.cd -= dt; s.scan -= dt;
    if (meeting || s.cd > 0 || s.scan > 0) return false;
    s.scan = rnd(0.45, 0.8);
    if (st.filter((o) => o.mode > 0).length >= MAX_ENGAGED) return false;
    const h = botFindHorse(e.x, e.y, e.z, SEE, e.i, (x) => st.some((o) => o.h === x));
    if (!h || losBlocked(e.x, e.y + 1.6, e.z, h.x, h.y + 1.4, h.z)) return false;                         // chỉ chạy tới khi THẤY ngựa
    s.h = h; s.mode = 1; s.t = 0; resetWalk(e.i);
  }
  const h = s.h!;
  if (s.mode === 1) {   // chạy lại gần ngựa
    if (meeting) { release(e, s, false, 0); return false; }
    s.t += dt; if (s.t > 28) { release(e, s, false, rnd(...REST_T)); return false; }
    if (dBody(e, h) > HORSE.reach * 0.85) { walkTo(e, h.x, h.z, dt, BOT_SPEED * 1.9, 2.5); return true; }
    s.mode = h.tamed ? 3 : 2; s.t = 0; e.vy = 0;
  }
  if (s.mode === 2) {   // đứng yên thu phục
    if (meeting) { release(e, s, false, 0); return false; }
    if (dBody(e, h) > HORSE.reach + 2.2) { botTameCancel(h); s.mode = 1; s.t = 0; return true; }
    e.rot = Math.atan2(h.x - e.x, h.z - e.z); e.aim = 0;
    if (!botTame(e, h, dt)) return true;
    s.mode = 3; s.t = 0;
  }
  if (s.mode === 3) {   // leo lên yên
    if (dBody(e, h) > HORSE.reach + 1.2) { s.mode = 1; s.t = 0; return true; }
    resetWalk(e.i); botMount(e, h); s.mode = 4; s.ride = rnd(...RIDE_T); s.goal = 0; e.tx = h.x; e.tz = h.z;
  }
  // mode 4: đang ngồi trên yên
  let gx: number, gz: number;
  if (meeting) {   // có họp: phi về lửa trại, tới gần (hoặc sắp hết giờ) thì xuống ngựa để bots.ts đưa vào ghế
    const k = nearestFreeSeat(e.x, e.z), p = k >= 0 ? seatPos(k) : { x: CAMP[0], z: CAMP[1] };
    gx = p.x; gz = p.z;
    if (Math.hypot(h.x - gx, h.z - gz) < 7 || (G.call && G.call.t < 6)) { release(e, s, false, rnd(...REST_T)); return false; }
  } else {
    s.ride -= dt; s.goal -= dt;
    if (s.ride <= 0 && h.mt >= 1 && !h.air) { release(e, s, false, rnd(...REST_T)); return false; }   // cưỡi đủ rồi: xuống đi bộ
    if (Math.hypot(e.tx - h.x, e.tz - h.z) < 4 || s.goal <= 0) {                                       // chọn điểm phi tới mới: ngẫu nhiên, ít nhất ~16 m
      const wp = waypoints(); let o = wp[(Math.random() * wp.length) | 0];
      for (let k = 0; k < 6 && Math.hypot(o[0] - h.x, o[1] - h.z) < 16; k++) o = wp[(Math.random() * wp.length) | 0];
      e.tx = o[0]; e.tz = o[1]; s.goal = 26; resetWalk(e.i);
    }
    gx = e.tx; gz = e.tz;
  }
  const [px, pz] = pathTarget(e, gx, gz, dt);
  botRideStep(e, h, dt, px, pz, Math.hypot(gx - h.x, gz - h.z));
  if (h.stk > 2.2) { release(e, s, false, rnd(15, 30)); return false; }   // kẹt lâu (không nhảy qua được) → xuống đi bộ
  return true;
}
