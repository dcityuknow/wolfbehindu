import { isHuman } from "../net/state";
import { entities } from "../world/characters";
import { GRENADE } from "../config";
import { treesNear } from "../world/shootable";
import { groundAt, walkable, CAMP, STATION_XZ, HUT_XZ } from "../world/island";
import { HORSES } from "../world/horses";
import { throwBotGrenade } from "./combat";
import { botNadeCall, busy } from "./hostile";
import { botHorseActive } from "./botHorse";
import { aiHere } from "../net/state";
import { G } from "../state";
import type { Entity } from "../types";

/**
 * BOT LÍNH NÉM BOM MỞ ĐƯỜNG: lâu lâu, bot đang đi tuần mà thấy RỪNG CÂY RẬP RẠP chắn trước mặt (ưu tiên đúng hướng bot đang đi tới) thì dừng lại,
 * quay về phía đó, hô Zama grenade! rồi ném lựu đạn: cây trong vùng nổ trụi lá, gãy thân, bắt lửa (blastTrees / igniteBlast trong combat.ts) → mở lối.
 *  · KHÔNG có độ trễ chung giữa các bot: mỗi bot tự đếm giờ riêng, và khi một bot bắt đầu ném thì mấy bot gần đó (50 %) ném CÙNG LÚC vào cùng khu rừng.
 *  · An toàn: không ném khi người chơi / ngựa / bot khác ở trong vùng nổ, không ném vào lửa trại, trạm nhiệm vụ, nhà, mặt nước.
 *  · Lựu đạn riêng, không trừ vào số lựu đạn chiến đấu của hostile.ts; lựu đạn của bot (bot = true) yếu hơn 40 % với người chơi và không làm đồng đội bị thương.
 * Tinh chỉnh: DENSE (số cây tối thiểu trong bán kính DENSE_R coi là rậm) · FIRST / NEXT (giây giữa các lần ném của MỘT bot) · MAX_PER_BOT.
 */
const DENSE = 5, DENSE_R = 6, FIRST: [number, number] = [30, 80], NEXT: [number, number] = [70, 160], MAX_PER_BOT = 3, WIND: [number, number] = [0.8, 1.1];
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
interface S { cd: number; wind: number; tx: number; tz: number; left: number }
const st: S[] = entities.map(() => ({ cd: rnd(...FIRST), wind: 0, tx: 0, tz: 0, left: MAX_PER_BOT }));
export const botBombCancel = (i: number) => { st[i].wind = 0; };

/** Số cây còn đứng trong DENSE_R quanh (x, z) + tâm của chúng. */
function density(x: number, z: number) {
  let n = 0, cx = 0, cz = 0;
  for (const t of treesNear(x, z, DENSE_R)) if (!t.felled && Math.hypot(t.x - x, t.z - z) <= DENSE_R) { n++; cx += t.x; cz += t.z; }
  return n ? { n, x: cx / n, z: cz / n } : { n: 0, x, z };
}
type C = { n: number; x: number; z: number };
/** Điểm nổ có an toàn không: xa bot, không có người / ngựa / bot khác trong vùng nổ, không phải lửa trại / trạm / nhà / nước. */
function safe(e: Entity, c: C) {
  const d = Math.hypot(c.x - e.x, c.z - e.z), R = GRENADE.radius;
  if (d < 10 || d > 28 || Math.abs(groundAt(c.x, c.z) - e.y) > 6 || !walkable(c.x, c.z)) return false;
  if (Math.hypot(c.x - CAMP[0], c.z - CAMP[1]) < 12) return false;
  for (const [x, z] of STATION_XZ) if (Math.hypot(c.x - x, c.z - z) < 9) return false;
  for (const [x, z] of HUT_XZ) if (Math.hypot(c.x - x, c.z - z) < 8) return false;
  for (const h of HORSES) if (Math.hypot(c.x - h.x, c.z - h.z) < R + 1.5) return false;
  for (const o of entities) {
    if (o.i === e.i || o.dead || o.out) continue;
    const human = o.i === G.slot || isHuman(o.i), dd = Math.hypot(c.x - o.x, c.z - o.z);
    if (human ? dd < R + 4 : dd < 5) return false;
  }
  return true;
}
/** Tìm khu rừng rậm đáng ném: ưu tiên rừng nằm TRÊN ĐƯỜNG tới điểm tuần tra; không có thì (40 %) khu rừng rậm nhất quanh bot. */
function pickTarget(e: Entity): C | null {
  const cs: C[] = [], gx = e.tx - e.x, gz = e.tz - e.z, dd = Math.hypot(gx, gz);
  if (dd > 12) for (let d = 10; d <= Math.min(30, dd); d += 3) { const c = density(e.x + (gx / dd) * d, e.z + (gz / dd) * d); if (c.n >= DENSE) { cs.push(c); break; } }
  if (!cs.length && Math.random() < 0.4) {
    const a0 = Math.random() * Math.PI * 2;
    for (let k = 0; k < 8; k++) { const a = a0 + k * Math.PI / 4, d = rnd(12, 26), c = density(e.x + Math.cos(a) * d, e.z + Math.sin(a) * d); if (c.n >= DENSE + 1) cs.push(c); }
    cs.sort((p, q) => q.n - p.n);
  }
  for (const c of cs) if (safe(e, c)) return c;
  return null;
}
const free = (o: Entity) => aiHere(o.i) && !o.dead && !o.out && o.seat < 0 && o.stun <= 0 && !G.call && G.reporter !== o.i && !busy(o.i) && !botHorseActive(o.i);
function begin(e: Entity, s: S, c: C, wind: number) {
  s.wind = wind; s.tx = c.x; s.tz = c.z; s.cd = rnd(...NEXT); s.left--; e.wait = 0;
}
/**
 * bots.ts gọi cho bot đang rảnh (đi tuần). Trả về true khi bot đang dừng lại chuẩn bị / thực hiện cú ném (bots.ts không cho đi tiếp).
 */
export function botBombTick(e: Entity, dt: number): boolean {
  const s = st[e.i];
  if (s.wind > 0) {   // đang giơ tay: quay về phía khu rừng rồi ném
    s.wind -= dt; e.aim = 0;
    const da = Math.atan2(s.tx - e.x, s.tz - e.z) - e.rot; e.rot += Math.atan2(Math.sin(da), Math.cos(da)) * Math.min(1, dt * 8);
    if (s.wind <= 0) {
      s.wind = 0; e.kick = 1;
      const j = 1.6; throwBotGrenade(e, s.tx + (Math.random() - 0.5) * 2 * j, groundAt(s.tx, s.tz) + 0.4, s.tz + (Math.random() - 0.5) * 2 * j);
      botNadeCall(e.i);
    }
    return true;
  }
  s.cd -= dt;
  if (s.cd > 0 || s.left <= 0 || G.call) return false;
  const c = pickTarget(e);
  if (!c || !safe(e, c)) { s.cd = rnd(5, 12); return false; }   // chưa thấy rừng hợp → thử lại sớm
  begin(e, s, c, rnd(...WIND));
  for (const o of entities) {   // CÙNG LÚC: bot rảnh gần đó (50 %) cũng ném vào khu rừng này, không chờ nhau
    const so = st[o.i];
    if (o.i === e.i || so.wind > 0 || so.left <= 0 || !free(o) || Math.random() > 0.5) continue;
    const jc: C = { n: c.n, x: c.x + (Math.random() - 0.5) * 5, z: c.z + (Math.random() - 0.5) * 5 }, d = Math.hypot(jc.x - o.x, jc.z - o.z);
    if (d < 10 || d > 28) continue;
    begin(o, so, jc, rnd(0.5, 1.6));
  }
  return true;
}
