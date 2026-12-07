import type { Look } from "../../profile/types";
import type { ItemMeta, OutfitCtx } from "../types";

/** Áo giáp xích thập tự chinh: áo xích toàn thân, áo choàng tabard trắng kem có thánh giá đỏ, thắt lưng da nâu, mũ trùm xích ở cổ. */
export const meta: ItemMeta = { id: "outfit.med.crusader", slot: "outfit", tokenId: 77, rarity: "uncommon", vi: "Áo giáp xích thập tự chinh", en: "Crusader chainmail" };
export const look: Look = { t: "def", def: { uni: { pal: [0x8a8e96, 0x6a6e76], kind: "mail", seed: 521 }, vest: null, pouch: null, tabs: null, boots: 0x4a3a2a, belt: 0x4a3018, knee: false, outfitItem: meta.id } };

const CREAM = 0xe8e0c8, CREAM_DK = 0xd2c8a8, RED = 0xb01c24, LEATHER = 0x4a3018, MAIL = (i: number, j: number, k: number) => (((i + j + k) & 1) ? 0x9a9ea6 : 0x6a6e76);
export function build({ g, armL, armR, legL, legR, part }: OutfitCtx) {
  const t = part(g);
  t.box(0, 23.4, 0, 9.2, 1.8, 5.2, MAIL);              // mũ trùm xích quanh cổ
  t.box(0, 17.6, 2.3, 6.6, 11, 0.5, CREAM);            // tabard trước
  t.box(0, 17.6, 2.7, 1.6, 8.6, 0.3, RED);             // thánh giá đỏ: dọc
  t.box(0, 19.6, 2.7, 5.2, 1.6, 0.3, RED);             // thánh giá đỏ: ngang
  t.box(0, 17.6, -2.3, 6.6, 11, 0.5, CREAM_DK);        // tabard sau
  t.box(0, 17.6, -2.7, 1.6, 8.6, 0.3, RED);
  t.box(0, 19.6, -2.7, 5.2, 1.6, 0.3, RED);
  t.box(0, 14.2, 0, 8.8, 1.4, 4.8, LEATHER);           // thắt lưng da
  t.box(0, 14.2, 2.5, 1.6, 1.4, 0.4, 0xd9b13b);        // khoá
  t.box(0, 10.6, 2.2, 6.6, 4.8, 0.5, CREAM);           // tà tabard dưới thắt lưng
  t.box(0, 8.4, 2.3, 6.6, 0.5, 0.6, RED);
  t.done();
  for (const a of [armL, armR]) {
    const s = part(a); s.box(0, 0.4, 0, 4.6, 1.6, 4.6, MAIL); s.done();            // vai xích dày
    const e = part(a.userData.elbow); e.box(0, -0.6, 0, 4.6, 1.0, 4.6, LEATHER); e.done();   // bó tay da
  }
  for (const l of [legL, legR]) {
    const k = part(l.userData.knee); k.box(0, 0, 2, 3.4, 2.2, 1.2, 0x8a8e96); k.done();
  }
}
