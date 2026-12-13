import type { Look } from "../../profile/types";
import type { HatCtx, ItemMeta } from "../types";
import { buildCenturion } from "../medieval/_helms";
import { glowRings, lightning } from "./_elemental";

/** Mũ Bách Phu Trưởng thép xanh đậm, đai vàng, mào lông trắng xanh; vân điện phát sáng, tia sét giật quanh mũ, tia chớp vàng lấp lánh. */
export const meta: ItemMeta = { id: "head.elem.thunder", slot: "head", tokenId: 137, rarity: "legendary", vi: "Mũ Hiệp Sĩ Sấm Sét", en: "Thunder knight helm" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, nohair: true, c: 0x2b3f6b } } };

export function build(c: HatCtx) {
  buildCenturion(c, { steel: 0x2b3f6b, brass: 0xe3c13a, brassHi: 0xfff08a, plume: 0xcfefff });
  glowRings(c, "centurion", 0x66d4ff, 7);
  lightning(c, "centurion", { color: 0x8fdcff, halo: 0x4aa8ff, spark: 0xfff27a, n: 3 });
}
