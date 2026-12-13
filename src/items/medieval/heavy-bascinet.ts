import type { Look } from "../../profile/types";
import type { HatCtx, ItemMeta } from "../types";
import { buildSpartan } from "./_helms";

/** Mũ Spartan Tử Sĩ (Corinthian): thép đen đánh bóng viền bạc, bờm lông đỏ thẫm – xám tro. */
export const meta: ItemMeta = { id: "head.med.bascinet", slot: "head", tokenId: 83, rarity: "rare", vi: "Mũ Spartan Tử Sĩ", en: "Spartan deathguard helm" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, nohair: true, c: 0x565c68 } } };

export function build(c: HatCtx) {
  buildSpartan(c, { metal: 0x565c68, aged: 0x3a3f48, hi: 0x9aa3b2, holder: 0x0c0d10, plume: 0x9a1620, plume2: 0x2a2c34, pearl: 0xd8dce2 });
}
