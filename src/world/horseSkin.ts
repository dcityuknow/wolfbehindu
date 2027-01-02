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
const MUSCLE = [[30, 98, 24, 4.5], [14, 112, 13, -1.6], [42, 82, 17, 3], [-68, 106, 30, 5.5], [-55, 80, 16, 2.5], [-40, 100, 15, -2.2], [-20, 82, 30, 0], [22, 66, 11, 2], [-82, 66, 11, 2], [68, 128, 10, 1.8]];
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
  growTail(TOUCH ? 300 : 900);
  /** Đuôi: các lọn chạy dọc sống đuôi rồi buông xuống; gốc gọn, giữa phồng, chóp thon. Mỗi đốt lông theo morph của đốt đuôi gần nó. */
  function growTail(count: number) {
    if (!tail.length) return;
    const at = (i: number) => [R.getX(i), R.getY(i), R.getZ(i)], dock = at(tail.reduce((a, b) => (R.getZ(b) > R.getZ(a) ? b : a)));
    const dist = (i: number) => Math.hypot(...at(i).map((v, a) => v - dock[a])), far = Math.max(...tail.map(dist)), B = 7;
    const spine: { p: number[]; m: number[][] }[] = [];   // m = độ dời từ tư thế đứng theo từng morph (trung bình cả đốt)
    for (let b = 0; b < B; b++) {
      const vs = tail.filter((i) => Math.min(B - 1, Math.floor((dist(i) / far) * B)) === b);
      if (!vs.length) continue;
      const p = [0, 1, 2].map((a) => vs.reduce((t, i) => t + at(i)[a], 0) / vs.length);
      const avg = (fn: (i: number) => number[]) => [0, 1, 2].map((c) => vs.reduce((t, i) => t + fn(i)[c], 0) / vs.length);
      const st = avg((i) => [P.getX(i) - R.getX(i), P.getY(i) - R.getY(i), P.getZ(i) - R.getZ(i)]);
      spine.push({ p, m: [st, ...MP.map((m) => avg((i) => [m.getX(i), m.getY(i), m.getZ(i)]))] });
    }
    // nối dài chóp: đi tiếp theo hướng của đuôi (hơi rủ), chuyển động cũng ngoại suy theo
    const tip = spine[spine.length - 1], pre = spine[Math.max(0, spine.length - 3)];
    for (const e of [0.7, 1.4]) spine.push({ p: [0, tip.p[1] + (tip.p[1] - pre.p[1]) * e - 6 * e, tip.p[2] + (tip.p[2] - pre.p[2]) * e], m: tip.m.map((d, j) => d.map((x, c) => x + (x - pre.m[j][c]) * e * 0.45)) });
    const clumps = Array.from({ length: 16 }, () => [rnd() * 6.283, Math.sqrt(rnd()), 0.72 + rnd() * 0.28]), S = 10;
    for (let s = 0; s < count; s++) {
      const [ang, rad, end] = clumps[s % clumps.length], a1 = ang + (rnd() - 0.5) * 1.1, r1 = rad + (rnd() - 0.5) * 0.35;
      const t0 = rnd() * rnd() * 0.5, t1 = Math.min(1, end + (rnd() - 0.5) * 0.34), shade = 0.3 + rnd() * rnd() * 1.5, base = pos.length / 3;
      for (let k = 0; k <= S; k++) {
        const t = t0 + (t1 - t0) * (k / S), u = t * (spine.length - 1), i = Math.min(spine.length - 2, Math.floor(u)), f = u - i, A = spine[i], C = spine[i + 1];
        const fat = (2.5 + 11 * Math.sin(Math.PI * Math.min(1, t * 0.95)) ** 0.8) * r1, wave = Math.sin(t * 9 + ang) * 2.4 * t + Math.sin(t * 13 + s) * 1.8 * t;
        const M = A.m.map((d, j) => d.map((x, c) => x + (C.m[j][c] - x) * f));
        const q = [0, 1, 2].map((a) => A.p[a] + (C.p[a] - A.p[a]) * f);
        q[0] += Math.cos(a1) * fat * 0.8 + wave; q[1] += Math.sin(a1) * fat * 0.45; q[2] += Math.sin(a1) * fat * 0.75;
        const h = 0.7 * (1 - (k / (S + 0.5)) ** 2);
        for (const e of [-1, 1]) {
          pos.push(q[0] + M[0][0], q[1] + M[0][1] + e * h * 0.5, q[2] + M[0][2] + e * h);
          nor.push(Math.cos(a1), 0.2 + (s % 7) * 0.12, Math.sin(a1) * 0.6); col.push(shade, shade, shade);
          MP.forEach((_, j) => mor[j].push(M[j + 1][0], M[j + 1][1], M[j + 1][2]));
        }
        if (k < S) { const n = base + k * 2; idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
      }
    }
  }
  const g = new THREE.BufferGeometry(), a = (x: number[]) => new THREE.Float32BufferAttribute(x, 3);
  g.setIndex(idx); g.setAttribute("position", a(pos)); g.setAttribute("normal", a(nor)); g.setAttribute("color", a(col));
  g.morphAttributes.position = mor.map(a); g.morphTargetsRelative = true;
  return (hairGeo = g);
}

/** Vó: móng sừng loe + túm lông cổ chân, dựng cho từng chân rồi xoay / dời cứng theo từng morph. Dùng chung. */
let hoofGeo: { hoof: THREE.BufferGeometry; feather: THREE.BufferGeometry } | null = null;
export function buildHooves(geo: THREE.BufferGeometry, cat: Uint8Array) {
  if (hoofGeo) return hoofGeo;
  const P = geo.attributes.position, R = geo.attributes.aRest, MP = geo.morphAttributes.position;
  const legs: number[][] = [[], [], [], []];
  for (let i = 0; i < P.count; i++) if (cat[i] === 1) legs[(R.getX(i) > 0 ? 1 : 0) + (R.getZ(i) > -30 ? 2 : 0)].push(i);
  type Out = { pos: number[]; col: number[]; idx: number[]; mor: number[][] };
  const make = (): Out => ({ pos: [], col: [], idx: [], mor: MP.map(() => []) }), horn = make(), fur = make();
  for (const vs of legs) {
    if (!vs.length) continue;
    const mean = (f: (i: number) => number[]) => [0, 1, 2].map((a) => vs.reduce((t, i) => t + f(i)[a], 0) / vs.length);
    const rest = (i: number) => [R.getX(i), R.getY(i), R.getZ(i)], c = mean(rest), minY = Math.min(...vs.map((i) => R.getY(i)));
    // mỗi tư thế: tâm vó + góc xoay trong mặt phẳng dọc (khớp bình phương tối thiểu)
    const pose = (f: (i: number) => number[]) => {
      const t = mean(f); let s = 0, k = 0;
      for (const i of vs) { const a = rest(i), b = f(i), u = a[1] - c[1], v = a[2] - c[2], x = b[1] - t[1], y = b[2] - t[2]; s += u * y - v * x; k += u * x + v * y; }
      const an = Math.atan2(s, k), cs = Math.cos(an), sn = Math.sin(an);
      return (q: number[]) => { const u = q[1] - c[1], v = q[2] - c[2]; return [q[0] - c[0] + t[0], t[1] + u * cs - v * sn, t[2] + u * sn + v * cs]; };
    };
    const base = (i: number) => [P.getX(i), P.getY(i), P.getZ(i)];
    const T0 = pose(base), TM = MP.map((m) => pose((i) => { const b = base(i); return [b[0] + m.getX(i), b[1] + m.getY(i), b[2] + m.getZ(i)]; }));
    const add = (o: Out, q: number[], shade: number) => {
      const p0 = T0(q); o.pos.push(...p0); o.col.push(shade, shade, shade);
      TM.forEach((T, j) => { const p = T(q); o.mor[j].push(p[0] - p0[0], p[1] - p0[1], p[2] - p0[2]); });
      return o.pos.length / 3 - 1;
    };
    // móng: [độ cao, bán kính, đậm nhạt] từ đáy lên vành
    const rings = [[0, 0.1, 0.35], [0, 6.6, 0.45], [0.8, 7.2, 1], [3, 6.4, 0.8], [3.5, 6.3, 1.05], [6, 5.5, 0.85], [8.2, 4.9, 1], [8.6, 5.4, 1.7], [10.2, 4.8, 1.5], [10.6, 2.5, 0.6]], N2 = 22, start = horn.pos.length / 3;
    for (const [y, r, sh] of rings) for (let k = 0; k < N2; k++) {
      const a = (k / N2) * Math.PI * 2, front = Math.cos(a);
      add(horn, [c[0] + Math.sin(a) * r * 1.1, minY + y * 1.2, c[2] + front * r * 1.3 + (1 - y / 10.6) * 2.2], sh * (0.9 + 0.2 * ((k * 7) % 3) / 2));
    }
    for (let j = 0; j < rings.length - 1; j++) for (let k = 0; k < N2; k++) {
      const a = start + j * N2 + k, b = start + j * N2 + (k + 1) % N2;
      horn.idx.push(a, b, a + N2, b, b + N2, a + N2);
    }
    // lông phủ cổ chân
    for (let s = 0; s < (TOUCH ? 60 : 160); s++) {
      const a = rnd() * Math.PI * 2, back = 0.65 - 0.35 * Math.cos(a), len = (3.5 + rnd() * 5) * (0.6 + back), shade = 0.6 + rnd() * 0.75, top = 14 + rnd() * 4;
      let prev: number[] = [];
      for (let k = 0; k <= 4; k++) {
        const t = k / 4, r = 2.8 + Math.sin(t * 2.2) * 4.6, w = 0.75 * (1 - t * 0.9);
        const cur = [-1, 1].map((e) => add(fur, [c[0] + Math.sin(a) * r + Math.cos(a) * w * e, minY + top - len * t, c[2] + Math.cos(a) * r - Math.sin(a) * w * e + 1], shade * (1 - 0.25 * (1 - t))));
        if (k) fur.idx.push(prev[0], prev[1], cur[0], prev[1], cur[1], cur[0]);
        prev = cur;
      }
    }
  }
  const done = (o: Out) => {
    const g = new THREE.BufferGeometry(), a = (x: number[]) => new THREE.Float32BufferAttribute(x, 3);
    g.setIndex(o.idx); g.setAttribute("position", a(o.pos)); g.setAttribute("color", a(o.col));
    g.morphAttributes.position = o.mor.map(a); g.morphTargetsRelative = true; g.computeVertexNormals();
    return g;
  };
  return (hoofGeo = { hoof: done(horn), feather: done(fur) });
}

/** Mắt: nhãn cầu hình hạnh + mí + lông mi + đốm sáng; kèm dải lửa (chỉ bật khi mặc giáp phát sáng). Dùng chung. */
let eyeGeo: { eye: THREE.BufferGeometry; lid: THREE.BufferGeometry; glint: THREE.BufferGeometry; fire: THREE.BufferGeometry } | null = null;
export function buildEyes(geo: THREE.BufferGeometry, cat: Uint8Array) {
  if (eyeGeo) return eyeGeo;
  const P = geo.attributes.position, R = geo.attributes.aRest, Nr = geo.attributes.normal, MP = geo.morphAttributes.position;
  type Out = { pos: number[]; col: number[]; idx: number[]; mor: number[][] };
  const make = (): Out => ({ pos: [], col: [], idx: [], mor: MP.map(() => []) }), eye = make(), lid = make(), glint = make(), fire = make();
  for (const side of [-1, 1]) {
    const vs: number[] = []; for (let i = 0; i < P.count; i++) if (cat[i] === 5 && Math.sign(R.getX(i)) === side) vs.push(i);
    if (!vs.length) continue;
    const mean = (f: (i: number) => number[]) => [0, 1, 2].map((a) => vs.reduce((t, i) => t + f(i)[a], 0) / vs.length);
    const rest = (i: number) => [R.getX(i), R.getY(i), R.getZ(i)], c = mean(rest);
    const pose = (f: (i: number) => number[]) => {
      const t = mean(f); let s = 0, k = 0;
      for (const i of vs) { const a = rest(i), b = f(i), u = a[1] - c[1], v = a[2] - c[2], x = b[1] - t[1], y = b[2] - t[2]; s += u * y - v * x; k += u * x + v * y; }
      const cs = Math.cos(Math.atan2(s, k)), sn = Math.sin(Math.atan2(s, k));
      return (q: number[]) => { const u = q[1] - c[1], v = q[2] - c[2]; return [q[0] - c[0] + t[0], t[1] + u * cs - v * sn, t[2] + u * sn + v * cs]; };
    };
    const base = (i: number) => [P.getX(i), P.getY(i), P.getZ(i)], T0 = pose(base);
    const TM = MP.map((m) => pose((i) => { const b = base(i); return [b[0] + m.getX(i), b[1] + m.getY(i), b[2] + m.getZ(i)]; }));
    const n = new THREE.Vector3(...mean((i) => [Nr.getX(i), Nr.getY(i), Nr.getZ(i)])).normalize();
    const fw = new THREE.Vector3(0, -0.35, 1).addScaledVector(n, -n.dot(new THREE.Vector3(0, -0.35, 1))).normalize(), up = new THREE.Vector3().crossVectors(fw, n).normalize();
    if (up.y < 0) up.negate();
    /** (u dọc mắt, v lên, d nổi ra khỏi mặt) → toạ độ mẫu */
    // mặt da quanh mắt: bắn tia vào lưới để mắt áp đúng theo đầu (d = độ nổi trên da)
    const I = geo.index!, C = new THREE.Vector3(c[0], c[1], c[2]), tris: THREE.Vector3[][] = [];
    for (let f = 0; f < I.count; f += 3) {
      const t = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(R as THREE.BufferAttribute, I.getX(f + k)));
      if (t[0].distanceTo(C) < 14) tris.push(t);
    }
    const ray = new THREE.Ray(), hit = new THREE.Vector3();
    const at = (u: number, v: number, d: number) => {
      ray.origin.copy(C).addScaledVector(fw, u).addScaledVector(up, v).addScaledVector(n, 12); ray.direction.copy(n).negate();
      let best = 12;
      for (const [a, b, e] of tris) if (ray.intersectTriangle(a, b, e, false, hit)) best = Math.min(best, hit.distanceTo(ray.origin));
      return ray.origin.clone().addScaledVector(n, d - best).toArray();
    };
    const add = (o: Out, q: number[], rgb: number[]) => {
      const p0 = T0(q); o.pos.push(...p0); o.col.push(...rgb);
      TM.forEach((T, j) => { const p = T(q); o.mor[j].push(p[0] - p0[0], p[1] - p0[1], p[2] - p0[2]); });
      return o.pos.length / 3 - 1;
    };
    const K = 24, W = 3.3, H = 1.9;
    const almond = (k: number, s: number, d: number) => { const a = (k / K) * Math.PI * 2, y = Math.sin(a); return at(Math.cos(a) * W * s, Math.sign(y) * Math.abs(y) ** 1.25 * H * s, d); };
    const loft = (o: Out, rings: [number, number, number[]][]) => {
      const st = o.pos.length / 3;
      for (const [s, d, rgb] of rings) for (let k = 0; k < K; k++) add(o, almond(k, s, d), rgb);
      for (let j = 0; j < rings.length - 1; j++) for (let k = 0; k < K; k++) { const a = st + j * K + k, b = st + j * K + ((k + 1) % K); o.idx.push(a, b, a + K, b, b + K, a + K); }
    };
    // đồng tử ngang → tròng hổ phách → viền sẫm
    loft(eye, [[0.02, 0.75, [0.01, 0.005, 0]], [0.34, 0.72, [0.01, 0.005, 0]], [0.44, 0.68, [0.5, 0.23, 0.04]], [0.7, 0.55, [0.24, 0.09, 0.02]], [0.82, 0.45, [0.04, 0.015, 0.01]], [1, 0.25, [0.02, 0.01, 0.01]]]);
    loft(lid, [[0.97, 0.3, [0.05, 0.05, 0.05]], [1.14, 0.7, [0.4, 0.4, 0.4]], [1.34, 0.45, [0.55, 0.55, 0.55]], [1.6, 0.05, [0.7, 0.7, 0.7]]]);
    for (let s = 0; s < 16; s++) {   // lông mi trên
      const u = (s / 15 - 0.5) * W * 1.7, v = H * Math.cos((u / W) * 1.3) * 1.05;
      const a = add(lid, at(u - 0.18, v, 0.7), [0.02, 0.02, 0.02]), b = add(lid, at(u + 0.18, v, 0.7), [0.02, 0.02, 0.02]), t = add(lid, at(u - 1.1, v - 0.2, 1.3), [0.02, 0.02, 0.02]);
      lid.idx.push(a, b, t);
    }
    for (const [u, v, r] of [[0.9, 0.75, 0.42], [-0.8, -0.5, 0.18]]) {   // đốm phản chiếu
      const o = add(glint, at(u, v, 0.92), [1, 1, 1]), ring = Array.from({ length: 8 }, (_, k) => add(glint, at(u + Math.cos(k * 0.785) * r, v + Math.sin(k * 0.785) * r, 0.85), [1, 1, 1]));
      ring.forEach((p, k) => glint.idx.push(o, p, ring[(k + 1) % 8]));
    }
    for (let s = 0; s < 22; s++) {   // lưỡi lửa vuốt ra sau - lên trên
      const len = 9 + rnd() * rnd() * 26, y0 = (rnd() - 0.4) * H * 1.4, lift = 0.15 + rnd() * 0.75, w = 1 + rnd() * 1.5, ph = rnd() * 6;
      let prev: number[] = [];
      for (let k = 0; k <= 6; k++) {
        const t = k / 6, u = -0.5 - len * t, v = y0 + len * lift * t * t + Math.sin(t * 7 + ph) * 1.1 * t, h = w * (1 - t) + 0.05, glow = (1 - t) ** 1.2 * 0.55;
        const cur = [-1, 1].map((e) => add(fire, at(u, v + e * h, 1.2 + t * 4), [glow, glow, glow]));
        if (k) fire.idx.push(prev[0], prev[1], cur[0], prev[1], cur[1], cur[0]);
        prev = cur;
      }
    }
  }
  const done = (o: Out) => {
    const g = new THREE.BufferGeometry(), a = (x: number[]) => new THREE.Float32BufferAttribute(x, 3);
    g.setIndex(o.idx); g.setAttribute("position", a(o.pos)); g.setAttribute("color", a(o.col));
    g.morphAttributes.position = o.mor.map(a); g.morphTargetsRelative = true; g.computeVertexNormals();
    return g;
  };
  return (eyeGeo = { eye: done(eye), lid: done(lid), glint: done(glint), fire: done(fire) });
}
