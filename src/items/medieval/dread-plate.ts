import type { Look } from "../../profile/types";
import type { ItemMeta, OutfitCtx } from "../types";
import { buildKnight } from "./_kit";

/** Giáp dạ hiệp: giáp thép đen nhám, vai gai, gai khuỷu + gối, áo choàng đen rách. */
export const meta: ItemMeta = { id: "outfit.med.dread", slot: "outfit", tokenId: 79, rarity: "epic", vi: "Giáp dạ hiệp", en: "Night knight plate" };
export const look: Look = { t: "def", def: { uni: { pal: [0x16171b, 0x24262c, 0x0e0f12, 0x3a1418], kind: "pix", seed: 541 }, vest: null, pouch: null, tabs: null, boots: 0x0e0f12, belt: 0x3a1418, knee: false, outfitItem: meta.id } };

export function build(c: OutfitCtx) {
  buildKnight(c, {
    seed: 541, pal: { steel: 0x1b1d21, hi: 0x44474f, lo: 0x08090a, trim: 0x4a4d58, leather: 0x1a1210, brass: 0x6b4a2c, cloth: 0x101114, cloth2: 0x050506 },
    pauldron: "spike", skirt: "faulds", spikes: true,
    cape: { col: 0x101114, edge: 0x2a2c33, len: 15, ragged: true },
  });
}
