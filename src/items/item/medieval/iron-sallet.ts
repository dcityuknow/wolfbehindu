import * as THREE from "three";
import type { Look } from "../../profile/types";
import { T, rbox, superRound } from "../../world/smooth";
import type { HatCtx, ItemMeta } from "../types";

/** Mũ sallet sắt: chỏm tròn trơn, vành che mắt phía trước, đuôi dài che gáy, sống nẹp dọc đỉnh. */
export const meta: ItemMeta = { id: "head.med.sallet", slot: "head", tokenId: 82, rarity: "uncommon", vi: "Mũ sallet sắt", en: "Iron sallet" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, c: 0x9aa0a8 } } };

export function build({ M, col, numCol }: HatCtx) {
  M.add(superRound(7.3, 5.4, 7.1, 2.6, 3.0), col(1), T(0, 5.9, -0.15));         // chỏm tròn
  M.add(rbox(7.0, 1.0, 1.4, 0.4, 3), col(0.8), T(0, 3.55, 3.0, 0.2, 0, 0));      // vành / lưỡi che mắt
  M.add(rbox(5.8, 2.6, 1.5, 0.5, 3), col(0.86), T(0, 3.3, -3.75, 0.4, 0, 0));    // đuôi che gáy
  M.add(rbox(0.7, 0.6, 6.9, 0.2, 2), col(0.78), T(0, 8.6, -0.15));               // sống nẹp
  for (const s of [-1, 1]) {
    M.add(new THREE.SphereGeometry(0.28, 8, 6), numCol(0xd8dce2), T(s * 3.5, 4.4, 1.8));
    M.add(new THREE.SphereGeometry(0.28, 8, 6), numCol(0xd8dce2), T(s * 3.3, 3.8, -2.4));
  }
}
