import type { Look } from "../../profile/types";
import type { HatCtx, ItemMeta } from "../types";
import { buildKabuto, hornRails, hornTip } from "./_kabuto";
import { arcRail } from "../railFx";
import { lightning } from "../elemental/_elemental";

/** Sơn chàm, sừng vàng điện: tia sét phóng giữa hai đầu sừng và giật quanh mũ. */
export const meta: ItemMeta = { id: "head.samurai.thunder", slot: "head", tokenId: 145, rarity: "legendary", vi: "Mũ Samurai Sấm Sét", en: "Thunder samurai kabuto" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, nohair: true, c: 0x1d2a52 } } };

export function build(c: HatCtx) {
  buildKabuto(c, { lacquer: 0x1d2a52, trim: 0xe8c547, horn: 0xffdf5a, steel: 0x39456b, cord: 0x2f7fe0, glow: 0x6fd8ff });
  const rails = [-1, 1].flatMap((s) => { const r = hornRails(s); return [r.outer, r.inner]; });
  arcRail(c, rails, { color: 0xbfeaff, n: 4, span: [0.25, 0.6], rate: 17, chance: 0.92, jitter: 0.2, thick: 0.09, segs: 6, lift: 0.1, spark: 2.0 });   // ĐIỆN BÒ DỌC HAI SỪNG
  c.fx.arcs({ color: 0xbfeaff, n: 2, segs: 9, thick: 0.1, rate: 16, chance: 0.9, jitter: 0.75, a: () => hornTip(-1), b: () => hornTip(1) });   // sét phóng giữa hai đầu sừng
  lightning(c, "royal", { color: 0x8fdcff, halo: 0x3f8cff, spark: 0xfff27a, n: 2, crest: false, top: [0, 8.4, -0.15] });
}
