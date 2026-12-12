/**
 * Nhà thờ Đức Bà Paris (Notre-Dame de Paris) — dựng bằng khối voxel đúng phong cách Lost Island.
 *
 * - Dùng lại VoxelBatch / Glow / hash của game → mọi khối là cube 1 m, pixel-texture 8×8, màu nhiễu nhẹ, 1 InstancedMesh.
 * - Kích thước theo ảnh tham khảo: dài ≈128 m · rộng 48 m (tính cả trụ chống) · 2 tháp chuông cao 69 m · mũi tháp nhọn (flèche) cao 91 m.
 * - Hệ toạ độ: 1 đơn vị = 1 m, y = lên, x = Đông, z = Nam (+z). Mặt tiền hướng về −z (z = 0), cung thánh ở +z.
 *   Gốc (0,0,0) của Group = chính giữa toà nhà, ngay trên mặt đất.
 * - Bên trong rỗng: cổng chính mở, gian giữa có VÒM SƯỜN (rib vault) cao ≈39 m, hàng cột vòm nhọn (arcade) + triforium,
 *   cửa sổ kính màu phát sáng nhìn được từ bên trong, cột tròn có đầu cột lá, sàn ô thoi, ghế gỗ mặt cói, bể nước thánh,
 *   bàn thờ + thánh giá, nến, đèn chùm đồng treo dây đỏ.
 *
 * Bản nâng cấp:
 *   • Đá ngoại thất: màu sa thạch ấm + vết ố nâu/xám rêu + bồ hóng chân tường + VỆT MƯA chảy dưới gờ/mái đua/thú đá (finish()).
 *   • Mái có dormer (cửa sổ mái có đầu hồi, kính sáng) dọc gian giữa, cánh ngang và vòng cung thánh.
 *   • Mũi tháp (pinnacle) trên trụ chống, trụ mặt tiền, 4 góc mỗi tháp chuông, kim nhọn trên chóp tháp; mũi tháp chính thêm 4 tháp nhỏ.
 *   • Thú đá: gargoyle chìa nước ở trụ chống / lan can / tháp chuông, chimera ngồi trên lan can tháp.
 *   • Nội thất: vòm sườn gian giữa & cung thánh (vòm bán cầu), vòm giao cánh ngang, vòm trần hành lang bên,
 *     hàng cột vòm nhọn 2 bên gian giữa + cột nhỏ vươn lên chân vòm + triforium; cửa sổ/hoa hồng khoét xuyên tường để thấy kính sáng từ trong.
 *
 * Dùng:   const nd = buildNotreDame();  scene.add(nd.group);  // mỗi khung: nd.update(t)
 * Thu nhỏ nếu đảo quá chật: nd.group.scale.setScalar(0.5)
 *
 * Phần sinh khối (generateNotreDame) thuần toán học, không phụ thuộc three/DOM → chạy thử được bằng node.
 */
import * as THREE from "three";
import { hash } from "./noise";
import { VoxelBatch, Glow, voxMat, type GlowItem } from "./voxel";

/* ───────────── Bảng màu ───────────── */
const C = {
  stone: 0xd8c8a2, stoneD: 0xbcaa83, stoneL: 0xe8dcbd, stoneW: 0xa69470,       // sa thạch Paris: be ấm (sẽ được phong hoá ở finish())
  slate: 0x687d94, lead: 0x56636b, deck: 0x727f86,
  glassD: 0x252c3a, glassB: 0x2f4d80, glassL: 0x4a74b0,
  wood: 0x5a3b22, woodL: 0x7a5232, gold: 0xe3b23c, red: 0xb03a2e, purple: 0x6a3a8c, green: 0x2f7a4b,
  copper: 0x4f8f73, spire: 0x363f3b, dark: 0x2a2620,
  vault: 0xe0d6ba, rib: 0xf1e9d0,
  plinth: 0x6b6258, plinthEdge: 0x4a423b, plaza1: 0x9a8f7e, plaza2: 0x8a806f, floor1: 0xcfbf9c, floor2: 0xa8977a,
  tileL: 0xe6e1d3, tileD: 0x596070,                                                  // gạch lát ô thoi: trắng ngà / xám xanh
  chairFrame: 0x6b4026, chairBack: 0x8a5230, straw: 0xc9a45c,                        // ghế gỗ mặt cói
  brass: 0xd9a93a, bronze: 0x3a322a, water: 0x7a664a, cord: 0xb03a2e,                // đèn chùm đồng, bể nước thánh, dây đỏ
};
const shade = (c: number, k: number) => {
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return (f((c >> 16) & 255) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255);
};
const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);
const mix = (a: number, b: number, t: number) => {
  t = clamp01(t);
  const f = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return (f(16) << 16) | (f(8) << 8) | f(0);
};
const sstep = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Hash số nguyên → [0,1) và value-noise 3D (tự chứa, không phụ thuộc ./noise → kết quả ổn định). */
const ih = (x: number, y: number, z: number, s = 0) => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1274126177) ^ Math.imul(s | 0, 144665);
  h = Math.imul(h ^ (h >>> 13), 1103515245); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
};
const vn = (x: number, y: number, z: number, s = 0) => {
  const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z);
  const fx = x - x0, fy = y - y0, fz = z - z0;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), sz = fz * fz * (3 - 2 * fz);
  const c = (i: number, j: number, k: number) => ih(x0 + i, y0 + j, z0 + k, s);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  return l(
    l(l(c(0, 0, 0), c(1, 0, 0), sx), l(c(0, 1, 0), c(1, 1, 0), sx), sy),
    l(l(c(0, 0, 1), c(1, 0, 1), sx), l(c(0, 1, 1), c(1, 1, 1), sx), sy), sz);
};

/** Màu đá nền (chỉ nhiễu nhẹ từng khối). Toàn bộ phong hoá nằm ở finish() cuối pipeline. */
const st = (x: number, y: number, z: number, base = C.stone) =>
  shade(base, 0.94 + 0.12 * hash(x * 0.9 + z * 0.37, y * 1.1 + z * 0.53, 5));
/** Nhận diện màu "họ đá" (ấm, đủ sáng) và màu "lạnh" (phiến/chì/mái). */
const isStone = (c: number) => { const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255; return r >= g && g >= b && r >= 0x78 && b >= r * 0.6; };
const isCool = (c: number) => (c & 255) > ((c >> 16) & 255) + 6;

/** Cửa hông mở được (2 cánh gỗ). Toạ độ theo ô lưới thô: x = ô cửa (độ dày 1), z0..z1 (loại trừ z1) = bề rộng, h = cao (m), dir = +1 nếu gian trong nằm về phía +x (mặt W), −1 (mặt E). */
export interface NDDoor { face: Face; x: number; z0: number; z1: number; h: number; dir: 1 | -1 }
/** Đồ nội thất chặn đường (hình chữ nhật ô lưới thô, z1 tính cả): ghế dài, bể nước thánh, bàn thờ. */
export interface NDProp { x0: number; x1: number; z0: number; z1: number }
/** Một bộ phận ghế (khối 1 m): k = 0 chân/lưng dưới · 1 lưng trên · 2 mặt ngồi cói. (x,y,z) = ô lưới thô; c = màu đã phong hoá. */
export interface NDChairPart { k: 0 | 1 | 2; x: number; y: number; z: number; c: number }
/** Một chiếc ghế — được tách khỏi mesh gộp của nhà thờ để bắn gãy / vỡ từng bộ phận (world/ndBreak.ts). */
export interface NDChair { parts: NDChairPart[] }
/** Một ô kính màu (toạ độ cục bộ của group, h = nửa cạnh) — bắn vào thì vỡ (world/ndBreak.ts). */
export interface NDGlassCell { x: number; y: number; z: number; h: number; color: number; it: GlowItem; dead: boolean; stamp: number }
export interface NDGlow { x: number; y: number; z: number; s: number; color: number; speed: number; phase: number; min: number }

/* ───────────── Lưới voxel ───────────── */
const NX = 64, NY = 100, NZ = 140, OX = 32, OY = 1, OZ = 8;      // x ∈ [-32,32) · y ∈ [-1,99) · z ∈ [-8,132)
class Grid {
  a = new Uint32Array(NX * NY * NZ);
  glass: NDGlow[] = [];                                   // kính màu phát sáng (hoa hồng, cửa sổ, dormer)
  private i(x: number, y: number, z: number) { return ((y + OY) * NZ + (z + OZ)) * NX + (x + OX); }
  inb(x: number, y: number, z: number) { const ix = x + OX, iy = y + OY, iz = z + OZ; return ix >= 0 && ix < NX && iy >= 0 && iy < NY && iz >= 0 && iz < NZ; }
  set(x: number, y: number, z: number, c: number) { if (this.inb(x, y, z)) this.a[this.i(x, y, z)] = (c & 0xffffff) | 0x1000000; }
  has(x: number, y: number, z: number) { return this.inb(x, y, z) && this.a[this.i(x, y, z)] !== 0; }
  del(x: number, y: number, z: number) { if (this.inb(x, y, z)) this.a[this.i(x, y, z)] = 0; }
  recolor(x: number, y: number, z: number, c: number) { if (this.has(x, y, z)) this.set(x, y, z, c); }
  col(x: number, y: number, z: number) { return this.a[this.i(x, y, z)] & 0xffffff; }
  /** Thay ô đá bằng 1 khối kính phát sáng (Glow) — nhìn như kính màu có nắng xuyên qua. */
  lit(x: number, y: number, z: number, color: number) {
    if (!this.has(x, y, z)) return;
    this.del(x, y, z); this.glass.push({ x: x + 0.5, y: y + 0.5, z: z + 0.5, s: 0.97, color, speed: 0, phase: 0, min: 1 });
  }
}

/* ───────────── Hằng số kích thước ───────────── */
const ZT = 69;            // tâm cánh ngang (transept) theo z
const ZA = 105;           // tâm vòng cung thánh (apse)
const ZC = 64;            // dịch z để Group nằm giữa toà nhà
const bodyDist = (cx: number, cz: number) => (cz <= ZA ? Math.abs(cx) : Math.hypot(cx, cz - ZA));
/** Khoảng cách dọc theo tường (để chia răng cưa lan can, cả trên đoạn thẳng lẫn vòng cung). */
const arcS = (cx: number, cz: number, r: number) => (cz <= ZA ? cz : ZA + r * (Math.PI / 2 - Math.atan2(Math.abs(cx), cz - ZA)));
/** Vòm nhọn Gothic: dx = lệch ngang so với tâm, h = độ cao tính từ chân vòm, w = bề rộng. */
const inPointed = (dx: number, h: number, w: number) => h >= 0 && Math.hypot(Math.abs(dx) + w / 2, h) <= w;
const archH = (w: number) => Math.round(w * 0.866);

/** Vòm sườn gian giữa: vòm nhọn đều, nhịp 12 m, chân vòm y=29, đỉnh ≈39. d = khoảng cách tới trục. */
const VS = 29;
const vaultTop = (d: number) => VS + Math.sqrt(Math.max(0, 144 - (d + 6) * (d + 6)));
/** Vòm cánh ngang (nhịp 10 m, chân vòm y=22, đỉnh ≈30.7). */
const tvTop = (dz: number) => 22 + Math.sqrt(Math.max(0, 100 - (dz + 5) * (dz + 5)));
/** Cung nhọn kiểu lancet: cao tại giữa = spring + H, thu về spring ở mép. */
const archTop = (u: number, half: number, spring: number, H: number) => spring + H * Math.pow(Math.max(0, 1 - Math.abs(u) / half), 0.65);

/**
 * Chia nhịp tường. Đoạn thẳng: nhịp 8 m, tim trụ ở z = 17+8k (khớp trụ chống bên ngoài).
 * Cung thánh: nhịp 30°, trụ ở 0°, ±30°, ±60°, ±90° (khớp trụ chống toả tia).
 * Trả về n = số thứ tự nhịp, u = toạ độ dọc tường (m, 0 = giữa nhịp), len = độ dài nhịp.
 */
function bay(cx: number, cz: number, r: number) {
  if (cz <= ZA) { const t = cz - 17, k = Math.floor(t / 8); return { n: k, u: t - 8 * k - 4, len: 8 }; }
  const deg = (Math.atan2(Math.abs(cx), cz - ZA) * 180) / Math.PI;
  const k = Math.floor(deg / 30);
  return { n: 100 + k, u: ((deg - 30 * k - 15) * Math.PI / 180) * r, len: (r * Math.PI) / 6 };
}
/** Nhịp sát cánh ngang → bỏ cửa sổ (để không bị cắt dở). */
const skipBay = (n: number) => n < 100 && Math.abs(21 + 8 * n - ZT) < 12;

/**
 * Nhịp NGOẠI THẤT mặt bên (đúng ảnh tham khảo, khác nhịp nội thất 8 m): gian giữa 8 nhịp ≈ 5,5 m (z 14..58), cung thánh đoạn thẳng 5 nhịp ≈ 5,4 m (z 78..105),
 * vòng cung 30°. null = tường trơn (sát tháp chuông / cánh ngang). n = số thứ tự nhịp, u = vị trí dọc tường (0 = giữa nhịp), len = bề rộng nhịp.
 */
const NAVE0 = 14, NAVE1 = 58, CH0 = 78;
function exBay(cx: number, cz: number, r: number): { n: number; u: number; len: number } | null {
  if (cz > ZA) { const deg = (Math.atan2(Math.abs(cx), cz - ZA) * 180) / Math.PI, k = Math.min(4, Math.floor(deg / 18)); return { n: 100 + k, u: ((deg - 18 * k - 9) * Math.PI / 180) * r, len: (18 * Math.PI / 180) * r }; }
  if (cz >= NAVE0 && cz < NAVE1) { const p = (NAVE1 - NAVE0) / 8, t = cz - NAVE0, k = Math.floor(t / p); return { n: k, u: t - p * k - p / 2, len: p }; }
  if (cz >= CH0 && cz <= ZA) { const p = (ZA - CH0) / 5, t = cz - CH0, k = Math.min(4, Math.floor(t / p)); return { n: 50 + k, u: t - p * k - p / 2, len: p }; }
  return null;
}
/** Tim trụ chống ngoài (ranh giới nhịp) và tâm nhịp (cho mái dormer / thú đá). */
const PIERS_Z = [...Array.from({ length: 8 }, (_, k) => NAVE0 + 5.5 * (k + 1)), ...Array.from({ length: 6 }, (_, k) => CH0 + 5.4 * k)];
const BAYS_Z = [...Array.from({ length: 8 }, (_, k) => NAVE0 + 5.5 * (k + 0.5)), ...Array.from({ length: 5 }, (_, k) => CH0 + 5.4 * (k + 0.5))];

/** Ô (x,y,z) có nằm trong thể tích nội thất đã khoét không (gian giữa + vòm, hành lang bên, cánh ngang). */
function interiorAir(x: number, y: number, z: number): boolean {
  const cx = x + 0.5, cz = z + 0.5;
  if (y < 0 || cz < 4 || cz >= 122) return false;
  const d = bodyDist(cx, cz);
  if (d < 15 && y < 20) return true;
  if (d < 6 && y + 0.5 < vaultTop(d)) return true;
  const dz = Math.abs(cz - ZT);
  return Math.abs(cx) < 18 && dz < 5 && y + 0.5 < tvTop(dz);
}

/* ───────────── Kính màu ───────────── */
const LIT = [0x3468bd, 0x2a55a3, 0x4b80cf];
const STAIN = [0x3468bd, 0x2a55a3, 0x4b80cf, 0x3468bd, 0xd9503f, 0xe3b23c, 0x8f55c8, 0x3fa56a];
/** Màu từng ô kính 2×2 trong 1 cửa sổ (xanh chủ đạo, điểm đỏ / vàng / tím / lục). */
const stain = (n: number, ku: number, y: number, s: number) => STAIN[Math.floor(ih(n * 13 + s, ku >> 1, y >> 1, 61) * STAIN.length) % STAIN.length];

/* ───────────── Mặt tường (để khoét cửa/cửa sổ/hoa hồng trên 4 hướng) ───────────── */
type Face = "N" | "S" | "W" | "E";
interface Box { x0: number; x1: number; z0: number; z1: number }
/** Ô ở độ sâu k kể từ mặt ngoài; u = toạ độ dọc mặt (x với N/S, z với W/E). */
function fc(face: Face, b: Box, u: number, k: number): [number, number] {
  if (face === "N") return [u, b.z0 + k];
  if (face === "S") return [u, b.z1 - 1 - k];
  if (face === "W") return [b.x0 + k, u];
  return [b.x1 - 1 - k, u];
}

/**
 * Hoa hồng (rose window): nan hoa đá + kính màu theo vòng/góc, viền đá sáng quanh.
 * through > 0: khoét thêm `through` lớp phía sau kính → nhìn thấy kính sáng từ bên trong toà nhà.
 */
function rose(g: Grid, face: Face, b: Box, uc: number, yc: number, R: number, depth = 2, through = 0) {
  const n = 12;
  for (let u = Math.floor(uc - R - 2); u <= Math.ceil(uc + R + 2); u++) for (let y = Math.floor(yc - R - 2); y <= Math.ceil(yc + R + 2); y++) {
    const dx = u + 0.5 - uc, dy = y + 0.5 - yc, r = Math.hypot(dx, dy);
    if (r > R + 1.2) continue;
    if (r >= R) { const [x, z] = fc(face, b, u, 0); g.recolor(x, y, z, C.stoneL); continue; }   // viền sáng
    for (let k = 0; k < depth; k++) { const [x, z] = fc(face, b, u, k); g.del(x, y, z); }
    for (let k = depth + 1; k <= depth + through; k++) { const [x, z] = fc(face, b, u, k); g.del(x, y, z); }   // hầm sau kính (nhìn từ trong)
    const [gx, gz] = fc(face, b, u, depth);
    const ang = Math.atan2(dy, dx) + Math.PI, sector = Math.floor(ang / (Math.PI * 2 / n)), loc = ang / (Math.PI * 2 / n) - sector;
    const hub = r < R * 0.22;
    const spoke = !hub && Math.min(loc, 1 - loc) * (Math.PI * 2 / n) * r < 0.42;              // nan hoa dày ≈1 khối
    const ringLine = !hub && Math.abs(r - R * 0.58) < 0.45;
    if (spoke || ringLine) { g.recolor(gx, y, gz, C.stoneL); continue; }
    let c: number;
    if (hub) c = 0xf6c84a;
    else if (r < R * 0.5) c = sector & 1 ? 0xd9503f : 0x4a86e0;
    else if (r < R * 0.78) c = sector & 1 ? 0x3b72c8 : 0x8f55c8;
    else c = (sector + (loc > 0.5 ? 1 : 0)) & 1 ? 0x3fa56a : 0xd9503f;
    g.lit(gx, y, gz, c);
  }
}

/** Cổng nhọn nhiều lớp (archivolt) + tympanum chạm nổi. rings = các bề rộng từ ngoài vào trong, sâu dần 1,2,3… */
function portal(g: Grid, face: Face, b: Box, uc: number, rings: number[], spring: number, doorW: number, doorH: number, open: boolean) {
  const wmax = rings[0], last = rings.length;
  for (let u = Math.floor(uc - wmax); u <= Math.ceil(uc + wmax); u++) for (let y = 0; y < spring + archH(wmax) + 2; y++) {
    const dx = u + 0.5 - uc, h = y + 0.5 - spring;
    let depthHere = 0;
    for (let k = 0; k < rings.length; k++) {
      const w = rings[k];
      const inside = h < 0 ? Math.abs(dx) < w / 2 : inPointed(dx, h, w);
      if (inside) depthHere = k + 1;
    }
    if (!depthHere) continue;
    for (let k = 0; k < depthHere; k++) { const [x, z] = fc(face, b, u, k); g.del(x, y, z); }
    // mặt chạm nổi ở đáy lớp: xen kẽ sáng/tối như tượng thánh trong archivolt
    const [fx, fz] = fc(face, b, u, depthHere);
    if (depthHere < last) g.recolor(fx, y, fz, ((u + y) & 1) === 0 ? C.stoneL : shade(C.stoneW, 0.95));
    else if (y >= doorH) {                                                                // tympanum: các dải phù điêu
      const band = (y - doorH) % 4;
      g.recolor(fx, y, fz, band === 0 ? shade(C.stoneW, 0.95) : band === 3 ? C.stoneD : ((u + band) & 1) === 0 ? C.stoneL : C.stoneW);
    }
  }
  // cửa ra vào
  for (let u = Math.floor(uc - doorW / 2); u < Math.ceil(uc + doorW / 2); u++) for (let y = 0; y < doorH; y++) {
    const dx = u + 0.5 - uc; if (Math.abs(dx) >= doorW / 2) continue;
    const clear = last + 1;                                                                  // cổng chính: khoét xuyên vào gian giữa · cổng phụ: cánh cửa gỗ thụt vào
    for (let k = 0; k < clear; k++) { const [x, z] = fc(face, b, u, k); g.del(x, y, z); }
    if (!open) { const [x, z] = fc(face, b, u, clear); g.del(x, y, z); }                     // cánh cửa gỗ KHÔNG còn là khối tĩnh: world/nddoors.ts dựng 2 cánh động (bấm E để mở)
  }
}

/* ───────────── Thú đá & mũi tháp ───────────── */
/** Gargoyle chìa nước: (x,y,z) = ô cuối cùng của tường, (dx,dz) = hướng ra ngoài (trục chính). Dài 5 ô, đầu thú có sừng + mắt. */
function gargoyle(g: Grid, x: number, y: number, z: number, dx: number, dz: number) {
  const px = -dz, pz = dx;
  const c = (r: number, o: number, yy: number, col: number = C.stoneD) =>
    g.set(x + dx * r + px * o, y + yy, z + dz * r + pz * o, shade(col, 0.9 + 0.18 * hash(r * 3 + o + x * 0.37, yy + y, z * 0.53 + 77)));
  for (let r = 1; r <= 3; r++) { c(r, 0, 0); if (r < 3) c(r, 0, 1); }                       // thân cong (lưng)
  for (let o = -1; o <= 1; o++) { c(4, o, 0, C.stone); c(4, o, 1, C.stone); }                 // đầu
  c(5, 0, 0, C.stone); c(5, 0, -1, C.stoneW);                                                // mõm + hàm dưới (há miệng)
  c(4, -1, 2); c(4, 1, 2);                                                                   // sừng
  c(4, -1, 1, C.dark); c(4, 1, 1, C.dark);                                                   // mắt
  c(2, -1, 1); c(2, 1, 1);                                                                   // vai
}
/**
 * Dormer — cửa sổ mái có đầu hồi nhô ra khỏi mái dốc.
 * (px,pz) = tâm mặt trước · (ux,uz) = hướng ra ngoài · df = khoảng cách mặt trước tới trục mái · R = nửa bề rộng mái (đỉnh mái tại dist=0).
 * Rộng 4, sâu 6, mặt trước có cửa sổ lõm (kính sáng), đầu hồi lợp phiến xanh, đỉnh có chóp đá.
 */
function dormer(g: Grid, px: number, pz: number, ux: number, uz: number, df: number, R: number) {
  const base = Math.floor(32 + (R - df) * 1.43);                                             // ô mái cao nhất tại mặt trước
  for (let x = Math.floor(px) - 8; x <= Math.floor(px) + 8; x++) for (let z = Math.floor(pz) - 8; z <= Math.floor(pz) + 8; z++) {
    const cx = x + 0.5, cz = z + 0.5, rx = cx - px, rz = cz - pz;
    const t = rx * ux + rz * uz, v = -rx * uz + rz * ux, av = Math.abs(v);
    if (av >= 2 || t >= 0.5 || t < -5.5) continue;
    const front = t >= -0.5, win = av < 1, top = base + 7 - Math.floor(av);
    for (let y = base - 3; y < top; y++) {
      if (g.has(x, y, z)) continue;
      if (front && win && y >= base + 2 && y <= base + 4) continue;                          // ô cửa sổ lõm
      const c = y >= top - 1
        ? shade(C.slate, ((x + z) & 1 ? 1 : 0.88) + 0.05 * hash(x, y, z))                   // mái đầu hồi
        : front && y === base + 1 ? st(x, y, z, C.stoneL) : st(x, y, z, front ? C.stoneL : C.stone);
      g.set(x, y, z, c);
    }
    if (win && t >= -1.5 && t < -0.5) for (let y = base + 2; y <= base + 4; y++) g.lit(x, y, z, LIT[(x + z + y) % 3] + 0x101010);   // kính sau ô lõm
    if (front && win) g.set(x, top, z, st(x, top, z, C.stoneL));                             // chóp đá trên đỉnh
  }
}

/* ───────────── Trụ chống + vòm bay (flying buttress) ───────────── */
/** (ox,oz) = tâm vòng; (ux,uz) = hướng đơn vị từ tâm ra trụ. Tường ngoài bán kính 17, tường giữa 10 → trụ 17..23, vòm bay 22→10. */
function flyer(g: Grid, ox: number, oz: number, ux: number, uz: number) {
  const px = -uz, pz = ux;
  const put = (r: number, y: number, w: number, c = st(Math.floor(ox + ux * r), y, Math.floor(oz + uz * r))) => {
    for (let o = -w; o <= w + 1e-9; o += 0.5) g.set(Math.floor(ox + ux * r + px * o), y, Math.floor(oz + uz * r + pz * o), c);
  };
  const at = (r: number, o: number, y: number, c: number) => g.set(Math.floor(ox + ux * r + px * o), y, Math.floor(oz + uz * r + pz * o), c);
  for (let r = 17.25; r < 23; r += 0.5) for (let y = 0; y < 22; y++) put(r, y, 0.5);        // thân trụ
  for (let r = 21.25; r < 23; r += 0.5) for (let y = 22; y < 30; y++) put(r, y, 0.5);       // tháp nhỏ (pinnacle) trên đỉnh trụ
  for (let y = 30; y < 37; y++) put(22.25, y, 0, C.stoneL);                                 // kim nhọn
  for (const y of [32, 35]) for (const [r, o] of [[22.25, -1], [22.25, 1], [21.25, 0], [23.25, 0]] as const) at(r, o, y, C.stoneL);   // gai (crocket)
  at(22.25, 0, 37, C.stoneL); at(22.25, 0, 38, C.gold);
  for (let t = 0; t <= 1.0001; t += 0.012) {                                                // vòm bay: dưới cong, trên dốc
    const r = 22.25 - 12.5 * t, lo = Math.floor(22 + 6 * t * t), hi = Math.floor(26 + 4 * t);
    for (let y = lo; y <= hi; y++) put(r, y, 0.5);
  }
  // gargoyle chìa nước ở mặt ngoài trụ
  const dx = Math.abs(ux) >= Math.abs(uz) ? Math.sign(ux) : 0, dz = dx ? 0 : Math.sign(uz);
  gargoyle(g, Math.floor(ox + ux * 22.25), 18, Math.floor(oz + uz * 22.25), dx, dz);
}

/* ───────────── Phong hoá: vết ố, bồ hóng, vệt mưa ───────────── */
const NB: [number, number, number][] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

function weatherExt(g: Grid, x: number, y: number, z: number, c: number, top: boolean, dx: number, dz: number): number {
  // 1) vết ố lớn: mảng nâu ấm + mảng xám rêu
  const n1 = vn(x * 0.13, y * 0.17, z * 0.13, 11) * 0.65 + vn(x * 0.37, y * 0.41, z * 0.37, 12) * 0.35;
  c = mix(c, 0x8a7352, sstep(0.5, 0.78, n1) * 0.6);
  c = mix(c, 0x8f9282, sstep(0.6, 0.85, vn(x * 0.19 + 40, y * 0.3, z * 0.19, 13)) * 0.5);
  // 2) bồ hóng thành phố: sẫm dần về chân tường
  c = mix(c, 0x5f564a, clamp01((20 - y) / 20) * 0.38);
  if (dx !== 0 || dz !== 0) {
    // 3) vệt mưa: cột (x,z) nào có vệt thì chạy dài dọc theo y; mạnh hơn ngay dưới gờ / mái đua / gargoyle
    const col = ih(x, 0, z, 21), cc = Math.max(col, ih(x >> 1, 0, z >> 1, 22) * 0.97);
    let drip = 0;
    for (let k = 1; k <= 9; k++) if (g.has(x + dx, y + k, z + dz)) { drip = 1 - (k - 1) / 10; break; }
    const run = vn(col * 91.7, y * 0.1, 3.3, 23);
    const thr = 0.76 - drip * 0.32;
    if (cc > thr && run > 0.42) c = mix(c, 0x3b352b, (0.2 + 0.5 * (cc - thr) / (1 - thr)) * (0.5 + 0.5 * Math.max(run, drip)));
    if (g.has(x + dx, y + 1, z + dz)) c = shade(c, 0.86);                                   // bóng đổ dưới gờ
  }
  if (top) c = shade(mix(c, 0x70685a, 0.2 * vn(x * 0.5, y, z * 0.5, 24)), 1.05);            // mặt trên: nắng + bụi
  return shade(c, 0.95 + 0.1 * ih(x, y, z, 31));
}
function weatherInt(x: number, y: number, z: number, c: number): number {
  c = mix(c, 0xf2e8cc, 0.32);                                                               // đá sau trùng tu: kem sáng, sạch
  c = mix(c, 0xb9a77f, sstep(0.55, 0.85, vn(x * 0.2, y * 0.25, z * 0.2, 15)) * 0.16);      // chỉ còn ố nhẹ
  return shade(c, 0.97 + 0.08 * ih(x, y, z, 32) - Math.max(0, 5 - y) * 0.004);
}
/** Quyết định màu cuối của 1 ô: đá ngoài trời → phong hoá; đá bên trong → ấm, nhẹ; phiến/chì lộ ra bên trong (mặt trong vòm) → đá vòm. */
function finish(g: Grid, x: number, y: number, z: number, c: number): number {
  let ext = false, int = false, top = false, sdx = 0, sdz = 0;
  for (const [a, b, e] of NB) {
    const nx = x + a, ny = y + b, nz = z + e;
    if (g.has(nx, ny, nz)) continue;
    if (interiorAir(nx, ny, nz)) int = true;
    else { ext = true; if (b === 1) top = true; else if (b === 0) { sdx = a; sdz = e; } }
  }
  if (!ext && !int) return c;
  if (isCool(c)) return ext ? c : shade(mix(C.vault, c, 0.1), 0.94 + 0.1 * ih(x, y, z, 33));
  if (!isStone(c)) return c;
  return ext ? weatherExt(g, x, y, z, c, top, sdx, sdz) : weatherInt(x, y, z, c);
}

/** Sườn vòm tại (cx,cz): 0 = không, 1 = sườn, 2 = chìa vòm (boss). */
function ribAt(cx: number, cz: number): number {
  const ax = Math.abs(cx), d = bodyDist(cx, cz);
  if (cz > ZA) {                                                                             // cung thánh: sườn toả tia mỗi 30° + vành tròn
    const deg = (Math.atan2(ax, cz - ZA) * 180) / Math.PI, k = Math.round(deg / 30), delta = (Math.abs(deg - 30 * k) * Math.PI) / 180;
    if (d < 1) return 2;
    if (d * Math.sin(delta) < 0.6 || Math.abs(d - 3) < 0.55) return 1;
    return 0;
  }
  let u: number, len: number;
  if (cz >= 57 && cz < 81) { u = cz - ZT; len = 24; } else { const k = Math.floor((cz - 17) / 8); u = cz - 17 - 8 * k - 4; len = 8; }
  const hl = len / 2, au = Math.abs(u);
  if (ax < 1 && au < 1) return 2;
  if (au > hl - 1) return 1;                                                                  // sườn ngang trên đầu trụ
  if (ax <= 6 && Math.abs(ax - (6 / hl) * au) < 1.1) return 1;                                // sườn chéo (quadripartite)
  return 0;
}

/* ════════════════════════════════════════════════════════════════════════════════════════════
 *  MẶT TIỀN TÂY + 2 THÁP — dựng bằng LƯỚI MỊN (FACADE_RES ô trên mỗi mét)
 *
 *  Phần còn lại của nhà thờ vẫn là khối 1 m. Riêng mặt tiền + 2 tháp (z từ −3 đến 15, y đến ~73) được sinh ở độ phân giải
 *  cao hơn rồi dựng thành 1 InstancedMesh riêng, thu nhỏ 1/FACADE_RES  → cột nhỏ, lan can, tượng, vòm cổng nhìn ra hình.
 *    FACADE_RES = 2 → ô 0.5 m (nhẹ)   ·   3 → ô 0.33 m (mặc định)   ·   4 → ô 0.25 m (rất nét, ~2× số khối)
 *
 *  Bố cục lấy từ ảnh mặt tiền thật (tất cả theo mét, x ngang · y cao · z sâu, mặt tiền ở z = 0):
 *    y  0 – 16.8  3 cổng nhọn nhiều lớp (archivolt) + tympanum + đầu hồi có gai (gable) giữa 4 trụ chống
 *    y 16.8–21.4  Hành lang các vị vua: 28 hốc vòm nhọn, mỗi hốc 1 tượng · gờ + lan can con tiện (đến 23.3)
 *    y 23.3–34    Hoa hồng lớn (R ≈ 4.6) ở giữa · 2 bên: khung vòm nhọn chứa 2 cửa sổ nhọn + vòng tròn kính (medallion)
 *    y 36.4–44.3  Hành lang lớn (Grande Galerie): hàng cột nhỏ giữa 2 tháp · 2 cửa sổ nhọn mỗi tháp · gờ đỡ + gờ chìa (cornice) ở 44.3–45.6
 *    y 45.6–66.4  2 tháp VUÔNG, ĐỈNH BẰNG (không có mái nhọn): mỗi mặt có 2 cửa sổ nhọn rất cao có cửa chớp, khung vòm bao ngoài,
 *                 trụ góc, arcade mù, gờ chìa; trên cùng là lan can thủng + 4 mũi tháp (pinnacle) ở 4 góc
 *    Thú đá: gargoyle ở tháp, chimera ngồi trên hành lang giữa 2 tháp
 * ════════════════════════════════════════════════════════════════════════════════════════════ */
export const FACADE_RES = 3;
const FR = FACADE_RES;
const FX0 = -22, FX1 = 22, FY0 = 0, FY1 = 76, FZ0 = -3, FZ1 = 15;
const FNX = (FX1 - FX0) * FR, FNY = (FY1 - FY0) * FR, FNZ = (FZ1 - FZ0) * FR;
const TW = 13;                                   // cạnh tháp (m) — tháp: x ∈ [5,18], z ∈ [0.5,13.5]
const UN = TW * FR;
const XC = 11.4;                                 // tim các ô cửa/khung theo x ở phần dưới của tháp

const KD = 0x3a342c, KG = 0x20283a;              // bóng sâu trong hốc · cửa chớp tối
const interiorAirR = (cx: number, yv: number, cz: number): boolean => {
  if (yv < 0 || cz < 4 || cz >= 122) return false;
  const d = bodyDist(cx, cz);
  if (d < 15 && yv < 20) return true;
  if (d < 6 && yv < vaultTop(d)) return true;
  const dz = Math.abs(cz - ZT);
  return Math.abs(cx) < 18 && dz < 5 && yv < tvTop(dz);
};
/** Khối "đằng sau" mặt phẳng z = 14 do lưới 1 m chính dựng (hành lang + mái gian giữa) → ô sát đó không bị lộ. */
const behindMain = (x: number, y: number) => {
  const ax = Math.abs(x);
  return (ax < 17 && y < 22) || (ax < 10 && y >= 22 && y < 32 + (10 - ax) * 1.43);
};
const roofTopF = (ax: number) => (ax < 10 ? 32 + (10 - ax) * 1.43 : 0);

/* ───── "Bút vẽ" phù điêu: mỗi cột (x,y) trên 1 mặt trả về độ sâu bề mặt RZ (dương = lõm vào, âm = nhô ra), màu RC, cờ kính RL ───── */
let RZ = 0, RC = 0, RL = 0;                      // RL: 1 = kính phát sáng · 3 = kính + khoét thông vào gian giữa (hoa hồng)
const put = (z: number, c: number, fl = 0) => { RZ = z; RC = c; RL = fl; };
const archIn = (dx: number, y: number, spring: number, w: number) => (y < spring ? Math.abs(dx) < w / 2 : inPointed(dx, y - spring, w));
const litCol = (x: number, y: number) => LIT[(((Math.floor(x * FR) + Math.floor(y * FR)) % 3) + 3) % 3];
const quatre = (dx: number, dy: number, R: number) => { const h = R * 0.5; return Math.hypot(Math.abs(dx) - h, dy) <= h || Math.hypot(dx, Math.abs(dy) - h) <= h; };

/** Hốc tượng có mái chóp trên mặt trụ chống: rộng 1.5, cao 4.8 từ y0. */
function nicheRelief(dx: number, y: number, y0: number): boolean {
  if (y >= y0 && y < y0 + 4.8 && archIn(dx, y, y0 + 3.8, 1.5)) {
    put(-0.5, KD);
    const v = y - y0;
    if (v < 0.4) put(-1.1, C.stoneL);                                                                      // bệ
    else if ((Math.abs(dx) < 0.28 && v < 3.0) || Math.hypot(dx, v - 3.3) < 0.27) put(-1.1, C.stoneL);        // tượng
    return true;
  }
  if (y >= y0 + 4.8 && y < y0 + 6.2 && Math.abs(dx) < (y0 + 6.2 - y) * 0.8) { put(-2.0, C.stoneL); return true; }   // mái chóp
  return false;
}

interface Portal { cx: number; rings: number[]; spring: number; doorW: number; doorH: number; apex: number; gBase: number; gHalf: number; open: boolean }
const PORTALS: Portal[] = [
  { cx: 0, rings: [8.6, 7.3, 6.0, 4.9], spring: 6.2, doorW: 4.0, doorH: 6.0, apex: 16.8, gBase: 8.0, gHalf: 4.75, open: true },       // cổng Phán Xét
  { cx: -12.35, rings: [7.8, 6.6, 5.4], spring: 6.2, doorW: 3.2, doorH: 5.2, apex: 15.4, gBase: 8.0, gHalf: 5.1, open: false },      // cổng Đức Mẹ
  { cx: 12.35, rings: [7.8, 6.6, 5.4], spring: 6.2, doorW: 3.2, doorH: 5.2, apex: 15.4, gBase: 8.0, gHalf: 5.1, open: false },       // cổng Thánh Anne
];
function portalRelief(p: Portal, x: number, y: number): boolean {
  const dx = x - p.cx, adx = Math.abs(dx);
  if (adx > p.gHalf + 0.05 || y > p.apex + 0.1) return false;
  let hit = false;
  if (y >= p.gBase) {                                                                                      // đầu hồi nhọn
    const half = (p.gHalf * (p.apex - y)) / (p.apex - p.gBase);
    if (adx <= half) {
      hit = true;
      const e = half - adx;
      if (e < 0.45 && Math.floor((y - p.gBase) / 0.85) % 2 === 0) put(-1.7, C.stoneL);                     // gai (crocket)
      else if (e < 0.75) put(-1.2, C.stoneL);                                                              // viền đầu hồi
      else put(-0.45, ((Math.floor(dx * 2) + Math.floor(y * 2)) & 1) === 0 ? C.stoneL : C.stone);          // mặt đầu hồi: ô thoi
    }
  }
  const n = p.rings.length;
  let k = 0;
  for (let i = 0; i < n; i++) if (archIn(dx, y, p.spring, p.rings[i])) k = i + 1;
  if (k === 0) return hit;
  const floorZ = 0.4 * n;
  if (k < n) {                                                                                             // các lớp vòm: tượng nhỏ xen kẽ
    const w = p.rings[k - 1];
    const v = y < p.spring ? y : p.spring + w * Math.atan2(y - p.spring, adx + w / 2);
    const s = Math.floor(v / 0.5) & 1;
    put(0.4 * k - (s ? 0.2 : 0), s ? C.stoneL : C.stoneW);
    return true;
  }
  if (y < p.doorH) {
    if (adx > p.doorW / 2) { put(floorZ - 0.3, (Math.floor(y / 0.9) & 1) === 0 ? C.stoneL : C.stoneW); return true; }   // tượng ở má cổng
    if (p.open) { if (adx < 0.5) put(floorZ - 0.6, C.stoneL); else put(4.0, C.stoneD); return true; }                  // trumeau + lối vào gian giữa
    put(floorZ + 0.2, adx < 0.07 ? KD : (Math.floor(dx * 3) & 1) === 0 ? C.wood : C.woodL);                            // 2 cánh cửa gỗ
    return true;
  }
  const yy = y - p.doorH;
  if (yy < 0.7) { put(floorZ - 0.3, C.stoneD); return true; }                                              // lanh tô
  const b = Math.floor((yy - 0.7) / 1.0), f = (Math.floor(adx * 2.2) + b) & 1;                              // tympanum: các dải phù điêu
  put(floorZ - (f ? 0.35 : 0), b % 2 === 0 ? C.stoneL : C.stoneW);
  return true;
}

function roseRelief(x: number, y: number) {
  const dy = y - 28.2, rr = Math.hypot(x, dy);
  if (rr >= 4.7) return;
  if (rr >= 4.1) { put(-0.35, C.stoneL); return; }                                                         // vành đá ngoài
  const SEC = 12, ang = Math.atan2(dy, x) + Math.PI, sector = Math.floor(ang / ((Math.PI * 2) / SEC)), loc = ang / ((Math.PI * 2) / SEC) - sector;
  const hub = rr < 0.95;
  const spoke = !hub && Math.min(loc, 1 - loc) * ((Math.PI * 2) / SEC) * rr < 0.17;
  const line = !hub && (Math.abs(rr - 0.95) < 0.14 || Math.abs(rr - 2.15) < 0.13 || Math.abs(rr - 3.25) < 0.13 || rr > 3.85);
  if (spoke || line) { put(0.7, C.stoneL); return; }
  let c: number;
  if (hub) c = 0xf6c84a;
  else if (rr < 2.15) c = sector & 1 ? 0xd9503f : 0x4a86e0;
  else if (rr < 3.25) c = sector & 1 ? 0x3b72c8 : 0x8f55c8;
  else c = (sector + (loc > 0.5 ? 1 : 0)) & 1 ? 0x3fa56a : 0xd9503f;
  put(1.2, c, 3);
}

/** Khung vòm nhọn lớn ở 2 bên hoa hồng: 2 cửa sổ nhọn + vòng tròn kính phía trên. ax = |x|. */
function sidePanel(ax: number, y: number) {
  const dxc = ax - XC, W = 8.8;
  if (!archIn(dxc, y, 26.0, W + 0.7)) return;
  if (!archIn(dxc, y, 26.0, W)) { put(-0.3, C.stoneL); return; }                                         // viền khung
  put(0.35, C.stone);
  const s2 = dxc < 0 ? -1 : 1, dl = dxc - s2 * 1.95;
  if (y >= 23.7 && archIn(dl, y, 26.3, 2.0)) { if (Math.abs(dl) < 0.09) put(0.4, C.stoneL); else put(0.9, litCol(ax, y), 1); }
  else if (y >= 23.7 && archIn(dl, y, 26.3, 2.5)) put(0.0, C.stoneL);                                    // khung cửa sổ
  const rm = Math.hypot(dxc, y - 31.0);
  if (rm < 1.4) {
    if (rm >= 1.05) { put(-0.1, C.stoneL); return; }
    const sec = Math.floor((Math.atan2(y - 31.0, dxc) + Math.PI) / (Math.PI / 4));
    if (rm < 0.3) { put(0.5, C.stoneL); return; }
    put(0.9, rm < 0.5 ? 0xf6c84a : sec & 1 ? 0xd9503f : 0x4a86e0, 1);
  }
}

/** Mặt tiền (z = 0), phần khối dưới (y < 45.6). Trả về RZ = z của bề mặt (âm = nhô ra phía trước). */
function lowerFront(x: number, y: number) {
  const ax = Math.abs(x);
  put(0, C.stone);
  if (y < 1.2) put(-0.5, C.stoneD);                                                                        // chân đế
  if (y >= 15.9 && y < 16.8) put(-0.9, C.stoneL);                                                          // gờ dưới hành lang vua
  if (y >= 33.9 && y < 34.6) put(-0.8, C.stoneL);                                                          // gờ ngang trên hoa hồng
  const inBut = (ax >= 4.8 && ax < 6.9) || ax >= 17.8;                                                     // 4 trụ chống đứng
  if (inBut && y < 45.6) {
    put(-1.6, C.stone);
    if ((y >= 10.6 && y < 11.0) || (y >= 32.5 && y < 32.9) || (y >= 43.4 && y < 43.9)) put(-1.95, C.stoneL);   // bậc thụt
    const cb = ax < 10 ? 5.85 : 18.9;
    if (!nicheRelief(ax - cb, y, 4.2)) nicheRelief(ax - cb, y, 24.4);
  }
  if (y < 18) for (const p of PORTALS) if (portalRelief(p, x, y)) break;
  if (y >= 16.8 && y < 21.4 && ax < 17.8) {                                                                // HÀNH LANG CÁC VỊ VUA
    const pit = 35.6 / 28, t = x + 17.8, i = Math.floor(t / pit), u = t - (i + 0.5) * pit, au = Math.abs(u);
    if (y < 17.0) put(-0.5, C.stoneD);
    else if (au > pit / 2 - 0.17) put(-0.7, C.stoneL);                                                     // cột nhỏ
    else if (archIn(u, y, 20.2, pit - 0.34)) {
      put(1.1, KD);
      const v = y - 17.0;
      if ((au < 0.27 && v < 2.5) || Math.hypot(u, v - 2.8) < 0.24) put(0.35, C.stoneL);                    // tượng
    } else put(-0.5, C.stoneL);
  }
  if (!inBut && y >= 21.4 && y < 23.3) {                                                                   // gờ + lan can con tiện
    if (y < 22.1) put((Math.floor(ax / 0.5) & 1) === 0 ? -1.0 : -0.65, C.stoneL);
    else if (y >= 22.9) put(-0.9, C.stoneL);
    else if (y < 22.35) put(-0.8, C.stoneL);
    else if ((Math.floor((x + 17.8) / 0.6) & 1) === 0) put(-0.8, C.stoneL);
    else put(0.6, KD);
  }
  if (!inBut && y >= 23.3 && y < 33.9) { if (ax < 4.8) roseRelief(x, y); else sidePanel(ax, y); }          // hoa hồng + khung 2 bên
  if (!inBut && y >= 34.6 && y < 36.4) for (const cx of [3.9, 8.0, 14.4]) if (quatre(ax - cx, y - 35.5, 0.6)) put(0.5, KD);   // hoa 4 cánh
  if (!inBut && y >= 36.4 && y < 44.3) {                                                                   // HÀNH LANG LỚN + cửa sổ tầng 3
    if (y < 36.9) put(-0.6, C.stoneL);
    else if (ax < 4.8) {
      const pit = 0.96, t = x + 4.8, i = Math.floor(t / pit), u = t - (i + 0.5) * pit;
      if (Math.abs(u) > pit / 2 - 0.13) put(-0.45, C.stoneL);
      else if (archIn(u, y, 42.2, pit - 0.26)) put(2.8, KD);
      else put(-0.2, C.stoneL);
    } else {
      const dxc = ax - XC, s2 = dxc < 0 ? -1 : 1, dl = dxc - s2 * 1.95;
      if (archIn(dl, y, 40.9, 2.0)) { if (Math.abs(dl) < 0.1) put(-0.1, C.stoneL); else put(2.8, KG); }
      else if (archIn(dl, y, 40.9, 2.7)) put(-0.3, C.stoneL);
      else if (Math.hypot(dxc, y - 43.3) < 0.5) put(0.6, KD);
    }
  }
  if (y >= 44.3 && y < 45.6) {                                                                             // gờ chìa trên cùng + corbel
    if (y < 44.9) put((Math.floor(ax / 0.66) & 1) === 0 ? -1.1 : -0.4, C.stoneL);
    else put(-1.45, C.stoneL);
    if (inBut) put(-1.95, C.stoneL);
  }
}

/** Mặt ngoài của tháp ở khối dưới (x = ±20), u = z. */
function lowerSide(z: number, y: number) {
  put(0, C.stone);
  if (y < 1.2) put(-0.5, C.stoneD);
  const cp = z < 1.8 || z > 12.2;
  if (cp) put(-0.5, C.stone);
  if ((y >= 22.4 && y < 23.2) || (y >= 33.9 && y < 34.6)) put(-0.7, C.stoneL);
  if (!cp) for (const uc of [4.6, 9.4]) {
    if (y >= 7 && y < 19 && archIn(z - uc, y, 17.0, 1.6)) put(0.5, KD);                                    // cửa sổ mù tầng 1
    if (y >= 24.0 && y < 32.0 && archIn(z - uc - 0.1, y, 30.0, 2.0)) put(0.8, litCol(z, y), 1);            // kính tầng 2
    if (y >= 36.9 && y < 43.0 && archIn(z - uc, y, 41.3, 2.0)) put(2.8, KG);                               // cửa sổ tầng 3
  }
  if (y >= 44.3 && y < 45.6) put(y < 44.9 ? ((Math.floor(z / 0.66) & 1) === 0 ? -0.9 : -0.3) : -1.1, C.stoneL);
}

/** Mặt tháp phía trên (y ≥ 45): cả 4 mặt dùng chung. u = vị trí dọc mặt (0..13), RZ = độ lõm (âm = nhô). */
function upperFace(u: number, y: number) {
  put(0, C.stone);
  if (u < 1.5 || u > 11.5) {                                                                               // trụ góc
    put(-0.55, C.stone);
    if ((y >= 51.8 && y < 52.3) || (y >= 58.0 && y < 58.5)) put(-0.9, C.stoneL);
    const pc = u < 6.5 ? 0.75 : 12.25;
    if (y >= 47.6 && y < 56.0 && archIn(u - pc, y, 55.0, 0.8)) put(-0.15, C.stoneW);
  } else {
    const dc = u - 6.5;
    if (y >= 45.6 && archIn(dc, y, 54.5, 10.0)) {                                                          // khung vòm nhọn bao 2 cửa sổ
      if (!archIn(dc, y, 54.5, 9.4)) put(-0.2, C.stoneL);
      else {
        put(0.35, C.stone);
        const s2 = dc < 0 ? -1 : 1, dl = dc - s2 * 1.95;
        if (y >= 47.2 && archIn(dl, y, 60.2, 2.0)) { if ((y - 47.2) % 0.9 < 0.3) put(1.5, C.stoneW); else put(3.0, KG); }   // cửa chớp
        else if (y >= 47.2 && archIn(dl, y, 60.2, 2.6)) put(-0.05, C.stoneL);
        else if (Math.abs(dc) < 0.5 && y >= 47.2 && y < 60.5) put(-0.2, C.stoneL);
      }
    }
    if (y >= 62.9 && y < 63.3) put(-0.45, C.stoneL);
    else if (y >= 63.3 && y < 65.6) {                                                                      // arcade mù
      const t = u - 1.5, i = Math.floor(t / 1.25), lu = t - (i + 0.5) * 1.25;
      if (Math.abs(lu) > 0.625 - 0.14) put(-0.25, C.stoneL);
      else if (archIn(lu, y, 64.9, 0.85)) put(0.55, KD);
      else put(-0.1, C.stoneL);
    }
  }
  if (y >= 66.0) put(-1.0, C.stoneL);                                                                      // gờ chìa
  else if (y >= 65.6) put((Math.floor(u / 0.6) & 1) === 0 ? -0.8 : -0.3, C.stoneL);
}

/* ───── Thú đá, mũi tháp, lan can thủng: các chi tiết 3D rời (hàm ẩn: trả về màu nếu (x,y,z) nằm trong chi tiết, 0 nếu không) ───── */
function pinn(x: number, y: number, z: number, cx: number, cz: number, y0: number, w: number, hs: number, hp: number): number {
  const dx = Math.abs(x - cx), dz = Math.abs(z - cz), h = w / 2;
  if (y < y0 || y >= y0 + hs + hp + 0.5) return 0;
  if (y < y0 + 0.35) return dx <= h + 0.18 && dz <= h + 0.18 ? C.stoneD : 0;                                // đế loe
  if (y < y0 + hs) return dx <= h && dz <= h ? C.stoneL : 0;                                               // thân
  const t = (y - (y0 + hs)) / hp;
  if (t < 1) {
    const hw = Math.max(h * (1 - t), 0.2);                                                                 // chóp không mảnh hơn 1 ô mịn → không bị đứt rời đầu vàng
    if (dx <= hw && dz <= hw) return C.stoneL;
    for (const f of [0.28, 0.6]) if (Math.abs(t - f) < 0.07 && ((dx <= hw + 0.28 && dz <= 0.12) || (dz <= hw + 0.28 && dx <= 0.12))) return C.stoneL;   // gai
    return 0;
  }
  return dx <= 0.2 && dz <= 0.2 ? C.gold : 0;                                                            // đầu vàng
}
/** Gargoyle (kind 0) / chimera ngồi có cánh (kind 1). (cx,cy,cz) = gốc, (dx,dz) = hướng nhìn ra ngoài. */
function beast(x: number, y: number, z: number, cx: number, cy: number, cz: number, dx: number, dz: number, kind: number): number {
  const r = (x - cx) * dx + (z - cz) * dz, o = -(x - cx) * dz + (z - cz) * dx, v = y - cy, ao = Math.abs(o);
  if (kind === 0) {
    if (r >= 0 && r < 1.3 && ao <= 0.3 && v >= -0.15 && v < 0.5) return C.stoneD;                          // thân
    if (r >= 1.3 && r < 1.9 && ao <= 0.4 && v >= -0.35 && v < 0.6) return C.stone;                         // đầu
    if (r >= 1.9 && r < 2.15 && ao <= 0.22 && v >= -0.3 && v < 0.0) return C.stoneW;                       // hàm
    if (r >= 1.4 && r < 1.7 && ao >= 0.25 && ao <= 0.4 && v >= 0.6 && v < 1.0) return C.stoneD;            // sừng
    return 0;
  }
  if (r >= -0.6 && r < 0.4 && ao <= 0.45 && v >= 0 && v < 1.4) return C.stoneD;                            // thân ngồi
  if (r >= 0.4 && r < 0.95 && ao >= 0.1 && ao <= 0.4 && v >= 0 && v < 0.5) return C.stoneD;                // chân trước
  if (r >= 0.2 && r < 1.1 && ao <= 0.38 && v >= 0.9 && v < 1.8) return C.stone;                            // đầu
  if (r >= 0.5 && r < 0.8 && ao >= 0.22 && ao <= 0.38 && v >= 1.8 && v < 2.3) return C.stoneD;             // sừng
  if (r >= -0.6 && r < -0.25 && ao >= 0.45 && ao <= 1.1 && v >= 0.5 && v < 2.1) return C.stoneW;           // cánh
  return 0;
}
const CHIM: [number, number, number, number, number][] = [];
for (const sx of [-1, 1]) { CHIM.push([sx * 3.2, 45.6, 0.35, 0, -1]); CHIM.push([sx * 19.0, 45.6, 7.0, sx, 0]); }
const GARG: [number, number, number, number, number][] = [];
for (const sx of [-1, 1]) {
  for (const xx of [5.75, 17.25]) GARG.push([sx * xx, 64.3, -0.1, 0, -1]);
  for (const zz of [1.25, 12.75]) GARG.push([sx * 18.5, 64.3, zz, sx, 0]);
}
function extra(x: number, y: number, z: number): number {
  const ax = Math.abs(x);
  if (ax < 5 && z >= 0 && z < 0.8 && y >= 45.6 && y < 47.2 && (Math.floor(x + 5) & 1) === 0) return C.stoneL;       // răng cưa hành lang giữa
  if (y >= 66.4 && y < 69.4 && ax >= 5 && ax <= 18 && z >= 0.5 && z <= 13.5) {                                       // lan can thủng trên tháp
    const e1 = ax - 5, e2 = 18 - ax, e3 = z - 0.5, e4 = 13.5 - z, m = Math.min(e1, e2, e3, e4);
    if (m < 0.8) {
      const u = m === e1 || m === e2 ? z : ax;
      if (y < 67.1 || y >= 68.7 || (Math.floor(u / 0.5) & 1) === 0) return C.stoneL;
    }
  }
  if (y >= 45.6) {
    for (const sx of [-1, 1]) {
      for (const xx of [5.9, 17.1]) for (const zz of [1.4, 12.6]) { const c = pinn(x, y, z, sx * xx, zz, 66.4, 1.5, 3.2, 2.7); if (c) return c; }
      for (const zz of [0.9, 13.0]) { const c = pinn(x, y, z, sx * 19.0, zz, 45.6, 1.3, 2.4, 2.6); if (c) return c; }
    }
    for (const b of CHIM) { const c = beast(x, y, z, b[0], b[1], b[2], b[3], b[4], 1); if (c) return c; }
  }
  if (y >= 63.8) for (const b of GARG) { const c = beast(x, y, z, b[0], b[1], b[2], b[3], b[4], 0); if (c) return c; }
  return 0;
}

/** Phong hoá cho ô mịn: cùng công thức với weatherExt nhưng tính vệt mưa/bóng gờ theo lưới mịn. */
function weatherExtF(x: number, y: number, z: number, c: number, top: boolean, dx: number, dz: number, drip: number, over: boolean, ix: number, iy: number, iz: number): number {
  const n1 = vn(x * 0.13, y * 0.17, z * 0.13, 11) * 0.65 + vn(x * 0.37, y * 0.41, z * 0.37, 12) * 0.35;
  c = mix(c, 0x8a7352, sstep(0.5, 0.78, n1) * 0.6);
  c = mix(c, 0x8f9282, sstep(0.6, 0.85, vn(x * 0.19 + 40, y * 0.3, z * 0.19, 13)) * 0.5);
  c = mix(c, 0x5f564a, clamp01((20 - y) / 20) * 0.38);
  if (dx !== 0 || dz !== 0) {
    const col = ih(ix, 0, iz, 21), cc = Math.max(col, ih(ix >> 1, 0, iz >> 1, 22) * 0.97);
    const run = vn(col * 91.7, y * 0.1, 3.3, 23);
    const thr = 0.86 - drip * 0.26;
    if (cc > thr && run > 0.46) c = mix(c, 0x3b352b, 0.55 * (0.2 + (0.5 * (cc - thr)) / (1 - thr)) * (0.5 + 0.5 * Math.max(run, drip)));
    if (over) c = shade(c, 0.88);
  }
  if (top) c = shade(mix(c, 0x70685a, 0.2 * vn(x * 0.5, y, z * 0.5, 24)), 1.05);
  return shade(c, 0.95 + 0.1 * ih(ix, iy, iz, 31));
}

export interface NDFine { FR: number; cubes: [number, number, number, number][]; glow: NDGlow[] }

/** Sinh mặt tiền + 2 tháp ở lưới mịn. Toạ độ ô xuất ra: (ix + FX0·FR, …) → tâm thật = (toạ độ + 0.5) / FR mét. */
function generateFacadeFine(): NDFine {
  const idx = (ix: number, iy: number, iz: number) => (iy * FNZ + iz) * FNX + ix;
  const a = new Uint32Array(FNX * FNY * FNZ);
  const glow: NDGlow[] = [];

  /* bảng phù điêu cho từng mặt */
  const LZ = new Float32Array(FNX * FNY), LC = new Uint32Array(FNX * FNY), LF = new Uint8Array(FNX * FNY);       // mặt trước khối dưới (x,y)
  const SZ = new Float32Array(FNZ * FNY), SC = new Uint32Array(FNZ * FNY);                                          // mặt ngoài khối dưới (z,y)
  const UZ = new Float32Array(UN * FNY), UC = new Uint32Array(UN * FNY);                                            // mặt tháp trên (u,y)
  for (let iy = 0; iy < FNY; iy++) {
    const y = FY0 + (iy + 0.5) / FR;
    for (let ix = 0; ix < FNX; ix++) { lowerFront(FX0 + (ix + 0.5) / FR, y); const i = ix * FNY + iy; LZ[i] = RZ; LC[i] = RC; LF[i] = RL; }
    for (let iz = 0; iz < FNZ; iz++) {
      const z = FZ0 + (iz + 0.5) / FR, i = iz * FNY + iy;
      if (z >= 0 && z < 14) { lowerSide(z, y); SZ[i] = RZ; SC[i] = RC; } else { SZ[i] = 0; SC[i] = C.stone; }
    }
    for (let iu = 0; iu < UN; iu++) { upperFace((iu + 0.5) / FR, y); const i = iu * FNY + iy; UZ[i] = RZ; UC[i] = RC; }
  }
  const uIdx = (u: number) => Math.max(0, Math.min(UN - 1, Math.floor(u * FR)));

  /* điền ô */
  for (let iy = 0; iy < FNY; iy++) {
    const y = FY0 + (iy + 0.5) / FR;
    for (let iz = 0; iz < FNZ; iz++) {
      const z = FZ0 + (iz + 0.5) / FR;
      for (let ix = 0; ix < FNX; ix++) {
        const x = FX0 + (ix + 0.5) / FR, ax = Math.abs(x);
        let c = 0, lit = 0;
        if (z < 14 && ax <= 21) {                                                                          // khối dưới
          const top = ax < 5 ? (z < 5 ? 45.6 : roofTopF(ax)) : 45.6;
          if (y < top) {
            const ci = ix * FNY + iy, dF = z - LZ[ci];
            if (dF >= 0) {
              const si = iz * FNY + iy, dS = 20 - SZ[si] - ax;
              if (dS >= 0) {
                if (ax < 5 && z >= 5 && y >= 32) c = top - y < 1.8 && ax < 1.2 ? shade(C.lead, 0.9 + 0.1 * ih(ix, iy, iz, 5)) : shade(C.slate, (((Math.floor(y) + (Math.floor(ax) >> 1)) & 1) ? 1.0 : 0.88) + 0.06 * ih(ix, iy, iz, 6));
                else if (dF <= dS) { c = LC[ci]; lit = LF[ci]; } else c = SC[si];
                if (interiorAirR(x, y, z)) c = 0;
                else if ((LF[ci] & 2) !== 0 && dF > 1 / FR + 0.01 && z < 4 && interiorAirR(x, y, 4.25)) c = 0;      // khoét thông sau hoa hồng
              }
            }
          }
        }
        if (!c && y >= 45 && y < 66.4 && ax >= 4 && ax <= 19.5 && z >= -0.8 && z < FZ1) {                   // khối tháp trên (đỉnh bằng)
          const u = ax - 5, uz = z - 0.5;
          const iF = uIdx(u) * FNY + iy, iO = uIdx(uz) * FNY + iy;
          const dFr = z - (0.5 + UZ[iF]), dBk = 13.5 - UZ[iF] - z, dOu = 18 - UZ[iO] - ax, dIn = ax - (5 + UZ[iO]);
          if (dFr >= 0 && dBk >= 0 && dOu >= 0 && dIn >= 0) {
            const m = Math.min(dFr, dBk, dOu, dIn);
            c = m === dFr || m === dBk ? UC[iF] : UC[iO];
          }
        }
        if (!c && y >= 45) c = extra(x, y, z);
        if (!c) continue;
        if (lit) glow.push({ x, y, z, s: 0.97 / FR, color: c, speed: 0, phase: 0, min: 1 });
        else a[idx(ix, iy, iz)] = c | 0x1000000;
      }
    }
  }

  /* xuất các ô lộ ra ngoài, phong hoá */
  const cubes: [number, number, number, number][] = [];
  const NBR: [number, number, number][] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const solidAt = (ix: number, iy: number, iz: number) => ix >= 0 && ix < FNX && iy >= 0 && iy < FNY && iz >= 0 && iz < FNZ && a[idx(ix, iy, iz)] !== 0;
  for (let iy = 0; iy < FNY; iy++) for (let iz = 0; iz < FNZ; iz++) for (let ix = 0; ix < FNX; ix++) {
    const v = a[idx(ix, iy, iz)];
    if (!v) continue;
    const x = FX0 + (ix + 0.5) / FR, y = FY0 + (iy + 0.5) / FR, z = FZ0 + (iz + 0.5) / FR;
    let ext = false, int = false, top = false, sdx = 0, sdz = 0;
    for (const [p, q, r] of NBR) {
      const nx = ix + p, ny = iy + q, nz = iz + r;
      if (ny < 0 || solidAt(nx, ny, nz)) continue;
      const rx = FX0 + (nx + 0.5) / FR, ry = FY0 + (ny + 0.5) / FR, rz = FZ0 + (nz + 0.5) / FR;
      if (rz >= 14 && behindMain(rx, ry)) continue;
      if (interiorAirR(rx, ry, rz)) int = true;
      else { ext = true; if (q === 1) top = true; else if (q === 0) { sdx = p; sdz = r; } }
    }
    if (!ext && !int) continue;
    let c = v & 0xffffff;
    if (isCool(c)) c = ext ? c : shade(mix(C.vault, c, 0.1), 0.94 + 0.1 * ih(ix, iy, iz, 33));
    else if (isStone(c)) {
      if (!ext) c = weatherInt(x, y, z, c);
      else {
        let drip = 0;
        if (sdx !== 0 || sdz !== 0) for (let m = 1; m <= 9 * FR; m++) if (solidAt(ix + sdx, iy + m, iz + sdz)) { drip = 1 - (Math.ceil(m / FR) - 1) / 10; break; }
        c = weatherExtF(x, y, z, c, top, sdx, sdz, drip, solidAt(ix + sdx, iy + 1, iz + sdz), ix, iy, iz);
        if (!top && z < 4.2 && (sdz === -1 || (sdx !== 0 && Math.abs(x) < 17.5))) c = shade(c, 1 - 0.11 * Math.min(Math.max(z, 0), 3.5));   // tối dần trong hốc sâu
      }
    }
    cubes.push([ix + FX0 * FR, iy + FY0 * FR, iz + FZ0 * FR, c]);
  }
  return { FR, cubes, glow };
}


/* ════════════════════════════════════════════════════════════════════════════════════════════
 *  HAI MẶT BÊN (gian giữa · cung thánh · vòng cung · cánh ngang) — LƯỚI MỊN 1/3 m, đúng ảnh mặt bên
 *
 *  Khối thô (1 m) chỉ còn lõi tường (d < 16) + kính. Mọi thứ nhìn thấy ở ngoài sinh bằng hàm ẩn trên lưới mịn:
 *    • tường ngoài hành lang d 16–17: bệ + gờ chân, cửa sổ THẤP đầu nhọn có khung tracery (mullion, vòng tròn nan hoa), mũ cửa (hood mould),
 *      ĐẦU HỒI nhọn có viền nổi, vòng tròn hoa văn, gai (crocket) và chóp; cửa sổ GÁC nhỏ; gờ chạy ngang; mái đua có côn xoan (corbel); lan can con tiện
 *    • TRỤ CHỐNG bậc thang (3 bậc, gờ chìa) + mũi tháp (pinnacle) có gai + thú đá; VÒM BAY (arc-boutant) đôi
 *    • tầng cao gian giữa: cửa sổ dài có tracery, trụ tường (pilaster) nơi vòm bay tựa vào, mái đua + lan can + mũi nhỏ
 *    • mặt cánh ngang: hoa hồng lớn có 24 nan + 24 cánh hoa, hoa hồng nhỏ trên đầu hồi, dải cung mù, đầu hồi nhọn trên cổng, 2 tháp góc cao có chóp
 *  Nhịp ngoại thất: gian giữa 8 nhịp ≈5,5 m · cung thánh thẳng 5 nhịp ≈5,4 m · vòng cung 5 nhịp 18° (≈5,2 m ở tường).
 *  Chỉ tính MỘT nửa (x ≥ 0) rồi lật gương sang x < 0 → nhanh gấp đôi, hai bên đối xứng (phong hoá tính riêng từng bên).
 * ════════════════════════════════════════════════════════════════════════════════════════════ */
const GLASSD = 0x2c3a56;
let BU = 0, BL = 0, BAP = false;                                  // u = lệch khỏi tâm nhịp (m, tại bán kính 16,5) · BL = bề rộng nhịp · BAP = đang ở vòng cung
function sideBay(ax: number, z: number): boolean {
  if (z <= ZA) {
    BAP = false;
    if (z >= NAVE0 && z < NAVE1) { const p = (NAVE1 - NAVE0) / 8, t = z - NAVE0, k = Math.floor(t / p); BU = t - p * k - p / 2; BL = p; return true; }
    if (z >= CH0) { const p = (ZA - CH0) / 5, t = z - CH0, k = Math.min(4, Math.floor(t / p)); BU = t - p * k - p / 2; BL = p; return true; }
    return false;
  }
  const deg = (Math.atan2(ax, z - ZA) * 180) / Math.PI, k = Math.min(4, Math.floor(deg / 18));
  BAP = true; BU = ((deg - 18 * k - 9) * Math.PI / 180) * 16.5; BL = (18 * Math.PI / 180) * 16.5; return true;
}
/** Khoảng cách (m) từ điểm tới tim trụ chống gần nhất (đo dọc tường tại bán kính d). */
function pierDist(ax: number, z: number, d: number): number {
  if (z <= ZA) {
    if (z < NAVE1 + 1.2) { const k = Math.max(1, Math.min(8, Math.round((z - NAVE0) / 5.5))); return Math.abs(z - (NAVE0 + 5.5 * k)); }
    if (z >= CH0 - 1.2) { const k = Math.max(0, Math.min(5, Math.round((z - CH0) / 5.4))); return Math.abs(z - (CH0 + 5.4 * k)); }
    return 99;
  }
  const deg = (Math.atan2(ax, z - ZA) * 180) / Math.PI, k = Math.round(deg / 18);
  return (Math.abs(deg - 18 * k) * Math.PI / 180) * d;
}
const lowHalf = (len: number) => Math.min(1.75, len / 2 - 0.95);
const lowOpen = (u: number, y: number, half: number, g = 0) => y >= 1.5 - g && Math.abs(u) < half + g && y < archTop(u, half + g, 6.2, 3.4 + g);
const triOpen = (u: number, y: number, g = 0) => y >= 15.6 - g && Math.abs(u) < 1.25 + g && y < archTop(u, 1.25 + g, 17.7, 2.2 + g);
const clereHalf = (len: number) => Math.min(1.9, Math.max(1.0, len / 2 - 0.45));
const clereOpen = (u: number, y: number, half: number, g = 0) => y >= 23 - g && Math.abs(u) < half + g && y < archTop(u, half + g, 25.4, 5.3 + g);
const lowTrac = (u: number, y: number): boolean => {
  const au = Math.abs(u), r = Math.hypot(u, y - 8.15);
  if (y < 1.83 || (au < 0.17 && y < 7.2) || (y >= 4.5 && y < 4.83)) return true;                   // bệ, mullion, thanh ngang
  if (r >= 0.75 && r < 1.08) return true;                                                          // vòng tròn
  return r < 0.75 && (au < 0.14 || Math.abs(y - 8.15) < 0.14 || Math.abs(au - Math.abs(y - 8.15)) < 0.17);   // nan hoa
};
const clereTrac = (u: number, y: number): boolean => {
  const au = Math.abs(u), r = Math.hypot(u, y - 29.3);
  if (y < 23.33 || (au < 0.17 && y < 28.4) || (y >= 26.0 && y < 26.33)) return true;
  if (r >= 0.85 && r < 1.2) return true;
  return r < 0.85 && (au < 0.14 || Math.abs(y - 29.3) < 0.14);
};
const corbel = (s: number) => Math.floor(s * 3) % 3 === 0;
const bal = (s: number) => (Math.floor(s * 3) & 1) === 0;

/** Tường ngoài hành lang (d 16–18,2; y < 23,4). */
function aisleCell(d: number, y: number, has: boolean, s: number): number {
  if (d < 16 || d >= 18.2) return 0;
  if (y >= 22) {                                                                                   // lan can mái hành lang
    if (y >= 23.4 || d < 16.33 || d >= 17) return 0;
    if (y < 22.33 || y >= 23.07 || bal(s)) return C.stoneL;
    return 0;
  }
  const u = BU, q = 1 / 3;
  let ext = 17;
  if (y < 0.9) ext = 17.67; else if (y < 1.25) ext = 17.33;
  else if (y >= 9.67 && y < 10.0) ext = 17.33;
  else if (y >= 14.67 && y < 15.0) ext = 17.33;
  else if (y >= 20.33 && y < 21.0) ext = corbel(s) ? 17.4 : 17;
  else if (y >= 21.0 && y < 21.67) ext = 17.67;
  else if (y >= 21.67) ext = 17.5;
  if (has) {
    const half = lowHalf(BL);
    if (lowOpen(u, y, half)) return d >= 16.33 && d < 16.67 && lowTrac(u, y) ? C.stoneL : 0;      // cửa sổ thấp: tracery ở giữa độ dày, kính (khối thô) phía sau
    if (lowOpen(u, y, half, q)) return d < 17.4 ? C.stoneL : 0;                                    // mũ cửa + trụ nhỏ hai bên
    if (y >= 10 && y < 14.7) {                                                                     // ĐẦU HỒI nhọn
      const hw = 2.45 * (1 - (y - 10) / 4.7), au = Math.abs(u);
      if (au < hw) {
        const ring = Math.hypot(u, y - 11.9), rim = au > hw - 0.5 || (ring > 0.55 && ring < 0.9);
        return d < (rim ? 17.67 : 17.33) ? (rim ? C.stoneL : C.stone) : 0;
      }
      if (au < hw + q && Math.floor(y * 3) % 2 === 0) return d < 17.5 ? C.stoneL : (d < 17 ? C.stone : 0);   // gai (crocket) dọc mép
    }
    if (y >= 14.7 && y < 15.5 && Math.abs(u) < 0.2) return d < 17.4 ? C.stoneL : 0;                // chóp đầu hồi
    if (triOpen(u, y)) {                                                                           // cửa sổ gác: hốc nông, kính tối, mullion
      if (d < 16.33) return GLASSD;
      return d >= 16.67 && d < 17 && (Math.abs(u) < 0.17 || y < 15.93) ? C.stoneL : 0;
    }
    if (triOpen(u, y, q)) return d < 17.33 ? C.stoneL : 0;
  }
  return d < ext ? (y >= 20.33 || y < 1.25 || (y >= 9.67 && y < 10) || (y >= 14.67 && y < 15) ? C.stoneL : C.stone) : 0;
}
/** Trụ chống (thân bậc thang + mũi tháp + thú đá). pd = khoảng cách tới tim trụ. */
function pierCell(d: number, y: number, pd: number): number {
  if (pd >= 0.92 || d < 17 || d >= 23.2) return 0;
  if (y < 21.9) {
    if (pd >= 0.85) return 0;
    let ext = y < 8 ? 22.6 : y < 15 ? 21.8 : 21.0;
    if (y >= 8 && y < 8.33) ext = 22.85; else if (y >= 15 && y < 15.33) ext = 22.05; else if (y >= 21.4) ext = 21.3;     // gờ chìa mỗi bậc
    if (d < ext) return y >= 8 && y < 8.33 || y >= 15 && y < 15.33 || y >= 21.4 ? C.stoneL : C.stone;
    const g = beast(d, y, pd, 20.9, 19.4, 0, 1, 0, 0);                                            // thú đá chìa nước ở mặt ngoài trụ bậc 3
    return g;
  }
  return pinn(d, y, pd, 21.3, 0, 21.7, 1.5, 6.5, 8.0);
}
/** Vòm bay đôi từ đỉnh trụ tới tường gian giữa. */
function flyerCell(d: number, y: number, pd: number): number {
  if (pd >= 0.62 || d < 10.3 || d >= 21.3 || y < 22 || y >= 33) return 0;
  const t = (21.3 - d) / 11.0, yt = 27.0 + 4.7 * Math.pow(t, 1.1), th = 1.5 - 0.85 * t;
  if (y < yt && y >= yt - th) return yt - y < 0.33 ? C.stoneL : C.stone;
  const yl = 22.4 + 5.2 * t;
  return t > 0.1 && t < 0.97 && y < yl && y >= yl - 0.5 ? C.stoneD : 0;
}
/** Tầng cao gian giữa (d 10–11,2): cửa sổ dài có tracery, trụ tường, mái đua, lan can + mũi nhỏ. */
function clereCell(ax: number, z: number, d: number, y: number, has: boolean, s: number): number {
  if (d < 10 || d >= 11.2 || y < 22 || y >= 34.5) return 0;
  const q = 1 / 3, k10 = BAP ? 10 / 16.5 : 1, u = BU * k10, len = BL * k10, pd = pierDist(ax, z, 10);
  let ext = 10;
  if (has) {
    const half = clereHalf(len);
    if (clereOpen(u, y, half)) return d < 10.33 && clereTrac(u, y) ? C.stoneL : 0;
    if (clereOpen(u, y, half, q)) return d < 10.5 ? C.stoneL : 0;                                  // mũ cửa
  }
  if (y < 22.4) ext = 10.5;
  if (pd < 0.75 && y < 31) ext = Math.max(ext, 11.0);                                              // trụ tường (nơi vòm bay tựa vào)
  if (y >= 31 && y < 31.67) ext = Math.max(ext, corbel(s) ? 10.9 : 10.6);
  else if (y >= 31.67 && y < 32) ext = Math.max(ext, 10.67);
  if (y >= 32 && y < 34.4 && d >= 10.17 && d < 10.5) {                                             // lan can mái + mũi nhỏ ở tim trụ
    if (pd < 0.4 && y < 34.4 - Math.max(0, pd - 0.1) * 3) return C.stoneL;
    if (y < 33.34 && (y < 32.33 || y >= 33.0 || bal(s))) return C.stoneL;
  }
  return d < ext ? C.stone : 0;
}
/** Mặt cánh ngang (ax ≥ 20, z 62–76): tháp góc, hoa hồng lớn, hoa hồng nhỏ, cung mù, đầu hồi cổng, gờ mái. */
function transeptCell(ax: number, y: number, z: number): number {
  const u = z - ZT, au = Math.abs(u);
  if (au > 4.2) {                                                                                  // tháp góc 2,6 × 2,6, thân tới y 41 rồi chóp nhọn
    const zt = u < 0 ? 63.3 : 74.7;
    if (Math.abs(z - zt) > 1.3 || ax < 20.1 || ax >= 23.2) return 0;
    if (ax < 22 && y < 33) return 0;
    if (y < 41) { const band = y % 6 >= 5.67; return ax < (band ? 23.1 : 22.85) ? (band ? C.stoneL : C.stone) : 0; }
    return pinn(ax, y, z, 21.4, zt, 41, 2.5, 0.3, 10.2);
  }
  if (ax < 22 || ax >= 23.3) return 0;
  const fx = ax - 22;
  const gt = 32 + (7 - au) * 1.43;                                                                 // đường mái đầu hồi
  if (y >= 31 && y < 31.67) return fx < 0.6 ? C.stoneL : 0;
  if (y >= 9.67 && y < 10 && au >= 3.9) return fx < 0.33 ? C.stoneL : 0;                          // (không chắn vòm cổng)
  if (y >= 12.7 && y < 20.9) {                                                                     // đầu hồi nhọn trên cổng (chồng lên dải cung mù)
    const hw = 3.8 * (1 - (y - 12.7) / 8.2);
    if (au < hw) {
      const ring = Math.hypot(u, y - 16.4), rim = au > hw - 0.55 || (ring > 0.7 && ring < 1.05);
      return fx < (rim ? 1.0 : 0.67) ? (rim ? C.stoneL : C.stone) : 0;
    }
    if (au < hw + 0.35 && Math.floor(y * 2.5) % 2 === 0 && fx < 0.8) return C.stoneL;
  }
  if (y >= 20.9 && y < 21.9 && au < 0.2) return fx < 0.5 ? C.stoneL : 0;
  if (y >= 14.67 && y < 19.33 && au < 5.5) {                                                       // dải cung mù (arcature)
    if (y < 15 || y >= 19) return fx < 0.5 ? C.stoneL : 0;
    const f = u - Math.round(u);
    if (Math.abs(f) < 0.17) return fx < 0.33 ? C.stoneL : 0;
    if (y >= 17.6 && Math.abs(u - Math.floor(u) - 0.5) > 0.5 * (1 - (y - 17.6) / 1.4)) return fx < 0.33 ? C.stone : 0;
  }
  const dy = y - 26.2, r = Math.hypot(u, dy);
  if (r < 6.4 && y > 19.5) {                                                                       // HOA HỒNG LỚN
    if (r >= 6.05) return fx < 0.5 ? C.stoneL : 0;
    if (fx >= 0.33) return 0;
    if (r >= 5.4 || r < 0.95 || (r >= 3.1 && r < 3.45)) return C.stoneL;
    const a = Math.atan2(dy, u) + Math.PI, sec = (Math.PI * 2) / 24, idx = Math.floor(a / sec), fr = a / sec - Math.round(a / sec);
    if (Math.abs(fr) * sec * r < 0.17) return C.stoneL;                                            // nan hoa
    if (r > 3.45) {                                                                                // vòng cánh hoa nhỏ giữa các nan
      const ac = (idx + 0.5) * sec - Math.PI, pxx = 4.45 * Math.cos(ac), pyy = 4.45 * Math.sin(ac), dd = Math.hypot(u - pxx, dy - pyy);
      if (dd >= 0.62 && dd < 0.95) return C.stoneL;
    }
    return 0;
  }
  const r2 = Math.hypot(u, y - 36);
  if (r2 < 2.1 && fx < 0.33) {                                                                     // hoa hồng nhỏ trên đầu hồi
    if (r2 >= 1.5 || r2 < 0.4) return C.stoneL;
    const a = Math.atan2(y - 36, u) + Math.PI, sec = Math.PI / 4, fr = a / sec - Math.round(a / sec);
    return Math.abs(fr) * sec * r2 < 0.17 ? C.stoneL : 0;
  }
  if (y >= gt - 0.4 && y < gt + 0.2 && y >= 32) return fx < 0.6 ? C.stoneL : 0;                    // viền mái đầu hồi
  if (y >= gt + 0.2 && y < gt + 0.75 && y >= 32 && Math.floor(au * 1.4) % 2 === 0 && fx < 0.4) return C.stoneL;   // gai dọc mái đầu hồi
  if (au < 0.17 && y >= 42.2 && y < 46) return fx < 0.33 ? C.gold : 0;                             // thánh giá chóp đầu hồi
  if (au < 0.7 && y >= 44 && y < 44.4) return fx < 0.33 ? C.gold : 0;
  return 0;
}

/** Màu + hình của một ô mịn ở (ax ≥ 0, y, z) (mét) trên mặt bên; 0 = trống. */
function sideCell(ax: number, y: number, z: number): number {
  if (z >= 61.9 && z < 76.1 && ax >= 20) return transeptCell(ax, y, z);
  if (z >= 61.9 && z < 76.1 && ax >= 15) return 0;                                                 // thuộc khối thô của cánh ngang
  if (z < 14) return 0;
  const d = z > ZA ? Math.hypot(ax, z - ZA) : ax;
  if (d < 10 || d >= 23.3) return 0;
  const has = sideBay(ax, z), s = z > ZA ? (Math.atan2(ax, z - ZA)) * d : z;
  let c = 0;
  if (y < 23.4 && d >= 16 && d < 18.2) c = aisleCell(d, y, has, s);
  if (!c && d >= 17) { const pd = pierDist(ax, z, d); if (pd < 0.92) c = pierCell(d, y, pd); if (!c && y >= 22 && pd < 0.62) c = flyerCell(d, y, pd); }
  if (!c && d < 11.2) c = clereCell(ax, z, d, y, has, s);
  return c;
}

const SX = 25, SY = 54, SZA = 14, SZB = 133;
export function generateSideFine(): { cubes: [number, number, number, number][] } {
  const NX_ = SX * FR, NY_ = SY * FR, NZ_ = (SZB - SZA) * FR;
  const idx = (ix: number, iy: number, iz: number) => (iy * NZ_ + iz) * NX_ + ix;
  const a = new Uint32Array(NX_ * NY_ * NZ_);
  for (let iy = 0; iy < NY_; iy++) {
    const y = (iy + 0.5) / FR;
    for (let iz = 0; iz < NZ_; iz++) {
      const z = SZA + (iz + 0.5) / FR;
      for (let ix = 0; ix < NX_; ix++) { const c = sideCell((ix + 0.5) / FR, y, z); if (c) a[idx(ix, iy, iz)] = c | 0x1000000; }
    }
  }
  const solidAt = (ix: number, iy: number, iz: number) => {                                        // ix < 0 → lật gương (đỉnh vòng cung nằm trên trục)
    if (ix < 0) ix = -1 - ix;
    return ix < NX_ && iy >= 0 && iy < NY_ && iz >= 0 && iz < NZ_ && a[idx(ix, iy, iz)] !== 0;
  };
  const NBR: [number, number, number][] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const cubes: [number, number, number, number][] = [];
  for (let iy = 0; iy < NY_; iy++) for (let iz = 0; iz < NZ_; iz++) for (let ix = 0; ix < NX_; ix++) {
    const v = a[idx(ix, iy, iz)];
    if (!v) continue;
    let ext = false, top = false, sdx = 0, sdz = 0;
    for (const [p, q, r] of NBR) { if (iy + q < 0 || solidAt(ix + p, iy + q, iz + r)) continue; ext = true; if (q === 1) top = true; else if (q === 0 && !sdx && !sdz) { sdx = p; sdz = r; } }
    if (!ext) continue;
    const base = v & 0xffffff, y = (iy + 0.5) / FR, z = SZA + (iz + 0.5) / FR;
    let drip = 0;
    if (sdx !== 0 || sdz !== 0) for (let m = 1; m <= 9 * FR; m++) if (solidAt(ix + sdx, iy + m, iz + sdz)) { drip = 1 - (Math.ceil(m / FR) - 1) / 10; break; }
    const over = (sdx !== 0 || sdz !== 0) && solidAt(ix + sdx, iy + 1, iz + sdz);
    const col = (sgn: number) => {
      if (!isStone(base)) return base;
      const x = sgn * (ix + 0.5) / FR, ixw = sgn > 0 ? ix : -1 - ix;
      return weatherExtF(x, y, z, base, top, sgn * sdx, sdz, drip, over, ixw, iy, SZA * FR + iz);
    };
    cubes.push([ix, iy, SZA * FR + iz, col(1)]);                                                   // bên Đông (+x)
    cubes.push([-1 - ix, iy, SZA * FR + iz, col(-1)]);                                             // bên Tây (−x): lật gương
  }
  return { cubes };
}

/* ───────────── Sinh toàn bộ khối ───────────── */
export function generateNotreDame() {
  const g = new Grid();
  const glow: NDGlow[] = [];
  const doors: NDDoor[] = [];
  const props: NDProp[] = [];

  /* 1) Nền đá + sân trước */
  for (let z = -8; z < 132; z++) for (let x = -30; x < 30; x++) {
    const edge = x === -30 || x === 29 || z === -8 || z === 131;
    g.set(x, -1, z, edge ? shade(C.plinthEdge, 0.95 + 0.1 * hash(x, z, 1)) : z < -1 ? (((x >> 1) + (z >> 1)) & 1 ? C.plaza1 : C.plaza2) : C.plinth);
  }
  for (let z = -4; z < -2; z++) for (let x = -12; x < 12; x++) g.set(x, 0, z, st(x, 0, z, C.stoneL));          // bậc thềm trước cổng chính

  /* 2) Khối chính: mặt tiền + tháp, thân gian giữa/hành lang, cánh ngang, mái */
  for (let y = 0; y < 64; y++) for (let z = 0; z < 132; z++) for (let x = -30; x < 30; x++) {
    const cx = x + 0.5, cz = z + 0.5, ax = Math.abs(cx);
    let solid = false, roof = false, ridge = false;
    if (z >= 14) {                                                                           // z < 14: mặt tiền + tháp → sinh ở lưới mịn (generateFacadeFine)
      const d = bodyDist(cx, cz);
      if (d < 16 && y < 22) solid = true;                                                    // lõi tường hành lang; lớp ngoài d 16–17 + trụ + chi tiết → lưới mịn (generateSideFine)
      else if (d < 10 && y >= 22) { const top = 32 + (10 - d) * 1.43; if (y < top) { solid = true; roof = y >= 32; ridge = roof && top - y < 1.8 && d < 1.2; } }
      if (ax < 22 && Math.abs(cz - ZT) < 7) {                                                // cánh ngang
        const top = 32 + (7 - Math.abs(cz - ZT)) * 1.43;
        if (y < top) { solid = true; if (y >= 32 && ax < 20.5) { roof = true; ridge = top - y < 1.8 && Math.abs(cz - ZT) < 1.2; } else roof = false; }
      }
    }
    if (!solid) continue;
    let c: number;
    if (roof) c = ridge ? shade(C.lead, 0.9 + 0.1 * hash(x, z, 9)) : shade(C.slate, ((y + (x >> 1)) & 1 ? 1.0 : 0.88) + 0.06 * hash(x, y, z));
    else if (y === 21 && z >= 14 && bodyDist(cx, cz) >= 10) c = shade(C.deck, 0.92 + 0.12 * hash(x, z, 2));       // mái hành lang
    else c = st(x, y, z);
    g.set(x, y, z, c);
  }

  /* 5) DORMER trên mái: gian giữa (mỗi nhịp), cung thánh (3 nhịp/bên), cánh ngang (2/bên) */
  BAYS_Z.forEach((zc, i) => { if (i % 2 === 1 || i === 6) for (const sx of [-1, 1]) dormer(g, sx * 7.5, Math.floor(zc), sx, 0, 7.5, 10); });
  for (const deg of [27, 63]) for (const sx of [-1, 1]) {
    const a = (deg * Math.PI) / 180;
    dormer(g, sx * 7.5 * Math.sin(a), ZA + 7.5 * Math.cos(a), sx * Math.sin(a), Math.cos(a), 7.5, 10);
  }
  for (const xc of [-18, -13, 13, 18]) for (const sz of [-1, 1]) dormer(g, xc, ZT + sz * 5.5, 0, sz, 5.5, 7);

  /* 6) CỬA SỔ KÍNH MÀU: khoét xuyên tường, kính sáng nhìn được cả từ trong lẫn ngoài */
  // 6a) KÍNH cửa sổ thấp hành lang (lớp trong d 15..16): cùng hình dạng với khung tracery của lưới mịn (lowOpen); phần d ≥ 16 do lưới mịn dựng
  for (let y = 1; y < 12; y++) for (let z = 14; z < 132; z++) for (let x = -20; x < 20; x++) {
    const cx = x + 0.5, cz = z + 0.5, d = bodyDist(cx, cz);
    if (d < 15 || d >= 16) continue;
    const b = exBay(cx, cz, 16.5); if (!b) continue;
    if (!lowOpen(b.u, y + 0.5, lowHalf(b.len))) continue;
    g.lit(x, y, z, stain(b.n, Math.floor(b.u + 8), y, 1));
  }
  // 6b) tầng cao gian giữa (clerestory): khoét từ mặt trong (d 6..9), kính ở lớp ngoài (d 9..10); tracery + mũ cửa ở lưới mịn (d ≥ 10)
  for (let y = 23; y < 34; y++) for (let z = 14; z < 125; z++) for (let x = -12; x < 12; x++) {
    const cx = x + 0.5, cz = z + 0.5, d = bodyDist(cx, cz);
    if (d < 6 || d >= 10) continue;
    const b = exBay(cx, cz, 10); if (!b) continue;
    if (!clereOpen(b.u, y + 0.5, clereHalf(b.len))) continue;
    if (d < 9) g.del(x, y, z); else g.lit(x, y, z, stain(b.n, Math.floor(b.u + 8), y, 2));
  }

  /* 9) CÁNH NGANG: cổng + hoa hồng nam/bắc + tháp nhỏ 4 góc */
  const TR: Box = { x0: -22, x1: 22, z0: 62, z1: 76 };
  for (const f of ["W", "E"] as Face[]) {
    portal(g, f, TR, ZT, [8, 6], 6, 4, 6, false);
    doors.push({ face: f, x: fc(f, TR, ZT, 3)[0], z0: ZT - 2, z1: ZT + 2, h: 6, dir: f === "W" ? 1 : -1 });   // ô cửa = độ sâu 3 (sau 2 lớp vòm)
    rose(g, f, TR, ZT, 26.2, 6.0, 0, 1);                                                      // kính hoa hồng lớn sát mặt tường — nan hoa + cánh hoa do lưới mịn dựng ngay phía trước
    rose(g, f, TR, ZT, 36, 1.8, 0, 1);
  }

  /* 10) MŨI THÁP NHỌN (flèche) cao 91 m tại giao điểm gian giữa – cánh ngang */
  const rAt0 = (y: number) => y < 50 ? 5 : y < 58 ? 4.2 - (y - 50) * 0.1 : y < 70 ? 3.4 - (y - 58) / 12 : y < 82 ? 2.4 - (y - 70) / 12 : 1.4 - (y - 82) * 0.1;
  const rAt = (y: number) => rAt0(y) * 0.72;                                              // mũi tháp mảnh hơn như ảnh
  for (let y = 44; y < 91; y++) {
    const r = rAt(y), small = r < 1.6;
    for (let x = -7; x < 7; x++) for (let z = ZT - 7; z < ZT + 7; z++) {
      const dx = Math.abs(x + 0.5), dz = Math.abs(z + 0.5 - ZT);
      let ok = small ? dx <= Math.max(0.5, r) && dz <= Math.max(0.5, r) : dx <= r && dz <= r && dx + dz <= r * 1.5;
      let c = shade(C.spire, 0.9 + 0.2 * hash(x, y, z));
      if (y === 50 || y === 58 || y === 70 || y === 82) { const r2 = r + 1; ok = ok || (dx <= r2 && dz <= r2 && dx + dz <= r2 * 1.5 && !small); c = shade(C.copper, 0.9 + 0.15 * hash(x, z, y)); }
      if (y >= 44 && y < 50) c = st(x, y, z, C.lead);
      if (y === 90) c = C.gold;
      if (ok) g.set(x, y, z, c);
    }
  }
  for (const [sx, sz] of [[3, 3], [-4, 3], [3, -4], [-4, -4]]) {                              // 4 tháp nhỏ + tượng các tông đồ ở chân mũi tháp
    for (let y = 50; y < 61; y++) g.set(sx, y, ZT + sz, shade(C.copper, 0.9 + 0.15 * hash(sx, y, sz)));
    for (const [ax, az] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) g.set(sx + ax, 53, ZT + sz + az, C.copper);
    g.set(sx, 61, ZT + sz, C.gold);
  }
  for (let y = 54; y < 82; y += 4) {                                                          // gai trang trí (crockets) 4 mặt
    const r = Math.floor(rAt(y));
    for (const [cx, cz] of [[0, ZT + r], [-1, ZT - 1 - r], [r, ZT], [-1 - r, ZT - 1]]) g.set(cx, y, cz, C.copper);
  }

  /* 11) Khoét nội thất: gian giữa có VÒM (cao ≈39), hành lang bên cao 20, cánh ngang có vòm */
  for (let y = 0; y < 42; y++) for (let z = 4; z < 122; z++) for (let x = -18; x < 18; x++) if (interiorAir(x, y, z)) g.del(x, y, z);

  // 11a) HÀNG CỘT VÒM (arcade): tường d 6..8 với cung nhọn giữa các trụ + triforium (hốc mù) phía trên
  for (let y = 0; y < 20; y++) for (let z = 8; z < 122; z++) for (let x = -9; x < 9; x++) {
    const cx = x + 0.5, cz = z + 0.5, d = bodyDist(cx, cz);
    if (d < 6 || d >= 8 || (cz >= 58 && cz < 80)) continue;                                   // bỏ chỗ giao cánh ngang
    const b = bay(cx, cz, 7), half = b.len / 2 - 0.8, au = Math.abs(b.u);
    if (au < half && y + 0.5 < archTop(b.u, half, 9, 5)) continue;                            // lỗ cung nhọn
    const nh = half - 1;
    if (y >= 15 && nh > 0.8 && au < nh && y + 0.5 < archTop(b.u, nh, 15, 3)) {                // hốc triforium: khoét lớp trong, nền sẫm
      if (d < 7) continue;
      g.set(x, y, z, shade(C.stoneW, 0.6)); continue;
    }
    const ring = au < half + 1 && y + 0.5 < archTop(b.u, half + 1, 9, 6);                     // viền cung (voussoir)
    g.set(x, y, z, st(x, y, z, ring ? C.stoneL : y < 9 ? C.stoneD : C.stone));
  }
  for (let z = 8; z < 122; z++) for (let x = -7; x < 7; x++) {                                // cột nhỏ (colonnette) vươn từ đầu trụ lên chân vòm + gờ y=19
    const cx = x + 0.5, cz = z + 0.5, d = bodyDist(cx, cz);
    if (d < 5 || d >= 6 || (cz >= 58 && cz < 80)) continue;
    if (!g.has(x, 19, z)) g.set(x, 19, z, st(x, 19, z, C.stoneL));
    const b = bay(cx, cz, 7); if (Math.abs(b.u) < b.len / 2 - 0.8) continue;
    const topY = Math.ceil(vaultTop(d) - 0.5);
    for (let y = 0; y < topY; y++) if (!g.has(x, y, z)) g.set(x, y, z, st(x, y, z, C.stoneL));
  }

  // 11a-2) CỘT TRÒN: đế loe (y 0-1) · thân tròn (y 2-7) · ĐẦU CỘT LÁ loe ra (y 8-9) ngay chỗ chân cung nhọn
  const piers: [number, number][] = [];
  for (let zc = 17; zc <= 105; zc += 8) { if (zc > 57 && zc < 81) continue; for (const sx of [-1, 1]) piers.push([sx * 7, zc]); }
  for (const deg of [0, 30, 60]) { const a = (deg * Math.PI) / 180; for (const sx of deg === 0 ? [1] : [-1, 1]) piers.push([sx * 7 * Math.sin(a), ZA + 7 * Math.cos(a)]); }
  for (const [px, pz] of piers) for (let x = Math.floor(px - 3); x <= Math.ceil(px + 3); x++) for (let z = Math.floor(pz - 3); z <= Math.ceil(pz + 3); z++) {
    const r = Math.hypot(x + 0.5 - px, z + 0.5 - pz);
    if (r > 1.65) continue;
    for (let y = 0; y < 10; y++) {
      if (y >= 2 && y < 8) { if (r <= 1.3) g.set(x, y, z, st(x, y, z, C.stone)); continue; }          // thân
      if (y < 2) g.set(x, y, z, st(x, y, z, C.stoneD));                                               // đế
      else g.set(x, y, z, st(x, y, z, ((x + z + y) & 1) === 0 ? C.stoneL : C.stone));               // đầu cột: lá xen kẽ sáng/tối
    }
  }

  // 11b) SƯỜN VÒM gian giữa + cung thánh + giao cánh ngang (sườn ngang, sườn chéo, chìa vòm vàng)
  for (let z = 4; z < 122; z++) for (let x = -6; x < 6; x++) {
    const cx = x + 0.5, cz = z + 0.5, d = bodyDist(cx, cz); if (d >= 6) continue;
    const r = ribAt(cx, cz); if (!r) continue;
    const yc = Math.ceil(vaultTop(d) - 0.5);
    for (let y = yc - 2; y < yc; y++) if (!g.has(x, y, z)) g.set(x, y, z, r === 2 ? C.gold : C.rib);
  }
  // 11c) sườn vòm trần hành lang bên (sườn ngang + 2 sườn chéo mỗi nhịp)
  for (let z = 8; z < 122; z++) for (let x = -16; x < 16; x++) {
    const cx = x + 0.5, cz = z + 0.5, d = bodyDist(cx, cz);
    if (d < 8 || d >= 15 || (cz >= 57 && cz < 81) || g.has(x, 19, z)) continue;
    const b = bay(cx, cz, 11.5), hl = b.len / 2, q = (hl / 7) * (d - 8);
    if (Math.abs(b.u) > hl - 1 || Math.abs(b.u - (-hl + 2 * q)) < 0.9 || Math.abs(b.u - (hl - 2 * q)) < 0.9) g.set(x, 19, z, st(x, 19, z, C.rib));
  }

  // 11d) sàn lát caro + vệt sáng màu từ cửa sổ hành lang bên rọi xuống
  for (let z = 4; z < 122; z++) for (let x = -18; x < 18; x++) {
    const cx = x + 0.5, cz = z + 0.5, d = bodyDist(cx, cz);
    if (!(g.has(x, -1, z) && !g.has(x, 0, z) && (d < 15 || (Math.abs(cx) < 18 && Math.abs(cz - ZT) < 5)))) continue;
    let c = ((Math.floor((x + z) / 4) + Math.floor((x - z) / 4)) & 1) === 0 ? C.tileL : C.tileD;   // ô thoi (caro xoay 45°) như ảnh
    if (cz >= 17 && d >= 8 && d < 15) {
      const b = bay(cx, cz, 12);
      if (!skipBay(b.n)) {
        const w = Math.max(0, 1 - Math.abs(b.u) / 2.8) * Math.exp(-Math.pow((15 - d - 4) / 3, 2));
        c = mix(c, stain(b.n, 6, 8, 1), 0.4 * w);
      }
    }
    g.set(x, -1, z, c);
  }
  /* 11e) GHẾ GỖ mặt cói: hàng ngang xếp thành khối 2 bên lối đi giữa (gian giữa) + giữa 2 gian bên, quay mặt về bàn thờ */
  const put = (x: number, y: number, z: number, c: number) => { if (g.has(x, y, z)) return false; g.set(x, y, z, c); return true; };
  const chairList: NDChair[] = [];
  const chairBlock = (x0: number, x1: number, z0: number, z1: number) => {
    props.push({ x0, x1, z0, z1: z0 + 3 * Math.floor((z1 - z0) / 3) + 1 });
    for (let z = z0; z <= z1; z += 3) for (let x = x0; x <= x1; x++) {
      if (!g.has(x, -1, z)) continue;
      const parts: NDChairPart[] = [];
      if (put(x, 0, z, C.chairFrame)) parts.push({ k: 0, x, y: 0, z, c: 0 });                                                              // lưng ghế (dưới)
      if (put(x, 1, z, ((x - x0) & 1) === 0 ? C.chairBack : C.chairFrame)) parts.push({ k: 1, x, y: 1, z, c: 0 });                        // lưng ghế (trên): xen 2 tông gỗ → thấy từng chiếc
      if (put(x, 0, z + 1, C.straw)) parts.push({ k: 2, x, y: 0, z: z + 1, c: 0 });                                                       // mặt ngồi cói
      if (parts.length) chairList.push({ parts });
    }
  };
  chairBlock(1, 4, 14, 52); chairBlock(-5, -2, 14, 52);                                       // gian giữa: lối đi giữa rộng 2 m
  chairBlock(10, 12, 17, 52); chairBlock(-13, -11, 17, 52);                                   // 2 gian bên

  props.push({ x0: -2, x1: 1, z0: 8, z1: 11 });                                                // bể nước thánh
  props.push({ x0: -2, x1: 1, z0: ZA - 6, z1: ZA - 5 });                                       // bàn thờ + thánh giá
  /* 11f) BỂ NƯỚC THÁNH tròn (đồng sẫm, bệ đá) ở lối vào gian giữa */
  for (let x = -4; x <= 3; x++) for (let z = 6; z <= 13; z++) {
    const r = Math.hypot(x + 0.5, z + 0.5 - 10);
    if (r <= 1.0) { g.set(x, 0, z, st(x, 0, z, C.stoneD)); g.set(x, 1, z, st(x, 1, z, C.stoneD)); }   // bệ
    if (r <= 2.0) g.set(x, 2, z, r <= 1.4 ? C.water : C.bronze);                                       // đáy bể + mặt nước
    if (r > 1.4 && r <= 2.0) g.set(x, 3, z, C.bronze);                                                 // thành bể
  }

  for (let y = 0; y < 2; y++) for (let x = -2; x < 2; x++) for (let z = ZA - 6; z < ZA - 4; z++) g.set(x, y, z, C.stoneL);   // bàn thờ
  for (const x of [-3, -2, 1, 2]) glow.push({ x: x + 0.5, y: 2.4, z: ZA - 5, s: 0.35, color: 0xffb347, speed: 5 + x, phase: x, min: 0.55 });

  /* 11g) THÁNH GIÁ trên bàn thờ + vầng sáng */
  for (let y = 2; y < 8; y++) for (const x of [-1, 0]) g.set(x, y, ZA - 5, C.gold);
  for (let x = -3; x <= 2; x++) for (const y of [6, 7]) g.set(x, y, ZA - 5, C.gold);
  glow.push({ x: 0, y: 6.5, z: ZA - 5 - 0.8, s: 0.9, color: 0xfff0c0, speed: 1, phase: 0, min: 0.85 });

  /* 11h) ĐÈN CHÙM đồng treo dây đỏ dài (như ảnh): vòng đèn 3×3, tay nối vào trục, mặt nến phát sáng */
  const chandelier = (cx: number, cz: number, yRing: number, yTop: number) => {
    for (let y = yRing + 2; y <= yTop; y++) put(cx, y, cz, C.cord);                           // dây đỏ
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (dx || dz) put(cx + dx, yRing, cz + dz, C.brass);   // vòng
    put(cx, yRing + 1, cz, C.brass); put(cx, yRing - 1, cz, C.brass);                         // trục + giọt pha lê dưới
    for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) put(cx + dx, yRing + 1, cz + dz, C.brass);   // tay nối
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) glow.push({ x: cx + 0.5 + dx, y: yRing + 1.4, z: cz + 0.5 + dz, s: 0.4, color: 0xffd27a, speed: 2, phase: cx + cz + dx, min: 0.75 });
    glow.push({ x: cx + 0.5, y: yRing - 0.2, z: cz + 0.5, s: 0.7, color: 0xffe0a0, speed: 1.5, phase: cz, min: 0.8 });
  };
  for (let z = 21; z < 100; z += 8) {
    if (z > 55 && z < 83) continue;
    chandelier(4, z, 10, 33); chandelier(-5, z, 10, 33);                                      // gian giữa: sát hàng cột, dây dài lên tận vòm
    chandelier(11, z, 10, 18); chandelier(-12, z, 10, 18);                                    // 2 gian bên: dây ngắn lên trần
  }
  for (let z = 17; z < 100; z += 8) {                                                         // đèn tường trên đầu trụ
    if (z > 55 && z < 83) continue;
    for (const sx of [-1, 1]) glow.push({ x: sx * 4.6, y: 6.5, z: z + 0.5, s: 0.35, color: 0xffb347, speed: 3, phase: z, min: 0.6 });
  }

  /* 11i) GHẾ tách khỏi lưới khối: lấy màu phong hoá rồi xoá ô → sàn dưới ghế vẫn được xuất (khi ghế gãy không bị lủng), ghế dựng riêng thành InstancedMesh để bắn vỡ được */
  for (const ch of chairList) for (const p of ch.parts) p.c = finish(g, p.x, p.y, p.z, g.col(p.x, p.y, p.z));
  for (const ch of chairList) for (const p of ch.parts) g.del(p.x, p.y, p.z);

  /* 12) Xuất các khối nhìn thấy được (có ít nhất 1 mặt tiếp xúc không khí), phong hoá màu đá ở bước này */
  const cubes: [number, number, number, number][] = [];
  for (let y = -1; y < 99; y++) for (let z = -8; z < 132; z++) for (let x = -32; x < 32; x++) {
    if (!g.has(x, y, z)) continue;
    const exposed = !g.has(x + 1, y, z) || !g.has(x - 1, y, z) || !g.has(x, y + 1, z) || (y > -1 && !g.has(x, y - 1, z)) || !g.has(x, y, z + 1) || !g.has(x, y, z - 1);
    if (!exposed) continue;
    const c = g.col(x, y, z);
    cubes.push([x, y, z, y >= 0 ? finish(g, x, y, z, c) : c]);
  }
  const facade = generateFacadeFine(), side = generateSideFine();
  return { chairs: chairList, cubes, glow: [...glow, ...g.glass], fine: { FR: facade.FR, cubes: facade.cubes.concat(side.cubes), glow: facade.glow } as NDFine, doors, props, occ: g.a };
}

/* ───────────── Dựng lưới mịn thành mesh GỘP MẶT (chỉ mặt lộ ra ngoài), chia ô 24 m để được cắt xén theo khung nhìn ───────────── */
/**
 * 317 nghìn khối mịn mà dựng bằng InstancedMesh hộp (12 tam giác/khối) thì quá nặng. Ở đây chỉ phát ra những MẶT có hàng xóm trống
 * (và không bị khối thô che): ~2–3 mặt/khối thay vì 6, đỉnh dùng Int16 (đơn vị mịn, mesh scale 1/FR), màu/UV/pháp tuyến 8 bit → nhẹ về bộ nhớ.
 * Cùng pixel-texture 8×8 như mọi khối khác của game → nhìn vẫn là khối pixel.
 */
const FACE_DIRS: [number, number, number, [number, number, number][]][] = [
  [1, 0, 0, [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]]], [-1, 0, 0, [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]]],
  [0, 1, 0, [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]]], [0, -1, 0, [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]],
  [0, 0, 1, [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]]], [0, 0, -1, [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]]],
];
const FACE_UV: [number, number][] = [[0, 0], [0, 1], [1, 1], [1, 0]];
/** hidden(x,y,z): ô mịn (x,y,z) có đang bị khối KHÁC (lưới thô) lấp không → mặt hướng vào đó bị bỏ. */
export function buildFineGroup(cubes: [number, number, number, number][], fr: number, hidden: (fx: number, fy: number, fz: number) => boolean, CH = 72): THREE.Group {
  const coarseHas = hidden;
  const key = (x: number, y: number, z: number) => ((z + 64) * 512 + y) * 1024 + (x + 512);
  const occ = new Set<number>(); for (const [x, y, z] of cubes) occ.add(key(x, y, z));
  const n = cubes.length, mask = new Uint8Array(n), cid = new Int32Array(n), chunkIdx = new Map<number, number>(), cnt: number[] = [], org: [number, number, number][] = [];
  for (let i = 0; i < n; i++) {                                                           // lượt 1: mặt nào lộ ra + đếm mặt theo ô
    const [x, y, z] = cubes[i]; let m = 0, f = 0;
    for (let d = 0; d < 6; d++) { const [dx, dy, dz] = FACE_DIRS[d]; if (!occ.has(key(x + dx, y + dy, z + dz)) && !coarseHas(x + dx, y + dy, z + dz)) { m |= 1 << d; f++; } }
    mask[i] = m;
    if (!f) continue;
    const cx = Math.floor(x / CH), cy = Math.floor(y / CH), cz = Math.floor(z / CH), k = (cx + 8) * 4096 + (cy + 8) * 64 + (cz + 8);
    let ci = chunkIdx.get(k); if (ci === undefined) { ci = cnt.length; chunkIdx.set(k, ci); cnt.push(0); org.push([cx * CH, cy * CH, cz * CH]); }
    cid[i] = ci; cnt[ci] += f;
  }
  const P = cnt.map((c) => new Int16Array(c * 12)), Nn = cnt.map((c) => new Int8Array(c * 12)), Cc = cnt.map((c) => new Uint8Array(c * 12)), U = cnt.map((c) => new Uint8Array(c * 8)), Ix = cnt.map((c) => new Uint32Array(c * 6)), fi = cnt.map(() => 0);
  const rgb = new Map<number, [number, number, number]>(), tc = new THREE.Color();
  for (let i = 0; i < n; i++) {                                                           // lượt 2: ghi đỉnh
    const m = mask[i]; if (!m) continue;
    const [x, y, z, c] = cubes[i], ci = cid[i], [ox, oy, oz] = org[ci];
    let col = rgb.get(c); if (!col) { tc.setHex(c); col = [tc.r, tc.g, tc.b]; rgb.set(c, col); }
    const j = 1 + (hash(x * 1.7 / fr, y * 2.3 / fr, z * 3.1 / fr) - 0.5) * 0.1;
    const r = Math.min(255, Math.round(col[0] * j * 255)), g = Math.min(255, Math.round(col[1] * j * 255)), b = Math.min(255, Math.round(col[2] * j * 255));
    for (let d = 0; d < 6; d++) {
      if (!(m & (1 << d))) continue;
      const [dx, dy, dz, cr] = FACE_DIRS[d], f = fi[ci]++, v0 = f * 4;
      for (let q = 0; q < 4; q++) {
        const o = (v0 + q) * 3, uo = (v0 + q) * 2;
        P[ci][o] = x + cr[q][0] - ox; P[ci][o + 1] = y + cr[q][1] - oy; P[ci][o + 2] = z + cr[q][2] - oz - ZC * fr + oz;   // z giữ nguyên gốc (đã trừ ZC·FR), chỉ x,y dịch theo ô
        Nn[ci][o] = dx * 127; Nn[ci][o + 1] = dy * 127; Nn[ci][o + 2] = dz * 127;
        Cc[ci][o] = r; Cc[ci][o + 1] = g; Cc[ci][o + 2] = b;
        U[ci][uo] = FACE_UV[q][0] * 255; U[ci][uo + 1] = FACE_UV[q][1] * 255;
      }
      const t = f * 6; Ix[ci][t] = v0; Ix[ci][t + 1] = v0 + 1; Ix[ci][t + 2] = v0 + 2; Ix[ci][t + 3] = v0; Ix[ci][t + 4] = v0 + 2; Ix[ci][t + 5] = v0 + 3;
    }
  }
  const group = new THREE.Group(), mat = voxMat(0xffffff, { vertexColors: true });
  for (let ci = 0; ci < cnt.length; ci++) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(P[ci], 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(Nn[ci], 3, true));
    geo.setAttribute("color", new THREE.BufferAttribute(Cc[ci], 3, true));
    geo.setAttribute("uv", new THREE.BufferAttribute(U[ci], 2, true));
    geo.setIndex(new THREE.BufferAttribute(Ix[ci], 1));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.scale.setScalar(1 / fr); mesh.position.set(org[ci][0] / fr, org[ci][1] / fr, 0);
    mesh.castShadow = true; mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

/* ───────────── Dựng THREE.Group (đúng cách island/map của game) ───────────── */
export function buildNotreDame(): { group: THREE.Group; update: (t: number) => void; cubes: [number, number, number, number][]; fine: NDFine; doors: NDDoor[]; props: NDProp[]; chairs: NDChair[]; glass: NDGlassCell[]; glow: Glow } {
  const { cubes, glow, fine, doors, props, occ, chairs } = generateNotreDame();
  const gl = new Glow(), glass: NDGlassCell[] = [];
  /** speed = 0 ⇒ khối phát sáng tĩnh = ô kính màu (đèn / nến đều nhấp nháy nên speed ≠ 0) → ghi lại để bắn vỡ được */
  const addGlow = (o: NDGlow) => {
    const it = gl.add(o.x, o.y, o.z - ZC, o.s, o.color, o.speed, o.phase, o.min);
    if (o.speed === 0) glass.push({ x: o.x, y: o.y, z: o.z - ZC, h: o.s / 2, color: o.color, it, dead: false, stamp: 0 });
  };
  for (const o of glow) addGlow(o);
  const group = new THREE.Group();
  // khối thô 1 m: mesh GỘP MẶT chia ô 24 m (cắt xén theo khung nhìn, cả khi đổ bóng); hàng xóm lấy từ lưới đặc đầy đủ → không còn mặt khuất bên trong
  const solidC = (x: number, y: number, z: number) => { const ix = x + OX, iy = y + OY, iz = z + OZ; return ix >= 0 && ix < NX && iy >= 0 && iy < NY && iz >= 0 && iz < NZ && occ[(iy * NZ + iz) * NX + ix] !== 0; };
  group.add(buildFineGroup(cubes, 1, solidC, 24));
  // mặt tiền + 2 tháp + 2 mặt bên: lưới mịn 1/3 m → mesh gộp mặt, chia ô; mặt dính khối thô thì bỏ
  const coarseHas = (fx: number, fy: number, fz: number) => solidC(Math.floor((fx + 0.5) / fine.FR), Math.floor((fy + 0.5) / fine.FR), Math.floor((fz + 0.5) / fine.FR));
  group.add(buildFineGroup(fine.cubes, fine.FR, coarseHas, 72));
  for (const o of fine.glow) addGlow(o);
  if (glow.length || fine.glow.length) group.add(gl.build());
  return { group, cubes, fine, doors, props, chairs, glass, glow: gl, update: (t: number) => { if (glow.length || fine.glow.length) gl.update(t); } };
}
export const NOTRE_DAME = { length: 128, width: 48, towerH: 69, spireH: 91 };

/** Dịch z giữa toà nhà (để đặt group đúng tâm). */
export const ND_ZC = ZC;
/**
 * Hộp va chạm 2D (mặt phẳng XZ) của tường/cột để người chơi không đi xuyên toà nhà nhưng vẫn vào được cổng chính.
 * Lấy từ chính các khối ở độ cao y = 4..5 (trên đầu ghế/bể nước, qua cửa sổ thấp) rồi gộp ô thành hình chữ nhật.
 * Group được xoay -90° quanh trục đứng (mặt tiền −z → +x): toạ độ thế giới của khối (x, z) là  X = ox − (z + 0.5 − ZC),  Z = oz + (x + 0.5).
 * Trả về [tâmX, tâmZ, rộngX, dàiZ] theo mét. ox, oz phải là số nguyên để ô khớp lưới.
 */
export function ndColliders(cubes: [number, number, number, number][], ox: number, oz: number, fine?: NDFine): [number, number, number, number][] {
  const Q = 3;                                                          // độ phân giải va chạm: 1/3 m (khít với lưới mịn của mặt tiền → cửa không bị "phồng" thu hẹp)
  const cells = new Map<number, Set<number>>();                       // theo hàng X (đơn vị 1/Q m) → tập Z
  const mark = (wx: number, wz: number) => { let r = cells.get(wx); if (!r) cells.set(wx, (r = new Set())); r.add(wz); };
  for (const [x, y, z] of cubes) {
    if (y < 4 || y > 5) continue;
    const x0 = Math.floor((ox - (z + 1 - ZC)) * Q), z0 = Math.floor((oz + x) * Q);
    for (let i = 0; i < Q; i++) for (let j = 0; j < Q; j++) mark(x0 + i, z0 + j);
  }
  if (fine) for (const [x, y, z] of fine.cubes) {                   // mặt tiền + tháp nằm trong lưới mịn (1/FR m)
    const m = y / fine.FR; if (m < 4 || m >= 6) continue;
    const k = Q / fine.FR;                                              // = 1 khi FR = Q
    mark(Math.floor((ox - ((z + 0.5) / fine.FR - ZC)) * Q), Math.floor((oz + (x + 0.5) / fine.FR) * Q));
    void k;
  }
  const out: [number, number, number, number][] = [];
  const xs = [...cells.keys()].sort((a, b) => a - b);
  const open = new Map<string, [number, number, number]>();           // "z0:z1" → [x0, x1, z0]  (đang kéo dài theo X)
  let prevX = NaN;
  const emit = (k: string, v: [number, number, number]) => { const z1 = Number(k.split(":")[1]); out.push([(v[0] + v[1] + 1) / 2 / Q, (v[2] + z1 + 1) / 2 / Q, (v[1] - v[0] + 1) / Q, (z1 - v[2] + 1) / Q]); };
  const flush = (keep: Set<string>) => { for (const [k, v] of open) if (!keep.has(k)) { emit(k, v); open.delete(k); } };
  for (const wx of xs) {
    const zs = [...cells.get(wx)!].sort((a, b) => a - b), runs: [number, number][] = [];
    for (const z of zs) { const l = runs[runs.length - 1]; if (l && l[1] === z - 1) l[1] = z; else runs.push([z, z]); }
    const keys = new Set(runs.map(([a, b]) => a + ":" + b));
    if (wx !== prevX + 1) flush(new Set());
    flush(keys);
    for (const [a, b] of runs) { const k = a + ":" + b, o = open.get(k); if (o) o[1] = wx; else open.set(k, [wx, wx, a]); }
    prevX = wx;
  }
  flush(new Set());
  return out;
}

/** Hộp va chạm 2D của nội thất (ghế dài, bể nước, bàn thờ) — cùng phép biến đổi với ndColliders: X = ox − (z − ZC), Z = oz + x. Trả về [tâmX, tâmZ, rộngX, dàiZ]. */
export function ndPropColliders(props: NDProp[], ox: number, oz: number): [number, number, number, number][] {
  return props.map((p) => {
    const xa = ox - (p.z1 + 1 - ZC), xb = ox - (p.z0 - ZC), za = oz + p.x0, zb = oz + p.x1 + 1;
    return [(xa + xb) / 2, (za + zb) / 2, xb - xa, zb - za];
  });
}
