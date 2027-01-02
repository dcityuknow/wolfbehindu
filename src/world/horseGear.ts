import * as THREE from "three";
import type { HorseSetLook } from "../profile/types";

/**
 * BỘ GIÁP NGỰA (slot horse, kiểu horseSet) — thiết kế gốc "Ngựa Hắc Kim": thân trắng, giáp đen chia mảng lớn, ĐƯỜNG VIỀN giáp là DUNG NHAM chảy xuống,
 * chân đai vàng + khớp cổ chân + móng phát sáng + lông vũ lửa ở cổ chân, hai sừng trắng vòng vàng, huy hiệu ngực, yên có túi hai bên, lửa dọc bờm + đuôi, mắt lửa.
 * Mọi skin ngựa khác đều chế từ ĐÚNG khung này, chỉ đổi bảng màu (palette) + kiểu đầu (sừng / gạc / mão / mào / sừng đơn) + kiểu hạt — xem src/items/horse/*.ts.
 * Chỉ là NGOẠI HÌNH — không đụng tới máu, tốc độ, hitbox của ngựa. KHÔNG có hào quang bao thân, KHÔNG có vòng sáng dưới đất; chỉ có ánh lửa dưới bốn móng.
 *
 * Cách dựng (không cần mô hình mới), tất cả theo TƯ THẾ ĐỨNG của Horse.glb (morph cuối), đơn vị mô hình (1 m ≈ 87 đơn vị), y = 0 ở đế móng:
 *  · LỚP VỎ giáp: cắt từ chính các mặt tam giác của ngựa (đầu · cổ · ngực · lưng · chân), phồng ra theo pháp tuyến; đường viền dung nham CHỈ chạy ở ranh giới giữa các mảng (không viền từng tam giác).
 *  · CHI TIẾT CỨNG (đai chân, móng, sừng, huy hiệu, mắt…): dựng thẳng ở tư thế đứng rồi "gắn" vào thân — mỗi đỉnh chép luôn 16 morph target của 3 đỉnh ngựa gần nhất → chạy, phi, nhảy đều bám sát cơ thể.
 *  · LỬA: dải tam giác luôn quay mặt về camera (dựng ở vertex shader), gốc bám đỉnh ngựa, đung đưa theo thời gian.
 * Lớp vỏ + chi tiết dùng lại shader bẻ cổ gặm cỏ (uGraze) giống thân ngựa trong horses.ts.
 */
export interface Gear { root: THREE.Group; update(dt: number, t: number, inf: ArrayLike<number>, graze: number): void; dispose(): void }
interface Opts { geo: THREE.BufferGeometry; cat: Uint8Array; S: HorseSetLook; saddle: THREE.Group; uGraze: { value: number }; mesh: THREE.Mesh; parent: THREE.Object3D; scale: number }

type V3 = [number, number, number];
const sst = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const rnd = Math.random;
const vsub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vadd = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const vscl = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const vcross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vnorm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const WHITE = new THREE.Color(1, 1, 1);

/* ───── hai họa tiết dùng chung: chấm sáng mềm (mắt, ánh lửa dưới móng, hạt) ───── */
let _glow: THREE.CanvasTexture | null = null;
function glowTex() {
  if (_glow) return _glow;
  const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d")!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.3, "rgba(255,255,255,0.55)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  _glow = new THREE.CanvasTexture(c); _glow.colorSpace = THREE.SRGBColorSpace; return _glow;
}

/** Bẻ cổ gặm cỏ — giống hệt shader của thân ngựa (horses.ts) để lớp giáp không bị tách khỏi cổ. */
const GRAZE_VS = `#include <morphtarget_vertex>
  { float w = smoothstep(40.0, 95.0, transformed.z) * smoothstep(112.0, 128.0, transformed.y), cs = cos(uGraze * w), sn = sin(uGraze * w);
    vec2 d = vec2(transformed.y - 125.0, transformed.z - 45.0);
    transformed.y = 125.0 + d.x * cs - d.y * sn; transformed.z = 45.0 + d.x * sn + d.y * cs; }`;

/** Bảng màu đầy đủ suy ra từ HorseSetLook (trường nào không khai báo thì tự tính từ màu chính). */
function palette(S: HorseSetLook) {
  const c = (h: number) => new THREE.Color(h), glow = c(S.glow), fx = S.fx !== false;
  const plume = c(S.plume ?? S.glow);
  const lava = (S.lava ?? [glow.clone().multiplyScalar(0.3).getHex(), S.glow, glow.clone().lerp(WHITE, 0.55).getHex()]).map(c);
  const flame = (S.flame ?? [plume.clone().lerp(WHITE, 0.3).getHex(), S.plume ?? S.glow, plume.clone().multiplyScalar(0.4).getHex()]).map(c);
  return {
    fx, flames: fx && S.plume !== null, armor: c(S.metal), armor2: c(S.metal2), trim: c(S.trim), glow,
    cloth: c(S.cloth ?? S.coat.body), horn: c(S.horn ?? 0xf6f3ea), steel: c(S.steel ?? new THREE.Color(S.metal2).lerp(new THREE.Color(0x9aa0aa), 0.5).getHex()),
    gem: c(S.gem ?? S.glow), leather: c(S.saddle.leather), dark: c(S.saddle.dark), hoof: c(S.coat.hoof), lava, flame,
  };
}

/** Bộ dựng khối cứng (lăng trụ, bát diện, hộp) theo toạ độ MẪU (y = 0 ở đế móng) — sau đó gắn vào thân bằng morph chép từ đỉnh ngựa gần nhất. */
class Deco {
  pos: number[] = []; col: number[] = []; emi: number[] = [];
  tri(a: V3, b: V3, c: V3, col: THREE.Color, emi?: THREE.Color) {
    for (const p of [a, b, c]) { this.pos.push(p[0], p[1], p[2]); this.col.push(col.r, col.g, col.b); this.emi.push(emi ? emi.r : 0, emi ? emi.g : 0, emi ? emi.b : 0); }
  }
  prism(p0: V3, p1: V3, r0: number, r1: number, seg: number, col: THREE.Color, emi?: THREE.Color, caps = true) {
    const a = vnorm(vsub(p1, p0)), t: V3 = Math.abs(a[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0], u = vnorm(vcross(a, t)), v = vcross(a, u);
    const ring = (p: V3, r: number) => Array.from({ length: seg }, (_, k): V3 => { const an = (2 * Math.PI * k) / seg; return vadd(p, vadd(vscl(u, r * Math.cos(an)), vscl(v, r * Math.sin(an)))); });
    const A = ring(p0, r0), B = ring(p1, r1);
    for (let k = 0; k < seg; k++) {
      const k2 = (k + 1) % seg; this.tri(A[k], A[k2], B[k2], col, emi); this.tri(A[k], B[k2], B[k], col, emi);
      if (caps) { if (r0 > 0) this.tri(p0, A[k2], A[k], col, emi); if (r1 > 0) this.tri(p1, B[k], B[k2], col, emi); }
    }
  }
  /** nhiều lăng trụ nối đuôi (sừng cong, gạc…) */
  limb(pts: V3[], rad: number[], seg: number, col: THREE.Color, emi?: THREE.Color) { for (let i = 0; i < pts.length - 1; i++) this.prism(pts[i], pts[i + 1], rad[i], rad[i + 1], seg, col, emi); }
  octa(c: V3, r: number, col: THREE.Color, emi?: THREE.Color, sy = 1) {
    const P: V3[] = [[c[0] + r, c[1], c[2]], [c[0] - r, c[1], c[2]], [c[0], c[1] + r * sy, c[2]], [c[0], c[1] - r * sy, c[2]], [c[0], c[1], c[2] + r], [c[0], c[1], c[2] - r]];
    for (const [a, b, d] of [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]]) this.tri(P[a], P[b], P[d], col, emi);
  }
  box(c: V3, s: V3, col: THREE.Color, emi?: THREE.Color, rx = 0) {
    const h: V3 = [s[0] / 2, s[1] / 2, s[2] / 2], cs = Math.cos(rx), sn = Math.sin(rx), P: V3[] = [];
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) { const py = y * h[1], pz = z * h[2]; P.push([c[0] + x * h[0], c[1] + py * cs - pz * sn, c[2] + py * sn + pz * cs]); }
    for (const [a, b, d, e] of [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]) { this.tri(P[a], P[b], P[d], col, emi); this.tri(P[a], P[d], P[e], col, emi); }
  }
}

export function buildGear(o: Opts): Gear {
  const { geo, cat, S, saddle, uGraze, mesh, parent, scale } = o;
  const PAL = palette(S), FX = PAL.fx;
  const P = geo.attributes.position, MP = geo.morphAttributes.position, nM = MP.length, FULL = geo.index!, IDX = new THREE.BufferAttribute(new Uint32Array(geo.userData.parents as number[]), 1), nV = P.count, nF = IDX.count / 3;
  const fpp = geo.userData.fpp as number, PB = geo.userData.bary as number[];   // mặt = mặt của lưới gốc; vỏ giáp dựng từ các mặt con mịn

  /* ───── tư thế ĐỨNG (morph cuối) → toạ độ MẪU: y = 0 ở đế móng ───── */
  const SX = new Float32Array(nV), SY = new Float32Array(nV), SZ = new Float32Array(nV), NX = new Float32Array(nV), NY = new Float32Array(nV), NZ = new Float32Array(nV);
  let ymin = 1e9;
  for (let i = 0; i < nV; i++) { SX[i] = P.getX(i) + MP[nM - 1].getX(i); SY[i] = P.getY(i) + MP[nM - 1].getY(i); SZ[i] = P.getZ(i) + MP[nM - 1].getZ(i); ymin = Math.min(ymin, SY[i]); }
  const STX = SX.slice(), STY = SY.slice(), STZ = SZ.slice();   // toạ độ đứng GỐC (chưa dịch) — để tính độ lệch khi morph
  for (let i = 0; i < nV; i++) SY[i] -= ymin;
  const sv = (i: number): V3 => [SX[i], SY[i], SZ[i]];
  const cen = new Float32Array(nF * 3), fnorm: V3[] = [];
  let outward = 0;
  for (let f = 0; f < nF; f++) {
    const a = IDX.getX(3 * f), b = IDX.getX(3 * f + 1), c = IDX.getX(3 * f + 2);
    const n = vcross(vsub(sv(b), sv(a)), vsub(sv(c), sv(a)));
    cen[f * 3] = (SX[a] + SX[b] + SX[c]) / 3; cen[f * 3 + 1] = (SY[a] + SY[b] + SY[c]) / 3; cen[f * 3 + 2] = (SZ[a] + SZ[b] + SZ[c]) / 3;
    fnorm.push(n); outward += n[0] * cen[f * 3] + n[1] * (cen[f * 3 + 1] - 70) + n[2] * (cen[f * 3 + 2] + 20);
  }
  const sg = outward < 0 ? -1 : 1;
  for (let f = 0; f < FULL.count; f += 3) { const t = [FULL.getX(f), FULL.getX(f + 1), FULL.getX(f + 2)], n = vcross(vsub(sv(t[1]), sv(t[0])), vsub(sv(t[2]), sv(t[0]))); for (const v of t) { NX[v] += n[0] * sg; NY[v] += n[1] * sg; NZ[v] += n[2] * sg; } }
  for (let i = 0; i < nV; i++) { const l = Math.hypot(NX[i], NY[i], NZ[i]) || 1; NX[i] /= l; NY[i] /= l; NZ[i] /= l; }

  /* ───── phân vùng mặt (toạ độ mẫu) ───── */
  const cx = (f: number) => cen[f * 3], cy = (f: number) => cen[f * 3 + 1], cz = (f: number) => cen[f * 3 + 2];
  const fv = (f: number) => [IDX.getX(3 * f), IDX.getX(3 * f + 1), IDX.getX(3 * f + 2)];
  const reg = { head: [] as number[], neck: [] as number[], chest: [] as number[], barrelHi: [] as number[], barrelLo: [] as number[], rump: [] as number[], legs: [] as number[] };
  for (let f = 0; f < nF; f++) {
    const [a, b, c] = fv(f), y = cy(f), z = cz(f), cs = [cat[a], cat[b], cat[c]];
    const muz = cs.includes(2), mane = cs.includes(3), tailF = [a, b, c].every((v) => SZ[v] < -100 && Math.abs(SX[v]) < 10 && SY[v] > 48);
    const head = z > 58 && y > 111, neck = z > -4 && z <= 60 && y > 86 && !head, chest = z > 22 && y <= 86 && y > 46, leg = (z > 22 && y <= 46) || (z <= 22 && y < 46);
    const barrel = z <= 22 && z > -70 && y >= 46 && !(z > -4 && y > 86), rump = z <= -70 && y >= 46;
    if (tailF) continue;
    if (head) { if (!muz && !mane) reg.head.push(f); } else if (neck) reg.neck.push(f); else if (chest) reg.chest.push(f);
    else if (leg) reg.legs.push(f); else if (barrel) (y > 96 ? reg.barrelHi : reg.barrelLo).push(f); else if (rump) reg.rump.push(f);
  }
  // cạnh kề (để biết cạnh nào là RANH GIỚI giữa các mảng giáp → mới vẽ viền dung nham)
  const edges = new Map<number, number[]>();
  for (let f = 0; f < nF; f++) { const t = fv(f); for (let k = 0; k < 3; k++) { const u = t[(k + 1) % 3], w = t[(k + 2) % 3], key = Math.min(u, w) * nV + Math.max(u, w); (edges.get(key) ?? edges.set(key, []).get(key)!).push(f); } }
  const cellOf = (f: number) => `${Math.floor(cx(f) / 34)},${Math.floor(cy(f) / 34)},${Math.floor(cz(f) / 34)}`;

  /** Lớp vỏ từ danh sách mặt: mỗi mặt phẳng riêng (không chia đỉnh), cùng 16 morph như thân. aEm = cạnh nào được vẽ viền; aRest = toạ độ đứng (cho dòng dung nham chảy mượt khi phi). */
  const shell = (fs: number[], dOf: (y: number) => number, base: THREE.Color, lw: number, jit = 0.16, cell = true): THREE.BufferGeometry => {
    const n = fs.length * fpp * 3, nor = new Float32Array(n * 3), pos = new Float32Array(n * 3), bary = new Float32Array(n * 3), em = new Float32Array(n * 3), rest = new Float32Array(n * 3), seed = new Float32Array(n), colr = new Float32Array(n * 3), lwA = new Float32Array(n), mor = MP.map(() => new Float32Array(n * 3));
    const inSet = new Set(fs), tmp = new THREE.Color();
    fs.forEach((f, fi) => {
      const s = hash(f + 1), t = fv(f), open = [0, 1, 2].map((k) => {
        const u = t[(k + 1) % 3], w = t[(k + 2) % 3], nb = (edges.get(Math.min(u, w) * nV + Math.max(u, w)) ?? []).find((g) => g !== f);
        return nb === undefined || !inSet.has(nb) || (cell && cellOf(nb) !== cellOf(f)) ? 1 : 0;
      });
      for (let c = 0; c < fpp; c++) for (let k = 0; k < 3; k++) {
        const v = FULL.getX((f * fpp + c) * 3 + k), j = (fi * fpp + c) * 3 + k, d = dOf(SY[v]);
        pos[j * 3] = P.getX(v) + NX[v] * d; pos[j * 3 + 1] = P.getY(v) + NY[v] * d; pos[j * 3 + 2] = P.getZ(v) + NZ[v] * d;
        for (let m = 0; m < nM; m++) { mor[m][j * 3] = MP[m].getX(v); mor[m][j * 3 + 1] = MP[m].getY(v); mor[m][j * 3 + 2] = MP[m].getZ(v); }
        for (let q = 0; q < 3; q++) bary[j * 3 + q] = PB[(c * 3 + k) * 3 + q]; nor[j * 3] = NX[v]; nor[j * 3 + 1] = NY[v]; nor[j * 3 + 2] = NZ[v]; em[j * 3] = open[0]; em[j * 3 + 1] = open[1]; em[j * 3 + 2] = open[2];
        rest[j * 3] = SX[v]; rest[j * 3 + 1] = SY[v]; rest[j * 3 + 2] = SZ[v]; seed[j] = s; lwA[j] = lw;
        tmp.copy(base).multiplyScalar(1 - jit / 2 + jit * s); colr[j * 3] = tmp.r; colr[j * 3 + 1] = tmp.g; colr[j * 3 + 2] = tmp.b;
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aBary", new THREE.BufferAttribute(bary, 3)); g.setAttribute("aEm", new THREE.BufferAttribute(em, 3)); g.setAttribute("aRest", new THREE.BufferAttribute(rest, 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1)); g.setAttribute("aLw", new THREE.BufferAttribute(lwA, 1)); g.setAttribute("color", new THREE.BufferAttribute(colr, 3));
    g.morphAttributes.position = mor.map((a) => new THREE.BufferAttribute(a, 3)); g.morphTargetsRelative = true; g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    return g;
  };

  const root = new THREE.Group(), holder = new THREE.Group(); holder.scale.setScalar(scale); root.add(holder);
  const uT = { value: 0 };
  const uLavaD = { value: PAL.lava[0] }, uLavaM = { value: PAL.lava[1] }, uLavaH = { value: PAL.lava[2] }, uTrim = { value: PAL.trim }, uFx = { value: FX ? 1 : 0 };
  const disposables: Array<{ dispose(): void }> = [], shells: THREE.Mesh[] = [];

  /* ───── giáp: kim loại + đường viền dung nham chảy (hoặc đường viền kim loại với bản "giáp thường") ───── */
  const armorMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.28 });
  armorMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uGraze, uT, uLavaD, uLavaM, uLavaH, uTrim, uFx });
    sh.vertexShader = "uniform float uGraze; attribute vec3 aBary, aEm, aRest; attribute float aLw, aSeed; varying vec3 vBary, vEm, vRest; varying float vLw, vSeed;\n" + sh.vertexShader.replace("#include <morphtarget_vertex>", GRAZE_VS + "\n vBary = aBary; vEm = aEm; vRest = aRest; vLw = aLw; vSeed = aSeed;");
    sh.fragmentShader = "uniform float uT, uFx; uniform vec3 uLavaD, uLavaM, uLavaH, uTrim; varying vec3 vBary, vEm, vRest; varying float vLw, vSeed; float gLine = 0.0; vec3 gLava = vec3(0.0); float h3(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.55); } float vnz(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }\n" + sh.fragmentShader
      .replace("#include <color_fragment>", `#include <color_fragment>
      if (vLw > 0.0) {
        float q = 9.0; if (vEm.x > 0.5) q = min(q, vBary.x); if (vEm.y > 0.5) q = min(q, vBary.y); if (vEm.z > 0.5) q = min(q, vBary.z);
        q += (vnz(vRest * 0.11) - 0.5) * 0.24 + (vnz(vRest * 0.37) - 0.5) * 0.12;   // vết nứt gồ ghề
        float wd = vLw * (0.25 + vnz(vRest * 0.06 + 7.0) * 1.1);
        gLine = 1.0 - smoothstep(wd, wd + max(fwidth(q) * 1.4, 0.012), q);
        float halo = exp(-max(q - wd, 0.0) * 13.0) * (1.0 - gLine);
        diffuseColor.rgb *= 0.55 + vnz(vRest * 0.23) * 0.5 + vnz(vRest * 0.8) * 0.4;   // mặt đá / da cháy sần
        if (uFx > 0.5) {
          float ph = vRest.y * 0.055 + vRest.z * 0.021 + sin(vRest.x * 0.13 + vRest.z * 0.05) * 1.2 + uT * 0.9;
          float h = clamp((0.5 + 0.5 * sin(ph * 6.2831) * sin(ph * 3.1 + uT * 0.7 + 1.3)) * 1.25, 0.0, 1.0);
          gLava = (mix(uLavaD, uLavaM, h) + uLavaH * pow(h, 3.0) * 0.9) * 1.25 * gLine; diffuseColor.rgb *= 1.0 - gLine;
          gLava += uLavaM * halo * 0.55 + uLavaH * pow(gLine, 4.0) * 0.6;
        } else diffuseColor.rgb = mix(diffuseColor.rgb, uTrim, gLine);
      }`)
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance += gLava;");
  };
  armorMat.customProgramCacheKey = () => "horseArmorLava2"; disposables.push(armorMat);
  const clothMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, flatShading: false }); disposables.push(clothMat);
  const LW = 0.07;   // độ dày đường viền (đơn vị toạ độ trọng tâm của tam giác)
  const addShell = (fs: number[], d: number | ((y: number) => number), col: THREE.Color, lw: number, mat: THREE.Material, jit?: number) => {
    if (!fs.length) return; const g = shell(fs, typeof d === "number" ? () => d : d, col, lw, jit), m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.castShadow = true; holder.add(m); shells.push(m); disposables.push(g);
  };
  addShell(reg.head, 2.6, PAL.armor, LW, armorMat);
  addShell(reg.neck, 2.8, PAL.armor, LW, armorMat);
  addShell(reg.chest, 3.4, PAL.armor, LW, armorMat);
  addShell(reg.barrelHi, 2.8, PAL.armor, LW, armorMat);
  addShell(reg.legs, 2.6, PAL.armor2, LW * 1.1, armorMat);

  /* ───── điểm neo ───── */
  const allV = Array.from({ length: nV }, (_, i) => i);
  const best = (list: number[], score: (i: number) => number) => { let b = -1, bs = -1e9; for (const i of list) { const s = score(i); if (s > bs) { bs = s; b = i; } } return b; };
  const nearest = (p: V3) => best(allV, (i) => -((SX[i] - p[0]) ** 2 + (SY[i] - p[1]) ** 2 + (SZ[i] - p[2]) ** 2));
  const mean = (list: number[]): V3 => { const r: V3 = [0, 0, 0]; for (const i of list) { r[0] += SX[i]; r[1] += SY[i]; r[2] += SZ[i]; } return list.length ? vscl(r, 1 / list.length) : r; };
  const eyesR = allV.filter((i) => cat[i] === 5 && SX[i] > 0), eyesL = allV.filter((i) => cat[i] === 5 && SX[i] < 0);
  const nose = best(allV, (i) => SZ[i]);

  /** đường tâm chân theo độ cao (nội suy) */
  const centre = (side: number, zl: number, zh: number) => {
    const keys: number[] = [], pts: V3[] = [];
    for (const yb of [4, 12, 20, 28, 36, 44, 52, 60]) { const m = allV.filter((i) => Math.abs(SY[i] - yb) < 5 && SZ[i] > zl && SZ[i] < zh && side * SX[i] > 0); if (m.length) { keys.push(yb); pts.push(mean(m)); } }
    return (y: number): V3 => {
      if (!keys.length) return [0, y, 0]; if (y <= keys[0]) return pts[0]; if (y >= keys[keys.length - 1]) return pts[keys.length - 1];
      let i = 1; while (keys[i] < y) i++; const t = (y - keys[i - 1]) / (keys[i] - keys[i - 1]); return vadd(vscl(pts[i - 1], 1 - t), vscl(pts[i], t));
    };
  };
  const LEGS = [centre(-1, 30, 80), centre(1, 30, 80), centre(-1, -120, -60), centre(1, -120, -60)];

  /* ───── CHI TIẾT CỨNG (dựng ở toạ độ mẫu) ───── */
  const D = new Deco(), K = (c: THREE.Color, f: number) => c.clone().multiplyScalar(f);
  const GEM_E = FX ? PAL.gem.clone().multiplyScalar(0.9) : undefined, EYE_E = PAL.glow.clone().multiplyScalar(2.2), SOLE_E = PAL.flame[1].clone().multiplyScalar(1.2);
  const hoofAnchors: V3[] = [], flames: { p: V3; d: V3; L: number; W: number; ph: number; sw: number; hot: number }[] = [];
  const flame = (p: V3, d: V3, L: number, W: number, ph: number, hot = 1, sw = 0.25) => { if (PAL.flames) flames.push({ p, d: vnorm(d), L, W, ph, sw, hot }); };

  LEGS.forEach((pc, li) => {
    const side = pc(20)[0] > 0 ? 1 : -1, seed = li * 3.1 + 1.3;
    D.prism(pc(26), pc(45), 6.2, 7.0, 7, PAL.armor2);                                           // giáp cẳng chân
    for (const [yy, rr, h] of [[45, 7.6, 2.6], [27, 6.9, 2.2]]) D.prism(pc(yy - h / 2), pc(yy + h / 2), rr, rr, 8, PAL.trim);   // hai đai
    D.prism(pc(13), pc(26), 4.6, 5.0, 6, PAL.steel);                                            // khớp cổ chân
    D.octa(pc(19), 3.0, PAL.trim);                                                              // chốt
    D.prism(pc(8.5), pc(13), 5.6, 5.2, 8, PAL.trim);                                            // vòng trên móng
    D.prism(pc(0.5), pc(9), 5.0, 5.5, 6, PAL.hoof);                                             // móng
    const c0 = pc(0.3); c0[1] = 0.4; D.prism(vadd(c0, [0, 0.05, 0]), vadd(c0, [0, 0.5, 0]), 4.6, 4.6, 8, K(PAL.hoof, 0.4), FX ? SOLE_E : undefined);   // đế móng phát sáng
    hoofAnchors.push(c0);
    for (const [h, dv, ln, wd] of [[19, [0, 0.35, -0.93], 26, 9], [15, [0, 0.1, -1], 20, 7], [23, [0, 0.6, -0.8], 18, 6]] as [number, V3, number, number][])   // lông vũ lửa ở cổ chân
      flame(vadd(pc(h), [side * 3.5, 0, -2]), dv, ln, wd, seed + h * 0.37, 0.95);
  });

  // mắt: ngọc lửa + sprite sáng (sprite dựng ở dưới)
  const eR = mean(eyesR), eL = mean(eyesL);
  // (mắt thật + lửa mắt nằm ở horseSkin.buildEyes)

  // sừng / gạc / mão / mào (kiểu đầu theo set)
  const hs = S.head, HORN = PAL.horn; let crestFins = false;
  if (hs === "horned") for (const sx of [1, -1]) {
    const b: V3 = [sx * 7.5, 165, 113.5]; D.prism(vadd(b, [0, -1, 0]), vadd(b, [0, 3, 0.5]), 5.2, 5.0, 8, PAL.trim);
    D.limb([vadd(b, [0, 2, 0]), vadd(b, [sx * 2, 10, -3.5]), vadd(b, [sx * 3.8, 19, -9.5]), vadd(b, [sx * 4.5, 26, -17])], [3.8, 3.1, 2.2, 0], 6, HORN);
  } else if (hs === "spike") {
    const b: V3 = [0, 164, 118]; D.prism(vadd(b, [0, -1, -1]), vadd(b, [0, 3, 1.5]), 5.4, 5.2, 8, PAL.trim);
    D.limb([vadd(b, [0, 2, 1]), vadd(b, [0, 9, 8]), vadd(b, [0, 17, 17]), vadd(b, [0, 25, 26]), vadd(b, [0, 32, 34])], [4.2, 3.7, 2.9, 1.9, 0], 6, HORN);
    D.octa(vadd(b, [0, 4, 4]), 2.2, PAL.gem, FX ? GEM_E : undefined);
  } else if (hs === "crown") {
    const c: V3 = [0, 166, 110]; D.prism(vadd(c, [0, -1, 0]), vadd(c, [0, 3, 0]), 9.5, 9.5, 10, PAL.trim, undefined, false);
    for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2, p = vadd(c, [Math.sin(a) * 9, 3, Math.cos(a) * 9]); D.prism(p, vadd(p, [0, 9 + (k % 2) * 3, 0]), 1.9, 0, 4, PAL.trim); }
    D.octa(vadd(c, [0, 8, 11]), 2.6, PAL.gem, FX ? GEM_E : undefined);
  } else if (hs === "crest") {   // vây gai dọc sống cổ, thấp dần về phía vai (dựng sau khi biết các điểm sống bờm — xem bên dưới)
    crestFins = true;
  } else if (hs === "antler") for (const sx of [1, -1]) {
    const b: V3 = [sx * 7, 165, 113]; D.prism(vadd(b, [0, -1, 0]), vadd(b, [0, 3, 0]), 4.4, 4.2, 8, PAL.trim);
    const main = [vadd(b, [0, 2, 0]), vadd(b, [sx * 4, 14, -6]), vadd(b, [sx * 8, 27, -10]), vadd(b, [sx * 11, 38, -12])];
    D.limb(main, [2.6, 2.2, 1.7, 0], 5, HORN);
    for (const [i, dx, dy, dz] of [[1, 8, 8, 6], [2, 8, 7, 6], [2, 4, 12, -10]]) { const a = main[i], e = vadd(a, [sx * dx, dy, dz]); D.prism(a, e, 1.6, 0, 5, HORN); }
  }

  // huy hiệu ngực
  { const cv = allV.filter((i) => Math.abs(SX[i]) < 7 && SZ[i] > 45 && SY[i] > 55 && SY[i] < 100), cp: V3 = cv.length ? vadd(sv(best(cv, (i) => SZ[i])), [0, 0, 3.2]) : [0, 75, 60];
    D.prism(vsub(cp, [0, 0, 1]), vadd(cp, [0, 0, 2.2]), 9.5, 8.5, 8, PAL.trim); D.prism(vadd(cp, [0, 0, 2.2]), vadd(cp, [0, 0, 3.4]), 5.2, 4.8, 8, PAL.armor2); D.octa(vadd(cp, [0, 0, 4.2]), 2.6, K(PAL.gem, 0.6), GEM_E); }

  /* ───── lửa bờm + đuôi ───── */
  const crest: V3[] = [];
  for (let z0 = 34; z0 < 114; z0 += 8) { const m = allV.filter((i) => Math.abs(SX[i]) < 9 && SZ[i] >= z0 && SZ[i] < z0 + 8 && SY[i] > 95); if (m.length) crest.push(sv(best(m, (i) => SY[i]))); }
  if (crestFins) crest.slice(3).forEach((cp, k) => { const h = 13 - k * 1.1; D.prism(vadd(cp, [0, -2, 0]), vadd(cp, [0, h, -h * 0.45]), 3.6, 0, 3, k % 2 ? PAL.trim : PAL.armor2); });
  crest.forEach((cp, k) => { const h = 30 + (k % 3) * 7 - k * 0.6; flame(vadd(cp, [0, 1.5, 0]), [0, 0.45, -0.9], h, 13 - k * 0.3, k * 1.3); if (k % 2 === 0) flame(vadd(cp, [0, 1.5, 0]), [0, 0.7, -0.7], h * 0.7, 7, k * 2.1 + 1, 1.15); });
  { const tv = allV.filter((i) => SZ[i] < -105); if (tv.length) {
    const yMax = Math.max(...tv.map((i) => SY[i])), yMin = Math.min(...tv.map((i) => SY[i])), path: V3[] = [];
    for (let i = 0; i < 6; i++) { const y0 = yMax + ((yMin - yMax) * i) / 6, y1 = yMax + ((yMin - yMax) * (i + 1)) / 6, m = tv.filter((v) => SY[v] <= y0 + 0.1 && SY[v] >= y1 - 0.1); if (m.length) path.push(mean(m)); }
    if (path.length) { path.unshift([0, path[0][1] + 8, path[0][2] + 8]);
      path.slice(1).forEach((p, j) => flame(vadd(p, [0, 0, -3]), [0, -0.7, -0.75], 40 - (j + 1) * 2, 18 - (j + 1) * 0.6, (j + 1) * 1.9, 1.05, 0.3));
      flame(path[path.length - 1], [0, -0.75, -0.65], 70, 22, 0.5, 1.1, 0.2); } } }

  /* ───── gắn chi tiết cứng vào thân: mỗi đỉnh chép morph của 3 đỉnh ngựa gần nhất (trọng số nghịch đảo khoảng cách) ───── */
  const attach = (dc: Deco): THREE.BufferGeometry => {
    const n = dc.pos.length / 3, pos = new Float32Array(n * 3), mor = MP.map(() => new Float32Array(n * 3)), top = [0, 0, 0], dist = [1e18, 1e18, 1e18];
    for (let j = 0; j < n; j++) {
      const x = dc.pos[j * 3], y = dc.pos[j * 3 + 1], z = dc.pos[j * 3 + 2]; dist.fill(1e18);
      for (let i = 0; i < nV; i++) {
        const d = (SX[i] - x) ** 2 + (SY[i] - y) ** 2 + (SZ[i] - z) ** 2;
        if (d < dist[2]) { if (d < dist[1]) { dist[2] = dist[1]; top[2] = top[1]; if (d < dist[0]) { dist[1] = dist[0]; top[1] = top[0]; dist[0] = d; top[0] = i; } else { dist[1] = d; top[1] = i; } } else { dist[2] = d; top[2] = i; } }
      }
      const w = dist.map((d) => 1 / (Math.sqrt(d) + 2)), ws = w[0] + w[1] + w[2]; let sx = 0, sy = 0, sz = 0;
      for (let k = 0; k < 3; k++) { const wk = w[k] / ws, v = top[k]; sx += wk * MP[nM - 1].getX(v); sy += wk * MP[nM - 1].getY(v); sz += wk * MP[nM - 1].getZ(v); for (let m = 0; m < nM; m++) { mor[m][j * 3] += wk * MP[m].getX(v); mor[m][j * 3 + 1] += wk * MP[m].getY(v); mor[m][j * 3 + 2] += wk * MP[m].getZ(v); } }
      pos[j * 3] = x - sx; pos[j * 3 + 1] = y + ymin - sy; pos[j * 3 + 2] = z - sz;   // đứng (đủ morph cuối) → đúng toạ độ mẫu
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(dc.col), 3)); g.setAttribute("aEmi", new THREE.BufferAttribute(new Float32Array(dc.emi), 3));
    g.morphAttributes.position = mor.map((a) => new THREE.BufferAttribute(a, 3)); g.morphTargetsRelative = true; g.computeVertexNormals(); return g;
  };
  const decoMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.3, flatShading: true, side: THREE.DoubleSide });
  decoMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uGraze, uT });
    sh.vertexShader = "uniform float uGraze; attribute vec3 aEmi; varying vec3 vEmi;\n" + sh.vertexShader.replace("#include <morphtarget_vertex>", GRAZE_VS + "\n vEmi = aEmi;");
    sh.fragmentShader = "uniform float uT; varying vec3 vEmi;\n" + sh.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance += vEmi * (0.88 + 0.12 * sin(uT * 4.0 + vEmi.r * 9.0));");
  };
  decoMat.customProgramCacheKey = () => "horseDeco2"; disposables.push(decoMat);
  { const g = attach(D), m = new THREE.Mesh(g, decoMat); m.frustumCulled = false; m.castShadow = true; holder.add(m); shells.push(m); disposables.push(g); }

  /* ───── dựng lại vị trí đỉnh sau morph + bẻ cổ (cùng công thức với shader) ───── */
  let curInf: ArrayLike<number> = [], curGraze = 0;
  const vpos = (i: number, out: THREE.Vector3) => {
    let x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    for (let m = 0; m < nM; m++) { const w = curInf[m]; if (w) { x += w * MP[m].getX(i); y += w * MP[m].getY(i); z += w * MP[m].getZ(i); } }
    if (curGraze) { const w = sst(40, 95, z) * sst(112, 128, y), c = Math.cos(curGraze * w), s = Math.sin(curGraze * w), dy = y - 125, dz = z - 45; y = 125 + dy * c - dz * s; z = 45 + dy * s + dz * c; }
    return out.set(x, y, z);
  };
  const _a = new THREE.Vector3(), _c = new THREE.Vector3();
  const avg = (list: number[], out: THREE.Vector3) => { out.set(0, 0, 0); for (const i of list) out.add(vpos(i, _c)); return list.length ? out.multiplyScalar(1 / list.length) : out; };

  /* ───── LỬA: mỗi ngọn là một ỐNG THON 3D (9 hàng × 7 cạnh) đung đưa trong không gian thật — không còn là dải phẳng xoay mặt về camera nên nhìn từ trên xuống / bên hông đều có khối; một mesh duy nhất; gốc mỗi ngọn bám một đỉnh ngựa (uOff = độ lệch so với tư thế đứng) ───── */
  const NR = 9, NS = 7, nFl = flames.length, uOff: THREE.Vector3[] = Array.from({ length: Math.max(1, nFl) }, () => new THREE.Vector3()), flAnchor = flames.map((f) => nearest(f.p));
  if (nFl) {
    const n = nFl * NR * NS, pos = new Float32Array(n * 3), aT = new Float32Array(n), aAng = new Float32Array(n), aBase = new Float32Array(n * 3), aDir = new Float32Array(n * 3), aP = new Float32Array(n * 4), aQ = new Float32Array(n * 2), ix: number[] = [];
    flames.forEach((f, fi) => {
      for (let r = 0; r < NR; r++) for (let s = 0; s < NS; s++) {
        const j = (fi * NR + r) * NS + s; aT[j] = r / (NR - 1); aAng[j] = (s / NS) * Math.PI * 2;
        aBase.set([f.p[0], f.p[1] + ymin, f.p[2]], j * 3); pos.set([f.p[0], f.p[1] + ymin, f.p[2]], j * 3); aDir.set(f.d, j * 3); aP.set([f.L, f.W, f.ph, f.sw], j * 4); aQ.set([f.hot, fi], j * 2);
      }
      for (let r = 0; r < NR - 1; r++) for (let s = 0; s < NS; s++) { const s2 = (s + 1) % NS, a = (fi * NR + r) * NS, b = (fi * NR + r + 1) * NS; ix.push(a + s, a + s2, b + s, a + s2, b + s2, b + s); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aT", new THREE.BufferAttribute(aT, 1)); g.setAttribute("aAng", new THREE.BufferAttribute(aAng, 1)); g.setAttribute("aBase", new THREE.BufferAttribute(aBase, 3));
    g.setAttribute("aDir", new THREE.BufferAttribute(aDir, 3)); g.setAttribute("aP", new THREE.BufferAttribute(aP, 4)); g.setAttribute("aQ", new THREE.BufferAttribute(aQ, 2)); g.setIndex(ix);
    const fm = new THREE.ShaderMaterial({
      uniforms: { uT, uOff: { value: uOff }, uCore: { value: PAL.flame[0] }, uMid: { value: PAL.flame[1] }, uTip: { value: PAL.flame[2] } },
      vertexShader: `uniform float uT; uniform vec3 uOff[${nFl}]; attribute float aT, aAng; attribute vec3 aBase, aDir; attribute vec4 aP; attribute vec2 aQ; varying float vK, vF, vHot;
        void main() {
          float k = aT, L = aP.x * (0.9 + 0.1 * sin(uT * 7.0 + aP.z) + 0.07 * sin(uT * 12.3 + aP.z * 1.9) + 0.03), ph = aP.z + uT * 2.2;
          vec3 d = normalize(aDir), h = abs(d.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), a = normalize(cross(d, h)), b = cross(d, a);        // hệ trục vuông góc với thân lửa
          vec3 p = aBase + uOff[int(aQ.y + 0.5)] + d * L * k; p.y += L * 0.12 * k * k;
          float sw = aP.w * L * k;
          p += a * sin(ph + k * 5.0) * sw + b * (cos(ph * 0.83 + k * 4.1 + 1.3) + 0.35 * sin(ph * 1.7 + k * 7.0)) * sw * 0.8;                              // đung đưa thật trong không gian 3D
          float w = aP.y * 1.5 * pow(max(1.0 - k, 0.0), 0.6) * (1.0 + 0.12 * sin(ph * 2.0 + k * 9.0)) * (0.55 + 0.45 * smoothstep(0.0, 0.2, k)) + 0.6;
          vec3 n = a * cos(aAng) + b * sin(aAng);
          vec4 mv = modelViewMatrix * vec4(p + n * w * 0.5, 1.0);
          vec3 vN = normalize(mat3(modelViewMatrix) * n); vF = abs(dot(vN, normalize(-mv.xyz)));
          gl_Position = projectionMatrix * mv; vK = k; vHot = aQ.x;
        }`,
      fragmentShader: `uniform vec3 uCore, uMid, uTip; varying float vK, vF, vHot;
        void main() {
          float a = pow(1.0 - vK, 1.2) * vHot, b = max(0.0, 1.0 - abs(2.0 * vK - 0.8)) * 0.5 * vHot, c = vK * 0.55 * vHot;
          float edge = 0.18 + 0.82 * pow(vF, 0.8), hot = pow(vF, 3.0) * (1.0 - 0.6 * vK) * vHot;
          vec3 col = (uCore * (a * 0.75 + hot * 0.7) + uMid * b + uTip * c) * 1.55 * (1.0 - 0.5 * vK) * edge; col = 1.0 - exp(-col * 1.15);
          gl_FragColor = vec4(col, clamp(max(col.r, max(col.g, col.b)), 0.0, 1.0));
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, fog: false,
    });
    const fm_ = new THREE.Mesh(g, fm); fm_.frustumCulled = false; fm_.renderOrder = 4; holder.add(fm_); disposables.push(g, fm);
  }

  /* ───── mắt phát sáng + ánh lửa dưới bốn móng (không có vòng sáng) ───── */
  const eyeMat = new THREE.SpriteMaterial({ map: glowTex(), color: S.glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }); disposables.push(eyeMat);
  const eyeR = new THREE.Sprite(eyeMat), eyeL = new THREE.Sprite(eyeMat); eyeR.visible = FX && eyesR.length > 0; eyeL.visible = FX && eyesL.length > 0; holder.add(eyeR, eyeL);
  // mắt rực lửa theo màu bộ giáp (lưới mắt dựng sẵn trong horses.ts)
  const eyeM = (mesh.getObjectByName("eye") as THREE.Mesh | undefined)?.material as THREE.MeshStandardMaterial | undefined;
  const fireO = mesh.getObjectByName("eyefire") as THREE.Mesh | undefined, glintO = mesh.getObjectByName("glint");
  if (FX && eyeM && fireO && glintO) {
    eyeM.emissive.copy(PAL.glow); eyeM.emissiveIntensity = 2.4; fireO.visible = true; glintO.visible = false;
    (fireO.material as THREE.MeshBasicMaterial).color.copy(PAL.glow).multiplyScalar(1.5);
    const lidM = (mesh.getObjectByName("lid") as THREE.Mesh).material as THREE.MeshStandardMaterial, lidC = lidM.color.getHex();
    lidM.color.setHex(0x17131a);
    const pop = mesh.userData.eyePop as { value: number }; pop.value = 2.8;
    disposables.push({ dispose() { pop.value = 0; lidM.color.setHex(lidC); eyeM.emissive.setHex(0); fireO.visible = false; glintO.visible = true; } });
  }
  const hoofV = hoofAnchors.map((p) => nearest(vadd(p, [0, 2, 0]))), hoofGlow: THREE.Mesh[] = [];
  if (FX) {
    const pg = new THREE.PlaneGeometry(1, 1); pg.rotateX(-Math.PI / 2); disposables.push(pg);
    for (let i = 0; i < 4; i++) for (const [r, c, op] of [[34, PAL.flame[1], 0.55], [76, PAL.flame[2], 0.28]] as [number, THREE.Color, number][]) {
      const m = new THREE.MeshBasicMaterial({ map: glowTex(), color: c, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }); disposables.push(m);
      const d = new THREE.Mesh(pg, m); d.scale.set(r, 1, r); d.renderOrder = 3; d.userData.op = op; d.userData.i = i; holder.add(d); hoofGlow.push(d);
    }
  }

  /* ───── yên: túi hai bên + viền + huy hiệu (nằm cùng nhóm yên → ẩn / hiện / co theo yên) ───── */
  const sadd: THREE.Object3D[] = [], sMat = (c: THREE.Color, emi?: THREE.Color) => { const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.3, flatShading: true, emissive: emi ?? 0x000000 }); disposables.push(m); return m; };
  const sbox = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material, rx = 0) => { const g = new THREE.BoxGeometry(w, h, d), b = new THREE.Mesh(g, m); b.position.set(x, y, z); b.rotation.x = rx; b.castShadow = true; saddle.add(b); sadd.push(b); disposables.push(g); return b; };
  const bagM = sMat(K(PAL.leather, 0.9)), trimM = sMat(PAL.trim), darkM = sMat(PAL.armor2);
  sbox(0.685, 0.02, 0.89, 0, -0.022, 0, trimM);                       // viền vàng dưới đệm yên
  for (const sx of [-1, 1]) {
    sbox(0.09, 0.28, 0.3, sx * 0.33, -0.04, -0.05, bagM); sbox(0.1, 0.046, 0.31, sx * 0.33, 0.09, -0.05, trimM);   // túi da + đai vàng
    sbox(0.034, 0.23, 0.04, sx * 0.23, 0, -0.05, darkM);                                                          // dây đen
    const dg = new THREE.CylinderGeometry(0.07, 0.07, 0.016, 8), dm = new THREE.Mesh(dg, trimM); dm.rotation.z = Math.PI / 2; dm.position.set(sx * 0.385, -0.04, -0.05); saddle.add(dm); sadd.push(dm); disposables.push(dg);   // huy hiệu tròn
    const og = new THREE.OctahedronGeometry(0.03), om = new THREE.Mesh(og, new THREE.MeshStandardMaterial({ color: K(PAL.gem, 0.6), emissive: FX ? PAL.gem : 0x000000, emissiveIntensity: 0.9, flatShading: true })); om.position.set(sx * 0.4, -0.04, -0.05); saddle.add(om); sadd.push(om); disposables.push(og, om.material as THREE.Material);
  }

  /* ───── hạt lấp lánh nhẹ (chỉ khi có hiệu ứng): bay quanh chân + đuôi, KHÔNG bao cả thân ───── */
  const kind = S.aura.kind, N = FX ? (kind === "snow" ? 44 : kind === "bolt" ? 26 : 30) : 0;
  const ppos = new Float32Array(N * 3), pcol = new Float32Array(N * 3), age = new Float32Array(N), life = new Float32Array(N), pvx = new Float32Array(N), pvy = new Float32Array(N), pvz = new Float32Array(N), pa = new Float32Array(N), pr = new Float32Array(N), pk = new Float32Array(N);
  const c1 = new THREE.Color(S.aura.color), c2 = new THREE.Color(S.aura.color2), cc = new THREE.Color();
  const CZ = 0.35;
  const spawn = (i: number, first: boolean) => {
    pk[i] = rnd(); pa[i] = rnd() * 6.283; pr[i] = 0.55 + rnd() * 0.55; age[i] = first ? rnd() * 2 : 0;
    const bx = (rnd() - 0.5) * 1.0, bz = CZ + (rnd() - 0.5) * 2.5;
    if (kind === "ember") { life[i] = 1.2 + rnd() * 1.4; ppos[i * 3] = bx; ppos[i * 3 + 1] = 0.1 + rnd() * 0.9; ppos[i * 3 + 2] = bz; pvx[i] = (rnd() - 0.5) * 0.3; pvy[i] = 0.5 + rnd() * 0.7; pvz[i] = -0.3 - rnd() * 0.4; }
    else if (kind === "snow") { life[i] = 3 + rnd() * 2; ppos[i * 3] = (rnd() - 0.5) * 2.4; ppos[i * 3 + 1] = first ? rnd() * 2.6 : 2.5 + rnd() * 0.4; ppos[i * 3 + 2] = CZ + (rnd() - 0.5) * 3.2; pvx[i] = (rnd() - 0.5) * 0.2; pvy[i] = -0.35 - rnd() * 0.3; pvz[i] = (rnd() - 0.5) * 0.2; }
    else if (kind === "leaf") { life[i] = 2.5 + rnd() * 2; ppos[i * 3] = bx * 1.4; ppos[i * 3 + 1] = 0.1 + rnd() * 0.9; ppos[i * 3 + 2] = bz; pvx[i] = 0; pvy[i] = 0.22 + rnd() * 0.25; pvz[i] = (rnd() - 0.5) * 0.2; }
    else if (kind === "bolt") { life[i] = 0.08 + rnd() * 0.22; const a = rnd() * 6.283; ppos[i * 3] = Math.cos(a) * (0.35 + rnd() * 0.25); ppos[i * 3 + 1] = 0.1 + rnd() * 1.9; ppos[i * 3 + 2] = bz; pvx[i] = pvy[i] = pvz[i] = 0; }
    else if (kind === "void") { life[i] = 2.2 + rnd() * 1.8; pr[i] = 0.9 + rnd() * 0.5; pvy[i] = 0.1 + rnd() * 0.25; pvx[i] = (rnd() < 0.5 ? -1 : 1) * (0.8 + rnd() * 1.1); ppos[i * 3 + 1] = 0.1 + rnd() * 0.6; }
    else { life[i] = 1.3 + rnd() * 1.6; const a = rnd() * 6.283; pr[i] = 0.55 + rnd() * 0.5; ppos[i * 3] = Math.cos(a) * pr[i]; ppos[i * 3 + 1] = 0.15 + rnd() * 1.6; ppos[i * 3 + 2] = bz; pvx[i] = pvy[i] = pvz[i] = 0; }   // star
  };
  for (let i = 0; i < N; i++) spawn(i, true);
  const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.BufferAttribute(ppos, 3)); pg.setAttribute("color", new THREE.BufferAttribute(pcol, 3));
  const SZ_: Record<string, number> = { ember: 0.09, snow: 0.08, star: 0.11, leaf: 0.085, bolt: 0.11, void: 0.09 };
  const pm = new THREE.PointsMaterial({ size: SZ_[kind] ?? 0.09, map: glowTex(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, fog: false }), pts = new THREE.Points(pg, pm); pts.frustumCulled = false; pts.renderOrder = 5; pts.visible = N > 0; root.add(pts); disposables.push(pg, pm);
  const stepParticles = (dt: number, t: number) => {
    for (let i = 0; i < N; i++) {
      age[i] += dt; if (age[i] >= life[i]) spawn(i, false);
      const u = age[i] / life[i], x = i * 3;
      if (kind === "ember") { ppos[x] += (pvx[i] + Math.sin(t * 3 + pa[i]) * 0.15) * dt; ppos[x + 1] += pvy[i] * dt; ppos[x + 2] += pvz[i] * dt; }
      else if (kind === "snow") { ppos[x] += (pvx[i] + Math.sin(t * 0.9 + pa[i]) * 0.18) * dt; ppos[x + 1] += pvy[i] * dt; ppos[x + 2] += pvz[i] * dt; if (ppos[x + 1] < 0.02) age[i] = life[i]; }
      else if (kind === "leaf") { ppos[x] += Math.sin(t * 1.4 + pa[i]) * 0.25 * dt; ppos[x + 1] += pvy[i] * dt; ppos[x + 2] += pvz[i] * dt; }
      else if (kind === "void") { pa[i] += pvx[i] * dt; const r = pr[i] * (1 - 0.45 * u); ppos[x] = Math.cos(pa[i]) * r * 0.75; ppos[x + 2] = CZ + Math.sin(pa[i]) * r * 1.5; ppos[x + 1] += pvy[i] * dt; }
      else if (kind === "star") { const a = pa[i] + t * 0.35 * (pk[i] > 0.5 ? 1 : -1); ppos[x] = Math.cos(a) * pr[i]; ppos[x + 2] = CZ + Math.sin(a) * pr[i] * 1.7; ppos[x + 1] += Math.sin(t + pa[i]) * 0.05 * dt; }
      const f = kind === "bolt" ? (rnd() < 0.7 ? 1 : 0.25) : Math.pow(Math.sin(Math.PI * Math.min(1, u)), 0.7) * (kind === "star" ? 0.6 + 0.4 * Math.sin(t * 6 + pa[i] * 3) : 1);
      cc.copy(c1).lerp(c2, pk[i]).multiplyScalar(f); pcol[x] = cc.r; pcol[x + 1] = cc.g; pcol[x + 2] = cc.b;
    }
    (pg.attributes.position as THREE.BufferAttribute).needsUpdate = true; (pg.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  };

  root.userData.gear = true; parent.add(root);
  if (N) stepParticles(0, 0);
  return {
    root,
    update(dt, t, inf, graze) {
      uT.value = t; curInf = inf; curGraze = graze;
      holder.position.copy(mesh.position);
      for (const m of shells) { const mi = m.morphTargetInfluences; if (mi) for (let k = 0; k < nM; k++) mi[k] = inf[k] ?? 0; }
      for (let i = 0; i < nFl; i++) { const v = flAnchor[i]; vpos(v, _a); uOff[i].set(_a.x - STX[v], _a.y - STY[v], _a.z - STZ[v]); }
      if (eyeR.visible) { avg(eyesR, eyeR.position); eyeR.position.x += 2; eyeR.scale.setScalar(15 + 3 * Math.sin(t * 4)); }
      if (eyeL.visible) { avg(eyesL, eyeL.position); eyeL.position.x -= 2; eyeL.scale.setScalar(15 + 3 * Math.sin(t * 4 + 1)); }
      if (hoofGlow.length) {
        const gy = (0.04 - holder.position.y) / scale;   // mặt đất (đơn vị mô hình) trong hệ holder
        for (const d of hoofGlow) {
          const v = hoofV[d.userData.i as number]; vpos(v, _a); const hh = Math.max(0, (_a.y - 2) * scale + holder.position.y);   // độ cao móng so với mặt đất (m)
          d.position.set(_a.x, gy, _a.z); (d.material as THREE.MeshBasicMaterial).opacity = (d.userData.op as number) * (0.85 + 0.15 * Math.sin(t * 7 + (d.userData.i as number) * 1.7)) * (1 - sst(0.05, 0.55, hh));
        }
      }
      if (N) stepParticles(dt, t);
    },
    dispose() {
      root.removeFromParent(); for (const s of sadd) s.removeFromParent();
      for (const d of disposables) d.dispose();
    },
  };
}
