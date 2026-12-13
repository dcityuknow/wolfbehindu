import type { Look } from "../../profile/types";
import type { HatCtx, ItemMeta } from "../types";
import { buildRoyal } from "../medieval/_helms";
import { glowRings, lightning } from "./_elemental";

/** Mũ Vàng Hoàng Gia đúc bằng thép than chì, viền và mào lá xanh lơ; mạch plasma phát sáng, tia điện nhảy từ má lên đỉnh mào. */
export const meta: ItemMeta = { id: "head.elem.plasma", slot: "head", tokenId: 138, rarity: "epic", vi: "Mũ Hiệp Sĩ Điện Từ", en: "Plasma knight helm" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, nohair: true, c: 0x1e2733 } } };

export function build(c: HatCtx) {
  buildRoyal(c, { gold: 0x1e2733, hi: 0x35e6ff, lo: 0x0a0f16, gem: 0x35e6ff, gem2: 0xb04dff, blade2: 0x22d6ee });
  glowRings(c, "royal", 0x2ee6ff, 5);
  lightning(c, "royal", { color: 0x4df0ff, halo: 0x20c8ff, spark: 0xffffff, n: 3, tight: true });
}
