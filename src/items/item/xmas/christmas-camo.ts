import type { Look } from "../../profile/types";
import type { ItemMeta, OutfitCtx } from "../types";

/** Rằn ri Giáng Sinh: áo len họa tiết bông tuyết xanh / trắng / đỏ (hoa văn "xmas"), cổ + cổ tay lông trắng, thắt lưng đỏ. */
export const meta: ItemMeta = { id: "outfit.xmas.camo", slot: "outfit", tokenId: 65, rarity: "uncommon", vi: "Rằn ri Giáng Sinh", en: "Christmas camo" };
export const look: Look = { t: "def", def: { uni: { pal: [0x2a6a3a, 0xf2f2ee, 0xc42a2a, 0x1c4a28], kind: "xmas", seed: 421 }, vest: null, pouch: null, tabs: null, boots: 0x2a2018, belt: 0xb01c24, knee: false, outfitItem: meta.id } };

const WHITE = 0xf4f4f0, RED = 0xb01c24, GREEN_DK = 0x1c4a28;
export function build({ g, armL, armR, legL, legR, part }: OutfitCtx) {
  const t = part(g);
  t.box(0, 23.4, 0, 9.2, 1.6, 5.2, WHITE);               // cổ len trắng
  t.box(0, 14.6, 0, 8.8, 1.6, 4.8, RED);                 // thắt lưng đỏ
  t.box(0, 14.6, 2.4, 1.6, 1.6, 0.4, 0xd9b13b);
  t.box(0, 12.6, 0, 8.8, 1.2, 4.8, WHITE);               // gấu áo trắng
  t.done();
  for (const a of [armL, armR]) {
    const e = part(a.userData.elbow); e.box(0, -4.9, 0, 4.9, 1.5, 4.9, WHITE); e.done();
  }
  for (const l of [legL, legR]) { const k = part(l.userData.knee); k.box(0, -2.8, 0, 4.7, 1.4, 4.7, GREEN_DK); k.box(0, -3.6, 0, 4.8, 0.7, 4.8, WHITE); k.done(); }
}
