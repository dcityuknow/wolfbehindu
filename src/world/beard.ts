import * as THREE from "three";
import { shade, hb } from "./vxutil";
import { SB, superRound, T } from "./smooth";
import { strand } from "./hairStyles";

/** RÂU RIA (toạ độ đầu, PX). Màu theo màu tóc. Miệng nằm quanh y = 1.5 và há xuống dưới → râu luôn chừa khoảng |x| < 1.4, y 0.75…1.7. */
export const BEARD_STYLES = ["stubble", "mustache", "handlebar", "fu_manchu", "goatee", "chinstrap", "mutton", "full", "viking", "sage"] as const;
export type BeardStyle = (typeof BEARD_STYLES)[number];
type Surf = (y: number, psi: number, off?: number) => THREE.Vector3;
type Col = (x: number, y: number, z: number) => number;

const D = Math.PI / 180;
const lerp = (a: number, b: number, t: number) => a + (b - a) * Math.min(1, Math.max(0, t));
/** Mép trên của râu quai nón theo góc (độ, 0 = chính diện): dưới môi → khoé miệng → má → tóc mai. */
const jawTop = (d: number) => (d < 22 ? 0.72 : d < 38 ? lerp(0.72, 1.6, (d - 22) / 16) : d < 70 ? lerp(1.6, 1.95, (d - 38) / 32) : lerp(1.95, 3.5, (d - 70) / 14));

/** Mảng râu ôm mặt: psi trong [a0, a1] độ, cao từ lo(psi) tới hi(psi), dày `off`. */
function patch(surf: Surf, a0: number, a1: number, lo: (d: number) => number, hi: (d: number) => number, off: number): THREE.BufferGeometry {
  const NU = 48, NV = 10, pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= NU; i++) {
    const deg = a0 + ((a1 - a0) * i) / NU, d = Math.abs(deg), y0 = lo(d), y1 = Math.max(y0, hi(d));
    for (let j = 0; j <= NV; j++) {
      const v = j / NV, edge = Math.min(1, v * 5, (1 - v) * 5, i / 3, (NU - i) / 3);   // mép mỏng dần, áp sát da
      const p = surf(y0 + (y1 - y0) * v, deg * D, 0.02 + off * Math.max(0, edge)); pos.push(p.x, p.y, p.z);
    }
  }
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = i * (NV + 1) + j, b = a + 1, c = a + NV + 1, e = c + 1; idx.push(a, c, b, b, c, e); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

export function addBeard(M: SB, style: unknown, hair: number, skin: number, surf: Surf) {
  if (!(BEARD_STYLES as readonly unknown[]).includes(style)) return;   // dữ liệu từ mạng có thể lạ
  const col: Col = (x, y, z) => shade(hair, 0.86 + 0.28 * (hb(Math.floor(x * 5), Math.floor(y * 5), Math.floor(z * 5), 23) - 0.5));
  const dark: Col = (x, y, z) => shade(col(x, y, z), 0.72);
  const mixed: Col = (x, y, z) => { const t = 0.45 + 0.4 * hb(Math.floor(x * 7), Math.floor(y * 7), Math.floor(z * 7), 31), c = (s: number) => Math.round(((skin >> s) & 255) * (1 - t) + ((hair >> s) & 255) * t); return (c(16) << 16) | (c(8) << 8) | c(0); };
  const lock = (pts: THREE.Vector3[], w: number, h: number, c: Col = col, spiky = true) => M.add(strand(pts, w, h, spiky, 14, 6), c);
  const S = (y: number, deg: number, off: number) => surf(y, deg * D, off);
  /** ria mép: hai nửa từ dưới mũi toả sang hai bên; pts = [góc, y, lệch] */
  const stache = (pts: [number, number, number][], w: number, h: number) => { for (const s of [-1, 1]) lock(pts.map(([a, y, o]) => S(y, s * a, o)), w, h); };
  const basicStache = () => stache([[0, 1.83, 0.22], [12, 1.86, 0.28], [23, 1.72, 0.2], [32, 1.45, 0.1]], 0.3, 0.17);
  const shell = (off: number, c: Col = col, bottom = 0.06) => M.add(patch(surf, -88, 88, () => bottom, jawTop, off), c);
  /** chùm râu rủ từ cằm xuống */
  const hang = (end: number, n: number, spread: number) => {
    for (let i = 0; i < n; i++) {
      const f = (i / (n - 1)) * 2 - 1, root = S(0.6, f * spread, 0.15), y = end + Math.abs(f) * 1.3 + (i % 2) * 0.25;
      lock([root, V(root.x * 1.02, 0, root.z + 0.55), V(root.x * 0.8, y * 0.55, 3.0 - Math.abs(f) * 0.5), V(root.x * 0.35, y, 2.85 - Math.abs(f) * 0.6)], 0.46, 0.34, i % 3 ? col : dark);
    }
  };
  switch (style as BeardStyle) {
    case "stubble": shell(0.03, mixed); M.add(patch(surf, -30, 30, () => 1.68, () => 1.98, 0.03), mixed); break;
    case "mustache": basicStache(); break;
    case "handlebar": stache([[0, 1.83, 0.22], [13, 1.74, 0.34], [27, 1.52, 0.3], [40, 1.62, 0.28], [42, 2.0, 0.3], [36, 2.15, 0.28]], 0.24, 0.16); break;
    case "fu_manchu": basicStache(); stache([[21, 1.72, 0.22], [27, 1.15, 0.24], [27, 0.45, 0.3], [24, -0.35, 0.55], [23, -1.1, 0.55]], 0.17, 0.14); break;
    case "goatee": basicStache(); M.add(patch(surf, -25, 25, () => 0.06, () => 0.74, 0.22), col);
      for (const a of [-12, 0, 12]) lock([S(0.5, a, 0.15), S(0.15, a * 0.8, 0.35), V(a * 0.02, -0.6, 2.75)], 0.32, 0.24); break;
    case "chinstrap": M.add(patch(surf, -92, 92, () => 0.06, (d) => (d < 60 ? 0.55 : lerp(0.55, 3.6, (d - 60) / 25)), 0.14), col); break;
    case "mutton": basicStache(); for (const s of [-1, 1]) M.add(patch(surf, s < 0 ? -92 : 34, s < 0 ? -34 : 92, (d) => lerp(0.8, 1.8, (d - 60) / 30), (d) => lerp(1.8, 3.8, (d - 45) / 35), 0.28), col); break;
    case "full": shell(0.28); basicStache(); hang(-2.1, 9, 30); break;
    case "viking": shell(0.34); stache([[0, 1.83, 0.24], [18, 1.82, 0.36], [31, 1.3, 0.34], [33, 0.35, 0.45], [31, -0.9, 0.7]], 0.34, 0.24); hang(-1.3, 7, 42);
      for (let s = 0; s < 3; s++) lock(Array.from({ length: 16 }, (_, k) => { const t = k / 15, a = t * Math.PI * 5 + (s * Math.PI * 2) / 3, r = 0.34 * (1 - 0.4 * t); return V(Math.sin(a) * r, -0.5 - 2.3 * t, 3.05 + Math.cos(a) * r * 0.6); }), 0.26, 0.24, [col, dark, col][s], false);
      for (const y of [-2.5]) M.add(superRound(0.75, 0.42, 0.7, 2.4, 2.4, 16, 10), 0xd9b13b, T(0, y, 3.05)); break;
    case "sage": shell(0.2); stache([[0, 1.83, 0.22], [17, 1.85, 0.34], [33, 1.3, 0.32], [38, 0.3, 0.4], [40, -1.2, 0.65]], 0.25, 0.18); hang(-3.4, 9, 36); break;
  }
}
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
