import type { Look } from "../../profile/types";
import type { HatCtx, ItemMeta } from "../types";
import { buildRoyal } from "../medieval/_helms";
import { glowRings, frost } from "./_elemental";

/** Mũ Hoàng Gia thép bạc phủ sương, mào lá xanh băng; gai pha lê trong suốt mọc quanh vòm, mảnh băng quay quanh mũ, tuyết rơi và quầng lạnh. */
export const meta: ItemMeta = { id: "head.elem.frost", slot: "head", tokenId: 139, rarity: "legendary", vi: "Mũ Hiệp Sĩ Băng Giá", en: "Frost knight helm" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, nohair: true, c: 0xcfe6f2 } } };

export function build(c: HatCtx) {
  buildRoyal(c, { gold: 0xcfe6f2, hi: 0xffffff, lo: 0x7fa6bd, gem: 0x4fc3ff, gem2: 0xaee8ff, blade2: 0xa9dcf5 });
  glowRings(c, "royal", 0x7fe3ff, 2);
  frost(c, "royal", { ice: 0xbfeaff, glow: 0x7fe3ff, snow: 0xeaf8ff, halo: 0x8fdcff });
}
