import * as THREE from "three";
import { shade, hb } from "./vxutil";
import { SB, T, superRound } from "./smooth";
import { LONG_STYLES, longLocks, type LongStyle } from "./longHair";

/**
 * TÓC KIỂU "SHOP COLLECTION" (port từ shop_collection_3d_head_viewer.html — chỉ lấy phần tóc, không lấy mặt):
 *  - mỗi kiểu tóc = nhiều LỌN tóc 3D (ống thon gốc → ngọn, nội suy CatmullRom) xếp lớp + chỏm da đầu phía dưới;
 *  - 10 kiểu: slicked · swept_curls · pompadour · frost_sweep · emerald_sweep · tousled_fringe · spiky_crop · spiky_crown · flame_spiky
 *    (swept_curls dùng cho Amber + Cherry, pompadour = Azure, frost_sweep = Frost …);
 *  - lọn tóc được vẽ trong "không gian đầu đơn vị" của tệp HTML (đầu ≈ cầu bán kính 1) rồi ánh xạ sang đầu Roblox của game (HEAD) ở cuối;
 *  - có thêm lớp "undercut" (hai bên + sau gáy cạo ngắn, mờ dần về màu da) như ảnh mẫu.
 * Màu: 3 tông (main / light / deep) suy ra từ MỘT màu tóc của lính, nên mỗi nước vẫn giữ đúng màu tóc riêng.
 */

export type HairStyle = "slicked" | "swept_curls" | "pompadour" | "frost_sweep" | "emerald_sweep" | "tousled_fringe" | "spiky_crop" | "spiky_crown" | "flame_spiky" | LongStyle;

/** Kích thước đầu Roblox của game (khớp HEAD trong robloxHead.ts — không import để tránh vòng phụ thuộc). */
const GH = { cy: 3.1, W: 6.5, H: 6.1, D: 5.7, nxz: 2.7, ny: 5 };
/** Đầu trong tệp HTML: bán trục (rx, ry, rz) = (1.06, 0.94, 0.98) → hệ số phóng sang đầu game. */
const SX = (GH.W / 2) / 1.06, SY = (GH.H / 2) / 0.94, SZ = (GH.D / 2) / 0.98;
const SW = (SX + SZ) / 2;   // hệ số cho độ dày lọn tóc

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => { const r = ((a >> 16) & 255) * (1 - t) + ((b >> 16) & 255) * t, g = ((a >> 8) & 255) * (1 - t) + ((b >> 8) & 255) * t, bl = (a & 255) * (1 - t) + (b & 255) * t; return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl); };
const jit = (x: number, y: number, z: number, sd: number) => hb(Math.floor(x * 4), Math.floor(y * 4), Math.floor(z * 4), sd) - 0.5;

/** Lọn tóc điêu khắc: ống tiết diện elip, thon ở gốc và ngọn (spiky = ngọn nhọn). Bản port của createSculptedHairStrand (ít đoạn hơn cho nhẹ). */
export function strand(points: THREE.Vector3[], w: number, h: number, spiky: boolean, tubular = 18, radial = 7): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points), frames = curve.computeFrenetFrames(tubular, false);
  const pos: number[] = [], idx: number[] = [], P = new THREE.Vector3();
  for (let i = 0; i <= tubular; i++) {
    const t = i / tubular; curve.getPointAt(t, P);
    const rootTaper = Math.sin(Math.min(1, t * 4.5) * (Math.PI / 2)), tipPower = spiky ? 1.55 : 2.3;
    const tipTaper = Math.pow(Math.max(0, 1 - Math.pow(t, tipPower)), spiky ? 0.85 : 0.68), env = rootTaper * tipTaper, minTip = spiky ? 0.04 : 0.2;
    const ww = w * (minTip + (1 - minTip) * env), hh = h * (minTip + (1 - minTip) * env), N = frames.normals[i], B = frames.binormals[i];
    for (let j = 0; j <= radial; j++) {
      const v = (j / radial) * Math.PI * 2, sin = Math.sin(v), cos = -Math.cos(v), ridge = 1 + 0.09 * Math.cos(v * 2);
      pos.push(P.x + (cos * ww * N.x + sin * hh * B.x) * ridge, P.y + (cos * ww * N.y + sin * hh * B.y) * ridge, P.z + (cos * ww * N.z + sin * hh * B.z) * ridge);
    }
  }
  for (let j = 1; j <= tubular; j++) for (let i = 1; i <= radial; i++) {
    const a = (radial + 1) * (j - 1) + (i - 1), b = (radial + 1) * j + (i - 1), c = (radial + 1) * j + i, d = (radial + 1) * (j - 1) + i;
    idx.push(a, b, d, b, c, d);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

type Tone = "main" | "light" | "deep";
interface Strand { pts: number[][]; w: number; h: number; tone: Tone }
const S = (pts: number[][], w: number, h: number, tone: Tone): Strand => ({ pts, w, h, tone });

/** Lớp tóc "quét": gợn sóng quét từ trái sang phải + mái cong phía trước-phải (Amber · Azure · Cherry · Frost). */
function sweptStrands(lift: number, longBang: number, frostTone: boolean): Strand[] {
  const L = lift;
  return [
    S([[-0.35, 1.06 + L, 0.78], [0.05, 1.04 + L, 0.98], [0.36, 0.88, 1.08], [0.45, 0.62 - longBang * 0.4, 1.09], [0.38, 0.44 - longBang * 0.6, 1.04]], 0.21, 0.13, frostTone ? "light" : "main"),
    S([[-0.55, 1.12 + L, 0.55], [0.02, 1.16 + L, 0.88], [0.55, 0.96, 0.98], [0.84, 0.68 - longBang * 0.5, 0.92], [0.98 + longBang, 0.5 - longBang * 0.8, 0.8]], 0.24, 0.14, "light"),
    S([[-0.98, 0.76, 0.64], [-0.62, 0.92 + L * 0.5, 0.92], [-0.18, 0.94 + L * 0.5, 1.02], [0.16, 0.88, 1.02]], 0.2, 0.12, "deep"),
    S([[-0.92, 0.88, 0.42], [-0.45, 1.22 + L, 0.58], [0.15, 1.28 + L, 0.62], [0.68, 1.12 + L * 0.5, 0.65], [0.98, 0.84, 0.64]], 0.26, 0.15, "light"),
    S([[-0.78, 1.02, 0.15], [-0.32, 1.32 + L, 0.28], [0.22, 1.36 + L, 0.34], [0.75, 1.18 + L * 0.4, 0.42], [1.12, 0.88, 0.44]], 0.27, 0.15, "main"),
    S([[-0.65, 1.08, -0.1], [-0.18, 1.38 + L, 0.02], [0.32, 1.38 + L, 0.08], [0.82, 1.16, 0.18], [1.12, 0.84, 0.22]], 0.26, 0.15, "light"),
    S([[-1.08, 0.72, 0.3], [-0.88, 1.08, 0.35], [-0.35, 1.25 + L * 0.5, 0.42], [0.15, 1.22 + L * 0.5, 0.46]], 0.21, 0.13, "main"),
    S([[-1.1, 0.72, -0.02], [-0.85, 1.1, 0.04], [-0.28, 1.28 + L * 0.5, 0.12], [0.25, 1.24 + L * 0.5, 0.16]], 0.22, 0.13, "deep"),
    S([[-1.04, 0.74, -0.34], [-0.62, 1.18, -0.3], [0.05, 1.32, -0.24], [0.66, 1.16, -0.14], [1.06, 0.82, -0.08]], 0.27, 0.15, "main"),
    S([[-0.96, 0.74, -0.64], [-0.48, 1.12, -0.6], [0.12, 1.22, -0.54], [0.68, 1.04, -0.44], [1.02, 0.74, -0.36]], 0.26, 0.14, "light"),
    S([[-0.82, 0.68, -0.88], [-0.32, 0.98, -0.88], [0.24, 1.04, -0.84], [0.76, 0.84, -0.74], [0.96, 0.64, -0.62]], 0.25, 0.14, "deep"),
  ];
}
/** Mái xéo tousled (Emerald · Violet): vài lọn dài rủ về bên phải, đầu nhọn. */
function tousledStrands(isEmerald: boolean): Strand[] {
  return [
    S([[-0.62, 1.05, 0.62], [-0.45, 0.96, 0.95], [-0.34, 0.66, 1.06], [-0.22, 0.48, 1.04]], 0.22, 0.12, isEmerald ? "deep" : "main"),
    S([[-0.35, 1.15, 0.55], [0.05, 1.05, 0.94], [0.32, 0.72, 1.06], [0.46, 0.46, 1.02]], 0.25, 0.13, "main"),
    S([[-0.45, 1.24, 0.25], [0.18, 1.18, 0.72], [0.68, 0.86, 0.92], [0.96, 0.52, 0.88], [1.12, 0.34, 0.76]], 0.26, 0.14, "light"),
    S([[-0.55, 1.22, -0.05], [0.15, 1.24, 0.45], [0.75, 0.94, 0.68], [1.08, 0.56, 0.64], [1.22, 0.4, 0.52]], 0.26, 0.14, "main"),
    S([[-0.92, 0.84, 0.35], [-0.45, 1.28, 0.38], [0.18, 1.32, 0.38], [0.76, 1.08, 0.42], [1.06, 0.74, 0.42]], 0.28, 0.15, isEmerald ? "deep" : "light"),
    S([[-0.96, 0.82, -0.05], [-0.42, 1.32, -0.02], [0.22, 1.34, 0.02], [0.82, 1.08, 0.1], [1.1, 0.72, 0.12]], 0.28, 0.15, "main"),
    S([[-0.92, 0.78, -0.42], [-0.35, 1.22, -0.42], [0.28, 1.22, -0.38], [0.86, 0.92, -0.32], [1.04, 0.64, -0.26]], 0.27, 0.14, "light"),
    S([[-0.8, 0.7, -0.78], [-0.22, 1.04, -0.78], [0.35, 1.02, -0.74], [0.84, 0.74, -0.64]], 0.26, 0.14, "deep"),
  ];
}
/** Tóc chải ngược gọn (Onyx): các rãnh chải chạy từ chân tóc trước ra sau + một dải "đỉnh trán". */
function slickedStrands(): Strand[] {
  const out: Strand[] = [];
  for (let row = -4; row <= 4; row++) {
    const xo = row * 0.21, arch = 1 - Math.abs(row) * 0.08;
    out.push(S([[xo * 0.88, 0.82 * arch + 0.14, 0.94], [xo * 0.95, 1.12 * arch + 0.12, 0.42], [xo * 0.98, 1.14 * arch + 0.1, -0.22], [xo * 0.92, 0.92 * arch + 0.06, -0.82], [xo * 0.8, 0.66, -1.02]], 0.19, 0.11, row % 2 === 0 ? "main" : "light"));
  }
  out.push(S([[-0.35, 0.88, 0.96], [0, 0.84, 1.02], [0.35, 0.88, 0.96]], 0.15, 0.09, "deep"));
  return out;
}
/** Tóc dựng gai nhiều tầng (Silver · Golden · Whirlwind): từng hàng gai từ trán ra gáy. `flame` = gai lệch ngọn lửa, hai mép sẫm. */
function spikyStrands(flame: boolean): { strands: Strand[]; spiky: true } {
  const rows: { zBase: number; yRoot: number; yTip: number; zTip: number; count: number; spreadX: number; tone: Tone }[] = [
    { zBase: 0.86, yRoot: 0.84, yTip: 1.24, zTip: 0.94, count: 5, spreadX: 0.78, tone: "light" },
    { zBase: 0.5, yRoot: 0.96, yTip: 1.42, zTip: 0.56, count: 6, spreadX: 0.92, tone: "main" },
    { zBase: 0.12, yRoot: 1.0, yTip: 1.48, zTip: 0.14, count: 6, spreadX: 0.96, tone: "light" },
    { zBase: -0.28, yRoot: 0.94, yTip: 1.38, zTip: -0.32, count: 6, spreadX: 0.92, tone: "main" },
    { zBase: -0.66, yRoot: 0.82, yTip: 1.18, zTip: -0.78, count: 5, spreadX: 0.8, tone: flame ? "deep" : "main" },
    { zBase: -0.92, yRoot: 0.68, yTip: 0.92, zTip: -1.06, count: 4, spreadX: 0.64, tone: "deep" },
  ];
  const strands: Strand[] = [];
  rows.forEach((r, ri) => {
    for (let i = 0; i < r.count; i++) {
      const frac = (i / (r.count - 1)) * 2 - 1, xr = frac * r.spreadX, arch = 1 - frac * frac * 0.24, lean = frac * 0.18 + (flame ? Math.sin(i + ri) * 0.08 : 0.06);
      strands.push(S([[xr, r.yRoot * arch, r.zBase], [xr + lean * 0.45, ((r.yRoot + r.yTip) * 0.52) * arch, (r.zBase + r.zTip) * 0.5], [xr + lean, r.yTip * arch, r.zTip]], 0.21, 0.13, flame && Math.abs(frac) > 0.72 ? "deep" : r.tone));
    }
  });
  return { strands, spiky: true };
}

function strandsOf(style: HairStyle): { strands: Strand[]; spiky: boolean } {
  switch (style) {
    case "slicked": return { strands: slickedStrands(), spiky: false };
    case "swept_curls": return { strands: sweptStrands(0, 0, false), spiky: false };
    case "pompadour": return { strands: sweptStrands(0.1, 0, false), spiky: false };
    case "frost_sweep": return { strands: sweptStrands(0, 0.14, true), spiky: true };
    case "emerald_sweep": return { strands: tousledStrands(true), spiky: true };
    case "tousled_fringe": return { strands: tousledStrands(false), spiky: true };
    case "spiky_crop": case "spiky_crown": return spikyStrands(false);
    case "flame_spiky": return spikyStrands(true);
    // tóc dài: đỉnh đầu chải ngược (đuôi / bím / búi) hoặc quét mái (xoã)
    case "ponytail": case "braid": case "man_bun": case "twin_tails": return { strands: slickedStrands(), spiky: false };
    case "long_straight": case "long_wavy": case "long_curly": case "shoulder_bob": return { strands: sweptStrands(0, 0, false), spiky: false };
  }
}

/** Điểm trong không gian đầu-đơn-vị (HTML) → toạ độ đầu game (PX). */
const toGame = (x: number, y: number, z: number): [number, number, number] => [x * SX, GH.cy + y * SY, z * SZ];

/** Chỏm da đầu (nắp ôm đỉnh đầu) của tệp HTML — superellipsoid p = 3.2, cắt ở 0.45π. */
function scalpCap(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.45), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), len = Math.hypot(x, y, z) || 1, nx = x / len, ny = y / len, nz = z / len, q = 3.2;
    const d = Math.pow(Math.pow(Math.abs(nx), q) + Math.pow(Math.abs(ny), q) + Math.pow(Math.abs(nz), q), 1 / q) || 1;
    const [gx, gy, gz] = toGame((nx / d) * 1.065, (ny / d) * 0.38 + 0.72, (nz / d) * 0.985);
    p.setXYZ(i, gx, gy, gz);
  }
  g.computeVertexNormals(); return g;
}

/**
 * Lớp tóc ngắn ôm hai bên + gáy ("undercut"): vỏ mỏng ôm đầu, màu tóc sẫm, mép dưới là đường chân tóc gọn (ngang tai ở sau, nhích lên dần
 * về phía trán, có mai tóc mai ở thái dương) và chỉ mờ nhẹ về màu da ở mép như tóc cạo ngắn. Các tam giác nằm dưới đường chân tóc bị bỏ → không che mặt.
 */
const hairlineY = (z: number) => 3.35 + 2.05 * sstep(-0.1, 2.3, z);
function undercutShell(skin: number, hair: number, deep: number, drop = 0): { geo: THREE.BufferGeometry; col: (x: number, y: number, z: number) => number } {
  const line = (z: number) => hairlineY(z) - drop * (1 - sstep(-0.1, 2.3, z));   // tóc dài: chân tóc sau gáy thấp hơn, không cạo
  const full = superRound(GH.W, GH.H, GH.D, GH.nxz, GH.ny, 96, 64).clone().scale(1.014, 1.01, 1.016).translate(0, GH.cy, 0).toNonIndexed();
  const p = full.attributes.position, n = full.attributes.normal, np: number[] = [], nn: number[] = [];
  for (let i = 0; i < p.count; i += 3) {
    let above = 0; for (let k = 0; k < 3; k++) if (p.getY(i + k) >= line(p.getZ(i + k))) above++;
    if (!above) continue;   // tam giác nằm hẳn dưới chân tóc → bỏ
    for (let k = 0; k < 3; k++) {   // đỉnh còn lại thấp hơn chân tóc → kéo lên đúng đường chân tóc (mép mượt, không răng cưa)
      const x = p.getX(i + k), z = p.getZ(i + k), y = Math.max(p.getY(i + k), line(z));
      np.push(x, y, z); nn.push(n.getX(i + k), n.getY(i + k), n.getZ(i + k));
    }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(np, 3)); geo.setAttribute("normal", new THREE.Float32BufferAttribute(nn, 3));
  const stub = mix(skin, hair, 0.6);   // mép chân tóc: tóc cạo ngắn → pha màu da
  const col = (x: number, y: number, z: number) => {
    const d = y - line(z), body = mix(deep, hair, sstep(3.6, 6.0, y) * 0.55);
    return mix(stub, shade(body, 0.92 + 0.12 * jit(x, y, z, 17)), sstep(0.0, 0.7, d));
  };
  return { geo, col };
}

/** Kiểu tóc mặc định theo mã nước (mỗi nước một kiểu, tránh trùng nhau cạnh nhau). */
export const HAIR_BY_NATION: Record<string, HairStyle> = {
  vn: "slicked", us: "spiky_crop", ru: "swept_curls", ng: "spiky_crop", bd: "tousled_fringe", id: "pompadour", in: "slicked",
  cn: "spiky_crown", ph: "swept_curls", ua: "tousled_fringe", kr: "emerald_sweep", fr: "swept_curls", lb: "pompadour",
};
const ORDER: HairStyle[] = ["slicked", "swept_curls", "pompadour", "emerald_sweep", "spiky_crop", "tousled_fringe", "spiky_crown", "frost_sweep", "flame_spiky"];
export function hairStyleOf(def: any): HairStyle {
  if (ORDER.includes(def?.hairStyle) || LONG_STYLES.includes(def?.hairStyle)) return def.hairStyle as HairStyle;
  if (def?.k && HAIR_BY_NATION[def.k]) return HAIR_BY_NATION[def.k];
  let h = 0; const s = String(def?.k ?? def?.hair ?? "x"); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return ORDER[Math.abs(h) % ORDER.length];
}

/** Độ sâu z của mặt trước đầu game tại (x, y) — cùng công thức với surfZ() trong robloxHead.ts (chép lại để tránh import vòng). */
function frontZ(x: number, y: number) {
  const { cy, W, H, D, nxz, ny } = GH; let lo = 0, hi = D;
  for (let i = 0; i < 22; i++) { const z = (lo + hi) / 2, f = Math.pow(Math.pow(Math.abs(x) / (W / 2), nxz) + Math.pow(z / (D / 2), nxz), ny / nxz) + Math.pow(Math.abs(y - cy) / (H / 2), ny); if (f <= 1) lo = z; else hi = z; }
  return lo;
}

/**
 * MÁI KHI ĐỘI MŨ: mọi mũ trong game đều che đỉnh đầu, nên chỉ dựng vài lọn mái MỎNG nằm sát trán (dưới vành mũ, cách mặt đầu ≤ 0.35 PX → không đâm xuyên mũ).
 * Hướng mái theo từng kiểu tóc: chải ngược · quét phải · tousled · dựng gai.
 */
function coveredFringe(style: HairStyle): { pts: THREE.Vector3[]; w: number; h: number; spiky: boolean; tone: Tone }[] {
  const out: { pts: THREE.Vector3[]; w: number; h: number; spiky: boolean; tone: Tone }[] = [];
  type P = { n: number; x0: number; x1: number; dx: (f: number) => number; len: (f: number) => number; spiky: boolean; w: number };
  const cfg: Record<string, P> = {
    slicked: { n: 5, x0: -2.2, x1: 2.2, dx: () => 0, len: (f) => 0.35 + 0.1 * (1 - Math.abs(f)), spiky: false, w: 0.55 },
    swept: { n: 6, x0: -2.4, x1: 2.2, dx: (f) => 0.5 + 0.9 * (f + 1) / 2, len: (f) => 0.5 + 0.55 * (f + 1) / 2, spiky: false, w: 0.62 },
    tousled: { n: 6, x0: -2.3, x1: 2.3, dx: (f) => 0.7 * f + 0.5, len: (f) => 0.45 + 0.35 * Math.abs(Math.sin(f * 3.1)), spiky: true, w: 0.58 },
    spiky: { n: 7, x0: -2.5, x1: 2.5, dx: (f) => f * 0.35, len: (f) => 0.4 + 0.3 * Math.abs(Math.cos(f * 2.2)), spiky: true, w: 0.55 },
  };
  const slick = style === "slicked" || style === "ponytail" || style === "braid" || style === "man_bun" || style === "twin_tails";
  const c = slick ? cfg.slicked : style.startsWith("long_") || style === "shoulder_bob" || style === "swept_curls" || style === "pompadour" || style === "frost_sweep" ? cfg.swept : style === "emerald_sweep" || style === "tousled_fringe" ? cfg.tousled : cfg.spiky;
  const toneOf = (i: number): Tone => (i % 3 === 0 ? "light" : i % 3 === 1 ? "main" : "deep");
  for (let i = 0; i < c.n; i++) {
    const f = c.n === 1 ? 0 : (i / (c.n - 1)) * 2 - 1, x = c.x0 + (c.x1 - c.x0) * (i / (c.n - 1)), yTop = 5.2, yTip = 5.0 - c.len(f) * 0.4, dx = c.dx(f);
    const at = (t: number, off: number) => { const xx = x + dx * t, yy = yTop + (yTip - yTop) * t; return V(xx, yy, frontZ(xx, yy) + off); };
    out.push({ pts: [at(0, 0.14), at(0.4, 0.16), at(0.75, 0.14), at(1, 0.1)], w: c.w * 1.4, h: 0.2, spiky: c.spiky, tone: toneOf(i) });
  }
  // tóc mai (hai bên thái dương) + vài lọn gáy: bám sát mặt đầu, thò ra dưới vành mũ cho đầu có "kiểu tóc" thay vì chỉ một dải màu
  for (const s of [-1, 1]) for (const [z, tone] of [[0.6, "deep"], [1.5, "main"]] as [number, Tone][]) {
    const sx = (y: number, zz: number) => { const { cy, W, H, D, nxz, ny } = GH; let lo = 0, hi = W; for (let i = 0; i < 22; i++) { const x = (lo + hi) / 2, f = Math.pow(Math.pow(x / (W / 2), nxz) + Math.pow(Math.abs(zz) / (D / 2), nxz), ny / nxz) + Math.pow(Math.abs(y - cy) / (H / 2), ny); if (f <= 1) lo = x; else hi = x; } return lo; };
    out.push({ pts: [V(s * (sx(4.55, z) + 0.1), 4.55, z), V(s * (sx(4.15, z) + 0.13), 4.15, z + 0.05), V(s * (sx(3.75, z) + 0.12), 3.75, z + 0.1), V(s * (sx(3.45, z) + 0.08), 3.45, z + 0.16)], w: 0.6, h: 0.22, spiky: false, tone });
  }
  for (let i = 0; i < 5; i++) {
    const x = -2.4 + i * 1.2, bz = (y: number) => -frontZ(x, y) * 0.0 - Math.sqrt(Math.max(0.2, (1 - Math.pow(Math.abs(x) / 3.25, 2.7)) )) * 2.6;
    out.push({ pts: [V(x, 4.5, bz(4.5) - 0.1), V(x * 1.0, 4.1, bz(4.1) - 0.13), V(x * 0.99, 3.75, bz(3.75) - 0.12), V(x * 0.97, 3.45, bz(3.45) - 0.08)], w: 0.85, h: 0.22, spiky: false, tone: i % 2 ? "deep" : "main" });
  }
  return out;
}

/**
 * Thêm tóc vào `M` (toạ độ đầu, PX). `hair` = màu tóc gốc, `skin` = màu da (để chân tóc mờ về da), `covered` = đang đội mũ:
 * khi đội mũ chỉ dựng tóc hai bên + gáy + mái sát trán (phần thò ra dưới vành mũ) — kiểu tóc đầy đủ (lọn tóc dựng cao) dành cho đầu trần.
 */
export function addStrandHair(M: SB, style: HairStyle, hair: number, skin: number, covered = false, accent?: number) {
  // 3 tông: main = màu gốc · light = sáng hơn (vệt bóng) · deep = sẫm hơn (chân tóc, lớp dưới)
  const lum = (((hair >> 16) & 255) * 0.3 + ((hair >> 8) & 255) * 0.59 + (hair & 255) * 0.11) / 255;
  const tone: Record<Tone, number> = { main: hair, light: mix(hair, 0xffffff, 0.16 + 0.22 * (1 - lum)), deep: shade(hair, 0.62) };
  if (accent != null) tone.light = accent;   // móc lai: các lọn sáng đổi sang màu nhấn
  const colOf = (t: Tone): ((x: number, y: number, z: number) => number) => (x, y, z) => shade(tone[t], 0.88 + 0.14 * sstep(2.6, 6.8, y) + 0.06 * jit(x, y, z, 9));

  // 1) tóc ngắn hai bên + gáy (undercut)
  const long = (LONG_STYLES as string[]).includes(style);
  const uc = undercutShell(long ? hair : skin, hair, tone.deep, long ? 1.45 : 0); M.add(uc.geo, uc.col);
  if (long) for (const l of longLocks(style as LongStyle, covered)) M.add(strand(l.pts.map((q) => V(...q)), l.w, l.h, false, 26, 7), colOf(l.tone));
  if (covered) {
    for (const f of coveredFringe(style)) M.add(strand(f.pts, f.w, f.h, f.spiky, 14, 6), colOf(f.tone));
    return;
  }
  // 2) chỏm da đầu (nền tóc sẫm dưới các lọn)
  M.add(scalpCap(), colOf("deep"));
  // 3) các lọn tóc
  const { strands, spiky } = strandsOf(style), sw = SW;
  for (const s of strands) {
    const geo = strand(s.pts.map((q) => V(...toGame(q[0], q[1], q[2]))), s.w * sw, s.h * sw, spiky);
    M.add(geo, colOf(s.tone));
  }
}
void T;
