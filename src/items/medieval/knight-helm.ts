import * as THREE from "three";
import type { Look } from "../../profile/types";
import { T, rbox, superRound } from "../../world/smooth";
import type { HatCtx, ItemMeta } from "../types";

/** Mũ hiệp thần: mũ trụ kín mặt bằng thép sáng (gốc: sallet có mỏ của repo KnigtFreejs) — khe nhìn ngang, gân chữ thập, mỏ lỗ thở, đinh tán, chùm lông đỏ vắt ra sau. */
export const meta: ItemMeta = { id: "head.med.knight", slot: "head", tokenId: 81, rarity: "uncommon", vi: "Mũ hiệp thần", en: "Divine knight helm" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, c: 0x9aa0aa, plume: 0xc4202a } } };

export function build({ M, h, col, numCol }: HatCtx) {
  const dark = numCol(0x0a0b0d), rivet = numCol(0xcfd4dc), red = h.plume ?? 0xc4202a;
  M.add(superRound(7.6, 8.4, 7.4, 3.2, 4.4), col(1), T(0, 3.2, -0.1));                    // thân mũ hình thùng
  M.add(rbox(7.0, 0.8, 6.8, 0.3, 2), col(1.12), T(0, 7.25, -0.1));                         // nắp đỉnh phẳng
  M.add(rbox(8.0, 0.7, 7.8, 0.3, 2), col(0.72), T(0, 5.3, -0.1));                          // đai trán
  M.add(rbox(8.0, 0.7, 7.8, 0.3, 2), col(0.72), T(0, -0.3, -0.1));                         // đai cổ
  M.add(rbox(5.8, 3.0, 1.8, 0.6, 3), col(0.92), T(0, 1.9, 3.35, -0.3, 0, 0));              // mỏ che miệng nhô ra trước
  M.add(rbox(6.6, 0.55, 0.9, 0.2, 2), dark, T(0, 3.95, 3.6));                              // khe nhìn
  M.add(rbox(0.9, 7.4, 0.7, 0.25, 2), col(1.2), T(0, 3.1, 3.75));                          // gân dọc sống mũi
  M.add(rbox(7.2, 0.55, 0.7, 0.2, 2), col(1.2), T(0, 5.5, 3.5));                           // gân ngang trán
  for (const s of [-1, 1]) for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) M.add(rbox(0.38, 0.38, 0.6, 0.12, 2), dark, T(s * (1.2 + c * 0.9), 2.5 - r * 0.6, 4.1 - r * 0.1, -0.3, 0, 0));   // lỗ thở trên mỏ
  for (const s of [-1, 1]) for (const y of [0.2, 3.1, 6.4]) M.add(new THREE.SphereGeometry(0.26, 8, 6), rivet, T(s * 3.75, y, 3.15));   // đinh tán mép
  M.add(rbox(1.4, 1.0, 5.6, 0.45, 3), col(0.7), T(0, 7.9, -0.4));                          // đế cắm lông
  const f = (k: number) => numCol(red, 1.05 - k * 0.07);
  for (let n = 0; n < 5; n++) M.add(rbox(1.8 - n * 0.1, 3.4 - n * 0.4, 2.2, 0.8, 3), f(n), T(0, 9.3 - n * 0.7, 2.0 - n * 1.6, 0.2 * n, 0, 0));   // chùm lông đỏ nhiều lớp rủ ra sau
}
