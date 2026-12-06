import type { Look } from "../../profile/types";
import type { ItemMeta, OutfitCtx } from "../types";
import { FLEUR, buildKnight } from "./_kit";

/** Áo giáp chiến vương: giáp thép bạc viền vàng, vai nhiều tầng viền vàng, váy giáp + áo choàng xanh hoàng gia (dựng từ bộ gốc _kit.ts). */
export const meta: ItemMeta = { id: "outfit.med.royal", slot: "outfit", tokenId: 75, rarity: "uncommon", vi: "Áo giáp chiến vương", en: "Warlord plate armor" };
export const look: Look = { t: "def", def: { uni: { pal: [0x6a7690, 0x8a96ae, 0x4a5470, 0x2c4a9a], kind: "pix", seed: 501 }, vest: null, pouch: null, tabs: null, boots: 0x4a5470, belt: 0xd9b13b, knee: false, outfitItem: meta.id } };

export function build(c: OutfitCtx) {
  buildKnight(c, {
    seed: 501, pal: { steel: 0x838da2, hi: 0xb8c2d4, lo: 0x525c74, trim: 0xb88f28, leather: 0x5a3a1e, brass: 0xb88f28, cloth: 0x2c4a9a, cloth2: 0x1f3470 },
    pauldron: "layered", pauldronLining: 0x2c4a9a, skirt: "cloth", tabard: { col: 0x2c4a9a, edge: 0xb88f28, len: 4.6, w: 5.4 },
    cape: { col: 0x2c4a9a, edge: 0xb88f28, len: 15 },
    emblem: { rows: FLEUR, pal: { G: 0xb88f28 }, y: 20.2 },
  });
}
