import type { Look } from "../../profile/types";
import { T, rbox, superRound } from "../../world/smooth";
import type { HatCtx, ItemMeta } from "../types";

/** Mũ barbuta: vỏ trùm đầu, má giáp hai bên, mở mặt hình chữ Y/T với sống mũi, đuôi che gáy. */
export const meta: ItemMeta = { id: "head.med.barbuta", slot: "head", tokenId: 84, rarity: "rare", vi: "Mũ barbuta", en: "Barbuta helm" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, c: 0x8a9098 } } };

export function build({ M, col, numCol }: HatCtx) {
  M.add(superRound(7.5, 5.8, 7.1, 2.6, 3.0), col(1), T(0, 5.1, -0.1));          // vỏ trùm đầu
  for (const s of [-1, 1]) M.add(rbox(1.0, 5.6, 3.8, 0.4, 3), col(0.9), T(s * 3.65, 2.2, 0.5));   // má giáp
  M.add(rbox(0.9, 3.8, 0.7, 0.25, 2), col(0.78), T(0, 2.5, 3.5));                // sống mũi
  M.add(rbox(5.8, 0.7, 0.7, 0.25, 2), col(0.78), T(0, 3.55, 3.45));              // gờ lông mày (đầu chữ T)
  M.add(rbox(7.0, 3.6, 1.2, 0.4, 3), col(0.85), T(0, 1.9, -3.1));                // che gáy
  M.add(rbox(0.7, 0.6, 7.0, 0.2, 2), col(0.78), T(0, 8.0, -0.1));                // sống nẹp
  for (const s of [-1, 1]) M.add(rbox(0.5, 0.5, 0.4, 0.15, 2), numCol(0xd9b13b), T(s * 3.7, 4.5, 2.2));   // đinh vàng
}
