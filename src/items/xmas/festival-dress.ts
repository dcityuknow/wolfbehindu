import type { Look } from "../../profile/types";
import type { ItemMeta, OutfitCtx } from "../types";

/** Váy lễ hội (huyền thoại): váy sọc kẹo đỏ / trắng xòe rộng, viền lông trắng ở gấu váy + cổ, thắt lưng xanh lá nơ vàng. */
export const meta: ItemMeta = { id: "outfit.xmas.dress", slot: "outfit", tokenId: 68, rarity: "legendary", vi: "Váy lễ hội", en: "Festival dress" };
export const look: Look = { t: "def", def: { uni: { pal: [0xd02a2a, 0xf4f4f0], kind: "stripe", seed: 451 }, vest: null, pouch: null, tabs: null, boots: 0xf4f4f0, belt: 0x2a7a34, knee: false, outfitItem: meta.id } };

const RED = 0xd02a2a, WHITE = 0xf4f4f0, GREEN = 0x2a7a34, GOLD = 0xd9b13b, CANDY = (i: number, j: number, k: number) => (((i + k) >> 1) & 1 ? RED : WHITE);
export function build({ g, hip, armL, armR, legL, legR, part }: OutfitCtx) {
  const t = part(g);
  t.box(0, 23.4, 0, 9.4, 1.8, 5.4, WHITE);               // cổ lông trắng
  t.box(0, 14.6, 0, 8.8, 1.8, 4.8, GREEN);               // thắt lưng xanh
  t.box(0, 14.6, 2.5, 2.2, 2.2, 0.5, GOLD);              // nơ vàng
  t.done();
  const s = part(hip);                                   // váy xòe gắn vào chậu
  s.box(0, -2.2, 0, 9.4, 4.6, 6.0, CANDY);               // thân váy sọc kẹo
  s.box(0, -5.6, 0, 11.0, 2.4, 7.4, CANDY);              // gấu váy xòe
  s.box(0, -6.9, 0, 11.4, 1.2, 7.8, WHITE);              // viền lông trắng
  s.done();
  for (const a of [armL, armR]) {
    const sh = part(a); sh.box(0, 0.2, 0, 5.0, 1.8, 5.0, WHITE); sh.done();          // tay phồng viền trắng
    const e = part(a.userData.elbow); e.box(0, -4.9, 0, 4.9, 1.5, 4.9, WHITE); e.done();
  }
  for (const l of [legL, legR]) { const k = part(l.userData.knee); k.box(0, -2.9, 0, 4.7, 3.2, 4.7, WHITE); k.done(); }   // tất / ủng trắng
}
