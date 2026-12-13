import * as THREE from "three";
import { hb, shade } from "../../world/vxutil";
import { T, rbox, tube } from "../../world/smooth";
import type { ColF } from "../../world/smooth";
import type { HatCtx } from "../types";
import { wedge } from "./_kit";

/**
 * BỘ DỰNG NÓN CHIẾN BINH DÙNG CHUNG — 3 kiểu dáng lấy từ 3 mẫu 3D tham chiếu:
 *   buildRoyal     Mũ Vàng Hoàng Gia  : vòm vàng khắc vòng đồng tâm, đai trán đinh tán, huy chương hai bên, sống mũi, má che, mào cánh quạt điêu khắc.
 *   buildSpartan   Mũ Spartan         : vòm đồng + mặt nạ Corinthian khoét khe mắt / sống mũi, giá mào tối màu đính ngọc trai, bờm lông hai tông màu vắt ra gáy.
 *   buildCenturion Mũ Bách Phu Trưởng : chỏm thép bóng, đai đồng, tấm trán + huy chương đồng, má che có viền + đinh tán, miếng che gáy loe, mào lông ngang xoè hình quạt.
 * Mỗi món trong src/items/medieval/*.ts chỉ gọi 1 hàm ở đây với bảng màu riêng → cùng kiểu dáng, khác chất liệu / màu / độ hiếm.
 * Toạ độ PX trong hệ đầu (xem HatCtx): đỉnh đầu y ≈ 6.15, mắt y ≈ 2.75, trán y ≈ 3.5, mặt nhìn +z. Nón đặt đáy vòm ở y = 3.8 (trên mắt) nên LỘ MẶT; chỉ má che / mặt nạ mới xuống thấp.
 */

/* ───────── tiện ích ───────── */
/** Màu kim loại: sáng dần theo độ cao (giả phản chiếu trời) + nhiễu nhẹ → đỡ phẳng dù vật liệu chung không bóng. */
const mc = (base: number, f0 = 1, f1 = f0, y0 = 3, y1 = 8.5, seed = 7): ColF => (x, y, z) => {
  const t = Math.min(1, Math.max(0, (y - y0) / (y1 - y0)));
  return shade(base, (f0 + (f1 - f0) * t) * (1 + 0.05 * (hb(Math.floor(x * 4), Math.floor(y * 4), Math.floor(z * 4), seed) - 0.5)));
};
interface Dome { yB: number; y0: number; R: number; ry: number; zs: number; zc: number }
/** Vòm của 3 kiểu mũ — dùng chung cho hình dựng và cho hiệu ứng bám mào (crestPoint). */
const DOMES: Record<"royal" | "spartan" | "centurion", Dome> = {
  royal: { yB: 3.8, y0: 4.5, R: 4.05, ry: 3.9, zs: 0.95, zc: -0.15 },
  spartan: { yB: 3.8, y0: 4.6, R: 3.98, ry: 3.5, zs: 0.95, zc: -0.15 },
  centurion: { yB: 3.8, y0: 4.3, R: 4.0, ry: 3.5, zs: 0.95, zc: -0.15 },
};
/** Bán kính vòm (nửa elip-xoid) tại độ cao y. */
const domeR = (d: Dome, y: number) => d.R * Math.sqrt(Math.max(0, 1 - ((y - d.y0) / d.ry) ** 2));
/** Đường viền vòm đi từ tâm đáy → mép đáy → lên đỉnh. */
function domeProfile(d: Dome, n = 18): number[][] {
  const a0 = Math.asin((d.yB - d.y0) / d.ry), P: number[][] = [[0, d.yB], [domeR(d, d.yB), d.yB]];
  for (let i = 1; i <= n; i++) { const a = a0 + ((Math.PI / 2 - a0) * i) / n; P.push([d.R * Math.cos(a), d.y0 + d.ry * Math.sin(a)]); }
  return P;
}
/** Điểm trên mặt vòm theo góc a quanh trục x (0 = đỉnh, dương = ra trước, âm = ra sau), lệch ra ngoài `off`. */
const domePt = (d: Dome, a: number, off = 0) => new THREE.Vector3(0, d.y0 + (d.ry + off) * Math.cos(a), d.zc + (d.R * d.zs + off) * Math.sin(a));
/** Vỏ tròn xoay CUNG (một phần vòng) có độ dày: profile khép kín [[r, y], …]; phi0 = góc bắt đầu (0 = chính diện +z, + sang +x), len = độ rộng cung. */
function arcShell(prof: number[][], phi0: number, len: number, zs: number, zc: number, seg = 28) {
  const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), seg, phi0, len);
  g.applyMatrix4(T(0, 0, zc, 0, 0, 0, 1, 1, zs)); return g;
}
const ringAt = (d: Dome, y: number, r: number, tube_ = 0.09) => new THREE.TorusGeometry(r, tube_, 6, 64).applyMatrix4(T(0, y, d.zc, Math.PI / 2, 0, 0, 1, d.zs, 1));
/** Hạt đinh tán quanh vòng bán kính r ở độ cao y (bỏ đoạn quanh gáy nếu skipBack). */
function rivets(M: HatCtx["M"], d: Dome, y: number, r: number, n: number, col: ColF | number, rad = 0.2, skipBack = false) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2; if (skipBack && Math.cos(a) < -0.55) continue;
    M.add(new THREE.SphereGeometry(rad, 8, 6), col, T(Math.sin(a) * r, y, d.zc + Math.cos(a) * r * d.zs));
  }
}
/** Dãy lá / sợi mào xếp toả tròn theo cung vòm. */
function crestStrip(M: HatCtx["M"], d: Dome, a0: number, a1: number, n: number, o: { w: number; depth: number; h: (t: number, i: number) => number; col: (t: number, i: number) => ColF | number; tilt?: (t: number) => number; off?: number; bevel?: number }) {
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1), a = a0 + (a1 - a0) * t, h = o.h(t, i), tl = o.tilt ? o.tilt(t) : 0, p = domePt(d, a, o.off ?? -0.1);
    const dir = new THREE.Vector3(0, Math.cos(a + tl), Math.sin(a + tl));
    M.add(rbox(o.w, h, o.depth, o.bevel ?? 0.16, 2), o.col(t, i), T(0, p.y + dir.y * h * 0.5, p.z + dir.z * h * 0.5, a + tl, 0, 0));
  }
}

/* ═════════════════ 1 · MŨ VÀNG HOÀNG GIA ═════════════════ */
export interface RoyalOpt { gold: number; hi: number; lo: number; gem: number; gem2: number; blade2?: number }
export function buildRoyal({ M, lathe }: HatCtx, o: RoyalOpt) {
  const d = DOMES.royal;
  const gold = mc(o.gold, 0.8, 1.12), hi = mc(o.hi, 0.95, 1.1), lo = mc(o.lo, 0.9, 1.0), band = mc(o.hi, 0.88, 1.0, 3.5, 5);
  const zr = (r: number) => d.zc + r * d.zs;
  M.add(lathe(domeProfile(d), d.zs, d.zc), gold);                                                          // vòm vàng
  for (const y of [5.5, 6.45, 7.3]) M.add(ringAt(d, y, domeR(d, y) + 0.02, 0.085), hi);                       // vòng khắc đồng tâm trên vòm
  M.add(lathe([[3.85, 3.62], [4.32, 3.62], [4.38, 4.95], [4.0, 4.95]], d.zs, d.zc), band);                   // đai trán rộng
  for (const y of [3.64, 4.95]) M.add(ringAt(d, y, 4.36, 0.1), lo);                                          // gờ trên / dưới đai
  rivets(M, d, 4.3, 4.4, 22, hi, 0.2);                                                                       // đinh tán đai
  for (const s of [-1, 1]) {                                                                                 // huy chương hai bên
    const phi = 0.28, nx = s * Math.cos(phi), ny = Math.sin(phi), cx = s * 3.95, cy = 5.7, rz = -s * (Math.PI / 2 - phi);
    M.add(new THREE.CylinderGeometry(1.15, 1.25, 0.34, 28), hi, T(cx, cy, 0.1, 0, 0, rz));
    M.add(new THREE.TorusGeometry(0.78, 0.1, 8, 32).rotateX(Math.PI / 2), lo, T(cx + nx * 0.2, cy + ny * 0.2, 0.1, 0, 0, rz));
    M.add(new THREE.SphereGeometry(0.4, 12, 8), s > 0 ? o.gem : o.gem2, T(cx + nx * 0.34, cy + ny * 0.34, 0.1));
  }
  M.add(rbox(0.85, 3.0, 0.6, 0.25, 2), hi, T(0, 2.25, 3.4, 0.28, 0, 0));                                   // sống mũi
  M.add(rbox(1.6, 0.5, 0.7, 0.2, 2), lo, T(0, 3.55, 3.85, 0.12, 0, 0));                                     // chân nối sống mũi với đai
  for (const s of [-1, 1]) {                                                                                 // má che
    const g = T(s * 3.62, 0, 0, 0, -s * 0.14, 0);
    M.add(wedge([[-0.3, 3.9], [2.7, 3.9], [3.0, 2.4], [2.5, 0.7], [1.4, 0.05], [0.3, 0.9], [-0.2, 2.3]], 0.55, 0.2), gold, g);
    M.add(wedge([[-0.1, 3.7], [2.5, 3.7], [2.8, 2.4], [2.35, 0.85], [1.4, 0.3], [0.45, 1.05], [0, 2.3]], 0.22, 0.08), hi, g.clone().multiply(T(s * 0.3, 0, 0)));   // tấm nổi viền sáng
    for (const [r, y] of [[0.75, 2.4], [0.4, 2.4]] as number[][]) M.add(new THREE.TorusGeometry(r, 0.07, 6, 28).rotateY(Math.PI / 2), lo, T(s * 4.0, y, 1.35, 0, -s * 0.14, 0));   // vòng khắc trên má
  }
  M.add(arcShell([[4.1, 3.9], [4.25, 3.0], [4.5, 1.5], [4.75, -0.15], [4.55, -0.2], [4.3, 1.45], [4.05, 2.95], [3.9, 3.9]], Math.PI - 1.2, 2.4, d.zs, d.zc), gold);   // miếng che gáy loe
  M.add(arcShell([[4.5, -0.05], [4.82, -0.05], [4.82, -0.4], [4.5, -0.4]], Math.PI - 1.2, 2.4, d.zs, d.zc), hi);
  const rail: THREE.Vector3[] = []; for (let i = 0; i <= 14; i++) rail.push(domePt(d, -1.3 + (2.6 * i) / 14, 0.05));
  M.add(tube(rail, 0.3, 40, 8), lo);                                                                         // thanh đỡ mào
  crestStrip(M, d, -1.3, 1.3, 27, { w: 0.5, depth: 0.5, off: 0.1, h: (t, i) => 1.0 + 1.5 * Math.pow(Math.sin(t * Math.PI), 0.8) + (i % 2 ? 0 : 0.35), col: (_t, i) => (i % 2 ? gold : (o.blade2 !== undefined ? mc(o.blade2, 0.9, 1.1) : hi)) });   // mào lá xếp
  void zr;
}

/* ═════════════════ 2 · MŨ SPARTAN ═════════════════ */
export interface SpartanOpt { metal: number; aged: number; hi: number; holder: number; plume: number; plume2: number; pearl: number }
export function buildSpartan({ M, lathe }: HatCtx, o: SpartanOpt) {
  const d = DOMES.spartan;
  const metal = mc(o.metal, 0.82, 1.12), aged = mc(o.aged, 0.9, 1.0), hi = mc(o.hi, 0.95, 1.08, 0, 8);
  M.add(lathe(domeProfile(d), d.zs, d.zc), metal);                                                           // vòm
  M.add(ringAt(d, 3.9, d.R + 0.1, 0.13), aged);                                                              // gờ chân vòm
  const sh = (r0: number, r1: number, y0: number, y1: number) => [[r0, y0], [r1, y0], [r1 + 0.02, y1], [r0, y1]];   // tiết diện vỏ mặt nạ
  M.add(arcShell(sh(3.82, 4.02, 3.55, 3.95), -1.32, 2.64, d.zs, d.zc, 36), metal);                          // gờ trán mặt nạ (trên khe mắt)
  M.add(arcShell(sh(3.62, 3.9, 1.2, 3.95), -0.21, 0.42, d.zs, d.zc, 10), hi);                               // sống mũi Corinthian (nét dọc)
  for (const s of [-1, 1]) {
    M.add(arcShell(sh(3.52, 3.78, 0.2, 2.1), s > 0 ? 0.42 : -1.32, 0.9, d.zs, d.zc, 16), metal);            // má mặt nạ (dưới khe mắt)
    M.add(arcShell(sh(3.5, 3.9, 0.12, 0.42), s > 0 ? 0.42 : -1.32, 0.9, d.zs, d.zc, 16), aged);             // viền mép má
    M.add(arcShell(sh(3.55, 3.66, 2.1, 2.2), s > 0 ? 0.3 : -1.3, 1.0, d.zs, d.zc, 16), aged);               // gờ trên má (viền khe mắt)
  }
  M.add(arcShell(sh(3.95, 4.18, 3.55, 3.72), -1.32, 2.64, d.zs, d.zc, 36), aged);                           // viền dưới gờ trán
  M.add(arcShell([[4.0, 3.9], [4.12, 2.6], [4.35, 1.0], [4.55, -0.2], [4.35, -0.25], [4.1, 0.95], [3.9, 2.55], [3.82, 3.9]], Math.PI - 1.15, 2.3, d.zs, d.zc), metal);   // miếng che gáy
  const arc: THREE.Vector3[] = []; for (let i = 0; i <= 14; i++) arc.push(domePt(d, -1.55 + (2.8 * i) / 14, 0.1));
  M.add(tube(arc, 0.42, 48, 8), mc(o.holder, 1, 1, 0, 8));                                                   // giá mào tối màu
  for (let i = 0; i < 15; i++) for (const s of [-1, 1]) { const p = domePt(d, -1.5 + (2.7 * i) / 14, 0.1); M.add(new THREE.SphereGeometry(0.2, 8, 6), o.pearl, T(s * 0.44, p.y, p.z)); }   // ngọc trai hai bên giá
  crestStrip(M, d, 1.2, -1.6, 36, {                                                                          // bờm lông hai tông màu, dài và rủ dần ra gáy
    w: 1.15, depth: 0.5, off: 0.4, bevel: 0.2,
    h: (t) => 2.0 + 0.6 * Math.sin(t * Math.PI) + (t > 0.78 ? 0.9 + (t - 0.78) * 3 : 0),
    tilt: (t) => (t > 0.7 ? -0.55 * (t - 0.7) / 0.3 : 0),
    col: (t, i) => mc(((t > 0.16 && t < 0.34) || (t > 0.5 && t < 0.68)) ? o.plume2 : o.plume, 0.85 + 0.18 * ((i * 37) % 5) / 5, 1.1, 3, 10, 11 + i),
  });
}

/* ═════════════════ 3 · MŨ BÁCH PHU TRƯỞNG (CENTURION) ═════════════════ */
export interface CenturionOpt { steel: number; brass: number; brassHi: number; plume: number }
export function buildCenturion({ M, lathe }: HatCtx, o: CenturionOpt) {
  const d = DOMES.centurion;
  const steel = mc(o.steel, 0.78, 1.15), brass = mc(o.brass, 0.85, 1.05, 3, 6), brassHi = mc(o.brassHi, 0.95, 1.1, 3, 6);
  M.add(lathe(domeProfile(d), d.zs, d.zc), steel);                                                           // chỏm thép đánh bóng
  M.add(lathe([[3.86, 3.6], [4.3, 3.6], [4.36, 4.75], [3.98, 4.75]], d.zs, d.zc), brass);                    // đai đồng
  for (const y of [3.62, 4.75]) M.add(ringAt(d, y, 4.33, 0.11), brassHi);                                    // viền đồng sáng
  rivets(M, d, 4.2, 4.4, 20, brassHi, 0.17, true);
  M.add(rbox(2.0, 1.7, 0.4, 0.18, 2), brassHi, T(0, 5.55, 3.52, -0.4, 0, 0));                                // tấm trán đồng
  M.add(rbox(1.0, 0.9, 0.45, 0.2, 2), brass, T(0, 5.55, 3.7, -0.4, 0, 0));                                   // gờ nổi giữa tấm trán
  for (const s of [-1, 1]) {
    const phi = 0.45, nx = s * Math.cos(phi), ny = Math.sin(phi), cx = s * 3.82, cy = 5.5, rz = -s * (Math.PI / 2 - phi);
    M.add(new THREE.CylinderGeometry(0.95, 1.02, 0.28, 28), brass, T(cx, cy, 0.5, 0, 0, rz));               // huy chương tròn
    M.add(new THREE.SphereGeometry(0.3, 10, 8), brassHi, T(cx + nx * 0.2, cy + ny * 0.2, 0.5));
    M.add(rbox(0.45, 1.5, 1.3, 0.15, 2), brassHi, T(s * 4.05, 3.3, -0.3, 0, 0, -s * 0.12));                  // chắn tai
    const g = T(s * 3.64, 0, 0.1, 0, -s * 0.16, 0);                                                          // má che
    const prof: [number, number][] = [[-0.2, 3.9], [2.7, 3.9], [3.0, 2.2], [2.3, 0.4], [1.0, 0.0], [0.1, 1.5]];
    M.add(wedge(prof, 0.5, 0.15), steel, g);
    M.add(wedge(prof.map(([z, y]) => [z * 0.93 + 0.1, y * 0.93 + 0.18] as [number, number]), 0.18, 0.06), brassHi, g.clone().multiply(T(s * 0.28, 0, 0)));   // viền đồng trên má
    for (const [z, y] of [[0.4, 3.4], [2.3, 3.4], [2.4, 1.8], [1.2, 0.5]] as number[][]) M.add(new THREE.SphereGeometry(0.22, 8, 6), brassHi, g.clone().multiply(T(s * 0.42, y, z)));   // đinh tán má
  }
  M.add(arcShell([[4.05, 3.9], [4.3, 3.0], [4.8, 1.4], [5.15, -0.3], [4.92, -0.35], [4.55, 1.35], [4.1, 2.95], [3.85, 3.9]], Math.PI - 1.25, 2.5, d.zs, d.zc), steel);   // miếng che gáy loe rộng
  M.add(arcShell([[4.85, -0.2], [5.28, -0.2], [5.28, -0.55], [4.85, -0.55]], Math.PI - 1.25, 2.5, d.zs, d.zc), brassHi);                                           // viền đồng mép gáy
  M.add(rbox(1.0, 0.7, 5.6, 0.25, 2), brass, T(0, 8.05, 0.1));                                                // đế cắm mào
  M.add(rbox(0.55, 0.6, 6.4, 0.2, 2), brassHi, T(0, 8.5, 0.1));
  for (let i = 0; i < 29; i++) {                                                                              // mào lông xoè hình quạt (mỗi sợi toả từ đế)
    const u = (i / 28) * 2 - 1, ang = u * 0.72, len = 3.6 + (1 - Math.abs(u)) * 1.2 + ((i * 7) % 3) * 0.15, zj = (((i * 37) % 10) / 10 - 0.5) * 1.4;
    const cx = Math.sin(ang) * len * 0.5, cy = 8.7 + Math.cos(ang) * len * 0.5;
    M.add(rbox(0.5, len, 0.9 + (i % 3) * 0.25, 0.2, 2), mc(o.plume, 0.8 + 0.3 * (i % 4) / 4, 1.1, 8, 13, 21 + i), T(cx, cy, 0.1 + zj * 0.35, 0, 0, -ang));
  }
}

/* ═════════════════ ĐƯỜNG MÀO (cho hiệu ứng lửa / sét / băng bám theo mào) ═════════════════ */
export type CrestBase = "royal" | "spartan" | "centurion";
/** Nửa bề dày mào và trục ngang của mào (lửa / điện ốp hai bên mặt mào). Hoàng Gia + Spartan: mào mỏng theo trục x · Bách Phu Trưởng: mào quạt mỏng theo trục z. */
export const CREST_SIDE: Record<CrestBase, { half: number; axis: [number, number, number] }> = {
  royal: { half: 0.28, axis: [1, 0, 0] }, spartan: { half: 0.6, axis: [1, 0, 0] }, centurion: { half: 0.5, axis: [0, 0, 1] },
};
/**
 * Một điểm trên MÀO của mũ (đúng công thức của crestStrip / mào quạt ở trên, nên hiệu ứng luôn khớp hình mào).
 *  t = 0 → 1 chạy dọc mào (Spartan: trán → gáy · Hoàng Gia: gáy → trán · Bách Phu Trưởng: trái → phải).
 *  k = 0 → 1: từ chân mào (sát vòm) lên sống mào (mép ngoài). Trả về điểm `p` và hướng `out` (pháp tuyến hướng ra ngoài mào).
 */
export function crestPoint(base: CrestBase, t: number, k = 1): { p: [number, number, number]; out: [number, number, number] } {
  if (base === "centurion") {
    const u = t * 2 - 1, ang = u * 0.72, len = 3.6 + (1 - Math.abs(u)) * 1.2 + 0.15, sn = Math.sin(ang), cs = Math.cos(ang);
    return { p: [sn * len * k, 8.7 + cs * len * k, 0.1], out: [sn, cs, 0] };
  }
  const d = DOMES[base];
  let a: number, h: number, tl = 0, off: number;
  if (base === "spartan") {
    a = 1.2 + (-1.6 - 1.2) * t; off = 0.4;
    h = 2.0 + 0.6 * Math.sin(t * Math.PI) + (t > 0.78 ? 0.9 + (t - 0.78) * 3 : 0);
    tl = t > 0.7 ? (-0.55 * (t - 0.7)) / 0.3 : 0;
  } else {
    a = -1.3 + 2.6 * t; off = 0.1;
    h = 1.0 + 1.5 * Math.pow(Math.sin(t * Math.PI), 0.8) + 0.17;
  }
  const b = domePt(d, a, off), dy = Math.cos(a + tl), dz = Math.sin(a + tl);
  return { p: [0, b.y + dy * h * k, b.z + dz * h * k], out: [0, dy, dz] };
}
