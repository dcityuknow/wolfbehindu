import * as THREE from "three";
import type { Look } from "../../profile/types";
import { T, rbox } from "../../world/smooth";
import type { HatCtx, ItemMeta } from "../types";
import { wedge } from "./_kit";

/** Mũ thánh hiệp (barbute): thép sáng viền vàng, khoét chữ T hở mặt, gờ trán + sống mũi vàng, má che góc cạnh, gân vàng dọc đỉnh. */
export const meta: ItemMeta = { id: "head.med.visored", slot: "head", tokenId: 86, rarity: "epic", vi: "Mũ thánh hiệp", en: "Holy paladin barbute" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, c: 0x9aa0aa } } };

export function build({ M, col, numCol, lathe }: HatCtx) {
  const gold = numCol(0xb88f28), goldHi = numCol(0xe0b83a), rivet = numCol(0xe8ecf2);
  M.add(lathe([[0, 1.4], [4.1, 1.4], [4.1, 3.4], [3.85, 5.4], [3.0, 7.2], [1.6, 8.2], [0, 8.4]], 0.96, -0.1), col(1));   // chỏm mũ
  for (const s of [-1, 1]) {
    M.add(wedge([[-3.0, 4.6], [2.0, 4.6], [3.6, 2.6], [3.0, -0.3], [-3.0, -0.3]], 1.7, 0.3), col(0.92), T(s * 3.0, 0, 0.1, 0, s * -0.12, 0));   // má che bên
    M.add(wedge([[-3.0, 0.0], [3.1, 0.0], [3.15, -0.5], [-3.0, -0.5]], 1.9, 0.15), gold, T(s * 3.0, 0, 0.1, 0, s * -0.12, 0));   // viền vàng mép má
  }
  M.add(wedge([[0.4, 5.5], [3.5, 5.1], [4.3, 4.3], [3.6, 3.9], [0.4, 3.9]], 6.6, 0.3), col(0.88));   // tấm trán che trên mắt
  M.add(wedge([[3.6, 4.9], [4.55, 4.2], [4.3, 3.85], [3.4, 4.4]], 6.9, 0.1), gold);                  // gờ trán vàng
  M.add(wedge([[3.7, 4.5], [4.5, 2.4], [3.9, 2.0], [3.3, 3.8]], 1.0, 0.1), gold);                   // sống mũi vàng (nét dọc của chữ T)
  M.add(new THREE.SphereGeometry(0.42, 10, 8), goldHi, T(0, 4.5, 4.1));                               // ngọc nối chữ T
  M.add(rbox(1.0, 1.0, 8.0, 0.3, 2), gold, T(0, 8.2, -0.1));                                         // gân vàng dọc đỉnh
  M.add(rbox(7.4, 0.8, 7.4, 0.3, 2), gold, T(0, 1.4, -0.1));                                         // viền vàng chân mũ (sau gáy)
  M.add(wedge([[-3.6, 2.4], [-3.4, 0.0], [-5.4, -0.6], [-4.6, 2.2]], 6.6, 0.25), col(0.8));         // tấm che gáy
  for (const s of [-1, 1]) for (const [y, z] of [[3.6, 1.6], [2.0, 2.4], [0.6, 2.4]] as [number, number][]) M.add(new THREE.SphereGeometry(0.26, 8, 6), rivet, T(s * 3.95, y, z));   // đinh tán má
}
