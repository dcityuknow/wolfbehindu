import * as THREE from "three";

/**
 * NẤM MÂY HẠT NHÂN dạng hạt mềm (billboard instanced, 1 draw call):
 *  0 quả cầu lửa · 1 thân cột · 2 mũ nấm (xoáy tròn kiểu torus: giữa dâng lên, mép cuộn xuống) · 3 sóng bụi sát đất (base surge).
 * Vị trí tính trong vertex shader từ hạt giống + vài uniform do knightbomb.ts cập nhật mỗi khung. Màu theo "nhiệt": trắng → vàng → cam → đỏ sẫm → khói nâu xám.
 * Pha trộn premultiplied (ONE, ONE_MINUS_SRC_ALPHA): phần lửa phát sáng cộng dồn, phần khói che khuất.
 */
const N = [260, 520, 1100, 420], OFF = [0, N[0], N[0] + N[1], N[0] + N[1] + N[2]], TOTAL = N[0] + N[1] + N[2] + N[3];

const VERT = /* glsl */ `
attribute vec4 aSeed; attribute float aKind;
uniform vec3 uBase, uFireC, uCapC; uniform vec4 uShape, uHeat, uAlpha; uniform float uA, uFire, uStemTop, uStemR, uCapR, uCapr, uSurgeR, uSurgeH;
varying vec2 vUv; varying vec4 vSeed; varying float vHeat, vAlpha, vKind, vDepth;
void main(){
  vec4 s = aSeed; float k = aKind; vec3 c; float size, heat, alpha;
  if (k < .5) {                              // quả cầu lửa
    vec3 d = normalize(vec3(s.x - .5, s.y - .5, s.z - .5) + vec3(.0001));
    float r = uFire * (.15 + .85 * pow(s.w, .6));
    c = uFireC + d * r; size = uFire * .62; heat = uHeat.x * (1. - .45 * r / max(uFire, 1.)); alpha = uAlpha.x;
  } else if (k < 1.5) {                      // thân cột
    float u = pow(s.x, .85), y = uBase.y + u * (uStemTop - uBase.y), ang = s.z * 6.2832 + uA * .5 * (1. - u) + u * 3.;
    float r = uStemR * sqrt(s.y) * (1. + .5 * sin(u * 9. + uA * .7 + s.w * 6.)) * (1.25 - .45 * u);
    c = vec3(uBase.x + cos(ang) * r, y, uBase.z + sin(ang) * r); size = uStemR * (1.5 + 1.2 * s.w); heat = uHeat.y * (.7 + .3 * (1. - u)); alpha = uAlpha.y;
  } else if (k < 2.5) {                      // mũ nấm: torus xoáy
    float th = s.x * 6.2832, ph = s.y * 6.2832 + uA * .55 * (.6 + .8 * s.w);
    float R = uCapR * (.3 + .7 * sqrt(s.z)), rr = uCapr * (.55 + .45 * s.w);
    float rad = R + rr * cos(ph) * .75;
    c = uCapC + vec3(cos(th) * rad, rr * sin(ph) * .85 + (1. - R / max(uCapR, 1.)) * uCapr * .9, sin(th) * rad);
    size = uCapr * (.85 + .7 * s.w); heat = uHeat.z * (.55 + .45 * (1. - R / max(uCapR, 1.))) * (.7 + .5 * (.5 + .5 * sin(ph))); alpha = uAlpha.z;
  } else {                                   // sóng bụi sát đất
    float r = uSurgeR * (.35 + .65 * sqrt(s.x)), ang = s.y * 6.2832;
    c = vec3(uBase.x + cos(ang) * r, uBase.y + 2. + s.z * uSurgeH * (1. - .5 * r / max(uSurgeR, 1.)), uBase.z + sin(ang) * r);
    size = uSurgeH * (1.4 + s.w * 1.6) + 6.; heat = uHeat.w * (1. - r / max(uSurgeR, 1.)); alpha = uAlpha.w;
  }
  float rot = s.w * 31.4 + uA * (s.z - .5) * .6, cr = cos(rot), sr = sin(rot);
  vec2 q = vec2(position.x * cr - position.y * sr, position.x * sr + position.y * cr);
  vec4 mv = viewMatrix * vec4(c, 1.); mv.xy += q * size * 2.;
  vDepth = -mv.z; gl_Position = projectionMatrix * mv;
  vUv = position.xy * 2.; vSeed = s; vHeat = heat; vAlpha = alpha; vKind = k;
}`;
const FRAG = /* glsl */ `
varying vec2 vUv; varying vec4 vSeed; varying float vHeat, vAlpha, vKind, vDepth;
float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1., 1.)), f.x), f.y); }
vec3 fireCol(float t){   // t: 0 = nguội (khói) .. 1 = trắng nóng
  vec3 smoke = mix(vec3(.30, .25, .21), vec3(.62, .48, .34), clamp(t * 3., 0., 1.));
  vec3 red = vec3(.95, .22, .05), org = vec3(1., .5, .12), yel = vec3(1., .82, .38), wht = vec3(1., .97, .88);
  vec3 c = mix(smoke, red, smoothstep(.18, .38, t)); c = mix(c, org, smoothstep(.38, .55, t)); c = mix(c, yel, smoothstep(.55, .75, t)); return mix(c, wht, smoothstep(.75, .95, t));
}
void main(){
  float r2 = dot(vUv, vUv); if (r2 > 1.) discard;
  vec2 p = vUv * 2.4 + vSeed.xy * 40.;
  float n = vn(p) * .55 + vn(p * 2.1 + 7.) * .3 + vn(p * 4.3 + 3.) * .15;
  float a = pow(1. - r2, 1.4) * (.35 + 1.15 * n); a = clamp(a, 0., 1.) * vAlpha;
  a *= smoothstep(8., 70., vDepth);                       // không che kín màn hình khi camera sát hạt
  float heat = clamp(vHeat * (.75 + .5 * n), 0., 1.2);
  vec3 col = fireCol(heat);
  float shade = .55 + .6 * vSeed.z;                       // khói: từng cụm sáng/tối khác nhau
  col *= mix(shade, 1., smoothstep(.3, .7, heat));
  float glow = smoothstep(.3, 1., heat);
  gl_FragColor = vec4(col * a * (1. + 1.6 * glow), a * (1. - .55 * glow));   // phần nóng: cộng sáng (alpha thấp), phần nguội: che khuất
}`;

export interface NukeCloud {
  group: THREE.Group;
  /** a = giây kể từ vụ nổ · base = chân cột (mặt đất) · c = tâm quả bom */
  update(a: number, base: THREE.Vector3, c: THREE.Vector3, fade: number): void;
  dispose(): void;
}
export function createNukeCloud(): NukeCloud {
  const geo = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1);
  geo.index = q.index; geo.setAttribute("position", q.getAttribute("position"));
  const seed = new Float32Array(TOTAL * 4), kind = new Float32Array(TOTAL);
  let ix = 0; for (let k = 0; k < 4; k++) for (let i = 0; i < N[k]; i++, ix++) { kind[ix] = k; for (let j = 0; j < 4; j++) seed[ix * 4 + j] = Math.random(); seed[ix * 4 + (k === 0 ? 3 : 0)] = (i + Math.random()) / N[k]; }
  // (trục chính của mỗi loại được phân đều theo chỉ số để các hạt phủ kín, các trục còn lại ngẫu nhiên)
  geo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seed, 4)); geo.setAttribute("aKind", new THREE.InstancedBufferAttribute(kind, 1)); geo.instanceCount = TOTAL;
  const U = {
    uBase: { value: new THREE.Vector3() }, uFireC: { value: new THREE.Vector3() }, uCapC: { value: new THREE.Vector3() }, uShape: { value: new THREE.Vector4() },
    uHeat: { value: new THREE.Vector4() }, uAlpha: { value: new THREE.Vector4() }, uA: { value: 0 }, uFire: { value: 1 }, uStemTop: { value: 0 }, uStemR: { value: 1 }, uCapR: { value: 1 }, uCapr: { value: 1 }, uSurgeR: { value: 1 }, uSurgeH: { value: 1 },
  };
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, depthTest: true, fog: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 6;
  const group = new THREE.Group(); group.add(mesh);
  const ez = (k: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, k)), 3), cl = (k: number) => Math.min(1, Math.max(0, k));
  return {
    group,
    update(a, base, c, fade) {
      U.uA.value = a; U.uBase.value.copy(base);
      const fr = 40 + 210 * ez(a / 2.6);                                              // quả cầu lửa phồng ra rồi bị nuốt vào mũ nấm
      U.uFire.value = fr; U.uFireC.value.set(c.x, c.y + 70 * ez(a / 5), c.z);
      const capY = c.y + 50 + 330 * ez(a / 22);
      U.uCapC.value.set(c.x, capY, c.z); U.uCapR.value = 30 + 175 * ez(a / 12); U.uCapr.value = 26 + 72 * ez(a / 14);
      U.uStemTop.value = capY - 14; U.uStemR.value = 16 + 20 * ez(a / 12);
      U.uSurgeR.value = 700 * ez(a / 12) + 8; U.uSurgeH.value = 16 + 20 * ez(a / 9);
      const fireFade = 1 - cl((a - 3) / 6);
      U.uHeat.value.set(Math.max(0, 1.1 - a / 9), Math.pow(Math.max(0, 1 - a / 17), 0.7) + 0.05, Math.pow(Math.max(0, 1 - a / 24), 0.9) + 0.06, 0.5 * Math.max(0, 1 - a / 8));
      U.uAlpha.value.set(0.9 * fireFade * fade, 0.7 * cl(a / 0.6) * fade, 0.62 * cl((a - 0.2) / 1.0) * fade, 0.32 * cl(a / 0.6) * fade);
    },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}
