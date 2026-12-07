import type { Look } from "../../profile/types";
import type { ItemMeta, OutfitCtx } from "../types";

/** Giáp tấm hắc ám: giáp đen có gai, vai gai nhọn, cổ áo dựng cao, vải rách đỏ thẫm sau lưng, gai ở đầu gối. */
export const meta: ItemMeta = { id: "outfit.med.dread", slot: "outfit", tokenId: 79, rarity: "epic", vi: "Giáp tấm hắc ám", en: "Dread plate" };
export const look: Look = { t: "def", def: { uni: { pal: [0x16171b, 0x24262c, 0x0e0f12, 0x3a1418], kind: "pix", seed: 541 }, vest: null, pouch: null, tabs: null, boots: 0x0e0f12, belt: 0x3a1418, knee: false, outfitItem: meta.id } };

const BLK = 0x1a1b20, BLK_LT = 0x2c2e36, RED = 0xb01c24, RED_DK = 0x5a1418;
export function build({ g, armL, armR, legL, legR, part }: OutfitCtx) {
  const t = part(g);
  t.box(0, 19.2, 2.35, 8.4, 8, 0.8, BLK);
  t.box(0, 19.2, 2.85, 0.9, 8, 0.4, RED);                 // gân đỏ giữa ngực
  for (const x of [-2.6, 2.6]) { t.box(x, 20.5, 2.8, 2, 0.6, 0.4, RED_DK); t.box(x, 18.5, 2.8, 2, 0.6, 0.4, RED_DK); }
  t.box(0, 23.6, -0.6, 9.4, 2.8, 4.4, BLK_LT);            // cổ áo dựng cao phía sau
  t.box(0, 23.1, 1.2, 9, 1.2, 2.6, BLK_LT);
  t.box(0, 19.2, -2.35, 8.4, 8, 0.8, BLK_LT);
  t.box(0, 14.2, 0, 8.8, 1.8, 4.8, RED_DK);
  t.box(0, 14.2, 2.5, 2, 2, 0.5, BLK_LT);
  t.box(0, 11, 2.3, 6, 4, 0.5, BLK);                      // tà giáp trước
  for (const x of [-2, 0, 2]) t.box(x, 8.6, 2.5, 1.2, 1.2, 0.6, BLK_LT);   // răng cưa gấu giáp
  t.box(0, 15, -2.9, 7.6, 12.6, 0.5, RED_DK);             // vải rách sau lưng
  for (const x of [-2.6, 0, 2.6]) t.box(x, 8.2, -2.9, 1.6, 1.4, 0.5, RED_DK);
  t.done();
  for (const a of [armL, armR]) {
    const s = part(a);
    s.box(0, 0.3, 0, 6.0, 2.6, 6.0, BLK);
    s.box(0, -1.4, 0, 5.4, 1.2, 5.4, BLK_LT);
    for (const x of [-1.8, 0, 1.8]) { s.box(x, 2.3, 0, 1.2, 2.0, 1.2, BLK_LT); s.box(x, 3.5, 0, 0.6, 1.0, 0.6, BLK_LT); }   // 3 gai trên vai
    s.done();
    const e = part(a.userData.elbow); e.box(0, -2.6, 0, 4.6, 3.6, 4.6, BLK); e.box(0, -0.6, -2.6, 1, 1, 1.4, BLK_LT); e.done();   // gai khuỷu
  }
  for (const l of [legL, legR]) {
    const th = part(l); th.box(0, -2.6, 0.1, 4.6, 4.4, 4.6, BLK); th.done();
    const k = part(l.userData.knee);
    k.box(0, 0, 2, 3.8, 2.8, 1.6, BLK_LT); k.box(0, 0, 3.2, 0.9, 0.9, 1.6, BLK); k.box(0, 0, 3.9, 0.5, 0.5, 0.8, BLK_LT);   // gai gối
    k.box(0, -1.9, 0, 4.6, 3.6, 4.6, BLK);
    k.done();
  }
}
