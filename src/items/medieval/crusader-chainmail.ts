import type { Look } from "../../profile/types";
import type { ItemMeta, OutfitCtx } from "../types";
import { CROSS, buildKnight } from "./_kit";

/** Choàng đại thánh: tabard trắng thánh giá đỏ phủ từ ngực tới gối, áo + váy + tay giáp xích, vai thép nhỏ gọn. */
export const meta: ItemMeta = { id: "outfit.med.crusader", slot: "outfit", tokenId: 77, rarity: "uncommon", vi: "Choàng đại thánh", en: "Grand crusader surcoat" };
export const look: Look = { t: "def", def: { uni: { pal: [0x8a8e96, 0x6a6e76], kind: "mail", seed: 521 }, vest: null, pouch: null, tabs: null, boots: 0x4a3a2a, belt: 0x4a3018, knee: false, outfitItem: meta.id } };

export function build(c: OutfitCtx) {
  buildKnight(c, {
    seed: 521, pal: { steel: 0x7e848e, hi: 0xb0b6c0, lo: 0x6a707a, trim: 0xc9ced6, leather: 0x4a3018, brass: 0xb6884a, mail: 0x9aa0a8, mail2: 0x666c74 },
    chest: "mail", sleeve: "mail", legs: "mail", pauldron: "cap", skirt: "mail",
    tabard: { col: 0xbdb7a6, edge: 0x8a8472, len: 12.6, w: 6.4, chest: true },
    emblem: { rows: CROSS, pal: { X: 0xc8381f }, y: 19.0, back: true },
  });
}
