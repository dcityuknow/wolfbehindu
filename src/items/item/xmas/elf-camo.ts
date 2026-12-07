import type { Look } from "../../profile/types";
import type { ItemMeta, OutfitCtx } from "../types";

/** Rằn ri chú lùn: bộ rằn ri xanh lá, cổ áo đỏ, thắt lưng vàng, cổ tay / chân sọc kẹo đỏ trắng, vai áo đỏ. */
export const meta: ItemMeta = { id: "outfit.xmas.elf", slot: "outfit", tokenId: 64, rarity: "uncommon", vi: "Rằn ri chú lùn", en: "Elf camo" };
export const look: Look = { t: "def", def: { uni: { pal: [0x1f6a34, 0x2f8a46, 0x174a26, 0x3a9a50], kind: "pix", seed: 411 }, vest: null, pouch: null, tabs: null, boots: 0x5a3a1c, belt: 0xd9b13b, knee: false, outfitItem: meta.id } };

const RED = 0xc42a2a, WHITE = 0xf4f4f0, GOLD = 0xd9b13b, CANDY = (i: number, j: number, k: number) => (((i + j + k) >> 1) & 1 ? RED : WHITE);
export function build({ g, armL, armR, legL, legR, part }: OutfitCtx) {
  const t = part(g);
  t.box(0, 23.3, 0, 9.2, 1.6, 5.2, RED);                 // cổ áo đỏ
  t.box(0, 14.6, 0, 8.8, 1.6, 4.8, 0x5a3a1c);            // thắt lưng da
  t.box(0, 14.6, 2.4, 2.4, 1.8, 0.4, GOLD);              // khoá vàng
  t.box(0, 12.6, 0, 8.8, 1.2, 4.8, CANDY);               // gấu áo sọc kẹo
  for (const y of [21, 19, 17]) t.box(0, y, 2.2, 1.0, 1.0, 0.3, GOLD);   // cúc vàng
  t.done();
  for (const a of [armL, armR]) {
    const s = part(a); s.box(0, -0.2, 0, 4.7, 1.4, 4.7, RED); s.done();
    const e = part(a.userData.elbow); e.box(0, -4.8, 0, 4.8, 1.6, 4.8, CANDY); e.done();
  }
  for (const l of [legL, legR]) { const k = part(l.userData.knee); k.box(0, -2.8, 0, 4.7, 1.4, 4.7, CANDY); k.done(); }
}
