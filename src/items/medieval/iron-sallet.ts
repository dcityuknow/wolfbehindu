import * as THREE from "three";
import type { Look } from "../../profile/types";
import { T, rbox } from "../../world/smooth";
import type { HatCtx, ItemMeta } from "../types";
import { archPts, wedge } from "./_kit";

/** Mũ sắt: chỏm tròn hở mặt, đai sắt quanh chân, gân nổi vắt qua đỉnh theo cả hai chiều, đinh tán, tấm che gáy loe ra sau + vành che trán. */
export const meta: ItemMeta = { id: "head.med.sallet", slot: "head", tokenId: 82, rarity: "uncommon", vi: "Mũ sắt", en: "Iron cap" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, c: 0x8c929c } } };

export function build({ M, col, numCol, lathe }: HatCtx) {
  const rivet = numCol(0xcfd4dc);
  M.add(lathe([[0, 1.4], [3.9, 1.4], [4.1, 1.6], [4.05, 3.6], [3.7, 5.2], [2.8, 6.7], [1.4, 7.6], [0, 7.8]], 0.97, -0.1), col(1));   // chỏm tròn
  M.add(lathe([[3.95, 1.3], [4.35, 1.3], [4.4, 2.7], [4.02, 2.7]], 0.97, -0.1), col(0.72));  // đai sắt quanh chân mũ
  for (const p of archPts(3.7, -0.1, 4.1, 4.0)) M.add(rbox(0.75, 0.6, 1.5, 0.22, 2), col(1.18), T(0, p.y, p.z, p.a, 0, 0));   // gân dọc đỉnh
  for (const p of archPts(3.7, -0.1, 4.1, 4.0, 7, 0.95)) M.add(rbox(1.5, 0.6, 0.75, 0.22, 2), col(1.1), T(p.z, p.y, -0.1, 0, 0, -p.a));   // gân ngang (từ tai sang tai)
  M.add(new THREE.SphereGeometry(0.5, 10, 8), col(1.25), T(0, 7.9, -0.1));                  // núm đỉnh
  M.add(wedge([[-4.2, 2.9], [-3.2, 2.6], [-3.4, 0.2], [-5.8, -0.4]], 7.4, 0.25), col(0.85));   // tấm che gáy loe ra sau
  M.add(rbox(7.8, 0.7, 1.1, 0.3, 2), col(0.82), T(0, 2.9, 4.0));                            // vành che trán
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; if (Math.cos(a) > 0.2 && Math.abs(Math.sin(a)) < 0.5) continue; M.add(new THREE.SphereGeometry(0.24, 8, 6), rivet, T(Math.sin(a) * 4.42, 2.0, Math.cos(a) * 4.3 - 0.1)); }   // đinh tán quanh đai
}
