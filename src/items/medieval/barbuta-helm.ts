import * as THREE from "three";
import type { Look } from "../../profile/types";
import { T, rbox } from "../../world/smooth";
import type { HatCtx, ItemMeta } from "../types";

/** Mũ vương miện: mũ thép sáng viền vàng, vòng vương miện vàng 5 chóp gắn ngọc đỏ / xanh, má che có viền vàng, mũi vàng. */
export const meta: ItemMeta = { id: "head.med.barbuta", slot: "head", tokenId: 84, rarity: "rare", vi: "Mũ vương miện", en: "Crowned helm" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, c: 0xa4aab4 } } };

export function build({ M, col, numCol, lathe }: HatCtx) {
  const gold = numCol(0xb88f28), goldHi = numCol(0xe0b83a), ruby = numCol(0xc4202a), sapph = numCol(0x2a56c8), rivet = numCol(0xe8ecf2);
  M.add(lathe([[0, 0.3], [4.05, 0.3], [4.1, 2.8], [3.85, 4.8], [3.0, 6.4], [1.6, 7.2], [0, 7.4]], 0.96, -0.1), col(1));                     // chỏm mũ
  for (const s of [-1, 1]) { M.add(rbox(1.5, 5.4, 4.6, 0.6, 3), col(0.9), T(s * 3.5, 0.9, 1.0)); M.add(rbox(0.4, 5.2, 4.4, 0.2, 2), gold, T(s * 4.2, 0.9, 1.0)); }   // má che + viền vàng
  M.add(rbox(1.0, 3.6, 0.8, 0.3, 2), gold, T(0, 2.5, 3.7));                                 // mũi vàng
  M.add(rbox(7.6, 0.8, 7.4, 0.3, 2), gold, T(0, 0.1, -0.1));                                // viền vàng chân mũ
  M.add(rbox(6.4, 0.7, 1.0, 0.3, 2), col(0.78), T(0, 4.4, 3.4));                            // đai trán
  M.add(rbox(6.4, 2.6, 1.0, 0.4, 3), col(0.8), T(0, 1.2, -3.7));                            // tấm che gáy
  M.add(new THREE.CylinderGeometry(4.15, 4.3, 1.2, 28, 1, true), gold, T(0, 6.0, -0.1, 0, 0, 0, 1, 1, 0.97));   // vòng vương miện
  M.add(new THREE.CylinderGeometry(4.3, 4.3, 0.35, 28), goldHi, T(0, 5.4, -0.1, 0, 0, 0, 1, 1, 0.97));   // gờ dưới vương miện
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i / 5) * Math.PI * 2 + Math.PI / 5, x = Math.sin(a + Math.PI / 2) * 4.0, z = Math.cos(a + Math.PI / 2) * 3.9 - 0.1;
    M.add(new THREE.ConeGeometry(0.75, 2.6, 4), goldHi, T(x, 7.9, z, 0, a, 0));             // chóp vương miện
    M.add(new THREE.SphereGeometry(0.32, 10, 8), i % 2 ? sapph : ruby, T(x, 6.1, z + (z > 0 ? 0.25 : -0.25)));   // ngọc gắn vòng
    M.add(new THREE.SphereGeometry(0.22, 8, 6), rivet, T(x, 9.3, z));                       // hạt ngọc trên chóp
  }
  for (const s of [-1, 1]) for (const y of [-0.8, 1.2, 3.0]) M.add(new THREE.SphereGeometry(0.24, 8, 6), rivet, T(s * 4.25, y, 1.3));
}
