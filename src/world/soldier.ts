import * as THREE from "three";

/**
 * Người lính voxel kiểu Minecraft (chuyển từ character.js tham khảo sang three.js của game).
 * Kích thước tính bằng "điểm ảnh" PX như skin Minecraft: đầu 8x8x8 · thân 8x12x4 · tay 4x12x4 · chân 4x12x4 (cao 32 → ~1.8m).
 * Mỗi nước một quân phục riêng: hoa văn rằn ri, mũ, áo giáp, ba lô, găng, ghệt, cờ trên tay áo.
 * Muốn đổi người / đội hình: sửa mảng CH bên dưới, và SQUAD trong config.ts.
 */
import { PX, hb, vn, sm, lp, shade, camoFn, type Fn } from "./vxutil";
import { OUTFIT_MODELS } from "../items";
import { buildRobloxHead, type ExprOpt } from "./robloxHead";
import { SB, T, rbox } from "./smooth";
export { PX, shade };

/* ───── cờ trên tay áo ───── */
const FC: Record<string, number> = { R: 0xd02a2a, B: 0x1d56b8, W: 0xf4f4f4, Y: 0xffd23f, G: 0x1f9a4a, O: 0xff9933, K: 0x222222 };
const FLAG: Record<string, string[]> = {
  vn: ["RRRR", "RYYR", "RYYR", "RRRR"], us: ["BBRR", "BBWW", "RRRR", "WWWW"], ru: ["WWWW", "BBBB", "RRRR"], ng: ["GWWG", "GWWG", "GWWG"], bd: ["GGGG", "GRRG", "GGGG"],
  id: ["RRRR", "WWWW"], in: ["OOOO", "WBBW", "GGGG"], cn: ["RYRR", "RRRR", "RRRR"], ph: ["WBBB", "WYRR", "WRRR"], ua: ["BBBB", "YYYY"], kr: ["WWWW", "WRBW", "WWWW"],
};

/* ───── 11 người lính (k = mã) ───── */
export const CH: any[] = [
  { k: "vn", head: "roblox", skin: 0xf0c9a2, hair: 0x15110d, uni: { pal: [0x4c6633, 0x56703a], kind: "plain", seed: 11 }, hat: { kind: "pith", c: 0x62803e, brim: 0x4c6633, badge: "star" }, tabs: 0xd42a2a, boots: 0x2b2b26, belt: 0x3a2f1f, glove: null, vest: null, pack: null },
  { k: "us", head: "roblox", headSkin: 0xf0c98a, skin: 0xf2cdb0, hair: 0x4a3220, uni: { pal: [0x5a4a36, 0xa89874, 0x7b7d52, 0x4f5a34], kind: "blob", seed: 21 }, hat: { kind: "helmet", c: "uni", nvg: true }, vest: 0x8a7a58, pouch: 0x6e6044, pack: 0x6e6a48, glove: 0x2a2a2a, boots: 0x8a6f4a, belt: 0x5a4a32, knee: true },
  { k: "ru", head: "roblox", skin: 0xf3d0b8, hair: 0xb98f58, uni: { pal: [0x3b4a2c, 0x6c7a48, 0xb5a672, 0x5a4631], kind: "pix", seed: 31 }, hat: { kind: "ushanka", c: 0x8a868c, badge: "star" }, vest: 0x4a5236, pouch: 0x3a4128, pack: 0x4a5a3a, glove: 0x1f1f1f, boots: 0x2a2420, belt: 0x2f2a22 },
  { k: "ng", head: "roblox", skin: 0x5a3a28, hair: 0x0d0b0a, uni: { pal: [0x2f3b24, 0x55703a, 0x7a6238, 0xa89c6d], kind: "blob", seed: 41 }, hat: { kind: "beret", c: 0x2a4a2a, badge: 0xd9b13b }, boots: 0x2b2822, belt: 0x2a2a22, glove: null, vest: null, pack: null },
  { k: "bd", head: "roblox", skin: 0xa87048, hair: 0x100c0a, uni: { pal: [0x2a3d22, 0x4b6a36, 0x6a7a40, 0x3c3220], kind: "blob", seed: 51 }, hat: { kind: "cap", c: "uni", visor: 0x2a3a22, badge: 0xd02a2a }, boots: 0x1c1c1c, belt: 0x2a2a22, glove: null, vest: null, pack: null },
  { k: "id", head: "roblox", skin: 0xc08a58, hair: 0x0e0b09, uni: { pal: [0x1f2a17, 0x4a5a2e, 0x7a5a30, 0x9a8a58], kind: "blob", seed: 61 }, hat: { kind: "beret", c: 0xb01820, badge: 0xd9b13b }, vest: 0x2d3524, pouch: 0x20281a, glove: 0x1c1c1c, boots: 0x1c1c1c, belt: 0x2a2a22, pack: null },
  { k: "in", head: "roblox", skin: 0xb98258, hair: 0x0c0a09, uni: { pal: [0x3a3a28, 0x6a6a3a, 0x8a6a3c, 0x55603a], kind: "pix", seed: 71 }, hat: { kind: "beret", c: 0x7a1e2a, badge: 0xd9b13b }, boots: 0x2a2420, belt: 0x2f2a22, glove: null, vest: null, pack: null },
  { k: "cn", head: "roblox", skin: 0xf0c8a0, hair: 0x0d0b0a, uni: { pal: [0x2e3a22, 0x587036, 0x8a9a5a, 0xb2a47a, 0x3a2e1e], kind: "pix", seed: 81 }, hat: { kind: "helmet", c: "uni", badge: "star" }, vest: 0x4a5535, pouch: 0x3a4428, pack: 0x44502f, glove: 0x2a2a2a, boots: 0x1f1f1f, belt: 0x2f2a22 },
  { k: "ph", head: "roblox", skin: 0xc89868, hair: 0x120e0b, uni: { pal: [0x2c3c22, 0x4c6a3a, 0x7a8a50, 0x5a4a30], kind: "pix", seed: 91 }, hat: { kind: "boonie", c: "uni" }, boots: 0x3a3328, belt: 0x2f2a22, glove: null, vest: null, pack: null },
  { k: "ua", head: "roblox", skin: 0xf1cfb4, hair: 0x6a4a2a, uni: { pal: [0x3d3a22, 0x6b6c3c, 0xa28f5c, 0x4a3a28], kind: "pix", seed: 101 }, hat: { kind: "helmet", c: "uni", badge: "ua" }, vest: 0x6a5a3c, pouch: 0x54482e, pack: 0x5a5030, glove: 0x2a2a2a, boots: 0x6b5a3c, belt: 0x4a3f2a, knee: true },
  { k: "kr", head: "roblox", skin: 0xf0d0b4, hair: 0x0d0c0b, uni: { pal: [0x2a3326, 0x47573a, 0x7a7650, 0x1f1f1a], kind: "pix", seed: 111 }, hat: { kind: "cap", c: "uni", visor: 0x1f1f1a, badge: 0xd9b13b }, boots: 0x1a1a1a, belt: 0x1f1f1a, glove: null, vest: null, pack: null },
];
const baseDef = (k: string) => CH.find((c) => c.k === k) ?? CH[0];
/** Khoá cho phép ghi đè từ vật phẩm ngoại hình (khớp DEF_KEYS trong profile/catalog.ts). Khoá khác bị bỏ qua → vật phẩm không đổi được kích thước / hitbox. */
const OV_KEYS = ["uni", "vest", "pouch", "tabs", "boots", "belt", "knee", "hat", "gloveColor", "pack", "face", "eyes", "outfitItem"];
const NATION_KEYS = ["uni", "vest", "pouch", "tabs", "boots", "belt", "knee"];
/** Gộp định nghĩa gốc của 1 quốc gia với phần ghi đè từ hồ sơ: outfitNation (mượn nguyên bộ quân phục nước khác) rồi từng khoá riêng lẻ. */
export function mergeDef(base: any, ov: { def?: Record<string, unknown>; outfitNation?: string } | null | undefined) {
  if (!ov) return base;
  const d: any = { ...base };
  if (ov.outfitNation) { const n = baseDef(ov.outfitNation); for (const k of NATION_KEYS) d[k] = n[k]; }
  if (ov.def) for (const k of OV_KEYS) if (k in ov.def) d[k] = (ov.def as any)[k];
  return d;
}
/** Ngoại hình đang áp dụng theo MÃ QUỐC GIA (mỗi ván mỗi nước đúng 1 người — SQUAD là hoán vị của 11 nước), nên mọi cảnh (cutscene, họp, phiên tòa, tay góc thứ nhất) tự dùng đúng bộ đồ. */
export const LOOK: Record<string, { def?: Record<string, unknown>; outfitNation?: string }> = {};
const defCache = new Map<string, any>();
export function setLook(k: string, ov: { def?: Record<string, unknown>; outfitNation?: string } | null) { if (ov && (ov.outfitNation || Object.keys(ov.def ?? {}).length)) LOOK[k] = ov; else delete LOOK[k]; defCache.clear(); }
export function clearLooks() { for (const k of Object.keys(LOOK)) delete LOOK[k]; defCache.clear(); }
export const defOf = (k: string) => { const ov = LOOK[k]; if (!ov) return baseDef(k); let d = defCache.get(k); if (!d) { d = mergeDef(baseDef(k), ov); defCache.set(k, d); } return d; };
export const nativeDef = baseDef;

/* ───── "Hộp voxel": mỗi voxel 1 màu, chỉ sinh mặt ngoài, gộp thành 1 geometry (vertex color) ───── */
export class VB {
  private p: number[] = []; private n: number[] = []; private c: number[] = [];
  /** tâm (cx,cy,cz) · kích thước (w,h,d) tính bằng mét · color: số hoặc hàm (i,j,k,nx,ny,nz) → hex */
  box(cx: number, cy: number, cz: number, w: number, h: number, d: number, color: number | Fn, cell = PX) {
    const nx = Math.max(1, Math.round(w / cell)), ny = Math.max(1, Math.round(h / cell)), nz = Math.max(1, Math.round(d / cell));
    const sx = w / nx, sy = h / ny, sz = d / nz, x0 = cx - w / 2, y0 = cy - h / 2, z0 = cz - d / 2, col = new THREE.Color();
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) {
      const edge = i === 0 || j === 0 || k === 0 || i === nx - 1 || j === ny - 1 || k === nz - 1; if (!edge) continue;
      const hex = typeof color === "number" ? shade(color, 1 + (hb(i, j, k, 7) - 0.5) * 0.07) : color(i, j, k, nx, ny, nz);
      col.setHex(hex);
      const X = x0 + i * sx, Y = y0 + j * sy, Z = z0 + k * sz;
      if (i === nx - 1) this.quad([X + sx, Y, Z + sz], [X + sx, Y, Z], [X + sx, Y + sy, Z], [X + sx, Y + sy, Z + sz], [1, 0, 0], col);
      if (i === 0) this.quad([X, Y, Z], [X, Y, Z + sz], [X, Y + sy, Z + sz], [X, Y + sy, Z], [-1, 0, 0], col);
      if (j === ny - 1) this.quad([X, Y + sy, Z + sz], [X + sx, Y + sy, Z + sz], [X + sx, Y + sy, Z], [X, Y + sy, Z], [0, 1, 0], col);
      if (j === 0) this.quad([X, Y, Z], [X + sx, Y, Z], [X + sx, Y, Z + sz], [X, Y, Z + sz], [0, -1, 0], col);
      if (k === nz - 1) this.quad([X, Y, Z + sz], [X + sx, Y, Z + sz], [X + sx, Y + sy, Z + sz], [X, Y + sy, Z + sz], [0, 0, 1], col);
      if (k === 0) this.quad([X + sx, Y, Z], [X, Y, Z], [X, Y + sy, Z], [X + sx, Y + sy, Z], [0, 0, -1], col);
    }
  }
  private quad(a: number[], b: number[], c: number[], d: number[], nrm: number[], col: THREE.Color) {
    for (const v of [a, b, c, a, c, d]) { this.p.push(v[0], v[1], v[2]); this.n.push(nrm[0], nrm[1], nrm[2]); this.c.push(col.r, col.g, col.b); }
  }
  mesh(mat: THREE.Material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = false; return m;
  }
}
/** Khối bo tròn mịn kiểu bàn tay Roblox (kích thước tính bằng PX, tâm (x,y,z), bo r) — một mesh dùng chung vật liệu của người lính. */
const SMB = (mat: THREE.Material, w: number, h: number, d: number, r: number, x: number, y: number, z: number, col: number) => { const m = new SB().add(rbox(w, h, d, r, 4), col, T(x, y, z)).mesh(mat); m.scale.setScalar(PX); return m; };
const B = (v: VB, x: number, y: number, z: number, w: number, h: number, d: number, col: number | Fn) => v.box(x * PX, y * PX, z * PX, w * PX, h * PX, d * PX, col);

/* ───── mũ ───── */
function addHat(v: VB, def: any, U: Fn) {
  const h = def.hat, c = h.c === "uni" ? U : h.c, RED = 0xd02a2a, YEL = 0xffd23f, pal1 = def.uni.pal[1];
  const baseCol = (f: number) => (typeof c === "function" ? shade(pal1, f) : shade(c as number, f));
  const badge = (x: number, y: number, z: number) => {
    if (h.badge === "star") B(v, x, y, z, 3, 3, 1, (i, j) => (i === 1 && j === 1 ? YEL : RED));
    else if (h.badge === "ua") B(v, x, y, z, 3, 3, 1, (_i, j) => (j >= 1 ? 0x1d56b8 : 0xffd23f));
    else if (h.badge) B(v, x, y, z, 2, 2, 1, h.badge);
  };
  switch (h.kind) {
    case "helmet": B(v, 0, 31, 0, 10, 4, 10, c); B(v, 0, 29.5, 0, 11, 1, 11, baseCol(0.7)); B(v, 0, 30, -5.5, 10, 3, 1, c); if (h.nvg) B(v, 0, 32, 5.5, 3, 2, 1, 0x1f1f1f); badge(0, 31, 5.5); break;
    case "pith": B(v, 0, 29.5, 0, 12, 1, 12, h.brim); B(v, 0, 31, 0, 9, 2, 9, c); B(v, 0, 32.5, 0, 7, 1, 7, c); B(v, 0, 30.5, 4.5, 9, 1, 1, baseCol(0.75)); badge(0, 31, 5); break;
    case "beret": B(v, 0, 30.5, 0, 10, 3, 10, c); B(v, 1, 32.5, 0, 9, 1, 9, c); B(v, 4.5, 29.5, 2, 2, 2, 5, c); badge(-2.5, 31, 5.5); break;
    case "cap": B(v, 0, 30.5, 0, 9, 3, 9, c); B(v, 0, 32.5, 0, 9, 1, 9, typeof c === "function" ? def.uni.pal[0] : shade(c as number, 0.85)); B(v, 0, 29.5, 6, 8, 1, 4, h.visor); badge(0, 31, 5); break;
    case "boonie": B(v, 0, 31.5, 0, 9, 3, 9, c); B(v, 0, 29.5, 0, 13, 1, 13, typeof c === "function" ? def.uni.pal[0] : shade(c as number, 0.8)); B(v, 0, 30.5, 4.5, 9, 1, 1, 0x2a2a22); break;
    case "item": B(v, 0, 31, 0, 10, 4, 10, c); break;   // bản voxel dự phòng: mũ riêng từng món chỉ có ở đầu Roblox (src/items/**)
    case "ushanka": B(v, 0, 31, 0, 10, 4, 10, c); B(v, -5, 27.5, 0, 2, 5, 6, shade(h.c, 0.85)); B(v, 5, 27.5, 0, 2, 5, 6, shade(h.c, 0.85)); B(v, 0, 29.5, -5.5, 10, 3, 1, shade(h.c, 0.85)); badge(0, 31, 5.5); break;
  }
}


/**
 * Biểu cảm mặt (đè lên mặt voxel 8x8, mặt nhìn +z): các mảnh phủ mỏng ngay trước mặt, mặc định ẩn.
 * mode: 0 bình thường · 1 ĐAU (bị trúng đạn: nhắm tịt mắt, nhếch miệng) · 2 CHẾT: nhắm mắt + há hốc miệng · 3 CHẾT: mắt chữ X + há miệng lè lưỡi ·
 *       4 CHẾT: trợn trừng mắt + há miệng to kinh hoàng · 5 NGẤT: nhắm mắt, miệng khép.
 */
function buildFaceFx(neck: THREE.Group, skin: number): (mode: number) => void {
  const z0 = 4 * PX + 0.0012, mk = (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 1 });
  const SK = mk(skin), DK = mk(0x1c1210), IN = mk(0x1b0505), TG = mk(0xb04458), WH = mk(0xf4f4f4), BR = mk(0x2a2018);
  const part = (m: THREE.Material, w: number, h: number, x: number, y: number, dz = 0, rz = 0) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w * PX, h * PX, 0.5 * PX), m); b.position.set(x * PX, y * PX, z0 + dz * PX); b.rotation.z = rz; b.visible = false; neck.add(b); return b;
  };
  const ex = [-2, 2], EY = 3.5;
  const lid = ex.map((x) => part(SK, 2.5, 1.6, x, EY, 0.1)), lash = ex.map((x) => part(DK, 2.3, 0.4, x, EY - 0.4, 0.3));                   // mí khép + đường mi
  const xe = ex.flatMap((x) => [part(DK, 2.9, 0.5, x, EY, 0.35, Math.PI / 4), part(DK, 2.9, 0.5, x, EY, 0.36, -Math.PI / 4)]);              // mắt chữ X (cover bằng mí da)
  const wide = ex.map((x) => part(WH, 2.6, 2.4, x, EY + 0.2, 0.15)), pup = ex.map((x) => part(DK, 0.9, 0.9, x, EY + 0.2, 0.3)), brow = ex.flatMap((x, k) => [part(BR, 2.8, 0.55, x, 5.7, 0.2, (k ? -1 : 1) * 0.18)]);   // trợn mắt + chân mày vểnh
  const mSm = part(DK, 2.2, 0.8, 0, 1.4, 0.1), mO = part(IN, 2.4, 3.0, 0, 1.2, 0.2), mBig = part(IN, 3.4, 4.2, 0, 0.9, 0.2), tongue = part(TG, 1.6, 1.4, 0, -0.1, 0.45);
  const all = [...lid, ...lash, ...xe, ...wide, ...pup, ...brow, mSm, mO, mBig, tongue];
  let cur = -1;
  return (mode: number) => {
    if (mode === cur) return; cur = mode;
    for (const p of all) p.visible = false;
    const on = (a: THREE.Object3D[]) => a.forEach((p) => (p.visible = true));
    if (mode === 1) { on(lid); on(lash); mSm.visible = true; }
    else if (mode === 2) { on(lid); on(lash); mO.visible = true; }
    else if (mode === 3) { on(lid); on(xe); mO.visible = true; tongue.visible = true; }
    else if (mode === 4) { on(wide); on(pup); on(brow); mBig.visible = true; }
    else if (mode === 5) { on(lid); on(lash); }
  };
}

const HEAD_LOGGED = new Set<string>();   // chỉ log 1 lần / nước để biết đầu Roblox đã dựng được
/** BA LÔ 3D dùng chung cho nhân vật VÀ ảnh item/phòng thay đồ: thân + nắp + 2 túi hông + 2 quai + đai ngang, theo màu `col`. Mặt +z (quai) áp vào lưng. Đơn vị px → đã nhân PX. */
export function buildPackMesh(col: number, mat: THREE.Material): THREE.Mesh {
  const M = new SB(), dark = shade(col, 0.55);
  M.add(rbox(7, 9, 3, 0.8, 3), col, T(0, 0, 0)); M.add(rbox(7.4, 3.2, 3.5, 0.8, 3), shade(col, 1.12), T(0, 3.4, 0.15));
  for (const s of [-1, 1]) { M.add(rbox(1.7, 4.4, 2.6, 0.6, 3), shade(col, 0.85), T(s * 4.3, -1.3, 0.1)); M.add(rbox(0.9, 8.4, 0.5, 0.2, 2), dark, T(s * 2.1, 0, 1.7)); }
  M.add(rbox(7.2, 0.9, 3.3, 0.3, 2), dark, T(0, -1.2, 0.05));
  const m = M.mesh(mat); m.scale.setScalar(PX); return m;
}

/** Dựng 1 người lính → { g, armL, armR, legL, legR }. Mặt nhìn +z, chân chạm y=0. `band` = màu băng tay nhận diện đồng đội. */
export function buildSoldier(def: any, mat: THREE.Material, band: number) {
  const g = new THREE.Group(), U = camoFn(def.uni.pal, def.uni.kind, def.uni.seed), sk = [def.skin, shade(def.skin, 0.94)], SKN = (i: number, j: number, k: number) => (((i + j + k) & 1) ? sk[0] : sk[1]);
  const mouth = shade(def.skin, 0.62), gl = def.glove, H = def.hair; let headRef!: THREE.Group, faceFx!: (mode: number) => void, exprFx: ((o: ExprOpt) => void) | undefined;
  const grp = (x: number, y: number) => { const q = new THREE.Group(); q.position.set(x * PX, y * PX, 0); g.add(q); return q; };
    const extraMats: THREE.Material[] = []; let shades: THREE.Object3D | undefined;
  let rh: ReturnType<typeof buildRobloxHead> | null = null;
  if (def.head === "roblox") { try { rh = buildRobloxHead(def, mat, U); if (!HEAD_LOGGED.has(def.k)) { HEAD_LOGGED.add(def.k); console.info("[roblox head] OK:", def.k); } } catch (err) { console.error("[roblox head] lỗi dựng đầu của", def.k, "→ dùng đầu voxel cũ:", err); } }
  if (rh) { // ĐẦU KIỂU ROBLOX (robloxHead.ts): đầu bo tròn + mũ + kính + tai nghe — gắn vào khớp cổ như đầu voxel
    g.add(rh.neck); headRef = rh.neck; faceFx = rh.face; exprFx = rh.expr; extraMats.push(...rh.mats); shades = rh.shades;
  } else { // đầu vuông 8x8x8: tóc, mắt, miệng + mũ
    const hv = new VB();
    hv.box(0, 28 * PX, 0, 8 * PX, 8 * PX, 8 * PX, (i, j, k) => {
      if (j === 7) return H;
      if (k === 7) {
        if (j === 3) { if (i === 1 || i === 6) return 0xffffff; if (i === 2 || i === 5) return 0x2a2018; }
        if (j === 4 && (i === 1 || i === 2 || i === 5 || i === 6)) return H;
        if (j === 1 && (i === 3 || i === 4)) return mouth;
        return j >= 5 ? H : SKN(i, j, k);
      }
      if (k === 0) return j >= 1 ? H : SKN(i, j, k);
      if (i === 0 || i === 7) return j >= 4 ? H : SKN(i, j, k);
      return SKN(i, j, k);
    });
    addHat(hv, { ...def, head: "square" }, U);
    const neck = new THREE.Group(); neck.position.set(0, 24 * PX, 0); const hm = hv.mesh(mat); hm.position.set(0, -24 * PX, 0); neck.add(hm); g.add(neck); headRef = neck; faceFx = buildFaceFx(neck, sk[0]);   // đầu gắn vào khớp CỔ để gật / ngẩng theo chuột
  }
  { // thân: áo + áo giáp + túi đạn + thắt lưng + phù hiệu cổ áo + ba lô
    const bv = new VB(), vest = def.vest, pc = def.pouch;
    bv.box(0, 18 * PX, 0, 8 * PX, 12 * PX, 4 * PX, (i, j, k, _nx, _ny, nz) => {
      const fr = k === nz - 1, bk = k === 0;
      if (j === 1) return def.belt;
      if (vest && (fr || bk) && j >= 2 && j <= 9 && i >= 1 && i <= 6) {
        if (fr && j >= 2 && j <= 4 && (i <= 2 || i >= 5)) return pc;
        if (fr && j === 4 && (i === 3 || i === 4)) return shade(vest, 0.8);
        return vest;
      }
      if (vest && j >= 10 && (i === 1 || i === 6) && (fr || bk)) return vest;
      if (def.tabs && fr && j >= 9 && (i === 1 || i === 2 || i === 5 || i === 6)) return def.tabs;
      return U(i, j, k, 0, 0, 0);
    });
    if (pc && vest) { B(bv, -2.5, 15.5, 2.5, 2, 3, 1, pc); B(bv, 2.5, 15.5, 2.5, 2, 3, 1, pc); }
    g.add(bv.mesh(mat));
    if (def.pack) { const pk = buildPackMesh(def.pack, mat); pk.position.set(0, 19 * PX, -3.2 * PX); g.add(pk); }   // cùng mô hình với item ba lô
  }
  const mkArm = (sx: number) => { // tay: cánh tay áo rằn ri + BÀN TAY (lòng bàn tay, 4 ngón, ngón cái — mỗi ngón gập được), băng màu đội, cờ ở mép ngoài tay áo
    const q = grp(sx * 6, 24), av = new VB(), skin = gl || def.skin;
    av.box(0, -2 * PX, 0, 4 * PX, 4 * PX, 4 * PX, (i, j, k) => U(i + (sx > 0 ? 4 : 0), j + 7, k, 0, 0, 0));   // cánh tay trên (bắp tay)
    B(av, 0, -1, 0, 4.5, 1.6, 4.5, band);
    const fl = FLAG[def.k];
    if (fl) { const rows = fl.length; B(av, sx * 2.7, -(1.3 + rows / 2), 0, 1.4, rows, 4.2, (_i, j, k) => { const c = sx > 0 ? 3 - k : k, r = rows - 1 - j; return FC[fl[r][c]]; }); }
    q.add(av.mesh(mat));
    const elbow = new THREE.Group(); elbow.position.set(0, -4 * PX, 0); q.add(elbow);                  // KHỚP CÙI CHỎ: gập quanh trục x
    const fv = new VB(); fv.box(0, -2.75 * PX, 0, 3.9 * PX, 5.5 * PX, 3.9 * PX, (i, j, k) => U(i + (sx > 0 ? 4 : 0), j + 3, k + 3, 0, 0, 0)); fv.box(0, 0, 0, 4.3 * PX, 0.9 * PX, 4.3 * PX, shade(def.uni.pal[0], 0.55)); fv.box(0, -5 * PX, 0, 4.3 * PX, 1.0 * PX, 4.3 * PX, 0xd8c690);   // cẳng tay dày bằng bắp tay + vòng bo cổ tay màu kem như ảnh mẫu
       // cẳng tay + vòng khuỷu + bo cổ tay áo
    const ep = new VB(); ep.box(0, 0.2 * PX, -1.9 * PX, 3.2 * PX, 2.2 * PX, 1.4 * PX, shade(def.uni.pal[0], 0.7)); elbow.add(fv.mesh(mat), ep.mesh(mat));   // mỏm cùi chỏ nhô ra sau
    const hand = new THREE.Group(); hand.position.set(0, -5.5 * PX, 0); hand.scale.setScalar(0.74); elbow.add(hand);
    // BÀN TAY GĂNG RIG XƯƠNG: lòng bàn tay bo mềm + 3 đốt riêng cho từng ngón.
    // Dùng THREE.Bone để các đốt ngón chuyển động độc lập; giữ API cũ cho gunpose.ts.
    const fingers: THREE.Object3D[] = [], inw = -sx;
    const gc: number | undefined = def.gloveColor;   // chỉ có khi người chơi đã trang bị găng (profile/catalog.ts) — mặc định giữ nguyên màu cũ
    const gloveMat = new THREE.MeshStandardMaterial({ color: gc ?? 0x343d2d, roughness: 0.9, metalness: 0.01 });
    const gloveDark = new THREE.MeshStandardMaterial({ color: gc !== undefined ? shade(gc, 0.55) : 0x1b211a, roughness: 0.92 });
    const glovePad = new THREE.MeshStandardMaterial({ color: gc !== undefined ? shade(gc, 1.25) : 0x4a5542, roughness: 0.86 });
    const gloveSeam = new THREE.MeshStandardMaterial({ color: gc !== undefined ? shade(gc, 1.6) : 0x707b62, roughness: 0.9 });
    const spherePart = (parent: THREE.Object3D, x: number, y: number, z: number, sx: number, sy: number, sz: number, material: THREE.Material) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), material);
      m.position.set(x * PX, y * PX, z * PX); m.scale.set(sx * PX, sy * PX, sz * PX);
      m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
    };
    const capsulePart = (parent: THREE.Object3D, radius: number, length: number, y: number, material: THREE.Material) => {
      const m = new THREE.Mesh(new THREE.CapsuleGeometry(radius * PX, length * PX, 4, 10), material);
      m.position.y = y * PX; m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
    };
    spherePart(hand, 0, -0.15, 0, 2.35, 0.82, 2.3, gloveDark);
    spherePart(hand, 0, -1.55, 0, 2.28, 1.65, 2.12, gloveMat);
    spherePart(hand, 0, -1.95, 0.05, 1.92, 0.72, 1.78, gloveDark);
    spherePart(hand, 0, -2.05, 0.12, 1.48, 0.24, 1.42, glovePad);
    spherePart(hand, 0, -0.58, 0, 2.32, 0.22, 2.28, glovePad);
    spherePart(hand, 0, -0.61, 0.05, 0.95, 0.12, 0.18, gloveSeam);
    const fingerZ = [1.58, 0.52, -0.52, -1.58];
    for (let f = 0; f < 4; f++) {
      const root = new THREE.Bone(); root.name = `finger_${f}_proximal`; root.position.set(0, -2.55 * PX, fingerZ[f] * PX);
      const middle = new THREE.Bone(); middle.name = `finger_${f}_middle`; middle.position.y = -1.05 * PX; root.add(middle);
      const distal = new THREE.Bone(); distal.name = `finger_${f}_distal`; distal.position.y = -0.82 * PX; middle.add(distal);
      capsulePart(root, f === 3 ? 0.43 : 0.47, 0.78, -0.47, gloveMat);
      spherePart(root, 0, -0.78, 0, 0.46, 0.24, 0.43, glovePad);
      capsulePart(middle, 0.40, 0.54, -0.30, gloveMat);
      spherePart(middle, 0, -0.55, 0, 0.39, 0.19, 0.38, glovePad);
      capsulePart(distal, 0.37, 0.38, -0.22, gloveMat);
      spherePart(distal, 0, -0.40, 0, 0.36, 0.18, 0.36, gloveDark);
      hand.add(root); fingers.push(root); root.userData.mid = middle; root.userData.tip = distal;
    }
    const th = new THREE.Bone(); th.name = 'thumb_proximal';
    th.position.set(inw * 1.72 * PX, -1.02 * PX, 1.92 * PX); th.rotation.z = -inw * 0.42;
    capsulePart(th, 0.48, 0.82, -0.40, gloveMat);
    spherePart(th, 0, -0.70, 0, 0.48, 0.22, 0.46, glovePad);
    const thumbTip = new THREE.Bone(); thumbTip.name = 'thumb_distal'; thumbTip.position.y = -0.86 * PX; th.add(thumbTip);
    capsulePart(thumbTip, 0.40, 0.50, -0.28, gloveMat);
    spherePart(thumbTip, 0, -0.48, 0, 0.38, 0.18, 0.38, gloveDark);
    hand.add(th); th.userData.tip = thumbTip;
    for (let f = 0; f < 4; f++) spherePart(hand, 0, -0.83, fingerZ[f], 0.48, 0.20, 0.43, glovePad);
    q.userData = { hand, fingers, thumb: th, elbow, inw }; return q;
  };
  const armL = mkArm(-1), armR = mkArm(1);
  const hip = new THREE.Group(); hip.position.set(0, 12 * PX, 0); g.add(hip);                             // KHỚP HÔNG: chậu + hai chân xoay quanh đây (xoay y / nghiêng z khi đi, ngồi, lăn)
  { const pv = new VB(); pv.box(0, -1.1 * PX, 0, 8.2 * PX, 2.6 * PX, 4.4 * PX, shade(def.uni.pal[0], 0.62)); pv.box(0, 0.5 * PX, 0, 8.4 * PX, 0.8 * PX, 4.6 * PX, def.belt); hip.add(pv.mesh(mat)); }
  const mkLeg = (sx: number) => { // chân: ĐÙI + KHỚP GỐI + CẲNG CHÂN (ghệt/giày), miếng gối; gập gối quanh `knee`
    const q = new THREE.Group(), tv = new VB(), kv = new VB(); q.position.set(sx * 2 * PX, 0, 0); hip.add(q);
    const hc = new VB(); hc.box(0, -0.2 * PX, 0, 4.5 * PX, 1.0 * PX, 4.5 * PX, shade(def.uni.pal[0], 0.5)); q.add(hc.mesh(mat));   // chỏm khớp hông
    tv.box(0, -3 * PX, 0, 4 * PX, 6 * PX, 4 * PX, (i, j, k) => U(i, j + 9, k + (sx > 0 ? 5 : 0), 0, 0, 0));
    q.add(tv.mesh(mat));
    const knee = new THREE.Group(); knee.position.set(0, -6 * PX, 0); q.add(knee);
    kv.box(0, -3 * PX, 0, 4 * PX, 6 * PX, 4 * PX, (i, j, k, _nx, _ny, nz) => {
      if (j <= 2) return def.boots;
      if (def.knee && k === nz - 1 && j >= 4 && i >= 1 && i <= 2) return shade(def.vest || 0x444444, 0.7);
      return U(i, j + 3, k + (sx > 0 ? 5 : 0), 0, 0, 0);
    });
    knee.add(kv.mesh(mat));
    const cap = new VB(); cap.box(0, 0, 1.2 * PX, 3.2 * PX, 2.2 * PX, 2.8 * PX, shade(def.vest || def.uni.pal[0], 0.7)); knee.add(cap.mesh(mat));   // xương bánh chè nhô ra phía trước
    const joint = new VB(); joint.box(0, 0, 0, 4.4 * PX, 1 * PX, 4.4 * PX, shade(def.uni.pal[0], 0.55)); knee.add(joint.mesh(mat));                    // vòng khớp gối
    q.userData.knee = knee; return q;
  };
  const legL = mkLeg(-1), legR = mkLeg(1);
  // ÁO GIÁP RIÊNG TỪNG MÓN: mỗi món là 1 tệp trong src/items/** (def.outfitItem = id món) — thêm khối voxel lên thân / vai / tay / chân
  const outfitModel = def.outfitItem ? OUTFIT_MODELS[def.outfitItem] : undefined;
  if (outfitModel) {
    const part = (parent: THREE.Object3D) => { const v = new VB(); return { box: (x: number, y: number, z: number, w: number, h: number, d: number, col: number | Fn) => B(v, x, y, z, w, h, d, col), done: () => { parent.add(v.mesh(mat)); } }; };
    outfitModel({ g, hip, armL, armR, legL, legR, def, part, shade });
  }
  return { g, armL, armR, legL, legR, hip, head: headRef, face: faceFx, expr: exprFx, extraMats, shades };
}
