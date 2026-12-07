import type { Look } from "../../profile/types";
import { T, rbox, superRound } from "../../world/smooth";
import type { HatCtx, ItemMeta } from "../types";

/** Mũ barbuta che mặt: barbuta có tấm che mặt hạ xuống (khe nhìn), viền vàng chữ thập ở trán và sống nẹp vàng. */
export const meta: ItemMeta = { id: "head.med.visored", slot: "head", tokenId: 86, rarity: "epic", vi: "Mũ barbuta che mặt", en: "Visored barbute" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, c: 0x9aa0a8, gold: 0xd9b13b } } };

export function build({ M, h, col, numCol }: HatCtx) {
  const gold = numCol(h.gold ?? 0xd9b13b), dark = numCol(0x101215);
  M.add(superRound(7.5, 5.8, 7.1, 2.6, 3.0), col(1), T(0, 5.1, -0.1));          // vỏ trùm
  for (const s of [-1, 1]) M.add(rbox(1.0, 5.6, 3.8, 0.4, 3), col(0.9), T(s * 3.65, 2.2, 0.5));   // má giáp
  M.add(rbox(7.0, 3.6, 1.2, 0.4, 3), col(0.85), T(0, 1.9, -3.1));                // che gáy
  M.add(superRound(5.8, 3.6, 2.2, 2.2, 2.5), col(0.92), T(0, 2.9, 3.1));         // tấm che mặt
  M.add(rbox(4.8, 0.45, 0.6, 0.15, 2), dark, T(0, 3.5, 4.05));                   // khe nhìn
  M.add(rbox(0.9, 3.2, 0.5, 0.2, 2), gold, T(0, 1.9, 4.1));                      // sống vàng dọc tấm che
  M.add(rbox(6.6, 0.6, 0.7, 0.2, 2), gold, T(0, 5.3, 3.45));                     // viền vàng ngang trán
  M.add(rbox(0.7, 3.4, 0.6, 0.2, 2), gold, T(0, 6.9, 3.2, -0.3, 0, 0));          // vạch vàng dọc trán (chữ thập)
  M.add(rbox(0.7, 0.6, 7.0, 0.2, 2), gold, T(0, 8.05, -0.1));                    // sống nẹp vàng
}
