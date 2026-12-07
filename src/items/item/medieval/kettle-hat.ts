import * as THREE from "three";
import type { Look } from "../../profile/types";
import { T } from "../../world/smooth";
import type { HatCtx, ItemMeta } from "../types";

/** Mũ vành sắt (kettle hat): chỏm tròn + vành rộng hơi cụp xuống như chiếc nón sắt, có đinh tán quanh chân chỏm. */
export const meta: ItemMeta = { id: "head.med.kettle", slot: "head", tokenId: 85, rarity: "uncommon", vi: "Mũ vành sắt", en: "Kettle hat" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, c: 0x8e949c } } };

export function build({ M, col, numCol, lathe }: HatCtx) {
  M.add(lathe([[0, 4.7], [3.9, 4.7], [4.0, 5.6], [3.5, 7.0], [2.4, 8.0], [1.0, 8.5], [0, 8.6]], 0.92, -0.15), col(1));   // chỏm
  M.add(lathe([[0, 5.1], [4.0, 5.0], [6.0, 4.4], [7.7, 3.6], [7.9, 3.9], [6.3, 4.8], [4.2, 5.5], [0, 5.5]], 1, 0.05), col(0.85));   // vành rộng cụp
  M.add(lathe([[3.95, 5.1], [4.2, 5.1], [4.25, 5.55], [4.0, 5.55]], 0.92, -0.15), col(0.7));   // dải chân chỏm
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; M.add(new THREE.SphereGeometry(0.22, 8, 6), numCol(0xd8dce2), T(Math.sin(a) * 4.25, 5.35, Math.cos(a) * 4.0 * 0.92 - 0.15)); }
  M.add(new THREE.SphereGeometry(0.5, 10, 8), col(0.8), T(0, 8.7, -0.15));       // núm đỉnh
}
