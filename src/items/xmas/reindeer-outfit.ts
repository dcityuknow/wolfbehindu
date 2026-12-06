import type { Look } from "../../profile/types";
import type { ItemMeta, OutfitCtx } from "../types";

/** Bộ tuần lộc: bộ lông nâu, mảng bụng màu kem, cổ lông dày, khăn đỏ, móng guốc nâu đậm ở cổ tay / chân. */
export const meta: ItemMeta = { id: "outfit.xmas.reindeer", slot: "outfit", tokenId: 67, rarity: "epic", vi: "Bộ tuần lộc", en: "Reindeer outfit" };
export const look: Look = { t: "def", def: { uni: { pal: [0x8a5a34, 0x6b4423, 0xa8703f, 0x4a2c16], kind: "blob", seed: 441 }, vest: null, pouch: null, tabs: null, boots: 0x2a1a10, belt: 0x4a2c16, knee: false, outfitItem: meta.id } };

const CREAM = 0xe8d4b0, RUFF = 0xc89a64, HOOF = 0x2a1a10, RED = 0xc42a2a, GOLD = 0xd9b13b;
export function build({ g, armL, armR, legL, legR, part }: OutfitCtx) {
  const t = part(g);
  t.box(0, 23.2, 0, 9.6, 2.2, 5.6, RUFF);                // cổ lông dày
  t.box(0, 17.5, 2.2, 5, 8, 0.4, CREAM);                 // mảng bụng kem
  t.box(0, 22.0, 2.7, 4, 1.4, 0.8, RED);                 // khăn đỏ
  t.box(-2.4, 20.4, 2.7, 1.6, 2.6, 0.7, RED);
  t.box(0, 14.4, 0, 8.8, 1.4, 4.8, 0x4a2c16);
  t.box(0, 14.4, 2.4, 1.6, 1.4, 0.4, GOLD);
  t.done();
  for (const a of [armL, armR]) {
    const s = part(a); s.box(0, -0.1, 0, 4.8, 1.2, 4.8, RUFF); s.done();
    const e = part(a.userData.elbow); e.box(0, -4.7, 0, 4.7, 2.0, 4.7, HOOF); e.done();    // móng guốc ở cổ tay
  }
  for (const l of [legL, legR]) { const k = part(l.userData.knee); k.box(0, -2.6, 0, 4.7, 1.6, 4.7, RUFF); k.done(); }
}
