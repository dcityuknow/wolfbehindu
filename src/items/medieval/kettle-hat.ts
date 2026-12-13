import type { Look } from "../../profile/types";
import type { HatCtx, ItemMeta } from "../types";
import { buildCenturion } from "./_helms";

/** Mũ Bách Phu Trưởng Bạc (Centurion): cùng kiểu dáng mũ La Mã nhưng thép xanh xám, viền bạc, mào lông trắng ngà. */
export const meta: ItemMeta = { id: "head.med.kettle", slot: "head", tokenId: 85, rarity: "uncommon", vi: "Mũ Bách Phu Trưởng Bạc", en: "Silver centurion helm" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, nohair: true, c: 0x8794aa } } };

export function build(c: HatCtx) {
  buildCenturion(c, { steel: 0x8794aa, brass: 0xc3cad4, brassHi: 0xe8edf4, plume: 0xece6d6 });
}
