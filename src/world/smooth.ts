import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Bộ dựng hình MỊN (smooth-shaded) cho đầu / ba lô / súng — thay cho khối voxel ở những chỗ cần đẹp như ảnh Roblox.
 * Cách dùng: tạo `new SB()`, `add(hình, màu, ma trận)` nhiều mảnh, cuối cùng `mesh(vật liệu)` → MỘT mesh duy nhất (màu theo đỉnh) → rẻ cho GPU.
 * Màu: số hex, hoặc hàm (x, y, z) → hex theo VỊ TRÍ ĐỈNH (đã nằm trong hệ toạ độ của nhóm cha) — dùng cho rằn ri, loang bẩn, gradient.
 */
export type ColF = (x: number, y: number, z: number) => number;

const _c = new THREE.Color();

/** Ma trận đặt mảnh: vị trí, xoay (rad, thứ tự XYZ), tỉ lệ. */
export function T(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
}

export class SB {
  private gs: THREE.BufferGeometry[] = [];
  /** Thêm một mảnh. `col` có thể là hàm theo vị trí đỉnh SAU khi đã đặt (m) — nên rằn ri liền mạch qua nhiều mảnh. */
  add(geo: THREE.BufferGeometry, col: number | ColF, m?: THREE.Matrix4) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (m) g.applyMatrix4(m);
    g.deleteAttribute("uv"); g.deleteAttribute("uv1");
    const p = g.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { _c.setHex(typeof col === "number" ? col : col(p.getX(i), p.getY(i), p.getZ(i))); c[i * 3] = _c.r; c[i * 3 + 1] = _c.g; c[i * 3 + 2] = _c.b; }
    g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal" && k !== "color") g.deleteAttribute(k);
    this.gs.push(g); return this;
  }
  get empty() { return this.gs.length === 0; }
  mesh(mat: THREE.Material, shadow = true) {
    const g = this.gs.length ? mergeGeometries(this.gs, false)! : new THREE.BufferGeometry();   // SB rỗng (vd. nước không có kính) → mesh trống, KHÔNG ném lỗi
    const m = new THREE.Mesh(g, mat); m.castShadow = shadow; m.receiveShadow = false; return m;
  }
}

/** Hộp bo tròn mịn (w,h,d, bán kính bo r). */
export const rbox = (w: number, h: number, d: number, r = Math.min(w, h, d) * 0.18, seg = 3) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, Math.min(w, h, d) / 2 - 1e-4));

/** Cylinder mịn nằm dọc trục z (nòng súng, ống kính…): bán kính r, dài d. */
export const cylZ = (r: number, d: number, seg = 20) => new THREE.CylinderGeometry(r, r, d, seg, 1).rotateX(Math.PI / 2);
/** Cylinder mịn dọc trục z, hai đầu bán kính khác nhau (r0 phía -z, r1 phía +z). */
export const coneZ = (r0: number, r1: number, d: number, seg = 20) => new THREE.CylinderGeometry(r1, r0, d, seg, 1).rotateX(Math.PI / 2);

/**
 * Siêu-elip-xoid: hình hộp bo tròn kiểu ĐẦU ROBLOX. Kích thước (w,h,d); nxz = độ "vuông" mặt cắt ngang (2 = tròn, lớn = vuông); ny = độ vuông theo chiều cao
 * (lớn = mặt trên / dưới phẳng, mép bo gọn). Trả geometry đã gộp đỉnh + pháp tuyến mịn.
 */
export function superRound(w: number, h: number, d: number, nxz: number, ny: number, ws = 80, hs = 56) {
  let g: THREE.BufferGeometry = new THREE.SphereGeometry(1, ws, hs); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const a = Math.pow(Math.pow(Math.abs(x), nxz) + Math.pow(Math.abs(z), nxz), ny / nxz), s = Math.pow(a + Math.pow(Math.abs(y), ny), 1 / ny) || 1;
    p.setXYZ(i, (x / s) * w / 2, (y / s) * h / 2, (z / s) * d / 2);
  }
  g.deleteAttribute("uv"); g.deleteAttribute("normal"); g = mergeVertices(g, 1e-4); g.computeVertexNormals(); return g;
}

/** Ống cong mịn đi qua các điểm (CatmullRom). */
export function tube(pts: THREE.Vector3[], r: number, seg = 48, radial = 8, tension = 0.5) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, "catmullrom", tension), seg, r, radial, false);
}

/** Dải băng phẳng mịn (dây đeo): đi qua các điểm, bề rộng `w` theo hướng `side` (vector), dày `t`. */
export function ribbon(pts: THREE.Vector3[], w: number, t: number, seg = 40, side = new THREE.Vector3(0, 1, 0)) {
  const cu = new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.5), P = cu.getPoints(seg), pos: number[] = [], idx: number[] = [];
  const sd = side.clone().normalize(), nrm = new THREE.Vector3();
  const rows: THREE.Vector3[][] = [];
  for (let i = 0; i <= seg; i++) {
    const tg = cu.getTangent(i / seg), n = nrm.crossVectors(tg, sd).normalize().clone().multiplyScalar(t / 2), s = sd.clone().multiplyScalar(w / 2);
    rows.push([P[i].clone().sub(s).add(n), P[i].clone().add(s).add(n), P[i].clone().add(s).sub(n), P[i].clone().sub(s).sub(n)]);
  }
  for (const r of rows) for (const v of r) pos.push(v.x, v.y, v.z);
  for (let i = 0; i < seg; i++) for (let k = 0; k < 4; k++) { const a = i * 4 + k, b = i * 4 + (k + 1) % 4, c = (i + 1) * 4 + k, d = (i + 1) * 4 + (k + 1) % 4; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

/** Hình dạng chữ nhật bo góc (cho khung kính, tem…), để ExtrudeGeometry. */
export function rrect(w: number, h: number, r: number) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s;
}
/** Khối đùn từ hình 2D (độ dày depth, bo mép bevel), căn giữa theo trục z. */
export function extrude(shape: THREE.Shape, depth: number, bevel = depth * 0.2) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(1e-4, depth - 2 * bevel), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 14 });
  g.translate(0, 0, -depth / 2 + bevel); g.computeVertexNormals(); return g;
}
