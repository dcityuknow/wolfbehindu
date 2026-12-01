import * as THREE from "three";
/** Tiện ích dùng chung cho nhân vật voxel + mô hình mịn (nhiễu giá trị, rằn ri, đổi sáng màu). Tách riêng để soldier.ts / robloxHead.ts không import vòng. */
export const PX = 0.056;

/* ───── nhiễu giá trị (không cần thư viện) ───── */
export const hb = (a: number, b: number, c: number, s: number) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 1442695041) + Math.imul(s | 0, 1274126177)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
export const sm = (t: number) => t * t * (3 - 2 * t), lp = (a: number, b: number, t: number) => a + (b - a) * t;
export function vn(x: number, y: number, z: number, s: number) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), fx = sm(x - xi), fy = sm(y - yi), fz = sm(z - zi), g = (a: number, b: number, c: number) => hb(xi + a, yi + b, zi + c, s);
  return lp(lp(lp(g(0, 0, 0), g(1, 0, 0), fx), lp(g(0, 1, 0), g(1, 1, 0), fx), fy), lp(lp(g(0, 0, 1), g(1, 0, 1), fx), lp(g(0, 1, 1), g(1, 1, 1), fx), fy), fz);
}
export const shade = (hex: number, f: number) => { const r = Math.min(255, Math.round(((hex >> 16) & 255) * f)), g = Math.min(255, Math.round(((hex >> 8) & 255) * f)), b = Math.min(255, Math.round((hex & 255) * f)); return (r << 16) | (g << 8) | b; };

export type Fn = (i: number, j: number, k: number, nx: number, ny: number, nz: number) => number;
/** Hoa văn quân phục. plain = gần trơn · blob = rằn ri mảng mềm · pix = mảng vuông 2x2 (digital). */
export function camoFn(pal: number[], kind: string, seed: number, sc = 1): Fn {
  const n = pal.length;
  if (kind === "plain") return (i, j, k) => ((hb(i, j, k, seed) * 0.5 + vn(i / 2.4 / sc, j / 2.4 / sc, k / 2.4 / sc, seed) * 0.5) > 0.8 ? pal[1] : pal[0]);
  return (i, j, k) => {
    let v: number;
    if (kind === "pix") { const a = Math.floor(i / (2 * sc)), b = Math.floor(j / (2 * sc)), c = Math.floor(k / (2 * sc)); v = 0.72 * vn((a * 2) / 3.4, (b * 2) / 3.4, (c * 2) / 3.4, seed) + 0.28 * hb(a, b, c, seed + 9); }
    else v = 0.7 * vn(i / 3.4 / sc, j / 3.4 / sc, k / 3.4 / sc, seed) + 0.3 * vn(i / 1.7 / sc + 5, j / 1.7 / sc, k / 1.7 / sc, seed + 3);
    v = (v - 0.5) * 1.7 + 0.5;
    return pal[Math.max(0, Math.min(n - 1, Math.floor(v * n)))];
  };
}

