import * as THREE from "three";
import { scene, sky, camera } from "./scene";
import { DAY } from "./daycycle";
import { CINE } from "./cineState";
import { VoxelBatch, Glow, hash, fbm, smooth } from "./voxel";
import { H, WATER_Y, PADS, PONDS, ISLE, SC, limit, dist6, slopeAt, isPond, LAKE_BOX, groundAt, walkable, setH, diggable, diggableShallow, NG, SANCT, SANCT_PAD, PREC, sanctZone, sanctClear } from "./island";
import { WALLS, TRUNKS, CANOPIES } from "./map";
import { registerTree, treesNear, type TreeBox, type TreeRec } from "./shootable";
import { mergeAlignedBatches, DIRS, UVS } from "./merge";

/**
 * Đảo hoang dạng Minecraft (v27): cao nguyên cỏ lượn sóng, vách đá dựng đứng ra biển, rừng thông trên sườn núi, đỉnh núi phủ tuyết, vịnh cát + cầu tàu phía Nam.
 * Mọi thứ là khối voxel gom vào InstancedMesh. Độ cao lấy từ island.ts (H). Cột đất cao = 1 khối cỏ/đá trên cùng + 3 khối đất + các khối đá xếp chồng tới mặt nước.
 */
const N = NG - 2;             // bán kính vùng voxel (m) = cả lưới độ cao
const tint = (a: number, b: number, k: number) => new THREE.Color(a).lerp(new THREE.Color(b), k).getHex();
const snowLine = (x: number, z: number) => 46 + (fbm(x * 0.04 + 5, z * 0.04 + 2) - 0.5) * 10;   // chỉ đỉnh núi cao mới phủ tuyết
/** Độ dốc trung bình trong bán kính 3 ô (khối/ô): nhìn xa hơn slopeAt để biết sườn dốc thật hay chỉ lệch 1 bậc. */
const wideSlope = (ix: number, iz: number, h: number) => Math.max(Math.abs(H(ix + 3, iz) - h), Math.abs(H(ix - 3, iz) - h), Math.abs(H(ix, iz + 3) - h), Math.abs(H(ix, iz - 3) - h)) / 3;

/** Gom khối theo ô 64×64 m → mỗi cụm là 1 InstancedMesh có frustum culling (đảo lớn gấp ~9 lần mà không tốn thêm khi nhìn). */
const CH = 64;
class Chunked {
  private m = new Map<number, VoxelBatch>();
  private b(x: number, z: number) { const k = (Math.floor(x / CH) + 64) * 128 + Math.floor(z / CH) + 64; let v = this.m.get(k); if (!v) { v = new VoxelBatch(); this.m.set(k, v); } return v; }
  box(x: number, y: number, z: number, sx: number, sy: number, sz: number, c: number, j?: number) { const b = this.b(x, z); return { b, i: b.box(x, y, z, sx, sy, sz, c, j) }; }
  cube(x: number, y: number, z: number, c: number, j?: number) { this.b(x, z).cube(x, y, z, c, j); }
  batches() { return [...this.m.values()]; }
  /** Cụm chứa (x, z) nếu đã có (không tạo mới). */
  at(x: number, z: number) { return this.m.get((Math.floor(x / CH) + 64) * 128 + Math.floor(z / CH) + 64); }
  build(cast = true, receive = true) { const g = new THREE.Group(); for (const v of this.m.values()) { const mesh = v.build(cast, receive); mesh.frustumCulled = true; g.add(mesh); } return g; }
}
const GRASS = [[0x6bb04a, 0x62a544], [0x7cc656, 0x72b94f], [0x55963f, 0x4d8b3a]];   // đồng cỏ · đồi sáng · rừng tối
const STONE = [0x8a8a8a, 0x7d7d7d, 0x969696, 0x858585];

type Kind = "sea" | "bed" | "sand" | "grass" | "stone" | "snow" | "gravel" | "paved" | "earth";
export function kindAt(ix: number, iz: number): Kind {
  const h = H(ix, iz), x = ix + 0.5, z = iz + 0.5;
  if (h < 0) return "sea";
  if (isPond(x, z)) return "bed";
  const sz = sanctZone(x, z); if (sz) return sz === 2 || sz === 3 ? "paved" : "earth";            // thánh địa: sân lát đá · đất nện · đường mòn
  const s = slopeAt(ix, iz), g = wideSlope(ix, iz, h);
  if (h > snowLine(x, z)) return (s >= 3 || g > 0.75) && hash(ix, iz, 4) < 0.35 ? "stone" : "snow";
  if (x > LAKE_BOX.x0 && x < LAKE_BOX.x1 && z > LAKE_BOX.z0 && z < LAKE_BOX.z1 && s <= 1) {           // bờ hồ: dải sỏi/cuội rộng ~2 ô sát mép nước
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (isPond(x + a, z + b)) return "gravel";
  }
  if (h <= 1) return "sand";
  if (h <= 2 && limit(x, z) - dist6(x, z) < 9) return "sand";
  const sp = h > 16 ? smooth(0.45, 0.85, g) : smooth(0.8, 1.15, g);                       // sườn càng dốc càng lộ đá (từng mảng, không rải lốm đốm)
  if (s >= 3 || fbm(x * 0.35 + 3, z * 0.35 + 7) < sp * 0.9 || (h > 40 && hash(ix, iz, 5) < 0.25)) return "stone";
  if (s <= 1 && hash(ix, iz, 6) < 0.012) return "gravel";
  return "grass";
}
/** Rừng quanh thánh địa dày và tối hơn hẳn ("thánh địa bị rừng nuốt"): cộng thêm vào độ rừng trong ~130 m quanh sân. */
const sanctForest = (x: number, z: number) => 0.2 * (1 - smooth(55, 135, Math.hypot(Math.max(PREC.x0 - x, 0, x - PREC.x1), Math.max(PREC.z0 - z, 0, z - PREC.z1))));
const forestK = (x: number, z: number) => fbm(x * 0.022 + 40, z * 0.022 + 8) + sanctForest(x, z);
/** Màu mặt đất thánh địa: đất nện sẫm (khu SANCT), sân lát đá cũ nứt nẻ rêu phủ dần về mép, đường lát sáng hơn từ cổng ra bến, đường mòn đất. Chỉ là màu — mặt đất vẫn phẳng. */
function sanctColor(ix: number, iz: number): number {
  const x = ix + 0.5, z = iz + 0.5, zone = sanctZone(x, z), a = hash(ix, iz, 31), b = hash(ix, iz, 32);
  if (zone === 1) {
    const edge = Math.min(x - SANCT.x0, SANCT.x1 - x, z - SANCT.z0, SANCT.z1 - z);
    if (edge < 1) return 0x8a7658;                                                   // viền 1 ô quanh khu đất để dễ thấy ranh 64×144
    return a < 0.07 ? 0x7d684c : a < 0.5 ? 0x66533c : 0x5e4c37;
  }
  if (zone === 4) return a < 0.35 ? 0x6e5a40 : 0x7b6648;
  const road = zone === 3, edge = Math.min(x - PREC.x0, PREC.x1 - x, z - PREC.z0, PREC.z1 - z);
  const tx = Math.floor(ix / 3), tz = Math.floor(iz / 3), joint = ix % 3 === 0 || iz % 3 === 0, tile = hash(tx, tz, 33);
  const nearAxis = Math.abs(z - SANCT_PAD.cz) < 6 && x > SANCT.x1;                   // trục lễ rước phía trước mặt tiền: sạch hơn
  let moss = road ? 0.1 : 0.1 + 0.5 * (1 - smooth(0, 14, edge)) + (fbm(x * 0.13, z * 0.13) - 0.5) * 0.5;
  if (nearAxis) moss *= 0.35;
  if (a < moss) return [0x4f7d3a, 0x5a8a40, 0x46703a, 0x3f6a34][(b * 4) | 0];        // rêu / cỏ mọc qua khe đá
  if (b < 0.05) return 0x6c665a;                                                     // vết nứt
  if (road) return joint ? 0x8f8873 : tile < 0.5 ? 0xcfc5ab : 0xc3b99f;
  return joint ? 0x77705f : tile < 0.33 ? 0xb4aa92 : tile < 0.66 ? 0xa8a08a : 0xbdb39b;
}
function topColor(ix: number, iz: number, h: number, k: Kind) {
  const x = ix + 0.5, z = iz + 0.5, chk = (ix + iz) & 1, L = limit(x, z), d = dist6(x, z);
  switch (k) {
    case "paved": case "earth": return sanctColor(ix, iz);
    case "sea": return h === -1 ? 0xe3d29a : h === -2 ? 0xcdbf8c : tint(0xc2b583, 0x0b3560, smooth(L + 5, L + 17, d));
    case "bed": return 0x9a8f78;
    case "sand": return chk ? 0xf1e0ab : 0xe9d79e;
    case "snow": return hash(ix, iz, 7) < 0.08 ? 0xd7e6f7 : chk ? 0xfafcff : 0xf1f6fc;
    case "gravel": return 0x8f8a85;
    case "stone": return STONE[(hash(ix, iz, 8) * 4) | 0];
    default: {
      const mnn = Math.min(H(ix - 1, iz), H(ix + 1, iz), H(ix, iz - 1), H(ix, iz + 1));
      if (h - mnn >= 1 && wideSlope(ix, iz, h) >= 0.4 && hash(ix, iz, 12) < 0.6) return chk ? 0x8b6a45 : 0x80603e;   // mép bậc sườn đồi lộ đất nâu như Minecraft
      const f = forestK(x, z), g = GRASS[f > 0.56 ? 2 : (fbm(x * 0.04 + 9, z * 0.04 + 2) > 0.58 ? 1 : 0)]; return g[chk]; }
  }
}

const T = new Chunked(), D = new Chunked(), EM = new Glow(), FOAM = new VoxelBatch(), WB = new VoxelBatch();

/* ── Cột địa hình ── */
for (let ix = -N; ix < N; ix++) for (let iz = -N; iz < N; iz++) {
  const h = H(ix, iz), cx = ix + 0.5, cz = iz + 0.5, k = kindAt(ix, iz);
  if (k === "sea" && dist6(cx, cz) > limit(cx, cz) + 18) continue;                    // xa bờ: để mặt phẳng đáy biển lo
  T.cube(cx, h - 0.5, cz, topColor(ix, iz, h, k), 0.05);
  const mn = Math.min(H(ix - 1, iz), H(ix + 1, iz), H(ix, iz - 1), H(ix, iz + 1)), depth = h - 1 - mn;
  if (depth <= 0 || h < 0) continue;
  const dirt = k === "grass" || k === "gravel" ? 0x8b6a45 : k === "earth" ? 0x6a5640 : k === "paved" ? 0x8a8272 : k === "sand" ? 0xdccb8a : k === "bed" ? 0x8a7f69 : k === "snow" ? 0xeef3fa : 0x888888;
  for (let j = 1; j <= Math.min(3, depth); j++) T.cube(cx, h - j - 0.5, cz, k === "stone" ? STONE[(hash(ix, iz, j) * 4) | 0] : dirt, 0.06);
  let top = h - 4;                                                                         // phần còn lại: đá, xếp từng đoạn ≤ 3 khối (đỡ kéo dãn hoạ tiết)
  for (let seg = 0; top > mn; seg++) {
    const len = Math.min(3, top - mn), cy = top - len / 2;
    T.box(cx, cy, cz, 1, len, 1, STONE[(hash(ix + seg, iz, 11) * 4) | 0], 0.05);
    top -= len;
  }
}
/* bọt sóng ven bờ */
for (let ix = -N + 1; ix < N - 1; ix++) for (let iz = -N + 1; iz < N - 1; iz++) {
  if (H(ix, iz) >= 0 || H(ix, iz) < -2) continue;
  if ((H(ix - 1, iz) >= 0 || H(ix + 1, iz) >= 0 || H(ix, iz - 1) >= 0 || H(ix, iz + 1) >= 0) && hash(ix, iz, 21) < 0.6) FOAM.box(ix + 0.5, WATER_Y + 0.05, iz + 0.5, 1, 0.05, 1, 0xffffff, 0);
}
/* hồ lớn trên cao nguyên (màu theo độ sâu) */
for (const o of PONDS) for (let ix = Math.floor(o.x - o.r - 3); ix <= Math.ceil(o.x + o.r + 3); ix++) for (let iz = Math.floor(o.z - o.r - 3); iz <= Math.ceil(o.z + o.r + 3); iz++) {
  if (!isPond(ix + 0.5, iz + 0.5)) continue;
  const bed = H(ix, iz), hh = o.y - bed, t = Math.min(1, Math.max(0, (hh - 1.2) / 4.5));   // nông → xanh ngọc nhạt, sâu → xanh thẫm
  const mix = (a: number, b: number) => Math.round(a + (b - a) * t), col = (mix(0x4f, 0x15) << 16) | (mix(0xc0, 0x57) << 8) | mix(0xc8, 0x92);
  WB.box(ix + 0.5, bed + hh / 2, iz + 0.5, 1, hh, 1, col, 0);
}

/* ── Cây ── */
const padFree = (x: number, z: number, pad = 0) => !PADS.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + pad);
/* ── Cây v30: rừng Tuyết tùng Liban (Cedrus libani) + vài loài phụ ──
 * Tuyết tùng Liban: thân to xám nâu, cành vươn ngang thành từng TẦNG tán phẳng (cây già có đỉnh dẹt như cái dù), xanh lục ngả lam.
 * Các dáng: giant (cổ thụ thân thấp, tán cực rộng) · wide (thân thấp, tán rộng) · med (thân vừa, tán vừa) · tall (thân cao, tán thon) · young (cây non hình chóp).
 * Loài phụ: umbrella (thông dù: thân cao, tán dẹt) · oak (sồi tán tròn) · birch (bạch dương thân cao mảnh) · cypress (bách cột, tán hẹp). */
const lr = (a: number, b: number, t: number) => a + (b - a) * t;
const CED = [0x2e5f48, 0x376b50, 0x2a5841, 0x437c5a], CED_D = [0x234a38, 0x28523f];
const PINE_C = [0x3d7a3a, 0x477f3f, 0x35703a], OAK_C = [0x4d9a3a, 0x5aa843, 0x428c33], BIRCH_C = [0x7cb248, 0x8cc255, 0x6fa63f], CYP_C = [0x2d5a3a, 0x336644];
const BARK = [0x5a4332, 0x4d3828, 0x66503a];
interface TreeOpt { th: number; tw0: number; tw1: number; ws: number[]; gap: number; t: number; cols: number[]; bark: number; stubs?: boolean; spire?: boolean; wob?: number }
/* ── Cây trúng đạn được (rụng lá, văng mảnh gỗ, gãy thân): mỗi cây ghi lại các khối thân / tán của nó ── */
let TB: TreeBox[] | null = null;
const tbox = (leaf: boolean, x: number, y: number, z: number, sx: number, sy: number, sz: number, c: number, j?: number) => {
  const r = D.box(x, y, z, sx, sy, sz, c, j);
  if (TB) TB.push({ b: r.b, i: r.i, leaf, dmg: 0, cap: leaf ? 2 + Math.max(sx, sz) * 0.5 : 1, gone: false });
};
const beginTree = () => { TB = []; };
function endTree(x: number, z: number, y0: number, top: number, tw: number, wall?: TreeRec["wall"], trunk?: TreeRec["trunk"], canopy?: TreeRec["canopy"]) {
  const boxes = TB!; TB = null;
  const mn: [number, number, number] = [1e9, 1e9, 1e9], mx: [number, number, number] = [-1e9, -1e9, -1e9];
  for (const t of boxes) { const o = t.i * 9, d = t.b.d; for (let a = 0; a < 3; a++) { mn[a] = Math.min(mn[a], d[o + a] - d[o + 3 + a] / 2); mx[a] = Math.max(mx[a], d[o + a] + d[o + 3 + a] / 2); } }
  registerTree({ x, z, y0, top, tw, min: mn, max: mx, boxes, hits: [], need: 5 + 12 * tw, felled: false, wall, trunk, canopy });
}
/** Một tầng tán: tấm chính + vài mỏm cành nhô ra (viền không vuông vức) + phần tán sệ xuống bên dưới (tầng rộng). */
function plate(x: number, y: number, z: number, w: number, t: number, c: number, sd: number, dark: number) {
  tbox(true, x, y, z, w, t, w * (0.9 + 0.15 * hash(x, z, sd)), c, 0.07);
  const nl = w >= 4 ? 3 : w >= 2.5 ? 2 : 0;
  for (let k = 0; k < nl; k++) {
    const a = k * 2.1 + hash(x, y, sd + k) * 1.2, d = w * 0.4, sz = w * (0.38 + 0.12 * hash(z, y, sd + k + 7));
    tbox(true, x + Math.cos(a) * d, y + (hash(y, x, sd + k) - 0.5) * 0.3, z + Math.sin(a) * d, sz, t * 0.9, sz, c, 0.09);
  }
  if (w >= 5) tbox(true, x, y - t * 0.75, z, w * 0.6, t * 0.6, w * 0.6, dark, 0.08);
}
/** Dựng cây nhiều tầng. Trả về [độ cao đỉnh, y đáy tán, bán kính tán lớn nhất]. */
function tiered(x: number, z: number, h: number, o: TreeOpt): [number, number, number] {
  const th = o.th, y0 = h + th - 0.1, n = o.ws.length, topY = y0 + (n - 1) * o.gap + 0.5;
  tbox(false, x, h + 0.4, z, o.tw0 + 0.5, 0.8, o.tw0 + 0.5, o.bark, 0.05);                                  // gốc xoè
  tbox(false, x, h + 0.8 + (th - 0.8) / 2 * 0.6, z, o.tw0, (th - 0.8) * 0.6 + 0.0001, o.tw0, o.bark, 0.05);   // thân dưới (to)
  const yu = h + 0.8 + (th - 0.8) * 0.6, lenU = topY - yu; tbox(false, x, yu + lenU / 2, z, o.tw1, lenU, o.tw1, o.bark, 0.05);   // thân trên (thon) xuyên qua các tầng tán
  let rmax = 0;
  for (let i = 0; i < n; i++) {
    const w = o.ws[i], y = y0 + i * o.gap + 0.5, wob = (o.wob ?? 0.1) * w, ox = (hash(x, z, 60 + i) - 0.5) * wob, oz = (hash(z, x, 70 + i) - 0.5) * wob;
    plate(x + ox, y, z + oz, w, o.t, o.cols[(hash(x + i, z, 40 + i) * o.cols.length) | 0], 50 + i * 3, CED_D[i & 1]);
    rmax = Math.max(rmax, w * 0.62);
    if (o.stubs && i < n - 1 && w >= 5) for (let k = 0; k < 2; k++) {   // cành lớn thò ra dưới tán
      const a = hash(x + k, z + i, 80) * 6.283, dx = Math.cos(a) > 0 ? 1 : -1, len = w * 0.4;
      tbox(false, x + dx * len / 2, y - 0.9, z + (hash(z, i, 81 + k) - 0.5) * 0.8, len, 0.35, 0.4, o.bark, 0.06);
    }
  }
  if (o.spire) tbox(true, x, topY + 0.55, z, 0.8, 1.2, 0.8, o.cols[0], 0.06);
  const yTop = o.spire ? topY + 1.15 : topY;
  if (h > 40) tbox(true, x, topY + o.t / 2 + 0.12, z, o.ws[n - 1] * 0.8, 0.25, o.ws[n - 1] * 0.8, 0xf4f8ff, 0.02);   // tuyết trên đỉnh núi
  return [yTop, y0 - 0.2, rmax];
}
type SpDef = { r: number; k: number; make: (x: number, z: number, h: number, v: number) => void };
const reg = (x: number, z: number, tw: number, top: number, yb: number, rb: number, rt: number, kind: number) => {
  WALLS.push([x, z, tw + 0.2, tw + 0.2]); TRUNKS.push([x, z, tw / 2 + 0.1, top]); CANOPIES.push([x, z, rb, rt, yb, top, kind]);
};
const mk = (o: (v: number) => TreeOpt, kind: number, rt: number): SpDef["make"] => (x, z, h, v) => {
  beginTree(); const op = o(v), [top, yb, rm] = tiered(x, z, h, op); reg(x, z, op.tw0, top, yb, rm, rm * rt, kind);
  endTree(x, z, h, top, op.tw0, WALLS[WALLS.length - 1], TRUNKS[TRUNKS.length - 1], CANOPIES[CANOPIES.length - 1]);
};
const SPECIES: Record<string, SpDef> = {
  giant: { r: 5.5, k: 0, make: mk((v) => ({ th: 4 + ((v * 2) | 0), tw0: 1.9, tw1: 1.4, ws: [9, 8, 6, 4, 2.4], gap: 1.5, t: 1.1, cols: CED, bark: BARK[1], stubs: true, wob: 0.14 }), 0, 0.3) },       // cổ thụ: thân thấp to, tán cực rộng
  wide: { r: 3.8, k: 0, make: mk((v) => ({ th: 3 + ((v * 2) | 0), tw0: 1.1, tw1: 0.9, ws: [7, 6.2, 4.6, 3, 1.6], gap: 1.35, t: 1.0, cols: CED, bark: BARK[(v * 3) | 0], stubs: true, wob: 0.12 }), 0, 0.3) },   // thân thấp, tán rộng
  med: { r: 3.0, k: 0, make: mk((v) => ({ th: 4 + ((v * 3) | 0), tw0: 0.9, tw1: 0.7, ws: [5.2, 4.6, 3.8, 2.8, 1.8], gap: 1.25, t: 0.95, cols: CED, bark: BARK[(v * 3) | 0], spire: true }), 0, 0.25) },   // thân vừa, tán vừa
  tall: { r: 2.6, k: 0, make: mk((v) => ({ th: 8 + ((v * 4) | 0), tw0: 0.9, tw1: 0.7, ws: [4.4, 4, 3.3, 2.5, 1.6], gap: 1.35, t: 0.95, cols: CED, bark: BARK[(v * 3) | 0], spire: true }), 0, 0.3) },   // thân cao, tán thon
  young: { r: 2.0, k: 0, make: mk((v) => ({ th: 1 + ((v * 2) | 0), tw0: 0.6, tw1: 0.5, ws: [3.4, 2.8, 2, 1.2], gap: 1.1, t: 0.9, cols: CED, bark: BARK[2], spire: true }), 0, 0.25) },   // cây non hình chóp
  umbrella: { r: 3.6, k: 0, make: mk((v) => ({ th: 8 + ((v * 3) | 0), tw0: 0.8, tw1: 0.7, ws: [7, 5.2, 2.8], gap: 1.15, t: 1.3, cols: PINE_C, bark: BARK[0], wob: 0.2 }), 0, 0.4) },   // thông dù: thân cao, tán dẹt rộng
  oak: { r: 3.6, k: 1, make: mk((v) => ({ th: 3 + ((v * 2) | 0), tw0: 0.9, tw1: 0.8, ws: [4, 5.6, 6, 5.2, 3.4], gap: 1.0, t: 1.1, cols: OAK_C, bark: 0x6b4a2a, wob: 0.18 }), 1, 0.55) },   // sồi tán tròn
  birch: { r: 2.2, k: 1, make: mk((v) => ({ th: 5 + ((v * 3) | 0), tw0: 0.5, tw1: 0.45, ws: [3, 3.2, 2.4, 1.4], gap: 0.9, t: 0.9, cols: BIRCH_C, bark: 0xe6e2d8 }), 1, 0.4) },   // bạch dương thân cao mảnh
  cypress: { r: 1.5, k: 0, make: mk((v) => ({ th: 1 + ((v * 2) | 0), tw0: 0.6, tw1: 0.5, ws: [2.2, 2.4, 2.4, 2.2, 2, 1.6, 1.2, 0.8], gap: 1.0, t: 1.1, cols: CYP_C, bark: BARK[1], wob: 0.05 }), 0, 0.6) },   // bách cột: tán hẹp, cao vút
};
const ORDER = ["giant", "wide", "umbrella", "oak", "med", "tall", "birch", "young", "cypress"];   // bán kính tán giảm dần (để rút xuống loài nhỏ hơn khi chỗ chật)
const W_HI: [string, number][] = [["tall", 0.3], ["med", 0.28], ["wide", 0.14], ["young", 0.16], ["giant", 0.06], ["cypress", 0.06]];                                 // sườn núi cao
const W_FOREST: [string, number][] = [["tall", 0.32], ["med", 0.3], ["young", 0.1], ["wide", 0.08], ["giant", 0.04], ["umbrella", 0.06], ["cypress", 0.04], ["birch", 0.03], ["oak", 0.03]];   // rừng rậm
const W_OPEN: [string, number][] = [["wide", 0.22], ["med", 0.2], ["tall", 0.12], ["young", 0.1], ["giant", 0.08], ["oak", 0.14], ["umbrella", 0.08], ["birch", 0.06]];          // đồi thưa
const pickSp = (list: [string, number][], u: number) => { let a = 0; for (const [k, w] of list) { a += w; if (u < a) return k; } return list[list.length - 1][0]; };
const TG = new Map<number, [number, number, number][]>();   // lưới các cây đã trồng (ô 8 m) để tán rộng không đè nhau
const tgKey = (cx: number, cz: number) => (cx + 200) * 1000 + cz + 200;
const treeFree = (x: number, z: number, r: number) => {
  const gx = Math.floor(x / 8), gz = Math.floor(z / 8);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = TG.get(tgKey(gx + i, gz + j)); if (l) for (const p of l) if (Math.hypot(p[0] - x, p[1] - z) < (r + p[2]) * 0.6) return false; }
  return true;
};
function palm(x: number, z: number, h: number) {   // dừa trên bãi cát
  const th = 5 + ((hash(x, z, 2) * 3) | 0), lx = (hash(x, z, 3) - 0.5) * 0.36, lz = (hash(x, z, 4) - 0.5) * 0.36;
  beginTree(); let px = x, pz = z;
  for (let i = 0; i < th; i++) { px = x + lx * i; pz = z + lz * i; tbox(false, px, h + i + 0.5, pz, 0.55 - i * 0.02, 1, 0.55 - i * 0.02, i % 2 ? 0x93693a : 0x84592f, 0.05); }
  const ty = h + th + 0.2, leaf = [0x2f9e4f, 0x3fb85a, 0x2a8f45][(hash(x, z, 6) * 3) | 0];
  tbox(true, px, ty + 0.3, pz, 1, 1, 1, leaf, 0.1);
  for (let a = 0; a < 8; a++) {
    const dx = Math.round(Math.cos((a * Math.PI) / 4)), dz = Math.round(Math.sin((a * Math.PI) / 4));
    for (let s = 1; s <= 3; s++) tbox(true, px + dx * s * 0.85, ty + 0.5 - s * s * 0.12, pz + dz * s * 0.85, dx ? 1 : 0.55, 0.16, dz ? 1 : 0.55, leaf, 0.1);
  }
  WALLS.push([x, z, 0.8, 0.8]); TRUNKS.push([x, z, 0.35, h + th]); CANOPIES.push([x, z, 2.9, 1.5, h + th - 0.4, h + th + 1.1, 2]);
  endTree(x, z, h, h + th + 1, 0.55, WALLS[WALLS.length - 1], TRUNKS[TRUNKS.length - 1], CANOPIES[CANOPIES.length - 1]);
}
let trees = 0;
const BLD = WALLS.slice();                                                    // chỉ công trình (cây cách nhau ≥2m nên không cần so với cây khác)
/** Chọn loài theo vùng (chủ yếu tuyết tùng Liban), rút xuống loài nhỏ hơn nếu chỗ chật; trả về true nếu đã trồng. */
function plantTree(cx: number, cz: number, h: number, f: number, u: number) {
  const list = h > 16 ? W_HI : f > 0.56 ? W_FOREST : W_OPEN, want = pickSp(list, u), v = hash(cx, cz, 33);
  for (let i = ORDER.indexOf(want); i < ORDER.length; i++) {
    const sp = SPECIES[ORDER[i]], r = sp.r;
    if (!treeFree(cx, cz, r) || !padFree(cx, cz, r * 0.5 + 0.5) || BLD.some(([wx, wz, w, d]) => Math.abs(cx - wx) < w / 2 + r * 0.55 + 0.8 && Math.abs(cz - wz) < d / 2 + r * 0.55 + 0.8)) continue;
    sp.make(cx, cz, h, v);
    const key = tgKey(Math.floor(cx / 8), Math.floor(cz / 8)); (TG.get(key) ?? TG.set(key, []).get(key)!).push([cx, cz, r]);
    return true;
  }
  return false;
}
for (let ix = -NG + 2; ix < NG - 2; ix++) for (let iz = -NG + 2; iz < NG - 2; iz++) {
  const h = H(ix, iz); if (h < 0) continue;
  const cx = ix + 0.5, cz = iz + 0.5, k = kindAt(ix, iz), s = slopeAt(ix, iz), q = hash(ix, iz, 13), r = hash(ix, iz, 11);
  if (s > 1 || !padFree(cx, cz, 1.8) || sanctClear(cx, cz)) continue;
  const f = forestK(cx, cz);
  if (k === "sand") { if (h <= 2 && r < 0.012 && limit(cx, cz) - dist6(cx, cz) > 3 && walkable(cx, cz)) { palm(cx, cz, h); trees++; } continue; }
  if (k !== "grass") continue;
  if ((ix & 1) === 0 && (iz & 1) === 0) {                                        // tối đa 1 cây / ô 2×2 → cách nhau ≥ 2m
    const dens = h > 27 ? 0 : h > 17 ? (f > 0.5 ? 0.5 : 0.2) : f > 0.56 ? 0.42 : f > 0.5 ? 0.12 : 0.012;
    if (r < dens && plantTree(cx, cz, h, f, hash(ix, iz, 31))) { trees++; continue; }
  }
  if (s > 0) continue;
  // tầng thấp: cỏ cao, hoa, dương xỉ, đá lẻ
  const e = hash(ix, iz, 17);
  if (e < 0.06) for (let i = 0; i < 3; i++) D.box(cx + (i - 1) * 0.25, h + 0.22, cz + (hash(ix, iz, i) - 0.5) * 0.4, 0.14, 0.45, 0.14, [0x3f9a4a, 0x4fb35a, 0x2f8a40][i], 0.1);
  else if (e < 0.085 && f < 0.56) { const c = [0xffffff, 0xffd24d, 0xff7aa8, 0x9fd8ff][(hash(ix, iz, 4) * 4) | 0]; D.box(cx, h + 0.25, cz, 0.12, 0.5, 0.12, 0x3f9a4a); D.box(cx, h + 0.58, cz, 0.38, 0.22, 0.38, c, 0.05); }
  else if (e < 0.1 && f >= 0.5) for (let i = 0; i < 5; i++) { const a = i * 1.26; D.box(cx + Math.cos(a) * 0.45, h + 0.4 - (i % 2) * 0.1, cz + Math.sin(a) * 0.45, 0.9, 0.1, 0.35, 0x2f9e4f, 0.1); }
  else if (e < 0.108) { D.box(cx, h + 0.3, cz, 0.9, 0.6, 0.8, 0x8f8f8f, 0.1); D.box(cx + 0.2, h + 0.75, cz, 0.5, 0.4, 0.5, 0x9a9a9a, 0.1); }
}
void trees;

/* ── Đảo nhỏ & cột đá ngoài khơi ── */
function islet(cx: number, cz: number, r: number, palms = true) {
  for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
    const dd = Math.hypot(dx, dz); if (dd > r) continue;
    const top = Math.round(1.6 - (dd / r) * 4.6 + (hash(cx + dx, cz + dz) - 0.5) * 1.2); if (top < -2) continue;
    for (let y = top; y > Math.max(-3, top - 4); y--) D.cube(cx + dx, y - 0.5, cz + dz, y > 0 ? (top >= 1 && y === top ? 0x5fbf58 : 0xe9d79e) : y > -1 ? 0xe3d29a : 0xc9bb88, 0.06);
    if (palms && r >= 4 && top >= 1 && hash(cx + dx, cz + dz, 9) < 0.13) palm2(cx + dx, cz + dz, top);
  }
}
function palm2(x: number, z: number, h: number) { // dừa không va chạm (trên đảo xa)
  const th = 4 + ((hash(x, z, 2) * 2) | 0); beginTree();
  for (let i = 0; i < th; i++) tbox(false, x, h + i + 0.5, z, 0.5, 1, 0.5, 0x8a5e32, 0.05);
  for (let a = 0; a < 8; a++) { const dx = Math.round(Math.cos((a * Math.PI) / 4)), dz = Math.round(Math.sin((a * Math.PI) / 4)); for (let s = 1; s <= 2; s++) tbox(true, x + dx * s * 0.9, h + th + 0.4 - s * s * 0.15, z + dz * s * 0.9, dx ? 1 : 0.55, 0.16, dz ? 1 : 0.55, 0x34a850, 0.1); }
  endTree(x, z, h, h + th + 1, 0.5);
}
for (const [x, z, r] of [[-250, -190, 6], [210, -250, 5], [262, 60, 7], [-272, 108, 4], [92, 262, 6], [-146, 252, 4], [304, -82, 3], [-20, -296, 5], [-296, -34, 5], [190, 226, 4], [-230, 220, 6], [250, 170, 5]] as [number, number, number][]) islet(Math.round(x * SC), Math.round(z * SC), r);
for (const [x, z] of [[250, -120], [-240, 126], [180, 180], [-220, -140]].map(([x, z]) => [Math.round(x * SC), Math.round(z * SC)]) as [number, number][]) for (let i = 0; i < 7; i++) {   // cột đá giữa biển
  const w = 3 - i * 0.3; D.box(x + (i % 2) * 0.2, -3 + i + 0.5, z, w, 1, w * 0.85, i % 2 ? 0x8f8c87 : 0x7e7b76, 0.08);
}

/* ── Biển: mặt nước gợn sóng, sắc khác nhau 4 hướng (B xanh ngọc · Đ xanh dương · N lục bảo · T chàm) ── */
const waterMat = new THREE.MeshStandardMaterial({ color: 0x2aa6c8, transparent: true, opacity: 0.8, roughness: 0.22, metalness: 0.05, depthWrite: false });
const wu = { uT: { value: 0 }, uBT: { value: -1 }, uBC: { value: new THREE.Vector2() }, uBoil: { value: 0 }, uShock: { value: 110 } };   // uBT = giây kể từ vụ nổ (-1 = không có) · uBC = tâm nổ (x,z) · uBoil = độ sủi bọt quanh đảo đang chìm
waterMat.onBeforeCompile = (s) => {
  s.uniforms.uT = wu.uT; s.uniforms.uBT = wu.uBT; s.uniforms.uBC = wu.uBC; s.uniforms.uBoil = wu.uBoil; s.uniforms.uShock = wu.uShock;
  s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uT, uBT, uBoil, uShock;\nuniform vec2 uBC;\nvarying vec3 vW;\nvarying float vFoam;")
    .replace("#include <begin_vertex>", `vec3 transformed = position;
      vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
      transformed.z += sin(wp.x * .35 + uT * 1.3) * .07 + sin(wp.z * .5 + uT * 1.7) * .06 + sin((wp.x + wp.z) * .2 + uT * .8) * .09;
      vFoam = 0.;
      if (uBT > 0.) {   // SÓNG XUNG KÍCH: đỉnh sóng lan ra từ tâm nổ + chuỗi sóng dư tắt dần phía sau + nước sủi quanh đảo đang chìm
        float bd = length(wp.xz - uBC), k = bd - uBT * uShock;
        float env = 70. / (70. + bd * .35) * exp(-uBT * .05);
        float crest = exp(-k * k / (2. * 26. * 26.));
        float tail = k < 0. ? sin(k * .085) * exp(k / 170.) * .45 : 0.;
        float lead = k > 0. ? exp(-k / 25.) * .3 : 0.;
        transformed.z += (crest * 11. + tail * 7. - lead * 1.5) * env * smoothstep(0., 1.2, uBT);
        float isl = smoothstep(430., 150., length(wp.xz));
        transformed.z += uBoil * isl * (sin(wp.x * .21 + uT * 3.1) * sin(wp.z * .27 - uT * 2.6) * 1.3 + sin((wp.x - wp.z) * .6 + uT * 5.) * .35);
        vFoam = clamp(crest * 1.15 * env * 1.6 + uBoil * isl * (.35 + .5 * sin(wp.x * .5 + wp.z * .43 + uT * 2.)), 0., 1.);
      }
      vW = wp;`);
  s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uT;\nvarying vec3 vW;\nvarying float vFoam;")
    .replace("#include <color_fragment>", `#include <color_fragment>
      vec2 q = vW.xz; float ax = abs(q.x), az = abs(q.y);
      vec3 cN = vec3(.08,.62,.66), cE = vec3(.07,.30,.80), cS = vec3(.10,.56,.42), cW = vec3(.20,.24,.66);
      vec3 cx = q.x > 0. ? cE : cW; vec3 cz = q.y < 0. ? cN : cS;
      vec3 c = mix(cz, cx, smoothstep(-24., 24., ax - az));
      float dd = pow(pow(ax, 6.) + pow(az, 6.), 1. / 6.);
      c = mix(vec3(.25,.78,.72), c, smoothstep(${(ISLE * 0.99).toFixed(1)}, ${(ISLE * 1.72).toFixed(1)}, dd));
      float hiK = smoothstep(40., 160., cameraPosition.y) * smoothstep(200., 900., length(vW - cameraPosition));   // nhìn từ trên cao (nhảy dù): vùng nước nông vuông + 4 mảng màu hoà thành 1 màu biển sâu → không còn tấm/vệt sáng lộ hình
      c = mix(c, vec3(.07,.34,.62), hiK * .9);
      c += step(.987, sin(vW.x * 2.9 + uT * 1.8) * sin(vW.z * 3.3 - uT * 1.4)) * .3;
      c = mix(c, vec3(.93, .97, 1.), vFoam * .9);
      diffuseColor.rgb = c;`);
};
/* Tấm nước 1700×1700 m đi theo camera. Sóng chỉ cao ±0,1 m, bước sóng 12–31 m nên KHÔNG cần lưới 4 m ở xa: 3 vành lưới 4 m (±96 m) · 8 m (±288 m) · 16 m (±864 m) — ~35 nghìn tam giác thay vì 361 nghìn,
 * đỉnh vẫn nằm trên bội số của 16 m trong hệ thế giới (tâm nhích theo 16 m) nên sóng không trượt. Pháp tuyến phẳng như cũ → ánh sáng/màu không đổi. */
function ringWater(): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [];
  const grid = (half: number, cell: number, inner: number) => {
    const n = Math.round((half * 2) / cell);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const x0 = -half + i * cell, y0 = -half + j * cell, x1 = x0 + cell, y1 = y0 + cell;
      if (x0 >= -inner && x1 <= inner && y0 >= -inner && y1 <= inner) continue;                 // đã có vành mịn hơn phủ
      const v = pos.length / 3; pos.push(x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y1, 0); idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
    }
  };
  grid(96, 4, 0); grid(288, 8, 96); grid(864, 16, 288); grid(3456, 64, 864);   // vành ngoài to hơn tầm nhìn (cả lúc nhảy dù từ 650 m): thấy biển trải tới chân trời, không còn mép tấm nước
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(Array.from({ length: pos.length / 3 * 2 }, () => 0), 2)); g.setIndex(idx); return g;
}
const WSEG = 16, water = new THREE.Mesh(ringWater(), waterMat);   // tấm nước đi theo camera (nhích theo bội số 16 m để sóng không trượt) → đảo to bao nhiêu cũng phủ kín tầm nhìn
water.rotation.x = -Math.PI / 2; water.position.y = WATER_Y; water.frustumCulled = false; water.renderOrder = 1; scene.add(water);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(24000, 24000), new THREE.MeshBasicMaterial({ color: 0x0b3560 }));
floor.rotation.x = -Math.PI / 2; floor.position.y = -3.02; scene.add(floor);
/** Cảnh bom (knightbomb.ts): tấm nước + uniform sóng xung kích + đáy biển (hạ sâu khi đảo chìm). */
export const SEA = { water, waterMat, wu, floor };
const foamMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false });
const pondMat = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.78, roughness: 0.2, depthWrite: false });

/* Mặt đất (~420 nghìn khối): chỉ dựng các MẶT nhìn thấy (merge.ts) — hình ảnh y hệt, GPU nhẹ hơn ~4–5 lần */
const tMerged = mergeAlignedBatches(T.batches(), false, true, true);
for (const b of tMerged.leftover) { const m = b.build(false, true); m.frustumCulled = true; scene.add(m); }
for (const b of T.batches()) if (!tMerged.leftover.includes(b)) { b.d = []; b.count = 0; }   // dữ liệu khối đất đã nằm trong mesh → giải phóng ~30 MB
scene.add(tMerged.group, D.build(true, true), EM.build(), FOAM.build(false, false, foamMat), WB.build(false, false, pondMat));
/* ───────────── HỐ NỔ LỰU ĐẠN ─────────────
 * Khoét thật xuống nền đất: (1) hạ độ cao logic H (đi vào hố được, đạn/lựu đạn/bước chân theo đúng mặt hố),
 * (2) ẩn các MẶT của khối đất cũ trong mesh gộp (sửa trực tiếp vị trí đỉnh, không dựng lại), (3) dựng một mesh "lòng hố" bằng khối đất cháy sẫm:
 * đáy + vách bậc thang (cùng vật liệu pixel-texture), (4) dọn cỏ/hoa/đá nhỏ nằm trong ô bị khoét. Hố giữ lại tới hết ván (tối đa 60 hố). */
const craterCells = new Map<number, number>();        // khoá ô → độ cao GỐC trước khi khoét
const ck = (ix: number, iz: number) => (ix + 2048) * 4096 + iz + 2048;
let craterMesh: THREE.Mesh | null = null, craterN = 0;
const ZERO_M = new THREE.Matrix4().makeScale(0, 0, 0);
const BOWL_FLOOR = [[0x1e1812, 0x251c14, 0x2b2118], [0x33281c, 0x3a2d1f, 0x42342a]], BOWL_WALL = [0x4a3623, 0x3f2e1e, 0x54402b, 0x35271a];
const bowlMat = (tMerged.group.children[0] as THREE.Mesh | undefined)?.material as THREE.Material | undefined;
function rebuildBowl() {
  if (!bowlMat) return;
  const pos: number[] = [], nor: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [], c = new THREE.Color();
  const seg = (d: number, x0: number, y0: number, z0: number, hgt: number, hex: number, seed: number) => {
    const [dx, dy, dz, cr] = DIRS[d], v0 = pos.length / 3, j = 1 + (hash(x0 * 3.1, y0 * 1.7 + seed, z0 * 2.3) - 0.5) * 0.14, ext = [1, hgt, 1];
    c.set(hex);
    for (let k = 0; k < 4; k++) { pos.push(x0 + cr[k][0] * ext[0], y0 + cr[k][1] * ext[1], z0 + cr[k][2] * ext[2]); nor.push(dx, dy, dz); col.push(Math.min(1, c.r * j), Math.min(1, c.g * j), Math.min(1, c.b * j)); uv.push(UVS[k][0], UVS[k][1]); }
    idx.push(v0, v0 + 1, v0 + 2, v0, v0 + 2, v0 + 3);
  };
  const face = (d: number, x0: number, y0: number, z0: number, hgt: number, hex: number, seed: number) => {   // vách cao: cắt từng khối 1 m để hoạ tiết pixel không bị kéo dãn
    for (let y = 0; y < hgt - 1e-4; y++) seg(d, x0, y0 + y, z0, Math.min(1, hgt - y), hex, seed + y);
  };
  for (const [k, h0] of craterCells) {
    const iz = (k % 4096) - 2048, ix = Math.floor(k / 4096) - 2048, h1 = H(ix, iz), deep = h0 - h1 >= 2 ? 0 : 1, fl = BOWL_FLOOR[deep];
    face(2, ix, h1 - 1, iz, 1, fl[(hash(ix, iz, 5) * 3) | 0], 1);                                                                   // đáy (mặt trên khối đã hạ)
    for (const d of [0, 1, 4, 5]) {
      const nx = ix + DIRS[d][0], nz = iz + DIRS[d][2], hn = H(nx, nz), inC = craterCells.has(ck(nx, nz));
      if (h1 > hn) face(d, ix, Math.max(hn, h1 - 6), iz, Math.min(6, h1 - hn), BOWL_WALL[(hash(ix + d, iz, 9) * 4) | 0], 2 + d);   // vách của chính ô hố (hàng xóm thấp hơn)
      else if (h1 < hn && !inC) { const top = Math.min(hn, h0); face(d ^ 1, nx, h1, nz, top - h1, BOWL_WALL[(hash(nx, nz + d, 9) * 4) | 0], 8 + d); }   // vách mép hố (phần đất cũ bị lộ ra)
    }
  }
  if (craterMesh) { scene.remove(craterMesh); craterMesh.geometry.dispose(); craterMesh = null; }
  if (!idx.length) return;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeBoundingSphere();
  craterMesh = new THREE.Mesh(g, bowlMat); craterMesh.receiveShadow = true; craterMesh.frustumCulled = false; scene.add(craterMesh);
}
/** Khoét hố tại điểm nổ p (bán kính R mét). Trả true nếu đã khoét (nổ sát mặt đất liền, ngoài khu công trình). */
export function digCrater(p: THREE.Vector3, R = 2.9): boolean {
  if (craterN >= 60 || p.y - groundAt(p.x, p.z) > 3.2) return false;
  // nổ ở đất tự nhiên → hố đầy đủ (sâu tới 2 khối/quả); nổ ở vành ngoài mặt bằng công trình (trại, trạm, nhà…) → HỐ NÔNG: nhỏ hơn, sâu đúng 1 khối
  const full = diggable(p.x, p.z), shallow = !full && diggableShallow(p.x, p.z);
  if (!full && !shallow) return false;
  if (shallow) R = Math.min(R, 2.3);
  const okCell = shallow ? diggableShallow : diggable;
  const fresh = new Map<number, number>(), cx = Math.floor(p.x), cz = Math.floor(p.z), W = Math.ceil(R) + 2;
  for (let ix = cx - W; ix <= cx + W; ix++) for (let iz = cz - W; iz <= cz + W; iz++) {
    const x = ix + 0.5, z = iz + 0.5, d = Math.hypot(x - p.x, z - p.z);
    if (d > R * (0.82 + 0.34 * hash(ix, iz, 77)) || !okCell(x, z)) continue;                    // viền hố lởm chởm, không tròn đều
    const k = ck(ix, iz), h = H(ix, iz), h0 = craterCells.get(k) ?? h;
    let nh = Math.max(0, h - (shallow ? 1 : d < R * 0.43 ? 2 : 1)); const cap = shallow ? 1 : 4; if (h0 - nh > cap) nh = h0 - cap;                  // đáy sâu nhất 2 khối mỗi quả, tổng ≤ 4 khối
    if (nh >= h) continue;
    if (treesNear(x, z, 1.6).some((t) => Math.hypot(t.x - x, t.z - z) < t.tw * 0.5 + 0.9)) continue;   // không khoét dưới gốc cây (cây sẽ lơ lửng)
    fresh.set(k, h0);
    setH(ix, iz, nh);
  }
  if (!fresh.size) return false;
  const newKeys = new Set<number>();
  for (const [k, h0] of fresh) if (!craterCells.has(k)) { craterCells.set(k, h0); newKeys.add(k); }
  if (newKeys.size) {
    // ẩn mọi mặt của khối đất cũ thuộc các ô vừa bị khoét (thu 4 đỉnh về 1 điểm → tam giác suy biến)
    const x0 = cx - W, x1 = cx + W + 1, z0 = cz - W, z1 = cz + W + 1;
    for (const m of tMerged.group.children as THREE.Mesh[]) {
      const g = m.geometry, bs = g.boundingSphere; if (!bs || Math.hypot(bs.center.x - cx, bs.center.z - cz) > bs.radius + W + 2) continue;
      const P = g.attributes.position.array as Int16Array, Nn = g.attributes.normal.array as Int8Array; let dirty = false;
      for (let o = 0; o < P.length; o += 12) {
        const ax = (P[o] + P[o + 3] + P[o + 6] + P[o + 9]) / 4, az = (P[o + 2] + P[o + 5] + P[o + 8] + P[o + 11]) / 4;
        if (ax < x0 - 1 || ax > x1 + 1 || az < z0 - 1 || az > z1 + 1) continue;
        let ix: number, iz: number;
        if (Nn[o + 1] > 0) { ix = Math.floor(ax); iz = Math.floor(az); }
        else if (Nn[o]) { ix = Math.floor(ax - Math.sign(Nn[o]) * 0.5); iz = Math.floor(az); }
        else if (Nn[o + 2]) { ix = Math.floor(ax); iz = Math.floor(az - Math.sign(Nn[o + 2]) * 0.5); }
        else continue;
        if (!newKeys.has(ck(ix, iz))) continue;
        for (let q = 1; q < 4; q++) { P[o + q * 3] = P[o]; P[o + q * 3 + 1] = P[o + 1]; P[o + q * 3 + 2] = P[o + 2]; }
        dirty = true;
      }
      if (dirty) g.attributes.position.needsUpdate = true;
    }
    // dọn cỏ / hoa / dương xỉ / đá nhỏ trong ô bị khoét
    const seen = new Set<VoxelBatch>();
    for (const [qx, qz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) {
      const b = D.at(qx, qz); if (!b || seen.has(b) || !b.mesh) continue; seen.add(b);
      for (let i = 0; i < b.count; i++) {
        const o = i * 9, d = b.d, k = ck(Math.floor(d[o]), Math.floor(d[o + 2])), h0 = craterCells.get(k);
        if (h0 === undefined || !newKeys.has(k) || d[o + 1] < h0 - 0.3 || d[o + 1] > h0 + 1.8 || Math.max(d[o + 3], d[o + 5]) > 1.2 || d[o + 4] > 1.2) continue;
        b.mesh.setMatrixAt(i, ZERO_M); b.mesh.instanceMatrix.addUpdateRange(i * 16, 16); b.mesh.instanceMatrix.needsUpdate = true;
      }
    }
  }
  craterN++; rebuildBowl();
  return true;
}

const floorMat = floor.material as THREE.MeshBasicMaterial, FLOOR0 = floorMat.color.clone(), FOAM0 = foamMat.color.clone();   // màu gốc ban ngày của vật liệu không ăn đèn

/* ── Mây: nay là mây procedural trong shader bầu trời (scene.ts), không còn khối hộp ── */

/* ── Hải âu: bay vòng quanh cả đảo, cao hơn đỉnh núi ── */
const birds: { g: THREE.Group; wl: THREE.Mesh; wr: THREE.Mesh; r: number; sp: number; ph: number; h: number }[] = [];
for (let i = 0; i < 28; i++) {
  const g = new THREE.Group(), body = new THREE.MeshLambertMaterial({ color: i % 3 ? 0xffffff : 0xdfe6ee });
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.3, 0.7), body), wl = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.4), body), wr = wl.clone();
  wl.position.x = -0.6; wr.position.x = 0.6; g.add(b, wl, wr); scene.add(g);
  birds.push({ g, wl, wr, r: 60 + hash(i, 1) * 260 * SC, sp: (0.04 + hash(i, 2) * 0.05) / SC, ph: hash(i, 3) * 6.28, h: 50 + hash(i, 4) * 50 });
}
/* ── Cua đỏ bò ngang trên bãi cát phía Nam ── */
const crabs: { g: THREE.Group; x: number; z: number; tx: number; tz: number; t: number; c: number }[] = [];
const beachOK = (x: number, z: number) => walkable(x, z) && groundAt(x, z) <= 2 && groundAt(x, z) >= 0;
for (let i = 0, made = 0; i < 80 && made < 9; i++) {
  const a = Math.PI / 2 + (hash(i, 8) - 0.5) * 1.1, ux = Math.cos(a), uz = Math.sin(a);
  let x = 0, z = 0, ok = false;
  for (let r = ISLE * 1.25 + 60; r > 40; r -= 0.5) { x = ux * r; z = uz * r; if (H(Math.floor(x), Math.floor(z)) >= 0) { x = ux * (r - 2.5); z = uz * (r - 2.5); ok = beachOK(x, z); break; } }
  if (!ok) continue; made++;
  const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: i % 3 ? 0xe2452f : 0xff7a3d, roughness: 0.7 });
  const add = (w: number, h: number, d: number, px: number, py: number, pz: number) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(px, py, pz); o.castShadow = true; g.add(o); };
  add(0.7, 0.28, 0.5, 0, 0.2, 0); add(0.22, 0.2, 0.22, -0.5, 0.32, 0.3); add(0.22, 0.2, 0.22, 0.5, 0.32, 0.3); add(0.08, 0.14, 0.08, -0.15, 0.42, 0.2); add(0.08, 0.14, 0.08, 0.15, 0.42, 0.2);
  scene.add(g); crabs.push({ g, x, z, tx: x, tz: z, t: hash(i, 4) * 3, c: i });
}
/* ── Phấn hoa / bụi nắng bay lơ lửng trên mặt đất cả đảo ── */
const FN = 700, fp = new Float32Array(FN * 3), fg = new THREE.BufferGeometry(), fy = new Float32Array(FN);
for (let i = 0; i < FN; i++) { fp[i * 3] = (hash(i, 1) - 0.5) * 190; fp[i * 3 + 2] = (hash(i, 3) - 0.5) * 190; fy[i] = Math.max(0, groundAt(fp[i * 3], fp[i * 3 + 2])); fp[i * 3 + 1] = 0.5 + hash(i, 2) * 8; }
fg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(FN * 3), 3));
const flies = new THREE.Points(fg, new THREE.PointsMaterial({ color: 0xfff3a0, size: 0.26, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }));
flies.frustumCulled = false; scene.add(flies);
/* ── Đom đóm / phấn hoa quanh thánh địa (tầng đầu chỉ phủ ±95 m quanh trại; thánh địa ở xa hơn nên có bầy riêng, dùng chung vật liệu) ── */
const SFN = 600, sfp = new Float32Array(SFN * 3), sfy = new Float32Array(SFN), sfg = new THREE.BufferGeometry();
for (let i = 0; i < SFN; i++) { const x = PREC.x0 - 30 + hash(i, 11) * (PREC.x1 - PREC.x0 + 60), z = PREC.z0 - 30 + hash(i, 13) * (PREC.z1 - PREC.z0 + 60); sfp[i * 3] = x; sfp[i * 3 + 2] = z; sfy[i] = Math.max(0, groundAt(x, z)); sfp[i * 3 + 1] = 0.5 + hash(i, 12) * 8; }
sfg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(SFN * 3), 3));
const sFlies = new THREE.Points(sfg, flies.material); sFlies.frustumCulled = false; scene.add(sFlies);

export function updateTerrain(t: number, dt: number) {
  if (!CINE.active) sky.position.set(camera.position.x, 0, camera.position.z);   // đảo rộng: bầu trời đi theo người chơi (mặt trời / trăng / sao do daycycle.ts đặt)
  if (!CINE.active) {   // vật liệu KHÔNG ăn đèn: nhân màu theo giờ để ban đêm mây / đáy biển / bọt sóng không trắng sáng như ban ngày
    floorMat.color.copy(FLOOR0).multiply(DAY.tint); foamMat.color.copy(FOAM0).multiply(DAY.tint);
    const fm = flies.material as THREE.PointsMaterial; fm.opacity = 0.85 + 0.1 * DAY.night; fm.size = 0.26 + 0.1 * DAY.night;   // phấn hoa ban ngày → đom đóm phát sáng ban đêm
  }
  water.position.x = Math.round(camera.position.x / WSEG) * WSEG; water.position.z = Math.round(camera.position.z / WSEG) * WSEG;
  wu.uT.value = t; { const hk = Math.min(1, Math.max(0, (camera.position.y - 120) / 160)); foamMat.opacity = (0.45 + 0.2 * Math.sin(t * 1.5)) * (1 - hk); foamMat.visible = hk < 1; }
  { const wk = Math.min(1, Math.max(0, (camera.position.y - 110) / 80)); waterMat.opacity = 0.8 * (1 - wk); water.visible = wk < 1; }   // nhảy dù / nhìn từ rất cao (> 110 m, cao hơn đỉnh núi 76 m): bỏ hẳn tấm nước trong suốt khổng lồ — chỉ còn đáy cát nông → xanh thẫm của đáy biển; xuống dưới 110 m nước hiện lại dần   // bọt sóng viền bờ: nhìn từ trên cao thì thành các vệt trắng trong suốt khó chịu → mờ dần khi camera > 120 m
  EM.update(t);
  for (const b of birds) {
    const a = t * b.sp + b.ph, x = Math.cos(a) * b.r, z = Math.sin(a) * b.r;
    b.g.position.set(x, b.h + Math.sin(t * 0.7 + b.ph) * 1.5, z); b.g.rotation.y = -a;
    const f = Math.sin(t * 9 + b.ph) * 0.7; b.wl.rotation.z = f; b.wr.rotation.z = -f;
  }
  for (const s of crabs) {
    s.t -= dt;
    if (s.t <= 0) { s.t = 1 + hash(s.c, Math.floor(t)) * 2.5; const a = hash(s.c, Math.floor(t * 3)) * 6.28; s.tx = s.x + Math.cos(a) * 2.5; s.tz = s.z + Math.sin(a) * 2.5; if (!beachOK(s.tx, s.tz)) { s.tx = s.x; s.tz = s.z; } }
    const dx = s.tx - s.x, dz = s.tz - s.z; s.x += dx * Math.min(1, dt * 1.6); s.z += dz * Math.min(1, dt * 1.6);
    s.g.position.set(s.x, groundAt(s.x, s.z) + Math.abs(Math.sin(t * 10 + s.c)) * 0.04, s.z); if (Math.hypot(dx, dz) > 0.05) s.g.rotation.y = Math.atan2(dx, dz) + Math.PI / 2;
  }
  const p = fg.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < FN; i++) { p.setXYZ(i, fp[i * 3] + Math.sin(t * 0.3 + i * 1.7) * 1.2, fy[i] + 0.8 + (fp[i * 3 + 1] + Math.sin(t * 0.6 + i) * 0.8) % 9, fp[i * 3 + 2]); }
  p.needsUpdate = true;
  const q = sfg.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < SFN; i++) { q.setXYZ(i, sfp[i * 3] + Math.sin(t * 0.3 + i * 1.7) * 1.2, sfy[i] + 0.8 + (sfp[i * 3 + 1] + Math.sin(t * 0.6 + i) * 0.8) % 9, sfp[i * 3 + 2]); }
  q.needsUpdate = true;
}