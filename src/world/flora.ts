/** Hình thực vật tầng thấp dựng bằng code (không cần file ảnh): dương xỉ, hoa, cây lá tròn, lá rụng, sỏi, bụi rậm. */
import * as THREE from "three";
import { hash } from "./noise";

/** Chỉnh màu thực vật theo ảnh mẫu (nắng thật): xanh ô-liu trầm, vùng khuất sẫm sâu. Chỉ tác động màu ngả xanh; hoa trắng / tím, lá hồng, lá đỏ giữ nguyên.
 *  GRADE là hệ số R, G, B cho cỏ · lá — muốn tươi hơn thì kéo về 1. */
export const GRADE = { grass: [0.86, 0.6, 0.46], leaf: [1.08, 0.7, 0.4] };
export const gradeGLSL = (v: string, k: number[]) =>
  `{ vec3 gc = ${v}; float gw = smoothstep(-.18, .02, (gc.g - max(gc.r, gc.b)) / max(gc.g, 1e-4)); ${v} = mix(gc, mix(pow(gc * vec3(${k.join(", ")}), vec3(1.15)), vec3(dot(gc, vec3(.12, .35, .03))), .12) * 1.08, gw); }`;

export type P3 = [number, number, number];
/** Gom tam giác + màu đỉnh. Pháp tuyến hướng lên: sáng đều như mặt đất. */
export function mesh() {
  const pos: number[] = [], col: number[] = [];
  return {
    tri(a: P3, b: P3, c: P3, ca: P3, cb: P3 = ca, cc: P3 = ca) { pos.push(...a, ...b, ...c); col.push(...ca, ...cb, ...cc); },
    done() {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
      return g;
    },
  };
}
type M = ReturnType<typeof mesh>;
/** Dải lá đi qua các điểm p, nửa bề rộng w, bề ngang theo (sx, sz). */
export function blade(m: M, p: P3[], w: number[], sx: number, sz: number, c: P3[]) {
  const L = (i: number): P3 => [p[i][0] - sx * w[i], p[i][1], p[i][2] - sz * w[i]], R = (i: number): P3 => [p[i][0] + sx * w[i], p[i][1], p[i][2] + sz * w[i]];
  for (let i = 0; i + 1 < p.length; i++) {
    m.tri(L(i), R(i), R(i + 1), c[i], c[i], c[i + 1]);
    if (w[i + 1] > 0) m.tri(L(i), R(i + 1), L(i + 1), c[i], c[i + 1], c[i + 1]);
  }
}
const mul = (c: P3, k: number): P3 => [c[0] * k, c[1] * k, c[2] * k];
/** Lá bầu dục: từ gốc o vươn theo góc a, dài len, rộng wid, ngọn cao thêm rise. */
function oval(m: M, o: P3, a: number, len: number, wid: number, rise: number, c: P3) {
  const dx = Math.cos(a), dz = Math.sin(a);
  const at = (t: number, s: number): P3 => [o[0] + dx * len * t - dz * wid * s, o[1] + rise * t + Math.abs(s) * wid * 0.3, o[2] + dz * len * t + dx * wid * s];
  const tip = at(1, 0), l = at(0.5, 0.5), r = at(0.5, -0.5);
  m.tri(o, l, tip, mul(c, 0.65), mul(c, 0.95), mul(c, 1.2)); m.tri(o, tip, r, mul(c, 0.65), mul(c, 1.2), mul(c, 0.95));
}

/** Dương xỉ: 7 tàu lá cong rủ, mỗi tàu có hai hàng lá chét nhọn. */
export function fernGeo() {
  const m = mesh();
  for (let f = 0; f < 7; f++) {
    const a = f * 0.9 + hash(f, 2, 1) * 0.5, len = 0.5 + 0.35 * hash(f, 2, 2), dx = Math.cos(a), dz = Math.sin(a), c: P3 = [0.035 + 0.03 * hash(f, 2, 3), 0.17 + 0.07 * hash(f, 2, 4), 0.022];
    const at = (t: number): P3 => [dx * len * t, 0.04 + Math.sin(t * 2.4) * len * 0.52, dz * len * t];
    blade(m, [at(0), at(0.5), at(1)], [0.012, 0.009, 0], -dz, dx, [mul(c, 0.5), c, mul(c, 1.4)]);
    for (let i = 1; i <= 7; i++) {
      const t = i / 8, p = at(t), q = at(t + 0.1), w = 0.17 * len * (1.15 - t);
      for (const s of [-1, 1]) m.tri(p, q, [p[0] - dz * w * s + dx * w * 0.6, p[1] - w * 0.25, p[2] + dx * w * s + dz * w * 0.6], mul(c, 0.8), c, mul(c, 1.9));
    }
  }
  return m.done();
}
/** Cây lá tròn mọc sát đất (kiểu cỏ ba lá / rau má). */
export function herbGeo() {
  const m = mesh();
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4, r = 0.34 * Math.sqrt((i + 0.5) / 16), x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.07 + 0.14 * hash(i, 3, 1);
    const c: P3 = [0.05 + 0.04 * hash(i, 3, 2), 0.2 + 0.1 * hash(i, 3, 3), 0.03];
    blade(m, [[x * 0.4, 0, z * 0.4], [x, h, z]], [0.006, 0.004], -Math.sin(a), Math.cos(a), [mul(c, 0.4), mul(c, 0.7)]);
    for (let k = 0; k < 3; k++) oval(m, [x, h, z], a + k * 2.094, 0.085, 0.07, 0.012, c);
  }
  return m.done();
}
/** Khóm hoa dại: 5 bông 6 cánh trên cuống mảnh. */
export function flowerGeo(petal: P3, heart: P3) {
  const m = mesh();
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4, r = 0.08 + 0.22 * hash(i, 4, 1), x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.16 + 0.24 * hash(i, 4, 2), s = 0.04 + 0.016 * hash(i, 4, 3);
    blade(m, [[x * 0.6, 0, z * 0.6], [x, h, z]], [0.008, 0.005], -Math.sin(a), Math.cos(a), [[0.03, 0.09, 0.01], [0.09, 0.25, 0.03]]);
    for (let k = 0; k < 6; k++) oval(m, [x, h, z], a + k * 1.047, s, s * 0.75, s * 0.25, petal);
    for (let k = 0; k < 3; k++) oval(m, [x, h + 0.012, z], k * 2.094, s * 0.35, s * 0.35, 0, heart);
    oval(m, [x * 0.7, h * 0.3, z * 0.7], a + 1, 0.09, 0.035, 0.05, [0.06, 0.2, 0.025]);
  }
  return m.done();
}
/** Lá khô rụng trên mặt đất. */
export function litterGeo() {
  const m = mesh(), C: P3[] = [[0.3, 0.13, 0.02], [0.2, 0.08, 0.015], [0.42, 0.26, 0.04], [0.13, 0.07, 0.025]];
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, r = 0.5 * Math.sqrt((i + 0.5) / 9);
    oval(m, [Math.cos(a) * r, 0.045 + 0.02 * hash(i, 5, 1), Math.sin(a) * r], hash(i, 5, 2) * 6.28, 0.07 + 0.04 * hash(i, 5, 3), 0.045, 0.015, C[i % 4]);
  }
  return m.done();
}
/** Vài viên đá tròn cạnh phủ rêu; sáng tối được nướng sẵn vào màu đỉnh. */
export function pebbleGeo() {
  const m = mesh();
  for (const [x, z, s, k] of [[0, 0, 0.24, 1], [0.3, 0.12, 0.13, 2], [-0.22, 0.24, 0.09, 3]]) {
    const src = new THREE.IcosahedronGeometry(1, 1), p = src.attributes.position;
    for (let i = 0; i < p.count; i += 3) {
      const v = [0, 1, 2].map((j): P3 => { const X = p.getX(i + j), Y = p.getY(i + j), Z = p.getZ(i + j), n = 0.8 + 0.4 * hash(Math.round(X * 9), Math.round(Y * 9 + Z * 31), k);
        return [x + X * s * n, Y * s * 0.62 * n + s * 0.2, z + Z * s * n]; });
      const up = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, l = 0.1 + 0.13 * Math.max(0, up + 0.4);
      const c: P3 = up > 0.6 && hash(i, k, 6) < 0.55 ? [l * 0.45, l * 0.85, l * 0.2] : [l, l * 0.96, l * 0.86];
      m.tri(v[0], v[1], v[2], c);
    }
    src.dispose();
  }
  return m.done();
}

/** Bụi rậm: lõi tối + hàng trăm chiếc lá xếp quanh, vẫn kín để chắn tầm nhìn. at = [x, y mặt đất, z, màu]. */
const bushLod: { m: THREE.InstancedMesh; near: THREE.BufferGeometry; far: THREE.BufferGeometry; c: THREE.Vector3; r: number }[] = [];
/** Ô bụi ở xa (> 30 m) dùng bản ít lá hơn. */
export function updateBushLod(cam: THREE.Vector3) {
  for (const b of bushLod) { const g = cam.distanceTo(b.c) - b.r < 30 ? b.near : b.far; if (b.m.geometry !== g) b.m.geometry = g; }
}
export function buildBushes(at: [number, number, number, number][]) {
  const make = (N: number, big: number) => {
  const m = mesh();
  const core = new THREE.IcosahedronGeometry(1, 1), p = core.attributes.position;
  for (let i = 0; i < p.count; i += 3) {
    const v = [0, 1, 2].map((j): P3 => [p.getX(i + j) * 0.92, p.getY(i + j) * 0.72 + 0.7, p.getZ(i + j) * 0.82]);
    m.tri(v[0], v[1], v[2], [0.38, 0.46, 0.3]);
  }
  core.dispose();
  for (let i = 0; i < N; i++) {
    const y = 1 - (1.65 * (i + 0.5)) / N, ring = Math.sqrt(1 - y * y), a = i * 2.39996, j = hash(i, 6, 1), lump = 0.86 + 0.34 * Math.sin(a * 3 + y * 5) * Math.sin(a * 2 - y * 3) + 0.12 * j;
    const o: P3 = [Math.cos(a) * ring * 1.02 * lump, 0.7 + y * 0.95 * lump, Math.sin(a) * ring * 0.92 * lump];
    const k = (0.5 + 0.65 * Math.max(0, y + 0.35)) * (0.75 + 0.5 * j);
    oval(m, o, a + (hash(i, 6, 2) - 0.5) * 2.4, (0.3 + 0.16 * j) * big, 0.2 * big, (hash(i, 6, 3) - 0.35) * 0.22, [k, k * 1.08, k * 0.72]);
  }
  return m.done();
  };
  const near = make(240, 1), far = make(60, 1.7);   // xa: 1/4 số lá, lá to hơn để tán vẫn kín
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  // hai mặt lá đều nhận sáng như mặt hướng lên
  mat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>\n${gradeGLSL("diffuseColor.rgb", GRADE.leaf)}`).replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);"); };
  mat.customProgramCacheKey = () => "bush";
  const group = new THREE.Group(), cells = new Map<string, typeof at>();
  for (const b of at) { const k = Math.floor(b[0] / 64) + "," + Math.floor(b[2] / 64); (cells.get(k) ?? cells.set(k, []).get(k)!).push(b); }
  const T = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), c = new THREE.Color(), S = new THREE.Vector3(1.05, 1.05, 1.05);
  for (const list of cells.values()) {
    const part = new THREE.InstancedMesh(near, mat, list.length);
    list.forEach(([x, y, z, col], i) => {
      part.setMatrixAt(i, T.compose(new THREE.Vector3(x, y, z), Q.setFromAxisAngle(UP, (hash(x, z, 8) - 0.5) * 0.5), S));
      part.setColorAt(i, c.setHex(col).multiplyScalar(1.05));
    });
    part.castShadow = part.receiveShadow = true; part.computeBoundingSphere(); group.add(part);
    bushLod.push({ m: part, near, far, c: part.boundingSphere!.center, r: part.boundingSphere!.radius });
  }
  return group;
}
