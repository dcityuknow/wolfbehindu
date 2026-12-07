import type { Look } from "../../profile/types";
import type { ItemMeta, OutfitCtx } from "../types";

/** Giáp sắt tiên phong: giáp sắt thô, dây đai da nâu chéo ngực, vai tròn to, thắt lưng da bản rộng, giáp đùi rời. */
export const meta: ItemMeta = { id: "outfit.med.vanguard", slot: "outfit", tokenId: 78, rarity: "rare", vi: "Giáp sắt tiên phong", en: "Iron vanguard" };
export const look: Look = { t: "def", def: { uni: { pal: [0x7a7e86, 0x9a9ea6, 0x5a5e66, 0x6b4a2c], kind: "pix", seed: 531 }, vest: null, pouch: null, tabs: null, boots: 0x3a2a1c, belt: 0x4a3018, knee: false, outfitItem: meta.id } };

const IRON = 0x80848c, IRON_DK = 0x5a5e66, IRON_LT = 0xa0a4ac, LEATHER = 0x6b4423, LEATHER_DK = 0x4a3018;
export function build({ g, armL, armR, legL, legR, part }: OutfitCtx) {
  const t = part(g);
  t.box(0, 19, 2.35, 8.4, 8.4, 0.8, IRON);
  for (const x of [-2.8, 2.8]) t.box(x, 19, 2.8, 0.9, 8.4, 0.4, LEATHER);   // 2 dây da dọc
  t.box(0, 21.5, 2.8, 7.6, 0.8, 0.4, LEATHER_DK);                           // dây da ngang
  for (const [x, y] of [[-3.4, 22.6], [3.4, 22.6], [-3.4, 15.8], [3.4, 15.8]]) t.box(x, y, 2.8, 0.7, 0.7, 0.4, IRON_LT);   // đinh tán
  t.box(0, 23.3, 0, 9, 1.4, 5, IRON_DK);
  t.box(0, 19, -2.35, 8.4, 8.4, 0.8, IRON_DK);
  t.box(0, 14.2, 0, 8.8, 2.2, 4.8, LEATHER);             // thắt lưng bản rộng
  t.box(0, 14.2, 2.5, 2.4, 1.8, 0.4, IRON_LT);
  for (const x of [-2.2, 2.2]) t.box(x, 11, 2.3, 3.4, 3.8, 0.6, IRON);      // 2 tấm giáp đùi rời
  t.done();
  for (const a of [armL, armR]) {
    const s = part(a);
    s.box(0, 0.3, 0, 6.2, 2.6, 6.2, IRON);            // vai tròn to
    s.box(0, -1.6, 0, 5.6, 1.4, 5.6, IRON_DK);
    s.box(0, 1.9, 0, 4.4, 1.0, 4.4, IRON_LT);
    s.box(0, -0.2, 0, 6.4, 0.7, 6.4, LEATHER_DK);     // dây da quanh vai
    s.done();
    const e = part(a.userData.elbow);
    e.box(0, -2.7, 0, 4.6, 3.4, 4.6, LEATHER); e.box(0, -1.9, 0, 4.8, 0.8, 4.8, IRON);
    e.done();
  }
  for (const l of [legL, legR]) {
    const k = part(l.userData.knee);
    k.box(0, 0, 2, 3.8, 2.8, 1.6, IRON); k.box(0, -1.9, 0, 4.6, 3.6, 4.6, IRON_DK);
    k.done();
  }
}
