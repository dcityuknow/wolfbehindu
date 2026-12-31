import * as THREE from "three";
import { scene } from "./scene";
import { entities, me } from "./characters";
import { G } from "../state";
import { NET } from "../net/state";

/** Choáng + hất tung. Không dùng e.stun (đó là trạng thái ngất, hồi dậy sẽ đặt lại máu). Mọi máy giữ cùng bộ đếm để vẽ sao. */
const cc = new Map<number, { t: number; immune: number; fx?: THREE.Group }>();
export const ccStunned = (i: number) => (cc.get(i)?.t ?? 0) > 0;
const starGeo = new THREE.OctahedronGeometry(0.09), starMat = new THREE.MeshBasicMaterial({ color: 0xffe14a });
export function applyCc(v: number, stun: number, air: number) {
  const e = entities[v]; if (!e || e.dead || e.out) return;
  const c = cc.get(v) ?? { t: 0, immune: 0 };
  if (c.immune > 0 || !(stun > 0)) return;
  c.t = Math.min(2, stun); c.immune = c.t + 3; cc.set(v, c);   // miễn nhiễm 3s sau choáng: không khoá cứng nạn nhân
  // chỉ máy sở hữu nạn nhân mới đẩy vận tốc; độ cao tự đồng bộ qua gói trạng thái
  if (air > 0 && e.seat < 0 && (v === G.slot || !NET.on || (v >= NET.humanCount && NET.master === G.slot))) { const b = v === G.slot ? me() : e; b.vy = 6.5; b.y += 0.05; }
}
export function updateCc(dt: number) {
  for (const [v, c] of cc) {
    c.t -= dt; c.immune -= dt; const e = entities[v], on = !!e && c.t > 0 && !e.dead && !e.out;
    if (on) {
      if (!c.fx) { c.fx = new THREE.Group(); for (let k = 0; k < 3; k++) { const s = new THREE.Mesh(starGeo, starMat); s.position.set(Math.sin(k * 2.09) * 0.38, 0, Math.cos(k * 2.09) * 0.38); c.fx.add(s); } scene.add(c.fx); }
      c.fx.position.set(e.x, e.y + 2.15, e.z); c.fx.rotation.y += dt * 7; c.fx.visible = v !== G.slot || e.g.visible;
    } else { c.fx?.removeFromParent(); c.fx = undefined; if (!e || e.dead || e.out) c.t = 0; if (c.immune <= 0) cc.delete(v); }
  }
}
export function resetCc() { for (const c of cc.values()) c.fx?.removeFromParent(); cc.clear(); }
