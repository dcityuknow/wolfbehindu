import * as THREE from "three";
import { hash, vnoise, fbm } from "./noise";
import type { BlackKnightGrid } from "./blackknight";

/**
 * Rêu + thảm thực vật phủ tượng hiệp sĩ đen (bỏ hoang hàng trăm năm) và nền đất dưới chân.
 *  • mossTint: đổi màu từng mặt khối của tượng (rêu dày ở chân/bắp chân, thưa dần lên cao; mặt hướng lên — vai, mũ, tay, đốc kiếm — đọng rêu nhiều; vệt rêu chảy dọc; đốm địa y và gỉ sét).
 *  • knightFlora: cỏ, bụi, hoa nhỏ mọc trên các mặt phẳng hướng lên của tượng + dây leo rủ xuống theo thân tượng.
 *  • groundFlora: thảm rêu, cỏ, dương xỉ, bụi rậm, cây non, hoa, đá vụn quanh chân tượng.
 * Toạ độ tượng (cục bộ, mét): x = ngang, y = lên (0..100), z = trước (+) / sau (−), gốc giữa hai bàn chân.
 */
const MOSS = [0x2f5a2a, 0x3b7433, 0x4f8a38, 0x5f9a41, 0x2a4f2e], LICHEN = [0x8a9a52, 0x9aa862, 0x7d8d4c], WET = 0x1f3d22, RUST = 0x6b3f22;
const LEAF = [0x2d6a3a, 0x347a41, 0x285f34, 0x3a8446, 0x4a9a3c], DRY = [0x8a8f3a, 0x9a9a45, 0x6f7a32], BARK = [0x5b4128, 0x6b4a2a, 0x4f3822];
const FLOWER = [0xffe14d, 0xffffff, 0xff8fb8, 0xb58cff, 0xff7a4d];
const MOSS_C = MOSS.map((h) => new THREE.Color(h)), LICHEN_C = LICHEN.map((h) => new THREE.Color(h)), WET_C = new THREE.Color(WET), RUST_C = new THREE.Color(RUST);
const pick = <T,>(a: T[], r: number) => a[Math.min(a.length - 1, Math.floor(r * a.length))];

/** Mức phủ rêu 0..1 tại điểm (x, y, z) trên mặt có pháp tuyến hướng lên ny (−1..1). */
export function mossAmount(x: number, y: number, z: number, ny: number): number {
  const base = 0.92 * Math.exp(-y / 16) + 0.12;                                   // chân/bắp chân: rêu dày; càng lên cao càng thưa
  const n = fbm(x * 0.34 + z * 0.23 + 11, y * 0.34 + z * 0.19);                   // mảng rêu lớn
  const streak = vnoise(x * 1.9 + z * 1.1 + 5, 3.3) > 0.68 ? 0.3 * (1 - Math.min(1, y / 90)) : 0;   // vệt rêu chảy dọc
  const v = base + (ny > 0.5 ? 0.38 : ny < -0.5 ? -0.55 : 0) + streak + (n - 0.5) * 1.15;
  return Math.max(0, Math.min(1, (v - 0.42) / 0.5));
}
const _c = new THREE.Color();
/** Hàm tint truyền vào createBlackKnight({ tint }) — nhận màu gốc cl, trả màu đã phủ rêu (không sửa cl). */
export function mossTint(x: number, y: number, z: number, _nx: number, ny: number, _nz: number, cl: THREE.Color): THREE.Color {
  const m = mossAmount(x, y, z, ny);
  const hv = hash(Math.floor(x * 3), Math.floor(y * 3), Math.floor(z * 3) + 7);
  if (m > 0.02) {
    let col = pick(MOSS_C, hv);
    if (vnoise(x * 2.4 + 9, z * 2.1 + y * 1.3) > 0.72) col = pick(LICHEN_C, hv);         // đốm địa y vàng xanh
    if (m < 0.35 && hv < 0.4) col = WET_C;                                                // rìa mảng rêu ẩm, sẫm
    return _c.copy(cl).lerp(col, Math.min(1, 0.45 + m * 0.7));
  }
  if (y < 55 && vnoise(x * 0.9 + 3, y * 0.9 + z * 0.7) > 0.8) return _c.copy(cl).lerp(RUST_C, 0.55);   // vệt gỉ sét
  return cl;
}

type Box = (x: number, y: number, z: number, sx: number, sy: number, sz: number, c: number, j?: number) => void;

/** Mọc cỏ / bụi / hoa / dây leo trực tiếp trên thân tượng. wb = hộp theo toạ độ CỤC BỘ của tượng (hàm ngoài tự đổi sang thế giới). */
export function knightFlora(G: BlackKnightGrid, wb: Box) {
  const { G: D, C, R, NZ, ZO, cx0, K, gi } = G, st = 1 / K;
  const has = (c: number, y: number, z: number) => c >= 0 && c < C && y >= 0 && y < R && z >= 0 && z < NZ && D[gi(c, y, z)] > 0;
  let tufts = 0, vines = 0;
  for (let y = 0; y < R - 1; y++) for (let c = 0; c < C; c++) for (let z = 0; z < NZ; z++) {
    if (!has(c, y, z)) continue;
    const lx = (c - cx0 + 0.5) * st, ly = y * st, lz = (z - ZO + 0.5) * st, top = ly + st;
    const up = !has(c, y + 1, z);
    if (up) {                                                                         // mặt phẳng hướng lên: cỏ / bụi / hoa
      const m = mossAmount(lx, top, lz, 1), r = hash(c * 1.3, y * 0.7, z * 1.9);
      if (m > 0.25 && r < 0.05 + m * m * 0.22 && tufts < 2600) {
        tufts++;
        const h = (0.35 + hash(c, z, y) * (y * st < 8 ? 1.5 : 0.9)) * (0.6 + m * 0.6), jx = (hash(c, y, z + 3) - 0.5) * 0.25, jz = (hash(z, y, c + 5) - 0.5) * 0.25;
        const col = r < 0.012 ? pick(FLOWER, hash(c, z, 9)) : r < 0.03 ? pick(DRY, hash(y, c, 4)) : pick(LEAF, hash(c, y, z));
        wb(lx + jx, top + h / 2, lz + jz, 0.13, h, 0.13, col, 0.12);
        if (m > 0.55 && hash(c, y, z + 11) < 0.5) {                                   // cụm cỏ 3 ngọn + lá bè
          wb(lx + jx + 0.14, top + h * 0.4, lz + jz, 0.12, h * 0.8, 0.12, pick(LEAF, hash(z, c, 2)), 0.12);
          wb(lx + jx - 0.1, top + h * 0.35, lz + jz + 0.12, 0.12, h * 0.7, 0.12, pick(LEAF, hash(y, z, 3)), 0.12);
          if (y * st < 30 && hash(c, y, z + 17) < 0.16) wb(lx + jx, top + h + 0.2, lz + jz, 0.55, 0.3, 0.55, pick(LEAF, hash(c, c, 5)), 0.1);   // bụi nhỏ
        }
      }
      // dây leo rủ xuống từ mép: ô có hàng xóm ngang trống
      if (m > 0.3 && vines < 420 && hash(c * 2.1, y * 1.1, z * 0.9) < 0.1) {
        for (const [dc, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (has(c + dc, y, z + dz)) continue;
          let n = 0; while (n < 30 && has(c, y - n, z)) n++;                           // mặt đứng liên tục phía dưới
          const L = Math.min(10, (n + 3) * st + hash(c, z, 8) * 1.2);
          if (L < 0.8) break;
          const ox = lx + dc * (st / 2 + 0.07), oz = lz + dz * (st / 2 + 0.07);
          wb(ox, top - L / 2, oz, 0.13, L, 0.13, pick(MOSS, hash(c, y, 1)), 0.1);
          for (let k = 0; k * 1.25 < L; k++) wb(ox + dc * 0.08, top - 0.4 - k * 1.25, oz + dz * 0.08, 0.4, 0.3, 0.4, pick(LEAF, hash(c + k, z, 6)), 0.1);
          vines++; break;
        }
      }
    }
  }
}

/** Thảm thực vật mặt đất quanh chân tượng: tâm (cx, cz), bán kính ≤ R (trong vùng nền phẳng). gy(x,z) = độ cao mặt đất. */
export function groundFlora(box: Box, gy: (x: number, z: number) => number, cx: number, cz: number, R = 21) {
  const at = (r: number, a: number): [number, number, number] => { const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; return [x, gy(x, z), z]; };
  // 1) thảm rêu: mảng dẹt, dày đặc gần chân, thưa dần ra ngoài
  for (let i = 0; i < 620; i++) {
    const r = 3 + (R - 3) * Math.pow(hash(i, 1, 40), 1.25), a = hash(i, 2, 40) * 6.283, [x, y, z] = at(r, a);
    if (hash(i, 3, 40) > 1 - r / (R + 4)) continue;
    const s = 1.2 + hash(i, 4, 40) * 3.2, hh = 0.1 + hash(i, 5, 40) * 0.22;
    box(x, y + hh / 2, z, s, hh, s * (0.6 + hash(i, 6, 40) * 0.8), pick(MOSS, hash(i, 7, 40)), 0.1);
  }
  // 2) cỏ dại / cỏ khô
  for (let i = 0; i < 520; i++) {
    const r = 2 + (R - 1) * Math.sqrt(hash(i, 1, 41)), a = hash(i, 2, 41) * 6.283, [x, y, z] = at(r, a), n = 2 + ((hash(i, 3, 41) * 3) | 0);
    for (let k = 0; k < n; k++) {
      const h = 0.5 + hash(i, k, 42) * 1.3, c = hash(i, k, 43) < 0.2 ? pick(DRY, hash(i, k, 44)) : pick(LEAF, hash(i, k, 45));
      box(x + (hash(i, k, 46) - 0.5) * 1.4, y + h / 2, z + (hash(i, k, 47) - 0.5) * 1.4, 0.14, h, 0.14, c, 0.12);
    }
  }
  // 3) dương xỉ (3 tầng lá xoè)
  for (let i = 0; i < 70; i++) {
    const r = 4 + (R - 5) * hash(i, 1, 48), a = hash(i, 2, 48) * 6.283, [x, y, z] = at(r, a), c = pick(LEAF, hash(i, 3, 48));
    box(x, y + 0.35, z, 0.3, 0.7, 0.3, c, 0.1); box(x, y + 0.75, z, 1.5, 0.18, 0.5, c, 0.1); box(x, y + 0.75, z, 0.5, 0.18, 1.5, c, 0.1); box(x, y + 1.0, z, 0.9, 0.16, 0.9, pick(LEAF, hash(i, 4, 48)), 0.1);
  }
  // 4) bụi rậm
  for (let i = 0; i < 30; i++) {
    const r = 6 + (R - 7) * hash(i, 1, 49), a = hash(i, 2, 49) * 6.283, [x, y, z] = at(r, a), s = 1.6 + hash(i, 3, 49) * 1.8, c = pick(LEAF, hash(i, 4, 49));
    box(x, y + s * 0.4, z, s, s * 0.8, s, c, 0.09); box(x, y + s * 0.95, z, s * 0.62, s * 0.5, s * 0.62, pick(LEAF, hash(i, 5, 49)), 0.09);
    if (hash(i, 6, 49) < 0.4) box(x + s * 0.3, y + s * 0.7, z + s * 0.2, 0.3, 0.3, 0.3, 0xd0452f, 0.05);   // quả mọng
  }
  // 5) cây non mọc quanh mép
  for (let i = 0; i < 7; i++) {
    const r = R - 5 - hash(i, 1, 50) * 5, a = hash(i, 2, 50) * 6.283, [x, y, z] = at(r, a), h = 5 + hash(i, 3, 50) * 4;
    box(x, y + h / 2, z, 0.7, h, 0.7, pick(BARK, hash(i, 4, 50)), 0.06);
    box(x, y + h, z, 4.4, 1.6, 4.4, pick(LEAF, hash(i, 5, 50)), 0.08); box(x, y + h + 1.3, z, 2.6, 1.3, 2.6, pick(LEAF, hash(i, 6, 50)), 0.08);
  }
  // 6) hoa dại
  for (let i = 0; i < 110; i++) {
    const r = 2 + (R - 2) * Math.sqrt(hash(i, 1, 51)), a = hash(i, 2, 51) * 6.283, [x, y, z] = at(r, a), h = 0.35 + hash(i, 3, 51) * 0.5;
    box(x, y + h / 2, z, 0.07, h, 0.07, 0x3f7a35, 0.05); box(x, y + h + 0.06, z, 0.24, 0.16, 0.24, pick(FLOWER, hash(i, 4, 51)), 0.05);
  }
  // 7) đá vụn + mảnh giáp rơi, rêu phủ
  for (let i = 0; i < 38; i++) {
    const r = 5 + (R - 5) * hash(i, 1, 52), a = hash(i, 2, 52) * 6.283, [x, y, z] = at(r, a), s = 0.5 + hash(i, 3, 52) * 1.6, armor = hash(i, 4, 52) < 0.35;
    box(x, y + s * 0.35, z, s * 1.2, s * 0.7, s, armor ? 0x1f2023 : pick([0xa39b88, 0x978f7d, 0x8d8573], hash(i, 5, 52)), 0.08);
    if (hash(i, 6, 52) < 0.7) box(x, y + s * 0.74, z, s * 0.9, 0.16, s * 0.75, pick(MOSS, hash(i, 7, 52)), 0.08);   // rêu trên đỉnh
  }
  // 8) rễ và dây leo bò trên mặt đất, kéo từ chân tượng ra
  for (let k = 0; k < 18; k++) {
    const a = hash(k, 1, 53) * 6.283, len = 5 + ((hash(k, 2, 53) * 9) | 0);
    for (let i = 0; i < len; i++) {
      const rr = 9 + i * 0.8 + hash(k, 3, 53) * 4, wob = (hash(k, i, 54) - 0.5) * 0.7, [x, y, z] = at(rr, a + wob * 0.1), w = 0.8 - (i / len) * 0.5;
      box(x, y + w * 0.3, z, w, w * 0.6, w, pick(BARK, hash(k, i, 55)), 0.07);
      if (i % 3 === 0) box(x, y + w * 0.65 + 0.1, z, w * 1.5, 0.12, w * 1.5, pick(MOSS, hash(k, i, 56)), 0.08);
    }
  }
}
