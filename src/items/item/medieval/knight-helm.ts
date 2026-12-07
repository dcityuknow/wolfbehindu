import * as THREE from "three";
import type { Look } from "../../profile/types";
import { T, rbox, superRound } from "../../world/smooth";
import type { HatCtx, ItemMeta } from "../types";

/** Mũ trụ hiệp sĩ: mũ kín mặt hình thùng, khe nhìn ngang + gân chữ thập, 2 cụm lỗ thở, chùm lông đỏ trên đỉnh. */
export const meta: ItemMeta = { id: "head.med.knight", slot: "head", tokenId: 81, rarity: "uncommon", vi: "Mũ trụ hiệp sĩ", en: "Knight helm" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, c: 0xa0a6ae, plume: 0xc4202a } } };

export function build({ M, h, col, numCol }: HatCtx) {
  const dark = numCol(0x0e1013);
  M.add(superRound(7.7, 8.2, 7.4, 3.4, 4.0), col(1), T(0, 3.2, -0.1));          // thân mũ hình thùng bo góc
  M.add(rbox(7.9, 0.7, 7.6, 0.3, 2), col(0.78), T(0, 7.1, -0.1));               // vành đỉnh
  M.add(rbox(7.9, 0.6, 7.6, 0.3, 2), col(0.78), T(0, -0.4, -0.1));              // vành đáy
  M.add(rbox(6.4, 0.6, 0.8, 0.2, 2), dark, T(0, 3.9, 3.5));                     // khe nhìn
  M.add(rbox(0.8, 7.2, 0.6, 0.2, 2), col(0.82), T(0, 3.2, 3.6));                // gân dọc (sống mũi)
  M.add(rbox(6.8, 0.6, 0.6, 0.2, 2), col(0.82), T(0, 5.2, 3.5));                // gân ngang trên khe
  for (const s of [-1, 1]) for (const y of [2.7, 2.0, 1.3, 0.6]) for (const x of [1.0, 1.9, 2.8]) M.add(rbox(0.36, 0.36, 0.5, 0.1, 2), dark, T(s * x, y, s * 0 + 3.15));   // lỗ thở
  for (const s of [-1, 1]) for (const y of [0.1, 6.5]) M.add(new THREE.SphereGeometry(0.22, 8, 6), numCol(0xd8dce2), T(s * 3.5, y, 3.2));   // đinh tán
  M.add(rbox(1.2, 1.2, 5.6, 0.5, 3), col(0.7), T(0, 7.7, -0.4));                // đế cắm lông
  M.add(rbox(1.5, 2.6, 5.4, 0.7, 3), numCol(h.plume ?? 0xc4202a), T(0, 8.9, -0.8));          // chùm lông đỏ
  M.add(rbox(1.5, 1.8, 3.2, 0.7, 3), numCol(h.plume ?? 0xc4202a, 0.85), T(0, 8.4, -4.0));    // đuôi lông rủ ra sau
}
