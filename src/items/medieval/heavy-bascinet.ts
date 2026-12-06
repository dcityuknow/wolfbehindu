import * as THREE from "three";
import type { Look } from "../../profile/types";
import { T, rbox } from "../../world/smooth";
import type { HatCtx, ItemMeta } from "../types";
import { wedge } from "./_kit";

/** Mũ hiệp sĩ (bascinet): chỏm nhọn, tấm che mặt góc cạnh hình mỏ chim có khe nhìn + lỗ thở, xích che cổ và hai tai, gân sống trên đỉnh. */
export const meta: ItemMeta = { id: "head.med.bascinet", slot: "head", tokenId: 83, rarity: "rare", vi: "Mũ hiệp sĩ", en: "Knight bascinet" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, c: 0x9096a0 } } };

export function build({ M, col, numCol, lathe }: HatCtx) {
  const dark = numCol(0x0c0d10), mail = numCol(0x6e737b), rivet = numCol(0xd8dce2);
  M.add(lathe([[0, 0.8], [3.95, 0.8], [4.05, 2.4], [3.85, 4.4], [3.2, 6.5], [2.2, 8.3], [0.9, 9.6], [0, 10.2]], 0.95, -0.12), col(1));   // chỏm nhọn
  M.add(rbox(0.7, 0.7, 7.0, 0.25, 2), col(1.22), T(0, 8.0, -0.6, -0.95, 0, 0));             // gân dọc sống mũ
  M.add(wedge([[0.2, 5.9], [3.4, 5.4], [4.5, 3.6], [5.6, 2.0], [4.5, 0.2], [0.2, 0.2]], 5.6, 0.3), col(0.95));   // tấm che mặt hình mỏ chim
  M.add(wedge([[0.2, 6.0], [3.5, 5.55], [3.7, 5.1], [0.2, 5.4]], 7.4, 0.2), col(0.8), T(0, 0, 0));   // gờ trán (vành trên tấm che)
  M.add(rbox(4.6, 0.5, 0.9, 0.18, 2), dark, T(0, 3.95, 4.45, -0.55, 0, 0));                 // khe nhìn
  M.add(rbox(0.7, 4.4, 0.6, 0.2, 2), col(1.22), T(0, 2.9, 4.5, -0.45, 0, 0));               // gân dọc mặt nạ
  for (const s of [-1, 1]) for (const [y, z] of [[2.5, 5.0], [1.9, 5.35], [1.3, 5.2]] as [number, number][]) for (const x of [0.9, 1.7]) M.add(new THREE.SphereGeometry(0.17, 8, 6), dark, T(s * x, y, z));   // lỗ thở
  for (const s of [-1, 1]) { M.add(rbox(1.0, 4.8, 5.8, 0.4, 3), mail, T(s * 3.85, 0.9, -0.4)); M.add(new THREE.SphereGeometry(0.3, 8, 6), rivet, T(s * 3.0, 4.2, 3.2)); }   // xích che tai + chốt bản lề
  M.add(rbox(7.6, 4.0, 1.0, 0.4, 3), mail, T(0, 0.4, -3.6));                                // xích che gáy
  M.add(rbox(8.0, 0.6, 7.7, 0.25, 2), col(0.78), T(0, 0.9, -0.1));                          // đai chân mũ
}
