import * as THREE from "three";

/**
 * Mọi vật cản đặc trong game đều trúng đạn (và để lại vết đạn): công trình dựng từ VoxelBatch (nhà, đá, cột, tường…) và CÂY.
 *  • Hộp tĩnh (addStaticBox): lưới băm 4 m theo XZ; bỏ qua khối quá mảnh (cỏ, rêu, hoa) để đạn không dính vào cỏ.
 *  • Cây (registerTree): mỗi cây giữ danh sách khối thân / tán trong các VoxelBatch của địa hình để debris.ts có thể làm rụng lá, văng mảnh gỗ, đánh gãy thân.
 * bulletRay() trả điểm trúng gần nhất của một tia (d chuẩn hoá) cùng vật liệu, pháp tuyến, và cây/khối trúng (nếu là cây).
 */
export type HitMat = "stone" | "metal" | "wood" | "leaf";

/** Phần tử tối thiểu của VoxelBatch mà module này cần. */
export interface BatchLike { d: number[]; mesh: THREE.InstancedMesh | null; pose?: Map<number, import("./voxel").Pose> }
export interface TreeBox { b: BatchLike; i: number; leaf: boolean; dmg: number; cap: number; gone: boolean; cut?: number }
export interface TreeRec {
  x: number; z: number; y0: number; top: number; tw: number;          // chân cây, độ cao ngọn, độ dày thân
  min: [number, number, number]; max: [number, number, number];       // hộp bao
  boxes: TreeBox[]; hits: [number, number][];                         // các lần trúng thân: [độ cao, sức]
  need: number; felled: boolean;
  decals?: [THREE.Object3D, number, number][];                        // vết đạn trên thân: [nhóm decal, độ cao, số hiệu lần dùng]
  wall?: [number, number, number, number]; trunk?: [number, number, number, number]; canopy?: number[];
}

/* ───────── hộp tĩnh ───────── */
const CELL = 4;
const SB: number[] = [];                                              // [cx, cy, cz, hx, hy, hz, vật liệu(0 đá,1 gỗ,2 lá)] × n
const SG = new Map<number, number[]>();
const key = (cx: number, cz: number) => (cx + 4096) * 8192 + (cz + 4096);
function classify(c: number): number {
  const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
  if (g > r * 1.05 && g > b * 1.05) return 2;                          // xanh lục → lá / cỏ
  if (r > g && g > b && r - b >= 44) return 1;                         // nâu ấm → gỗ
  return 0;
}
/** Cọc / cột gỗ đứng (cọc đèn, đuốc, cọc võng, bù nhìn…): làm mục tiêu cho LIÊN HOÀN TRẢM. y = chân cọc, r = nửa bề dày. */
export const POSTS: { x: number; y: number; z: number; r: number }[] = [];
function notePost(x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number) {
  const r = (color >> 16) & 255, g = (color >> 8) & 255, b = color & 255, w = Math.max(sx, sz);
  if (!(r > g && g > b && r - b >= 20) || w > 1 || sy < 1.2 || sy < w * 2) return;   // chỉ khối nâu, mảnh và cao
  if (!POSTS.some((p) => Math.hypot(p.x - x, p.z - z) < 0.8 && Math.abs(p.y - (y - sy / 2)) < 2)) POSTS.push({ x, y: y - sy / 2, z, r: w / 2 });
}
export function addStaticBox(x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number) {
  notePost(x, y, z, sx, sy, sz, color);   // trước bộ lọc "quá mảnh": phần lớn cọc mỏng hơn 0,3 m
  if (Math.min(sx, sy, sz) < 0.3 || Math.max(sx, sy, sz) < 0.6) return;
  const i = SB.length / 7; SB.push(x, y, z, sx / 2, sy / 2, sz / 2, classify(color));
  for (let a = Math.floor((x - sx / 2) / CELL); a <= Math.floor((x + sx / 2) / CELL); a++) for (let c = Math.floor((z - sz / 2) / CELL); c <= Math.floor((z + sz / 2) / CELL); c++) {
    const k = key(a, c), l = SG.get(k); if (l) l.push(i); else SG.set(k, [i]);
  }
}

/* ───────── cây ───────── */
const TCELL = 8;
const TG = new Map<number, TreeRec[]>();
export const TREES: TreeRec[] = [];
export function registerTree(t: TreeRec) {
  TREES.push(t);
  for (let a = Math.floor(t.min[0] / TCELL); a <= Math.floor(t.max[0] / TCELL); a++) for (let c = Math.floor(t.min[2] / TCELL); c <= Math.floor(t.max[2] / TCELL); c++) {
    const k = key(a, c), l = TG.get(k); if (l) l.push(t); else TG.set(k, [t]);
  }
}
/** Các cây có hộp bao nằm trong (hoặc chạm) hình vuông bán kính r quanh (x, z). */
export function treesNear(x: number, z: number, r: number): TreeRec[] {
  const out = new Set<TreeRec>();
  for (let a = Math.floor((x - r) / TCELL); a <= Math.floor((x + r) / TCELL); a++) for (let c = Math.floor((z - r) / TCELL); c <= Math.floor((z + r) / TCELL); c++) { const l = TG.get(key(a, c)); if (l) for (const t of l) out.add(t); }
  return [...out];
}
/** Hộp (cx,cy,cz, nửa kích thước) hiện tại của khối cây (đã tính co lại do rụng lá). */
export function treeBoxGeom(tb: TreeBox, out: number[]) {
  const o = tb.i * 9, d = tb.b.d, k = tb.leaf ? 1 - 0.65 * (tb.dmg / tb.cap) : 1;
  out[0] = d[o]; out[1] = d[o + 1]; out[2] = d[o + 2]; out[3] = (d[o + 3] / 2) * k; out[4] = (d[o + 4] / 2) * (tb.leaf ? 1 - 0.35 * (tb.dmg / tb.cap) : 1); out[5] = (d[o + 5] / 2) * k;
  if (tb.cut !== undefined) { const bot = d[o + 1] - d[o + 4] / 2, h = Math.max(0.01, tb.cut - bot); out[1] = bot + h / 2; out[4] = h / 2; }   // thân bị cắt ngang: chỉ còn phần dưới điểm gãy
  return out;
}

/* ───────── tia ↔ hộp ───────── */
const _g = [0, 0, 0, 0, 0, 0];
/** Giao tia với hộp AABB: trả t (≥0) hoặc -1; ghi trục + dấu của mặt vào (đi vào). */
function slab(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, b: number[], maxT: number, ax: { a: number; s: number }): number {
  let t0 = 0, t1 = maxT, ea = -1, es = 0;
  const o = [ox, oy, oz], d = [dx, dy, dz];
  for (let a = 0; a < 3; a++) {
    const lo = b[a] - b[a + 3], hi = b[a] + b[a + 3];
    if (Math.abs(d[a]) < 1e-9) { if (o[a] < lo || o[a] > hi) return -1; continue; }
    let ta = (lo - o[a]) / d[a], tb = (hi - o[a]) / d[a];
    if (ta > tb) { const s = ta; ta = tb; tb = s; }
    if (ta > t0) { t0 = ta; ea = a; es = Math.sign(d[a]); }
    if (tb < t1) t1 = tb;
    if (t0 > t1) return -1;
  }
  if (ea < 0) return -1;                                               // bắt đầu trong hộp: bỏ qua
  ax.a = ea; ax.s = es; return t0;
}
const AX = { a: 0, s: 0 };
let stamp = 0; const seen = new WeakMap<TreeRec, number>(), seenS = new Map<number, number>();

export interface BulletHit { t: number; mat: HitMat; tree?: TreeRec; tbox?: TreeBox }
const SBB = [0, 0, 0, 0, 0, 0];
/** Điểm trúng đầu tiên của tia trong [0, maxT]: hộp tĩnh + cây. Pháp tuyến thế giới ghi vào n. */
export function bulletRay(o: THREE.Vector3, d: THREE.Vector3, maxT: number, n: THREE.Vector3): BulletHit | null {
  stamp++;
  let best = maxT, hit: BulletHit | null = null, bn = -1, bs = 0;
  const step = 2, N = Math.ceil(maxT / step);
  for (let s = 0; s <= N; s++) {
    const t = Math.min(maxT, s * step), px = o.x + d.x * t, pz = o.z + d.z * t;
    const k = key(Math.floor(px / CELL), Math.floor(pz / CELL)), l = SG.get(k);
    if (l) for (const i of l) {
      if (seenS.get(i) === stamp) continue; seenS.set(i, stamp);
      const b = i * 7; SBB[0] = SB[b]; SBB[1] = SB[b + 1]; SBB[2] = SB[b + 2]; SBB[3] = SB[b + 3]; SBB[4] = SB[b + 4]; SBB[5] = SB[b + 5];
      const tt = slab(o.x, o.y, o.z, d.x, d.y, d.z, SBB, best, AX);
      if (tt >= 0 && tt < best) { best = tt; bn = AX.a; bs = AX.s; hit = { t: tt, mat: SB[b + 6] === 1 ? "wood" : SB[b + 6] === 2 ? "leaf" : "stone" }; }
    }
    const tl = TG.get(key(Math.floor(px / TCELL), Math.floor(pz / TCELL)));
    if (tl) for (const tr of tl) {
      if (seen.get(tr) === stamp) continue; seen.set(tr, stamp);
      const bb = [(tr.min[0] + tr.max[0]) / 2, (tr.min[1] + tr.max[1]) / 2, (tr.min[2] + tr.max[2]) / 2, (tr.max[0] - tr.min[0]) / 2, (tr.max[1] - tr.min[1]) / 2, (tr.max[2] - tr.min[2]) / 2];
      const inside = o.x >= tr.min[0] && o.x <= tr.max[0] && o.y >= tr.min[1] && o.y <= tr.max[1] && o.z >= tr.min[2] && o.z <= tr.max[2];
      if (!inside && slab(o.x, o.y, o.z, d.x, d.y, d.z, bb, best, AX) < 0) continue;
      for (const tb of tr.boxes) {
        if (tb.gone) continue;
        treeBoxGeom(tb, _g);
        const tt = slab(o.x, o.y, o.z, d.x, d.y, d.z, _g, best, AX);
        if (tt >= 0 && tt < best) { best = tt; bn = AX.a; bs = AX.s; hit = { t: tt, mat: tb.leaf ? "leaf" : "wood", tree: tr, tbox: tb }; }
      }
    }
    if (hit && t >= best) break;                                       // đã có điểm trúng gần hơn mọi ô còn lại
  }
  if (!hit) return null;
  n.set(0, 0, 0).setComponent(bn, -bs);
  return hit;
}
