import * as THREE from "three";
import type { Look } from "../../profile/types";
import { T } from "../../world/smooth";
import type { HatCtx, ItemMeta } from "../types";

/** Snow Cap — mũ ông già Noel: chóp nón đỏ gập rủ ra sau, viền lông trắng quanh trán, cục bông trắng ở đuôi mũ. */
export const meta: ItemMeta = { id: "head.xmas.santa", slot: "head", tokenId: 73, rarity: "uncommon", vi: "Mũ ông già Noel", en: "Snow Cap" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, c: 0xc4202a } } };

export function build({ M, col, numCol, lathe }: HatCtx) {
  const fur = numCol(0xf4f4f0);
  M.add(lathe([[0, 4.95], [4.05, 4.95], [3.9, 6.0], [3.3, 6.9], [2.5, 7.4], [0, 7.6]], 0.95, -0.35), col(1));                                  // thân mũ
  M.add(lathe([[0, 0], [2.4, 0], [1.9, 1.4], [1.2, 2.6], [0.6, 3.5], [0, 3.9]], 1, 0), col(0.95), T(0, 6.8, -1.2, -0.95, 0, 0));                 // chóp nón gập ra sau
  M.add(lathe([[3.7, 4.65], [4.35, 4.65], [4.4, 5.55], [3.8, 5.55]], 0.96, -0.2), fur);                                                          // viền lông
  M.add(new THREE.SphereGeometry(1.0, 14, 10), fur, T(0, 8.7, -5.0));                                                                           // cục bông
}
