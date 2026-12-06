import type { Look } from "../../profile/types";
import type { ItemMeta, OutfitCtx } from "../types";
import { CROSS, buildKnight } from "./_kit";

/** Giáp thánh kỵ sĩ: giáp đen ốp vàng, vai sừng lót đỏ, tabard + áo choàng đỏ thẫm. */
export const meta: ItemMeta = { id: "outfit.med.tunic", slot: "outfit", tokenId: 80, rarity: "legendary", vi: "Giáp thánh kỵ sĩ", en: "Holy cavalier plate" };
export const look: Look = { t: "def", def: { uni: { pal: [0x1a1b20, 0x2a2c34], kind: "plain", seed: 551 }, vest: null, pouch: null, tabs: null, boots: 0x2a1a10, belt: 0xd9b13b, knee: false, outfitItem: meta.id } };

export function build(c: OutfitCtx) {
  buildKnight(c, {
    seed: 551, pal: { steel: 0x23262b, hi: 0x555963, lo: 0x0e0f12, trim: 0xbd9226, leather: 0x3a1a10, brass: 0xbd9226, cloth: 0x9a1d22, cloth2: 0x5a0e12 },
    pauldron: "horn", pauldronLining: 0x9a1d22, skirt: "cloth", tabard: { col: 0x9a1d22, edge: 0xbd9226, len: 4.6, w: 4.4 },
    cape: { col: 0x8a1a1e, edge: 0xbd9226, len: 15 },
    emblem: { rows: CROSS, pal: { X: 0xbd9226 }, y: 19.4 },
  });
}
