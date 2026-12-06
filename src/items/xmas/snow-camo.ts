import type { Look } from "../../profile/types";
import type { ItemMeta, OutfitCtx } from "../types";

/** Rằn ri tuyết: bộ trắng + xanh băng, khăn quàng trắng có đuôi xanh, đệm vai và đầu gối trắng như tuyết đọng. */
export const meta: ItemMeta = { id: "outfit.xmas.snow", slot: "outfit", tokenId: 66, rarity: "rare", vi: "Rằn ri tuyết", en: "Snow camo" };
export const look: Look = { t: "def", def: { uni: { pal: [0xeef4fb, 0xc4d8ea, 0x9ab8d6, 0xffffff], kind: "pix", seed: 431 }, vest: null, pouch: null, tabs: null, boots: 0x6a7a8a, belt: 0x8aa6c4, knee: false, outfitItem: meta.id } };

const SNOW = 0xffffff, ICE = 0x9ab8d6, ICE_DK = 0x6a88a8;
export function build({ g, armL, armR, legL, legR, part }: OutfitCtx) {
  const t = part(g);
  t.box(0, 23.3, 0, 9.4, 2, 5.4, SNOW);                  // khăn quàng
  t.box(3, 20.2, 2.5, 1.8, 6, 0.6, ICE);                 // đuôi khăn rủ trước ngực
  t.box(3, 17.0, 2.5, 1.8, 0.8, 0.7, SNOW);
  t.box(0, 14.6, 0, 8.8, 1.4, 4.8, ICE_DK);              // thắt lưng
  t.box(0, 14.6, 2.4, 1.6, 1.4, 0.4, SNOW);
  t.done();
  for (const a of [armL, armR]) {
    const s = part(a); s.box(0, 0.5, 0, 5.4, 1.8, 5.4, SNOW); s.box(0, 1.6, 0, 4.0, 0.8, 4.0, SNOW); s.done();   // tuyết đọng trên vai
    const e = part(a.userData.elbow); e.box(0, -4.9, 0, 4.9, 1.5, 4.9, SNOW); e.done();
  }
  for (const l of [legL, legR]) { const k = part(l.userData.knee); k.box(0, 0, 2, 3.8, 2.4, 1.4, SNOW); k.box(0, -3.3, 0, 4.7, 1.2, 4.7, SNOW); k.done(); }
}
