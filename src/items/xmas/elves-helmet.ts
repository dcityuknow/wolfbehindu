import * as THREE from "three";
import type { Look } from "../../profile/types";
import { T, tube } from "../../world/smooth";
import type { HatCtx, ItemMeta } from "../types";

/** Mũ sắt chú lùn: chỏm xanh lá, dải đỏ quanh chân, cặp gạc tuần lộc nâu 3 nhánh có chuông vàng, huy hiệu vàng trước trán. */
export const meta: ItemMeta = { id: "head.xmas.elf", slot: "head", tokenId: 72, rarity: "rare", vi: "Mũ sắt chú lùn", en: "Elves Helmet" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, c: 0x2a7a34 } } };

export function build({ M, col, numCol, lathe, V }: HatCtx) {
  const brown = numCol(0x6b4423), gold = numCol(0xffd23f);
  M.add(lathe([[0, 4.7], [4.0, 4.7], [4.1, 5.6], [3.7, 6.9], [2.7, 7.9], [1.2, 8.4], [0, 8.5]], 0.92, -0.2), col(1));   // chỏm xanh
  M.add(lathe([[3.9, 4.85], [4.3, 4.85], [4.35, 5.5], [3.95, 5.5]], 0.92, -0.2), numCol(0xd02a2a));                      // dải đỏ
  for (const s of [-1, 1]) {
    M.add(tube([V(s * 2.5, 7.4, -0.4), V(s * 3.4, 9.0, -0.5), V(s * 4.4, 10.6, -0.5)], 0.32, 12, 6), brown);         // thân gạc
    M.add(tube([V(s * 3.4, 9.0, -0.5), V(s * 2.5, 10.2, -0.3), V(s * 2.3, 11.2, -0.2)], 0.24, 10, 6), brown);        // nhánh trong
    M.add(tube([V(s * 3.9, 9.9, -0.5), V(s * 5.2, 10.4, -0.5), V(s * 5.7, 11.3, -0.5)], 0.22, 10, 6), brown);        // nhánh ngoài
    M.add(new THREE.SphereGeometry(0.4, 10, 8), gold, T(s * 4.4, 10.7, -0.5));                                        // chuông ở đầu gạc
  }
  M.add(new THREE.SphereGeometry(0.55, 12, 8), gold, T(0, 5.1, 4.1));                                                  // huy hiệu vàng
}
