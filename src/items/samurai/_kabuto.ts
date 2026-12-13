import * as THREE from "three";
import { T, tube, extrude } from "../../world/smooth";
import type { ColF } from "../../world/smooth";
import { shade } from "../../world/vxutil";
import type { HatCtx } from "../types";
import type { Rail } from "../railFx";

/**
 * MŨ GIÁP SAMURAI (KABUTO) — dựng lại theo tệp mẫu 3D "Trình Xem 3D Mũ Giáp Samurai": chỏm suji-bachi có gân + đinh tán, lưỡi trai mabizashi,
 * sừng kuwagata + huy hiệu maedate, hai cánh fukigaeshi, giáp gáy shikoro 5 tầng, mặt nạ menpō.
 * Toạ độ PX trong hệ đầu (xem HatCtx). Đáy vòm y = 3.9 (trên mắt); mặt nạ chỉ che nửa dưới khuôn mặt nên mắt vẫn lộ. Chỉ ngoại hình.
 * Vòm khớp kích thước mũ "royal" (R 4.05, đỉnh ≈ 8.4) để dùng lại được hiệu ứng trong ../elemental/_elemental.ts.
 */
export interface KabutoPalette {
  lacquer: number;   // sơn mài: vòm, cánh, giáp gáy
  trim: number;      // viền, gân, đinh tán
  horn: number;      // sừng + huy hiệu
  steel: number;     // mặt nạ + lưỡi trai
  cord?: number;     // dây odoshi nối các tầng giáp gáy
  glow?: number;     // nếu có: viền sừng + huy hiệu + đai tự phát sáng
}

const S = 3.43, ZS = 0.95, ZC = -0.15;                                       // tỉ lệ đổi từ tệp mẫu sang PX
const Y = (y: number) => (y - 0.73) * S + 3.9, Z = (z: number) => z * S * ZS + ZC;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Màu sơn bóng giả: sáng dần theo độ cao + một vệt phản chiếu chéo. */
const gloss = (base: number, lo = 0.78, hi = 1.25): ColF => (x, y, z) => {
  const t = Math.min(1, Math.max(0, (y - 1) / 8)), streak = Math.max(0, 1 - Math.abs(x * 0.7 + z * 0.4 - 1.6)) * 0.35;
  return shade(base, lo + (hi - lo) * t + streak);
};

/** Một đoạn cung giáp có độ dày (tâm trục y): a0 = góc đầu (0 = chính diện), len = độ rộng cung. */
function band(c: HatCtx, rTop: number, rBot: number, yTop: number, yBot: number, a0: number, len: number, col: ColF, thick = 0.22) {
  const prof = [[rBot - thick, yBot], [rBot, yBot], [rTop, yTop], [rTop - thick, yTop], [rBot - thick, yBot]];
  const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 44, a0, len);
  c.M.add(g, col, T(0, 0, ZC, 0, 0, 0, 1, 1, ZS));
}
const arcPts = (r: number, y: number, a0: number, len: number, n = 36) =>
  Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (len * i) / n; return V(Math.sin(a) * r, y, ZC + Math.cos(a) * r * ZS); });

/** Đường viền sừng kuwagata (đúng các đường bezier trong tệp mẫu). */
function hornShape() {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(0.65, 0.02, 1.15, 0.45, 1.25, 1.35); s.bezierCurveTo(1.32, 1.75, 1.48, 2.05, 1.62, 2.22);
  s.bezierCurveTo(1.35, 2.25, 1.05, 2.15, 0.85, 1.92); s.bezierCurveTo(0.72, 1.78, 0.72, 1.62, 0.88, 1.55);
  s.bezierCurveTo(0.95, 1.05, 0.65, 0.42, 0, 0.42); s.bezierCurveTo(-0.65, 0.42, -0.95, 1.05, -0.88, 1.55);
  s.bezierCurveTo(-0.72, 1.62, -0.72, 1.78, -0.85, 1.92); s.bezierCurveTo(-1.05, 2.15, -1.35, 2.25, -1.62, 2.22);
  s.bezierCurveTo(-1.48, 2.05, -1.32, 1.75, -1.25, 1.35); s.bezierCurveTo(-1.15, 0.45, -0.65, 0.02, 0, 0);
  return s;
}
/** Độ uốn của sừng (ôm cong ra sau) và phép đặt sừng vào hệ đầu. */
const bend = (x: number, y: number) => -((x * 0.45) ** 2) * 0.45 + y * 0.08;
const hornM = () => new THREE.Matrix4().compose(V(0, Y(1.02), Z(1.2)), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.14, 0, 0)), V(S, S, S));
/** Toạ độ hai đầu sừng (s = ±1) — hiệu ứng tia điện / lửa bám vào đây. */
export function hornTip(s: number): [number, number, number] { const p = V(s * 1.58, 2.21, bend(1.58, 2.21)).applyMatrix4(hornM()); return [p.x, p.y, p.z]; }

/**
 * ĐƯỜNG RAY DỌC SỪNG (s = ±1) để lửa / băng / sét chạy ôm theo sừng. Dựng từ đúng đường bezier của hornShape():
 * mép ngoài (từ chân sừng lên ngọn) và mép trong (cạnh khe chữ V giữa hai sừng), cùng chia theo độ dài cung rồi lấy trung bình ra sống sừng.
 *  t = 0 → 1: chân sừng → ngọn sừng · k = 0 sát mép ngoài → 1 sát mép trong (rail "mid" lấy 0.5). Trả toạ độ hệ đầu.
 */
const bz = (a: number[], b: number[], c: number[], d: number[], n: number) => new THREE.CubicBezierCurve(new THREE.Vector2(a[0], a[1]), new THREE.Vector2(b[0], b[1]), new THREE.Vector2(c[0], c[1]), new THREE.Vector2(d[0], d[1])).getPoints(n);
function resample(pts: THREE.Vector2[], n: number) {
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const out: THREE.Vector2[] = [];
  for (let k = 0; k <= n; k++) { const l = (cum[cum.length - 1] * k) / n; let i = 1; while (i < cum.length - 1 && cum[i] < l) i++; const u = (l - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]); out.push(pts[i - 1].clone().lerp(pts[i], u)); }
  return out;
}
let HORN_EDGES: { outer: THREE.Vector2[]; inner: THREE.Vector2[] } | null = null;
function hornEdges() {
  if (HORN_EDGES) return HORN_EDGES;
  const N = 40;
  const outer = [...bz([0, 0], [0.65, 0.02], [1.15, 0.45], [1.25, 1.35], 20), ...bz([1.25, 1.35], [1.32, 1.75], [1.48, 2.05], [1.62, 2.22], 20).slice(1)];
  const inner = [...bz([0, 0.42], [0.65, 0.42], [0.95, 1.05], [0.88, 1.55], 20), ...bz([0.88, 1.55], [0.72, 1.62], [0.72, 1.78], [0.85, 1.92], 12).slice(1), ...bz([0.85, 1.92], [1.05, 2.15], [1.35, 2.25], [1.62, 2.22], 14).slice(1)];
  return (HORN_EDGES = { outer: resample(outer, N), inner: resample(inner, N) });
}
/** Điểm trên sừng ở hệ đầu: (x, y) trong hệ sừng → uốn cong ra sau (bend) → đặt vào mũ (hornM). */
function hornWorld(s: number, q: THREE.Vector2): [number, number, number] { const p = V(s * q.x, q.y, bend(q.x, q.y)).applyMatrix4(hornM()); return [p.x, p.y, p.z]; }
/** Ba đường ray của sừng s: mép ngoài, sống giữa, mép trong. Hướng `out` = từ sống sừng toả ra phía mép đó (mép ngoài hướng ra ngoài, mép trong hướng vào khe chữ V). */
export function hornRails(s: number): { outer: Rail; mid: Rail; inner: Rail } {
  const { outer, inner } = hornEdges(), N = outer.length - 1;
  const mk = (e: number): Rail => {
    const pt = (t: number) => { const f = Math.min(Math.max(t, 0), 1) * N, i = Math.min(Math.floor(f), N - 1), u = f - i; const a = outer[i].clone().lerp(outer[i + 1], u), b = inner[i].clone().lerp(inner[i + 1], u); return { a, b, m: a.clone().lerp(b, 0.5), p: a.clone().lerp(b, e) }; };
    return {
      at: (t) => hornWorld(s, pt(t).p),
      out: (t) => { const { a, b, m } = pt(t), n = e === 0.5 ? new THREE.Vector2(a.x - b.x, a.y - b.y) : e < 0.5 ? new THREE.Vector2(a.x - m.x, a.y - m.y) : new THREE.Vector2(b.x - m.x, b.y - m.y); n.normalize(); const o0 = hornWorld(s, m), o1 = hornWorld(s, m.clone().add(n.multiplyScalar(0.3))); const v = new THREE.Vector3(o1[0] - o0[0], o1[1] - o0[1], o1[2] - o0[2]).normalize(); return [v.x, v.y, v.z]; },
    };
  };
  return { outer: mk(0), mid: mk(0.5), inner: mk(1) };
}

/** Điểm trên mặt nạ: u = góc quanh mặt (rad), y = độ cao. Mặt cắt "vuông bo" để ôm đầu Roblox. */
const maskPt = (u: number, y: number, off = 0) => {
  const n = 3.2, sn = Math.sin(u), cs = Math.cos(u), rho = 1 / Math.pow(Math.pow(Math.abs(sn), n) + Math.pow(Math.abs(cs), n), 1 / n);
  const k = y < 0.8 ? 1 - (0.8 - y) * 0.14 : 1;   // cằm thu nhỏ dần
  return V(sn * rho * (3.45 + off) * k, y, cs * rho * (3.15 + off) * (y < 0.8 ? 1 - (0.8 - y) * 0.04 : 1));
};

function menpo(c: HatCtx, p: KabutoPalette) {
  const NU = 32, NV = 10, A = 1.35;
  const top = (u: number) => 2.0 + 0.55 * Math.pow(Math.abs(u) / A, 3) - 0.0;          // mép trên thấp dưới mắt, vểnh lên ở hai má
  const bot = (u: number) => -0.25 + 1.35 * Math.pow(Math.abs(u) / A, 2);
  const pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= NU; i++) {
    const u = -A + (2 * A * i) / NU;
    for (let j = 0; j <= NV; j++) { const q = maskPt(u, bot(u) + (top(u) - bot(u)) * (j / NV)); pos.push(q.x, q.y, q.z); }
  }
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = i * (NV + 1) + j, b = a + 1, d = a + NV + 1, e = d + 1; idx.push(a, d, b, b, d, e, a, b, d, b, e, d); }   // hai mặt
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const flat = g.toNonIndexed(); flat.computeVertexNormals();
  c.M.add(flat, gloss(p.steel, 0.85, 1.6));
  for (const edge of [top, bot]) c.M.add(tube(Array.from({ length: 25 }, (_, i) => { const u = -A + (2 * A * i) / 24; return maskPt(u, edge(u), 0.08); }), 0.13, 40, 6), p.trim);
  const nose = maskPt(0, 2.05, 0.2);
  c.M.add(new THREE.ConeGeometry(0.42, 0.95, 4), gloss(p.steel, 1.1, 1.8), T(0, nose.y, nose.z, -0.25, Math.PI / 4, 0));
  for (const y of [0.75, 0.3]) c.M.add(tube([-0.5, -0.25, 0, 0.25, 0.5].map((u) => maskPt(u, y + Math.abs(u) * 0.25, 0.08)), 0.09, 20, 6), shade(p.steel, 0.55));   // nếp khắc miệng
  for (const s of [-1, 1]) c.M.add(tube([maskPt(s * A, top(A), 0), V(s * 3.55, 3.3, 0.4), V(s * 3.75, 4.1, -0.1)], 0.14, 16, 6), p.cord ?? p.trim);   // dây buộc lên vành mũ
}

export function buildKabuto(c: HatCtx, p: KabutoPalette) {
  const { M, E } = c;
  const lac = gloss(p.lacquer), trim = gloss(p.trim, 0.9, 1.15), horn = gloss(p.horn, 0.92, 1.18);

  /* 1 · chỏm mũ (hachi): vòm, gân, đinh tán, hai vòng tehen */
  const R = 4.05, y0 = Y(0.88), ry = 8.4 - y0;
  const dome: number[][] = [[0, 3.9], [R * Math.sqrt(1 - ((3.9 - y0) / ry) ** 2), 3.9]];
  const a0 = Math.asin((3.9 - y0) / ry);
  for (let i = 1; i <= 16; i++) { const a = a0 + ((Math.PI / 2 - a0) * i) / 16; dome.push([R * Math.cos(a), y0 + ry * Math.sin(a)]); }
  M.add(c.lathe(dome, ZS, ZC), lac);
  const domePt = (ang: number, el: number, off: number) => V(Math.sin(ang) * (R + off) * Math.cos(el), y0 + (ry + off) * Math.sin(el), ZC + Math.cos(ang) * (R + off) * Math.cos(el) * ZS);
  for (let i = 0; i < 16; i++) {
    const ang = ((i + 0.5) / 16) * Math.PI * 2;
    M.add(tube(Array.from({ length: 12 }, (_, k) => domePt(ang, 0.02 + (k / 11) * 1.34, 0.03)), 0.065, 20, 5), trim);
    for (let j = 1; j <= 4; j++) { const q = domePt(ang, j * 0.27, 0.09); M.add(new THREE.SphereGeometry(0.13, 6, 5), trim, T(q.x, q.y, q.z)); }
  }
  M.add(new THREE.TorusGeometry(0.76, 0.16, 8, 28), trim, T(0, 8.36, ZC, Math.PI / 2, 0, 0));
  M.add(new THREE.TorusGeometry(0.46, 0.12, 8, 24), horn, T(0, 8.45, ZC, Math.PI / 2, 0, 0));
  band(c, 4.14, 4.2, 4.3, 3.75, 0, Math.PI * 2, gloss(p.lacquer, 1, 1.4), 0.3);      // koshimaki
  for (const y of [3.77, 4.3]) M.add(new THREE.TorusGeometry(4.2, 0.09, 6, 64), trim, T(0, y, ZC, Math.PI / 2, 0, 0, 1, ZS, 1));

  /* 2 · lưỡi trai (mabizashi) */
  const v = new THREE.Shape(); v.moveTo(-3.1, 0); v.quadraticCurveTo(0, 1.75, 3.1, 0); v.quadraticCurveTo(0, 0.7, -3.1, 0);
  M.add(extrude(v, 0.18, 0.05), gloss(p.steel, 1, 1.5), T(0, 3.92, 3.6, Math.PI * 0.4, 0, 0));

  /* 3 · sừng kuwagata + đế + huy hiệu maedate */
  const hg = new THREE.ExtrudeGeometry(hornShape(), { depth: 0.055, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 20 });
  const hp = hg.attributes.position; for (let i = 0; i < hp.count; i++) hp.setZ(i, hp.getZ(i) + bend(hp.getX(i), hp.getY(i))); hg.computeVertexNormals();
  M.add(hg, horn, hornM());
  M.add(new THREE.BoxGeometry(1.2, 1.4, 0.5), trim, T(0, Y(1.18), Z(1.21), -0.14, 0, 0));
  const my = Y(1.65), mz = Z(1.24) + 0.15;
  M.add(new THREE.CylinderGeometry(1.4, 1.4, 0.22, 32).rotateX(Math.PI / 2), horn, T(0, my, mz, -0.12, 0, 0));
  M.add(new THREE.TorusGeometry(1.4, 0.13, 8, 40), trim, T(0, my, mz + 0.05, -0.12, 0, 0));
  M.add(new THREE.TorusGeometry(0.82, 0.07, 6, 32), shade(p.horn, 0.6), T(0, my, mz + 0.14, -0.12, 0, 0));
  M.add(new THREE.SphereGeometry(0.34, 14, 10), trim, T(0, my, mz + 0.16));

  /* 4 · cánh fukigaeshi hai bên */
  for (const s of [-1, 1]) {
    const m = new THREE.Matrix4().compose(V(s * 3.85, Y(0.72), Z(0.4)), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.15, s * 0.72, -s * 0.38)), V(1, 1, 1));
    const plate = (rt: number, rb: number, h: number, a: number, col: ColF, th: number) => {
      const prof = [[rb - th, -h / 2], [rb, -h / 2], [rt, h / 2], [rt - th, h / 2], [rb - th, -h / 2]];
      M.add(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 16, -a, a * 2), col, m);
    };
    plate(1.9, 2.12, 2.47, 0.65, lac, 0.2);
    plate(1.98, 2.18, 1.45, 0.42, horn, 0.12);
    for (const [r, y] of [[1.92, 1.24], [2.14, -1.24]]) M.add(tube(Array.from({ length: 13 }, (_, i) => { const a = -0.65 + (1.3 * i) / 12; return V(Math.sin(a) * r, y, Math.cos(a) * r).applyMatrix4(m); }), 0.085, 20, 6), trim);
  }

  /* 5 · giáp gáy shikoro 5 tầng (hở phía trước) + dây odoshi */
  const start = 1.3, len = Math.PI * 2 - start * 2;
  for (let t = 0; t < 5; t++) {
    const rt = 4.0 + t * 0.34, rb = 4.34 + t * 0.37, yc = Y(0.74) - t * 0.6, h = 0.74;
    band(c, rt, rb, yc + h / 2, yc - h / 2, start, len, gloss(p.lacquer, 1.05 - t * 0.04, 1.35));
    M.add(tube(arcPts(rb + 0.02, yc - h / 2, start, len), 0.065, 48, 5), trim);
    if (p.cord !== undefined) for (let k = 1; k < 10; k++) {
      const a = start + (len * k) / 10, r = (rt + rb) / 2 + 0.04;
      M.add(new THREE.BoxGeometry(0.2, 0.5, 0.1), p.cord, T(Math.sin(a) * r, yc, ZC + Math.cos(a) * r * ZS, -0.4, a, 0));
    }
  }

  /* 6 · mặt nạ menpō */
  menpo(c, p);

  /* 7 · vân phát sáng cho bản nguyên tố */
  if (p.glow !== undefined) {
    const pts = hornShape().getPoints(12).map((q) => V(q.x, q.y, bend(q.x, q.y) + 0.085).applyMatrix4(hornM()));
    E.add(tube(pts, 0.085, 160, 5), p.glow);
    E.add(new THREE.TorusGeometry(1.14, 0.075, 6, 40), p.glow, T(0, my, mz + 0.19, -0.12, 0, 0));
    E.add(new THREE.SphereGeometry(0.4, 14, 10), p.glow, T(0, my, mz + 0.18));
    E.add(new THREE.TorusGeometry(4.24, 0.075, 6, 64), p.glow, T(0, 4.04, ZC, Math.PI / 2, 0, 0, 1, ZS, 1));
  }
}
