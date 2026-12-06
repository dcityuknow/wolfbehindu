import type { Look } from "../../profile/types";
import type { ItemMeta, OutfitCtx } from "../types";

/** Quân phục ông già Noel: áo + quần đỏ, viền lông trắng ở cổ / gấu áo / cổ tay / ống quần, thắt lưng đen khoá vàng. */
export const meta: ItemMeta = { id: "outfit.xmas.santa", slot: "outfit", tokenId: 63, rarity: "uncommon", vi: "Quân phục ông già Noel", en: "Santa fatigue" };
export const look: Look = { t: "def", def: { uni: { pal: [0xb01c24, 0xc8323a], kind: "plain", seed: 401 }, vest: null, pouch: null, tabs: null, boots: 0x1c1c1c, belt: 0x1c1c1c, knee: false, outfitItem: meta.id } };

const WHITE = 0xf4f4f0, WHITE_DK = 0xdcdcd6, BLACK = 0x1c1c1c, GOLD = 0xd9b13b;
export function build({ g, armL, armR, legL, legR, part }: OutfitCtx) {
  const t = part(g);
  t.box(0, 23.4, 0, 9.2, 1.8, 5.2, WHITE);              // cổ lông trắng
  t.box(0, 12.7, 0, 8.8, 1.6, 4.8, WHITE);              // viền lông gấu áo
  t.box(0, 14.8, 0, 8.6, 1.6, 4.6, BLACK);              // thắt lưng đen
  t.box(0, 14.8, 2.4, 2.4, 1.8, 0.4, GOLD);             // khoá vàng
  t.box(0, 14.8, 2.7, 1.2, 0.8, 0.3, BLACK);
  for (const y of [21, 19, 17]) t.box(0, y, 2.2, 1.0, 1.0, 0.3, WHITE_DK);   // hàng nút / cúc
  t.done();
  for (const a of [armL, armR]) {
    const s = part(a); s.box(0, -0.3, 0, 4.6, 1.2, 4.6, WHITE); s.done();           // vai viền lông
    const e = part(a.userData.elbow); e.box(0, -4.9, 0, 4.9, 1.6, 4.9, WHITE); e.done();   // cổ tay lông
  }
  for (const l of [legL, legR]) {
    const k = part(l.userData.knee); k.box(0, -2.9, 0, 4.7, 1.2, 4.7, WHITE); k.done();    // cổ ống quần lông
  }
}
