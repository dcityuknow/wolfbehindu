import * as THREE from "three";
import type { Look } from "../../profile/types";
import { T, superRound } from "../../world/smooth";
import type { HatCtx, ItemMeta } from "../types";

/** Mũ nồi Noel: mũ nồi đỏ lệch một bên, viền lông trắng quanh chân mũ, bông tuyết trắng li ti trên mặt, 2 chuông vàng bên tai. */
export const meta: ItemMeta = { id: "head.xmas.beret", slot: "head", tokenId: 69, rarity: "uncommon", vi: "Mũ nồi Noel", en: "Noel Beret" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, c: 0xb01820 } } };

export function build({ M, col, numCol, lathe }: HatCtx) {
  const white = numCol(0xf4f4f0), gold = numCol(0xffd23f);
  M.add(superRound(8.8, 2.5, 8.6, 2.1, 3.2), col(1), T(0.6, 6.0, -0.2, 0.05, 0, -0.14));     // đĩa mũ nồi
  M.add(lathe([[3.3, 4.55], [3.95, 4.55], [4.0, 5.4], [3.4, 5.4]], 0.92, -0.15), white);        // viền lông trắng
  M.add(new THREE.SphereGeometry(0.4, 8, 6), col(0.8), T(0.9, 7.35, -0.2));                     // núm
  for (const [x, y, z] of [[-1.6, 7.0, 1.0], [1.6, 7.2, -1.5], [3.0, 6.6, 1.2], [-3.0, 6.4, -0.6], [0.4, 7.2, 1.6], [-0.8, 7.2, -2.2]]) M.add(new THREE.SphereGeometry(0.38, 8, 6), white, T(x, y, z));   // bông tuyết
  for (const [x, y, z] of [[3.9, 4.6, 1.4], [3.7, 4.3, 2.2]]) M.add(new THREE.SphereGeometry(0.5, 10, 8), gold, T(x, y, z));   // chuông vàng
}
