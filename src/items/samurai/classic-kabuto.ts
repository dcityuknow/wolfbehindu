import type { Look } from "../../profile/types";
import type { HatCtx, ItemMeta } from "../types";
import { buildKabuto } from "./_kabuto";

/** Bản gốc theo tệp mẫu: sơn mài đen bóng, sừng và viền vàng, mặt nạ thép tối. */
export const meta: ItemMeta = { id: "head.samurai.classic", slot: "head", tokenId: 144, rarity: "epic", vi: "Mũ Samurai Kabuto", en: "Samurai kabuto" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, nohair: true, c: 0x17191f } } };

export function build(c: HatCtx) {
  buildKabuto(c, { lacquer: 0x17191f, trim: 0xf2b93c, horn: 0xf5c842, steel: 0x4b5058, cord: 0x9a1b22 });
}
