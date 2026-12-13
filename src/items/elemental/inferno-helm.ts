import type { Look } from "../../profile/types";
import type { HatCtx, ItemMeta } from "../types";
import { buildSpartan } from "../medieval/_helms";
import { glowRings, fire } from "./_elemental";

/** Mũ Spartan thép núi lửa đen thẫm, viền nóng đỏ, bờm lông lửa cam; vân dung nham phát sáng quanh mũ, lưỡi lửa bập bùng trên đỉnh, tàn lửa bốc lên và quầng đỏ cam. */
export const meta: ItemMeta = { id: "head.elem.inferno", slot: "head", tokenId: 136, rarity: "legendary", vi: "Mũ Hiệp Sĩ Hỏa Ngục", en: "Inferno knight helm" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, nohair: true, c: 0x2c1612 } } };

export function build(c: HatCtx) {
  buildSpartan(c, { metal: 0x2c1612, aged: 0x14090a, hi: 0xc2542a, holder: 0x0a0505, plume: 0xe8400c, plume2: 0xffa31a, pearl: 0xffd25a });
  glowRings(c, "spartan", 0xff6a14, 2.6);
  fire(c, "spartan", { cols: [0xb31200, 0xff5200, 0xff9a24], ember: 0xffa030, halo: 0xff5a14 });
}
