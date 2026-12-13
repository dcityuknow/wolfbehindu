import type { Look } from "../../profile/types";
import type { HatCtx, ItemMeta } from "../types";
import { buildKabuto, hornTip } from "./_kabuto";

/** Giáp xanh rêu, vân độc: bọt khí độc bốc lên và mắt rồng trên huy hiệu. */
export const meta: ItemMeta = { id: "head.samurai.venom", slot: "head", tokenId: 150, rarity: "epic", vi: "Mũ Samurai Độc Long", en: "Venom dragon samurai kabuto" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, nohair: true, c: 0x12301c } } };

export function build(c: HatCtx) {
  buildKabuto(c, { lacquer: 0x12301c, trim: 0xa6c94a, horn: 0xc9e85a, steel: 0x1d2b20, cord: 0x3f7a1e, glow: 0x7dff3a });
  c.fx.emitter({ map: "glow", color: 0x8dff4a, n: 18, size: 0.75, op: 0.9, origin: [0, 8, -0.2], spread: [3.2, 0.5, 2.8], dir: [0, 5.5, 0], life: 2.2, grow: 0.4, sway: 0.6 });
  c.fx.emitter({ map: "smoke", color: 0x2f6b1c, n: 8, size: 2.4, op: 0.5, origin: [0, 7.8, -0.2], spread: [2.2, 0.4, 2], dir: [0, 4, 0], life: 2.6, grow: 1.2, additive: false, sway: 0.4 });
  for (const s of [-1, 1]) c.fx.halo(0x7dff3a, 2.6, 0.9, { at: hornTip(s), pulse: 0.5, speed: 4 });
  c.fx.halo(0x52c41a, 16, 0.3, { at: [0, 6.2, -0.8], pulse: 0.35, speed: 2.4 });
  c.fx.breathe(0.75, 1.3, 3.5);
}
