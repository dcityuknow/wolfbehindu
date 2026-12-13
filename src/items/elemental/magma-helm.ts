import type { Look } from "../../profile/types";
import type { HatCtx, ItemMeta } from "../types";
import { buildCenturion } from "../medieval/_helms";
import { glowRings, fire } from "./_elemental";

/** Mũ Bách Phu Trưởng đá núi lửa, đai đồng đỏ rực, mào lông cam; vân dung nham chảy quanh mũ, lửa cháy trên đỉnh. */
export const meta: ItemMeta = { id: "head.elem.magma", slot: "head", tokenId: 140, rarity: "epic", vi: "Mũ Hiệp Sĩ Dung Nham", en: "Magma knight helm" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, nohair: true, c: 0x3a2a26 } } };

export function build(c: HatCtx) {
  buildCenturion(c, { steel: 0x3a2a26, brass: 0xb0401a, brassHi: 0xff7a22, plume: 0xff5a14 });
  glowRings(c, "centurion", 0xff7a22, 2.2);
  fire(c, "centurion", { cols: [0x8c0d00, 0xff5008, 0xff9424], ember: 0xff6a1a, halo: 0xff3a0c, h: 2.8 });
}
