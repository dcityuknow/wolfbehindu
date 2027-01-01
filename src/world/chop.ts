/** Đao kiếm chém cây: dùng lại hệ thống của đạn (shootable.ts + debris.ts) → mảnh gỗ văng, lá rụng, chém đủ lực thì thân gãy đổ.
 *  Gọi ở khung va chạm của hoạt ảnh (gameplay/meleeView.ts), chạy trên mọi máy nên PvP thấy cùng một khu rừng. */
import * as THREE from "three";
import { treesNear, treeBoxGeom, type TreeRec, type TreeBox } from "./shootable";
import { shootTree, leaves, woodHitSfx } from "./debris";
import { MELEE, COMBO } from "../gameplay/melee";

/** Tầm [m] · cos nửa góc của 2 skill, theo thứ tự MELEE (khớp với strike() trong gameplay/combat.ts). */
const SKILL1: [number, number][] = [[13, 0.93], [4.2, -1], [6, 0], [2.4, -0.2], [7.5, 0.95], [4.8, -1]];
const SKILL2: [number, number][] = [[5, -1], [6, 0.7], [4.5, -1], [2.8, -1], [4, -1], [6.5, 0.6]];
const G6 = [0, 0, 0, 0, 0, 0];

/** Điểm giữa thân ở độ cao y của một đoạn gỗ; null nếu đoạn đó không đi qua tầm chém. */
function trunkPoint(tb: TreeBox, y: number, out: THREE.Vector3): number | null {
  const g = treeBoxGeom(tb, G6);
  if (g[1] - g[4] > y + 0.6 || g[1] + g[4] < y - 0.6) return null;
  const pose = tb.b.pose?.get(tb.i);
  if (!pose) { out.set(g[0], y, g[2]); return Math.min(g[3], g[5]); }
  const o = tb.i * 9, d = tb.b.d, s = Math.max(-pose.len / 2, Math.min(pose.len / 2, (y - d[o + 1]) / Math.max(0.2, pose.u.y)));
  out.set(d[o] + pose.u.x * s, y, d[o + 2] + pose.u.z * s);
  return pose.w / 2;
}

/** weapon = chỉ số MELEE · k như meleeFx (≤0 đòn thường, 1/3 skill 1, 2 skill 2) · (x, y, z) = ngực người chém. */
export function chopTrees(weapon: number, k: number, x: number, y: number, z: number, yaw: number): boolean {
  const w = MELEE[weapon], fx = Math.sin(yaw), fz = Math.cos(yaw);
  const [reach, arc] = k === 2 ? SKILL2[weapon] : k > 0 ? SKILL1[weapon] : [w.reach * (COMBO[weapon][-k]?.[4] ?? 1), w.arc];
  if (k > 0 && w.id === "spear" && k !== 2) { x -= fx * 6; z -= fz * 6; }   // thương lướt 6 m: quét cả đoạn đường
  const power = (w.dmg / 16) * (k > 0 ? 2.5 : COMBO[weapon][-k]?.[3] ?? 1);
  const dir = new THREE.Vector3(fx, 0, fz), nrm = new THREE.Vector3(-fx, 0.15, -fz).normalize(), p = new THREE.Vector3(), hitP = new THREE.Vector3();
  const inArc = (px: number, pz: number, r: number) => {
    const dx = px - x, dz = pz - z, d = Math.hypot(dx, dz);
    return d - r <= reach && (d < 0.9 || (dx * fx + dz * fz) / d >= arc);
  };
  let any = false;
  for (const t of treesNear(x, z, reach + 3) as TreeRec[]) {
    // 1) thân: đoạn gỗ gần nhất ngang tầm ngực
    let trunk: TreeBox | null = null, best = 1e9;
    for (const tb of t.boxes) {
      if (tb.leaf || tb.gone) continue;
      const r = trunkPoint(tb, y, p); if (r === null || !inArc(p.x, p.z, r)) continue;
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < best) { best = d; trunk = tb; hitP.copy(p).addScaledVector(dir, -r); }
    }
    // 2) tán thấp nằm trong đường chém
    let low = 0;
    for (const tb of t.boxes) {
      if (!tb.leaf || tb.gone || low >= 2) continue;
      const g = treeBoxGeom(tb, G6);
      if (g[1] - g[4] > y + 1.1 || g[1] + g[4] < y - 1.4 || !inArc(g[0], g[2], Math.max(g[3], g[5]))) continue;
      low++; any = true; shootTree(t, tb, p.set(g[0], g[1], g[2]), dir, nrm, power * 0.6);
    }
    if (!trunk) continue;
    any = true;
    shootTree(t, trunk, hitP, dir, nrm, power);
    // thân rung: lá trên tán rụng xuống
    const crown = t.boxes.filter((b) => b.leaf && !b.gone);
    for (let n = 0; n < Math.min(5, crown.length); n++) {
      const b = crown[(Math.random() * crown.length) | 0], o = b.i * 9, d = b.b.d;
      leaves(p.set(d[o], d[o + 1] - d[o + 4] / 2, d[o + 2]), 5, [d[o + 6], d[o + 7], d[o + 8]], 1);
    }
  }
  if (any) woodHitSfx();
  return any;
}
