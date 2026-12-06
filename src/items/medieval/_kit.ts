import { hb, shade } from "../../world/vxutil";
import type { OutfitCtx, OutfitPart } from "../types";

/**
 * BỘ DỰNG GIÁP HIỆP SĨ DÙNG CHUNG (gốc: mẫu "Arquebus Knight" trong repo KnigtFreejs — giáp tấm phong hoá, vai nhiều lớp có sừng,
 * cổ giáp nhiều vòng, thắt lưng da + khoá đồng, váy xích, áo choàng / tabard rách, đinh tán, vết xước).
 * Mỗi món trong src/items/medieval/*.ts chỉ cần khai báo bảng màu + kiểu từng bộ phận → ra nhiều mẫu khác nhau từ cùng một gốc.
 * Đơn vị PX (xem OutfitCtx trong ../types.ts): thân y 12→24 · x ±4 · z ±2 (mặt trước +z) · vai ở gốc armX · khuỷu = armX.userData.elbow · gối = legX.userData.knee.
 */
export type Fn = (i: number, j: number, k: number, nx: number, ny: number, nz: number) => number;

export interface Pal {
  steel: number; hi: number; lo: number;          // thép: mặt chính / cạnh sáng / mảng tối
  trim: number;                                     // viền kim loại (vàng, bạc, đồng…)
  leather: number; brass: number;                  // da (thắt lưng, quai) / khoá đồng
  cloth?: number; cloth2?: number;                 // vải (tabard, áo choàng): màu chính / màu viền-nếp
  mail?: number; mail2?: number;                   // giáp xích
}
export interface Emblem { rows: string[]; pal: Record<string, number>; y: number; back?: boolean }
export interface KnightOpt {
  pal: Pal; seed: number;
  chest?: "plate" | "mail" | "none";                // lớp ngoài thân
  emblem?: Emblem;                                  // phù hiệu trên ngực (hoặc trên tabard)
  pauldron?: "layered" | "horn" | "spike" | "wing" | "cap" | "none";
  pauldronLining?: number;                          // màu vải lót lộ ra giữa các tầng vai
  sleeve?: "plate" | "mail";
  skirt?: "faulds" | "mail" | "cloth" | "leather" | "none";
  tabard?: { col: number; edge: number; len: number; w?: number; chest?: boolean };
  cape?: { col: number; edge: number; len: number; ragged?: boolean };
  legs?: "plate" | "mail" | "cloth";
  legCloth?: number;
  gorget?: boolean;
  spikes?: boolean;                                 // gai ở khuỷu / gối
}

/* ───────── hàm tô màu từng voxel ───────── */
export const plateFn = (base: number, edge: number, dark: number, seed: number): Fn => (i, j, k, nx, ny, nz) => {
  const e = (i === 0 || i === nx - 1 ? 1 : 0) + (j === 0 || j === ny - 1 ? 1 : 0) + (k === 0 || k === nz - 1 ? 1 : 0);
  if (e >= 2) return edge;                         // cạnh vát sáng → thấy rõ từng tấm giáp
  const r = hb(i, j, k, seed);
  if (r < 0.07) return dark;                       // vết bẩn / lõm
  if (r > 0.95) return shade(edge, 1.08);          // vết xước sáng
  return base;
};
export const mailFn = (m1: number, m2: number, seed: number): Fn => (i, j, k) => (((i + j + k) & 1) === 0 ? (hb(i, j, k, seed) > 0.9 ? shade(m1, 1.2) : m1) : m2);
export const clothFn = (base: number, dark: number, seed: number): Fn => (i, j, k) => ((i % 3 === 0) || hb(i, j, k, seed) > 0.93 ? dark : base);
/** Vẽ hình pixel (mỗi ký tự = 1 ô) lên mặt phẳng z; gộp các ô cùng màu liền nhau thành 1 hộp. */
export function pix(p: OutfitPart, cx: number, cy: number, z: number, rows: string[], pal: Record<string, number>, d = 0.5) {
  const h = rows.length, w = rows[0].length;
  rows.forEach((r, ry) => {
    let x = 0;
    while (x < w) {
      const ch = r[x]; if (ch === "." || ch === " " || pal[ch] === undefined) { x++; continue; }
      let e = x; while (e < w && r[e] === ch) e++;
      p.box(cx - w / 2 + (x + e) / 2, cy + h / 2 - ry - 0.5, z, e - x, 1, d, pal[ch]); x = e;
    }
  });
}

/* ───────── phù hiệu dùng chung ───────── */
export const CROSS = ["..XX..", "..XX..", "XXXXXX", "XXXXXX", "..XX..", "..XX..", "..XX..", "..XX.."];
export const CREST = ["G.GG.G", "GGGGGG", "GDGGDG", ".GGGG.", ".GDDG.", "..GG..", "..GG.."];
export const FLEUR = ["..GG..", ".GGGG.", "G.GG.G", "GGGGGG", ".G..G.", "..GG.."];

/* ───────── bộ dựng chính ───────── */
export function buildKnight(c: OutfitCtx, o: KnightOpt) {
  const P = o.pal, S = o.seed;
  const steel = plateFn(P.steel, P.hi, P.lo, S), steelLo = plateFn(shade(P.steel, 0.78), shade(P.hi, 0.9), shade(P.lo, 0.8), S + 1), steelHi = plateFn(P.hi, shade(P.hi, 1.15), P.steel, S + 2);
  const trim = plateFn(P.trim, shade(P.trim, 1.3), shade(P.trim, 0.65), S + 3);
  const mail = mailFn(P.mail ?? 0x8c929a, P.mail2 ?? 0x5c6168, S + 4);
  const cl = (b: number, d: number) => clothFn(b, d, S + 5);
  const chest = o.chest ?? "plate", sleeve = o.sleeve ?? "plate", legs = o.legs ?? "plate";
  const t = c.part(c.g);

  /* — thân — */
  if (chest === "plate") {
    t.box(0, 19.7, 2.5, 8.6, 7.6, 1.0, steel);                       // giáp ngực
    t.box(0, 20.4, 3.15, 1.2, 6.0, 0.4, steelHi);                    // sống nổi giữa ngực
    t.box(0, 22.6, 2.9, 7.4, 0.8, 0.8, trim);                        // gờ cổ ngực
    t.box(0, 16.2, 3.0, 6.6, 0.6, 0.6, trim);                        // gờ eo ngực
    for (const s of [-1, 1]) { t.box(s * 3.2, 19.2, 3.05, 1.8, 0.5, 0.4, steelLo); t.box(s * 3.2, 18.0, 3.05, 1.8, 0.5, 0.4, steelLo); }   // gân sườn
    t.box(0, 19.7, -2.5, 8.6, 7.6, 1.0, steelLo);                    // giáp lưng
    t.box(0, 20.0, -3.1, 1.0, 6.4, 0.4, steelHi);                    // sống lưng
    for (const s of [-1, 1]) t.box(s * 3.0, 23.7, 0, 1.6, 0.9, 4.4, steel);   // quai vai
    for (const [y, w, d, f] of [[15.1, 8.9, 4.9, steel], [14.1, 9.1, 5.0, steelLo], [13.1, 8.9, 4.9, steel]] as [number, number, number, Fn][]) t.box(0, y, 0, w, 1.0, d, f);   // vành giáp quanh eo (3 tầng)
  } else if (chest === "mail") {
    t.box(0, 19.0, 0, 8.7, 10.0, 4.7, mail);                         // áo xích ôm thân
    t.box(0, 23.4, 0, 8.4, 1.2, 4.6, shade(P.mail ?? 0x8c929a, 0.8));   // cổ áo xích
  }
  if (o.gorget !== false) { t.box(0, 24.15, 0, 7.2, 0.7, 5.2, trim); t.box(0, 24.8, 0, 6.2, 0.7, 4.6, steelLo); }   // cổ giáp 2 vòng
  t.box(0, 12.5, 0, 9.0, 1.1, 5.0, P.leather);                       // thắt lưng da
  t.box(0, 12.5, 2.7, 2.0, 1.4, 0.5, P.brass); t.box(0, 12.5, 3.0, 1.0, 0.7, 0.3, shade(P.brass, 0.6));   // khoá đồng
  for (const s of [-1, 1]) t.box(s * 4.0, 13.1, 1.2, 0.8, 1.6, 1.6, P.leather);   // túi da bên hông (nhỏ, không đụng tay)

  /* — váy / tà — */
  const sk = o.skirt ?? "faulds";
  if (sk === "faulds") {
    for (const [x, len, w] of [[-2.9, 3.6, 2.7], [0, 4.6, 3.0], [2.9, 3.6, 2.7]] as [number, number, number][]) { t.box(x, 12 - len / 2, 2.55, w, len, 0.7, steel); t.box(x, 12 - len + 0.2, 2.9, w, 0.5, 0.3, trim); }
    t.box(0, 9.8, -2.55, 8.2, 4.2, 0.7, steelLo);
  } else if (sk === "mail") {
    t.box(0, 10.2, 0, 8.7, 3.6, 4.8, mail); t.box(0, 8.3, 0, 8.7, 0.5, 4.8, shade(P.mail ?? 0x8c929a, 0.7));
  } else if (sk === "cloth") {
    const col = o.tabard?.col ?? P.cloth ?? 0x555555, ed = o.tabard?.edge ?? P.cloth2 ?? 0x222222;
    for (const [x, len, w] of [[-2.8, 3.8, 2.6], [0, 4.8, 3.0], [2.8, 3.8, 2.6]] as [number, number, number][]) { t.box(x, 12 - len / 2, 2.5, w, len, 0.6, cl(col, ed)); t.box(x, 12 - len + 0.2, 2.8, w, 0.5, 0.3, P.trim); }
    t.box(0, 9.8, -2.5, 8.2, 4.4, 0.6, cl(col, ed));
  } else if (sk === "leather") {
    for (let n = -3; n <= 3; n++) { const len = 4 - (Math.abs(n) % 2) * 0.8; t.box(n * 1.25, 12 - len / 2, 2.45, 1.1, len, 0.6, plateFn(P.leather, shade(P.leather, 1.3), shade(P.leather, 0.6), S + n)); t.box(n * 1.25, 12 - len + 0.5, 2.8, 0.6, 0.6, 0.3, P.brass); }
    t.box(0, 9.8, -2.5, 8.2, 4.2, 0.6, P.leather);
  }

  /* — tabard — */
  if (o.tabard) {
    const T0 = o.tabard, w = T0.w ?? 6, top = T0.chest ? 23.2 : 12, len = T0.len, f = cl(T0.col, shade(T0.col, 0.82));
    const strips = 5, sw = w / strips;
    for (let n = 0; n < strips; n++) {                          // tà rách: mỗi dải 1 độ dài
      const l = len - (n % 2 ? 0.9 : 0) - (n === 2 ? 0 : 0.6) + (n === 2 ? 0.9 : 0), x = -w / 2 + sw * (n + 0.5);
      t.box(x, top - l / 2, 2.55, sw + 0.02, l, 0.55, f);
      t.box(x, top - l + 0.25, 2.85, sw + 0.02, 0.5, 0.3, T0.edge);
    }
    t.box(-w / 2, top - len / 2 + 0.3, 2.85, 0.5, len - 1, 0.3, T0.edge); t.box(w / 2, top - len / 2 + 0.3, 2.85, 0.5, len - 1, 0.3, T0.edge);
    t.box(0, top - len / 2, -2.5, w, len, 0.55, cl(T0.col, shade(T0.col, 0.8)));   // tà sau
  }
  if (o.emblem) { const e = o.emblem; pix(t, 0, e.y, o.tabard ? 3.0 : 3.5, e.rows, e.pal, 0.4); if (e.back) pix(t, 0, e.y, -3.3, e.rows, e.pal, 0.4); }

  /* — áo choàng — */
  if (o.cape) {
    const C = o.cape, f = cl(C.col, shade(C.col, 0.78));
    t.box(0, 23.3, -3.05, 8.8, 1.2, 1.2, C.edge);                    // cổ áo choàng
    if (C.ragged) {
      for (let n = 0; n < 8; n++) { const l = C.len - (n % 3) * 1.3 - ((n * 7) % 3) * 0.5, x = -3.5 + n; t.box(x, 22.7 - l / 2, -3.55 - (l > 10 ? 0.4 : 0), 1.02, l, 0.6, f); }
    } else {
      t.box(0, 22.7 - C.len * 0.3, -3.55, 8.0, C.len * 0.6, 0.6, f);
      t.box(0, 22.7 - C.len * 0.8, -4.05, 8.4, C.len * 0.4, 0.6, f);
      t.box(0, 22.7 - C.len + 0.3, -4.05, 8.4, 0.6, 0.8, C.edge);
    }
    t.box(0, 18.5, -3.9, 1.4, 8, 0.3, shade(C.col, 0.65));         // nếp gấp giữa
  }
  t.done();

  /* — vai + tay — */
  for (const a of [c.armL, c.armR]) {
    const sx = a === c.armL ? -1 : 1, s = c.part(a), pk = o.pauldron ?? "layered";
    s.box(0, -2.0, 0, 4.8, 4.3, 4.8, sleeve === "mail" ? mail : steelLo);          // lớp lót bắp tay (che băng đội)
    s.box(sx * 2.75, -3.3, 0, 1.5, 4.4, 4.5, sleeve === "mail" ? mail : steel);     // che cờ quốc gia ở mép ngoài tay áo
    if (pk === "layered" || pk === "horn" || pk === "spike" || pk === "wing") {
      s.box(sx * 0.5, 0.7, 0, 6.2, 1.8, 6.0, steel);                 // chỏm vai
      s.box(sx * 0.5, 1.7, 0, 5.0, 0.4, 4.8, steelHi);                // đỉnh sáng
      s.box(sx * 0.6, -0.8, 0, 6.4, 1.4, 6.2, steelLo);              // tầng 2
      s.box(sx * 0.7, -2.1, 0, 6.0, 1.4, 5.9, steel);                // tầng 3
      s.box(sx * 0.8, -3.3, 0, 5.6, 1.2, 5.6, steelLo);              // tầng 4
      s.box(sx * 0.6, -0.05, 0, 6.6, 0.4, 6.4, trim);                // viền giữa chỏm / tầng 2
      s.box(sx * 0.8, -3.95, 0, 5.8, 0.4, 5.8, trim);                // viền gấu vai
      if (o.pauldronLining !== undefined) s.box(sx * 0.7, -1.45, 0, 5.8, 0.4, 5.6, o.pauldronLining);   // vải lót lộ giữa các tầng
      s.box(sx * 0.6, -2.0, 3.05, 1.2, 1.2, 0.4, P.brass);           // đinh tán đồng mặt trước
      if (pk === "horn") { s.box(sx * 3.3, 1.9, 0, 1.6, 1.4, 1.6, steelHi); s.box(sx * 3.9, 3.1, 0, 0.9, 1.4, 0.9, steelHi); s.box(sx * 4.2, 4.0, 0, 0.5, 0.9, 0.5, steelHi); }   // sừng vai
      if (pk === "spike") for (const z of [-1.8, 0, 1.8]) { s.box(sx * 1.2, 1.9, z, 1.1, 1.3, 1.1, steelHi); s.box(sx * 1.2, 2.8, z, 0.5, 0.8, 0.5, steelHi); }   // hàng gai
      if (pk === "wing") { s.box(sx * 3.6, -0.2, 0, 1.2, 3.6, 5.0, steelHi); s.box(sx * 4.0, 1.0, 0, 0.6, 1.6, 4.0, trim); }   // cánh vai vút ra ngoài
    } else if (pk === "cap") {
      s.box(sx * 0.5, 0.6, 0, 5.6, 1.6, 5.4, steel); s.box(sx * 0.5, 1.6, 0, 4.4, 0.4, 4.2, steelHi); s.box(sx * 0.7, -0.7, 0, 5.8, 0.5, 5.6, trim);   // vai nhỏ gọn (kèm tay xích)
    }
    s.done();
    const e = c.part(a.userData.elbow);
    if (sleeve === "mail") { e.box(0, -2.75, 0, 4.3, 5.2, 4.3, mail); e.box(0, -5.1, 0, 4.6, 0.7, 4.6, P.leather); e.box(0, -0.1, -2.5, 2.8, 2.2, 1.2, steel); }
    else {
      e.box(0, -3.0, 0, 4.5, 4.5, 4.5, steel);                       // giáp cẳng tay
      e.box(0, -0.4, 0, 4.9, 0.9, 4.9, trim);                         // vòng khuỷu
      e.box(0, -5.2, 0, 4.7, 0.8, 4.7, trim);                         // viền cổ tay
      e.box(0, -3.0, 2.3, 0.8, 3.6, 0.4, steelHi);                    // gân giáp cẳng tay
      e.box(0, 0.2, -2.6, 3.2, 2.6, 1.2, steelHi);                    // mỏm khuỷu
      if (o.spikes) e.box(0, 0.4, -3.6, 0.9, 0.9, 1.4, steelHi);
    }
    e.done();
  }

  /* — chân — */
  for (const l of [c.legL, c.legR]) {
    const th = c.part(l);
    if (legs === "mail") th.box(0, -3, 0, 4.5, 5.6, 4.5, mail);
    else if (legs === "cloth") th.box(0, -3, 0, 4.4, 5.6, 4.4, cl(o.legCloth ?? P.cloth ?? 0x333333, shade(o.legCloth ?? P.cloth ?? 0x333333, 0.7)));
    else { th.box(0, -3.1, 0.1, 4.7, 5.0, 4.7, steel); th.box(0, -0.6, 0.1, 4.9, 0.6, 4.9, trim); th.box(0, -3.1, 2.55, 1.0, 4.0, 0.4, steelHi); }
    th.done();
    const k = c.part(l.userData.knee);
    k.box(0, 0.1, 2.35, 3.9, 3.0, 1.3, steelHi); k.box(0, 0.1, 3.0, 1.4, 1.4, 0.4, P.brass);   // nắp gối
    if (o.spikes) k.box(0, 0.2, 3.5, 0.8, 0.8, 1.2, steelHi);
    if (legs === "plate") k.box(0, -1.9, 0.05, 4.7, 3.8, 4.7, steel);                      // ống chân giáp
    else k.box(0, -1.9, 0.05, 4.4, 3.8, 4.4, legs === "mail" ? mail : cl(o.legCloth ?? P.cloth ?? 0x333333, 0x111111));
    k.box(0, -3.5, 0.05, 4.9, 0.6, 4.9, trim);                                               // vòng mắt cá
    k.box(0, -4.7, 0.5, 4.7, 2.6, 5.5, steelLo);                                              // giày sắt
    k.box(0, -5.3, 2.8, 3.8, 1.2, 1.0, steelHi);                                              // mũi giày
    k.done();
  }
}

/* ───────── tiện ích cho MŨ (hình mịn, toạ độ đầu — xem HatCtx) ───────── */
import * as THREE from "three";
import { extrude } from "../../world/smooth";
/** Khối góc cạnh đùn từ đường viền nhìn nghiêng [[z, y], …] (z+ = hướng mặt nhìn), rộng `w` theo trục x, bo mép `bevel` — dùng cho mỏ / má / tấm che mặt kiểu giáp tấm. */
export function wedge(profile: [number, number][], w: number, bevel = 0.2): THREE.BufferGeometry {
  const s = new THREE.Shape(); profile.forEach(([z, y], i) => (i ? s.lineTo(z, y) : s.moveTo(z, y))); s.closePath();
  return extrude(s, w, bevel).rotateY(-Math.PI / 2);
}
/** Cung sống nổi (gân thép) chạy dọc đỉnh mũ từ trước ra sau theo mặt cầu bán kính (ry, rz) quanh tâm (0, cy, cz). */
export function archPts(cy: number, cz: number, ry: number, rz: number, n = 9, span = 1.25) {
  return Array.from({ length: n }, (_, i) => { const a = -span + (2 * span * i) / (n - 1); return { y: cy + ry * Math.cos(a), z: cz + rz * Math.sin(a), a }; });
}
