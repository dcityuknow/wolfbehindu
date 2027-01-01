import { treesNear, POSTS } from "./shootable";

/** Vật đứng yên mà LIÊN HOÀN TRẢM lướt tới được: cây còn đứng + cọc gỗ, gần trước. `y` = chân vật, `r` = bán kính thân. */
export interface FlurryProp { x: number; y: number; z: number; r: number; post: boolean }
export function flurryProps(x: number, y: number, z: number, range: number, max: number): FlurryProp[] {
  if (max <= 0) return [];
  const all: FlurryProp[] = treesNear(x, z, range).filter((t) => !t.felled && t.boxes.some((b) => !b.leaf && !b.gone))
    .map((t) => ({ x: t.x, y: t.y0, z: t.z, r: Math.min(1.5, t.tw / 2), post: false }));
  for (const p of POSTS) all.push({ ...p, post: true });
  const d = (p: FlurryProp) => Math.hypot(p.x - x, p.z - z);
  return all.filter((p) => d(p) <= range && Math.abs(p.y - y) <= 2.2).sort((a, b) => d(a) - d(b)).slice(0, max);
}
