import * as THREE from "three";
import { T } from "../../world/smooth";
import type { HatCtx, V3 } from "../types";
import { crestPoint, CREST_SIDE } from "../medieval/_helms";
import { railTongues, railPlume, railTop, crystalRail, arcRail } from "../railFx";
import type { Rail } from "../railFx";

/**
 * MŨ GIÁP HIỆP SĨ NGUYÊN TỐ — dùng lại đúng 3 kiểu mũ giáp trong ../medieval/_helms.ts (Hoàng Gia · Spartan · Bách Phu Trưởng), mỗi món chỉ đổi
 * vật liệu / màu rồi thêm: vân phát sáng (E) chạy quanh đai + vòm, và hiệu ứng ĐỘNG (HatCtx.fx → world/hatFx.ts): lửa, sấm sét, điện, băng, bóng đêm.
 * Lửa / sét / băng BÁM THEO MÀO của từng kiểu mũ (sống mào Spartan, quạt lông Bách Phu Trưởng, mào lá Hoàng Gia) — xem crestRail() và ../railFx.ts.
 * Toạ độ PX trong hệ đầu (đỉnh đầu y ≈ 6.15). Chỉ ngoại hình.
 */
export type Base = "royal" | "spartan" | "centurion";

/** Thông số vòm của từng kiểu mũ (khớp ../medieval/_helms.ts): y0 = tâm vòm, R = bán kính đáy, ry = độ cao nửa elip, top = đỉnh vòm, band = độ cao đai trán + bán kính vòng sáng, dome = độ cao các vòng sáng trên vòm. */
const D: Record<Base, { y0: number; R: number; ry: number; top: number; band: number; br: number; dome: number[] }> = {
  royal: { y0: 4.5, R: 4.05, ry: 3.9, top: 8.4, band: 4.5, br: 4.46, dome: [5.95, 6.9] },
  spartan: { y0: 4.6, R: 3.98, ry: 3.5, top: 8.1, band: 4.05, br: 4.13, dome: [5.5, 6.5, 7.3] },
  centurion: { y0: 4.3, R: 4.0, ry: 3.5, top: 7.8, band: 4.4, br: 4.46, dome: [5.5, 6.4, 7.1] },
};
const ZS = 0.95, ZC = -0.15;   // cùng độ dẹt + dời z với vòm gốc
const domeR = (b: Base, y: number) => { const d = D[b]; return d.R * Math.sqrt(Math.max(0, 1 - ((y - d.y0) / d.ry) ** 2)); };
const ring = (c: HatCtx, y: number, r: number, tube: number, color: number) => c.E.add(new THREE.TorusGeometry(r, tube, 6, 64), color, T(0, y, ZC, Math.PI / 2, 0, 0, 1, ZS, 1));

/** Vân phát sáng: một vòng quanh đai trán + các vòng khắc trên vòm. Phần tự phát sáng "thở" nhịp nhàng. */
export function glowRings(c: HatCtx, b: Base, color: number, speed = 3) {
  const d = D[b];
  ring(c, d.band, d.br, 0.085, color);
  for (const y of d.dome) ring(c, y, domeR(b, y) + 0.07, 0.065, color);
  c.fx.breathe(0.72, 1.28, speed);
}

/** Đường ray dọc MÀO của kiểu mũ `b` (khớp đúng hình mào trong ../medieval/_helms.ts). */
export function crestRail(b: Base): Rail {
  const side = { axis: CREST_SIDE[b].axis, half: CREST_SIDE[b].half };
  return { at: (t, k = 1) => crestPoint(b, t, k).p, out: (t) => crestPoint(b, t).out, side };
}
const topOf = (b: Base) => railTop(crestRail(b));

/* ═════ LỬA: lửa CHẠY dọc theo mào — một hàng cháy trên sống mào, hai hàng ốp hai mặt bên mào, một ngọn lớn ở đỉnh mào; tàn lửa bay từ mào; quầng ấm nhẹ ═════ */
export function fire(c: HatCtx, b: Base, o: { cols: [number, number, number]; ember: number; halo: number; h?: number }) {
  const h = o.h ?? 3.0, rail = crestRail(b), top = topOf(b), wide = b === "spartan" ? 1.15 : b === "centurion" ? 0.9 : 0.8;
  const list = [
    ...railTongues(rail, { n: 17, h: h * (b === "centurion" ? 0.8 : 1.05), w: wide, k: 0.97, run: 1.8 }),                              // sống mào
    ...railTongues(rail, { n: 11, h: h * 0.7, w: wide * 0.7, k: 0.6, side: 1, run: 1.8, seed: 1, hot: 1.1 }),   // mặt bên +
    ...railTongues(rail, { n: 11, h: h * 0.7, w: wide * 0.7, k: 0.6, side: -1, run: 1.8, seed: 2, hot: 1.1 }),  // mặt bên −
    railPlume(rail, b === "centurion" ? 0.5 : b === "spartan" ? 0.42 : 0.5, { h: h * (b === "centurion" ? 1.1 : 1.5), w: wide * 1.2 }),    // ngọn lớn trên đỉnh mào
  ];
  c.fx.tongues(list, o.cols);
  c.fx.emitter({ map: "glow", color: o.ember, n: 18, size: 0.38, op: 0.95, origin: [0, top[1] - 0.5, top[2]], spread: [2.0, 0.8, 2.4], dir: [0, 5.5, -2.5], life: 1.6, grow: -0.6, sway: 0.6, twinkle: true });
  c.fx.halo(o.halo, 13, 0.22, { at: [0, top[1] - 0.8, top[2] - 0.6], pulse: 0.3, speed: 3.2 });
}

/* ═════ SẤM SÉT / ĐIỆN: điện BÒ dọc theo mào (nhảy từng đoạn trên sống mào), tia ngắn bắn toả ra từ mào, vài tia xa giật quanh mũ, tia chớp, quầng chớp nhanh ═════ */
export function lightning(c: HatCtx, b: Base, o: { color: number; halo: number; spark: number; n?: number; tight?: boolean; crest?: boolean; top?: V3 }) {
  const rail = crestRail(b), on = o.crest !== false, top = o.top ?? topOf(b);
  if (on) arcRail(c, rail, { color: o.color, n: 3, span: [0.2, 0.55], rate: 16, jitter: 0.22, thick: 0.08, k: 1, lift: 0.1, spark: 2.2 });          // chạy trên sống mào
  if (on) arcRail(c, rail, { color: o.color, n: 2, span: [0.15, 0.4], rate: 13, jitter: 0.18, thick: 0.06, k: 0.45, lift: 0.1 });                    // chạy sát chân mào
  c.fx.arcs({   // vài tia xa: từ một điểm trên mào giật ra quanh mũ
    color: o.color, n: Math.max(1, (o.n ?? 3) - 1), segs: 7, thick: 0.07, rate: 11, chance: 0.6, jitter: 0.55,
    a: (rr) => (on ? crestPoint(b, rr()).p : [(rr() - 0.5) * 3, (o.top?.[1] ?? 8) - 0.3, ZC + (rr() - 0.5) * 3]),
    b: (rr) => { const ang = rr() * 6.283, r = 4.6 + rr() * 2.2; return [Math.cos(ang) * r, 4.4 + rr() * 5, ZC + Math.sin(ang) * r * 0.9]; },
  });
  if (o.tight) c.fx.arcs({   // điện từ hai bên má nhảy lên sống mào (mũ điện từ)
    color: o.color, n: 2, segs: 6, thick: 0.06, rate: 18, chance: 0.7, jitter: 0.4,
    a: (rr) => [(rr() < 0.5 ? -1 : 1) * 4.2, 3.8 + rr() * 1.6, 0.2 + rr() * 1.2], b: (rr) => crestPoint(b, 0.2 + rr() * 0.6).p,
  });
  c.fx.halo(o.halo, 16, 0.42, { at: [0, 6.2, -0.8], pulse: 0.55, speed: 9 });
  c.fx.emitter({ map: "star", color: o.spark, n: 8, size: 0.55, op: 1, origin: [0, top[1] - 0.6, top[2]], spread: [2.6, 1.6, 2.8], dir: [0, 0.8, 0], life: 0.9, twinkle: true, sway: 0.15 });
  c.fx.breathe(0.75, 1.3, 8);
}

/* ═════ BĂNG: tinh thể pha lê MỌC DỌC theo mào (hai hàng trên sống, một hàng chân mào), mảnh băng quay quanh mũ, tuyết rơi, quầng xanh lạnh ═════ */
export function frost(c: HatCtx, b: Base, o: { ice: number; glow: number; snow: number; halo: number; shards?: number; crest?: boolean; top?: V3 }) {
  const rail = crestRail(b), top = o.top ?? topOf(b);
  if (o.crest !== false) crystalRail(c, rail, { n: 11, len: 2.9, r: 0.5, ice: o.ice, glow: o.glow, k: 0.98, up: 0.5 });                          // sống mào: tinh thể lớn
  if (o.crest !== false) crystalRail(c, rail, { n: 8, len: 1.7, r: 0.34, ice: o.ice, glow: o.glow, k: 0.5, from: 0.06, to: 0.94, up: 0.25, seed: 3 });   // giữa mào: tinh thể nhỏ
  c.fx.orbit({ geo: new THREE.OctahedronGeometry(0.5), color: o.ice, n: o.shards ?? 4, at: [0, 7.2, ZC], orbit: 5.5, orbitSpeed: 0.7, spin: [1.4, 2.1, 0], additive: false, opacity: 0.85, bob: [0.35, 2] });
  c.fx.emitter({ map: "glow", color: o.snow, n: 16, size: 0.34, op: 0.9, origin: [0, top[1] + 2.2, ZC], spread: [4.4, 0.6, 3.8], dir: [0, -9, 0], life: 2.6, sway: 0.7 });
  c.fx.emitter({ map: "star", color: o.glow, n: 6, size: 0.6, op: 1, origin: [0, top[1] - 1, top[2]], spread: [1.8, 1.6, 2.6], dir: [0, 0.6, 0], life: 1.6, twinkle: true, sway: 0.1 });
  c.fx.halo(o.halo, 16, 0.36, { at: [0, 6.2, -0.8], pulse: 0.25, speed: 2 });
}

/* ═════ BÓNG ĐÊM: lửa tím đen chạy dọc theo mào, mảnh hư không quay quanh, khói tím bốc từ mào, sao tím lấp lánh ═════ */
export function shadow(c: HatCtx, b: Base, o: { cols: [number, number, number]; shard: number; spark: number; smoke: number; halo: number; flames?: boolean; top?: V3 }) {
  const rail = crestRail(b), top = o.top ?? topOf(b), wide = b === "spartan" ? 1.1 : 0.9;
  if (o.flames !== false) c.fx.tongues([
    ...railTongues(rail, { n: 15, h: 3.0, w: wide, k: 0.97, run: 1.5 }),
    ...railTongues(rail, { n: 9, h: 2.0, w: wide * 0.7, k: 0.6, side: 1, run: 1.5, seed: 1 }),
    ...railTongues(rail, { n: 9, h: 2.0, w: wide * 0.7, k: 0.6, side: -1, run: 1.5, seed: 2 }),
    railPlume(rail, 0.5, { h: 4.3, w: wide * 1.3 }),
  ], o.cols, 5 / 6);
  c.fx.orbit({ geo: new THREE.TetrahedronGeometry(0.55), color: o.shard, n: 5, at: [0, 7.0, ZC], orbit: 5.4, orbitSpeed: -0.6, spin: [1.8, 1.1, 0.7], additive: true, opacity: 0.9, bob: [0.4, 1.7], flicker: 0.3 });
  c.fx.emitter({ map: "smoke", color: o.smoke, n: 8, size: 2.3, op: 0.55, origin: [0, top[1] - 0.6, top[2]], spread: [1.6, 0.4, 2.2], dir: [0, 4.5, 0], life: 2.4, grow: 1.2, additive: false, sway: 0.4 });
  c.fx.emitter({ map: "star", color: o.spark, n: 7, size: 0.55, op: 1, origin: [0, 6.5, ZC], spread: [4, 2.6, 3.4], dir: [0, 0.7, 0], life: 1.5, twinkle: true, sway: 0.12 });
  c.fx.halo(o.halo, 17, 0.4, { at: [0, 6.2, -0.8], pulse: 0.4, speed: 2.6 });
}
