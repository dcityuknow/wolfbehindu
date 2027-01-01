import * as THREE from "three";
import { PX, shade, camoFn, hb, vn } from "./vxutil";
import type { EyeLook } from "../profile/types";
import { SB, T, rbox, superRound, tube, rrect, extrude, cylZ } from "./smooth";
import { HAT_MODELS, FACE_MODELS } from "../items";
import { HatFxBuilder } from "./hatFx";
import type { HatFx } from "../items/types";
import { buildEyeRig, type EyeRig } from "./eyeRig";
import { addStrandHair, hairStyleOf } from "./hairStyles";
import { addBeard } from "./beard";

/**
 * ĐẦU KIỂU ROBLOX: đầu bo tròn mịn (siêu-elip-xoid) + mũ ACH rằn ri + kính bảo hộ trên mũ + kính râm ôm mặt + tai nghe có mic + dây quai cằm.
 * Toạ độ tính bằng PX (1 PX = 0.056 m) trong hệ KHỚP CỔ (gốc = đỉnh vai, y lên, mặt nhìn +z); cả nhóm được thu nhỏ PX lần rồi gắn vào khớp cổ,
 * nên head.rotation (gật / ngẩng theo chuột, giật đầu khi trúng đạn…) hoạt động y hệt đầu voxel cũ.
 * Mọi mảnh dùng CHUNG vật liệu `mat` của người lính (màu theo đỉnh) → mờ dần khi thành hồn ma, tối đi khi chết… vẫn đúng; riêng kính bóng dùng vật liệu riêng (trả về trong `mats`).
 */
/** Hệ số phóng cả đầu (đầu Roblox to hơn một chút so với thân voxel cho đúng tỉ lệ ảnh mẫu). */
const HK = 1.1;
export const HEAD = { cy: 3.1, W: 6.5, H: 6.1, D: 5.7, nxz: 2.7, ny: 5 };
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const rad = (d: number) => (d * Math.PI) / 180;
const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Điểm trên mặt đầu: độ cao y, góc psi (0 = chính diện, + sang trái nhân vật (+x), 90° = sát tai), lệch ra ngoài `off` (PX). */
export function surf(y: number, psi: number, off = 0) {
  const { cy, W, H, D, nxz, ny } = HEAD, yn = Math.min(0.999, Math.abs((y - cy) / (H / 2)));
  const base = Math.pow(Math.max(0, 1 - Math.pow(yn, ny)), 1 / ny), sn = Math.abs(Math.sin(psi)), cs = Math.abs(Math.cos(psi));
  const rho = base / Math.pow(Math.pow(sn, nxz) + Math.pow(cs, nxz), 1 / nxz);
  const x = rho * Math.sin(psi) * W / 2, z = rho * Math.cos(psi) * D / 2;
  const nx = x / ((W / 2) ** 2), nz = z / ((D / 2) ** 2), l = Math.hypot(nx, nz) || 1;
  return V(x + (nx / l) * off, y, z + (nz / l) * off);
}
/** Độ sâu z của mặt trước đầu tại (x, y) — để đặt biểu cảm mặt / miệng sát da. */
export function surfZ(x: number, y: number) {
  const { cy, W, H, D, nxz, ny } = HEAD; let lo = 0, hi = D;
  for (let i = 0; i < 28; i++) { const z = (lo + hi) / 2, f = Math.pow(Math.pow(Math.abs(x) / (W / 2), nxz) + Math.pow(z / (D / 2), nxz), ny / nxz) + Math.pow(Math.abs(y - cy) / (H / 2), ny); if (f <= 1) lo = z; else hi = z; }
  return lo;
}

/** Hoa văn rằn ri mịn: như camoFn nhưng pha màu ở đường biên mảng (khử răng cưa) — dùng cho bề mặt cong. */
export const mixHex = (a: number, b: number, t: number) => { const r = ((a >> 16) & 255) * (1 - t) + ((b >> 16) & 255) * t, g = ((a >> 8) & 255) * (1 - t) + ((b >> 8) & 255) * t, bl = (a & 255) * (1 - t) + (b & 255) * t; return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl); };
export function camoSoft(pal: number[], kind: string, seed: number) {
  const n = pal.length;
  if (kind === "pix") { const f = camoFn(pal, kind, seed, 0.8); return (x: number, y: number, z: number) => f(x, y, z, 0, 0, 0); }
  if (kind === "stripe" || kind === "xmas" || kind === "mail") { const f = camoFn(pal, kind, seed); return (x: number, y: number, z: number) => f(Math.floor(x), Math.floor(y), Math.floor(z), 0, 0, 0); }
  return (x: number, y: number, z: number) => {
    let v = 0.62 * vn(x / 2.0, y / 2.0, z / 2.0, seed) + 0.38 * vn(x / 0.95 + 5, y / 0.95, z / 0.95, seed + 3); v = Math.max(0, Math.min(0.9999, (v - 0.5) * 2.1 + 0.5));
    const f = v * n, i = Math.floor(f), fr = f - i; let c = pal[i];
    if (fr > 0.94 && i < n - 1) c = mixHex(pal[i], pal[i + 1], (fr - 0.94) * 8.3); else if (fr < 0.06 && i > 0) c = mixHex(pal[i - 1], pal[i], 0.5 + fr * 8.3);
    return c;
  };
}

/* ───── mũ ACH ───── */
const HELM = { r0: 3.78, rz: 4.3, H: 4.6, y0: 4.15, zc: -0.3, n: 2.25 };
/** Bán nửa bề rộng (trục x) của vỏ mũ ở độ cao y. */
const helmR = (y: number) => {
  const { r0, H, y0, n } = HELM, k = (r0 + 0.06), yy = (y - y0 - 0.38) / (H - 0.38);
  if (yy <= 0) return r0 + 0.14; if (yy >= 1) return 0;
  const s = Math.pow(yy, n / 2); return k * Math.pow(Math.max(0, 1 - s * s), 1 / n);
};
const helmZ = (y: number) => HELM.rz / HELM.r0;
function domeGeo() {
  const { r0, H, y0, n } = HELM, P: THREE.Vector2[] = [], N = 44, k = r0 + 0.06;
  P.push(new THREE.Vector2(r0 - 0.5, y0 - 0.12), new THREE.Vector2(r0 + 0.28, y0 - 0.12), new THREE.Vector2(r0 + 0.31, y0 + 0.06), new THREE.Vector2(r0 + 0.17, y0 + 0.38));
  for (let i = 1; i <= N; i++) { const t = (i / N) * Math.PI / 2; P.push(new THREE.Vector2(k * Math.pow(Math.cos(t), 2 / n), y0 + 0.38 + (H - 0.38) * Math.pow(Math.sin(t), 2 / n))); }
  const g = new THREE.LatheGeometry(P, 176); g.applyMatrix4(T(0, 0, HELM.zc, 0, 0, 0, 1, 1, HELM.rz / HELM.r0)); return g;
}
function domeInner() {
  const { r0, H, y0, n } = HELM, P: THREE.Vector2[] = [], N = 16, ri = r0 - 0.5, yb = y0 - 0.12, yt = y0 + H - 0.5;
  for (let i = N; i >= 0; i--) { const t = (i / N) * Math.PI / 2; P.push(new THREE.Vector2(ri * Math.pow(Math.cos(t), 2 / n) + (i === N ? 0 : 0), yb + (yt - yb) * Math.pow(Math.sin(t), 2 / n))); }
  const g = new THREE.LatheGeometry(P.reverse().reverse(), 48); g.applyMatrix4(T(0, 0, HELM.zc, 0, 0, 0, 1, 1, HELM.rz / HELM.r0)); return g;
}
/** Điểm trên vỏ mũ: độ cao y, góc psi (0 = trước, π = sau), lệch ra ngoài off. */
const helmPt = (y: number, psi: number, off = 0) => { const r = helmR(y) + off; return V(Math.sin(psi) * r, y, HELM.zc + Math.cos(psi) * r * helmZ(y)); };
/** Vòng đai quanh mũ ở độ cao y (dải phẳng, rộng w, dày t). Vòng hơi chồng đầu-cuối để che đường nối. */
function ring(y: number, off: number, w: number, t: number, a0 = 0, a1 = Math.PI * 2 + 0.06, N = 96) {
  const pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= N; i++) {
    const a = a0 + (a1 - a0) * (i / N);
    for (const [dy, o] of [[-w / 2, 0], [w / 2, 0]] as number[][]) { const p = helmPt(y + dy, a, off + o), q = helmPt(y + dy, a, off + o + t); pos.push(p.x, p.y, p.z, q.x, q.y, q.z); }
  }
  for (let i = 0; i < N; i++) { const b = i * 4, c = (i + 1) * 4; idx.push(b, c, b + 1, b + 1, c, c + 1, b + 2, b + 3, c + 2, c + 2, b + 3, c + 3, b, b + 2, c, c, b + 2, c + 2, b + 1, c + 1, b + 3, b + 3, c + 1, c + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}


/* ═════ ĐẦU ROBLOX CHO CÁC NƯỚC KHÁC: cùng đầu bo tròn + mắt / miệng kiểu Roblox, mỗi nước giữ đúng loại mũ riêng (mũ cối · ushanka · beret · mũ lưỡi trai · boonie · mũ sắt) + tóc ═════ */
type ColF = (x: number, y: number, z: number) => number;
/** Vật thể tròn xoay quanh trục y (profile [bán kính, y] đi từ dưới lên: mặt ngoài quay ra ngoài), nén theo z `zs`, dời `zc`. */
const lathe = (prof: number[][], zs = 1, zc = 0, seg = 72) => { const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), seg); g.applyMatrix4(T(0, 0, zc, 0, 0, 0, 1, 1, zs)); return g; };
const jit = (x: number, y: number, z: number, sd: number) => hb(Math.floor(x * 4), Math.floor(y * 4), Math.floor(z * 4), sd) - 0.5;
const numCol = (c: number, f = 1): ColF => (x, y, z) => shade(c, f * (1 + 0.07 * jit(x, y, z, 5)));
function starShape(R: number, r: number) { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r : R, x = Math.cos(a) * q, y = Math.sin(a) * q; if (i) s.lineTo(x, y); else s.moveTo(x, y); } s.closePath(); return s; }
/** Phù hiệu trước mũ: "star" (sao vàng nền đỏ) · "ua" (cờ xanh-vàng) · số = chấm tròn màu. m = ma trận đặt (mặt phù hiệu nhìn +z). */
function badgeAt(M: SB, b: unknown, m: THREE.Matrix4) {
  if (b === "star") { M.add(cylZ(1.15, 0.3, 24), 0xd02a2a, m); M.add(extrude(starShape(0.85, 0.34), 0.25, 0.05), 0xffd23f, m.clone().multiply(T(0, 0, 0.22))); }
  else if (b === "ua") { M.add(rbox(2.4, 0.8, 0.3, 0.15, 2), 0x1d56b8, m.clone().multiply(T(0, 0.4, 0))); M.add(rbox(2.4, 0.8, 0.3, 0.15, 2), 0xffd23f, m.clone().multiply(T(0, -0.4, 0))); }
  else if (typeof b === "number") M.add(cylZ(0.75, 0.28, 20), b, m);
}
/** Phù hiệu trên mũ sắt (cn, ua) — mũ ACH dùng chung với lính Mỹ. */
function addHelmetBadge(M: SB, hat: any) {
  const yg = HELM.y0 + 2.3, p = helmPt(yg, 0, 0.1), slope = (helmPt(yg + 0.3, 0, 0).z - helmPt(yg - 0.3, 0, 0).z) / 0.6;
  badgeAt(M, hat.badge, T(p.x, p.y, p.z, Math.atan(slope), 0, 0));
}
/** Tóc: kiểu lọn tóc điêu khắc 3D (port từ tệp "shop collection") — mái, đỉnh đầu, hai bên, gáy + undercut mờ về màu da. Chi tiết ở world/hairStyles.ts. */
function addHair(M: SB, def: any, skin: number, covered: boolean) {
  const rgb = (v: unknown) => (Number.isInteger(v) ? (v as number) : undefined);   // dữ liệu từ mạng có thể lạ
  addStrandHair(M, hairStyleOf(def), rgb(def.hairColor) ?? def.hair, skin, covered, rgb(def.hairAccent));
}
/** Mũ theo `def.hat.kind` (trừ "helmet"): pith · beret · cap · boonie · ushanka. Toạ độ đầu (PX), đỉnh đầu y ≈ 6.15. */
function addHat(M: SB, def: any, camo: ColF, E: SB, GL: SB, fx: HatFx) {
  const h = def.hat, solid = typeof h.c === "number";
  const col = (f = 1): ColF => (solid ? numCol(h.c, f) : (x, y, z) => shade(camo(x + 1.3, y, z - 2.1), f));
  // MŨ RIÊNG TỪNG MÓN: mỗi món là 1 tệp trong src/items/** (h.kind === "item", h.id = id món) — sửa hình dạng ngay trong tệp đó
  if (h.kind === "item") { HAT_MODELS[h.id]?.({ M, E, GL, fx, h, col, numCol, lathe, V }); return; }
  switch (h.kind) {
    case "pith": {   // mũ cối: vành rộng + chỏm tròn + dải viền + sao
      M.add(lathe([[0, 5.0], [6.2, 4.7], [6.55, 4.87], [6.35, 5.13], [4.0, 5.27], [0, 5.27]], 1, 0.15), numCol(h.brim));
      M.add(lathe([[0, 5.2], [4.02, 5.2], [4.2, 5.95], [3.9, 7.15], [2.75, 8.25], [1.0, 8.8], [0, 8.9]], 0.95, -0.1), col(1));
      M.add(lathe([[3.9, 5.25], [4.32, 5.25], [4.34, 5.85], [3.95, 5.85]], 0.95, -0.1), col(0.68));
      badgeAt(M, h.badge, T(0, 6.6, 3.85, -0.22, 0, 0)); break;
    }
    case "beret": {  // mũ nồi: đĩa dẹt lệch sang một bên + dải viền + núm + huy hiệu
      M.add(superRound(8.8, 2.5, 8.6, 2.1, 3.2), col(1), T(0.6, 6.0, -0.2, 0.05, 0, -0.14));
      M.add(lathe([[3.35, 4.6], [3.75, 4.6], [3.8, 5.3], [3.4, 5.3]], 0.92, -0.15), col(0.72));
      M.add(rbox(0.55, 0.5, 0.55, 0.2, 2), col(0.8), T(0.9, 7.35, -0.2));
      const a = -rad(40); badgeAt(M, h.badge, T(Math.sin(a) * 3.9, 4.95, -0.15 + Math.cos(a) * 3.9 * 0.92 + 0.04, 0, a, 0)); break;
    }
    case "cap": {    // mũ lưỡi trai: chỏm tròn + lưỡi trai cong xuống + núm + huy hiệu
      M.add(lathe([[0, 4.5], [3.78, 4.5], [3.92, 5.2], [3.74, 6.3], [2.95, 7.4], [1.5, 8.05], [0, 8.25]], 0.9, -0.2), col(1));
      M.add(extrude(rrect(5.8, 3.4, 1.4), 0.45, 0.15), numCol(h.visor), T(0, 4.75, 4.5, Math.PI / 2 + 0.22, 0, 0));
      M.add(new THREE.SphereGeometry(0.4, 12, 8), col(0.8), T(0, 8.25, -0.2));
      badgeAt(M, h.badge, T(0, 6.2, 3.3, -0.2, 0, 0)); break;
    }
    case "boonie": { // mũ tai bèo: chỏm mềm + vành rộng rủ xuống + dải đen
      M.add(lathe([[0, 4.9], [3.8, 4.9], [4.0, 5.6], [3.8, 6.7], [2.9, 7.6], [1.2, 8.0], [0, 8.05]], 0.9, -0.2), col(1));
      M.add(lathe([[0, 5.15], [5.6, 4.85], [6.9, 4.35], [7.0, 4.58], [6.0, 5.2], [4.0, 5.4], [0, 5.4]], 1, 0.05), col(0.82));
      M.add(lathe([[3.95, 5.4], [4.15, 5.4], [4.2, 5.95], [3.98, 5.95]], 0.9, -0.2), 0x2a2a22); break;
    }
    case "ushanka": {  // mũ lông ushanka: chỏm vuông bo + hai tai rủ + vành sau + dải lông trước trán + sao
      const fur = numCol(shade(h.c, 0.85));
      M.add(superRound(8.2, 3.6, 8.5, 2.6, 3.2), col(1), T(0, 6.4, -0.1));
      for (const s of [-1, 1]) M.add(rbox(1.7, 4.6, 4.2, 0.6, 3), fur, T(s * 3.95, 3.7, -0.4));
      M.add(rbox(6.8, 2.6, 1.5, 0.6, 3), fur, T(0, 4.6, -3.35));
      M.add(rbox(7.0, 1.0, 1.6, 0.4, 3), fur, T(0, 5.0, 2.75));
      badgeAt(M, h.badge, T(0, 6.5, 4.32, 0, 0, 0)); break;
    }
  }
}

/** Kính ngoại hình: gọng ống quanh mỗi mắt + cầu mũi + gọng gác tai; kiểu "shades" thêm tròng tối. Mảnh mỏng, bám mặt (surfZ) — không che nametag, không đổi kích thước đầu. */
function addGlasses(M: SB, G: SB, GL: SB, E: SB, f: { kind: string; c: number; id?: string }) {
  if (f.kind === "item") { if (f.id) FACE_MODELS[f.id]?.({ M, G, GL, E, V, surf, surfZ, yE: HEAD.cy - 0.35, f }); return; }   // kính có hình riêng (src/items/face/*.ts)
  const yE = HEAD.cy - 0.35, rx = 1.3, ry = f.kind === "shades" ? 1.05 : 0.95, dz = 0.34, col = typeof f.c === "number" ? f.c : 0x16171a;
  for (const s of [-1, 1]) {
    const x0 = s * 1.6, ring: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI * 2, x = x0 + Math.cos(a) * rx, y = yE + Math.sin(a) * ry; ring.push(V(x, y, surfZ(x, y) + dz)); }
    M.add(tube(ring, 0.1, 48, 6), col);
    if (f.kind === "shades") G.add(new THREE.CircleGeometry(1, 20), 0x0b1119, T(x0, yE, surfZ(x0, yE) + dz + 0.45, 0, 0, 0, rx * 0.97, ry * 0.97, 1));
    const ox = x0 + s * rx;
    M.add(tube([V(ox, yE, surfZ(ox, yE) + dz), surf(yE + 0.2, s * rad(70), 0.3), surf(yE + 0.25, s * rad(88), 0.28)], 0.09, 14, 6), col);
  }
  M.add(tube([V(-0.3, yE + 0.1, surfZ(0, yE) + dz), V(0, yE + 0.25, surfZ(0, yE) + dz + 0.05), V(0.3, yE + 0.1, surfZ(0, yE) + dz)], 0.1, 8, 6), col);
}
/** `only`: chỉ dựng riêng MŨ ('hat') hoặc KÍNH ('face') — không đầu / tóc / tai nghe / biểu cảm — để chợ vẽ ảnh minh hoạ đúng món đồ (ui/itemThumb.ts). 'eyes' = đầu trần (da + tóc, không mũ / kính) có MẮT + miệng để thấy rõ món mắt. */
/** Ảnh item tóc: CHỈ tóc trên một khối đầu trong mờ — không mắt, mũi, miệng, lông mày, mũ hay kính. */
export function buildHairDisplay(def: any, mat: THREE.Material) {
  const GHOST = 0xc4d0ee;
  const shell = new THREE.Group(); shell.scale.setScalar(PX * HK);
  const neck = new THREE.Group(); neck.position.set(0, 24 * PX, 0); neck.add(shell);
  const head = new SB(); head.add(superRound(HEAD.W, HEAD.H, HEAD.D, HEAD.nxz, HEAD.ny), GHOST, T(0, HEAD.cy, 0));
  const ghost = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, transparent: true, opacity: 0.3, depthWrite: false });
  const M = new SB(); addHair(M, def, GHOST, false);
  shell.add(M.mesh(mat), head.mesh(ghost, false));
  return { neck, mats: [ghost] as THREE.Material[] };
}
/** Ảnh item râu: CHỈ râu trên khối đầu trong mờ (như ảnh tóc). */
export function buildBeardDisplay(def: any, mat: THREE.Material) {
  const GHOST = 0xc4d0ee;
  const shell = new THREE.Group(); shell.scale.setScalar(PX * HK);
  const neck = new THREE.Group(); neck.position.set(0, 24 * PX, 0); neck.add(shell);
  const head = new SB(); head.add(superRound(HEAD.W, HEAD.H, HEAD.D, HEAD.nxz, HEAD.ny), GHOST, T(0, HEAD.cy, 0));
  const ghost = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, transparent: true, opacity: 0.3, depthWrite: false });
  const M = new SB(); addBeard(M, def.beardStyle, def.hairColor ?? def.hair, GHOST, surf);
  shell.add(M.mesh(mat), head.mesh(ghost, false));
  return { neck, mats: [ghost] as THREE.Material[] };
}
/** `bare` (chỉ có nghĩa khi only = "eyes"): ảnh chợ của món MẮT — đầu là MỘT KHỐI trơn (không tóc), chỉ có đúng hai con mắt: không lông mày, không miệng. */
export function buildRobloxHead(def: any, mat: THREE.Material, _U?: unknown, only?: "hat" | "face" | "eyes", bare = false) {
  const skin: number = def.headSkin ?? def.skin, pal: number[] = def.uni.pal;
  const helmet = def.hat?.kind === "helmet", us = !!def.hat?.nvg && !only;   // us = bộ phụ kiện chiến thuật đầy đủ (kính bảo hộ, kính râm, tai nghe) · helmet = có mũ sắt ACH
  const camo = camoSoft(pal, def.uni.kind === "plain" ? "blob" : def.uni.kind, def.uni.seed + 5);
  const gloss = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 0.25, side: THREE.DoubleSide });
  const shell = new THREE.Group(); shell.scale.setScalar(PX * HK);
  const neck = new THREE.Group(); neck.position.set(0, 24 * PX, 0); neck.add(shell);

  const M = new SB(), G = new SB(), SH = new SB(), SHG = new SB(), GL = new SB(), E = new SB(), HFX = new HatFxBuilder();   // GL = kính trong suốt · E = tự phát sáng (chỉ kính vật phẩm dùng)   // chính (mat) · kính bóng · kính râm (tắt được) · kính râm bóng
  const BLK = 0x1b1c1f, BLK2 = 0x2a2c30, GREY = 0x4a4d52;

  /* ── đầu: da mịn, hơi tối ở cằm ── */
  if (!only || only === "eyes") M.add(superRound(HEAD.W, HEAD.H, HEAD.D, HEAD.nxz, HEAD.ny), (x, y, z) => shade(skin, 0.9 + 0.1 * sstep(0.2, 5.2, y) - 0.03 * Math.max(0, -z) / 3), T(0, HEAD.cy, 0));
  /* mũi nhỏ + hai tai cho gương mặt bớt phẳng */
  if (!only) {
    M.add(superRound(0.78, 0.72, 0.62, 2.2, 2.4, 20, 14), shade(skin, 0.95), T(0, 2.15, surfZ(0, 2.15) + 0.04));
    if (!us && !helmet) for (const s of [-1, 1]) { M.add(superRound(0.55, 1.5, 1.15, 2.2, 2.4, 20, 14), shade(skin, 0.93), T(s * 3.3, 2.6, -0.2)); M.add(superRound(0.2, 0.75, 0.55, 2, 2, 12, 8), shade(skin, 0.74), T(s * 3.56, 2.6, -0.15)); }
  }
  /* miệng: do bộ mặt động (buildFaceFx) vẽ — khép = nét nhỏ hơi cong như mặt Roblox, mở/cười/mếu khi nói và biểu cảm */

  if (helmet && only !== "face" && only !== "eyes") {
  /* ── mũ ACH: vỏ rằn ri liền mạch theo vị trí, mép dưới tối hơn (giả bóng đổ) ── */
  M.add(domeGeo(), (x, y, z) => { const c = camo(x + 1.3, y, z - 2.1); const d = sstep(HELM.y0 + 0.05, HELM.y0 + 0.9, y); return shade(c, 0.74 + 0.26 * d + 0.04 * (hb(Math.floor(x * 6), Math.floor(y * 6), Math.floor(z * 6), 3) - 0.5)); });
  M.add(domeInner(), 0x23251d);
  /* đai thun đen quanh chân mũ + 4 miếng nhận diện hồng ngoại màu kem */
  M.add(ring(HELM.y0 + 0.95, 0.0, 0.62, 0.2), BLK2);
  if (us) for (const a of [rad(142), rad(-142), rad(40), rad(-38)]) { const p = helmPt(HELM.y0 + 0.95, a, 0.2); M.add(rbox(1.3, 0.58, 0.2, 0.1, 2), 0xbfba8a, T(p.x, p.y, p.z, 0, a, 0)); }
  /* quai mũ: sợi đen từ mép mũ hai bên → dưới cằm (có hai nút nhựa ở tai) */
  for (const s of [-1, 1]) {
    const pts = [[rad(104), 4.15, 0.12], [rad(92), 3.05, 0.11], [rad(70), 1.55, 0.1], [rad(45), 0.45, 0.1], [rad(18), 0.12, 0.1], [0, 0.07, 0.1]].map(([a, y, o]) => surf(y, s * a, o));
    M.add(tube(pts, 0.17, 30, 6), BLK);
    const k = surf(3.2, s * rad(96), 0.15); M.add(rbox(0.55, 0.9, 0.9, 0.2, 2), BLK2, T(k.x, k.y, k.z));
  }
  }
  if (us) {
  /* tai nghe liên lạc: hai chụp tai đen viền xám + mic cần cong tới sát miệng */
  for (const s of [-1, 1]) {
    M.add(rbox(1.2, 3.5, 3.1, 0.55, 3), BLK, T(s * 3.78, 2.85, -0.2));
    M.add(rbox(0.5, 2.5, 2.2, 0.3, 3), GREY, T(s * 4.34, 2.85, -0.2));
    M.add(rbox(0.3, 1.1, 1.0, 0.15, 2), BLK2, T(s * 4.58, 2.85, -0.2));
    M.add(rbox(0.7, 1.7, 0.8, 0.3, 2), BLK2, T(s * 3.7, 4.55, -0.2));     // gọng nối lên dưới mũ
  }
  { const pts = [[rad(100), 1.9, 1.0], [rad(82), 1.2, 0.85], [rad(58), 0.8, 0.7], [rad(36), 0.85, 0.75], [rad(19), 1.25, 0.8]].map(([a, y, o]) => surf(y, a, o)); M.add(tube(pts, 0.17, 40, 8), BLK);
    const e = pts[pts.length - 1]; M.add(new THREE.SphereGeometry(0.46, 14, 10), 0x141518, T(e.x, e.y, e.z + 0.15, 0, 0, 0, 1, 0.8, 1)); }

  /* ── kính bảo hộ (goggles) trượt trên trán mũ: khung đen bo góc + mặt kính tối bóng + dây thun quanh mũ ── */
  {
    const yg = HELM.y0 + 2.45, p = helmPt(yg, 0, 0.32), slope = (helmPt(yg + 0.3, 0, 0).z - helmPt(yg - 0.3, 0, 0).z) / 0.6, rx = Math.atan(slope);
    const mG = T(p.x, p.y, p.z, rx, 0, 0);
    M.add(extrude(rrect(5.4, 2.6, 1.0), 0.9, 0.25), BLK, mG);
        G.add(extrude(rrect(4.6, 1.85, 0.8), 0.55, 0.1), 0x0b1119, mG.clone().multiply(T(0, 0, 0.45)));
    for (const s of [-1, 1]) M.add(rbox(0.7, 1.4, 1.2, 0.25, 2), BLK2, mG.clone().multiply(T(s * 2.95, 0, -0.2)));   // kẹp dây hai bên
    M.add(ring(yg - 0.1, -0.03, 0.7, 0.18, -rad(112), rad(112), 60), 0x202225);
  }

  /* ── kính râm ôm mặt: tròng đen bóng cong theo mặt (góc mũi bo, đáy vát) + khung viền đủ 4 cạnh + gọng gác tai ── */
  {
    const yE = HEAD.cy + 0.55;
    const lo = (u: number) => yE - 0.6 + 0.3 * u * u + 0.32 * Math.pow(1 - u, 7), hi = (u: number) => yE + 0.6 - 0.16 * u * u - 0.22 * Math.pow(1 - u, 7);
    const psiOf = (s: number, u: number) => s * rad(7 + 72 * u);
    const grid = (s: number) => {
      const NU = 26, NV = 8, pos: number[] = [], idx: number[] = [];
      for (let i = 0; i <= NU; i++) { const u = i / NU; for (let j = 0; j <= NV; j++) { const v = j / NV, p = surf(lo(u) + (hi(u) - lo(u)) * v, psiOf(s, u), 0.2); pos.push(p.x, p.y, p.z); } }
      for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = i * (NV + 1) + j, b = a + 1, c = a + NV + 1, d = c + 1; if (s > 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
    };
    for (const s of [-1, 1]) {
      SHG.add(grid(s), (x, y, z) => mixHex(0x07090c, 0x2b3644, 0.9 * sstep(yE - 0.2, yE + 0.6, y) * (1 - 0.5 * sstep(0.3, 3.2, Math.abs(x)))));
      const top: THREE.Vector3[] = [], bot: THREE.Vector3[] = [];
      for (let i = 0; i <= 16; i++) { const u = i / 16; top.push(surf(hi(u) + 0.02, psiOf(s, u), 0.24)); bot.push(surf(lo(u) - 0.02, psiOf(s, u), 0.24)); }
      SH.add(tube(top, 0.12, 40, 6), BLK); SH.add(tube(bot, 0.1, 40, 6), BLK);
      for (const u of [0, 1]) { const e: THREE.Vector3[] = []; for (let j = 0; j <= 6; j++) e.push(surf(lo(u) + (hi(u) - lo(u)) * (j / 6), psiOf(s, u), 0.24)); SH.add(tube(e, 0.11, 12, 6), BLK); }
      const arm = [surf(yE + 0.4, s * rad(79), 0.24), surf(yE + 0.4, s * rad(96), 0.3), V(s * 4.0, yE + 0.35, -0.9)]; SH.add(tube(arm, 0.14, 12, 6), BLK);
    }
    SH.add(tube([surf(yE + 0.42, -rad(7), 0.26), surf(yE + 0.5, 0, 0.32), surf(yE + 0.42, rad(7), 0.26)], 0.12, 12, 6), BLK);   // cầu mũi
  }

  }
  if (!us) { if ((!only || only === "eyes") && !(only === "eyes" && bare) && !(def.hat?.nohair && !only)) addHair(M, def, skin, only !== "eyes" && !!def.hat && !def.hat.bare); if (only !== "face" && only !== "eyes") { if (helmet) addHelmetBadge(M, def.hat); else addHat(M, def, camo, E, GL, HFX); } }   // nước khác: tóc + mũ riêng · mũ có `nohair` (mũ trụ ôm đầu) thì ẩn tóc, vì mái / tóc hai bên nhô xuyên qua vỏ mũ
  if (!us && def.face && only !== "hat" && only !== "eyes") addGlasses(M, G, GL, E, def.face);   // kính ngoại hình (vật phẩm slot face): chỉ vùng mắt, mỏng
  if (!only && def.beardStyle && !def.hat?.nohair) addBeard(M, def.beardStyle, Number.isInteger(def.hairColor) ? def.hairColor : def.hair, skin, surf);   // râu: ẩn khi đội mũ trụ kín
  shell.add(M.mesh(mat)); const gm = G.mesh(gloss); shell.add(gm);
  const extra: THREE.Material[] = [];
  if (!GL.empty) { const gl = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.06, metalness: 0.2, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false }); shell.add(GL.mesh(gl, false)); extra.push(gl); }   // tròng kính trong suốt
  let em: THREE.MeshBasicMaterial | undefined;
  if (!E.empty) { em = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }); shell.add(E.mesh(em, false)); extra.push(em); }   // phần tự phát sáng (lửa, neon…)
  const hatFx = HFX.finish(em);   // hiệu ứng ĐỘNG của nón (hào quang, lửa, tia điện, hạt…) — vòng lặp chung ở world/hatFx.ts
  if (hatFx) { shell.add(HFX.root); neck.userData.hatFx = hatFx; extra.push(...HFX.mats); }
  const shades = new THREE.Group(); shades.add(SH.mesh(mat), SHG.mesh(gloss)); shell.add(shades);
  const fx = only && only !== "eyes" ? { face: () => {}, expr: () => {} } : buildFaceFx(shell, skin, shades, def.hair, us && !def.eyes, def.eyes, only === "eyes" && bare);   // có món mắt → kính râm tích hợp của lính Mỹ tự gỡ để lộ mắt
  return { neck, face: fx.face, expr: fx.expr, mats: [gloss, ...extra] as THREE.Material[], shades };
}

/** Tham số biểu cảm liên tục (cảnh quay / phòng họp lái bộ mặt này; mọi thứ mặc định = trung tính). */
export interface ExprOpt {
  eo?: number;      // độ mở mắt: 1 bình thường · >1 trợn · <0.18 nhắm
  gx?: number; gy?: number; pupil?: number;   // hướng nhìn ngang/dọc (-1..1) · co giãn đồng tử
  bl?: number; br?: number;                   // nâng mày trái / phải (+ lên)
  ba?: number;      // góc mày: + giận (đầu mày cụp xuống) · − sợ/buồn (đầu mày xếch lên)
  open?: number;    // độ há miệng 0..1
  w?: number;       // bề rộng miệng (đơn vị đầu Roblox, ~1.7 bình thường, tối đa ~3.2)
  curve?: number;   // + cười · − mếu
  skew?: number;    // nhếch lệch một bên
  teeth?: number;   // 1 = luôn lộ răng khi há
  sweat?: number; tear?: number; vein?: number;   // 0..1
  t?: number;       // thời gian (cho giọt mồ hôi/nước mắt chạy)
}
export interface HeadFace { face: (mode: number) => void; expr: (o: ExprOpt) => void }

/**
 * Bộ mặt của đầu Roblox. Mọi mảnh đặt theo độ cong thật của đầu (surfZ). MIỆNG là một dải 11 cột động (đóng/mở/cười/mếu/lệch/răng/lưỡi) —
 * đây là miệng DUY NHẤT của đầu (không còn nét miệng nướng sẵn), nên khi nói / đổi biểu cảm chỉ có đúng một miệng cử động.
 *  face(mode): 0 bình thường · 1 ĐAU · 2 CHẾT nhắm mắt há miệng · 3 CHẾT mắt X lè lưỡi · 4 CHẾT trợn mắt · 5 NGẤT
 *              · ≥10 (phiên tòa): 10 + mắt*10 + miệng — mắt 0 thường/1 trợn/2 giận/3 nheo · miệng 0 khép/1 hé/2 há to.
 *  expr(o): biểu cảm liên tục, chỉ có tác dụng khi đang ở mode 0 (hoặc ≥10 không áp dụng). Kính râm (nếu có) tự tháo khi biểu cảm mạnh.
 */
function buildFaceFx(neck: THREE.Object3D, skin: number, shades: THREE.Object3D, hair: number, hasShades: boolean, eyes?: EyeLook, bare = false): HeadFace {
  const mk = (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 1 });
  const SK = mk(skin), DK = mk(0x1c1210), IN = mk(0x1b0505), TG = mk(0xb04458), WH = mk(0xf4f4f4), BR = mk(0x2a2018), HR = mk(hair);
  const LIP = mk(shade(skin, 0.34)), TEETH = mk(0xf2eee2), SWT = new THREE.MeshBasicMaterial({ color: 0xbfe4ff, transparent: true }), VEIN = mk(0xc23a3a);
  const part = (m: THREE.Material, w: number, h: number, x: number, y: number, dz = 0, rz = 0) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, h * 0.78, 0.5), m); b.position.set(x, y, surfZ(x, y) + 0.12 + dz); b.rotation.z = rz; b.visible = false; neck.add(b); return b;
  };
  const place = (b: THREE.Mesh, x: number, y: number, dz: number) => { b.position.set(x, y, surfZ(x, y) + 0.12 + dz); };
  /* MIỆNG: các mảnh DẸT (dày 0,06) dán sát mặt đầu (không còn hộp dày 0,5 nhô ra thành khối lồi): khoang miệng tối nằm phẳng trong mặt, răng + lưỡi chỉ nổi hơn một chút trên nền khoang tối
   * nên nhìn như miệng LÕM vào; polygonOffset thay cho việc đẩy ra xa để các lớp chồng nhau không bị nhấp nháy z-fight. */
  const fm = (c: number, off: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 1, polygonOffset: true, polygonOffsetFactor: off, polygonOffsetUnits: off });
  const mLIP = fm(shade(skin, 0.34), -3), mIN = fm(0x1b0505, -3), mDK = fm(0x1c1210, -3), mTG = fm(0xb04458, -5), mTEETH = fm(0xf2eee2, -4);
  const mpart = (m: THREE.Material, w: number, h: number, x: number, y: number, lift = 0) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, h * 0.78, 0.06), m); b.position.set(x, y, surfZ(x, y) + 0.05 + lift); b.visible = false; neck.add(b); return b;
  };
  const placeM = (b: THREE.Mesh, x: number, y: number, lift = 0) => { b.position.set(x, y, surfZ(x, y) + 0.05 + lift); };
  const ex = [-1.6, 1.6], EY = HEAD.cy - 0.35;
  const lid = ex.map((x) => part(SK, 2.3, 1.5, x, EY, 0.1)), lash = ex.map((x) => part(DK, 2.1, 0.4, x, EY - 0.4, 0.3));
  const xe = ex.flatMap((x) => [part(DK, 2.7, 0.5, x, EY, 0.35, Math.PI / 4), part(DK, 2.7, 0.5, x, EY, 0.36, -Math.PI / 4)]);
  const wide = ex.map((x) => part(WH, 2.4, 2.3, x, EY + 0.2, 0.15)), pup = ex.map((x) => part(DK, 0.9, 0.9, x, EY + 0.2, 0.3)), brow = ex.flatMap((x, k) => [part(BR, 2.6, 0.55, x, EY + 2.1, 0.2, (k ? -1 : 1) * 0.18)]);
  const mSm = mpart(mDK, 2.0, 0.7, 0, 1.35), mO = mpart(mIN, 2.0, 2.2, 0, 1.15, 0.01), mBig = mpart(mIN, 2.8, 3.0, 0, 1.0, 0.01), tongueOld = mpart(mTG, 1.4, 1.1, 0, 0.35, 0.03);
  // mắt thường (khi không đeo kính râm): tròng trắng + con ngươi + lông mày màu tóc — cũng là mắt do expr() điều khiển
  const eyeW = ex.map((x) => part(WH, 1.55, 2.0, x, EY, 0.12)), eyeP = ex.map((x) => part(DK, 1.0, 1.5, x, EY - 0.05, 0.28)), brow0 = ex.map((x, k) => part(HR, 2.7, 0.62, x, EY + 1.75, 0.2, (k ? -1 : 1) * 0.08));
  // MẮT ANIME của vật phẩm (slot eyes): thay hẳn tròng trắng + con ngươi hộp ở trên; chớp / trợn / liếc vẫn do expr() điều khiển
  let eyeRig: EyeRig | null = null; if (eyes) { try { eyeRig = buildEyeRig(neck, eyes, ex, EY, surfZ); } catch (err) { console.error("[eyes] lỗi dựng mắt:", err); } }
  const sweatM = [0, 1, 2].map((k) => part(SWT, 0.7, 1.3, 3.0 - k * 0.1, EY + 2, 0.3)), tearM = part(SWT, 0.7, 1.1, -1.6, EY - 1.2, 0.35), veinM = [part(VEIN, 1.5, 0.45, -2.5, EY + 2.5, 0.35, Math.PI / 4), part(VEIN, 1.5, 0.45, -2.5, EY + 2.5, 0.36, -Math.PI / 4)];

  /* ── miệng động: 21 cột hẹp chồng nhau (nét cong mịn) ── */
  /* MIỆNG: MỘT mảnh lưới ôm mặt đầu (như mắt anime) dán ảnh VẼ BẰNG CANVAS mỗi khi thông số đổi — đường môi cong mịn thay cho dải hộp:
   *  ngậm = nét cong thon hai đầu · mở = khoang miệng hình thấu kính (hai khoé khép lại), hàm răng trên liền một dải + khe răng mờ, hàm răng dưới khi há to, lưỡi hồng, viền môi hồng. */
  const CLOSED_W = 1.75, BASE_Y = 1.5, MW = 4.6, MH = 2.8, MCY = BASE_Y - 0.55, CWP = 360, CHP = Math.round((360 * MH) / MW), PXU = CWP / MW;
  const mcv = document.createElement("canvas"); mcv.width = CWP; mcv.height = CHP; const mctx = mcv.getContext("2d")!;
  const mtex = new THREE.CanvasTexture(mcv); mtex.colorSpace = THREE.SRGBColorSpace; mtex.anisotropy = 4;
  const mmat = new THREE.MeshStandardMaterial({ map: mtex, transparent: true, depthWrite: false, roughness: 0.6, metalness: 0, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: mtex, emissiveIntensity: 0.22, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const mouthMesh = (() => {
    const N = 18, pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const u = i / N, v = j / N, lx = (u - 0.5) * MW, ly = (0.5 - v) * MH; pos.push(lx, ly, surfZ(lx, MCY + ly) + 0.06); uv.push(u, 1 - v); }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a2 = j * (N + 1) + i, b2 = a2 + 1, c2 = a2 + N + 1, d2 = c2 + 1; idx.push(a2, c2, b2, b2, c2, d2); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mmat); m.position.set(0, MCY, 0); m.renderOrder = 9; m.frustumCulled = false; m.visible = false; neck.add(m); return m;
  })();
  const mouthParts: THREE.Object3D[] = [mouthMesh];
  const hex = (c: number) => "#" + (c & 0xffffff).toString(16).padStart(6, "0");
  const LIPC = hex(shade(skin, 0.5)), ROSE = "rgba(168,70,84,0.95)";
  let mKey = "";
  const mouth = (open: number, w: number, curve: number, skew: number, teeth: number) => {
    const op = Math.max(0, Math.min(1, open)), isOpen = op > 0.08, half = Math.min(3.3, Math.max(0.8, w)) / 2;
    const key = [op, half, curve, skew, teeth].map((v) => Math.round(v * 60)).join(",");
    mouthMesh.visible = true; if (key === mKey) return; mKey = key;
    const X = (x: number) => CWP / 2 + x * PXU, Y = (y: number) => CHP / 2 - (y - MCY) * PXU;
    const U = (x: number) => { const u = x / 1.6; return BASE_Y + curve * (isOpen ? 0.3 : 0.5) * u * u + skew * 0.3 * u + (isOpen ? 0.12 : 0); };   // đường môi trên
    const th = 0.3 + op * 1.15, H = (x: number) => (isOpen ? th * Math.pow(Math.max(0, 1 - (x / half) * (x / half)), 0.62) * (1 + 0.12 * Math.max(0, curve) * (1 - Math.abs(x) / half)) : 0);   // độ mở theo x: khép nhọn ở hai khoé
    const SN = 28, xs = Array.from({ length: SN + 1 }, (_, i) => -half + (2 * half * i) / SN);
    const c = mctx; c.clearRect(0, 0, CWP, CHP); c.lineCap = "round"; c.lineJoin = "round";
    if (!isOpen) {   // ngậm miệng: nét cong thon dần ở hai đầu + chấm khoé miệng khi cười
      c.strokeStyle = LIPC;
      for (let i = 0; i < SN; i++) { const t = (i + 0.5) / SN; c.lineWidth = (0.045 + 0.075 * Math.sin(Math.PI * t)) * PXU; c.beginPath(); c.moveTo(X(xs[i]), Y(U(xs[i]))); c.lineTo(X(xs[i + 1]), Y(U(xs[i + 1]))); c.stroke(); }
      if (curve > 0.35) { c.lineWidth = 0.05 * PXU; for (const sx of [-1, 1]) { const x = sx * (half + 0.02); c.beginPath(); c.arc(X(x) + sx * 0.05 * PXU, Y(U(x)) - 0.08 * PXU, 0.12 * PXU, sx > 0 ? -0.2 : Math.PI + 0.2 - 1.2, sx > 0 ? 1.0 : Math.PI + 0.2); c.stroke(); } }
      mtex.needsUpdate = true; return;
    }
    const path = () => { c.beginPath(); xs.forEach((x, i) => (i ? c.lineTo(X(x), Y(U(x))) : c.moveTo(X(x), Y(U(x))))); for (let i = SN; i >= 0; i--) c.lineTo(X(xs[i]), Y(U(xs[i]) - H(xs[i]))); c.closePath(); };
    // khoang miệng
    path(); const gr = c.createLinearGradient(0, Y(BASE_Y + 0.2), 0, Y(BASE_Y - th)); gr.addColorStop(0, "#3a0a14"); gr.addColorStop(1, "#7c1f33"); c.fillStyle = gr; c.fill();
    c.save(); path(); c.clip();
    // lưỡi (hồng, có vệt sáng) — thấy khi há vừa trở lên
    if (op > 0.3) { const tc = U(0) - H(0) + th * 0.2, rx = half * 0.55, ry = th * 0.4; const tg = c.createRadialGradient(X(skew * 0.1), Y(tc + ry * 0.25), 0, X(skew * 0.1), Y(tc), rx * PXU); tg.addColorStop(0, "#f08aa0"); tg.addColorStop(1, "#d65a74"); c.fillStyle = tg; c.beginPath(); c.ellipse(X(skew * 0.1), Y(tc), rx * PXU, ry * PXU, 0, 0, Math.PI * 2); c.fill(); c.strokeStyle = "rgba(255,200,215,0.55)"; c.lineWidth = 0.05 * PXU; c.beginPath(); c.moveTo(X(skew * 0.1), Y(tc + ry * 0.8)); c.lineTo(X(skew * 0.1), Y(tc + ry * 0.1)); c.stroke(); }
    // hàm răng trên: một dải trắng liền theo đường môi + khe răng mờ
    if (teeth > 0.5 || op > 0.25) {
      const tt = Math.min(0.44, Math.max(0.2, th * 0.5)); c.beginPath(); xs.forEach((x, i) => (i ? c.lineTo(X(x), Y(U(x))) : c.moveTo(X(x), Y(U(x))))); for (let i = SN; i >= 0; i--) c.lineTo(X(xs[i]), Y(U(xs[i]) - Math.min(tt * (0.75 + 0.25 * Math.cos((xs[i] / half) * 1.4)), H(xs[i]) * 0.95)));
      c.closePath(); const wg = c.createLinearGradient(0, Y(BASE_Y + 0.2), 0, Y(BASE_Y - tt)); wg.addColorStop(0, "#ffffff"); wg.addColorStop(1, "#e9e6ee"); c.fillStyle = wg; c.fill();
      c.strokeStyle = "rgba(150,140,155,0.4)"; c.lineWidth = 0.025 * PXU; for (let k = -3; k <= 3; k++) { if (!k) continue; const x = (k * half) / 3.4; c.beginPath(); c.moveTo(X(x), Y(U(x))); c.lineTo(X(x), Y(U(x) - Math.min(tt, H(x) * 0.95))); c.stroke(); }
    }
    // hàm răng dưới khi há to
    if (op > 0.65) { const tb = 0.2; c.beginPath(); for (let i = 0; i <= SN; i++) { const x = xs[i] * 0.78, yy = U(xs[i]) - H(xs[i]); (i ? c.lineTo(X(x), Y(yy + tb * Math.min(1, H(xs[i]) * 3))) : c.moveTo(X(x), Y(yy + tb * Math.min(1, H(xs[i]) * 3)))); } for (let i = SN; i >= 0; i--) c.lineTo(X(xs[i] * 0.78), Y(U(xs[i]) - H(xs[i]) - 0.05)); c.closePath(); c.fillStyle = "#f4f2f6"; c.fill(); }
    c.restore();
    // viền môi: hồng sẫm, dày hơn ở môi dưới
    c.strokeStyle = ROSE; c.lineWidth = 0.055 * PXU; path(); c.stroke();
    c.strokeStyle = "rgba(214,120,132,0.55)"; c.lineWidth = 0.05 * PXU; c.beginPath(); for (let i = 0; i <= SN; i++) { const x = xs[i] * 0.92, yy = U(xs[i]) - H(xs[i]) - 0.06; (i ? c.lineTo(X(x), Y(yy)) : c.moveTo(X(x), Y(yy))); } c.stroke();
    mtex.needsUpdate = true;
  };
  const hideAll = () => { for (const p of [...lid, ...lash, ...xe, ...wide, ...pup, ...brow, mSm, mO, mBig, tongueOld, ...eyeW, ...eyeP, ...brow0, ...sweatM, tearM, ...veinM, ...mouthParts]) p.visible = false; eyeRig?.hide(); };
  const on = (a: THREE.Object3D[]) => a.forEach((p) => (p.visible = true));

  /* ── biểu cảm liên tục ── */
  const expr0: ExprOpt = {};
  const applyExpr = (o: ExprOpt) => {
    const eo = Math.max(0.06, Math.min(1.5, o.eo ?? 1)), t = o.t ?? 0, ba = o.ba ?? 0, pu = o.pupil ?? 1;
    const strong = eo > 1.15 || ba > 0.35 || ba < -0.35 || (o.sweat ?? 0) > 0.5 || (o.vein ?? 0) > 0.5 || (o.tear ?? 0) > 0.5;
    const eyesOn = !hasShades || strong; shades.visible = hasShades && !strong;
    for (let k = 0; k < 2; k++) {
      const x = ex[k], opn = eo > 0.18, dy = eo < 1 ? -(1 - eo) * 0.45 : 0, lift = (k ? o.br : o.bl) ?? 0;
      const own = !!eyeRig; eyeW[k].visible = !own && eyesOn && opn; eyeP[k].visible = !own && eyesOn && opn; lash[k].visible = !own && eyesOn && !opn;
      eyeW[k].scale.set(1, Math.min(1.4, eo), 1); place(eyeW[k], x, EY + dy, 0.12);
      eyeP[k].scale.set(pu, Math.min(1, eo * 1.1) * pu, 1); place(eyeP[k], x + (o.gx ?? 0) * 0.45, EY - 0.05 + dy + (o.gy ?? 0) * 0.3, 0.28);
      place(lash[k], x, EY - 0.3, 0.3);
      const b = brow0[k]; b.visible = eyesOn && !bare; place(b, x, EY + 1.75 + Math.min(0.7, Math.max(-0.3, (eo - 1) * 0.9)) + lift * 0.3, 0.2); b.rotation.z = (k ? -1 : 1) * (0.08 - ba * 0.45);
    }
    eyeRig?.apply(eyesOn, eo, o.gx ?? 0, o.gy ?? 0);
    if (!bare) mouth(o.open ?? 0, o.w ?? CLOSED_W, o.curve ?? 0.2, o.skew ?? 0, o.teeth ?? 0);   // bare: không vẽ miệng
    const sw = o.sweat ?? 0; sweatM.forEach((m, k) => { const v = sw > 0.12 + 0.3 * k; m.visible = v; if (!v) return; const f = (t * 0.55 + k * 0.37) % 1; place(m, 3.0 - k * 0.12 - f * 0.1, EY + 2.2 - f * 3.2, 0.3); SWT.opacity = 1; m.scale.y = 0.9 + 0.5 * f; });
    tearM.visible = (o.tear ?? 0) > 0.45; if (tearM.visible) { const f = (t * 0.5) % 1; place(tearM, -1.6, EY - 1.1 - f * 1.6, 0.35); }
    const vn = o.vein ?? 0; veinM.forEach((m) => { m.visible = vn > 0.5; m.scale.setScalar(0.8 + 0.2 * Math.sin(t * 14)); });
  };

  let cur = -1;
  const face = (mode: number) => {
    if (mode === cur) return; cur = mode; hideAll(); shades.visible = hasShades && mode === 0;
    if (mode === 0) applyExpr(expr0);
    else if (mode === 1) { on(lid); on(lash); mSm.visible = true; }
    else if (mode === 2) { on(lid); on(lash); mO.visible = true; }
    else if (mode === 3) { on(lid); on(xe); mO.visible = true; tongueOld.visible = true; }
    else if (mode === 4) { on(wide); on(pup); on(brow); mBig.visible = true; }
    else if (mode === 5) { on(lid); on(lash); mouth(0, CLOSED_W, -0.1, 0, 0); }
    else if (mode >= 10) {   // phiên tòa: 10 + mắt*10 + miệng
      const m = mode - 10, eyes = Math.floor(m / 10), mo = m % 10;
      applyExpr({ eo: [1, 1.45, 0.78, 0.45][eyes] ?? 1, ba: [0, -0.3, 0.6, 0.35][eyes] ?? 0, open: [0, 0.35, 0.95][mo] ?? 0, curve: [0.2, 0, -0.35][mo] ?? 0 });
      cur = mode;
    }
  };
  face(0);   // khởi tạo: mắt + miệng khép (trước đây đầu Roblox chưa có mắt cho tới lần đổi biểu cảm đầu tiên)
  const expr = (o: ExprOpt) => { if (cur !== 0) return; applyExpr(o); };
  return { face, expr };
}
