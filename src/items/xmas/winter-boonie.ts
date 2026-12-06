import * as THREE from "three";
import type { Look } from "../../profile/types";
import { T, rbox } from "../../world/smooth";
import type { HatCtx, ItemMeta } from "../types";

/** Mũ tai bèo mùa đông: mũ vành rộng màu kem, dải xanh lá cài cành ô rô (lá xanh + quả đỏ), vài vệt tuyết trên vành. */
export const meta: ItemMeta = { id: "head.xmas.boonie", slot: "head", tokenId: 70, rarity: "uncommon", vi: "Mũ tai bèo mùa đông", en: "Winter Boonie" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, c: 0xe6dcc0 } } };

export function build({ M, col, numCol, lathe }: HatCtx) {
  M.add(lathe([[0, 4.9], [3.8, 4.9], [4.0, 5.6], [3.8, 6.7], [2.9, 7.6], [1.2, 8.0], [0, 8.05]], 0.9, -0.2), col(1));          // chỏm
  M.add(lathe([[0, 5.15], [5.6, 4.85], [6.9, 4.35], [7.0, 4.58], [6.0, 5.2], [4.0, 5.4], [0, 5.4]], 1, 0.05), col(0.9));     // vành rộng
  M.add(lathe([[3.95, 5.4], [4.15, 5.4], [4.2, 5.95], [3.98, 5.95]], 0.9, -0.2), numCol(0x2a7a34));                           // dải xanh
  for (const [x, z, r] of [[1.6, 3.7, 0.5], [2.8, 3.2, 0.2], [3.6, 2.4, -0.3]]) M.add(rbox(1.4, 0.35, 0.8, 0.15, 2), numCol(0x2a7a34), T(x, 5.95, z, 0, r, 0.2));   // lá ô rô
  for (const [x, z] of [[2.3, 3.75], [2.9, 3.5]]) M.add(new THREE.SphereGeometry(0.32, 10, 8), numCol(0xd02a2a), T(x, 6.15, z));   // quả đỏ
  for (const [x, y, z] of [[-4.5, 4.9, 3.0], [5.0, 4.7, -1.0], [-1.5, 5.4, -5.0]]) M.add(new THREE.SphereGeometry(0.5, 8, 6), numCol(0xffffff), T(x, y, z));   // tuyết trên vành
}
