import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { PX, shade, hb } from "./vxutil";
import { extrude, rrect } from "./smooth";

/**
 * THÂN – TAY – CHÂN MỊN cho người lính: khối bo tròn (pháp tuyến mượt), vải có nếp gấp + bóng đổ nướng sẵn vào màu đỉnh,
 * cùng quân phục chi tiết (cổ áo, nẹp cúc, túi có nắp, thắt lưng, áo giáp + túi đạn, giày có đế + dây).
 * Toạ độ tính bằng PX như soldier.ts; mỗi khúc xương gộp thành MỘT mesh dùng chung vật liệu của người lính (không tăng draw call).
 * Khung xương, kích thước khối và điểm xoay giữ nguyên bản voxel cũ → hoạt ảnh, súng, đồ trang bị vẫn khớp.
 */
export type Paint = (x: number, y: number, z: number) => number;

/** Độ mịn: khoảng cách lưới (PX) cho vải rằn ri. Điện thoại dùng lưới thưa hơn. */
const FINE = typeof navigator !== "undefined" && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) ? 0.95 : 0.65;

interface BoxOpt {
  r?: number;          // bán kính bo
  cell?: number;       // bước lưới
  taper?: number;      // tỉ lệ x/z ở đáy so với đỉnh
  wrinkle?: number;    // độ sâu nếp vải
  folds?: number[];    // các độ cao (cục bộ) có nếp gấp
  flat?: boolean;      // màu theo từng tam giác (hoa văn pixel sắc nét)
  ao?: number;         // độ tối dần xuống đáy khối
  grid?: [number, number, number];   // chia đúng theo ô voxel (cho hoa văn của đồ trong shop)
}

function samples(a: number, r: number, cell: number, cells?: number) {
  const inner = a - r, out: number[] = [], N = r > 0.8 ? 3 : r > 0.38 ? 2 : r > 0.06 ? 1 : 0;   // mảnh nhỏ bo ít đoạn, mảnh tí hon để vuông cho nhẹ
  for (let i = N; i >= 1; i--) out.push(-inner - r * Math.tan((i / N) * Math.PI / 4));
  if (cells) {                                                  // thêm đúng các vạch chia ô voxel
    if (N) out.push(-inner, inner); else out.push(-a, a);
    for (let i = 1; i < cells; i++) out.push(-a + (2 * a * i) / cells);
    for (let i = 1; i <= N; i++) out.push(inner + r * Math.tan((i / N) * Math.PI / 4));
    return out.sort((p, q) => p - q).filter((v, i, l) => !i || v - l[i - 1] > 1e-4);
  }
  const n = Math.max(1, Math.ceil((2 * inner) / cell));
  for (let i = 0; i <= n; i++) out.push(-inner + (2 * inner * i) / n);
  if (!N) { out[0] = -a; out[out.length - 1] = a; }
  for (let i = 1; i <= N; i++) out.push(inner + r * Math.tan((i / N) * Math.PI / 4));
  return out;
}

export class Cloth {
  private gs: THREE.BufferGeometry[] = [];
  get parts(): readonly THREE.BufferGeometry[] { return this.gs; }
  /** Khối bo tròn tâm (cx,cy,cz), kích thước (w,h,d). `col` là số hex hoặc hàm theo vị trí trong hệ khúc xương. `rot` = xoay (rad). */
  box(cx: number, cy: number, cz: number, w: number, h: number, d: number, col: number | Paint, o: BoxOpt = {}, rot?: [number, number, number]) {
    const hx = w / 2, hy = h / 2, hz = d / 2, r = Math.max(0.02, Math.min(o.r ?? Math.min(w, h, d) * 0.3, hx - 0.01, hy - 0.01, hz - 0.01));
    const cell = o.cell ?? (typeof col === "number" && !o.wrinkle ? 8 : FINE);
    const S = [hx, hy, hz].map((a, i) => samples(a, r, cell, o.grid?.[i])), half = [hx, hy, hz];
    const m = new THREE.Matrix4().compose(new THREE.Vector3(cx, cy, cz), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot ?? [0, 0, 0]))), new THREE.Vector3(1, 1, 1));
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    const pos: number[] = [], nor: number[] = [], clr: number[] = [], C = new THREE.Color();
    const V = new THREE.Vector3(), N = new THREE.Vector3();
    const vert = (p: number[]) => {
      const inner = p.map((v, a) => Math.max(-(half[a] - r), Math.min(half[a] - r, v)));
      N.set(p[0] - inner[0], p[1] - inner[1], p[2] - inner[2]).normalize();
      V.set(inner[0] + N.x * r, inner[1] + N.y * r, inner[2] + N.z * r);
      const k = (V.y + hy) / h, sc = o.taper !== undefined ? o.taper + (1 - o.taper) * k : 1; V.x *= sc; V.z *= sc;
      let fold = 0;
      if (o.wrinkle && o.folds) {
        for (const f of o.folds) {
          const dy = V.y - f - 0.22 * Math.sin(V.x * 1.7 + V.z * 1.3 + f * 5);
          fold += Math.exp(-dy * dy * 5) * Math.sin(dy * 6.5);
        }
        const amp = fold * o.wrinkle * (1 - Math.abs(N.y)); V.x += N.x * amp; V.z += N.z * amp;
        N.y -= fold * o.wrinkle * 2.2; N.normalize();
      }
      const ao = 1 - (o.ao ?? 0.12) * (1 - k) * (1 - k) + 0.05 * Math.max(0, N.y) - 0.06 * Math.max(0, -N.y) + fold * 0.05;
      V.applyMatrix4(m); N.applyMatrix3(nm).normalize();
      return { p: [V.x, V.y, V.z], n: [N.x, N.y, N.z], ao };
    };
    for (let axis = 0; axis < 3; axis++) for (const side of [-1, 1]) {
      const u = (axis + 1) % 3, v = (axis + 2) % 3, U = S[u], W = S[v];
      const grid = U.map((a) => W.map((b) => { const p = [0, 0, 0]; p[axis] = side * half[axis]; p[u] = a; p[v] = b; return vert(p); }));
      for (let i = 0; i < U.length - 1; i++) for (let j = 0; j < W.length - 1; j++) {
        const a = grid[i][j], b = grid[i + 1][j], c = grid[i + 1][j + 1], e = grid[i][j + 1];
        const cellMid = [0, 1, 2].map((q) => (a.p[q] + b.p[q] + c.p[q] + e.p[q]) / 4);
        for (const tri of side > 0 ? [[a, b, c], [a, c, e]] : [[a, c, b], [a, e, c]]) {
          for (const t of tri) {
            const at = o.flat ? cellMid : t.p;
            const hex = typeof col === "number" ? col : col(at[0], at[1], at[2]);
            const grain = 1 + 0.05 * (hb(Math.floor(at[0] * 3), Math.floor(at[1] * 3), Math.floor(at[2] * 3), 17) - 0.5);
            C.setHex(shade(hex, t.ao * grain));
            pos.push(...t.p); nor.push(...t.n); clr.push(C.r, C.g, C.b);
          }
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(clr, 3));
    this.gs.push(g); return this;
  }
  /** Khối của đồ trong shop (src/items): cùng quy ước màu theo ô voxel 1 PX như VB cũ, nhưng cạnh được bo mịn. */
  voxel(cx: number, cy: number, cz: number, w: number, h: number, d: number, col: number | ((i: number, j: number, k: number, nx: number, ny: number, nz: number) => number)) {
    const r = Math.min(0.32, Math.min(w, h, d) * 0.3);
    if (typeof col === "number") return this.box(cx, cy, cz, w, h, d, col, { r, ao: 0.1 });
    const size = [w, h, d], mid = [cx, cy, cz], n = size.map((s) => Math.max(1, Math.round(s)));
    const idx = (v: number, a: number) => Math.max(0, Math.min(n[a] - 1, Math.floor(((v - mid[a] + size[a] / 2) / size[a]) * n[a])));
    return this.box(cx, cy, cz, w, h, d, (x, y, z) => col(idx(x, 0), idx(y, 1), idx(z, 2), n[0], n[1], n[2]), { r, ao: 0.1, flat: true, cell: 8, grid: n as [number, number, number] });
  }
  /** Vòng đai quanh ống tay (trục y): tiết diện vuông bo tròn bán kính r, cao h. */
  band(cy: number, w: number, h: number, r: number, col: number) {
    const e = Math.min(0.1, h * 0.3), g = extrude(rrect(w - 2 * e, w - 2 * e, r), h, e).rotateX(Math.PI / 2).translate(0, cy, 0);
    const out = g.index ? g.toNonIndexed() : g; out.deleteAttribute("uv");
    const C = new THREE.Color(col), a = new Float32Array(out.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) a.set([C.r, C.g, C.b], i);
    out.setAttribute("color", new THREE.BufferAttribute(a, 3)); this.gs.push(out); return this;
  }
  /** Cúc áo / đinh tán: đĩa tròn nhỏ quay mặt về +z (hoặc −z khi back). */
  button(x: number, y: number, z: number, rad: number, col: number) {
    return this.box(x, y, z, rad * 2, rad * 2, rad * 1.1, col, { r: rad * 0.55, cell: 8, ao: 0 });
  }
  get empty() { return this.gs.length === 0; }
  mesh(mat: THREE.Material) {
    const g = mergeGeometries(this.gs, false)!; for (const q of this.gs) q.dispose();
    const m = new THREE.Mesh(g, mat); m.castShadow = true; m.scale.setScalar(PX); return m;
  }
}

/* ═════════ QUÂN PHỤC ═════════ */
export interface Kit {
  def: any;
  cam: Paint;            // hoa văn rằn ri theo toạ độ thân (PX)
  pix: boolean;          // hoa văn ô vuông → tô theo tam giác
  band: number;          // màu nhận diện đồng đội
  plainBody: boolean;    // true khi có áo giáp riêng (src/items) → bỏ chi tiết nhô ra để không đâm xuyên
}
const METAL = 0xc9a44c, DARK = 0x17181a;
const at = (k: Kit, ox: number, oy: number, oz: number, f = 1): Paint => (x, y, z) => shade(k.cam(x + ox, y + oy, z + oz), f);

/** Thân: gốc toạ độ = gốc người (chân y = 0), thân chiếm y 12…24. */
export function torsoMesh(k: Kit, mat: THREE.Material) {
  const { def } = k, c = new Cloth(), base = def.uni.pal[0], trim = shade(base, 0.68), vest = k.plainBody ? null : def.vest, pc = def.pouch ?? shade(def.vest || base, 0.8);
  const cloth = (f: number) => at(k, 0, 0, 0, f);
  c.box(0, 18.1, 0, 8.15, 12, 4.25, cloth(1), { r: 1.15, taper: 0.93, wrinkle: 0.09, folds: [14.6, 15.8], flat: k.pix });
  // cổ + cổ áo bẻ
  c.box(0, 24.1, -0.1, 3, 1.2, 2.6, def.skin, { r: 0.55 });
  c.box(0, 23.95, -1.5, 4.4, 0.75, 0.85, cloth(0.85), { r: 0.3 });
  for (const s of [-1, 1]) {
    c.box(s * 1.75, 23.85, -0.2, 0.85, 0.7, 3.1, cloth(0.85), { r: 0.3 });
    c.box(s * 1.3, 23.0, 2.12, 1.9, 1.05, 0.45, cloth(1.14), { r: 0.2 }, [-0.12, 0, s * 0.55]);
    if (def.tabs && !vest) {                                     // phù hiệu cổ áo (vd. ve áo đỏ)
      c.box(s * 1.38, 22.98, 2.38, 1.25, 0.62, 0.22, def.tabs, { r: 0.1 }, [-0.12, 0, s * 0.55]);
      c.button(s * 1.38, 22.98, 2.52, 0.16, METAL);
    }
  }
  if (!vest) {
    c.box(0, 18.2, 2.1, 0.85, 9, 0.22, cloth(0.9), { r: 0.1 });                                   // nẹp áo
    for (let i = 0; i < 5; i++) c.button(0, 21.9 - i * 1.75, 2.3, 0.24, i < 5 ? shade(METAL, 0.95) : trim);
  }
  if (!vest && !k.plainBody) {
    for (const s of [-1, 1]) {                                   // túi ngực có nắp
      c.box(s * 2.2, 19.9, 2.12, 2.4, 2.3, 0.34, cloth(0.93), { r: 0.16 });
      c.box(s * 2.2, 19.95, 2.3, 0.34, 2.1, 0.14, cloth(0.78), { r: 0.06 });
      c.box(s * 2.2, 21.15, 2.24, 2.65, 0.85, 0.45, cloth(1.08), { r: 0.2 });
      c.button(s * 2.2, 20.98, 2.52, 0.18, shade(METAL, 0.85));
      c.box(s * 2.3, 16, 2.0, 2.5, 1.9, 0.34, cloth(0.92), { r: 0.16 });
      c.box(s * 2.3, 17.0, 2.1, 2.7, 0.65, 0.4, cloth(1.06), { r: 0.18 });
    }
    const rib = [0xd02a2a, 0xffd23f, 0x2f7d46, 0x2a63b8];          // cuống huân chương
    for (let i = 0; i < 4; i++) c.box(1.45 + i * 0.5, 21.92, 2.2, 0.5, 0.5, 0.2, rib[i], { r: 0.04 });
    c.box(-2.2, 21.92, 2.2, 1.9, 0.45, 0.2, 0xd8d3bd, { r: 0.08 });                               // bảng tên
  }
  if (!vest && !k.plainBody) {                                   // lưng áo: đường cầu vai + sống lưng
    c.box(0, 21.5, -2.08, 6.4, 0.3, 0.2, cloth(0.78), { r: 0.08 });
    c.box(0, 17.8, -2.04, 0.26, 7, 0.18, cloth(0.8), { r: 0.08 });
  }
  // thắt lưng + khoá
  c.box(0, 13.35, 0, 7.95, 1.25, 4.35, def.belt, { r: 0.4 });
  c.box(0, 13.35, 2.2, 1.75, 1.45, 0.34, METAL, { r: 0.18 });
  c.box(0, 13.35, 2.4, 1.0, 0.75, 0.16, shade(def.belt, 0.8), { r: 0.1 });
  for (const x of [-3, -1.7, 1.7, 3]) c.box(x, 13.35, 2.18, 0.42, 1.55, 0.22, shade(def.belt, 1.3), { r: 0.08 });
  if (vest) {
    const hi = shade(vest, 1.12), lo = shade(vest, 0.72);
    for (const z of [2.3, -2.25]) c.box(0, 18.45, z, 6.5, 7.3, 0.85, vest, { r: 0.4, ao: 0.2 });     // tấm giáp trước / sau
    for (const s of [-1, 1]) {
      c.box(s * 2.35, 22.85, 2.22, 1.35, 2.3, 0.5, hi, { r: 0.22 });                              // quai vai
      c.box(s * 2.35, 24.12, 0, 1.35, 0.5, 4.7, hi, { r: 0.22 });
      c.box(s * 2.35, 22.85, -2.2, 1.35, 2.3, 0.5, hi, { r: 0.22 });
      c.box(s * 2.35, 22.4, 2.55, 1.55, 0.7, 0.3, DARK, { r: 0.12 });                             // khoá nhựa
      c.box(s * 3.85, 16.9, 0, 0.6, 3.4, 4.3, lo, { r: 0.25 });                                   // đai hông
    }
    for (const y of [19.4, 20.45, 21.5]) c.box(0, y, 2.76, 5.5, 0.36, 0.16, lo, { r: 0.07 });        // dải MOLLE
    for (let i = -1; i <= 1; i++) {                                                                // 3 túi đạn
      c.box(i * 2.05, 16.3, 2.95, 1.85, 2.9, 0.9, pc, { r: 0.3, ao: 0.22 });
      c.box(i * 2.05, 17.55, 3.08, 1.95, 0.9, 0.95, shade(pc, 1.14), { r: 0.28 });
      c.button(i * 2.05, 17.3, 3.6, 0.17, DARK);
    }
    c.box(-2.25, 20.7, 3.0, 1.35, 2.3, 0.65, DARK, { r: 0.28 });                                  // bộ đàm + ăng-ten
    c.box(-2.6, 22.55, 2.95, 0.22, 1.7, 0.22, DARK, { r: 0.1 });
    c.box(1.6, 20.45, 2.9, 1.9, 1.15, 0.2, shade(pc, 1.2), { r: 0.1 });                             // miếng dán tên
  }
  return c.mesh(mat);
}

/** Cánh tay trên (gốc = khớp vai, tay buông xuống −y). sx = −1 / +1. */
export function upperArmMesh(k: Kit, sx: number, flag: string[] | undefined, FC: Record<string, number>, mat: THREE.Material) {
  const c = new Cloth(), cloth = (f: number) => at(k, sx * 6, 24, 0, f);
  c.box(0, -2.0, 0, 3.98, 4.9, 4.05, cloth(1), { r: 1.3, taper: 0.97, wrinkle: 0.05, folds: [-3.3], flat: k.pix, ao: 0.08 });
  // cầu vai màu đội (nhận diện đồng đội)
  c.box(sx * 0.06, -0.16, 0, 4.15, 0.82, 4.22, k.band, { r: 0.4, ao: 0 });
  c.box(sx * 0.06, -0.62, 0, 4.18, 0.22, 4.25, shade(k.band, 0.6), { r: 0.1 });
  c.box(-sx * 0.5, 0.28, 0, 2.6, 0.18, 1.4, shade(k.band, 1.22), { r: 0.1 });
  c.box(-sx * 1.35, 0.41, 0, 0.55, 0.18, 0.55, METAL, { r: 0.1 });
  if (flag) {                                                    // cờ thêu trên tay áo
    const rows = flag.length, ph = rows === 3 ? 2.1 : 2.4, pw = 2.7, ch = ph / rows, cw = pw / 4;
    c.box(sx * 2.0, -2.3, 0, 0.22, ph + 0.35, pw + 0.35, 0x1c1d18, { r: 0.08 });
    for (let j = 0; j < rows; j++) for (let i = 0; i < 4; i++) {
      const col = sx > 0 ? 3 - i : i;
      c.box(sx * 2.16, -2.3 + ph / 2 - ch * (j + 0.5), -pw / 2 + cw * (i + 0.5), 0.14, ch * 1.02, cw * 1.02, FC[flag[j][col]], { r: 0.02, ao: 0 });
    }
  }
  return c.mesh(mat);
}

/** Cẳng tay (gốc = khuỷu). */
export function foreArmMesh(k: Kit, sx: number, mat: THREE.Material) {
  const c = new Cloth(), base = k.def.uni.pal[0], cloth = (f: number) => at(k, sx * 6, 20, 2, f), cuff = 0xd8c690;
  c.box(0, -2.4, 0, 3.86, 5.8, 3.92, cloth(1), { r: 1.2, taper: 0.9, wrinkle: 0.07, folds: [1.2, -1.6], flat: k.pix, ao: 0.08 });
  c.box(0, -1.0, -1.82, 2.6, 2.4, 0.55, shade(base, 0.72), { r: 0.26 });          // miếng vá khuỷu
  c.box(0, -4.85, 0, 3.9, 1.0, 3.95, cuff, { r: 0.42, ao: 0.05 });                // bo cổ tay
  c.box(0, -4.3, 0, 3.78, 0.22, 3.84, shade(cuff, 0.68), { r: 0.1 });
  c.button(sx * 0.2, -4.85, 1.98, 0.2, shade(cuff, 0.55));
  return c.mesh(mat);
}

/** Chậu (gốc = khớp hông). */
export function pelvisMesh(k: Kit, mat: THREE.Material) {
  const c = new Cloth();
  c.box(0, -0.45, 0, 7.75, 2.9, 4.1, at(k, 0, 12, 0, 0.82), { r: 0.95, taper: 0.97, flat: k.pix });
  c.box(0, -0.4, 2.02, 0.45, 2.3, 0.14, shade(k.def.uni.pal[0], 0.55), { r: 0.06 });
  return c.mesh(mat);
}

/** Đùi (gốc = khớp hông của chân). */
export function thighMesh(k: Kit, sx: number, mat: THREE.Material) {
  const c = new Cloth(), cloth = (f: number) => at(k, sx * 2, 12, sx > 0 ? 5 : 0, f);
  c.box(0, -2.9, 0, 3.92, 6.7, 4.05, cloth(0.96), { r: 1.1, taper: 0.93, wrinkle: 0.07, folds: [1.9, -2.1], flat: k.pix });
  c.box(sx * 1.92, -3.5, 0.1, 0.55, 2.7, 2.8, cloth(0.9), { r: 0.22 });           // túi hộp bên đùi
  c.box(sx * 2.08, -2.15, 0.1, 0.55, 0.75, 3.0, cloth(1.08), { r: 0.22 });
  return c.mesh(mat);
}

/** Trộn 2 màu (t = 0 → a, 1 → b). Dùng để chi tiết giày vẫn nổi rõ trên giày gần đen. */
function mix(a: number, b: number, t: number) {
  const f = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return (f(16) << 16) | (f(8) << 8) | f(0);
}

/** Giày lính cổ cao (gốc = khớp gối, đế ở y = −6): đế gai, chỉ viền, mũi bọc, gót ốp, cổ đệm, lưỡi gà và dây đan chéo. */
function addBoot(c: Cloth, boot: number) {
  const light = ((boot >> 16) & 255) + ((boot >> 8) & 255) + (boot & 255) > 240;           // giày màu sáng (tan)
  const upper = mix(boot, 0xffffff, 0.04), capC = mix(boot, 0x000000, 0.22), trim = mix(boot, 0xffffff, 0.16);
  const sole = mix(boot, 0x000000, light ? 0.42 : 0.5), welt = mix(boot, 0xffffff, light ? 0.34 : 0.2);
  const lace = light ? 0xf0d9a0 : 0xd2a84e, eye = mix(lace, 0x000000, 0.3);
  // đế: gai tách rời nhau (thấy răng cưa khi nhìn ngang) + tấm đế + đường chỉ viền
  for (let i = 0; i < 5; i++) c.box(0, -5.83, -1.75 + i * 1.22, 3.98, 0.34, 0.76, sole, { r: 0.09, ao: 0 });
  c.box(0, -5.55, 0.7, 3.96, 0.34, 5.75, sole, { r: 0.14, ao: 0 });
  c.box(0, -5.31, 0.7, 3.98, 0.18, 5.78, welt, { r: 0.07, ao: 0 });
  // thân giày, mũi bọc, gót ốp
  c.box(0, -4.78, 0.55, 3.76, 0.96, 5.2, upper, { r: 0.4, ao: 0.08 });
  c.box(0, -4.82, 2.72, 3.9, 0.9, 1.55, capC, { r: 0.42, ao: 0.06 });
  c.box(0, -4.66, -1.62, 3.9, 1.2, 0.95, capC, { r: 0.34, ao: 0.08 });
  // cổ giày + viền đệm trên cùng
  c.box(0, -3.85, -0.12, 3.68, 1.6, 3.8, upper, { r: 0.55, ao: 0.1 });
  c.box(0, -3.22, -0.12, 3.9, 0.46, 4.0, trim, { r: 0.21, ao: 0 });
  // lưỡi gà nghiêng theo mu bàn chân; dây + khoen nằm trên mặt nghiêng đó
  const tilt = -0.76, ny = -Math.sin(tilt), nz = Math.cos(tilt), y0 = -3.86, z0 = 2.02;
  c.box(0, y0, z0, 2.3, 1.5, 0.7, trim, { r: 0.18, ao: 0 }, [tilt, 0, 0]);
  const on = (x: number, along: number, out: number, w: number, h: number, col: number, rz = 0) =>   // along = dọc mặt nghiêng, out = nhô khỏi mặt
    c.box(x, y0 + along * nz + (0.35 + out) * ny, z0 - along * ny + (0.35 + out) * nz, w, h, 0.14, col, { r: 0.04, ao: 0 }, [tilt, 0, rz]);
  for (let i = 0; i < 3; i++) for (const d of [-1, 1]) on(0, -0.36 + i * 0.4, 0.05 + (d + 1) * 0.015, 1.86, 0.13, lace, d * 0.22);
  for (let i = 0; i < 4; i++) for (const x of [-0.94, 0.94]) on(x, -0.56 + i * 0.4, 0.08, 0.3, 0.26, eye);
  on(0, 0.66, 0.08, 1.9, 0.16, lace);                                                       // nút buộc trên cùng
}

/** Cẳng chân + giày (gốc = khớp gối, đế giày ở y = −6). */
export function shinMesh(k: Kit, sx: number, mat: THREE.Material) {
  const { def } = k, c = new Cloth(), base = def.uni.pal[0], cloth = (f: number) => at(k, sx * 2, 6, sx > 0 ? 5 : 0, f);
  c.box(0, -1.35, 0, 3.75, 3.5, 3.9, cloth(0.96), { r: 1.05, wrinkle: 0.09, folds: [0.4, -1.5], flat: k.pix, ao: 0.05 });
  c.box(0, -2.85, 0.02, 4.0, 0.9, 4.18, cloth(0.84), { r: 0.42 });                 // ống quần chun trên cổ giày
  addBoot(c, def.boots);
  const hard = !!def.knee, pad = hard ? shade(def.vest || 0x55584a, 0.78) : shade(base, 0.74);
  c.box(0, -0.3, 1.86, hard ? 3.1 : 2.7, hard ? 2.5 : 2.1, hard ? 0.95 : 0.45, pad, { r: hard ? 0.45 : 0.2, ao: 0.18 });
  if (hard) { c.box(0, -0.3, 2.4, 2.0, 1.5, 0.35, shade(pad, 1.18), { r: 0.16 }); c.box(0, -0.3, 0, 3.95, 0.55, 4.0, DARK, { r: 0.24 }); }
  return c.mesh(mat);
}

/** ỐNG TAY GÓC NHÌN THỨ NHẤT: gốc = cổ tay, ống chạy về +z (phía vai), MU bàn tay ở +y. Toạ độ sẵn là mét viewmodel (đã nhân PX). */
export function viewSleeveGeo(cam: Paint, base: number, pix: boolean): THREE.BufferGeometry {
  const c = new Cloth(), cuff = 0xd8c690;
  // dựng dọc trục y (y = khoảng cách từ cổ tay) rồi xoay nằm theo +z; sau khi xoay, -z cục bộ là phía MU bàn tay
  c.box(0, 5.9, 0, 3.75, 10.9, 3.75, (x, y, z) => cam(x + 6, y + 15, z + 2), { r: 1.5, taper: 0.88, cell: 0.34, wrinkle: 0.09, folds: [-3.7, -2.7, 0.4, 3.2], flat: pix, ao: 0.06 });
  c.band(1.05, 3.58, 1.2, 1.4, cuff);                       // bo cổ tay
  c.band(1.78, 3.64, 0.24, 1.42, shade(cuff, 0.68));
  c.button(0.45, 1.05, -1.84, 0.25, shade(cuff, 0.55));
  c.band(0.22, 3.3, 0.55, 1.3, 0x25271f);                       // đai cổ găng
  c.box(0, 0.22, -1.66, 1.15, 0.75, 0.3, 0x3c4033, { r: 0.12 });                         // khoá đai
  c.box(-0.95, 6.4, -1.7, 0.16, 8.6, 0.16, shade(base, 0.72), { r: 0.06 });              // đường may dọc tay áo
  const g = mergeGeometries([...c.parts], false)!; for (const q of c.parts) q.dispose();
  g.rotateX(Math.PI / 2); g.scale(PX, PX, PX); return g;
}
