import type { Look } from "../../profile/types";
import type { HatCtx, ItemMeta } from "../types";
import { buildKabuto, hornRails, hornTip } from "./_kabuto";
import { railTongues, railPlume } from "../railFx";

/** Sơn đỏ than, viền nóng: lửa trên đỉnh và hai đầu sừng, tàn lửa bay. */
export const meta: ItemMeta = { id: "head.samurai.fire", slot: "head", tokenId: 146, rarity: "legendary", vi: "Mũ Samurai Hỏa Diệm", en: "Flame samurai kabuto" };
export const look: Look = { t: "def", def: { hat: { kind: "item", id: meta.id, nohair: true, c: 0x4a0f0b } } };

export function build(c: HatCtx) {
  buildKabuto(c, { lacquer: 0x4a0f0b, trim: 0xff8a2a, horn: 0xffb83a, steel: 0x2b1512, cord: 0x14090a, glow: 0xff6a14 });
  const cols: [number, number, number] = [0xb31200, 0xff5200, 0xff9a24], list = [];
  for (const s of [-1, 1]) {   // LỬA CHẠY ÔM THEO HAI SỪNG: hàng cháy dọc mép ngoài, hàng dọc mép trong (khe chữ V), một ngọn lớn ở đầu sừng
    const r = hornRails(s);
    list.push(...railTongues(r.outer, { n: 13, h: 1.9, w: 0.62, from: 0.03, to: 0.97, up: 0.9, out: 0.5, back: 0.1, run: 1.6, seed: s }));
    list.push(...railTongues(r.inner, { n: 9, h: 1.5, w: 0.5, from: 0.3, to: 0.95, up: 0.95, out: 0.3, back: 0.1, run: 1.6, seed: s + 3, hot: 1.1 }));
    list.push(railPlume(r.mid, 1, { h: 3.4, w: 0.95, lean: [0, 0, -0.15] }));
  }
  c.fx.tongues(list, cols, 8 / 6);
  c.fx.tongues([{ p: [0, 8.45, -0.15], d: [0, 1, -0.1], L: 2.2, W: 0.9 }], cols, 1);   // lửa bốc từ lỗ tehen trên đỉnh chỏm
  for (const s of [-1, 1]) {   // tàn lửa bay lên từ hai sừng
    const tip = hornTip(s), base = hornRails(s).mid.at(0.35);
    c.fx.emitter({ map: "glow", color: 0xffa030, n: 9, size: 0.36, op: 0.95, origin: [(tip[0] + base[0]) / 2, (tip[1] + base[1]) / 2, (tip[2] + base[2]) / 2], spread: [0.6, 1.4, 0.5], dir: [s * 0.4, 5, -1.2], life: 1.5, grow: -0.6, sway: 0.4, twinkle: true });
    c.fx.halo(0xff5a14, 2.8, 0.7, { at: tip, pulse: 0.4, speed: 5 });
  }
  c.fx.halo(0xff5a14, 12, 0.18, { at: [0, 8.4, -1], pulse: 0.3, speed: 3.2 });
  c.fx.breathe(0.8, 1.25, 3);
}
