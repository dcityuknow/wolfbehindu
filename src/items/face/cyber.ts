import * as THREE from "three";
import type { Look } from "../../profile/types";
import { T, rbox } from "../../world/smooth";
import type { FaceCtx, ItemMeta } from "../types";
import { arms, mixHex, openTube, rad, wrap, clamp01 } from "./_kit";

/** Kính Cyber Hologram — visor ôm trọn mặt một mảnh, tròng xanh ngọc trong suốt, viền neon, vạch quét + khung HUD hologram lơ lửng. */
export const meta: ItemMeta = { id: "face.cyber", slot: "face", tokenId: 129, rarity: "epic", vi: "Kính Cyber Hologram Trong Suốt", en: "Cyber Hologram Visor" };
export const look: Look = { t: "def", def: { face: { kind: "item", id: meta.id, c: 0x2ee6ff } } };

export function build(c: FaceCtx) {
  const { M, E, GL, yE } = c, A = rad(-66), B = rad(66);
  const k = (u: number) => Math.pow(Math.abs(2 * u - 1), 3);
  const lo = (u: number) => yE - 0.82 + 0.3 * k(u), hi = (u: number) => yE + 0.82 - 0.22 * k(u);
  wrap(c, GL, (x, y) => mixHex(0x7ff8ff, 0x1aa6d8, clamp01((yE + 0.9 - y) / 1.8)), A, B, lo, hi, 0.4, 40, 8);
  for (const [f, r, col, glow] of [[hi, 0.26, 0x0c1822, 0x39f0ff], [lo, 0.2, 0x0c1822, 0x39f0ff]] as const) {   // gờ trên (dày) + gờ dưới
    const pts: THREE.Vector3[] = [], g: THREE.Vector3[] = [];
    for (let i = 0; i <= 28; i++) { const u = i / 28, psi = A + (B - A) * u; pts.push(c.surf(f(u), psi, 0.42)); g.push(c.surf(f(u) + (f === hi ? -0.12 : 0.1), psi, 0.6)); }
    M.add(openTube(pts, r, 5), col); E.add(openTube(g, 0.06, 4), glow);
  }
  for (const v of [0.34, 0.66]) {   // vạch quét ngang trong tròng
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) { const u = 0.06 + 0.88 * (i / 24); pts.push(c.surf(lo(u) + (hi(u) - lo(u)) * v, A + (B - A) * u, 0.47)); }
    E.add(openTube(pts, 0.028, 3), 0xc8ffff);
  }
  for (const s of [-1, 1]) {   // chốt hai bên + gọng đen vạch neon
    const p = c.surf(yE, s * rad(70), 0.45); M.add(new THREE.CylinderGeometry(0.33, 0.33, 0.5, 14).rotateZ(Math.PI / 2), 0x0c1822, T(p.x, p.y, p.z)); E.add(new THREE.CylinderGeometry(0.15, 0.15, 0.56, 12).rotateZ(Math.PI / 2), 0x39f0ff, T(p.x, p.y, p.z));
  }
  arms(c, 0x0c1822, 0.15, 2.2, 0x39f0ff);
  // HUD hologram lơ lửng bên mắt phải: vòng ngắm + 3 vạch dữ liệu
  const hx = 2.6, hy = yE + 1.75, hz = c.surfZ(hx, hy) + 1.0;
  const ring: THREE.Vector3[] = []; for (let i = 0; i < 24; i++) { const t = (i / 24) * Math.PI * 2; ring.push(c.V(hx + Math.cos(t) * 0.55, hy + Math.sin(t) * 0.55, hz)); }
  E.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ring, true), 48, 0.035, 4, true), 0x7ff8ff);
  E.add(rbox(0.07, 0.5, 0.05, 0.02, 1), 0x7ff8ff, T(hx, hy, hz)); E.add(rbox(0.5, 0.07, 0.05, 0.02, 1), 0x7ff8ff, T(hx, hy, hz));
  [[0.9, 0], [0.62, 0.22], [0.78, 0.44]].forEach(([w, dy], i) => E.add(rbox(w, 0.09, 0.05, 0.03, 1), i === 1 ? 0xffd24a : 0x39f0ff, T(hx - 0.2, hy - 0.95 - dy, hz)));
}
