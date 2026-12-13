import type { Look } from "../../profile/types";
import type { HatCtx, ItemMeta } from "../types";
import { buildKabuto } from "./_kabuto";

/** Sơn hồng phấn, viền bạc: cánh hoa anh đào rơi quanh mũ. */
export const meta: ItemMeta = { id: "head.samurai.sakura", slot: "head", tokenId: 149, rarity: "epic", vi: "Mũ Samurai Hoa Anh Đào", en: "Sakura samurai kabuto" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, nohair: true, c: 0xc2587a } } };

export function build(c: HatCtx) {
  buildKabuto(c, { lacquer: 0xc2587a, trim: 0xf3e6ee, horn: 0xffd9e4, steel: 0x4a2a36, cord: 0xfff0f4, glow: 0xff9ec4 });
  c.fx.emitter({ map: "glow", color: 0xffa8c8, n: 22, size: 0.65, op: 0.95, origin: [0, 11, -0.2], spread: [5.5, 1, 4.5], dir: [2.5, -10, 0], life: 3.4, sway: 1.2, additive: false });
  c.fx.emitter({ map: "star", color: 0xffe3ee, n: 7, size: 0.7, op: 1, origin: [0, 7, -0.2], spread: [4.5, 3, 3.5], dir: [0, 0.6, 0], life: 1.8, twinkle: true });
  c.fx.halo(0xff86b0, 16, 0.3, { at: [0, 6.2, -0.8], pulse: 0.3, speed: 2 });
  c.fx.breathe(0.8, 1.2, 2.4);
}
