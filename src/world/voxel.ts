import * as THREE from "three";
import { hash } from "./noise";
import { addStaticBox } from "./shootable";

export { hash, vnoise, fbm, fbm4, smooth, lerp } from "./noise";

/** Texture "pixel" 8x8 (nhiễu xám nhẹ, NearestFilter) -> mọi khối trông như block pixel-art. */
let _tex: THREE.CanvasTexture | null = null;
export function pixelTexture() {
  if (_tex) return _tex;
  const c = document.createElement("canvas"); c.width = c.height = 8;
  const g = c.getContext("2d")!;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    let v = 218 + Math.floor(hash(x, y, 3) * 37);
    if (x === 0 || y === 0) v -= 18; // viền tối nhẹ -> thấy rõ từng khối
    g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, 1, 1);
  }
  _tex = new THREE.CanvasTexture(c);
  _tex.magFilter = THREE.NearestFilter; _tex.minFilter = THREE.NearestMipmapLinearFilter; _tex.colorSpace = THREE.SRGBColorSpace;
  return _tex;
}
export const voxMat = (color = 0xffffff, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ map: pixelTexture(), color, roughness: 0.92, metalness: 0, ...extra });
const unit = new THREE.BoxGeometry(1, 1, 1);

export interface Pose { q: THREE.Quaternion; u: THREE.Vector3; w: number; len: number }
const UP = new THREE.Vector3(0, 1, 0), Q_ID = new THREE.Quaternion(), BP = new THREE.Vector3(), BS = new THREE.Vector3();
/** Ma trận vẽ khối i. g = [tâm, nửa kích thước] hiện tại (đã co do rụng lá / bị cắt ngang). Khối xoay bị cắt thì ngắn lại dọc theo trục. */
export function boxMatrix(b: { d: number[]; pose?: Map<number, Pose> }, i: number, g: number[], M: THREE.Matrix4) {
  const p = b.pose?.get(i);
  if (!p) return M.compose(BP.set(g[0], g[1], g[2]), Q_ID, BS.set(g[3] * 2, g[4] * 2, g[5] * 2));
  const o = i * 9, d = b.d, f = Math.min(1, (g[4] * 2) / d[o + 4]), cut = (p.len * (1 - f)) / 2;   // f < 1: phần trên điểm gãy đã mất
  BP.set(d[o], d[o + 1], d[o + 2]).addScaledVector(p.u, -cut);
  return M.compose(BP, p.q, BS.set(p.w, p.len * f, p.w));
}

/** Gom hàng nghìn khối thành 1 InstancedMesh (1 draw call). box(x,y,z) = TÂM khối. */
export class VoxelBatch {
  /** 9 số / khối: x, y, z, sx, sy, sz, r, g, b. Công khai để shootable.ts / debris.ts đọc hình học khi đạn trúng. */
  d: number[] = [];
  count = 0;
  /** Khối xoay (đoạn thân / cành cong): d[] giữ hộp bao để va chạm, pose giữ hướng + đường kính + chiều dài để vẽ. */
  pose = new Map<number, Pose>();
  /** InstancedMesh sau build() — để sửa từng khối lúc chạy (rụng lá, gãy cây). */
  mesh: THREE.InstancedMesh | null = null;
  /** shoot = true: mọi khối đủ dày được đăng ký làm vật cản trúng đạn (nhà, đá…). Cây của terrain.ts tự đăng ký riêng. */
  constructor(readonly shoot = false) {}
  /** Thêm 1 khối, trả về chỉ số của nó. */
  box(x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number, jitter = 0.07) {
    const c = new THREE.Color(color), j = 1 + (hash(x * 1.7, y * 2.3, z * 3.1) - 0.5) * 2 * jitter;
    this.d.push(x, y, z, sx, sy, sz, Math.min(1, c.r * j), Math.min(1, c.g * j), Math.min(1, c.b * j));
    if (this.shoot) addStaticBox(x, y, z, sx, sy, sz, color);
    return this.count++;
  }
  /** Đoạn trụ nghiêng từ a tới b, đường kính w. Trả về chỉ số khối. */
  seg(a: readonly number[], b: readonly number[], w: number, color: number, jitter = 0.07) {
    const u = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = u.length() || 1e-3; u.divideScalar(L);
    if (u.y < 0) u.negate();                                                  // đầu to luôn ở dưới
    const side = (k: number) => w * Math.sqrt(Math.max(0, 1 - k * k));
    const i = this.box((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, Math.abs(u.x) * L + side(u.x), Math.abs(u.y) * L + side(u.y), Math.abs(u.z) * L + side(u.z), color, jitter);
    this.pose.set(i, { q: new THREE.Quaternion().setFromUnitVectors(UP, u), u, w, len: L + w * 0.35 });
    return i;
  }
  cube(x: number, y: number, z: number, color: number, jitter = 0.07) { this.box(x, y, z, 1, 1, 1, color, jitter); }
  build(cast = true, receive = true, material: THREE.Material = voxMat()) {
    const m = new THREE.InstancedMesh(unit, material, Math.max(1, this.count)), M = new THREE.Matrix4(), col = new THREE.Color();
    for (let i = 0; i < this.count; i++) {
      const o = i * 9, d = this.d;
      boxMatrix(this, i, [d[o], d[o + 1], d[o + 2], d[o + 3] / 2, d[o + 4] / 2, d[o + 5] / 2], M);
      m.setMatrixAt(i, M); m.setColorAt(i, col.setRGB(d[o + 6], d[o + 7], d[o + 8]));
    }
    m.count = this.count; m.castShadow = cast; m.receiveShadow = receive; m.frustumCulled = false;
    this.mesh = m;
    return m;
  }
}

/* ── (VoxelBatch) dựng thành nhiều InstancedMesh theo ô không gian để được frustum culling (kể cả khi đổ bóng) ── */
export function buildChunked(src: VoxelBatch, cell: number, cast = true, receive = true, material: THREE.Material = voxMat()): THREE.Group {
  const parts = new Map<number, VoxelBatch>(), g = new THREE.Group(), d = src.d;
  for (let i = 0; i < src.count; i++) {
    const o = i * 9, k = (Math.floor(d[o] / cell) + 512) * 1024 + Math.floor(d[o + 2] / cell) + 512;
    let p = parts.get(k); if (!p) { p = new VoxelBatch(); parts.set(k, p); }
    for (let t = 0; t < 9; t++) p.d.push(d[o + t]); p.count++;
  }
  for (const p of parts.values()) { const m = p.build(cast, receive, material); m.frustumCulled = true; g.add(m); }
  return g;
}

/** Một khối của Glow — giữ lại tham chiếu để ẩn riêng từng khối (kính bị bắn vỡ). */
export interface GlowItem { x: number; y: number; z: number; s: number; c: THREE.Color; ph: number; sp: number; mn: number; idx?: number; dead?: boolean }
const ZERO_M = new THREE.Matrix4().makeScale(0, 0, 0);
/** Các khối phát sáng nhấp nháy (đèn LED, màn hình) — 1 InstancedMesh, đổi màu mỗi frame. */
export class Glow {
  private it: GlowItem[] = [];
  mesh!: THREE.InstancedMesh;
  add(x: number, y: number, z: number, s: number, color: number, speed = 0, phase = 0, min = 0.35): GlowItem { const o: GlowItem = { x, y, z, s, c: new THREE.Color(color), ph: phase, sp: speed, mn: min }; this.it.push(o); return o; }
  /** Ẩn hẳn một khối (thu về kích thước 0). Chỉ dùng được sau build(). */
  hide(g: GlowItem) {
    if (g.dead || g.idx === undefined || !this.mesh) return;
    g.dead = true; this.mesh.setMatrixAt(g.idx, ZERO_M); this.mesh.instanceMatrix.needsUpdate = true;
  }
  private anim = 0;                                                           // chỉ số bắt đầu của nhóm NHẤP NHÁY (đưa về cuối mảng) — kính tĩnh không cần cập nhật mỗi khung
  build() {
    this.it.sort((a, b) => (a.sp ? 1 : 0) - (b.sp ? 1 : 0));
    this.anim = this.it.findIndex((g) => g.sp);
    this.mesh = new THREE.InstancedMesh(unit, new THREE.MeshBasicMaterial({ toneMapped: false }), Math.max(1, this.it.length));
    const M = new THREE.Matrix4();
    this.it.forEach((g, i) => { g.idx = i; M.makeScale(g.s, g.s, g.s).setPosition(g.x, g.y, g.z); this.mesh.setMatrixAt(i, M); this.mesh.setColorAt(i, g.c); });
    this.mesh.count = this.it.length; this.mesh.frustumCulled = false; return this.mesh;
  }
  private tmp = new THREE.Color();
  update(t: number) {
    if (this.anim < 0 || !this.mesh) return;                                  // không có phần tử nhấp nháy
    const c = this.tmp, n = this.it.length;
    for (let i = this.anim; i < n; i++) {
      const g = this.it[i], k = g.sp ? g.mn + (1 - g.mn) * (0.5 + 0.5 * Math.sin(t * g.sp + g.ph)) : 1;
      this.mesh.setColorAt(i, c.copy(g.c).multiplyScalar(k));
    }
    const ic = this.mesh.instanceColor;
    if (ic) { ic.clearUpdateRanges(); ic.addUpdateRange(this.anim * 3, (n - this.anim) * 3); ic.needsUpdate = true; }
  }
}
