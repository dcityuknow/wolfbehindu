/**
 * Dáng cây: thân cong / uốn / xoắn, cành vươn ngang, tán thành từng cụm. Chỉ sinh hình (đoạn gỗ + cụm lá) qua TreeEmit,
 * không đụng scene → dùng chung cho rừng (terrain.ts) và cổ thụ thánh địa (sanctuary.ts). Ngẫu nhiên theo hash(toạ độ) để mọi máy giống nhau.
 */
import { hash } from "./noise";

export type V3 = [number, number, number];
export interface TreeEmit {
  /** Đoạn gỗ từ a tới b, đường kính w. */
  limb(a: V3, b: V3, w: number, color: number): void;
  /** Cụm lá: tâm + kích thước. */
  leaf(x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number): void;
  /** Cổ rễ ở gốc. */
  root(x: number, y: number, z: number, w: number, color: number): void;
}
export type Shape = (e: TreeEmit, x: number, z: number, h: number) => void;

const TAU = Math.PI * 2;
const BARK = [0x5a4332, 0x4d3828, 0x66503a], PALE = 0x8a7a66;
export const CEDAR = [0x2e5f48, 0x376b50, 0x2a5841, 0x437c5a], PINE = [0x3d7a3a, 0x477f3f, 0x35703a], OAK = [0x4d9a3a, 0x5aa843, 0x428c33];
const WILLOW = [0x86b84a, 0x97c455, 0x74a83f], BLOSSOM = [0xf2a6c4, 0xf7bcd4, 0xe98fb4], MAPLE = [0xd2552e, 0xe0762c, 0xb93f27], CYP = [0x2d5a3a, 0x336644];

/** Bộ số ngẫu nhiên riêng cho từng cây. */
const rng = (x: number, z: number) => { let k = 100; return (a = 0, b = 1) => a + (b - a) * hash(x, z, k++); };
type R = ReturnType<typeof rng>;
const pick = (c: number[], r: R) => c[Math.min(c.length - 1, (r() * c.length) | 0)];
const add = (p: V3, dx: number, dy: number, dz: number): V3 => [p[0] + dx, p[1] + dy, p[2] + dz];
/** Điểm cách p một đoạn d theo phương ngang a, cao thêm up. */
const out = (p: V3, a: number, d: number, up: number): V3 => add(p, Math.cos(a) * d, up, Math.sin(a) * d);

/** Đường cong Bézier bậc 3 → chuỗi đoạn gỗ thon dần từ w0 tới w1. Trả về hàm lấy điểm trên đường cong. */
function curve(e: TreeEmit, p0: V3, p1: V3, p2: V3, p3: V3, w0: number, w1: number, color: number, step = 1.25) {
  const at = (t: number): V3 => { const s = 1 - t, a = s * s * s, b = 3 * s * s * t, c = 3 * s * t * t, d = t * t * t;
    return [0, 1, 2].map((i) => a * p0[i] + b * p1[i] + c * p2[i] + d * p3[i]) as V3; };
  const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]) + Math.hypot(p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]) + Math.hypot(p3[0] - p2[0], p3[1] - p2[1], p3[2] - p2[2]);
  const n = Math.max(2, Math.ceil(len / step));
  for (let i = 0; i < n; i++) e.limb(at(i / n), at((i + 1) / n), w0 + (w1 - w0) * ((i + 0.5) / n), color);
  return at;
}
/** Đám tán dẹt kiểu tùng: một cụm giữa + các cụm nhỏ lệch cao thấp quanh viền. */
function pad(e: TreeEmit, r: R, p: V3, w: number, cols: number[], flat = 0.3, n = 3) {
  const t = Math.max(0.5, w * flat);
  e.leaf(p[0], p[1] + t * 0.25, p[2], w * 0.86, t, w * 0.86, pick(cols, r));
  const a0 = r(0, TAU);
  for (let k = 0; k < n; k++) {
    const a = a0 + (k / n) * TAU + r(-0.4, 0.4), d = w * r(0.3, 0.44), s = w * r(0.5, 0.66);
    e.leaf(p[0] + Math.cos(a) * d, p[1] + r(-0.3, 0.25) * t, p[2] + Math.sin(a) * d, s, t * r(0.65, 0.9), s, pick(cols, r));
  }
}

/** Tùng cổ thụ tán rộng: thân ngắn vặn mình, chẻ thành nhiều cành lớn vươn ngang, võng xuống rồi ngóc đầu lên. */
export function spreading(cols: number[], size: number): Shape {
  return (e, x, z, h) => {
    const r = rng(x, z), s = size * r(0.85, 1.15), bark = pick(BARK, r), w = 1.25 * s;
    const base: V3 = [x, h - 0.2, z], a0 = r(0, TAU), fork = out([x, h + r(3.4, 4.4) * s, z], a0, r(0.7, 1.4) * s, 0);
    e.root(x, h + 0.2, z, w * 1.25, bark);
    curve(e, base, [x, h + 1.8, z], out(fork, a0 + 2.2, 1.1 * s, -1.2 * s), fork, w * 1.15, w * 0.8, bark, 1.1);
    const n = 4 + ((r() * 3) | 0);
    for (let k = 0; k < n; k++) {
      const a = a0 + (k / n) * TAU + r(-0.35, 0.35), L = r(3.6, 6) * s, up = r(0.4, 2.6) * s;
      const end = out(fork, a, L, up);
      const at = curve(e, fork, out(fork, a + r(-0.3, 0.3), L * 0.35, up * 0.9 + r(0.2, 1) * s), out(fork, a + r(-0.6, 0.6), L * 0.7, up * 0.2 - r(0, 0.7)), end, w * 0.55, 0.16, bark);
      pad(e, r, add(end, 0, 0.15, 0), r(2.8, 3.8) * s, cols);
      pad(e, r, add(at(0.72), 0, 0.3, 0), r(1.8, 2.6) * s, cols, 0.3, 2);
      const m = at(r(0.45, 0.65)), side = a + (r() < 0.5 ? -1 : 1) * r(0.8, 1.3), tip = out(m, side, r(1.4, 2.4) * s, r(0.7, 1.4) * s);
      curve(e, m, add(m, 0, 0.6, 0), out(tip, side + Math.PI, 0.6, -0.2), tip, 0.26, 0.12, bark);
      pad(e, r, add(tip, 0, 0.1, 0), r(1.8, 2.6) * s, cols, 0.32, 2);
    }
    const top = out(fork, a0 + Math.PI, r(0.3, 1.2), r(3, 4) * s);   // ngọn giữa
    curve(e, fork, add(fork, 0, 1.6 * s, 0), out(top, a0, 1.2, -1), top, w * 0.55, 0.2, bark);
    pad(e, r, top, r(3.4, 4.4) * s, cols, 0.3, 5);
  };
}
/** Cây uốn chữ S: thân lượn qua lại, tán so le hai bên. */
function serpent(cols: number[]): Shape {
  return (e, x, z, h) => {
    const r = rng(x, z), H = r(6.5, 9), a = r(0, TAU), amp = r(2.8, 3.8), bark = pick(BARK, r), w = r(0.65, 0.85);
    const base: V3 = [x, h - 0.2, z], mid = out([x, h + H * 0.52, z], a, amp * 0.25, 0), top = out([x, h + H, z], a, r(-0.4, 0.8), 0);
    e.root(x, h + 0.2, z, w * 1.5, bark);
    const lo = curve(e, base, [x, h + 2, z], out(mid, a, amp, -1.6), mid, w * 1.2, w * 0.8, bark, 1.1);
    const hi = curve(e, mid, out(mid, a + Math.PI, amp, 1.6), out(top, a + Math.PI, amp * 0.5, -1.5), top, w * 0.8, 0.3, bark, 1.1);
    const pts: [V3, number][] = [[lo(0.85), a + Math.PI / 2 + 0.4], [hi(0.25), a + Math.PI], [hi(0.7), a - 0.5]];
    pts.forEach(([p, d], i) => {
      const L = r(1.6, 3), tip = out(p, d + r(-0.4, 0.4), L, r(0.3, 1));
      curve(e, p, add(p, 0, 0.8, 0), add(tip, 0, -0.5, 0), tip, 0.32, 0.14, bark);
      pad(e, r, tip, r(2.3, 3.2) - i * 0.2, cols);
    });
    pad(e, r, top, r(2.8, 3.6), cols, 0.34, 4);
  };
}
/** Cây xoắn: hai thân bện vào nhau, tán tròn bồng bềnh. */
function twisted(cols: number[]): Shape {
  return (e, x, z, h) => {
    const r = rng(x, z), H = r(4.5, 6), a0 = r(0, TAU), bark = pick(BARK, r), turns = r(0.8, 1.2), N = 9;
    e.root(x, h + 0.2, z, 1.4, bark);
    for (let s = 0; s < 2; s++) {
      let prev: V3 = [x, h - 0.2, z];
      for (let i = 1; i <= N; i++) {
        const t = i / N, p = out([x, h + H * t, z], a0 + s * Math.PI + t * turns * TAU, 0.16 + 0.55 * t * t, 0);
        e.limb(prev, p, 0.7 - 0.3 * t, s ? bark : PALE); prev = p;
      }
      const tip = out(prev, a0 + s * Math.PI + turns * TAU + 0.8, r(1.6, 2.4), r(0.8, 1.6));
      curve(e, prev, add(prev, 0, 1, 0), add(tip, 0, -0.6, 0), tip, 0.34, 0.14, bark);
      pad(e, r, tip, r(3, 3.8), cols, 0.5, 4);
    }
    pad(e, r, [x, h + H + r(2, 2.8), z], r(3.6, 4.6), cols, 0.45, 4);
  };
}
/** Cây bị gió tạt: thân cong hẳn về một phía, tán kéo dài theo chiều gió. */
function windswept(cols: number[]): Shape {
  return (e, x, z, h) => {
    const r = rng(x, z), a = r(-0.5, 0.5) + 0.6, H = r(4.6, 6.4), lean = r(3, 4.4), bark = pick(BARK, r), w = r(0.7, 0.95);
    e.root(x, h + 0.2, z, w * 1.5, bark);
    const top = out([x, h + H, z], a, lean, 0);
    const at = curve(e, [x, h - 0.2, z], [x, h + 2.2, z], out(top, a + Math.PI, lean * 0.75, 0.3), top, w * 1.2, 0.3, bark, 1.1);
    for (const t of [0.6, 0.8]) {
      const p = at(t), tip = out(p, a + r(-0.7, 0.7), r(2, 3.4), r(-0.1, 0.9));
      curve(e, p, add(p, 0, 0.7, 0), add(tip, 0, -0.2, 0), tip, 0.3, 0.12, bark);
      pad(e, r, tip, r(2.4, 3.2), cols, 0.24);
    }
    pad(e, r, out(top, a, 0.6, 0.1), r(3.4, 4.4), cols, 0.24, 5);
    pad(e, r, out(top, a + Math.PI, 1.2, 0.8), r(2, 2.8), cols, 0.28, 3);
  };
}
/** Liễu rủ: cành vồng lên rồi buông dài xuống. */
const willow: Shape = (e, x, z, h) => {
  const r = rng(x, z), H = r(3.8, 4.8), a0 = r(0, TAU), bark = BARK[2], fork = out([x, h + H, z], a0, r(0.3, 0.9), 0);
  e.root(x, h + 0.2, z, 1.4, bark);
  curve(e, [x, h - 0.2, z], [x, h + 1.8, z], out(fork, a0 + 2, 0.8, -1), fork, 1.05, 0.7, bark);
  const n = 7;
  for (let k = 0; k < n; k++) {
    const a = a0 + (k / n) * TAU + r(-0.3, 0.3), L = r(2.6, 4), end = out(fork, a, L, r(0.2, 1.2));
    curve(e, fork, out(fork, a, L * 0.25, 2.6), out(fork, a, L * 0.8, 2.6), end, 0.34, 0.1, bark);
    pad(e, r, add(end, 0, 0.5, 0), r(1.8, 2.4), WILLOW, 0.34, 3);
    for (let j = 0; j < 3; j++) {   // dây lá buông
      const len = r(1.2, 2.6), p = out(end, a + r(-1.4, 1.4), r(0, 0.9), 0.3);
      e.leaf(p[0], p[1] - len / 2, p[2], r(0.35, 0.6), len, r(0.35, 0.6), pick(WILLOW, r));
    }
  }
  pad(e, r, add(fork, 0, 2.6, 0), r(3.6, 4.4), WILLOW, 0.4, 5);
};
/** Cây nhiều thân: 3–4 thân toả ra từ một gốc, cong rồi hướng lên. */
function clump(cols: number[]): Shape {
  return (e, x, z, h) => {
    const r = rng(x, z), a0 = r(0, TAU), bark = pick(BARK, r), n = 3 + ((r() * 2) | 0);
    e.root(x, h + 0.2, z, 1.5, bark);
    for (let k = 0; k < n; k++) {
      const a = a0 + (k / n) * TAU + r(-0.4, 0.4), H = r(4.4, 7.2), d = r(1.6, 3.2), top = out([x, h + H, z], a, d, 0);
      curve(e, [x, h - 0.2, z], out([x, h + 2.2, z], a, 0.2, 0), out(top, a, r(-0.2, 1), -H * 0.45), top, 0.55, 0.16, bark);
      pad(e, r, top, r(2.4, 3.6), cols, 0.36);
    }
  };
}
/** Cổ thụ tán vòm (sồi / đa): thân mập, nhiều cành chĩa lên rồi toả ra, tán dày tròn. */
function dome(cols: number[], size: number): Shape {
  return (e, x, z, h) => {
    const r = rng(x, z), s = size * r(0.85, 1.15), a0 = r(0, TAU), bark = pick(BARK, r), fork = out([x, h + r(2.8, 3.6) * s, z], a0, r(0.1, 0.6), 0);
    e.root(x, h + 0.2, z, 1.9 * s, bark);
    curve(e, [x, h - 0.2, z], [x, h + 1.4, z], out(fork, a0 + 2.4, 0.7, -0.8), fork, 1.35 * s, s, bark);
    for (let k = 0; k < 5; k++) {
      const a = a0 + k * 1.256 + r(-0.3, 0.3), end = out(fork, a, r(2.2, 3.4) * s, r(1.6, 3) * s);
      curve(e, fork, out(fork, a, 0.4, 1.8 * s), out(end, a + Math.PI, 1.2, -0.3), end, 0.55 * s, 0.18, bark);
      pad(e, r, add(end, 0, 0.3, 0), r(3, 4) * s, cols, 0.48, 3);
    }
    const top = add(fork, 0, r(3.8, 4.8) * s, 0);
    e.limb(fork, top, 0.45 * s, bark);
    pad(e, r, top, r(4.2, 5) * s, cols, 0.45, 4);
  };
}
/** Tuyết tùng cao: thân hơi lượn, tầng tán dẹt so le (giữ lại nét rừng cũ nhưng không thẳng đuột). */
function cedar(cols: number[], tiers: number, narrow = 1): Shape {
  return (e, x, z, h) => {
    const r = rng(x, z), H = (2.4 + tiers * 1.45) * r(0.85, 1.15), bark = pick(BARK, r), a = r(0, TAU), bend = r(0.4, 1.3) * narrow, w = 0.4 + tiers * 0.08;
    e.root(x, h + 0.2, z, w * 1.5, bark);
    const at = curve(e, [x, h - 0.2, z], out([x, h + H * 0.35, z], a, bend * 0.2, 0), out([x, h + H * 0.65, z], a + Math.PI, bend, 0), out([x, h + H, z], a, bend * 0.6, 0), w * 1.2, 0.18, bark, 1.1);
    for (let i = 0; i < tiers; i++) {
      const t = 0.42 + (0.55 * i) / Math.max(1, tiers - 1), p = at(t), big = (1 - (i / tiers) * 0.7) * narrow, d = a + i * 2.4 + r(-0.5, 0.5);
      const tip = out(p, d, r(1.2, 2.4) * big, r(-0.2, 0.4));
      e.limb(p, tip, 0.22, bark);
      pad(e, r, tip, r(2.8, 3.8) * big, cols, 0.28, 3);
      pad(e, r, out(p, d + Math.PI, r(0.6, 1.2) * big, 0.2), r(2, 2.8) * big, cols, 0.28, 2);
    }
    e.leaf(...add(at(1), 0, 0.5, 0), 1.1 * narrow, 1.3, 1.1 * narrow, cols[0]);
  };
}

/** Bách: cột lá dày, ngọn hơi nghiêng. */
const cypress: Shape = (e, x, z, h) => {
  const r = rng(x, z), H = r(7, 10), a = r(0, TAU), bend = r(0.2, 0.9), bark = BARK[1];
  e.root(x, h + 0.2, z, 0.85, bark);
  const at = curve(e, [x, h - 0.2, z], [x, h + H * 0.35, z], out([x, h + H * 0.7, z], a, -bend * 0.4, 0), out([x, h + H, z], a, bend, 0), 0.55, 0.12, bark, 1.2);
  for (let i = 0; i < 9; i++) {
    const t = 0.24 + i * 0.095, p = at(Math.min(1, t)), w = 2.5 * Math.sin(Math.PI * (0.22 + 0.7 * (i / 9))) * r(0.85, 1.15);
    e.leaf(p[0] + r(-0.2, 0.2), p[1], p[2] + r(-0.2, 0.2), w, 1.5, w, pick(CYP, r));
  }
};

export interface SpeciesDef { r: number; tw: number; kind: number; make: Shape }
/** r = bán kính chiếm chỗ · tw = đường kính thân (va chạm) · kind: 0 thông, 1 lá rộng. */
export const SPECIES: Record<string, SpeciesDef> = {
  giant: { r: 6, tw: 1.6, kind: 0, make: spreading(CEDAR, 1.2) },
  spread: { r: 4.4, tw: 1.1, kind: 0, make: spreading(PINE, 0.82) },
  dome: { r: 3.9, tw: 1.2, kind: 1, make: dome(OAK, 0.95) },
  maple: { r: 3.6, tw: 1.0, kind: 1, make: dome(MAPLE, 0.78) },
  willow: { r: 3.6, tw: 1.0, kind: 1, make: willow },
  wind: { r: 3.4, tw: 0.9, kind: 0, make: windswept(CEDAR) },
  blossom: { r: 3.2, tw: 0.8, kind: 1, make: serpent(BLOSSOM) },
  serpent: { r: 3.2, tw: 0.8, kind: 0, make: serpent(PINE) },
  clump: { r: 3.0, tw: 1.0, kind: 1, make: clump(OAK) },
  twist: { r: 3.0, tw: 1.0, kind: 1, make: twisted(OAK) },
  cedar: { r: 2.8, tw: 0.8, kind: 0, make: cedar(CEDAR, 4) },
  young: { r: 1.8, tw: 0.55, kind: 0, make: cedar(CEDAR, 3, 0.7) },
  cypress: { r: 1.4, tw: 0.55, kind: 0, make: cypress },
};
