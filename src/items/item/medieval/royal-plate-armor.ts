import type { Look } from "../../profile/types";
import type { ItemMeta, OutfitCtx } from "../types";

/** Giáp tấm hoàng gia: giáp bạc viền vàng, áo choàng xanh hoàng gia sau lưng, vai giáp 2 tầng, tấm che hông xanh. */
export const meta: ItemMeta = { id: "outfit.med.royal", slot: "outfit", tokenId: 75, rarity: "uncommon", vi: "Giáp tấm hoàng gia", en: "Royal plate armor" };
export const look: Look = { t: "def", def: { uni: { pal: [0x8a96ae, 0xb8c2d4, 0x6a7690, 0xa4b0c6], kind: "pix", seed: 501 }, vest: null, pouch: null, tabs: null, boots: 0x6a7690, belt: 0xd9b13b, knee: false, outfitItem: meta.id } };

const SILVER = 0xb8c2d4, SILVER_DK = 0x8a96ae, GOLD = 0xd9b13b, BLUE = 0x2c4a9a, BLUE_DK = 0x1f3470;
export function build({ g, armL, armR, legL, legR, part }: OutfitCtx) {
  const t = part(g);
  t.box(0, 19.2, 2.35, 8.4, 8, 0.8, SILVER);          // giáp ngực
  t.box(0, 19.2, 2.85, 1.0, 8, 0.4, GOLD);            // gân vàng giữa ngực
  t.box(0, 22.6, 2.5, 6, 1.2, 0.6, SILVER_DK);        // gờ cổ ngực
  t.box(0, 23.4, 0, 9, 1.2, 5, GOLD);                 // vòng cổ vàng
  t.box(0, 19.2, -2.35, 8.4, 8, 0.8, SILVER_DK);      // giáp lưng
  t.box(0, 14.2, 0, 8.8, 1.6, 4.8, GOLD);             // thắt lưng vàng
  t.box(0, 11.2, 2.3, 6.4, 3.6, 0.6, BLUE);           // tấm che hông xanh
  t.box(0, 9.5, 2.5, 6.4, 0.5, 0.7, GOLD);            // viền vàng gấu tấm che
  t.box(0, 16.5, -3.1, 7.8, 11.5, 0.7, BLUE);         // áo choàng sau lưng
  t.box(0, 22.5, -3.1, 8.6, 1.2, 0.9, GOLD);          // cổ áo choàng
  t.box(0, 10.9, -3.1, 7.8, 0.6, 0.9, GOLD);          // viền gấu áo choàng
  t.box(0, 16.5, -3.55, 2, 6, 0.3, BLUE_DK);          // nếp áo choàng
  t.done();
  for (const a of [armL, armR]) {
    const s = part(a);
    s.box(0, 0.3, 0, 5.8, 2.2, 5.8, SILVER);          // vai giáp tầng trên
    s.box(0, -1.2, 0, 5.4, 1.4, 5.4, SILVER_DK);      // tầng dưới
    s.box(0, 1.5, 0, 4.2, 0.9, 4.2, SILVER);          // chỏm vai
    s.box(0, -0.45, 0, 6.0, 0.5, 6.0, GOLD);          // viền vàng vai
    s.done();
    const e = part(a.userData.elbow);
    e.box(0, -2.6, 0, 4.6, 3.6, 4.6, SILVER);         // giáp cẳng tay
    e.box(0, -0.8, 0, 4.8, 0.6, 4.8, GOLD);           // vòng vàng khuỷu
    e.done();
  }
  for (const l of [legL, legR]) {
    const th = part(l);
    th.box(0, -2.6, 0.1, 4.6, 4.4, 4.6, SILVER);      // giáp đùi
    th.box(0, -0.4, 0.1, 4.8, 0.6, 4.8, GOLD);
    th.done();
    const k = part(l.userData.knee);
    k.box(0, 0, 2, 3.8, 2.8, 1.6, SILVER);            // đầu gối giáp
    k.box(0, 0, 2.7, 1.4, 1.4, 0.4, GOLD);
    k.box(0, -1.9, 0, 4.6, 3.6, 4.6, SILVER);         // ống chân giáp
    k.done();
  }
}
