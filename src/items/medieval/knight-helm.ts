import type { Look } from "../../profile/types";
import type { HatCtx, ItemMeta } from "../types";
import { buildCenturion } from "./_helms";

/** Mũ Bách Phu Trưởng (Centurion): chỏm thép bóng, đai + tấm trán đồng, má che có viền và đinh tán, miếng che gáy loe, mào lông đỏ thẫm xoè hình quạt. */
export const meta: ItemMeta = { id: "head.med.knight", slot: "head", tokenId: 81, rarity: "uncommon", vi: "Mũ Bách Phu Trưởng", en: "Centurion helm" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, nohair: true, c: 0xa9b3c4 } } };

export function build(c: HatCtx) {
  buildCenturion(c, { steel: 0xa9b3c4, brass: 0xd9b15f, brassHi: 0xecc66b, plume: 0x9a1020 });
}
