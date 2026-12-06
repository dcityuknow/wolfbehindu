import type { Look } from "../../profile/types";
import type { ItemMeta, OutfitCtx } from "../types";
import { CREST, buildKnight } from "./_kit";

/** Áo giáp hiệp sĩ: giáp thép đen viền vàng, huy hiệu sư tử vàng trên ngực, áo choàng đen lót vàng. */
export const meta: ItemMeta = { id: "outfit.med.paladin", slot: "outfit", tokenId: 76, rarity: "uncommon", vi: "Áo giáp hiệp sĩ", en: "Knight armor" };
export const look: Look = { t: "def", def: { uni: { pal: [0x2a2c32, 0x3a3d46, 0x1c1d22, 0x4a4d58], kind: "pix", seed: 511 }, vest: null, pouch: null, tabs: null, boots: 0x1c1d22, belt: 0xd9b13b, knee: false, outfitItem: meta.id } };

export function build(c: OutfitCtx) {
  buildKnight(c, {
    seed: 511, pal: { steel: 0x25282e, hi: 0x50545e, lo: 0x101216, trim: 0xb08522, leather: 0x2a1a10, brass: 0xb08522, cloth: 0x15161a, cloth2: 0x08090b },
    pauldron: "layered", pauldronLining: 0x8a1c20, skirt: "faulds",
    cape: { col: 0x15161a, edge: 0xb08522, len: 15 },
    emblem: { rows: CREST, pal: { G: 0xbd9226, D: 0x6b4a10 }, y: 20.0 },
  });
}
