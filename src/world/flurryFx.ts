import * as THREE from "three";
import { add, crescent, ring, sparks, flash } from "./meleeVfx";
import { crater } from "./meleeMark";
import { chips, woodHitSfx } from "./debris";
import { MELEE } from "../gameplay/melee";

/** Hiệu ứng LIÊN HOÀN TRẢM: vệt lướt "xoẹt", vòng thuỷ kiếm, sao chớp khi trúng, cú kết nổ cột sáng. */
const glow = (color: number) => new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
/** thanh sáng nhọn hai đầu, dài theo trục y */
function spike(color: number, len: number, thick: number) {
  const m = new THREE.Mesh(new THREE.OctahedronGeometry(1), glow(color)); m.scale.set(thick, len / 2, thick); return m;
}
function burst(at: THREE.Vector3, color: number, size: number) {
  const g = new THREE.Group(); g.position.copy(at);
  for (let i = 0; i < 4; i++) {
    const a = spike(color, size * (i % 2 ? 2.2 : 3.2), 0.1), b = spike(0xffffff, size * (i % 2 ? 1.6 : 2.4), 0.04);
    a.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3); b.rotation.copy(a.rotation); g.add(a, b);
  }
  add(g, 0.4, (k) => { g.scale.setScalar(0.3 + Math.min(1, k * 5) * 0.7); g.children.forEach((c: any) => (c.material.opacity = 1 - k * k)); });
}
export function dashFx(from: THREE.Vector3, to: THREE.Vector3, color: number) {
  const d = to.clone().sub(from), len = d.length(); if (len < 0.3) return;
  const g = new THREE.Group(); g.position.copy(from).addScaledVector(d, 0.5); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(len));
  for (let i = 0; i < 6; i++) { const s = spike(i % 2 ? 0xffffff : color, len * (0.7 + Math.random() * 0.5), i ? 0.03 : 0.16); s.position.set((Math.random() - 0.5) * 0.8, 0, (Math.random() - 0.5) * 0.8); g.add(s); }
  add(g, 0.3, (k) => g.children.forEach((c: any) => { c.material.opacity = 0.9 * (1 - k); c.position.y += k * 0.08; }));
  for (let i = 0; i <= len; i++) sparks(from.clone().lerp(to, i / len), color, 5, 2, 0.5, 1);
}
export function slashFx(at: THREE.Vector3, yaw: number, color: number, n: number) {
  const deep = new THREE.Color(color).multiplyScalar(0.35).getHex(), roll = (n % 2 ? 1 : -1) * (0.25 + (n % 3) * 0.2);
  crescent(at, yaw, 2.6, 5.6, deep, { roll, width: 1.1, life: 0.55, spin: n % 2 ? 9 : -9, grow: 0.25 });
  crescent(at, yaw, 2.7, 4.6, color, { roll, width: 0.35, life: 0.5, spin: n % 2 ? 9 : -9, delay: 0.03, grow: 0.3 });
  crescent(at, yaw + 1.6, 1.9, 3.4, 0xffffff, { roll: -roll, width: 0.22, life: 0.3, spin: -12 });
  burst(at, color, 1); sparks(at, color, 30, 8); sparks(at, 0xffffff, 10, 5, 0.3); flash(at, color, 35);
}
export function finishFx(ground: THREE.Vector3, color: number) {
  const g = new THREE.Group(); g.position.copy(ground);
  const beams = [0, 1, 2, 3, 4, 5, 6].map((i) => { const s = spike(i % 2 ? color : 0xffffff, i ? 5 + Math.random() * 3 : 12, i ? 0.12 : 0.45); s.position.set(Math.sin(i * 1.05) * (i ? 0.7 : 0), i ? 1.5 : 3, Math.cos(i * 1.05) * (i ? 0.7 : 0)); g.add(s); return s; });
  add(g, 0.8, (k) => beams.forEach((b) => { (b.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.9; b.position.y += k * 0.06; }));
  for (let i = 0; i < 3; i++) ring(ground.clone().setY(ground.y + 0.12 + i * 0.03), 4 + i * 1.5, i === 1 ? 0xffffff : color, 0.7, i * 0.1);
  burst(ground.clone().setY(ground.y + 1), color, 2); crater(ground, color, 2.2); sparks(ground, color, 80, 10, 0.8);
}

/** Một nhịp hiệu ứng liên hoàn: d = vệt lướt [từ, đến] · s = nhát chém + sao chớp [x, y, z, hướng] · f = cú kết [x, y, z].
 *  Máy người ra chiêu và các máy khác cùng gọi hàm này với đúng một dữ liệu nên nhìn giống nhau. */
export interface FlurryMsg { t: "fl"; p: "d" | "s" | "f"; i: number; v: number[]; n?: number; w?: number; [k: string]: unknown }
export function playFlurry(m: FlurryMsg) {
  const w = MELEE[m.i], v = m.v;
  if (!w || !Array.isArray(v) || v.length < (m.p === "d" ? 6 : m.p === "s" ? 4 : 3) || !v.every(Number.isFinite)) return;
  const at = new THREE.Vector3(v[0], v[1], v[2]);
  if (m.p === "d") { const to = new THREE.Vector3(v[3], v[4], v[5]); if (at.distanceTo(to) <= 40) dashFx(at, to, w.color); }
  else if (m.p === "f") finishFx(at, w.color);
  else {
    slashFx(at, v[3], w.color, Number(m.n) || 0);
    if (m.w) { chips(at, 14, [0.5, 0.34, 0.18], new THREE.Vector3(-Math.sin(v[3]), 0.3, -Math.cos(v[3])), 5); woodHitSfx(); }   // trúng cọc gỗ: văng dăm
  }
}
