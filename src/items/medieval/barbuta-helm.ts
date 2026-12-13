import type { Look } from "../../profile/types";
import type { HatCtx, ItemMeta } from "../types";
import { buildRoyal } from "./_helms";

/** Mũ Vàng Hoàng Gia: vòm vàng khắc vòng đồng tâm, đai trán đinh tán, huy chương ruby + ngọc bích, sống mũi, má che khắc hoa văn, mào lá điêu khắc. */
export const meta: ItemMeta = { id: "head.med.barbuta", slot: "head", tokenId: 84, rarity: "rare", vi: "Mũ Vàng Hoàng Gia", en: "Royal gold helm" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, nohair: true, c: 0xe0b13a } } };

export function build(c: HatCtx) {
  buildRoyal(c, { gold: 0xe0b13a, hi: 0xffe27a, lo: 0xa87a1e, gem: 0xc4202a, gem2: 0x2a56c8 });
}
