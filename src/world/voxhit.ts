import * as THREE from "three";

/**
 * Va chạm đạn với công trình voxel khổng lồ (nhà thờ, tượng hiệp sĩ) bằng DDA trên lưới voxel — chính xác tới từng khối, không cần raycast hàng trăm nghìn tam giác.
 * Mỗi VoxelTarget = 1 lưới đặc + phép biến đổi từ không gian vật thể (obj) sang toạ độ ô. Đăng ký bằng registerVoxelTarget(); combat.ts gọi voxelRay() cho mỗi viên đạn.
 */
export class VoxelTarget {
  private w2c = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private ready = false;
  /**
   * @param obj     vật thể 3D chứa lưới (ma trận thế giới phải đã đặt xong khi bắn)
   * @param nx,ny,nz kích thước lưới (ô)
   * @param has     ô (x,y,z) nguyên, đã nằm trong lưới, có đặc không
   * @param toCell  biến đổi từ toạ độ cục bộ của obj → toạ độ ô (1 đơn vị = 1 ô, gốc lưới = 0)
   * @param material  vật liệu để chọn kiểu vết đạn / tia lửa
   */
  constructor(readonly obj: THREE.Object3D, readonly nx: number, readonly ny: number, readonly nz: number, readonly has: (x: number, y: number, z: number) => boolean, readonly toCell: THREE.Matrix4, readonly material: "stone" | "metal" = "stone") {}

  private prep() {
    this.obj.updateMatrixWorld(true);
    this.w2c.copy(this.toCell).multiply(new THREE.Matrix4().copy(this.obj.matrixWorld).invert());
    this.obj.getWorldQuaternion(this.q);
    this.ready = true;
  }
  /** Điểm trúng đầu tiên của tia (o + d·t, d chuẩn hoá) trong [0, maxT]: trả t và ghi pháp tuyến thế giới vào n; không trúng → -1. */
  ray(o: THREE.Vector3, d: THREE.Vector3, maxT: number, n: THREE.Vector3): number {
    if (!this.ready) this.prep();
    const oc = _o.copy(o).applyMatrix4(this.w2c), dc = _d.copy(o).add(d).applyMatrix4(this.w2c).sub(oc);
    const ox = [oc.x, oc.y, oc.z], dd = [dc.x, dc.y, dc.z], dim = [this.nx, this.ny, this.nz];
    // giao tia với hộp bao của lưới
    let t0 = 0, t1 = maxT, entryAxis = -1, entrySign = 0;
    for (let a = 0; a < 3; a++) {
      if (Math.abs(dd[a]) < 1e-9) { if (ox[a] < 0 || ox[a] >= dim[a]) return -1; continue; }
      let ta = (0 - ox[a]) / dd[a], tb = (dim[a] - ox[a]) / dd[a], sg = -1;
      if (ta > tb) { const s = ta; ta = tb; tb = s; sg = 1; }
      if (ta > t0) { t0 = ta; entryAxis = a; entrySign = Math.sign(dd[a]); }
      if (tb < t1) t1 = tb;
      if (t0 > t1) return -1;
      void sg;
    }
    const e = 1e-6, p = [ox[0] + dd[0] * (t0 + e), ox[1] + dd[1] * (t0 + e), ox[2] + dd[2] * (t0 + e)];
    const c = [Math.floor(p[0]), Math.floor(p[1]), Math.floor(p[2])], step = [0, 0, 0], tMax = [0, 0, 0], tDel = [0, 0, 0];
    for (let a = 0; a < 3; a++) {
      c[a] = Math.max(0, Math.min(dim[a] - 1, c[a]));
      if (dd[a] > 0) { step[a] = 1; tDel[a] = 1 / dd[a]; tMax[a] = t0 + (c[a] + 1 - ox[a] - dd[a] * t0) / dd[a]; }
      else if (dd[a] < 0) { step[a] = -1; tDel[a] = -1 / dd[a]; tMax[a] = t0 + (c[a] - ox[a] - dd[a] * t0) / dd[a]; }
      else { tMax[a] = Infinity; tDel[a] = Infinity; }
    }
    let t = t0, ax = entryAxis, sg = entrySign;
    const lim = dim[0] + dim[1] + dim[2] + 8;
    for (let i = 0; i < lim; i++) {
      if (t > t1) return -1;
      if (this.has(c[0], c[1], c[2])) {
        if (ax < 0) return -1;                       // tia bắt đầu ngay trong khối đặc (không có mặt vào) → bỏ qua
        n.set(0, 0, 0).setComponent(ax, -sg).applyQuaternion(this.q);
        return t;
      }
      // sang ô kề theo trục có tMax nhỏ nhất
      const m = tMax[0] < tMax[1] ? (tMax[0] < tMax[2] ? 0 : 2) : (tMax[1] < tMax[2] ? 1 : 2);
      t = tMax[m]; tMax[m] += tDel[m]; c[m] += step[m]; ax = m; sg = step[m];
      if (c[m] < 0 || c[m] >= dim[m]) return -1;
    }
    return -1;
  }
}
const _o = new THREE.Vector3(), _d = new THREE.Vector3();

export const voxelTargets: VoxelTarget[] = [];
export const registerVoxelTarget = (t: VoxelTarget) => { voxelTargets.push(t); return t; };

/** Tia trúng khối voxel đầu tiên trong mọi mục tiêu đã đăng ký: { t, kind } (kind = nhãn vật liệu của mục tiêu) hoặc null. Pháp tuyến ghi vào n. */
const _n = new THREE.Vector3();
export function voxelRay(o: THREE.Vector3, d: THREE.Vector3, maxT: number, n: THREE.Vector3): { t: number; mat: "stone" | "metal" } | null {
  let best: { t: number; mat: "stone" | "metal" } | null = null;
  for (const tg of voxelTargets) {
    const t = tg.ray(o, d, best ? best.t : maxT, _n);
    if (t >= 0 && (!best || t < best.t)) { best = { t, mat: tg.material }; n.copy(_n); }
  }
  return best;
}
