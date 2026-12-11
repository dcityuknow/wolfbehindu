import * as THREE from "three";
import type { HandPart, LowPolyHand } from "./lowPolyHand";
import { GLOVE_STYLES, type GloveSkin, type GloveStyle } from "../profile/types";

/**
 * SKIN GĂNG TAY: lấy bàn tay đa giác gốc (lowPolyHand.ts) rồi "chế" thêm — đổi chất liệu, gắn giáp / gai / móng / đá quý lên từng đốt ngón
 * (phụ kiện gắn vào pivot của đốt nên tự co theo ngón), vân phát sáng, hào quang và hạt bay (lửa, tuyết, tia điện, khói…).
 * Chỉ NGOẠI HÌNH: không đụng tới hitbox, tầm nhìn hay số liệu chiến đấu. Dữ liệu skin (GloveSkin) đến từ catalog / mạng nên luôn được làm sạch.
 *
 * HỆ TRỤC (bàn tay phải, xem lowPolyHand.ts): +y = hướng ngón · +z = LÒNG bàn tay · −z = MU bàn tay · +x = phía ngón cái · gốc = cổ tay.
 * Mọi phụ kiện tính theo đơn vị mô hình, nên dùng chung cho tay lính (soldier.ts), tay góc nhìn thứ nhất (camera.ts) và ảnh xem trước ở chợ.
 */

type V3 = [number, number, number];
interface Fx { update(t: number): void }
interface State { added: THREE.Object3D[]; mats: THREE.Material[]; fx: Fx[]; dead: boolean }

/* ───── dữ liệu từ ngoài → luôn làm sạch ───── */
const col = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(0xffffff, Math.floor(v))) : d);
export function cleanGloveSkin(raw: unknown): GloveSkin | undefined {
  const r = raw as Partial<GloveSkin> | null | undefined;
  if (!r || typeof r !== "object" || !(GLOVE_STYLES as readonly string[]).includes(r.style as string)) return undefined;
  return { style: r.style as GloveStyle, c1: col(r.c1, 0x444444), c2: col(r.c2, 0x181818), c3: col(r.c3, 0xffffff), glow: r.glow === undefined ? undefined : col(r.glow, 0xffffff) };
}

/* ───── tiện ích ───── */
const mixC = (a: number, b: number, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();
const shade = (a: number, f: number) => new THREE.Color(a).multiplyScalar(f).getHex();
const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const GC = new Map<string, THREE.BufferGeometry>();
const geo = (k: string, f: () => THREE.BufferGeometry) => { let g = GC.get(k); if (!g) { g = f(); GC.set(k, g); } return g; };
const BOX = (w: number, h: number, d: number) => geo(`b${w.toFixed(3)},${h.toFixed(3)},${d.toFixed(3)}`, () => new THREE.BoxGeometry(w, h, d));
/** hình nón: ĐÁY ở gốc, ĐỈNH ở +y */
const CONE = (r: number, h: number, seg = 5) => geo(`c${r.toFixed(3)},${h.toFixed(3)},${seg}`, () => new THREE.ConeGeometry(r, h, seg).translate(0, h / 2, 0));
const OCT = (r: number) => geo(`o${r.toFixed(3)}`, () => new THREE.OctahedronGeometry(r, 0));
const CYL = (rt: number, rb: number, h: number, seg: number) => geo(`y${rt.toFixed(3)},${rb.toFixed(3)},${h.toFixed(3)},${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg));
const _q = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3();
const aim = (o: THREE.Object3D, dir: V3) => { o.quaternion.copy(_q.setFromUnitVectors(_up, _d.set(dir[0], dir[1], dir[2]).normalize())); };

/** Tấm giáp cong ôm mu bàn tay: cung tròn bán kính R, dày t, rộng 2·half (rad), dài L theo y. Mặt ngoài hướng −z. */
function arcPlate(R: number, t: number, half: number, L: number, seg = 6): THREE.BufferGeometry {
  return geo(`arc${R},${t},${half.toFixed(3)},${L},${seg}`, () => {
    const pos: number[] = [], idx: number[] = [];
    const P = (r: number, a: number, y: number) => { pos.push(r * Math.sin(a), y, -r * Math.cos(a)); return pos.length / 3 - 1; };
    const o0: number[] = [], o1: number[] = [], i0: number[] = [], i1: number[] = [];
    for (let j = 0; j <= seg; j++) { const a = -half + (2 * half * j) / seg; o0.push(P(R + t, a, -L / 2)); o1.push(P(R + t, a, L / 2)); i0.push(P(R, a, -L / 2)); i1.push(P(R, a, L / 2)); }
    const q = (a: number, b: number, c: number, d: number) => idx.push(a, b, c, a, c, d);
    for (let j = 0; j < seg; j++) {
      q(o0[j], o1[j], o1[j + 1], o0[j + 1]);   // mặt ngoài
      q(i0[j], i0[j + 1], i1[j + 1], i1[j]);   // mặt trong
      q(o0[j], o0[j + 1], i0[j + 1], i0[j]);   // mép dưới
      q(o1[j], i1[j], i1[j + 1], o1[j + 1]);   // mép trên
    }
    q(o0[0], i0[0], i1[0], o1[0]); q(o0[seg], o1[seg], i1[seg], i0[seg]);   // hai đầu cung
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const ni = g.toNonIndexed(); ni.computeVertexNormals(); return ni;
  });
}
/** Mu bàn tay: z của mặt lưng theo độ cao y (đọc từ các lát cắt lòng bàn tay trong lowPolyHand.ts). */
const BACK: V3[] = [[0, -0.34, 0], [0.33, -0.44, 0], [1.05, -0.46, 0], [1.73, -0.4, 0], [1.93, -0.3, 0]];
function backZ(y: number) {
  for (let i = 0; i < BACK.length - 1; i++) { const a = BACK[i], b = BACK[i + 1]; if (y <= b[0]) return a[1] + ((b[1] - a[1]) * (Math.max(y, a[0]) - a[0])) / (b[0] - a[0]); }
  return BACK[BACK.length - 1][1];
}

/* ───── texture dùng chung cho hào quang / sao / khói (vẽ canvas một lần) ───── */
let TX: { glow: THREE.Texture; star: THREE.Texture; smoke: THREE.Texture } | null = null;
function tex() {
  if (TX) return TX;
  const mk = (draw: (g: CanvasRenderingContext2D) => void) => { const c = document.createElement("canvas"); c.width = c.height = 64; draw(c.getContext("2d")!); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const radial = (g: CanvasRenderingContext2D, stops: [number, number][]) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); for (const [o, a] of stops) r.addColorStop(o, `rgba(255,255,255,${a})`); g.fillStyle = r; g.fillRect(0, 0, 64, 64); };
  TX = {
    glow: mk((g) => radial(g, [[0, 1], [0.25, 0.55], [0.6, 0.14], [1, 0]])),
    smoke: mk((g) => radial(g, [[0, 0.75], [0.5, 0.32], [1, 0]])),
    star: mk((g) => {
      radial(g, [[0, 0.9], [0.18, 0.35], [0.4, 0]]);
      g.fillStyle = "rgba(255,255,255,.95)"; g.beginPath(); g.moveTo(32, 2); g.lineTo(36, 28); g.lineTo(62, 32); g.lineTo(36, 36); g.lineTo(32, 62); g.lineTo(28, 36); g.lineTo(2, 32); g.lineTo(28, 28); g.closePath(); g.fill();
    }),
  };
  return TX;
}

/* ───── ngữ cảnh dựng một skin ───── */
class Ctx {
  st: State = { added: [], mats: [], fx: [], dead: false };
  rnd: () => number;
  glowC: number;
  constructor(public h: LowPolyHand, public k: GloveSkin, seed: number) { this.rnd = rng(seed); this.glowC = k.glow ?? k.c3; }
  get root() { return this.h.root; }
  std(color: number, o: THREE.MeshStandardMaterialParameters = {}) { const m = new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.2, flatShading: true, ...o }); this.st.mats.push(m); return m; }
  basic(color: number, o: THREE.MeshBasicMaterialParameters = {}) { const m = new THREE.MeshBasicMaterial({ color, ...o }); this.st.mats.push(m); return m; }
  add<T extends THREE.Object3D>(parent: THREE.Object3D, o: T, p?: V3, r?: V3, s?: V3): T {
    if (p) o.position.set(p[0], p[1], p[2]); if (r) o.rotation.set(r[0], r[1], r[2]); if (s) o.scale.set(s[0], s[1], s[2]);
    parent.add(o); this.st.added.push(o); return o;
  }
  mesh(parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, p?: V3, r?: V3, s?: V3) { const o = new THREE.Mesh(g, m); return this.add(parent, o, p, r, s); }
  fx(f: (t: number) => void) { this.st.fx.push({ update: f }); }
}

const STD_KEYS = ["palm", "finger", "joint", "ring"] as const;
const std = (h: LowPolyHand, k: (typeof STD_KEYS)[number]) => h.mats[k] as THREE.MeshStandardMaterial;
const SNAP = new WeakMap<THREE.Material, { roughness: number; metalness: number }>();
/** Đổi chất liệu nền của găng (màu c1 / c2, độ nhám, kim loại, tự phát sáng nhẹ). */
function base(c: Ctx, o: { rough: number; metal: number; emissive?: number; ei?: number; ringC?: number }) {
  for (const key of ["palm", "finger"] as const) { const m = std(c.h, key); m.color.setHex(c.k.c1); m.roughness = o.rough; m.metalness = o.metal; if (o.emissive !== undefined) { m.emissive.setHex(o.emissive); m.emissiveIntensity = o.ei ?? 1; } }
  std(c.h, "joint").color.setHex(c.k.c2); std(c.h, "ring").color.setHex(o.ringC ?? mixC(c.k.c2, c.k.c1, 0.25));
}

/* ───── các bộ phận dùng chung ───── */
const fingers = (c: Ctx) => c.h.parts.fingers;
function eachPhal(c: Ctx, idx: number[], fn: (p: HandPart, k: number, i: number) => void) { fingers(c).forEach((f, k) => idx.forEach((i) => fn(f[i], k, i))); }
/** Giáp cong ôm mu bàn tay (yc = giữa tấm theo trục ngón, L = dài, halfW = nửa bề ngang, t = dày). */
function backPlate(c: Ctx, yc: number, L: number, halfW: number, t: number, mat: THREE.Material, lift = 0.03) {
  const R = 1.4, half = Math.asin(Math.min(0.97, halfW / R));
  return c.mesh(c.root, arcPlate(R, t, half, L), mat, [0.02, yc, backZ(yc) - lift + R]);
}
/** Tấm giáp trên mu từng đốt ngón (idx = đốt nào: 0 gốc · 1 giữa · 2 đầu). */
function plates(c: Ctx, mat: THREE.Material, idx: number[], o: { w?: number; l?: number; t?: number; lift?: number } = {}) {
  const w = o.w ?? 1.15, l = o.l ?? 0.72, t = o.t ?? 0.06, lift = o.lift ?? 0.005;
  eachPhal(c, idx, (p) => c.mesh(p.pivot, BOX(p.rx * 2 * w, p.len * l, t), mat, [0, p.len * 0.5, -(p.rz + t / 2 + lift)]));
}
function thumbPlates(c: Ctx, mat: THREE.Material, o: { w?: number; l?: number; t?: number } = {}) {
  const w = o.w ?? 1.1, l = o.l ?? 0.72, t = o.t ?? 0.06;
  for (const p of c.h.parts.thumb) c.mesh(p.pivot, BOX(p.rx * 2 * w, p.len * l, t), mat, [0, p.len * 0.5, -(p.rz + t / 2 + 0.005)]);
}
/** Vân / đường phát sáng mỏng trên mu từng đốt (zl = nhấc lên khỏi mặt, để nằm TRÊN tấm giáp). */
function strips(c: Ctx, mat: THREE.Material, idx: number[], o: { w?: number; l?: number; zl?: number; from?: number } = {}) {
  const w = o.w ?? 0.07, l = o.l ?? 0.78, zl = o.zl ?? 0.012, from = o.from ?? 0.5;
  eachPhal(c, idx, (p) => c.mesh(p.pivot, BOX(w, p.len * l, 0.02), mat, [0, p.len * from, -(p.rz + zl)]));
}
/** Móng / vuốt ở đầu từng ngón (cả ngón cái), hơi cong về phía lòng bàn tay. */
function claws(c: Ctx, mat: THREE.Material, o: { h?: number; r?: number; seg?: number; tilt?: number } = {}) {
  const h = o.h ?? 0.4, r = o.r ?? 0.55, seg = o.seg ?? 4, tilt = o.tilt ?? 0.3;
  for (const p of [...fingers(c).map((f) => f[2]), c.h.parts.thumb[1]]) c.mesh(p.pivot, CONE(p.rx * r, h, seg), mat, [0, p.len - 0.02, 0.02], [tilt, 0, 0]);
}
/** Mỏm / gai nhô lên ở gốc từng ngón (khớp ngón tay). */
function knuckles(c: Ctx, g: (rx: number) => THREE.BufferGeometry, mat: THREE.Material, o: { dz?: number; dy?: number; dir?: V3; sy?: number } = {}) {
  fingers(c).forEach((f) => { const p = f[0], m = c.mesh(p.pivot, g(p.rx), mat, [0, o.dy ?? 0.04, -(p.rz + (o.dz ?? 0.06))]); if (o.dir) aim(m, o.dir); });
}
/** Hào quang: tấm sáng cộng màu (additive) đặt quanh bàn tay, nhấp nháy nhẹ. */
function halo(c: Ctx, color: number, size: number, op: number, o: { pulse?: number; speed?: number; at?: V3; rainbow?: boolean } = {}) {
  const m = new THREE.SpriteMaterial({ map: tex().glow, color, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending }); c.st.mats.push(m);
  const sp = c.add(c.root, new THREE.Sprite(m), o.at ?? [0, 1.1, -0.15]); sp.scale.setScalar(size);
  const ph = c.rnd() * 6.28, pulse = o.pulse ?? 0.3, speed = o.speed ?? 2.2;
  c.fx((t) => { m.opacity = op * (1 - pulse + pulse * (0.5 + 0.5 * Math.sin(t * speed + ph))); if (o.rainbow) m.color.setHSL((t * 0.18) % 1, 1, 0.6); });
}
/** Hạt bay quanh bàn tay (lửa, tuyết, bong bóng, tia sao…): mỗi hạt trôi theo `dir` rồi mờ dần, vòng lại. */
function emitter(c: Ctx, o: { map: "glow" | "star" | "smoke"; color: number; n: number; size: number; op: number; additive?: boolean; origin: V3; spread: V3; dir: V3; life: number; grow?: number; sway?: number; rainbow?: boolean; twinkle?: boolean }) {
  const T = tex()[o.map], sps: { sp: THREE.Sprite; ph: number; ox: number; oy: number; oz: number; sw: number }[] = [];
  for (let i = 0; i < o.n; i++) {
    const m = new THREE.SpriteMaterial({ map: T, color: o.color, transparent: true, opacity: 0, depthWrite: false, blending: o.additive === false ? THREE.NormalBlending : THREE.AdditiveBlending }); c.st.mats.push(m);
    const sp = c.add(c.root, new THREE.Sprite(m)); sps.push({ sp, ph: i / o.n + c.rnd() * 0.08, ox: (c.rnd() - 0.5) * 2 * o.spread[0], oy: (c.rnd() - 0.5) * 2 * o.spread[1], oz: (c.rnd() - 0.5) * 2 * o.spread[2], sw: c.rnd() * 6.28 });
  }
  c.fx((t) => {
    for (const s of sps) {
      const u = (t / o.life + s.ph) % 1, sway = (o.sway ?? 0.12) * Math.sin(t * 2.3 + s.sw);
      s.sp.position.set(o.origin[0] + s.ox + o.dir[0] * u + sway, o.origin[1] + s.oy + o.dir[1] * u, o.origin[2] + s.oz + o.dir[2] * u);
      const m = s.sp.material as THREE.SpriteMaterial; let a = Math.sin(Math.PI * u); if (o.twinkle) a *= 0.55 + 0.45 * Math.sin(t * 9 + s.sw * 3);
      m.opacity = o.op * a; s.sp.scale.setScalar(o.size * (1 + (o.grow ?? 0) * u)); if (o.rainbow) m.color.setHSL((t * 0.2 + s.ph) % 1, 1, 0.65);
    }
  });
}
/** Làm vật liệu phát sáng "thở": nhân màu gốc với hệ số dao động. */
function pulse(c: Ctx, m: THREE.MeshBasicMaterial, lo: number, hi: number, speed: number, rainbow = false, phase = 0) {
  const b = m.color.clone(), ph = c.rnd() * 6.28 + phase;
  c.fx((t) => { const k = lo + (hi - lo) * (0.5 + 0.5 * Math.sin(t * speed + ph)); if (rainbow) m.color.setHSL((t * 0.18 + phase * 0.12) % 1, 1, 0.3 + 0.3 * k); else m.color.copy(b).multiplyScalar(k); });
}

/* ═════════════════════════ CÁC KIỂU GĂNG ═════════════════════════ */
const STYLE: Record<GloveStyle, (c: Ctx) => void> = {
  /** Găng chiến thuật: vải cát, miếng bảo vệ khớp ngón bằng cao su đen, dây đai dán ở cổ tay. */
  tactical(c) {
    base(c, { rough: 0.94, metal: 0 });
    const black = c.std(c.k.c2, { roughness: 0.7, metalness: 0.12 }), strap = c.std(c.k.c3, { roughness: 0.96, metalness: 0 }), edge = c.std(shade(c.k.c1, 0.7), { roughness: 0.95, metalness: 0 });
    backPlate(c, 1.74, 0.42, 0.92, 0.1, black);
    knuckles(c, (rx) => OCT(rx * 0.95), black, { dz: 0.07, dy: 0.1 });
    for (const f of fingers(c)) c.mesh(f[0].pivot, BOX(f[0].rx * 2.1, 0.07, 0.05), edge, [0, 0.0, -(f[0].rz + 0.02)]);
    plates(c, black, [0, 1], { w: 1.1, l: 0.62, t: 0.055 });
    thumbPlates(c, black, { l: 0.6 });
    // cổ tay: đai dán + miếng dán + khoá nhựa
    c.mesh(c.root, CYL(1, 1, 0.24, 10), strap, [0.04, 0.82, 0.02], [0, 0, 0], [0.99, 1, 0.56]);
    c.mesh(c.root, BOX(0.9, 0.2, 0.09), edge, [0.02, 0.82, backZ(0.82) - 0.09]);
    c.mesh(c.root, BOX(0.22, 0.26, 0.11), black, [0.5, 0.82, backZ(0.82) - 0.1]);
    // miếng lót lòng bàn tay + đầu ngón có đệm
    c.mesh(c.root, BOX(1.1, 0.7, 0.1), black, [0.1, 1.0, 0.44], [0.06, 0, 0]);
    eachPhal(c, [2], (p) => c.mesh(p.pivot, BOX(p.rx * 1.7, p.len * 0.5, 0.05), black, [0, p.len * 0.62, p.rz + 0.015]));
  },

  /** Găng rồng lửa: vảy đỏ than, gai sừng, móng rực, vân dung nham phát sáng, lửa lách tách bay quanh. */
  dragon(c) {
    base(c, { rough: 0.5, metal: 0.18, emissive: c.k.c3, ei: 0.06 });
    const scale = c.std(mixC(c.k.c1, 0xe0300f, 0.6), { roughness: 0.42, metalness: 0.25, emissive: 0xff3a00, emissiveIntensity: 0.4 });
    const horn = c.std(c.k.c2, { roughness: 0.5, metalness: 0.3, emissive: 0x401000, emissiveIntensity: 0.4 });
    const clawM = c.basic(mixC(c.k.c3, 0xffe9a0, 0.5)), lava = c.basic(c.k.c3);
    eachPhal(c, [0, 1, 2], (p, _k, i) => { for (const f of [0.3, 0.72]) c.mesh(p.pivot, OCT(1), scale, [0, p.len * f, -(p.rz + 0.025)], [0, 0, 0], [p.rx * (i === 2 ? 0.8 : 0.95), p.len * 0.27, 0.085]); });
    backPlate(c, 1.74, 0.4, 0.92, 0.08, horn);
    // lưới vảy xếp so le phủ mu bàn tay (ôm theo độ cong của mu)
    [0.55, 0.83, 1.11, 1.39].forEach((y, row) => (row % 2 ? [-0.8, -0.4, 0, 0.4, 0.8] : [-0.6, -0.2, 0.2, 0.6]).forEach((x) => {
      const sag = 1.4 - Math.sqrt(1.96 - x * x), big = 1 - Math.abs(x) * 0.12;
      c.mesh(c.root, OCT(1), scale, [x + 0.02, y, backZ(y) + sag - 0.07], [0, x * -0.25, x * 0.1], [0.2 * big, 0.17 * big, 0.08]);
    }));
    knuckles(c, (rx) => CONE(rx * 0.75, 0.34, 5), horn, { dz: 0.02, dy: 0.12, dir: [0, 0.55, -1] });
    // hàng gai dọc sống mu bàn tay (to dần về phía ngón) + gai bên cổ tay
    for (let i = 0; i < 5; i++) { const y = 0.55 + i * 0.3, s = 0.6 + i * 0.12; c.mesh(c.root, CONE(0.09 * s, 0.3 * s, 5), horn, [0.02, y + 0.12, backZ(y) - 0.14], [-0.55, 0, 0]); }
    for (const sx of [-1, 1]) c.mesh(c.root, CONE(0.1, 0.36, 5), horn, [sx * 0.78, 0.7, backZ(0.7) + 0.14], [0, 0, -sx * 1.1]);
    claws(c, clawM, { h: 0.5, r: 0.6, seg: 4, tilt: 0.38 });
    // vân dung nham: một sọc dọc trên mỗi đốt + các vết nứt ngang trên mu bàn tay
    strips(c, lava, [0, 1, 2], { w: 0.06, l: 0.55, zl: 0.12, from: 0.5 });
    [[0.35, 0.95, 0.3], [-0.3, 1.3, -0.4], [0.0, 0.7, 0.05], [0.4, 1.5, -0.25]].forEach(([x, y, r]) => c.mesh(c.root, BOX(0.5, 0.045, 0.03), lava, [x, y, backZ(y) - 0.15], [0, 0, r]));
    pulse(c, lava, 0.7, 1.15, 3.1); pulse(c, clawM, 0.85, 1.1, 4.3);
    c.fx((t) => { scale.emissiveIntensity = 0.38 + 0.22 * (0.5 + 0.5 * Math.sin(t * 2.6 + 1)) + 0.08 * Math.sin(t * 13); });
    halo(c, c.glowC, 4.1, 0.5, { pulse: 0.4, speed: 3.2 });
    emitter(c, { map: "glow", color: 0xff9a2a, n: 8, size: 0.2, op: 0.95, origin: [0, 1.0, -0.5], spread: [0.8, 0.8, 0.12], dir: [0, 0.6, -1.5], life: 1.5, sway: 0.18 });
    emitter(c, { map: "smoke", color: 0xff4a10, n: 4, size: 0.55, op: 0.28, origin: [0, 1.3, -0.5], spread: [0.6, 0.4, 0.1], dir: [0, 0.9, -1.1], life: 2.2, grow: 1.5 });
  },

  /** Găng công nghệ: giáp thép xám, mạch điện xanh lam phát sáng, lõi năng lượng ở mu bàn tay. */
  tech(c) { circuitGlove(c, false); },

  /** Găng vàng hoàng kim: giáp vàng bọc kín từng đốt, viền chạm, ruby ở mu bàn tay, lấp lánh. */
  gold(c) {
    base(c, { rough: 0.3, metal: 0.55, emissive: shade(c.k.c1, 0.55), ei: 0.4 });
    const gold = c.std(c.k.c1, { roughness: 0.28, metalness: 0.6, emissive: shade(c.k.c1, 0.5), emissiveIntensity: 0.4 }), dark = c.std(c.k.c2, { roughness: 0.4, metalness: 0.5, emissive: shade(c.k.c2, 0.6), emissiveIntensity: 0.3 });
    const bright = c.std(mixC(c.k.c1, 0xffffff, 0.45), { roughness: 0.2, metalness: 0.5, emissive: shade(c.k.c1, 0.7), emissiveIntensity: 0.5 });
    const gem = c.basic(c.k.c3);
    backPlate(c, 1.2, 1.05, 0.9, 0.11, gold); backPlate(c, 1.84, 0.3, 0.86, 0.12, bright);
    for (const dy of [-0.55, 0.55]) c.mesh(c.root, BOX(1.5, 0.06, 0.06), dark, [0.02, 1.2 + dy, backZ(1.2 + dy) - 0.2]);   // viền chạm
    c.mesh(c.root, BOX(0.06, 1.0, 0.05), dark, [0.02, 1.2, backZ(1.2) - 0.26]);
    c.mesh(c.root, OCT(0.27), gem, [0.02, 1.2, backZ(1.2) - 0.3], [0, 0, Math.PI / 4], [1, 1.35, 0.7]);   // ruby
    knuckles(c, (rx) => OCT(rx * 1.1), bright, { dz: 0.1, dy: 0.12 });
    plates(c, gold, [0, 1, 2], { w: 1.2, l: 0.8, t: 0.075 });
    eachPhal(c, [0, 1], (p) => c.mesh(p.pivot, BOX(p.rx * 2.3, 0.05, 0.1), dark, [0, p.len + 0.02, -(p.rz + 0.03)]));   // viền khớp
    thumbPlates(c, gold, { w: 1.2, l: 0.8, t: 0.075 });
    for (const sx of [-1, 1]) c.mesh(c.root, CONE(0.11, 0.32, 4), bright, [sx * 0.9, 1.05, -0.05], [0, 0, -sx * 1.45]);   // cánh nhọn hai bên
    c.mesh(c.root, CYL(0.98, 0.8, 0.55, 8), gold, [0.04, 0.4, 0.02], [0, 0, 0], [1, 1, 0.62]);   // thân bao cổ tay
    claws(c, bright, { h: 0.3, r: 0.5, seg: 4, tilt: 0.25 });
    pulse(c, gem, 0.75, 1.2, 2.4);
    halo(c, c.glowC, 3.8, 0.42, { pulse: 0.25, speed: 1.8 });
    emitter(c, { map: "star", color: 0xfff1b0, n: 7, size: 0.34, op: 1, origin: [0, 1.1, -0.45], spread: [1.0, 0.9, 0.35], dir: [0, 0.25, -0.5], life: 1.9, twinkle: true, sway: 0.05 });
  },

  /** Găng bóng đêm: đen tuyền, vân tím chạy dọc mu, móng đen, khói tím cuộn quanh. */
  shadow(c) {
    base(c, { rough: 0.45, metal: 0.2, emissive: c.k.c3, ei: 0.1 });
    const plate = c.std(mixC(c.k.c2, c.k.c1, 0.4), { roughness: 0.4, metalness: 0.35, emissive: c.k.c3, emissiveIntensity: 0.08 });
    const vein = c.basic(c.k.c3), claw = c.std(0x0a0612, { roughness: 0.35, metalness: 0.4, emissive: c.k.c3, emissiveIntensity: 0.25 });
    backPlate(c, 1.55, 0.9, 0.92, 0.08, plate);
    plates(c, plate, [0, 1], { w: 1.05, l: 0.7, t: 0.055 });
    thumbPlates(c, plate);
    knuckles(c, (rx) => CONE(rx * 0.7, 0.3, 4), claw, { dz: 0.04, dy: 0.1, dir: [0, 0.8, -1] });
    for (const sx of [-1, 1]) c.mesh(c.root, CONE(0.13, 0.55, 4), claw, [sx * 0.82, 0.75, backZ(0.75) + 0.12], [0, 0, -sx * 1.25]);
    claws(c, claw, { h: 0.55, r: 0.55, seg: 3, tilt: 0.42 });
    strips(c, vein, [0, 1, 2], { w: 0.05, l: 0.6, zl: 0.075, from: 0.5 });
    [[0.0, 1.55, 0], [0.3, 1.2, -0.7], [-0.3, 1.2, 0.7], [0.0, 0.9, 0.1]].forEach(([x, y, r]) => c.mesh(c.root, BOX(0.06, 0.55, 0.03), vein, [x, y, backZ(y) - 0.13], [0, 0, r]));
    c.mesh(c.root, OCT(0.17), vein, [0.0, 1.62, backZ(1.62) - 0.17], [0, 0, 0.78], [1, 1.5, 0.6]);
    pulse(c, vein, 0.6, 1.25, 2.0);
    halo(c, c.glowC, 3.9, 0.42, { pulse: 0.45, speed: 1.6 });
    emitter(c, { map: "smoke", color: 0x2a0f45, n: 6, size: 0.9, op: 0.55, additive: false, origin: [0, 1.0, -0.2], spread: [0.8, 0.7, 0.3], dir: [0, 1.3, -0.7], life: 2.4, grow: 1.4, sway: 0.25 });
    emitter(c, { map: "glow", color: c.glowC, n: 6, size: 0.45, op: 0.5, origin: [0, 1.0, -0.2], spread: [0.8, 0.8, 0.3], dir: [0, 1.0, -0.8], life: 1.8, grow: 0.6 });
  },

  /** Găng băng giá: lớp băng xanh trong, tinh thể nhọn mọc trên mu, sương giá trắng, tuyết lấp lánh rơi. */
  ice(c) {
    base(c, { rough: 0.2, metal: 0.15, emissive: shade(c.k.c1, 0.45), ei: 0.45 });
    const frost = c.std(0xf2fdff, { roughness: 0.5, metalness: 0, emissive: 0x7fcfe8, emissiveIntensity: 0.25 });
    const crystal = c.std(c.k.c3, { roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.88, emissive: c.glowC, emissiveIntensity: 0.4 });
    const deep = c.std(c.k.c2, { roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.9, emissive: c.k.c2, emissiveIntensity: 0.3 });
    backPlate(c, 1.45, 0.95, 0.9, 0.08, frost);
    plates(c, frost, [0, 1], { w: 1.0, l: 0.66, t: 0.05 });
    thumbPlates(c, frost, { l: 0.6 });
    // cụm tinh thể trên mu bàn tay
    ([[0.0, 1.5, 0.0, 0.3, 0.72], [0.42, 1.2, 0.35, 0.24, 0.55], [-0.4, 1.25, -0.3, 0.24, 0.58], [0.18, 0.85, 0.2, 0.19, 0.42], [-0.2, 0.9, -0.25, 0.17, 0.4]] as const).forEach(([x, y, r, w, h]) => {
      const m = c.mesh(c.root, OCT(1), crystal, [x, y, backZ(y) - 0.12 - h * 0.25], [0, 0.4, r], [w, h, w * 0.8]); aim(m, [r * 0.8, 1, -1.1]); m.scale.set(w, h, w * 0.8);
    });
    knuckles(c, (rx) => CONE(rx * 0.8, 0.44, 4), crystal, { dz: 0.02, dy: 0.1, dir: [0, 1, -0.9] });
    eachPhal(c, [1], (p) => c.mesh(p.pivot, CONE(p.rx * 0.6, 0.3, 4), deep, [0, p.len * 0.55, -(p.rz + 0.02)], [-0.75, 0, 0]));
    for (const sx of [-1, 1]) c.mesh(c.root, CONE(0.14, 0.5, 4), crystal, [sx * 0.8, 0.8, backZ(0.8) + 0.1], [0, 0, -sx * 1.2]);
    claws(c, crystal, { h: 0.42, r: 0.7, seg: 4, tilt: 0.3 });
    halo(c, c.glowC, 4, 0.4, { pulse: 0.25, speed: 1.9 });
    emitter(c, { map: "star", color: 0xdff9ff, n: 8, size: 0.3, op: 1, origin: [0, 1.0, -0.4], spread: [1.0, 0.9, 0.35], dir: [0, 0.2, -0.5], life: 1.7, twinkle: true, sway: 0.05 });
    emitter(c, { map: "glow", color: 0xc8f4ff, n: 6, size: 0.17, op: 0.9, origin: [0, 2.0, -0.4], spread: [1.0, 0.3, 0.4], dir: [0.1, -2.2, -0.3], life: 2.2, sway: 0.2 });
  },

  /** Găng độc dược: xanh rêu bóng, gai độc xanh chuối, vân độc phát sáng, bong bóng độc bay lên. */
  venom(c) {
    base(c, { rough: 0.32, metal: 0.2, emissive: c.k.c3, ei: 0.08 });
    const plate = c.std(mixC(c.k.c1, c.k.c2, 0.5), { roughness: 0.3, metalness: 0.3, emissive: c.k.c3, emissiveIntensity: 0.07 });
    const toxic = c.basic(c.k.c3), spine = c.std(mixC(c.k.c3, 0x203a10, 0.45), { roughness: 0.35, metalness: 0.2, emissive: c.k.c3, emissiveIntensity: 0.3 });
    backPlate(c, 1.5, 0.82, 0.9, 0.07, plate);
    plates(c, plate, [0, 1], { w: 1.0, l: 0.66, t: 0.05 });
    thumbPlates(c, plate);
    knuckles(c, (rx) => CONE(rx * 0.6, 0.3, 5), spine, { dz: 0.03, dy: 0.1, dir: [0, 0.9, -1] });
    eachPhal(c, [1], (p) => c.mesh(p.pivot, CONE(p.rx * 0.45, 0.2, 4), spine, [0, p.len * 0.5, -(p.rz + 0.03)], [-0.9, 0, 0]));
    for (let i = 0; i < 4; i++) { const y = 0.7 + i * 0.32; c.mesh(c.root, CONE(0.1, 0.3, 5), spine, [0.0, y, backZ(y) - 0.08], [-0.7, 0, 0]); }
    claws(c, spine, { h: 0.42, r: 0.5, seg: 4, tilt: 0.35 });
    strips(c, toxic, [0, 1, 2], { w: 0.06, l: 0.55, zl: 0.075, from: 0.5 });
    [[0.3, 1.1, 0.5], [-0.3, 1.25, -0.5], [0.0, 0.85, 0.0]].forEach(([x, y, r]) => c.mesh(c.root, BOX(0.5, 0.05, 0.03), toxic, [x, y, backZ(y) - 0.12], [0, 0, r]));
    c.mesh(c.root, OCT(0.16), toxic, [0.0, 1.48, backZ(1.48) - 0.14], [0, 0, 0.78], [1, 1.3, 0.6]);
    pulse(c, toxic, 0.65, 1.2, 2.6);
    halo(c, c.glowC, 3.8, 0.4, { pulse: 0.35, speed: 2.4 });
    emitter(c, { map: "glow", color: c.k.c3, n: 7, size: 0.26, op: 0.8, origin: [0, 1.0, -0.4], spread: [0.8, 0.7, 0.2], dir: [0, 0.9, -1.2], life: 1.7, grow: 0.4, sway: 0.2 });
    emitter(c, { map: "smoke", color: 0x5ec21a, n: 3, size: 0.7, op: 0.25, origin: [0, 1.2, -0.4], spread: [0.6, 0.5, 0.1], dir: [0, 0.9, -0.9], life: 2.3, grow: 1.4 });
  },

  /** Găng sấm sét: thép xanh đen, giáp khớp vàng chóe, tia chớp xanh trắng giật quanh bàn tay. */
  thunder(c) {
    base(c, { rough: 0.38, metal: 0.4, emissive: shade(c.k.c1, 0.5), ei: 0.35 });
    const yellow = c.std(c.k.c3, { roughness: 0.35, metalness: 0.4, emissive: shade(c.k.c3, 0.7), emissiveIntensity: 0.5 });
    const dark = c.std(c.k.c2, { roughness: 0.4, metalness: 0.4 }), bolt = c.basic(mixC(c.k.c3, 0xffffff, 0.35));
    backPlate(c, 1.74, 0.4, 0.92, 0.1, yellow);
    backPlate(c, 1.1, 0.78, 0.86, 0.08, dark);
    knuckles(c, (rx) => OCT(rx * 0.95), yellow, { dz: 0.07, dy: 0.1 });
    plates(c, dark, [0, 1], { w: 1.05, l: 0.66, t: 0.055 });
    plates(c, yellow, [2], { w: 0.95, l: 0.6, t: 0.05 });
    thumbPlates(c, yellow, { l: 0.6 });
    // biểu tượng tia chớp (khối ép từ đa giác) trên mu bàn tay
    const sh = new THREE.Shape(); ([[0.3, 1], [-0.4, 0.04], [-0.04, 0.04], [-0.3, -1], [0.42, -0.14], [0.06, -0.14], [0.3, 1]] as const).forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y)));
    const boltG = geo("bolt", () => new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: false }));
    c.mesh(c.root, boltG, bolt, [0.02, 1.2, backZ(1.2) - 0.2], [0, Math.PI, 0], [0.46, 0.5, 1]);
    claws(c, yellow, { h: 0.3, r: 0.5, seg: 4, tilt: 0.25 });
    pulse(c, bolt, 0.75, 1.25, 7.5);
    halo(c, c.glowC, 4.2, 0.5, { pulse: 0.5, speed: 9 });
    // tia điện: chuỗi đoạn dày gấp khúc phóng ngẫu nhiên quanh bàn tay, đổi hình ~14 lần / giây
    const arcM = c.basic(mixC(c.glowC, 0xffffff, 0.35), { transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    for (let a = 0; a < 3; a++) {
      const N = 8, segs: THREE.Mesh[] = []; const grp = c.add(c.root, new THREE.Group());
      for (let i = 0; i < N - 1; i++) { const m = new THREE.Mesh(BOX(1, 1, 1), arcM); m.frustumCulled = false; grp.add(m); segs.push(m); }
      let last = -1; const pts: THREE.Vector3[] = Array.from({ length: N }, () => new THREE.Vector3());
      c.fx((t) => {
        const tick = Math.floor(t * 14 + a * 3.7); if (tick === last) return; last = tick; const rr = rng(tick * 31 + a * 131 + 7);
        grp.visible = rr() > 0.35; const ang = rr() * 6.28, rad = 1.0 + rr() * 0.9;
        const s0 = new THREE.Vector3((rr() - 0.5) * 1.4, 0.6 + rr() * 1.2, backZ(1.2) - 0.3), e0 = new THREE.Vector3(Math.cos(ang) * rad, 0.8 + rr() * 1.8, -0.4 - rr() * 1.0);
        for (let i = 0; i < N; i++) { const u = i / (N - 1), j = i === 0 || i === N - 1 ? 0 : 0.26; pts[i].lerpVectors(s0, e0, u).add(_d.set((rr() - 0.5) * j, (rr() - 0.5) * j, (rr() - 0.5) * j)); }
        for (let i = 0; i < N - 1; i++) { const m = segs[i], d = pts[i + 1].clone().sub(pts[i]), len = d.length(); m.position.copy(pts[i]).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(_up, d.normalize()); m.scale.set(0.04, len, 0.04); }
      });
    }
    emitter(c, { map: "star", color: 0xfff7a0, n: 7, size: 0.32, op: 1, origin: [0, 1.1, -0.5], spread: [1.1, 0.9, 0.4], dir: [0, 0.2, -0.5], life: 0.9, twinkle: true, sway: 0.1 });
  },

  /** Găng neon cầu vồng: nền đen bóng, đường mạch chạy dải màu cầu vồng, hào quang đổi màu liên tục. */
  neon(c) { circuitGlove(c, true); },
};

/** Dùng chung cho găng công nghệ (xanh lam cố định) và găng neon (cầu vồng đổi màu): giáp tối + mạch phát sáng + lõi hình lục giác. */
function circuitGlove(c: Ctx, rainbow: boolean) {
  const tech = !rainbow;
  base(c, { rough: tech ? 0.32 : 0.22, metal: tech ? 0.5 : 0.35, emissive: tech ? shade(c.k.c1, 0.4) : 0x000000, ei: tech ? 0.35 : 1 });
  const steel = c.std(tech ? mixC(c.k.c1, 0x6a7c92, 0.35) : mixC(c.k.c1, 0x2a2a3a, 0.5), { roughness: 0.3, metalness: 0.5, emissive: tech ? shade(c.k.c1, 0.35) : 0x050508, emissiveIntensity: 0.4 });
  const dark = c.std(c.k.c2, { roughness: 0.35, metalness: 0.5 });
  const mk = () => c.basic(c.k.c3), lines: THREE.MeshBasicMaterial[] = [];
  const L = (phase: number) => { const m = mk(); lines.push(m); pulse(c, m, 0.6, 1.25, tech ? 2.8 : 3.4, rainbow, phase); return m; };
  backPlate(c, 1.2, 1.0, 0.9, 0.09, steel); backPlate(c, 1.84, 0.3, 0.88, 0.1, dark);
  plates(c, steel, [0, 1, 2], { w: 1.05, l: 0.78, t: 0.06 });
  thumbPlates(c, steel, { l: 0.76 });
  // mạch điện trên mu bàn tay: trục giữa + hai nhánh chéo + các nút
  const main = L(0), b1 = L(1), b2 = L(2);
  c.mesh(c.root, BOX(0.07, 0.95, 0.03), main, [0.0, 1.2, backZ(1.2) - 0.2]);
  c.mesh(c.root, BOX(0.07, 0.5, 0.03), b1, [0.3, 1.25, backZ(1.25) - 0.2], [0, 0, -0.75]);
  c.mesh(c.root, BOX(0.07, 0.5, 0.03), b2, [-0.3, 1.25, backZ(1.25) - 0.2], [0, 0, 0.75]);
  c.mesh(c.root, BOX(0.8, 0.06, 0.03), L(3), [0.0, 0.85, backZ(0.85) - 0.2]);
  for (const [x, y] of [[0.52, 1.55], [-0.52, 1.55], [0.0, 0.85]] as const) c.mesh(c.root, OCT(0.075), L(x + 4), [x, y, backZ(y) - 0.2], [0, 0, 0.78]);
  // lõi năng lượng lục giác ở giữa mu bàn tay
  const core = L(5); c.mesh(c.root, CYL(0.25, 0.25, 0.07, 6), core, [0.0, 1.22, backZ(1.22) - 0.24], [Math.PI / 2, 0, 0]);
  c.mesh(c.root, CYL(0.34, 0.34, 0.045, 6), dark, [0.0, 1.22, backZ(1.22) - 0.205], [Math.PI / 2, 0, 0]);
  // vân sáng dọc từng ngón + chụp sáng ở đầu ngón + vòng sáng cổ tay
  fingers(c).forEach((f, k) => f.forEach((p, i) => { const m = L(k * 0.6 + i * 0.3); c.mesh(p.pivot, BOX(0.055, p.len * 0.7, 0.02), m, [0, p.len * 0.5, -(p.rz + 0.072)]); }));
  eachPhal(c, [2], (p, k) => c.mesh(p.pivot, BOX(p.rx * 1.9, 0.09, p.rz * 1.7), L(k * 0.5 + 2), [0, p.len - 0.03, 0]));
  for (const p of c.h.parts.thumb) c.mesh(p.pivot, BOX(0.055, p.len * 0.7, 0.02), L(1.3), [0, p.len * 0.5, -(p.rz + 0.072)]);
  c.mesh(c.root, CYL(1, 1, 0.07, 10), L(3.3), [0.04, 0.78, 0.02], [0, 0, 0], [0.99, 1, 0.56]);
  halo(c, c.glowC, tech ? 3.9 : 4.2, tech ? 0.42 : 0.46, { pulse: 0.3, speed: 2.4, rainbow });
  emitter(c, { map: "star", color: c.glowC, n: 6, size: 0.3, op: 1, origin: [0, 1.1, -0.45], spread: [1.0, 0.9, 0.35], dir: [0, 0.3, -0.5], life: 1.5, twinkle: true, sway: 0.05, rainbow });
}

/* ═════════════════════════ ÁP / GỠ SKIN ═════════════════════════ */
const live: WeakRef<State>[] = [];
let raf = 0;
function loop() {
  raf = 0; const t = performance.now() / 1000;
  for (let i = live.length - 1; i >= 0; i--) { const s = live[i].deref(); if (!s || s.dead) { live.splice(i, 1); continue; } for (const f of s.fx) f.update(t); }
  if (live.length && typeof requestAnimationFrame === "function") raf = requestAnimationFrame(loop);
}
/** Tháo skin cũ khỏi bàn tay: bỏ phụ kiện, trả chất liệu nền (độ nhám, kim loại, phát sáng) về mặc định. Màu nền do nơi gọi đặt lại. */
export function clearGloveSkin(h: LowPolyHand) {
  const st = h.skin as State | undefined; if (!st) return;
  st.dead = true; for (const o of st.added) o.removeFromParent(); for (const m of st.mats) m.dispose();
  h.skin = undefined;
  for (const k of STD_KEYS) { const m = std(h, k), s = SNAP.get(m); m.emissive.setHex(0); m.emissiveIntensity = 1; if (s) { m.roughness = s.roughness; m.metalness = s.metalness; } }
}
/** Gắn skin lên bàn tay (raw = dữ liệu gloveSkin; không hợp lệ / undefined → chỉ gỡ skin cũ). Trả về true nếu đã gắn. An toàn khi gọi lặp lại. */
export function applyGloveSkin(h: LowPolyHand, raw: unknown): boolean {
  clearGloveSkin(h);
  const k = cleanGloveSkin(raw); if (!k) return false;
  for (const key of STD_KEYS) { const m = std(h, key); if (!SNAP.has(m)) SNAP.set(m, { roughness: m.roughness, metalness: m.metalness }); }
  const c = new Ctx(h, k, 1000 + GLOVE_STYLES.indexOf(k.style) * 97);
  STYLE[k.style](c);
  const mask = h.root.layers.mask;   // viewmodel góc thứ nhất nằm ở layer riêng: phụ kiện mới phải theo cùng layer
  for (const o of c.st.added) o.traverse((x) => { x.layers.mask = mask; (x as THREE.Mesh).castShadow = false; });
  for (const f of c.st.fx) f.update(0.9);
  h.skin = c.st;
  if (typeof requestAnimationFrame === "function" && typeof WeakRef !== "undefined") { live.push(new WeakRef(c.st)); if (!raf) raf = requestAnimationFrame(loop); }
  return true;
}
