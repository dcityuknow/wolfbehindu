/** Đạo cụ lửa trại hình khối MỊN: vòng đá cuội, củi tròn chụm lều, than hồng, ghế ngồi (gốc cây / ghế ván / đá / khúc gỗ). Dùng chung cho đảo và intro. */
import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { SB, T, rbox, type ColF } from "./smooth";
import { shade } from "./vxutil";

const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
const frac = (x: number) => x - Math.floor(x);
const rnd = (k: number) => frac(Math.sin(k * 91.7) * 43758.5453);

/** Đá cuội: cầu chia nhỏ, đẩy lồi lõm nhẹ (pháp tuyến mịn). `flatTop` < 1 = gọt phẳng mặt trên để ngồi. */
function stone(seed: number, flatTop = 1) {
  const ico = new THREE.IcosahedronGeometry(1, 3); ico.deleteAttribute("normal"); ico.deleteAttribute("uv");
  const g = mergeVertices(ico), p = g.attributes.position, a = rnd(seed) * 6, b = rnd(seed + 1) * 6;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.13 * Math.sin(x * 2.6 + a) * Math.sin(z * 2.3 + b) + 0.09 * Math.sin(y * 3.4 + a * 2 + x * 1.7);
    p.setXYZ(i, x * k, Math.min(flatTop, y * k), z * k);
  }
  g.computeVertexNormals(); return g;
}
/** Màu loang: trộn đậm / nhạt theo vị trí để đá, vỏ cây không phẳng một màu. */
const mottle = (c: number, amt: number, f = 9): ColF => (x, y, z) => shade(c, 1 + amt * Math.sin(x * f + z * f * 0.7) * Math.sin(y * f * 1.3 - z * f));
const cyl = (rTop: number, rBot: number, h: number, seg = 18) => new THREE.CylinderGeometry(rTop, rBot, h, seg, 8);

/** Vòng đá + tro + củi. Trả nhóm (gốc ở mặt đất) và hàm làm than hồng nhấp nháy. */
export function campfireBase() {
  const s = new SB(), g = new THREE.Group();
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2 + (rnd(i) - 0.5) * 0.18, r = 1.38 + (rnd(i + 20) - 0.5) * 0.16, w = 0.27 + rnd(i + 40) * 0.09, h = 0.18 + rnd(i + 60) * 0.1;
    s.add(stone(i), mottle([0x8d8a84, 0x77746f, 0x9a9690][i % 3], 0.14), T(Math.cos(a) * r, h * 0.7, Math.sin(a) * r, 0, -a + rnd(i + 80), 0, w * 0.9, h, w * 1.1));
  }
  s.add(new THREE.CylinderGeometry(1.2, 1.28, 0.06, 40), mottle(0x2b2622, 0.25, 6), T(0, 0.03, 0));
  s.add(new THREE.SphereGeometry(1, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), mottle(0x1d1916, 0.35, 11), T(0, 0.04, 0, 0, 0, 0, 0.75, 0.13, 0.75));   // ụ tro
  // củi tròn chụm kiểu lều: gốc còn vỏ, đầu trong lửa cháy than, đầu ngoài lộ vòng gỗ
  const up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3, len = 1.3 + (rnd(i + 3) - 0.5) * 0.2, r = 0.095 + rnd(i + 9) * 0.02;
    const foot = new THREE.Vector3(Math.cos(a) * 0.72, 0.12, Math.sin(a) * 0.72), tip = new THREE.Vector3(Math.cos(a) * 0.04, 1.08, Math.sin(a) * 0.04);
    const dir = tip.clone().sub(foot).normalize(), mid = foot.clone().addScaledVector(dir, len / 2);
    e.setFromQuaternion(q.setFromUnitVectors(up, dir));
    const bark: ColF = (x, y, z) => (y > 0.68 ? mottle(0x1c1410, 0.5, 23)(x, y, z) : mottle(i % 2 ? 0x6b4423 : 0x5a3a1c, 0.22, 17)(x, y, z));
    s.add(cyl(r * 0.8, r, len), bark, T(mid.x, mid.y, mid.z, e.x, e.y, e.z));
    s.add(cyl(r * 0.78, r * 0.78, 0.03), 0xc89a60, T(foot.x, foot.y, foot.z, e.x, e.y, e.z));
    s.add(cyl(r * 0.4, r * 0.4, 0.04), 0x9a7240, T(foot.x, foot.y, foot.z, e.x, e.y, e.z));
  }
  const m = s.mesh(mat); m.receiveShadow = true; g.add(m);
  const em = new SB();
  for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 0.12 + rnd(i) * 0.5, w = 0.055 + rnd(i + 5) * 0.05; em.add(stone(i + 30), i % 2 ? 0xff5a1a : 0xff9a2a, T(Math.cos(a) * r, 0.13 + rnd(i + 7) * 0.05, Math.sin(a) * r, 0, a, 0, w, w * 0.55, w)); }
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  g.add(em.mesh(glow, false));
  return { g, update: (t: number) => { glow.color.setScalar(0.85 + 0.2 * Math.sin(t * 5.3) * Math.sin(t * 2.1)); } };
}

/** Ghế quanh lửa. Trục cục bộ: +z = hướng nhìn, mặt ghế ở độ cao h, phủ z ∈ [−0.22, 0.4]. */
export function campSeat(kind: number, h: number, tone = 1) {
  const s = new SB(), C = (c: number) => shade(c, tone), bark = (c: number) => mottle(C(c), 0.2, 16);
  if (kind === 0) {          // gốc cây: thân loe chân + mặt cắt vòng tuổi + rễ
    s.add(cyl(0.33, 0.37, h - 0.02, 28), bark(0x6b4423), T(0, (h - 0.02) / 2, 0.09));
    [[0.31, 0xc89a60], [0.23, 0xb08650], [0.16, 0xc89a60], [0.08, 0x9a7240]].forEach(([r, c], i) => s.add(cyl(r, r, 0.02, 28), C(c), T(0, h - 0.012 + i * 0.001, 0.09)));
    for (let i = 0; i < 4; i++) { const a = i * 1.7 + 0.4; s.add(new THREE.CapsuleGeometry(0.06, 0.16, 4, 10), bark(0x5a3a1c), T(Math.cos(a) * 0.36, 0.05, 0.09 + Math.sin(a) * 0.36, Math.PI / 2, 0, a - Math.PI / 2)); }
  } else if (kind === 1) {   // ghế ván bo cạnh trên hai chân gỗ tròn
    for (const sx of [-1, 1]) for (const z of [-0.08, 0.26]) s.add(cyl(0.065, 0.075, h - 0.06), bark(0x5a3a1c), T(sx * 0.35, (h - 0.06) / 2, z));
    s.add(rbox(0.98, 0.08, 0.6, 0.038), mottle(C(0x9a6a3a), 0.08, 7), T(0, h - 0.04, 0.09));
  } else if (kind === 2) {   // tảng đá mặt phẳng, có rêu
    const top = 0.55, ry = h / (top + 0.8);
    s.add(stone(7, top), mottle(C(0x8d8a84), 0.14), T(0, ry * 0.8, 0.09, 0, 0, 0, 0.43, ry, 0.39));
    s.add(stone(12), mottle(0x4f8a45, 0.2, 30), T(-0.15, h - 0.008, 0.18, 0, 0, 0, 0.12, 0.018, 0.09));
  } else {                   // khúc gỗ tròn nằm ngang
    const R = h / 2;
    s.add(cyl(1, 1, 1.02, 28), bark(0x7a5230), T(0, R, 0.09, 0, 0, Math.PI / 2, R, 1, 0.28));
    for (const sx of [-1, 1]) for (const [k, c] of [[0.86, 0xc89a60], [0.52, 0xb08650], [0.22, 0x9a7240]]) s.add(cyl(1, 1, 0.012 + (1 - k) * 0.012, 28), C(c), T(sx * 0.512, R, 0.09, 0, 0, Math.PI / 2, R * k, 1, 0.28 * k));
  }
  const m = s.mesh(mat); m.receiveShadow = true; return m;
}
