/** Cổng không gian VOXEL TRONG SUỐT (dựng theo cổng mẫu portal.js): xoáy xanh nhiều lớp, mép lượn sóng, quầng khói đen, mảnh vụn bay quanh.
 *  Chỉ là hình vẽ, logic ở gameplay/portal.ts. */
import * as THREE from "three";
import { scene } from "./scene";

/* ───── chỉnh nhanh ───── */
const SIZE = 0.42;     // cỡ cổng: 1 = bằng cổng mẫu (bán kính phần xanh 3.2 m) · 0.42 ≈ 1.35 m, vừa một người chui qua
const SPARKS = 70;     // số mảnh vụn quanh mỗi cổng

const R = 3.19, VS = 0.2, GC = 25, GZ = 9, MAXB = 9000, MAXH = 7000, HALO = 2.25 / 1.45, LAYS = 5;
const STOPS: [number, number[]][] = [[0, [0.02, 0.08, 0.38]], [0.35, [0.08, 0.38, 0.95]], [0.65, [0.36, 0.74, 1]], [1, [0.9, 0.99, 1]]];
const hh = (a: number, b: number, c: number) => { const x = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return x - Math.floor(x); };
const ss = (a: number, b: number, x: number) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const vn = (x: number, y: number) => {
  const ix = Math.floor(x), iy = Math.floor(y); let fx = x - ix, fy = y - iy; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = hh(ix, iy, 1), b = hh(ix + 1, iy, 1), c = hh(ix, iy + 1, 1), d = hh(ix + 1, iy + 1, 1);
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
};
const rgb = [0, 0, 0];
function grad(v: number) {
  v = Math.min(1, Math.max(0, v));
  for (let q = 1; q < STOPS.length; q++) if (v <= STOPS[q][0]) {
    const a = STOPS[q - 1], b = STOPS[q], t = (v - a[0]) / (b[0] - a[0]);
    for (let c = 0; c < 3; c++) rgb[c] = a[1][c] + (b[1][c] - a[1][c]) * t;
    return rgb;
  }
  return STOPS[STOPS.length - 1][1];
}

/* khối lập phương có độ sáng riêng từng mặt → thấy rõ hình khối dù vật liệu không ăn đèn */
const FACE = [0.84, 0.68, 1, 0.52, 0.93, 0.76];
function voxGeo(size: number) {
  const g = new THREE.BoxGeometry(size, size, size), c = new Float32Array(24 * 3), col = new THREE.Color();
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) col.setRGB(FACE[f], FACE[f], FACE[f], THREE.SRGBColorSpace).toArray(c, (f * 4 + v) * 3);
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  return g;
}
const BODY_G = voxGeo(VS), BIT_G = voxGeo(0.12);
const voxMat = (opacity: number) => new THREE.MeshBasicMaterial({ fog: false, vertexColors: true, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
const BODY_M = voxMat(0.5), HALO_M = voxMat(0.6), BIT_M = voxMat(1);

const M = new THREE.Matrix4(), C = new THREE.Color(), occ = new Int32Array(2 * GZ + 1);
let stamp = 0, alive = 0;
const wave = (px: number, py: number, an: number, r: number, rc: number, T: number, ph: number) =>
  Math.sin(px * 2.7 + T * 1.3 + ph) * Math.sin(py * 2.4 - T * 1.1 + ph * 1.7) * 0.2 + Math.sin(an * 3 + T * 1.6 + ph) * 0.2 * ss(0.45, 1.15, r)
  + Math.sin(an * 7 - T * 2.1 + ph * 0.6) * 0.07 * ss(0.6, 1.2, r) - 0.16 * (1 - rc) * (1 - rc);

function put(im: THREE.InstancedMesh, n: number, x: number, y: number, z: number, r: number, g: number, b: number) {
  im.setMatrixAt(n, M.makeTranslation(x, y, z)); im.setColorAt(n, C.setRGB(r, g, b, THREE.SRGBColorSpace));
}
/** Tính lại toàn bộ khối; s (0..1) = mức nguyên vẹn (đang mở / đang đóng thì khối thưa dần). */
function field(T: number, s: number, body: THREE.InstancedMesh, smoke: THREE.InstancedMesh) {
  let n = 0, nh = 0;
  for (let i = 0; i <= 2 * GC; i++) for (let j = 0; j <= 2 * GC; j++) {
    const x = (i - GC) * VS, y = (j - GC) * VS, px = x / R, py = y / R, r = Math.hypot(px, py);
    if (r > HALO) continue;
    const an = Math.atan2(py, px), rc = Math.min(r, 1);
    const edge = 1 + 0.07 * Math.sin(an * 5 + T * 1.7) + 0.05 * Math.sin(an * 9 - T * 2.4) + 0.03 * Math.sin(an * 14 + T * 3.3);
    stamp++;
    if (r < edge + 0.06) {   // thân cổng: 3 nhánh xoắn vào tâm + nhiễu, sáng dần về tâm, viền sáng sát mép
      const sw = (1 - rc) * 3.2 + T * 0.55, cs = Math.cos(sw), sn = Math.sin(sw), qx = cs * px - sn * py, qy = sn * px + cs * py;
      const v0 = 0.5 + 0.36 * Math.sin(an * 3 - r * 8 + T * 1.4) + (vn(qx * 2.6 + T * 0.25, qy * 2.6 + T * 0.25) - 0.5) * 0.55 + (1 - rc) * 0.25;
      const rim = ss(edge - 0.16, edge - 0.02, r);
      for (let l = 0; l < LAYS; l++) {
        const d = l - (LAYS - 1) / 2;
        if (r >= edge + d * 0.035) continue;
        const k = Math.round((R * wave(px, py, an, r, rc, T, l * 1.1) + d * 0.2) / VS);
        if (k < -GZ || k > GZ || occ[k + GZ] === stamp) continue;
        occ[k + GZ] = stamp;
        if (hh(i, j, k + l * 17) > s || n >= MAXB) continue;
        const c = grad(Math.max(v0 + d * 0.07, rim * 0.8)), jt = (i + j + k) & 1 ? 0.94 : 1;
        put(body, n++, x, y, k * VS, c[0] * jt, c[1] * jt, c[2] * jt);
      }
    }
    if (r > edge - 0.02) {   // quầng khói đen: đặc sát mép, thưa dần ra ngoài
      const d = r - edge, fw = (0.12 + 0.055 * vn(px * 2 + T * 0.2, py * 2 - T * 0.15)) * 3;
      if (d > fw) continue;
      const keep = Math.pow(1 - Math.max(0, d) / fw, 0.7), tq = Math.floor(T * 2.5);
      for (let l = 0; l < 3; l++) {
        const k = Math.round((R * wave(px, py, an, r, rc, T, l * 2.3 + 0.7) + (l - 1) * 0.45) / VS);
        if (k < -GZ || k > GZ || hh(i, j, k + l * 31) > s || nh >= MAXH) continue;
        if (hh(i + tq, j + l, k + tq * 3) > keep * 0.95) continue;
        put(smoke, nh++, x, y, k * VS, 0.02, 0.03, 0.12);
      }
    }
  }
  for (const [im, count] of [[body, n], [smoke, nh]] as const) {
    im.count = count; im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
  }
}

/** size: 0..1 mức mở · time: giây · g.rotation.y = hướng mặt cổng */
export interface Vortex { g: THREE.Group; set(size: number, time: number): void; dispose(): void }
export function makeVortex(at: THREE.Vector3): Vortex {
  const g = new THREE.Group();
  g.position.copy(at);
  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, max: number, order: number) => {
    const im = new THREE.InstancedMesh(geo, mat, max);
    im.setColorAt(0, C.setRGB(0, 0, 0));   // cấp bộ đệm màu trước khi đặt count = 0
    im.count = 0; im.frustumCulled = false; im.renderOrder = order; g.add(im);
    return im;
  };
  const smoke = mesh(BODY_G, HALO_M, MAXH, 2), body = mesh(BODY_G, BODY_M, MAXB, 3), bits = mesh(BIT_G, BIT_M, SPARKS, 4);
  const pd = Array.from({ length: SPARKS }, (_, i) => {
    const k = Math.random();
    bits.setColorAt(i, C.setRGB(0.45 + 0.5 * k, 0.8 + 0.2 * k, 1, THREE.SRGBColorSpace));
    return { a: Math.random() * 6.283, r: R * (0.25 + Math.random() * 1.15), dr: R * (0.1 + Math.random() * 0.45), w: (Math.random() - 0.5) * 0.5, z: (Math.random() - 0.5) * 1.8, ph: Math.random(), sp: 0.12 + Math.random() * 0.3 };
  });
  scene.add(g); alive++;
  let last = -1;
  return {
    g,
    set(size, time) {
      const s = size * size * (3 - 2 * size);
      g.visible = s > 0.01;
      g.scale.setScalar((0.55 + 0.45 * s) * SIZE);
      // 20 lần/giây; nhiều cổng cùng lúc (bot bị hút về) thì tính thưa hơn cho nhẹ CPU
      if (last < 0 || Math.abs(time - last) >= 0.05 * Math.max(1, alive / 3)) { last = time; field(time, s, body, smoke); }
      for (let i = 0; i < SPARKS; i++) {
        const q = pd[i], a = q.a + q.w * time, o = (time * q.sp + q.ph) % 1, r = q.r + o * q.dr, z = q.z + Math.sin(time * 0.8 + q.ph * 6) * 0.25;
        bits.setMatrixAt(i, M.makeTranslation(Math.round(Math.cos(a) * r / 0.12) * 0.12, Math.round(Math.sin(a) * r / 0.12) * 0.12, Math.round(z / 0.12) * 0.12));
      }
      bits.count = Math.round(SPARKS * Math.min(1, s * 1.3)); bits.instanceMatrix.needsUpdate = true;
    },
    dispose() { scene.remove(g); body.dispose(); smoke.dispose(); bits.dispose(); alive--; },
  };
}
