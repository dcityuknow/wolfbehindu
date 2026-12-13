import type { Look } from "../../profile/types";
import type { HatCtx, ItemMeta } from "../types";
import { buildKabuto, hornRails } from "./_kabuto";
import { crystalRail } from "../railFx";
import { frost } from "../elemental/_elemental";

/** Giáp xanh băng, sừng bạc: tinh thể mọc quanh chỏm, mảnh băng quay và tuyết rơi. */
export const meta: ItemMeta = { id: "head.samurai.frost", slot: "head", tokenId: 147, rarity: "legendary", vi: "Mũ Samurai Băng Giá", en: "Frost samurai kabuto" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, nohair: true, c: 0x6fa9cf } } };

export function build(c: HatCtx) {
  buildKabuto(c, { lacquer: 0x6fa9cf, trim: 0xe8f7ff, horn: 0xd5efff, steel: 0x8fb4cc, cord: 0x2c5d8c, glow: 0x7fe9ff });
  for (const s of [-1, 1]) {   // TINH THỂ BĂNG MỌC DỌC HAI SỪNG: mép ngoài + mép trong, ngọn sừng đóng thành chùm băng
    const r = hornRails(s);
    crystalRail(c, r.outer, { n: 9, len: 2.1, r: 0.36, ice: 0xbfeeff, glow: 0x7fe9ff, from: 0.06, to: 0.95, up: 0.45, sink: 0.2, seed: s + 2 });
    crystalRail(c, r.inner, { n: 6, len: 1.5, r: 0.3, ice: 0xbfeeff, glow: 0x7fe9ff, from: 0.35, to: 0.92, up: 0.6, sink: 0.2, seed: s + 5 });
    crystalRail(c, r.mid, { n: 1, len: 3.6, r: 0.5, ice: 0xd8f6ff, glow: 0x7fe9ff, from: 1, to: 1, up: 1.0, sink: 0.3 });
  }
  frost(c, "royal", { ice: 0xbfeeff, glow: 0x7fe9ff, snow: 0xffffff, halo: 0x6fd4ff, crest: false, top: [0, 8.4, -0.15] });
}
