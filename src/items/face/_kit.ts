import * as THREE from "three";
import type { SB } from "../../world/smooth";
import type { FaceCtx } from "../types";

/** Bộ dụng cụ chung cho các mẫu KÍNH (slot face): vòng khung bám mặt đầu, tròng kính cong theo mặt, gọng gác tai, cầu mũi, màu cầu vồng. Đơn vị PX như mũ. */
export const X0 = 1.6;       // hai tròng cách tâm mặt ±1.6
export const DZ = 0.34;      // khung kính nổi lên khỏi da
export const rad = (d: number) => (d * Math.PI) / 180;
export const hsl = (h: number, s: number, l: number) => new THREE.Color().setHSL(((h % 1) + 1) % 1, s, l).getHex();
export const mixHex = (a: number, b: number, t: number) => {
  const r = ((a >> 16) & 255) * (1 - t) + ((b >> 16) & 255) * t, g = ((a >> 8) & 255) * (1 - t) + ((b >> 8) & 255) * t, bl = (a & 255) * (1 - t) + (b & 255) * t;
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl);
};
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Điểm trên đường siêu-elip (n = 2 tròn · lớn hơn = vuông hơn), t ∈ [0, 2π). */
const se = (t: number, a: number, b: number, n: number): [number, number] => {
  const c = Math.cos(t), s = Math.sin(t);
  return [a * Math.sign(c) * Math.pow(Math.abs(c), 2 / n), b * Math.sign(s) * Math.pow(Math.abs(s), 2 / n)];
};
/** Vòng khép kín quanh (cx, cy), nằm sát mặt đầu (cách da `dz`). */
export function loopPts(c: FaceCtx, cx: number, cy: number, a: number, b: number, n = 2, dz = DZ, steps = 40): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (let i = 0; i < steps; i++) { const [x, y] = se((i / steps) * Math.PI * 2, a, b, n), X = cx + x, Y = cy + y; out.push(c.V(X, Y, c.surfZ(X, Y) + dz)); }
  return out;
}
/** Ống khép kín (khung kính) đi qua các điểm. */
export const closedTube = (pts: THREE.Vector3[], r: number, radial = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, "catmullrom", 0.5), pts.length * 2, r, radial, true);
export const openTube = (pts: THREE.Vector3[], r: number, radial = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.5), Math.max(8, pts.length * 2), r, radial, false);

/** Tròng kính CONG theo mặt đầu (lưới cực, hơi phồng ra trước `bulge` ở giữa). `col` = số hex hoặc hàm màu theo toạ độ. */
export function lens(c: FaceCtx, into: SB, cx: number, cy: number, a: number, b: number, col: number | ((x: number, y: number, z: number) => number), n = 2, dz = DZ, bulge = 0.25) {
  const R = 4, S = 36, pos: number[] = [], idx: number[] = [];
  pos.push(cx, cy, c.surfZ(cx, cy) + dz + bulge);
  for (let r = 1; r <= R; r++) {
    const fr = r / R;
    for (let j = 0; j < S; j++) { const [x, y] = se((j / S) * Math.PI * 2, a * fr, b * fr, n), X = cx + x, Y = cy + y; pos.push(X, Y, c.surfZ(X, Y) + dz + bulge * (1 - fr * fr)); }
  }
  for (let j = 0; j < S; j++) idx.push(0, 1 + j, 1 + ((j + 1) % S));
  for (let r = 1; r < R; r++) for (let j = 0; j < S; j++) {
    const a0 = 1 + (r - 1) * S + j, a1 = 1 + (r - 1) * S + ((j + 1) % S), b0 = 1 + r * S + j, b1 = 1 + r * S + ((j + 1) % S);
    idx.push(a0, b0, a1, a1, b0, b1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  into.add(g, col);
}

/** Dải kính ÔM MẶT liền một mảnh (visor): u chạy ngang theo góc psi, v chạy dọc giữa lo(u) và hi(u). */
export function wrap(c: FaceCtx, into: SB, col: number | ((x: number, y: number, z: number) => number), psiA: number, psiB: number, lo: (u: number) => number, hi: (u: number) => number, off: number, NU = 36, NV = 8) {
  const pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= NU; i++) { const u = i / NU, psi = psiA + (psiB - psiA) * u; for (let j = 0; j <= NV; j++) { const p = c.surf(lo(u) + (hi(u) - lo(u)) * (j / NV), psi, off); pos.push(p.x, p.y, p.z); } }
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = i * (NV + 1) + j, b = a + 1, d = a + NV + 1, e = d + 1; idx.push(a, b, d, b, e, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  into.add(g, col);
}

/** Điểm đường gọng từ mép ngoài tròng (cách tâm `edge`) ra tai. */
export const armPts = (c: FaceCtx, s: number, edge: number, dz = DZ) => {
  const ox = s * (X0 + edge);
  return [c.V(ox, c.yE, c.surfZ(ox, c.yE) + dz), c.surf(c.yE + 0.2, s * rad(70), 0.3), c.surf(c.yE + 0.25, s * rad(88), 0.28), c.surf(c.yE + 0.1, s * rad(100), 0.22)];
};
/** Gọng gác tai cả hai bên; `glow` thêm sợi phát sáng chạy dọc gọng (nổi hơn gọng một chút). */
export function arms(c: FaceCtx, col: number, r = 0.12, edge = 1.3, glow?: number) {
  for (const s of [-1, 1]) {
    c.M.add(openTube(armPts(c, s, edge), r, 5), col);
    if (glow !== undefined) { const ox = s * (X0 + edge); c.E.add(openTube([c.V(ox, c.yE + 0.12, c.surfZ(ox, c.yE) + DZ + 0.1), c.surf(c.yE + 0.32, s * rad(70), 0.4), c.surf(c.yE + 0.37, s * rad(88), 0.38), c.surf(c.yE + 0.22, s * rad(100), 0.32)], r * 0.4, 4), glow); }
  }
}
/** Cầu mũi nối hai tròng. */
export function bridge(c: FaceCtx, col: number, r = 0.1, lift = 0.2) {
  const z = c.surfZ(0, c.yE) + DZ;
  c.M.add(openTube([c.V(-0.35, c.yE + 0.05, z - 0.05), c.V(0, c.yE + lift, z + 0.05), c.V(0.35, c.yE + 0.05, z - 0.05)], r, 5), col);
}
