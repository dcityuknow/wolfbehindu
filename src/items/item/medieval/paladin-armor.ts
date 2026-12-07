import type { Look } from "../../profile/types";
import type { ItemMeta, OutfitCtx } from "../types";

/** Giáp hiệp sĩ thánh: giáp thép đen, thánh giá vàng trên ngực, viền vàng, áo choàng ngắn đen sau lưng. */
export const meta: ItemMeta = { id: "outfit.med.paladin", slot: "outfit", tokenId: 76, rarity: "uncommon", vi: "Giáp hiệp sĩ thánh", en: "Paladin armor" };
export const look: Look = { t: "def", def: { uni: { pal: [0x2a2c32, 0x3a3d46, 0x1c1d22, 0x4a4d58], kind: "pix", seed: 511 }, vest: null, pouch: null, tabs: null, boots: 0x1c1d22, belt: 0xd9b13b, knee: false, outfitItem: meta.id } };

const STEEL = 0x30333b, STEEL_LT = 0x4a4d58, BLACK = 0x15161a, GOLD = 0xd9b13b;
export function build({ g, armL, armR, legL, legR, part }: OutfitCtx) {
  const t = part(g);
  t.box(0, 19.2, 2.35, 8.4, 8, 0.8, STEEL);
  t.box(0, 19.2, 2.85, 1.3, 6.6, 0.4, GOLD);          // thánh giá: thanh dọc
  t.box(0, 20.6, 2.85, 4.6, 1.3, 0.4, GOLD);          // thánh giá: thanh ngang
  t.box(0, 23.2, 0, 9, 1.6, 5, STEEL_LT);             // gorget (giáp cổ)
  t.box(0, 23.9, 0, 9.2, 0.5, 5.2, GOLD);
  t.box(0, 19.2, -2.35, 8.4, 8, 0.8, STEEL);
  t.box(0, 14.3, 0, 8.8, 1.6, 4.8, GOLD);             // thắt lưng vàng
  t.box(0, 14.3, 2.5, 2, 1.6, 0.4, STEEL_LT);         // khoá
  t.box(0, 10.8, 2.3, 6, 4.4, 0.5, BLACK);            // tà áo đen phía trước
  t.box(0, 8.4, 2.5, 6, 0.5, 0.6, GOLD);
  t.box(0, 15.5, -2.9, 7.4, 11, 0.6, BLACK);          // áo choàng đen
  t.box(0, 10.1, -2.9, 7.4, 0.5, 0.7, GOLD);
  t.done();
  for (const a of [armL, armR]) {
    const s = part(a);
    s.box(0, 0.3, 0, 5.8, 2.4, 5.8, STEEL);
    s.box(0, -1.3, 0, 5.4, 1.2, 5.4, STEEL_LT);
    s.box(0, -0.5, 0, 6.0, 0.5, 6.0, GOLD);
    s.done();
    const e = part(a.userData.elbow);
    e.box(0, -2.6, 0, 4.6, 3.6, 4.6, STEEL);
    e.box(0, -0.8, 0, 4.8, 0.6, 4.8, GOLD);
    e.done();
  }
  for (const l of [legL, legR]) {
    const th = part(l); th.box(0, -2.6, 0.1, 4.6, 4.4, 4.6, STEEL); th.done();
    const k = part(l.userData.knee);
    k.box(0, 0, 2, 3.8, 2.8, 1.6, STEEL_LT); k.box(0, 0, 2.7, 1.6, 1.6, 0.4, GOLD);
    k.box(0, -1.9, 0, 4.6, 3.6, 4.6, STEEL);
    k.done();
  }
}
