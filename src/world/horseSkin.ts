/** Làm mịn lưới ngựa (Loop subdivision, giữ nguyên 16 morph) + map lông / bờm / da / móng sinh bằng code. */
import * as THREE from "three";

const TOUCH = typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches;

export function smoothHorse(src: THREE.BufferGeometry, cat0: Uint8Array, meanY0: Float32Array, levels = TOUCH ? 1 : 2) {
  const P = src.attributes.position, MP = src.morphAttributes.position, nM = MP.length, S = 3 + nM * 3 + 7, C = 3 + nM * 3;
  // hàn các đỉnh trùng nhau (file gốc tách đỉnh theo màu) để mặt liền, không nứt
  const ids = new Map<string, number>(), remap: number[] = [], V: number[][] = [], cnt: number[] = [];
  for (let i = 0; i < P.count; i++) {
    const v = [P.getX(i), P.getY(i), P.getZ(i)];
    for (const m of MP) v.push(m.getX(i), m.getY(i), m.getZ(i));
    const key = v.map((n) => Math.round(n * 50)).join(",");
    for (let k = 0; k < 6; k++) v.push(cat0[i] === k ? 1 : 0);
    v.push(meanY0[i]);
    let j = ids.get(key);
    if (j === undefined) { j = V.length; ids.set(key, j); V.push(v); cnt.push(1); }
    else { for (let k = C; k < S; k++) V[j][k] += v[k]; cnt[j]++; }
    remap.push(j);
  }
  V.forEach((v, j) => { for (let k = C; k < S; k++) v[k] /= cnt[j]; if (v[C + 5] > 0) for (let k = 0; k < 6; k++) v[C + k] = k === 5 ? 1 : 0; });
  const I0 = src.index; let F: number[] = [];
  for (let i = 0; i < (I0 ? I0.count : P.count); i += 3) F.push(remap[I0 ? I0.getX(i) : i], remap[I0 ? I0.getX(i + 1) : i + 1], remap[I0 ? I0.getX(i + 2) : i + 2]);
  const parents = F.slice();   // lưới gốc + toạ độ trọng tâm của từng mặt con: giáp ngựa vẽ viền theo đây
  let pat: number[][][] = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]]];
  const half = (p: number[], q: number[]) => p.map((x, i) => (x + q[i]) / 2);
  for (let L = 0; L < levels; L++) pat = pat.flatMap(([a, b, c]) => { const ab = half(a, b), bc = half(b, c), ca = half(c, a); return [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]]; });
  let verts = V;
  const mix = (list: [number[], number][]) => { const o = new Array<number>(S).fill(0); for (const [v, w] of list) for (let k = 0; k < S; k++) o[k] += v[k] * w; return o; };
  for (let L = 0; L < levels; L++) {
    const edges = new Map<string, { a: number; b: number; opp: number[]; id: number }>(), nb = verts.map(() => new Set<number>()), border = new Set<number>();
    const ek = (a: number, b: number) => (a < b ? a + "_" + b : b + "_" + a);
    for (let f = 0; f < F.length; f += 3) for (let k = 0; k < 3; k++) {
      const a = F[f + k], b = F[f + (k + 1) % 3], c = F[f + (k + 2) % 3], key = ek(a, b);
      let e = edges.get(key); if (!e) edges.set(key, e = { a, b, opp: [], id: 0 });
      e.opp.push(c); nb[a].add(b); nb[b].add(a);
    }
    for (const e of edges.values()) if (e.opp.length !== 2) { border.add(e.a); border.add(e.b); }
    const out = verts.map((v, i) => {
      const n = nb[i].size; if (border.has(i) || n < 3) return v;
      const beta = 0.6 * (n === 3 ? 3 / 16 : 3 / (8 * n));   // làm mềm nhẹ hơn Loop chuẩn để chân / tai không bị teo
      return mix([[v, 1 - n * beta], ...[...nb[i]].map((j): [number[], number] => [verts[j], beta])]);
    });
    for (const e of edges.values()) {
      e.id = out.length;
      const two = e.opp.length === 2;
      out.push(mix(two ? [[verts[e.a], 0.375], [verts[e.b], 0.375], [verts[e.opp[0]], 0.125], [verts[e.opp[1]], 0.125]] : [[verts[e.a], 0.5], [verts[e.b], 0.5]]));
    }
    const G: number[] = [];   // 4 mặt con của một mặt nằm liền nhau (horseGear dựa vào đó)
    for (let f = 0; f < F.length; f += 3) {
      const [a, b, c] = [F[f], F[f + 1], F[f + 2]], ab = edges.get(ek(a, b))!.id, bc = edges.get(ek(b, c))!.id, ca = edges.get(ek(c, a))!.id;
      G.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
    }
    verts = out; F = G;
  }
  const n = verts.length, geo = new THREE.BufferGeometry(), cat = new Uint8Array(n), meanY = new Float32Array(n);
  const attr = (size: number, fn: (v: number[], k: number) => number) => { const a = new Float32Array(n * size); verts.forEach((v, i) => { for (let k = 0; k < size; k++) a[i * size + k] = fn(v, k); }); return new THREE.BufferAttribute(a, size); };
  verts.forEach((v, i) => { let best = 0; for (let k = 1; k < 6; k++) if (v[C + k] > v[C + best]) best = k; cat[i] = best; meanY[i] = v[C + 6]; });
  geo.setIndex(F);
  geo.setAttribute("position", attr(3, (v, k) => v[k]));
  geo.setAttribute("aRest", attr(3, (v, k) => v[k] + v[3 + (nM - 1) * 3 + k]));   // tư thế đứng: map bám theo da
  geo.setAttribute("aW", attr(6, (v, k) => v[C + k]));
  geo.setAttribute("aMat", attr(4, (v, k) => v[C + [3, 2, 1, 5][k]]));             // bờm · da mõm · móng · mắt
  geo.morphAttributes.position = MP.map((_, m) => attr(3, (v, k) => v[3 + m * 3 + k]));
  geo.morphTargetsRelative = true;
  geo.computeVertexNormals();
  sculpt(geo); geo.computeVertexNormals();
  // pháp tuyến cho từng morph để bóng đổ mịn khi ngựa chuyển động
  const base = geo.attributes.normal.array, tmp = new THREE.BufferGeometry(); tmp.setIndex(F);
  geo.morphAttributes.normal = geo.morphAttributes.position.map((d) => {
    const p = new Float32Array(n * 3); for (let i = 0; i < p.length; i++) p[i] = (geo.attributes.position.array[i] as number) + (d.array[i] as number);
    tmp.setAttribute("position", new THREE.BufferAttribute(p, 3)); tmp.computeVertexNormals();
    const q = tmp.attributes.normal.array, o = new Float32Array(n * 3); for (let i = 0; i < o.length; i++) o[i] = (q[i] as number) - (base[i] as number);
    return new THREE.BufferAttribute(o, 3);
  });
  geo.userData = { fpp: 4 ** levels, parents, bary: pat.flat(2) };
  return { geo, cat, meanY };
}

/* ───── map (lặp liền mạch): R = lông ngắn · G = sợi bờm / đuôi · B = da sần · A = vân móng ───── */
const N = 256;
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function layer(count: number, len: number, jit: number, amp: number) {
  const a = new Float32Array(N * N).fill(128);
  for (let s = 0; s < count; s++) {
    const x = rnd() * N, y = rnd() * N, ang = (rnd() - 0.5) * jit, l = len * (0.5 + rnd()), v = (rnd() - 0.5) * 2 * amp;
    for (let t = 0; t < l; t++) {
      const i = ((Math.round(y + Math.sin(ang) * t) & (N - 1)) * N) + (Math.round(x + Math.cos(ang) * t) & (N - 1));
      a[i] += v * Math.sin(Math.PI * (t + 0.5) / l);
    }
  }
  return a;
}
function tex(ch: Float32Array[]) {
  const d = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) for (let k = 0; k < 4; k++) d[i * 4 + k] = Math.max(0, Math.min(255, ch[k][i]));
  const t = new THREE.DataTexture(d, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
const leather = layer(5200, 4, 6.3, 55);
const coatMap = tex([layer(6500, 16, 0.35, 62), layer(2600, 60, 0.18, 75), leather, layer(900, 70, 0.06, 45)]);
const soft = leather.map((v) => 225 + (v - 128) * 0.45);
export const leatherMap = tex([soft, soft, soft, new Float32Array(N * N).fill(255)]);
leatherMap.colorSpace = THREE.SRGBColorSpace;

/** Gắn map vào shader thân ngựa: chiếu 3 mặt theo tư thế đứng, đổi màu + độ gồ + độ bóng theo vùng. */
export function injectCoat(sh: THREE.WebGLProgramParametersWithUniforms) {
  sh.uniforms.uCoatMap = { value: coatMap };
  sh.vertexShader = "attribute vec3 aRest; attribute vec4 aMat; varying vec3 vRs, vRn; varying vec4 vMat;\n" + sh.vertexShader
    .replace("#include <begin_vertex>", "#include <begin_vertex>\n vRs = aRest; vMat = aMat; vRn = normal;");
  sh.fragmentShader = `uniform sampler2D uCoatMap; varying vec3 vRs, vRn; varying vec4 vMat; float gH = 0.0;
    vec4 tri(float s) {
      vec3 w = pow(abs(normalize(vRn)), vec3(4.0)); w /= w.x + w.y + w.z;
      vec2 side = mix(vRs.yz, vRs.zy + vec2(0.0, vRs.z * 0.18), step(70.0, vRs.y));
      return texture2D(uCoatMap, side / s) * w.x + texture2D(uCoatMap, vRs.zx / s) * w.y + texture2D(uCoatMap, vRs.yx / s) * w.z;
    }
  ` + sh.fragmentShader
    .replace("#include <color_fragment>", `#include <color_fragment>
      {
        float fur = tri(62.0).r - 0.5, hair = tri(70.0).g - 0.5, skin = tri(22.0).b - 0.5, horn = tri(30.0).a - 0.5;
        float coat = clamp(1.0 - vMat.x - vMat.y - vMat.z - vMat.w, 0.0, 1.0);
        gH = fur * coat + hair * vMat.x * 1.8 + skin * vMat.y + horn * vMat.z * 0.8;
        diffuseColor.rgb *= 1.0 + gH * 0.65 + (tri(190.0).b - 0.5) * 0.35 * coat;
      }`)
    .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
      roughnessFactor = mix(mix(mix(mix(0.68, 0.48, vMat.x), 0.55, vMat.y), 0.34, vMat.z), 0.06, vMat.w);`)
    .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      {
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
        float det = dot(sx, r1);
        vec3 grad = sign(det) * (dFdx(gH) * r1 + dFdy(gH) * r2);
        normal = normalize(abs(det) * normal - grad * 0.005);
      }`);
}

/** Khối cơ: đẩy đỉnh theo pháp tuyến quanh các điểm giải phẫu (toạ độ đứng). [z, y, bán kính, độ nổi] */
const MUSCLE = [[30, 98, 24, 4.5], [14, 112, 13, -1.6], [42, 82, 17, 3], [-68, 106, 30, 5.5], [-55, 80, 16, 2.5], [-40, 100, 15, -2.2], [-20, 82, 30, 2.5], [22, 66, 11, 2], [-82, 66, 11, 2], [68, 128, 10, 1.8]];
export function sculpt(geo: THREE.BufferGeometry) {
  const P = geo.attributes.position, Nr = geo.attributes.normal, R = geo.attributes.aRest;
  for (let i = 0; i < P.count; i++) {
    let d = 0;
    for (const [z, y, r, h] of MUSCLE) d += h * Math.exp(-((R.getZ(i) - z) ** 2 + (R.getY(i) - y) ** 2) / (r * r * 0.5));
    P.setXYZ(i, P.getX(i) + Nr.getX(i) * d, P.getY(i) + Nr.getY(i) * d * 0.4, P.getZ(i) + Nr.getZ(i) * d * 0.4);
  }
}

/** Bờm + đuôi: dải sợi mảnh mọc từ vùng bờm / đuôi; mỗi sợi chép morph của gốc nên chạy theo hoạt ảnh. Dùng chung cho mọi con. */
let hairGeo: THREE.BufferGeometry | null = null;
export function buildHair(geo: THREE.BufferGeometry, cat: Uint8Array) {
  if (hairGeo) return hairGeo;
  const P = geo.attributes.position, Nr = geo.attributes.normal, R = geo.attributes.aRest, MP = geo.morphAttributes.position, I = geo.index!;
  const mane: number[] = [], tail: number[] = [];
  for (let f = 0; f < I.count; f += 3) {
    const v = [I.getX(f), I.getX(f + 1), I.getX(f + 2)];
    if (v.every((i) => cat[i] === 3)) (R.getZ(v[0]) < -95 ? tail : mane).push(v[0], v[1], v[2]);
  }
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [], mor: number[][] = MP.map(() => []), SEG = 5;
  const grow = (roots: number[], count: number, len: number, w: number, isTail: boolean) => {
    for (let s = 0; s < count && roots.length; s++) {
      const r = roots[Math.floor(rnd() * roots.length)], side = isTail ? rnd() - 0.5 : (rnd() < 0.8 ? 1 : -1);
      const p = [P.getX(r) + (rnd() - 0.5) * 3, P.getY(r) + (rnd() - 0.5) * 3, P.getZ(r) + (rnd() - 0.5) * 3];
      const d = isTail ? [side * 0.35, -0.35, -0.9] : [side * 0.75, 0.25, -0.5], l = len * (0.55 + rnd() * 0.75) / SEG, shade = 0.65 + rnd() * 0.7, base = pos.length / 3;
      for (let k = 0; k <= SEG; k++) {
        const h = w * (1 - k / (SEG + 0.4));
        for (const e of [-1, 1]) {
          pos.push(p[0], p[1] + (isTail ? e * h * 0.5 : 0), p[2] + e * h);
          nor.push(Nr.getX(r), Nr.getY(r), Nr.getZ(r)); col.push(shade, shade, shade);
          MP.forEach((m, j) => mor[j].push(m.getX(r), m.getY(r), m.getZ(r)));
        }
        d[1] -= isTail ? 0.34 : 0.4; d[0] *= 0.86;
        const n = Math.hypot(d[0], d[1], d[2]);
        for (let a = 0; a < 3; a++) p[a] += (d[a] / n) * l + (rnd() - 0.5) * 0.9 + (a === 0 ? Math.sin(k * 1.9 + s % 17) * 1.1 : 0);
        if (k < SEG) { const q = base + k * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
      }
    }
  };
  grow(mane, TOUCH ? 350 : 1100, 30, 0.75, false);
  grow(tail, TOUCH ? 220 : 700, 70, 0.95, true);
  const g = new THREE.BufferGeometry(), a = (x: number[]) => new THREE.Float32BufferAttribute(x, 3);
  g.setIndex(idx); g.setAttribute("position", a(pos)); g.setAttribute("normal", a(nor)); g.setAttribute("color", a(col));
  g.morphAttributes.position = mor.map(a); g.morphTargetsRelative = true;
  return (hairGeo = g);
}
