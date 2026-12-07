import type { Look } from "../../profile/types";
import type { ItemMeta, OutfitCtx } from "../types";

/** Áo choàng hiệp sĩ (huyền thoại): áo trùm đen viền vàng dài tới gối, huy hiệu vàng trước ngực, vai có đệm vàng, cổ áo cao viền vàng. */
export const meta: ItemMeta = { id: "outfit.med.tunic", slot: "outfit", tokenId: 80, rarity: "legendary", vi: "Áo choàng hiệp sĩ", en: "Knight's tunic" };
export const look: Look = { t: "def", def: { uni: { pal: [0x1a1b20, 0x2a2c34], kind: "plain", seed: 551 }, vest: null, pouch: null, tabs: null, boots: 0x2a1a10, belt: 0xd9b13b, knee: false, outfitItem: meta.id } };

const BLK = 0x1a1b20, BLK_LT = 0x2a2c34, GOLD = 0xd9b13b, GOLD_DK = 0x8a6a1c, BROWN = 0x3a2a1c;
export function build({ g, armL, armR, legL, legR, part }: OutfitCtx) {
  const t = part(g);
  t.box(0, 16, 2.3, 7, 16, 0.5, BLK);                    // áo trùm trước, dài tới gối
  for (const x of [-3.3, 3.3]) t.box(x, 16, 2.65, 0.5, 16, 0.3, GOLD);   // viền vàng hai bên
  t.box(0, 8.2, 2.65, 7, 0.6, 0.3, GOLD);                // viền vàng gấu áo
  t.box(0, 19.8, 2.65, 3, 3, 0.3, GOLD);                 // huy hiệu vàng
  t.box(0, 19.8, 2.9, 1.6, 1.6, 0.3, GOLD_DK);
  t.box(0, 16, -2.3, 7, 16, 0.5, BLK_LT);                // áo trùm sau
  t.box(0, 8.2, -2.65, 7, 0.6, 0.3, GOLD);
  t.box(0, 23.6, 0, 9, 2, 5, BLK_LT);                    // cổ áo cao
  t.box(0, 24.5, 0, 9.2, 0.6, 5.2, GOLD);
  t.box(0, 14.2, 0, 8.8, 1.6, 4.8, GOLD);                // thắt lưng vàng
  t.box(0, 14.2, 2.5, 2.2, 1.6, 0.4, GOLD_DK);
  t.done();
  for (const a of [armL, armR]) {
    const s = part(a);
    s.box(0, 0.3, 0, 5.4, 1.8, 5.4, BLK_LT);             // đệm vai
    s.box(0, 1.4, 0, 4.4, 0.7, 4.4, GOLD);               // vành vàng vai
    s.box(0, -0.7, 0, 5.6, 0.5, 5.6, GOLD);
    s.done();
    const e = part(a.userData.elbow); e.box(0, -0.5, 0, 4.7, 0.8, 4.7, GOLD); e.box(0, -3.6, 0, 4.5, 3.4, 4.5, BROWN); e.done();   // găng da nâu cổ tay
  }
  for (const l of [legL, legR]) {
    const k = part(l.userData.knee); k.box(0, -1.9, 0, 4.5, 3.4, 4.5, BROWN); k.done();   // ống ủng da
  }
}
