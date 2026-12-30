import * as THREE from "three";
import { scene } from "./scene";
import { VoxelBatch, Glow, voxMat, hash, buildChunked } from "./voxel";
import { SANCT, SANCT_PAD, PREC, DOCK_E, VILLAGE_XZ, CHAPEL_XZ, KNIGHT_XZ, WATER_Y, groundAt, walkable } from "./island";
import { createBlackKnight, getBlackKnightGrid } from "./blackknight";
import { mossTint, knightFlora, groundFlora } from "./knightflora";
import { VoxelTarget, registerVoxelTarget } from "./voxhit";
import { buildNDDoors } from "./nddoors";
import { WALLS, TRUNKS, CANOPIES } from "./map";
import { buildCabin } from "./outposts";
import { buildNotreDame, ndColliders, ndPropColliders, ND_ZC } from "./nhathoparri";
import { installNdBreak } from "./ndBreak";
import { buildTrees } from "./treeLook";
import { spreading, CEDAR, type V3 } from "./treeShapes";

/**
 * THÁNH ĐỊA (v28) — mọi thứ XUNG QUANH khu đất trống 64×144 của nhà thờ. Hướng thiết kế: "thánh địa bị rừng nuốt":
 *   nhà thờ (bạn sẽ ốp vào SANCT) vẫn còn nguyên, nhưng sân quanh nó đã bị bỏ hoang rất lâu — lát đá nứt nẻ rêu phủ, tường rào đổ từng đoạn, cột và cổng vòm đứng lẻ loi,
 *   rễ cây trồi qua mặt đá, dây leo; rừng thông/sồi khổng lồ bao quanh nhưng chừa MỘT TRỤC lát đá sáng từ bến thuyền (vịnh cát phía Đông) thẳng tới cổng chính → người chơi biết đi về đâu,
 *   và chừa trống tầm nhìn trước mặt tiền để thấy nhà thờ từ xa. Vòng ngoài có nhà nguyện cũ, giếng, đài phun nước khô, nghĩa địa đá, vườn tu viện, làng bỏ hoang ở bãi đáp.
 * Màu: đất nâu sẫm + cây xanh đậm + đá xám nhạt (để nhà thờ màu kem nổi bật). Đèn lồng dọc đường phát sáng (khối phát sáng, KHÔNG thêm PointLight để khỏi nặng shader).
 *
 * Mặt phẳng toạ độ: x = Đông (mặt tiền quay về +x), z = Nam. SANCT_PAD.y = độ cao nền (mọi thứ trong PREC dựng trên nền này).
 * Tắt cột mốc ranh giới 4 góc + 2 bên cổng khi bạn đã đặt nhà thờ: SHOW_PAD_MARKERS = false.
 */
export const SHOW_PAD_MARKERS = false;      // nhà thờ đã được đặt vào khu đất → tắt cột mốc ranh giới (đổi true để hiện lại)

const VB = new VoxelBatch(true), GLB = new Glow();
const anim: ((t: number) => void)[] = [];
const Y = SANCT_PAD.y, CX = SANCT_PAD.cx, CZ = SANCT_PAD.cz;
const box = (x: number, y: number, z: number, sx: number, sy: number, sz: number, c: number, j = 0.07) => VB.box(x, y, z, sx, sy, sz, c, j);
const glow = (x: number, y: number, z: number, s: number, c: number, sp = 0, ph = 0, mn = 0.35) => GLB.add(x, y, z, s, c, sp, ph, mn);
const col = (x: number, z: number, w: number, d: number) => WALLS.push([x, z, w, d]);
const R = (a: number, b: number, k = 0) => hash(a, b, 100 + k);                       // ngẫu nhiên xác định theo toạ độ
const STONE = [0xa39b88, 0x978f7d, 0xaea692, 0x8d8573], MOSS = [0x4f7d3a, 0x5a8a40, 0x46703a, 0x3f6a34], LEAF = [0x2d6a3a, 0x347a41, 0x285f34, 0x3a8446], BARK = [0x5b4128, 0x6b4a2a, 0x4f3822];
const pick = <T,>(a: T[], r: number) => a[Math.min(a.length - 1, Math.floor(r * a.length))];

/* ───────── viên đá vụn, rễ, dây leo ───────── */
function rubble(x: number, z: number, gy: number, n: number, spread: number, seed = 0) {
  for (let i = 0; i < n; i++) {
    const a = R(x + i, z, seed) * 6.283, d = R(x, z + i, seed + 1) * spread, s = 0.35 + R(x + i, z + i, seed + 2) * 0.75, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
    box(px, gy + s * 0.4, pz, s * (0.8 + R(i, x, 3) * 0.6), s * 0.8, s * (0.8 + R(i, z, 4) * 0.6), i % 5 === 0 ? pick(MOSS, R(i, x, 5)) : pick(STONE, R(i, z, 6)), 0.09);
  }
}
function root(x: number, z: number, gy: number, ang: number, len: number) {   // rễ cây trồi lên mặt đá: chuỗi khối nhỏ dần
  for (let i = 0; i < len; i++) {
    const t = i / len, w = 0.9 - t * 0.55, wob = (R(x + i, z, 7) - 0.5) * 0.5, px = x + Math.cos(ang) * i * 0.8 - Math.sin(ang) * wob, pz = z + Math.sin(ang) * i * 0.8 + Math.cos(ang) * wob;
    box(px, gy + w * 0.3, pz, w, w * 0.65, w, pick(BARK, R(i, x, 8)), 0.08);
  }
}
function vine(x: number, y: number, z: number, len: number) { // dây leo rủ xuống + chùm lá
  box(x, y - len / 2, z, 0.16, len, 0.16, pick(MOSS, R(x, y, 9)), 0.1);
  if (len > 1.2) { box(x + 0.15, y - len * 0.6, z, 0.5, 0.4, 0.4, pick(LEAF, R(y, z, 10)), 0.1); box(x - 0.1, y - len * 0.9, z + 0.1, 0.4, 0.35, 0.4, pick(MOSS, R(z, y, 11)), 0.1); }
}

/* ───────── cột đá, cổng vòm ───────── */
function pillar(x: number, z: number, gy: number, h: number, w = 1.5, ruined = false, vines = true) {
  box(x, gy + 0.3, z, w + 0.7, 0.6, w + 0.7, STONE[3], 0.06);                                  // bệ
  const segs = Math.ceil((h - 1.2) / 1.6);
  for (let i = 0; i < segs; i++) box(x, gy + 0.6 + i * 1.6 + 0.8, z, w, 1.6, w, i % 2 ? STONE[0] : STONE[2], 0.06);
  if (!ruined) { box(x, gy + h - 0.3, z, w + 0.5, 0.6, w + 0.5, STONE[1], 0.06); box(x, gy + h + 0.15, z, w + 0.9, 0.3, w + 0.9, STONE[3], 0.06); }
  else rubble(x + 1.2, z + 0.8, gy, 5, 2.2, 20);                                                  // cột gãy: mảnh vụn quanh chân
  if (vines) for (let k = 0; k < 3; k++) { const s = k % 2 ? 1 : -1, hh = h * (0.45 + R(x, z + k, 12) * 0.45); vine(x + s * (w / 2 + 0.1), gy + hh, z + (k - 1) * 0.4, hh * (0.4 + R(x + k, z, 13) * 0.5)); }
  col(x, z, w + 0.4, w + 0.4);
}
/** Dầm cửa đá nằm ngang giữa hai cột (theo trục z): đoạn đứng nguyên. */
const lintelZ = (x: number, z0: number, z1: number, gy: number, h: number) => { const c = (z0 + z1) / 2, l = Math.abs(z1 - z0); box(x, gy + h + 0.9, c, 1.5, 1.2, l, STONE[1], 0.06); box(x, gy + h + 1.7, c, 1.9, 0.5, l * 0.96, STONE[3], 0.06); };
const lintelX = (x0: number, x1: number, z: number, gy: number, h: number) => { const c = (x0 + x1) / 2, l = Math.abs(x1 - x0); box(c, gy + h + 0.9, z, l, 1.2, 1.5, STONE[1], 0.06); box(c, gy + h + 1.7, z, l * 0.96, 0.5, 1.9, STONE[3], 0.06); };

/* ───────── tường rào thấp đổ từng đoạn ───────── */
function wallSeg(x: number, z: number, len: number, alongX: boolean, seed: number) {
  const r = R(x, z, seed), th = 1.2, sx = alongX ? len : th, sz = alongX ? th : len;
  if (r < 0.45) {                                                                                 // còn nguyên
    box(x, Y + 0.8, z, sx, 1.6, sz, pick(STONE, R(x, z, 14)), 0.07); box(x, Y + 1.7, z, sx + (alongX ? 0 : 0.3), 0.25, sz + (alongX ? 0.3 : 0), STONE[3], 0.07);
    if (R(x, z, 15) < 0.5) box(x + (R(x, z, 16) - 0.5) * len * 0.6, Y + 1.95, z, alongX ? 1.6 : 0.8, 0.25, alongX ? 0.8 : 1.6, pick(MOSS, R(z, x, 17)), 0.08);
    if (R(x, z, 18) < 0.45) for (let k = 0; k < 2; k++) vine(alongX ? x + (k - 0.5) * len * 0.5 : x + th / 2 + 0.1, Y + 1.7, alongX ? z + th / 2 + 0.1 : z + (k - 0.5) * len * 0.5, 1.2 + R(x, z, 19 + k) * 1.2);
    col(x, z, sx, sz);
  } else if (r < 0.72) {                                                                          // sập nửa: một nửa cao, một nửa thấp
    const h1 = 1.1 + R(x, z, 20) * 0.5, f = R(x, z, 21) < 0.5 ? -1 : 1, hl = len / 2;
    box(alongX ? x + f * hl / 2 : x, Y + h1 / 2, alongX ? z : z + f * hl / 2, alongX ? hl : th, h1, alongX ? th : hl, pick(STONE, R(x, z, 22)), 0.08);
    box(alongX ? x - f * hl / 2 : x, Y + 0.25, alongX ? z : z - f * hl / 2, alongX ? hl : th, 0.5, alongX ? th : hl, STONE[3], 0.08);
    rubble(x, z, Y, 4, len * 0.45, 23); col(alongX ? x + f * hl / 2 : x, alongX ? z : z + f * hl / 2, alongX ? hl : th, alongX ? th : hl);
  } else rubble(x, z, Y, 6 + ((R(x, z, 24) * 4) | 0), len * 0.5, 25);                           // đổ hẳn: chỉ còn đống đá, đi qua được
}
function ruinedWall() {
  const x0 = PREC.x0 + 1.5, x1 = PREC.x1 - 1.5, z0 = PREC.z0 + 1.5, z1 = PREC.z1 - 1.5, L = 6;
  const gateZ = (z: number) => Math.abs(z - CZ) < 7.5;                                           // cổng chính (Đông) rộng 15 m
  for (let z = z0 + L / 2; z < z1; z += L) { if (!gateZ(z)) wallSeg(x1, z, L, false, 1); wallSeg(x0, z, L, false, 2); }              // tường Đông (có cổng) + tường Tây (sau)
  for (let x = x0 + L / 2; x < x1; x += L) { if (Math.abs(x - 128) > 4) wallSeg(x, z0, L, true, 3); if (Math.abs(x - 152) > 4) wallSeg(x, z1, L, true, 4); }   // tường Bắc (cổng phụ x≈128) + tường Nam (cổng phụ x≈152)
}

/* ───────── cổng chính + dãy cột rìa sân ───────── */
function mainGate() {
  const gx = PREC.x1 - 1.5;
  pillar(gx, CZ - 8.4, Y, 10, 2.2, false); pillar(gx, CZ + 8.4, Y, 9.2, 2.2, true);              // hai cột cổng: phía Bắc còn nguyên, phía Nam đã gãy
  lintelZ(gx, CZ - 8.4, CZ + 1.5, Y, 10 - 0.3 - 1.2 + 0.3);                                       // dầm cổng vòm chỉ còn nửa (rơi một phần xuống đất)
  box(gx, Y + 0.7, CZ + 4.8, 1.5, 1.4, 4.2, STONE[1], 0.07); box(gx - 1.4, Y + 0.5, CZ + 3.4, 1.6, 1.0, 1.8, STONE[0], 0.07);          // mảnh dầm rơi
  col(gx, CZ + 4.8, 1.7, 4.4);
  for (const s of [-1, 1]) { const z = CZ + s * 5.2; box(gx + 0.2, Y + 0.5, z, 1.4, 1.0, 1.4, STONE[3], 0.06); box(gx + 0.2, Y + 1.3, z, 0.9, 0.6, 0.9, STONE[0], 0.06); glow(gx + 0.2, Y + 1.9, z, 0.45, 0xffc060, 2.2, s, 0.55); col(gx + 0.2, z, 1.4, 1.4); }   // trụ đèn hai bên lối vào
}
function colonnade() {
  // hai hàng cột phía trước mặt tiền (sân trước): vài cột còn nguyên, vài cột gãy, một cặp còn dầm → "cổng vòm đứng lẻ loi"
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
    const x = SANCT.x1 + 6 + i * 6.5, z = CZ + s * 20, r = R(x, z, 30), ruined = r < 0.3, h = ruined ? 3.5 + R(x, z, 31) * 2 : 8.2;
    pillar(x, z, Y, h, 1.4, ruined);
  }
  lintelX(SANCT.x1 + 12.5, SANCT.x1 + 19, CZ - 20, Y, 8.2 - 0.3 - 1.2 + 0.3);                      // một cặp cột phía Bắc còn nối dầm
  // cột lẻ loi ở rìa sau và hai bên
  pillar(PREC.x0 + 8, CZ - 36, Y, 7.4, 1.4, false); pillar(PREC.x0 + 8, CZ + 36, Y, 3.8, 1.4, true); pillar(CX - 30, PREC.z1 - 5, Y, 8, 1.4, false); pillar(CX + 24, PREC.z0 + 5, Y, 4.5, 1.4, true);
  // cổng vòm riêng ở cổng phụ Bắc và Nam
  for (const [x, z, dir] of [[128, PREC.z0 + 1.5, 1], [152, PREC.z1 - 1.5, -1]] as [number, number, number][]) {
    pillar(x - 3.4, z, Y, 6.4, 1.3, false); pillar(x + 3.4, z, Y, dir > 0 ? 6.4 : 4.2, 1.3, dir < 0);
    if (dir > 0) lintelX(x - 3.4, x + 3.4, z, Y, 6.4 - 0.3 - 1.2 + 0.3);
  }
}

/* ───────── công trình phụ trong sân ───────── */
function well(x: number, z: number) {
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; box(x + Math.cos(a) * 1.35, Y + 0.5, z + Math.sin(a) * 1.35, 1.1, 1.0, 1.1, pick(STONE, R(i, x, 40)), 0.07); }
  box(x, Y + 0.12, z, 1.6, 0.1, 1.6, 0x2a6a8a, 0); box(x - 1.7, Y + 1.6, z, 0.25, 3.2, 0.25, BARK[0]); box(x + 1.7, Y + 1.6, z, 0.25, 3.2, 0.25, BARK[0]); box(x, Y + 3.3, z, 4.0, 0.2, 1.6, BARK[1]); box(x, Y + 3.0, z, 0.15, 0.3, 0.15, 0x8a8a8a);
  box(x + 2.6, Y + 0.35, z + 1.4, 0.9, 0.7, 0.9, 0x8a5a2e); col(x, z, 3.4, 3.4);
}
function fountain(x: number, z: number) {                                                          // đài phun nước khô: vành bể bát giác, trụ giữa gãy, rêu
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; box(x + Math.cos(a) * 3.4, Y + 0.45, z + Math.sin(a) * 3.4, 1.5, 0.9, 1.5, i % 3 === 0 ? pick(MOSS, R(i, x, 41)) : pick(STONE, R(i, z, 42)), 0.07); }
  box(x, Y + 0.12, z, 5.6, 0.14, 5.6, 0x6b6a52, 0.05); box(x, Y + 0.9, z, 1.3, 1.8, 1.3, STONE[1], 0.06); box(x, Y + 2.1, z, 0.9, 0.9, 0.9, STONE[0], 0.06); rubble(x + 2.2, z - 1.5, Y, 4, 1.8, 43); col(x, z, 7.6, 7.6);
}
function graveyard() {                                                                             // nghĩa địa đá ở rìa Nam sân sau
  const gz0 = SANCT.z1 + 4.5, x0 = PREC.x0 + 14;
  for (let row = 0; row < 3; row++) for (let i = 0; i < 11; i++) {
    const x = x0 + i * 3.6 + (R(i, row, 50) - 0.5) * 0.8, z = gz0 + row * 3.4 + (R(row, i, 51) - 0.5) * 0.6, r = R(i, row, 52);
    if (r < 0.1) continue;
    box(x, Y + 0.15, z + 1.1, 1.3, 0.3, 2.2, 0x5f4d38, 0.06);                                       // gò đất
    if (r < 0.55) { box(x, Y + 0.8, z, 0.9, 1.6, 0.3, pick(STONE, R(i, row, 53)), 0.07); box(x, Y + 1.7, z, 0.6, 0.3, 0.3, STONE[3], 0.07); }   // bia
    else if (r < 0.85) { box(x, Y + 0.9, z, 0.32, 1.8, 0.32, STONE[0], 0.07); box(x, Y + 1.35, z, 1.1, 0.32, 0.32, STONE[0], 0.07); }          // thánh giá đá
    else box(x, Y + 0.3, z, 0.9, 0.6, 0.3, STONE[3], 0.07);                                         // bia đã đổ
    if (R(i, row, 54) < 0.5) box(x, Y + 0.45, z + 0.5, 0.5, 0.2, 0.5, pick(MOSS, R(i, row, 55)), 0.1);
    col(x, z + 0.4, 1.1, 1.4);
  }
  box(x0 + 18, Y + 2.2, gz0 + 12.5, 0.5, 4.4, 0.5, 0x3a3226, 0.05); box(x0 + 18, Y + 3.9, gz0 + 12.5, 1.6, 0.4, 0.4, 0x3a3226, 0.05);        // cổng sắt cũ
}
function garden() {                                                                                // vườn tu viện: luống rau hoang + cây ăn quả cổ + ghế đá
  const gz = PREC.z0 + 7, x0 = PREC.x0 + 20;
  for (let row = 0; row < 3; row++) for (let i = 0; i < 4; i++) {
    const x = x0 + i * 11, z = gz + row * 3.6;
    box(x, Y + 0.3, z, 8, 0.6, 2, 0x5a4026, 0.05); box(x, Y + 0.65, z, 7.2, 0.15, 1.3, 0x4a3320, 0.05);
    for (let k = 0; k < 10; k++) { const c = R(i + k, row, 60), px = x - 3.4 + k * 0.75; box(px, Y + 0.95, z + (R(k, i, 61) - 0.5) * 0.8, 0.5, 0.6 + R(k, row, 62) * 0.7, 0.5, c < 0.6 ? pick(LEAF, c) : [0xffd24d, 0xff7aa8, 0xffffff][k % 3], 0.1); }
    col(x, z, 8.2, 2.2);
  }
  for (const [x, z] of [[x0 + 8, gz + 13.5], [x0 + 30, gz + 13]]) {                                // cây ăn quả cổ
    box(x, Y + 1.6, z, 0.9, 3.2, 0.9, BARK[1]); box(x, Y + 4.0, z, 4.2, 1.6, 4.2, LEAF[3], 0.09); box(x, Y + 5.2, z, 2.6, 1.2, 2.6, LEAF[0], 0.09);
    for (let k = 0; k < 4; k++) box(x + Math.cos(k * 1.6) * 1.8, Y + 3.5, z + Math.sin(k * 1.6) * 1.8, 0.3, 0.3, 0.3, 0xd0452f, 0.05);
    col(x, z, 1.0, 1.0); TRUNKS.push([x, z, 0.5, Y + 5.8]);
  }
  box(x0 + 19, Y + 0.45, gz + 13.5, 3.0, 0.2, 1.0, STONE[2]); box(x0 + 17.8, Y + 0.2, gz + 13.5, 0.4, 0.4, 0.9, STONE[3]); box(x0 + 20.2, Y + 0.2, gz + 13.5, 0.4, 0.4, 0.9, STONE[3]); col(x0 + 19, gz + 13.5, 3.2, 1.2);
  box(x0 + 40, Y + 1.2, gz + 4, 0.2, 2.4, 0.2, BARK[0]); box(x0 + 40, Y + 1.9, gz + 4, 1.6, 0.2, 0.2, BARK[0]); box(x0 + 40, Y + 2.7, gz + 4, 0.7, 0.5, 0.7, 0xc9a55f);   // bù nhìn
}
function lanterns() {                                                                             // đèn lồng dọc trục chính: từ bến thuyền tới sân trước mặt tiền
  const post = (x: number, z: number, i: number) => { const gy = Math.max(0, groundAt(x, z)); box(x, gy + 1.4, z, 0.22, 2.8, 0.22, 0x3a2a1c, 0.05); box(x, gy + 2.95, z, 0.6, 0.15, 0.6, 0x2a1c12, 0.05); glow(x, gy + 2.6, z, 0.5, 0xffc060, 2.4 + (i % 3) * 0.4, i * 1.3, 0.5); col(x, z, 0.4, 0.4); };
  let i = 0;
  for (let x = DOCK_E.x0 - 6; x > PREC.x1 + 2; x -= 9) { post(x, CZ - 4.6, i++); post(x, CZ + 4.6, i++); }
  for (let x = PREC.x1 - 8; x > SANCT.x1 + 4; x -= 12) { post(x, CZ - 11, i++); post(x, CZ + 11, i++); }
}
function bigTree(x: number, z: number, gy: number, s = 1) {                                        // cây cổ thụ khổng lồ: thân vặn, cành lớn vươn ngang, đèn lồng đỏ, dây leo
  const wood = new VoxelBatch(true), leaf = new VoxelBatch(true), ends: V3[] = [];
  spreading(CEDAR, 1.5 * s)({
    limb: (a, b, w, c) => { wood.seg(a, b, w, c, 0.05); if (w < 0.6 && b[1] > gy + 4 && Math.hypot(b[0] - x, b[2] - z) > 3.5) ends.push(b); },
    leaf: (px, py, pz, sx, sy, sz, c) => void leaf.box(px, py, pz, sx, sy, sz, c, 0.09),
    root: () => {},
  }, x, z, gy);
  buildTrees(scene, [wood], "wood"); buildTrees(scene, [leaf], "leaf");
  const tw = 1.9 * s;
  for (let k = 0; k < 6; k++) root(x + Math.cos(k * 1.05) * tw * 0.55, z + Math.sin(k * 1.05) * tw * 0.55, gy, k * 1.05 + (R(x, z, 70 + k) - 0.5) * 0.4, 4 + ((R(x, k, 71) * 3) | 0));
  for (let k = 0; k < 3 && ends.length; k++) {                                                      // đèn lồng đỏ treo dưới cành
    const [px, py, pz] = ends[(R(x + k, z, 75) * ends.length) | 0], ly = py - 1.7;
    box(px, py - 0.7, pz, 0.07, 1.4, 0.07, 0x2a1c12, 0);
    box(px, ly + 0.6, pz, 0.55, 0.14, 0.55, 0x2a1c12, 0.05); box(px, ly - 0.6, pz, 0.55, 0.14, 0.55, 0x2a1c12, 0.05);
    glow(px, ly, pz, 0.8, 0xff3b1f, 1.6 + k * 0.3, k * 2.1 + x, 0.7); box(px, ly - 1, pz, 0.12, 0.65, 0.12, 0xd9a03a, 0.05);
  }
  for (let k = 0; k < 6 && ends.length; k++) { const [px, py, pz] = ends[(R(z + k, x, 76) * ends.length) | 0]; vine(px, py - 0.2, pz, 1.2 + R(k, x, 77) * 1.6); }
  col(x, z, tw + 0.6, tw + 0.6); TRUNKS.push([x, z, tw / 2 + 0.2, gy + 9 * s]); CANOPIES.push([x, z, 3.4, 1.4, gy + 6 * s, gy + 12 * s, 1]);
}

/* ───────── nhà nguyện cũ ───────── */
function chapel() {
  const [cx, cz] = CHAPEL_XZ, gy = groundAt(cx, cz), w = 11, d = 7.4, hw = w / 2, hd = d / 2;
  box(cx, gy + 0.15, cz, w + 1.4, 0.3, d + 1.4, STONE[3], 0.05);                                   // nền đá
  box(cx, gy + 2.6, cz - hd, w, 5.2, 0.9, STONE[0], 0.07); col(cx, cz - hd, w, 0.9);               // tường Bắc cao
  for (let k = 0; k < 4; k++) box(cx - hw + 0.8 + k * 3.1, gy + 3 + (k % 2) * 0.5, cz - hd + 0.5, 1.4, 1.8, 0.2, 0x4dd8ff, 0.0);   // khung cửa kính vỡ (xanh nhạt)
  box(cx - hw, gy + 3.4, cz, 0.9, 6.8, d, STONE[2], 0.07); col(cx - hw, cz, 0.9, d);                // đầu hồi Tây (cao nhất)
  box(cx - hw, gy + 7.4, cz, 0.9, 1.2, 3.4, STONE[1], 0.07); box(cx - hw, gy + 8.4, cz, 0.9, 0.8, 1.4, STONE[3], 0.07);
  box(cx + hw, gy + 1.6, cz - 2.2, 0.9, 3.2, 3.0, STONE[0], 0.07); box(cx + hw, gy + 1.6, cz + 2.4, 0.9, 2.2, 2.6, STONE[0], 0.07); col(cx + hw, cz - 2.2, 0.9, 3.0); col(cx + hw, cz + 2.4, 0.9, 2.6);   // đầu hồi Đông + cửa vào
  box(cx - 2, gy + 1.1, cz + hd, 5.6, 2.2, 0.9, STONE[2], 0.07); box(cx + 2.8, gy + 0.5, cz + hd, 2.4, 1.0, 0.9, STONE[3], 0.07); col(cx - 2, cz + hd, 5.6, 0.9);   // tường Nam đổ nửa
  box(cx - hw + 2.2, gy + 0.75, cz, 1.8, 1.0, 3.0, STONE[1], 0.06); box(cx - hw + 2.2, gy + 1.35, cz, 1.4, 0.2, 2.6, 0x8f8a7a, 0.05); glow(cx - hw + 2.2, gy + 1.9, cz, 0.5, 0xffc860, 1.4, 0, 0.5); col(cx - hw + 2.2, cz, 1.8, 3.0);   // bàn thờ + nến
  for (let r = 0; r < 3; r++) box(cx - 0.5 + r * 2.2, gy + 0.5, cz + (r % 2 ? 1 : -1) * 0.2, 0.5, 0.2, 2.6, 0x6b4a2a, 0.06);            // ghế dài mục
  for (let k = 0; k < 4; k++) vine(cx - hw + 0.5, gy + 7 - k * 0.5, cz - 2 + k * 1.3, 3 + R(k, cx, 80) * 2.5);
  rubble(cx + 1, cz + 1, gy, 10, 4.5, 81);
}

/* ───────── làng bỏ hoang + bến thuyền ───────── */
function ruinedHut(x: number, z: number, seed: number) {   // nhà gỗ đổ nát (cùng bộ dựng với nhà trại ở outposts.ts, bản `ruin`)
  const gy = groundAt(x, z);
  buildCabin({ box: (px, py, pz, sx, sy, sz, c, j) => void box(px, gy + py, pz, sx, sy, sz, c, j), glow: (px, py, pz, s, c, sp, ph, mn) => glow(px, gy + py, pz, s, c, sp, ph, mn), col, solid: col }, x, z, { ruin: true, seed });
  col(x, z - 1.65, 3.6, 0.4); col(x - 1.65, z, 0.4, 3.4); col(x + 1.65, z, 0.4, 3.4); col(x - 1.15, z + 1.65, 1.3, 0.4); col(x + 1.15, z + 1.65, 1.3, 0.4);   // tường (chừa cửa phía trước)
  vine(x + 1.5, gy + 2.6, z + 1.6, 2.2);
}
function village() {
  VILLAGE_XZ.forEach(([x, z], i) => ruinedHut(x, z, i));
  const bx = VILLAGE_XZ[2][0] + 5, bz = DOCK_E.z + 9;                                               // thuyền mắc cạn lật nghiêng trên bãi
  const gy = Math.max(0, groundAt(bx, bz)); box(bx, gy + 0.4, bz, 4.4, 0.8, 1.6, 0xb8663a, 0.07); box(bx, gy + 0.95, bz, 3.6, 0.2, 1.1, 0x7a4a26, 0.06); box(bx + 2.4, gy + 0.6, bz, 0.8, 1.0, 1.2, 0xb8663a, 0.07); col(bx, bz, 4.6, 1.8);
  const rz = VILLAGE_XZ[0][1] + 7, rx = VILLAGE_XZ[0][0] + 3, rg = groundAt(rx, rz);                  // giàn phơi lưới
  box(rx - 2, rg + 1.2, rz, 0.2, 2.4, 0.2, BARK[0]); box(rx + 2, rg + 1.2, rz, 0.2, 2.4, 0.2, BARK[0]); box(rx, rg + 2.3, rz, 4.2, 0.12, 0.12, BARK[0]); box(rx, rg + 1.7, rz, 3.6, 1.1, 0.05, 0xa8b8a0, 0.1);
  for (const [dx, dz, c] of [[-3, 2.4, 0xd2553a], [-2, 3.4, 0xe0b030]] as [number, number, number][]) { const g2 = groundAt(VILLAGE_XZ[1][0] + dx, VILLAGE_XZ[1][1] + dz); box(VILLAGE_XZ[1][0] + dx, g2 + 0.6, VILLAGE_XZ[1][1] + dz, 0.8, 1.2, 0.8, c); col(VILLAGE_XZ[1][0] + dx, VILLAGE_XZ[1][1] + dz, 0.9, 0.9); }
}
let boat: THREE.Group | null = null;
function pier() {                                                                                  // bến thuyền đá-gỗ dọc trục chính (mực nước cố định nên không cần OY)
  const { z, x0, x1 } = DOCK_E;
  for (let x = Math.floor(x0); x < x1; x++) VB.box(x + 0.5, -0.1, z, 0.92, 0.2, 3.0, x % 2 ? 0x9a6a3a : 0x8a5c30, 0.06);
  for (let x = Math.floor(x0) + 1; x < x1; x += 3) for (const s of [-1, 1]) { VB.box(x, -1.0, z + s * 1.5, 0.28, 3.5, 0.28, 0x5a3a1c); VB.box(x, 0.35, z + s * 1.5, 0.22, 0.6, 0.22, 0x4a3018); }
  for (const s of [-1, 1]) { VB.box(x1 - 0.5, 1.4, z + s * 1.5, 0.22, 2.8, 0.22, 0x3a2a1c); VB.box(x1 - 0.5, 2.95, z + s * 1.5, 0.6, 0.15, 0.6, 0x2a1c12); GLB.add(x1 - 0.5, 2.6, z + s * 1.5, 0.5, 0xffc060, 2.4, s, 0.5); }
  boat = new THREE.Group();
  const mb = (w: number, h: number, d: number, c: number, x: number, y: number, zz: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), voxMat(c)); m.position.set(x, y, zz); m.castShadow = true; boat!.add(m); };
  mb(3.8, 0.5, 1.5, 0xb8663a, 0, 0.1, 0); mb(3.0, 0.1, 1.1, 0x7a4a26, 0, 0.38, 0); mb(0.6, 0.45, 1.6, 0xb8663a, 2.0, 0.2, 0); mb(2.2, 0.1, 0.1, 0x4a3018, 0.2, 0.5, 0.9);
  boat.position.set(x1 - 9, WATER_Y + 0.05, z + 5.2); scene.add(boat);
  anim.push((t) => { boat!.position.y = WATER_Y + 0.05 + Math.sin(t * 1.2) * 0.06; boat!.rotation.x = Math.sin(t * 0.9) * 0.05; boat!.rotation.y = 0.2 + Math.sin(t * 0.4) * 0.04; });
}
function markers() {                                                                                // cột mốc ranh giới khu đất nhà thờ (tắt bằng SHOW_PAD_MARKERS)
  const pts: [number, number][] = [[SANCT.x0, SANCT.z0], [SANCT.x1, SANCT.z0], [SANCT.x0, SANCT.z1], [SANCT.x1, SANCT.z1], [SANCT.x1, CZ - 7], [SANCT.x1, CZ + 7]];
  pts.forEach(([x, z], i) => { const ix = x === SANCT.x0 ? 0.6 : -0.6, iz = z === SANCT.z0 ? 0.6 : z === SANCT.z1 ? -0.6 : 0; box(x + ix, Y + 0.7, z + iz, 0.7, 1.4, 0.7, 0xcfc5ab, 0.04); box(x + ix, Y + 1.5, z + iz, 0.9, 0.2, 0.9, STONE[3], 0.04); glow(x + ix, Y + 1.85, z + iz, 0.3, 0x4dd8ff, 1.5, i, 0.4); });
}

/* ───────── dựng ───────── */
ruinedWall(); mainGate(); colonnade(); well(SANCT.x1 + 17, CZ - 14); fountain(SANCT.x1 + 17, CZ + 14); graveyard(); garden(); lanterns(); chapel(); village(); pier();
if (SHOW_PAD_MARKERS) markers();
// rễ cây trồi trên sân lát + đá vụn rải khắp sân (tránh trục lễ rước và khu đất nhà thờ)
for (let i = 0; i < 70; i++) {
  const x = PREC.x0 + 3 + R(i, 1, 110) * (PREC.x1 - PREC.x0 - 6), z = PREC.z0 + 3 + R(i, 2, 111) * (PREC.z1 - PREC.z0 - 6);
  if (x > SANCT.x0 - 1 && x < SANCT.x1 + 1 && z > SANCT.z0 - 1 && z < SANCT.z1 + 1) continue;
  if (x > SANCT.x1 && Math.abs(z - CZ) < 7) continue;
  if (i % 3 === 0) root(x, z, Y, R(i, 3, 112) * 6.28, 4 + ((R(i, 4, 113) * 4) | 0)); else rubble(x, z, Y, 2 + ((R(i, 5, 114) * 3) | 0), 1.6, 115);
}
// cây cổ thụ: vành ngoài tường (cách mép khu đất nhà thờ ≥ 17 m, để chừa tầm nhìn) + vài cây mọc xuyên sân ở góc sau
const BIG: [number, number, number][] = [
  [PREC.x0 - 6, CZ - 40, 1.15], [PREC.x0 - 8, CZ + 6, 1.3], [PREC.x0 - 5, CZ + 42, 1.1], [CX - 40, PREC.z0 - 7, 1.2], [CX + 20, PREC.z0 - 8, 1.1], [CX + 66, PREC.z0 - 6, 1.25],
  [CX - 46, PREC.z1 + 7, 1.2], [CX + 10, PREC.z1 + 8, 1.3], [CX + 58, PREC.z1 + 6, 1.1], [PREC.x1 + 2, PREC.z0 - 5, 1.2], [PREC.x1 - 4, PREC.z1 + 6, 1.15],
  [PREC.x0 + 6, PREC.z0 + 7, 1.0], [PREC.x0 + 7, PREC.z1 - 8, 0.95],
];
for (const [x, z, s] of BIG) bigTree(x, z, walkable(x, z) ? groundAt(x, z) : Y, s);

/* ───────── NHÀ THỜ ĐỨC BÀ PARIS đặt vào khu đất SANCT ─────────
 * Toà nhà dài 140 × rộng 60 m (lưới 60×140, tính cả sân trước 8 m), khu đất 144 × 64 → còn 2 m mỗi bên. Mặt tiền vốn hướng −z nên xoay −90° quanh trục đứng để hướng +x (Đông, ra bến).
 * Tâm toà nhà dịch 2 m về phía Tây (ND_X = tâm − 2) cho cách đều hai đầu khu đất. Nâng 3 cm để mặt nền không bị chớp (z-fighting) với mặt đất.
 * Va chạm: tường/cột/mặt tiền chặn người chơi (ndColliders), cổng chính đi vào được; ghế/bể nước không chặn. */
const ND_X = CX - 2, ND_Z = CZ;
const nd = buildNotreDame();
nd.group.rotation.y = -Math.PI / 2; nd.group.position.set(ND_X, Y + 0.03, ND_Z); scene.add(nd.group);
for (const b of ndColliders(nd.cubes, ND_X, ND_Z, nd.fine)) col(b[0], b[1], b[2], b[3]);
for (const b of ndPropColliders(nd.props, ND_X, ND_Z)) col(b[0], b[1], b[2], b[3]);   // ghế dài, bể nước thánh, bàn thờ: không còn đi xuyên
nd.group.updateMatrixWorld(true);
installNdBreak(nd.group, nd.chairs, nd.glass, nd.glow);                                 // ghế gỗ + kính màu: bắn là gãy / vỡ (world/ndBreak.ts)
buildNDDoors(nd.group, nd.doors);                                                      // cửa hông (cánh Đức Mẹ / Thánh Anne): bấm E để mở / đóng
{ // đạn trúng nhà thờ: 2 lưới đặc (thô 1 m cho thân + mái, mịn 1/3 m cho mặt tiền + tháp) → vết đạn đúng mặt khối
  const NX = 64, NY = 100, NZ = 140, bm = new Uint8Array(NX * NY * NZ);
  for (const [x, y, z] of nd.cubes) bm[((y + 1) * NZ + (z + 8)) * NX + (x + 32)] = 1;
  registerVoxelTarget(new VoxelTarget(nd.group, NX, NY, NZ, (x, y, z) => bm[(y * NZ + z) * NX + x] === 1, new THREE.Matrix4().makeTranslation(32, 1, ND_ZC + 8), "stone"));
  const FR = nd.fine.FR, fc = nd.fine.cubes;                                              // lưới mịn (mặt chính + tháp + 2 mặt bên): giới hạn tính từ dữ liệu
  let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
  for (const [x, y, z] of fc) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  const FX = x1 - x0 + 1, FY = y1 - y0 + 1, FZ = z1 - z0 + 1, fm = new Uint8Array(FX * FY * FZ);
  for (const [x, y, z] of fc) fm[((y - y0) * FZ + (z - z0)) * FX + (x - x0)] = 1;
  registerVoxelTarget(new VoxelTarget(nd.group, FX, FY, FZ, (x, y, z) => fm[(y * FZ + z) * FX + x] === 1, new THREE.Matrix4().makeTranslation(-x0, -y0, ND_ZC * FR - z0).multiply(new THREE.Matrix4().makeScale(FR, FR, FR)), "stone"));
}
anim.push((t) => nd.update(t));

/* ───────── TƯỢNG HIỆP SĨ ĐEN khổng lồ (cao 100 m) ─────────
 * Đứng phía Nam nhà thờ (cách sân thánh địa ~25 m), quay mặt về Đông (+x) — cùng hướng mặt tiền nhà thờ, nhìn ra vịnh như người gác thánh địa;
 * kiếm chống trước mặt, mũi kiếm cắm xuống đất. Mô hình nhìn về +z → xoay +90° quanh trục đứng để nhìn về +x.
 * Mặt đất dưới chân là PAD tròn r=22 (island.ts → KNIGHT_XZ) nên phẳng tuyệt đối, cây rừng không mọc vào.
 * Không đổ bóng (182 nghìn tam giác, tránh vẽ lại vào shadow map mỗi khung hình) nhưng vẫn NHẬN bóng. Chỉ 1 mesh = 1 draw call. */
const [KX, KZ] = KNIGHT_XZ;
const VBK = new VoxelBatch(true);   // rêu/cỏ mọc TRÊN thân tượng: batch riêng để ẩn cùng tượng khi quả bom phát nổ (knightbomb.ts)
const knight = createBlackKnight({ castShadow: false, receiveShadow: true, tint: mossTint, material: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.25 }) });
const KY = Math.max(0, groundAt(KX, KZ));
knight.rotation.y = Math.PI / 2; knight.position.set(KX, KY, KZ); scene.add(knight); knight.updateMatrixWorld(true);
// va chạm (toạ độ mô hình x→ thế giới −z, z → +x): hai cẳng chân giáp (y < 24 m, giữa hai chân đi xuyên qua được) + lưỡi kiếm cắm đất phía trước
col(KX, KZ + 10.5, 6.8, 11.2); col(KX, KZ - 10.5, 6.8, 11.2); col(KX + 9.65, KZ - 0.15, 3.4, 5.8);
{ // đạn trúng giáp tượng: DDA trên lưới voxel của tượng (1 ô = 1/3 m)
  const kg = getBlackKnightGrid();
  registerVoxelTarget(new VoxelTarget(knight, kg.C, kg.R, kg.NZ, (c, y, z) => kg.G[kg.gi(c, y, z)] > 0, new THREE.Matrix4().makeTranslation(kg.cx0, 0, kg.ZO).multiply(new THREE.Matrix4().makeScale(kg.K, kg.K, kg.K)), "metal"));
  // thảm thực vật bỏ hoang: trên thân tượng (toạ độ mô hình → thế giới: x = KX + lz, z = KZ − lx; mô hình xoay +90°) và dưới chân
  knightFlora(kg, (lx, ly, lz, sx, sy, sz, c, j) => VBK.box(KX + lz, KY + ly, KZ - lx, sz, sy, sx, c, j ?? 0.07));
  groundFlora(box, (x, z) => Math.max(0, groundAt(x, z)), KX + 2, KZ);
}

const kflora = buildChunked(VBK, 48, false, true); scene.add(kflora);
/** Tượng hiệp sĩ đen = công trình phong ấn quả bom nguyên tử (knightbomb.ts: vỡ vỏ → lộ bom → nổ). */
export const KNIGHT = { mesh: knight, flora: kflora, x: KX, y: KY, z: KZ };
scene.add(buildChunked(VB, 48, true, true), GLB.build());   // chia ô 48 m → frustum culling (kể cả pass đổ bóng)

/** Hoạt ảnh: đèn lồng chập chờn, thuyền nhấp nhô. Gọi mỗi khung hình (main.ts). */
export function updateSanctuary(t: number) { GLB.update(t); for (const f of anim) f(t); }
