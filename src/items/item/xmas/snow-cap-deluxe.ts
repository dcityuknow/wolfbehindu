import * as THREE from "three";
import type { Look } from "../../profile/types";
import { T, extrude, rrect } from "../../world/smooth";
import type { HatCtx, ItemMeta } from "../types";

/** Snow Cap Deluxe: mũ lưỡi trai đỏ phủ lớp tuyết dày trên đỉnh, vài cục tuyết rơi trên chỏm, lưỡi trai đỏ sẫm. */
export const meta: ItemMeta = { id: "head.xmas.snowcap", slot: "head", tokenId: 74, rarity: "epic", vi: "Mũ lưỡi trai tuyết", en: "Snow Cap Deluxe" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, c: 0xc4202a } } };

export function build({ M, col, numCol, lathe }: HatCtx) {
  M.add(lathe([[0, 4.5], [3.78, 4.5], [3.92, 5.2], [3.74, 6.3], [2.95, 7.4], [1.5, 8.05], [0, 8.25]], 0.9, -0.2), col(1));           // chỏm đỏ
  M.add(extrude(rrect(5.8, 3.4, 1.4), 0.45, 0.15), numCol(0x8a1218), T(0, 4.75, 4.5, Math.PI / 2 + 0.22, 0, 0));                       // lưỡi trai
  M.add(lathe([[0, 7.05], [2.5, 6.95], [3.15, 6.9], [2.6, 7.7], [1.5, 8.25], [0, 8.5]], 0.9, -0.2), numCol(0xf2f6ff));                  // lớp tuyết dày trên đỉnh
  for (const [x, y, z] of [[-3.1, 6.0, 1.2], [2.9, 5.7, 1.8], [1.0, 7.6, 2.4], [-1.8, 6.8, -2.6]]) M.add(new THREE.SphereGeometry(0.6, 10, 8), numCol(0xffffff), T(x, y, z));   // cục tuyết
}
