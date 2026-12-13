import type { Look } from "../../profile/types";
import type { HatCtx, ItemMeta } from "../types";
import { buildRoyal } from "./_helms";

/** Mũ Vàng Hoàng Đế: vàng đậm khảm ngọc, mào lá xen đỏ thẫm – vàng sáng. */
export const meta: ItemMeta = { id: "head.med.visored", slot: "head", tokenId: 86, rarity: "epic", vi: "Mũ Vàng Hoàng Đế", en: "Emperor's gold helm" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, nohair: true, c: 0xd89a2a } } };

export function build(c: HatCtx) {
  buildRoyal(c, { gold: 0xd89a2a, hi: 0xfff0a8, lo: 0x8a5a14, gem: 0x2a56c8, gem2: 0xc4202a, blade2: 0xb81c2c });
}
