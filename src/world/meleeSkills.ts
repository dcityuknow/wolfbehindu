import * as THREE from "three";
import { COMBO } from "../gameplay/melee";
import { crescent, phantom, ring, spark, sparks, flash } from "./meleeVfx";
import { swordArray } from "./meleeArray";
import type { Move } from "./meleePose";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2;


/** Hướng vệt chém khớp với hoạt ảnh (world/meleePose.ts): roll = độ nghiêng mặt chém, flip = quét từ phía tay cầm sang. */
export const ARC: Record<Move, { roll: number; flip: boolean }> = {
  right: { roll: 0.3, flip: true }, left: { roll: -0.3, flip: false }, chop: { roll: 1.47, flip: true }, thrust: { roll: 0, flip: false }, spin: { roll: 0.1, flip: true },
};

/** Chém thường: combo 3 nhịp (phải → trái → bổ chéo). Thương: đâm. */
export function normalFx(i: number, p: THREE.Vector3, yaw: number, reach: number, n: number, color: number, move: Move) {
  const f = V(Math.sin(yaw), 0, Math.cos(yaw)), last = n === COMBO[i].length - 1, angle = (COMBO[i][n] ?? COMBO[i][0])[2], { roll, flip } = ARC[move];
  if (move === "thrust") {   // thương: 3 mũi đâm ảnh
    for (const s of [-1, 0, 1]) {
      const side = V(f.z, 0, -f.x).multiplyScalar(s * 0.35);
      phantom(color, 0.22, s ? 0.9 : 1.4, (k, q, l) => { q.copy(p).add(side).addScaledVector(f, 0.8 + k * (reach - 1.6)); l.copy(q).add(f); }, Math.abs(s) * 0.05);
    }
  } else {
    
    crescent(p, yaw, reach, angle, color, { roll, flip });
    crescent(p, yaw, reach * 0.8, angle * 0.8, 0xffffff, { roll, flip, delay: 0.04, life: 0.22, width: reach * 0.12 });
  }
  if (move !== "thrust") phantom(color, 0.35, last ? 1.8 : 1.2, (t, q, l) => { q.copy(p).addScaledVector(f, 0.9 + t * reach); l.copy(q).add(f); }, 0.03);
  if (last) { ring(p.clone().setY(p.y - 1.05), reach * 1.2, color, 0.45); crescent(p, yaw, reach * 1.15, angle, color, { roll, delay: 0.08, flip }); flash(p, color); }
  sparks(p.clone().addScaledVector(f, reach * 0.7), color, last ? 22 : 10, last ? 5 : 3);
}

export function skillFx(i: number, p: THREE.Vector3, yaw: number, color: number) {
  const f = V(Math.sin(yaw), 0, Math.cos(yaw)), side = V(f.z, 0, -f.x), ground = p.clone().setY(p.y - 1.05);
  ring(ground, 1.8, color, 0.8, 0, true); ring(ground, 3.5, color, 0.5);
  for (let k = 0; k < 40; k++) { const a = Math.random() * TAU; spark(ground.clone().add(V(Math.cos(a), 0, Math.sin(a))), V(0, 1.5 + Math.random() * 3, 0), color, 0.8, 0.09, 0); }   // hào quang bốc lên
  flash(p, color, 40);
  const a0 = p.clone().addScaledVector(f, 1);   // đại kiếm khí hình vũ khí bay thẳng
  phantom(color, 0.7, 2.6, (t, q, l) => { q.copy(a0).addScaledVector(f, t * 11); l.copy(q).add(f); }, 0.08);
  if (i === 0) {   // KIẾM KHÍ: 3 đạo kiếm khí + vạn kiếm quy tông
    for (let k = 0; k < 3; k++) crescent(p, yaw, 2.4 - k * 0.4, 2.2, color, { speed: 24, life: 0.55, delay: k * 0.09, roll: (k - 1) * 0.5, grow: 0.8 });
    for (let k = -4; k <= 4; k++) {
      const from = p.clone().addScaledVector(side, k * 0.5).add(V(0, 1.6 - Math.abs(k) * 0.22, 0));
      const to = p.clone().addScaledVector(f, 12).addScaledVector(side, k * 0.25);
      phantom(color, 0.65, 1.1, (t, q, l) => { q.lerpVectors(from, to, Math.max(0, t - 0.3) ** 2 * 2.05); l.copy(to); if (t > 0.3) spark(q, V(), color, 0.25, 0.1, 0); }, Math.abs(k) * 0.03);
    }
  } else if (i === 1 || i === 5) {   // TOÀN PHONG TRẢM / PHÁ THIÊN TRẢM: lốc đao 3 tầng + 8 đao ảnh xoay
    for (let k = 0; k < 3; k++) crescent(p.clone().add(V(0, k * 0.45 - 0.5, 0)), yaw + k * 2.1, 4.2 - k * 0.5, TAU, color, { life: 0.6, delay: k * 0.08, spin: 14, roll: (k - 1) * 0.12 });
    for (let k = 0; k < 8; k++) phantom(color, 0.7, 1.3, (t, q, l) => {
      const a = yaw + (k / 8) * TAU + t * 9, r = 1 + Math.sin(t * Math.PI) * 2.8;
      q.set(p.x + Math.sin(a) * r, p.y - 0.3 + Math.sin(k + t * 6) * 0.3, p.z + Math.cos(a) * r); l.set(q.x + Math.cos(a), q.y, q.z - Math.sin(a));
    });
    ring(ground, 5, 0xffffff, 0.45, 0.2);
  } else if (i === 2) {   // GẶT HỒN: huyết nguyệt kép + hồn bị hút về
    ring(ground, 6, color, 1.1, 0, true);
    crescent(p, yaw, 6, Math.PI, color, { life: 0.6, roll: 0.15, width: 2.4 });
    crescent(p, yaw, 4.8, Math.PI, 0xff2a5c, { life: 0.55, delay: 0.12, flip: true, roll: -0.2 });
    for (let k = 0; k < 70; k++) {
      const a = yaw + (Math.random() - 0.5) * Math.PI, r = 2 + Math.random() * 4, from = V(p.x + Math.sin(a) * r, p.y - 0.8 + Math.random(), p.z + Math.cos(a) * r);
      spark(from, p.clone().sub(from).multiplyScalar(1.4), k % 3 ? color : 0xd9c2ff, 0.7, 0.14, 0);
    }
  } else if (i === 3) {   // ÁM ẢNH BỘ: tàn ảnh dọc đường lướt + loạn trảm chữ X
    for (let k = 0; k < 6; k++) {
      const at = p.clone().addScaledVector(f, -k);
      phantom(color, 0.4, 1.2, (t, q, l) => { q.copy(at).addScaledVector(side, (k % 2 ? 1 : -1) * 0.4); l.copy(q).add(f); }, (5 - k) * 0.03);
      sparks(at, color, 6, 2, 0.5, -1);
    }
    for (let k = 0; k < 8; k++) crescent(p.clone().add(V((Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8)), yaw, 2.4, 2.4, k % 2 ? 0xffffff : color, { delay: 0.1 + k * 0.05, roll: (k % 2 ? 1 : -1) * (0.6 + Math.random() * 0.6), life: 0.24, flip: k % 2 === 0, width: 0.5 });
  } else {   // XUYÊN VÂN: long thương xuyên phá + vòng khí
    const start = p.clone().addScaledVector(f, -5);
    for (const [s, c, d] of [[4.5, color, 0], [2.8, 0xffffff, 0.04]] as const) phantom(c, 0.5, s, (t, q, l) => { q.copy(start).addScaledVector(f, Math.min(1, t * 2.5) * 9); l.copy(q).add(f); }, d);
    for (let k = 0; k < 5; k++) {
      const at = start.clone().addScaledVector(f, k * 2);
      crescent(at, yaw, 0.5 + k * 0.12, TAU, color, { roll: Math.PI / 2, delay: k * 0.05, grow: 2.2, life: 0.4 });
      sparks(at, color, 12, 4);
    }
  }
}
/** Trúng đòn: chớp chữ thập + tia lửa. */
export function hitFx(p: THREE.Vector3, color: number) {
  const yaw = Math.random() * TAU;
  for (const roll of [0.8, -0.8]) crescent(p, yaw, 0.9, 2, color, { roll, life: 0.2, width: 0.22 });
  sparks(p, color, 22, 7, 0.4); sparks(p, 0xffffff, 8, 4, 0.25); flash(p, color);
}
/** Kỹ năng 2 (phím T). */
export function skill2Fx(i: number, p: THREE.Vector3, yaw: number, color: number) {
  const f = V(Math.sin(yaw), 0, Math.cos(yaw)), ground = p.clone().setY(p.y - 1.05), R = [5, 6, 4.5, 2.8, 4, 6.5][i];
  ring(ground, R, color, 1, 0, true); flash(p, color, 40);
  swordArray(i, ground, color);
  if (i === 0) for (let k = 0; k < 18; k++) {   // vạn kiếm trận: mưa kiếm ảnh
    const a = k * 2.4, r = 1 + ((k * 7) % 9) / 2.2, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r;
    phantom(color, 0.6, 1.2, (t, q, l) => { q.set(x, ground.y + 0.5 + 5 * (1 - Math.min(1, t * 2.2)), z); l.set(x, q.y - 1, z); }, k * 0.035);
  } else if (i === 5) {   // thiên kiếm giáng: cự kiếm từ trời cắm xuống + vết nứt lan
    const hit = ground.clone().addScaledVector(f, 2.5);
    for (const [s, c] of [[5, color], [3.4, 0xffffff]] as const) phantom(c, 0.7, s, (t, q, l) => { q.set(hit.x, ground.y + 1.5 + 6 * (1 - Math.min(1, t * 3)), hit.z); l.set(hit.x, q.y - 1, hit.z); });
    for (let k = 0; k < 6; k++) { const at = ground.clone().addScaledVector(f, k * 1.1); ring(at, 1.8, color, 0.6, k * 0.06); sparks(at, k % 2 ? 0xffd040 : color, 18, 6); }
  } else if (i === 1) for (let k = 0; k < 5; k++) {   // liệt địa trảm: vết nứt lan tới trước
    const at = ground.clone().addScaledVector(f, k * 1.3);
    ring(at, 1.4, color, 0.5, k * 0.07); sparks(at, color, 14, 5);
    if (!k) crescent(p, yaw, 6, 1.6, color, { roll: 1.5, life: 0.45, width: 2 });
  } else {   // huyết nguyệt · thiên nhận vũ · long vũ: chém xoay liên hoàn
    const n = i === 3 ? 10 : 3, c = i === 2 ? 0xff2a5c : color;
    for (let k = 0; k < n; k++) crescent(p, yaw + k * 2.4, R, TAU, k % 2 ? c : color, { roll: ((k % 3) - 1) * (i === 3 ? 0.8 : 0.2), delay: k * 0.07, life: 0.4, flip: k % 2 === 0, spin: 10 });
    sparks(p, c, 50, 7);
  }
}
