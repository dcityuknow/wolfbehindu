import type { Look } from "../../profile/types";
import type { ItemMeta, OutfitCtx } from "../types";
import { FLEUR, buildKnight } from "./_kit";

/** Giáp vương giả: giáp thép sáng viền vàng, váy da nâu, vai nhiều tầng viền vàng, khoá đồng. */
export const meta: ItemMeta = { id: "outfit.med.vanguard", slot: "outfit", tokenId: 78, rarity: "rare", vi: "Giáp vương giả", en: "Royal vanguard plate" };
export const look: Look = { t: "def", def: { uni: { pal: [0x7a7e86, 0x9a9ea6, 0x5a5e66, 0x6b4a2c], kind: "pix", seed: 531 }, vest: null, pouch: null, tabs: null, boots: 0x3a2a1c, belt: 0x4a3018, knee: false, outfitItem: meta.id } };

export function build(c: OutfitCtx) {
  buildKnight(c, {
    seed: 531, pal: { steel: 0x868c96, hi: 0xbcc2cc, lo: 0x555b64, trim: 0xb88f28, leather: 0x6b4423, brass: 0xb88f28 },
    pauldron: "layered", skirt: "leather",
    emblem: { rows: FLEUR, pal: { G: 0xb88f28 }, y: 20.2 },
  });
}
