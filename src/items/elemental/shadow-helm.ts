import type { Look } from "../../profile/types";
import type { HatCtx, ItemMeta } from "../types";
import { buildRoyal } from "../medieval/_helms";
import { glowRings, shadow } from "./_elemental";

/** Mũ Hoàng Gia thép đen viền tím, mào lá tím thẫm; lửa tím đen bốc trên đỉnh, mảnh hư không quay quanh mũ, khói và sao tím. */
export const meta: ItemMeta = { id: "head.elem.shadow", slot: "head", tokenId: 143, rarity: "legendary", vi: "Mũ Hiệp Sĩ Bóng Đêm", en: "Shadow knight helm" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, nohair: true, c: 0x1a1226 } } };

export function build(c: HatCtx) {
  buildRoyal(c, { gold: 0x1a1226, hi: 0x8a4dff, lo: 0x07040d, gem: 0x8a4dff, gem2: 0xe04dff, blade2: 0x5a22c8 });
  glowRings(c, "royal", 0xa855ff, 2.8);
  shadow(c, "royal", { cols: [0x14002a, 0x7a2cff, 0xdcb0ff], shard: 0x8a4dff, spark: 0xd9a8ff, smoke: 0x2a0f4a, halo: 0x8a3dff });
}
