import { collide } from "../world/characters";
import { groundAt, STEP } from "../world/island";
import { pushFromLogs } from "../world/debris";
import { requestPath, takePath, cancelPath } from "../world/nav";
import type { Entity } from "../types";

/** Bot đi tới (gx, gz) theo đường A* (leo dốc ≤ 1 khối, tránh vách / biển / vật cản). Trả về khoảng cách còn lại tới đích. */
interface Walk { path: [number, number][]; i: number; gx: number; gz: number; age: number; stuck: number; lx: number; lz: number; wait: boolean; idle: number }
const st = new Map<number, Walk>();
export const resetWalk = (i?: number) => { if (i === undefined) { for (const k of st.keys()) cancelPath(k); st.clear(); } else { cancelPath(i); st.delete(i); } };

/** Phần tìm đường dùng chung: cập nhật A*, trả về điểm kế tiếp phải đi tới + khoảng cách còn lại tới đích. `reach` = bán kính coi là đã tới điểm đường (bot đi bộ 0,7 m · bot cưỡi ngựa rộng hơn). */
function steer(e: Entity, gx: number, gz: number, dt: number, replan: number, reach = 0.7) {
  const dist = Math.hypot(gx - e.x, gz - e.z);
  let s = st.get(e.i);
  s ??= { path: [], i: 0, gx: 1e9, gz: 1e9, age: 99, stuck: 0, lx: e.x, lz: e.z, wait: false, idle: 99 };
  s.age += dt; s.idle += dt;
  const got = takePath(e.i);                                                       // đường A* chạy chia lát ở nền (nav.ts) — nhận khi xong
  if (got) { s.wait = false; s.path = got; s.i = 0; s.idle = 0; if (s.path.length && dist < 1.5) s.path = [[gx, gz]]; }
  if (!s.wait && (Math.hypot(s.gx - gx, s.gz - gz) > 2.5 || s.age > replan || s.stuck > 0.7 || (!s.path.length && s.idle > 0.6))) {
    requestPath(e.i, e.x, e.z, gx, gz); s.wait = true; s.gx = gx; s.gz = gz; s.age = 0; s.stuck = 0;   // đang chờ thì cứ đi theo đường cũ / thẳng tới đích
  }
  st.set(e.i, s);
  while (s.i < s.path.length - 1 && Math.hypot(s.path[s.i][0] - e.x, s.path[s.i][1] - e.z) < reach) s.i++;
  return { s, tgt: (s.path[s.i] ?? [gx, gz]) as [number, number], dist };
}
/** Bot CƯỠI NGỰA: không tự đi mà chỉ hỏi điểm kế tiếp trên đường A* tới (gx, gz) là đâu (ngựa tự di chuyển bằng vật lý của nó, xem horses.ts › botRideStep). */
export function pathTarget(e: Entity, gx: number, gz: number, dt: number): [number, number] {
  const r = steer(e, gx, gz, dt, 5, 3.2);
  const far = r.s.path.length ? r.s.path[Math.min(r.s.path.length - 1, r.s.i + 1)] : null;   // nhìn trước 1 điểm: ngựa chạy nhanh, cua sớm
  return (far && r.dist > 8 ? far : r.tgt) as [number, number];
}
export function walkTo(e: Entity, gx: number, gz: number, dt: number, speed: number, replan = 6): number {
  const dist0 = Math.hypot(gx - e.x, gz - e.z); if (dist0 < 0.05 || (e.freeze ?? 0) > 0) return dist0;   // đang khựng vì trúng đạn: đứng yên
  const { s, tgt } = steer(e, gx, gz, dt, replan);
  const dx = tgt[0] - e.x, dz = tgt[1] - e.z, l = Math.hypot(dx, dz);
  if (l > 0.02) {
    // NHẢY: phía trước (≤ ~1,2 m) có bậc cao hơn 1 khối → nhảy lên (lực nhảy bằng người chơi; trên không được leo tối đa 2 khối, xem constrain trong characters.ts)
    const gy0 = groundAt(e.x, e.z), ux = dx / l, uz = dz / l;
    if (e.y <= gy0 + 0.05 && e.vy <= 0) for (let t = 0.3; t <= 1.2; t += 0.3) if (groundAt(e.x + ux * t, e.z + uz * t) - gy0 > STEP + 0.01) { e.vy = 5.6; break; }
    if (e.y <= gy0 + 0.05 && e.vy <= 0 && pushFromLogs({ x: e.x + ux * 0.7, z: e.z + uz * 0.7 }, e.y, 0.35)) e.vy = 5.6;   // khúc gỗ chắn trước mặt: Bot nhảy qua
    const k = Math.min(speed * dt, l) / l; e.x += dx * k; e.z += dz * k; e.rot = Math.atan2(dx, dz);
  }
  collide(e);
  // kẹt: gần như không nhích được dù đang đi → tính lại đường
  const moved = Math.hypot(e.x - s.lx, e.z - s.lz); s.lx = e.x; s.lz = e.z;
  s.stuck = moved < speed * dt * 0.2 ? s.stuck + dt : 0;
  return Math.hypot(gx - e.x, gz - e.z);
}
