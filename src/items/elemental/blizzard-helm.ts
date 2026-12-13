import type { Look } from "../../profile/types";
import type { HatCtx, ItemMeta } from "../types";
import { buildCenturion } from "../medieval/_helms";
import { glowRings, frost } from "./_elemental";

/** Mũ Bách Phu Trưởng thép trắng bạc, đai xanh băng, mào lông xanh nhạt; tinh thể băng quanh vòm, bão tuyết rơi quanh mũ. */
export const meta: ItemMeta = { id: "head.elem.blizzard", slot: "head", tokenId: 142, rarity: "epic", vi: "Mũ Hiệp Sĩ Bão Tuyết", en: "Blizzard knight helm" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, nohair: true, c: 0xdce8f2 } } };

export function build(c: HatCtx) {
  buildCenturion(c, { steel: 0xdce8f2, brass: 0x7fb6d8, brassHi: 0xe8f8ff, plume: 0x9fd8ff });
  glowRings(c, "centurion", 0x9be8ff, 2.4);
  frost(c, "centurion", { ice: 0xd2f0ff, glow: 0x9be8ff, snow: 0xffffff, halo: 0xa6e4ff, shards: 5 });
}
