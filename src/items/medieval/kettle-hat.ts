import * as THREE from "three";
import type { Look } from "../../profile/types";
import { T } from "../../world/smooth";
import type { HatCtx, ItemMeta } from "../types";

/** Mũ sắt gai: mũ vành rộng (kettle hat) gắn gai — một gai lớn trên đỉnh, vòng gai quanh chỏm, đinh tán + gai nhỏ dọc mép vành. */
export const meta: ItemMeta = { id: "head.med.kettle", slot: "head", tokenId: 85, rarity: "uncommon", vi: "Mũ sắt gai", en: "Spiked kettle hat" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, c: 0x8e949c } } };

export function build({ M, col, numCol, lathe }: HatCtx) {
  const rivet = numCol(0xd8dce2), spike = numCol(0xc2c8d0);
  M.add(lathe([[0, 4.4], [3.95, 4.4], [4.05, 5.6], [3.6, 7.2], [2.5, 8.6], [1.0, 9.3], [0, 9.4]], 0.92, -0.15), col(1));   // chỏm
  M.add(lathe([[0, 5.0], [4.0, 4.9], [5.6, 4.3], [6.8, 3.7], [7.0, 4.0], [5.8, 4.8], [4.2, 5.5], [0, 5.5]], 1, 0.05), col(0.85));   // vành rộng cụp
  M.add(lathe([[3.95, 4.9], [4.25, 4.9], [4.3, 5.4], [4.0, 5.4]], 0.92, -0.15), col(0.7));   // dải chân chỏm
  M.add(new THREE.ConeGeometry(0.6, 3.4, 10), spike, T(0, 11.0, -0.15));                  // gai lớn trên đỉnh
  M.add(new THREE.CylinderGeometry(0.8, 1.0, 0.7, 10), col(0.7), T(0, 9.5, -0.15));        // đế gai
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; M.add(new THREE.ConeGeometry(0.45, 2.2, 8), spike, T(Math.sin(a) * 3.5, 7.0, Math.cos(a) * 3.2 - 0.15, Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5)); }   // vòng gai quanh chỏm
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, r = 6.5; M.add(i % 2 ? new THREE.SphereGeometry(0.28, 8, 6) : new THREE.ConeGeometry(0.3, 1.1, 8), i % 2 ? rivet : spike, T(Math.sin(a) * r, 3.95 + (i % 2 ? 0 : 0.5), Math.cos(a) * r - 0.1)); }   // đinh + gai mép vành
}
