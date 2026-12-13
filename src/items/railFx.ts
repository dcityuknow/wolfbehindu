import * as THREE from "three";
import type { HatCtx, Tongue, V3 } from "./types";

/**
 * HIỆU ỨNG BÁM THEO HÌNH MŨ — lửa / tia sét / tinh thể băng chạy DỌC một "đường ray" nằm trên chính bộ phận của nón:
 * sống mào Spartan, quạt lông Bách Phu Trưởng, mào lá Hoàng Gia, hai sừng kuwagata của Samurai…
 * Đường ray = hàm at(t, k) cho điểm trên bộ phận đó (t = 0 → 1 dọc bộ phận, k = 0 → 1 từ chân lên mép ngoài) và out(t) = hướng "ra khỏi bề mặt".
 * Toạ độ PX trong hệ đầu (như HatCtx). Chỉ ngoại hình.
 */
export interface Rail {
  at(t: number, k?: number): V3;
  out(t: number): V3;
  /** Trục ngang + nửa bề dày của bộ phận (nếu có) — để ốp lửa / điện lên hai mặt bên. */
  side?: { axis: V3; half: number };
}

const nrm = (v: V3): V3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const UP: V3 = [0, 1, 0];

/** Đường ray nối các điểm có sẵn (nội suy tuyến tính, hướng `out` cũng nội suy). */
export function polyRail(pts: V3[], outs: V3[]): Rail {
  const n = pts.length - 1, lerp = (a: V3[], t: number): V3 => {
    const f = Math.min(Math.max(t, 0), 1) * n, i = Math.min(Math.floor(f), n - 1), u = f - i, A = a[i], B = a[i + 1];
    return [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u, A[2] + (B[2] - A[2]) * u];
  };
  return { at: (t) => lerp(pts, t), out: (t) => nrm(lerp(outs, t)) };
}

/** Hướng đi dọc đường ray tại t (chênh lệch hữu hạn). */
export function railTangent(r: Rail, t: number): V3 {
  const a = r.at(Math.max(0, t - 0.02)), b = r.at(Math.min(1, t + 0.02));
  return nrm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
}

/** Điểm cao nhất của đường ray (đặt hạt bay / quầng sáng / tuyết đúng trên đỉnh mào). */
export function railTop(r: Rail | Rail[]): V3 {
  let best: V3 = [0, -1e9, 0];
  for (const rr of Array.isArray(r) ? r : [r]) for (let i = 0; i <= 24; i++) { const p = rr.at(i / 24); if (p[1] > best[1]) best = p; }
  return best;
}

export interface RailFlameOpt {
  n: number; h: number; w: number;
  from?: number; to?: number;      // đoạn của đường ray (0..1)
  k?: number;                      // độ cao gốc lửa trên bộ phận (0 = chân, 1 = mép ngoài)
  up?: number; out?: number; back?: number;   // trọng số hướng lửa: bốc lên · toả ra khỏi bề mặt · vuốt ra sau
  side?: 1 | -1;                   // ốp lên mặt bên (+/−) của bộ phận thay vì sống
  run?: number;                    // số chu kỳ gợn lửa chạy dọc đường ray (0 = nháy ngẫu nhiên)
  hot?: number; sw?: number; seed?: number;
}

/** Dải lưỡi lửa mọc dọc đường ray. Gộp nhiều dải rồi gọi c.fx.tongues MỘT lần để cả cụm chung 1 mesh. */
export function railTongues(rail: Rail, o: RailFlameOpt): Tongue[] {
  const out: Tongue[] = [], from = o.from ?? 0, to = o.to ?? 1, k = o.k ?? 1;
  const wu = o.up ?? 0.85, wo = o.out ?? 0.55, wb = o.back ?? 0.25, run = o.run ?? 1.6, seed = o.seed ?? 0;
  for (let i = 0; i < o.n; i++) {
    const t = o.n === 1 ? (from + to) / 2 : from + ((to - from) * i) / (o.n - 1);
    const p = rail.at(t, k), ou = rail.out(t), hk = 0.78 + 0.44 * (((i * 37 + seed * 11) % 5) / 4);
    const sd = o.side && rail.side ? rail.side.axis : [0, 0, 0] as V3, sh = o.side && rail.side ? o.side * rail.side.half : 0;
    const d = nrm([ou[0] * wo + sd[0] * (o.side ?? 0) * 0.45, ou[1] * wo + wu, ou[2] * wo - wb + sd[2] * (o.side ?? 0) * 0.45]);
    out.push({ p: [p[0] + sd[0] * sh, p[1] + sd[1] * sh, p[2] + sd[2] * sh], d, L: o.h * hk, W: o.w * (0.85 + 0.3 * hk), ph: run ? -t * run * 6.2832 + seed : undefined, sw: o.sw ?? 0.16, hot: o.hot });
  }
  return out;
}

/** Một lưỡi lửa lớn ở một điểm của đường ray (ngọn sừng, đỉnh mào). */
export function railPlume(rail: Rail, t: number, o: { h: number; w: number; k?: number; lean?: V3; hot?: number }): Tongue {
  const p = rail.at(t, o.k ?? 1), ou = rail.out(t), d = nrm([ou[0] * 0.25 + (o.lean?.[0] ?? 0), ou[1] * 0.25 + 1, ou[2] * 0.25 + (o.lean?.[2] ?? -0.1)]);
  return { p, d, L: o.h, W: o.w, sw: 0.2, hot: o.hot ?? 1.1 };
}

/** Tinh thể băng mọc dọc đường ray, hướng ra ngoài bộ phận (kính trong suốt GL + lõi sáng E). */
export function crystalRail(c: HatCtx, rails: Rail | Rail[], o: { n: number; len: number; r?: number; ice: number; glow?: number; k?: number; from?: number; to?: number; up?: number; sink?: number; seed?: number }) {
  const list = Array.isArray(rails) ? rails : [rails], q = new THREE.Quaternion(), m = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  const from = o.from ?? 0, to = o.to ?? 1, r = o.r ?? 0.42, sink = o.sink ?? 0.3, seed = o.seed ?? 0;
  for (const rail of list) for (let i = 0; i < o.n; i++) {
    const t = o.n === 1 ? (from + to) / 2 : from + ((to - from) * i) / (o.n - 1), p = rail.at(t, o.k ?? 1), ou = rail.out(t);
    const dir = new THREE.Vector3(...nrm([ou[0], ou[1] + (o.up ?? 0.35), ou[2]])), lk = 0.6 + 0.8 * (((i * 53 + seed * 7) % 7) / 6), L = o.len * lk;
    const pos = new THREE.Vector3(p[0], p[1], p[2]).addScaledVector(dir, L / 2 - sink);
    q.setFromUnitVectors(up, dir);
    c.GL.add(new THREE.CylinderGeometry(0, r * (0.7 + 0.3 * lk), L, 6), o.ice, m.compose(pos, q, one));
    if (o.glow !== undefined) c.E.add(new THREE.CylinderGeometry(0, r * 0.3, L * 0.8, 6), o.glow, m.compose(pos.clone().addScaledVector(dir, -L * 0.04), q, one));
  }
}

/**
 * Tia điện BÒ dọc đường ray: mỗi lần giật, tia nối hai điểm cách nhau `span` trên đường ray (dính sát bề mặt, ít xoắn) — nhìn như điện chạy trên mào / sừng.
 * `spark` > 0: thêm tia ngắn bắn toả ra ngoài từ điểm đó (chiều dài `spark`).
 */
export function arcRail(c: HatCtx, rails: Rail | Rail[], o: { color: number; n: number; span?: [number, number]; rate?: number; chance?: number; jitter?: number; thick?: number; segs?: number; k?: number; lift?: number; spark?: number }) {
  const list = Array.isArray(rails) ? rails : [rails], span = o.span ?? [0.2, 0.5], k = o.k ?? 1, lift = o.lift ?? 0.12;
  let cur = list[0], t1 = 0, t2 = 0;
  const pt = (t: number): V3 => { const p = cur.at(t, k), ou = cur.out(t); return [p[0] + ou[0] * lift, p[1] + ou[1] * lift, p[2] + ou[2] * lift]; };
  c.fx.arcs({
    color: o.color, n: o.n, segs: o.segs ?? 6, thick: o.thick ?? 0.07, rate: o.rate ?? 15, chance: o.chance ?? 0.85, jitter: o.jitter ?? 0.2,
    a: (rr) => { cur = list[Math.floor(rr() * list.length) % list.length]; const w = span[0] + rr() * (span[1] - span[0]); t1 = rr() * (1 - w); t2 = t1 + w; return pt(t1); },
    b: (rr) => {
      if (o.spark && rr() < 0.4) { const p = pt(t1 + (t2 - t1) * rr()), ou = cur.out(t1), s = o.spark * (0.5 + rr()); return [p[0] + ou[0] * s + (rr() - 0.5), p[1] + ou[1] * s + rr() * 0.6, p[2] + ou[2] * s + (rr() - 0.5)]; }
      return pt(t2);
    },
  });
}
