import * as THREE from "three";

/** Tư thế múa vũ khí: thủ thế → lấy đà → chém → thu đòn. */
export type Move = "right" | "left" | "chop" | "thrust" | "spin";
// [vaiP x, vaiP z, khuỷu P, vaiT x, vaiT z, khuỷu T, xoay thân, cổ tay x, cổ tay z, bước chân]
type K = number[];
const GUARD: K = [-0.5, -0.15, -0.7, -0.35, 0.25, -0.6, 0, 1.6, 0, 0];
const KEYS: Record<Move, [K, K]> = {   // [lấy đà, kết đòn]
  right:  [[-2.0, -1.1, -0.9, -0.6, 0.6, -0.8, -0.8, 1.0, -0.6, 0.3], [-0.7, 0.7, -0.2, 0.3, 0.7, -0.4, 0.8, 1.9, 0.9, 1]],
  left:   [[-1.6, 0.9, -1.2, -0.4, 0.4, -0.6, 0.8, 1.2, 0.9, 0.3], [-1.0, -1.3, -0.2, 0.2, 0.9, -0.3, -0.8, 1.8, -0.9, 1]],
  chop:   [[-3.0, -0.2, -0.9, -2.7, 0.25, -0.9, -0.15, 0.6, 0, 0.4], [-0.55, -0.05, -0.1, -0.5, 0.1, -0.2, 0.1, 2.75, 0, 1.3]],
  thrust: [[0.5, -0.3, -1.9, -1.2, 0.2, -0.4, -0.6, 3.0, 0, 0.3], [-1.55, -0.05, 0, 0.4, 0.4, -0.3, 0.35, 3.1, 0, 1.4]],
  spin:   [[-1.4, -1.0, -0.6, -1.0, 0.8, -0.6, -0.6, 1.5, -0.4, 0.5], [-1.5, -1.4, -0.1, -1.2, 1.4, -0.1, Math.PI * 2, 1.6, -1.2, 0.8]],
};
export const MOVES: Move[][] = [["right", "left", "chop"], ["right", "left", "chop"], ["right", "left", "spin"], ["right", "left", "chop", "thrust"], ["thrust", "thrust", "spin"]];
const SKILL: Move[] = ["chop", "spin", "spin", "thrust", "thrust"], SKILL2: Move[] = ["chop", "chop", "spin", "spin", "spin"];
export const moveOf = (i: number, k: number): Move => (k <= 0 ? MOVES[i][Math.min(-k, MOVES[i].length - 1)] : k === 2 ? SKILL2[i] : SKILL[i]);

const ease = (x: number) => x * x * (3 - 2 * x);
const mix = (a: K, b: K, t: number) => a.map((v, i) => v + (b[i] - v) * ease(t));
/** swing: 1 → 0 trong một nhát. */
export function poseAt(move: Move, swing: number): K {
  if (swing <= 0) return GUARD;
  const p = 1 - swing, [a, b] = KEYS[move];
  if (p < 0.22) return mix(GUARD, a, p / 0.22);
  if (p < 0.55) return mix(a, b, (p - 0.22) / 0.33);
  if (p < 0.72) return b;
  const end = move === "spin" ? GUARD.map((v, i) => (i === 6 ? Math.PI * 2 : v)) : GUARD;   // xoay trọn vòng, không quay ngược
  return mix(b, end, (p - 0.72) / 0.28);
}
/** Gọi mỗi khung SAU hoạt ảnh đi/bắn. g = thân (yaw đã được đặt lại mỗi khung), w = vũ khí gắn ở khuỷu phải. */
export function applyPose(g: THREE.Object3D, w: THREE.Object3D, move: Move, swing: number) {
  const u = g.userData, [rx, rz, re, lx, lz, le, yaw, wx, wz, step] = poseAt(move, swing);
  u.armR.rotation.set(rx, 0, rz); u.armL.rotation.set(lx, 0, lz);
  u.armR.userData.elbow?.rotation.set(re, 0, 0); u.armL.userData.elbow?.rotation.set(le, 0, 0);
  g.rotation.y += yaw;
  if (step) { u.legL.rotation.x = -0.45 * step; u.legR.rotation.x = 0.35 * step; }
  w.rotation.set(wx, 0, wz);
}
