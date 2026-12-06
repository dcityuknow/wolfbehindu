import type { Look } from "../../profile/types";
import { T, rbox, superRound } from "../../world/smooth";
import type { HatCtx, ItemMeta } from "../types";

/** Mũ ushanka ông già Noel: chỏm đỏ, hai tai + dải trán + vành sau bằng lông trắng, huy hiệu sao vàng trên nền đỏ ở trán. */
export const meta: ItemMeta = { id: "head.xmas.ushanka", slot: "head", tokenId: 71, rarity: "rare", vi: "Mũ ushanka ông già Noel", en: "Santa Ushanka" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, c: 0xc4202a } } };

export function build({ M, col, numCol }: HatCtx) {
  const fur = numCol(0xf4f4f0), fur2 = numCol(0xe4e4de);
  M.add(superRound(8.2, 3.6, 8.5, 2.6, 3.2), col(1), T(0, 6.4, -0.1));                           // chỏm đỏ
  for (const s of [-1, 1]) M.add(rbox(1.9, 4.8, 4.4, 0.7, 3), fur, T(s * 3.95, 3.7, -0.4));      // 2 tai lông trắng
  M.add(rbox(6.8, 2.6, 1.6, 0.7, 3), fur2, T(0, 4.6, -3.35));                                    // vành sau
  M.add(rbox(7.2, 1.3, 1.8, 0.5, 3), fur, T(0, 5.0, 2.75));                                      // dải lông trước trán
  M.add(rbox(2.2, 2.2, 0.4, 0.2, 2), numCol(0xc4202a, 0.8), T(0, 6.5, 4.3));                     // nền huy hiệu
  M.add(rbox(1.5, 1.5, 0.4, 0.2, 2), numCol(0xffd23f), T(0, 6.5, 4.5, 0, 0, Math.PI / 4));        // sao vàng (hình thoi)
  M.add(rbox(1.7, 0.45, 0.4, 0.15, 2), numCol(0xffd23f), T(0, 6.5, 4.52));
  M.add(rbox(0.45, 1.7, 0.4, 0.15, 2), numCol(0xffd23f), T(0, 6.5, 4.52));
}
