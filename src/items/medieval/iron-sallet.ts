import type { Look } from "../../profile/types";
import type { HatCtx, ItemMeta } from "../types";
import { buildSpartan } from "./_helms";

/** Mũ Chiến Binh Spartan (Corinthian): vòm đồng cổ, mặt nạ khoét khe mắt + sống mũi, giá mào tối đính ngọc trai, bờm lông xanh lam – vàng cát. */
export const meta: ItemMeta = { id: "head.med.sallet", slot: "head", tokenId: 82, rarity: "uncommon", vi: "Mũ Chiến Binh Spartan", en: "Spartan warrior helm" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, nohair: true, c: 0xd8b46c } } };

export function build(c: HatCtx) {
  buildSpartan(c, { metal: 0xd8b46c, aged: 0xb69148, hi: 0xe9cd8c, holder: 0x15181e, plume: 0x163868, plume2: 0xd4a359, pearl: 0xf8fafc });
}
