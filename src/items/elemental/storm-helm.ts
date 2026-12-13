import type { Look } from "../../profile/types";
import type { HatCtx, ItemMeta } from "../types";
import { buildSpartan } from "../medieval/_helms";
import { glowRings, lightning } from "./_elemental";

/** Mũ Spartan thép xám bạc, bờm lông trắng – xanh bão; sét trắng xanh giật liên hồi quanh mũ, quầng chớp lạnh. */
export const meta: ItemMeta = { id: "head.elem.storm", slot: "head", tokenId: 141, rarity: "epic", vi: "Mũ Hiệp Sĩ Bão Tố", en: "Stormbreaker knight helm" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, nohair: true, c: 0x8a98ac } } };

export function build(c: HatCtx) {
  buildSpartan(c, { metal: 0x8a98ac, aged: 0x4a5668, hi: 0xe6f0ff, holder: 0x1c2230, plume: 0xeaf4ff, plume2: 0x5a86d0, pearl: 0xfff7b0 });
  glowRings(c, "spartan", 0xbfe6ff, 6);
  lightning(c, "spartan", { color: 0xdff3ff, halo: 0x8fb8ff, spark: 0xfff7a0, n: 4 });
}
