import type { Look } from "../../profile/types";
import type { HatCtx, ItemMeta } from "../types";
import { buildKabuto, hornRails } from "./_kabuto";
import { railTongues, railPlume } from "../railFx";
import { shadow } from "../elemental/_elemental";

/** Đen tím: lửa hư không, mảnh tối quay quanh đầu, khói tím. */
export const meta: ItemMeta = { id: "head.samurai.shadow", slot: "head", tokenId: 148, rarity: "legendary", vi: "Mũ Samurai Bóng Đêm", en: "Shadow samurai kabuto" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, nohair: true, c: 0x120d1c } } };

export function build(c: HatCtx) {
  buildKabuto(c, { lacquer: 0x120d1c, trim: 0x8a5cd6, horn: 0x3a2a5a, steel: 0x1c1628, cord: 0x5a1f8a, glow: 0xc06bff });
  const cols: [number, number, number] = [0x2a0650, 0x7a1fd0, 0xe0a0ff], list = [];
  for (const s of [-1, 1]) {   // LỬA HƯ KHÔNG CHẠY ÔM THEO HAI SỪNG
    const r = hornRails(s);
    list.push(...railTongues(r.outer, { n: 13, h: 1.9, w: 0.62, from: 0.03, to: 0.97, up: 0.9, out: 0.5, back: 0.1, run: 1.4, seed: s }));
    list.push(...railTongues(r.inner, { n: 9, h: 1.5, w: 0.5, from: 0.3, to: 0.95, up: 0.95, out: 0.3, back: 0.1, run: 1.4, seed: s + 3 }));
    list.push(railPlume(r.mid, 1, { h: 3.2, w: 0.95, lean: [0, 0, -0.15] }));
  }
  c.fx.tongues(list, cols, 5 / 6);
  shadow(c, "royal", { cols, shard: 0x9a4dff, spark: 0xd9a8ff, smoke: 0x2b1244, halo: 0x7a2bd8, flames: false, top: [0, 8.4, -0.15] });
}
