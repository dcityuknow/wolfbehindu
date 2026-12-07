import type { Look } from "../../profile/types";
import { T, rbox, superRound } from "../../world/smooth";
import type { HatCtx, ItemMeta } from "../types";

/** Mũ bascinet nặng: chỏm nhọn, mặt nạ che mặt có khe + lỗ thở, giáp xích che hai tai và gáy. */
export const meta: ItemMeta = { id: "head.med.bascinet", slot: "head", tokenId: 83, rarity: "rare", vi: "Mũ bascinet nặng", en: "Heavy bascinet" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, c: 0x8a9098 } } };

export function build({ M, col, numCol, lathe }: HatCtx) {
  const dark = numCol(0x101215), mail = numCol(0x6a6e76);
  M.add(lathe([[0, 3.3], [3.95, 3.3], [4.0, 5.0], [3.4, 6.8], [2.2, 8.4], [1.0, 9.5], [0, 10.0]], 0.95, -0.12), col(1));   // chỏm nhọn
  M.add(superRound(5.6, 3.8, 2.8, 2.2, 2.5), col(0.9), T(0, 3.1, 3.05));        // mặt nạ che mặt
  M.add(rbox(4.6, 0.45, 0.6, 0.15, 2), dark, T(0, 3.7, 4.3));                    // khe nhìn
  for (const x of [-1.5, -0.75, 0.75, 1.5]) for (const y of [2.5, 1.8]) M.add(rbox(0.3, 0.3, 0.5, 0.1, 2), dark, T(x, y, 4.3));   // lỗ thở
  for (const s of [-1, 1]) M.add(rbox(1.0, 4.4, 5.6, 0.4, 3), mail, T(s * 3.75, 1.5, -0.5));   // xích che tai
  M.add(rbox(7.2, 3.8, 1.0, 0.4, 3), mail, T(0, 1.6, -3.4));                     // xích che gáy
  M.add(rbox(0.6, 0.6, 5.0, 0.2, 2), col(0.78), T(0, 7.2, -0.1, -0.5, 0, 0));    // sống nẹp
}
