import * as THREE from "three";

/**
 * ĐẢO VỠ VỤN + CHÌM (cảnh bom, knightbomb.ts).
 * Mọi vật liệu trong cảnh được "vá" shader đỉnh: khi COL.uBT > 0 (giây kể từ vụ nổ) mỗi đỉnh thuộc một MẢNH (ô Voronoi trên mặt phẳng XZ, mảnh gần tâm nổ nhỏ và bị hất mạnh hơn).
 * Mảnh đứng yên rung nhẹ cho tới khi sóng xung kích quét tới (trễ theo khoảng cách), rồi bị hất lên, nghiêng, rơi xuống biển và chìm dần. Toàn bộ chạy trên GPU,
 * không đụng tới dữ liệu khối (mesh đất đã gộp sẵn) nên không tốn CPU. Khối instanced (cây, hộp) dùng tâm của chính nó → vỡ nguyên khối; mesh thường dùng từng đỉnh; mesh có xương dùng gốc đối tượng.
 */
export const COL = { uBT: { value: -1 }, uGZ: { value: new THREE.Vector3() }, uShock: { value: 110 } };

const GLSL_FN = /* glsl */ `
uniform float uBT, uShock; uniform vec3 uGZ;
float cH(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 cH3(vec2 p){ return vec3(cH(p), cH(p + 17.3), cH(p + 41.7)); }
mat3 cRot(vec3 a, float g){ float c = cos(g), s = sin(g), o = 1. - c;
  return mat3(c + a.x*a.x*o, a.x*a.y*o + a.z*s, a.x*a.z*o - a.y*s,  a.x*a.y*o - a.z*s, c + a.y*a.y*o, a.y*a.z*o + a.x*s,  a.x*a.z*o + a.y*s, a.y*a.z*o - a.x*s, c + a.z*a.z*o); }
vec3 colShard(vec3 w, vec3 ref, out mat3 R){
  R = mat3(1.);
  float dg = length(ref.xz - uGZ.xz), cs = dg < 130. ? 9. : 26.;
  vec2 g = floor(ref.xz / cs), site = vec2(0.); float best = 1e9;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { vec2 c = g + vec2(float(i), float(j)); vec2 s = (c + .15 + .7 * vec2(cH(c + cs), cH(c + cs + 9.1))) * cs; float d = dot(ref.xz - s, ref.xz - s); if (d < best) { best = d; site = s; } }
  vec3 hh = cH3(site * .37 + cs);
  vec2 off = site - uGZ.xz; float d = length(off), tau = uBT - d / uShock;
  vec3 piv = vec3(site.x, 0., site.y);
  if (tau < 0.) { float a = clamp(1. + tau / 2.2, 0., 1.); a *= a; return w + vec3(sin(uBT * 38. + hh.x * 30.) * .14, sin(uBT * 47. + hh.y * 20.) * .3, sin(uBT * 41. + hh.z * 25.) * .14) * a; }
  float fall = 1. / (1. + d / 70.);
  vec2 dir = off / max(d, .01);
  float vy = (5. + 17. * hh.x) * (.35 + 1.7 * fall), vh = (2. + 9. * hh.y) * (.3 + 2.2 * fall), G = 15.;
  float t1 = 2. * vy / G, y;
  if (tau < t1) y = vy * tau - .5 * G * tau * tau;
  else { float s = tau - t1, T = 2.6 + 3.2 * hh.z; y = -(95. + 130. * hh.z) * (1. - exp(-s / T)) * smoothstep(0., .6, s) - 0. * s; }
  vec2 hx = dir * vh * 3.2 * (1. - exp(-tau / 3.5));
  vec3 ax = normalize(vec3(hh.y - .5, 0., hh.x - .5) + vec3(.001));
  float ang = (hh.x > .5 ? 1. : -1.) * (.14 + .7 * hh.z) * (1. + 1.6 * fall) * (1. - exp(-tau / 3.2));
  R = cRot(ax, ang);
  return piv + R * (w - piv) + vec3(hx.x, y, hx.y);
}`;

const VERT = /* glsl */ `
if (uBT > 0.) {
  vec4 cw = vec4(transformed, 1.);
  #ifdef USE_INSTANCING
    cw = instanceMatrix * cw;
  #endif
  cw = modelMatrix * cw; vec3 cref = cw.xyz;
  #ifdef USE_INSTANCING
    cref = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz;
  #endif
  #ifdef USE_SKINNING
    cref = (modelMatrix * vec4(0., 0., 0., 1.)).xyz;
  #endif
  mat3 cR; vec3 cnp = colShard(cw.xyz, cref, cR);
  mvPosition = viewMatrix * vec4(cnp, 1.); gl_Position = projectionMatrix * mvPosition;
  __NORMAL__
}`;
const NORMAL = "vNormal = normalize(mat3(viewMatrix) * (cR * (transpose(mat3(viewMatrix)) * vNormal)));";

const patched = new Set<THREE.Material>();
/** Vá shader mọi vật liệu đang có trong cảnh (trừ `skip`). Gọi sớm (lúc màn hình còn đen) vì biên dịch lại shader gây giật 1 nhịp. */
export function armCollapse(root: THREE.Object3D, skip: Set<THREE.Object3D>) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh; if (!mesh.isMesh || skip.has(o)) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (patched.has(m)) continue;
      if ((m as THREE.ShaderMaterial).isShaderMaterial || (m as THREE.MeshBasicMaterial).fog === false) continue;   // trời, trăng, mặt trời: không vỡ
      patched.add(m);
      const lit = (m as THREE.MeshStandardMaterial).isMeshStandardMaterial || (m as THREE.MeshLambertMaterial).isMeshLambertMaterial || (m as THREE.MeshPhongMaterial).isMeshPhongMaterial;
      const prev = m.onBeforeCompile, baseKey = m.customProgramCacheKey();   // khoá gốc tính TRƯỚC khi thay onBeforeCompile (mặc định nó là chuỗi hoá chính hàm đó)
      m.onBeforeCompile = (s, r) => {
        prev.call(m, s, r);
        s.uniforms.uBT = COL.uBT; s.uniforms.uGZ = COL.uGZ; s.uniforms.uShock = COL.uShock;
        s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\n" + GLSL_FN)
          .replace("#include <project_vertex>", "#include <project_vertex>\n" + VERT.replace("__NORMAL__", lit && !(m as THREE.MeshStandardMaterial).flatShading ? NORMAL : ""));
      };
      m.customProgramCacheKey = () => baseKey + "|col" + (lit ? "L" : "");
      m.needsUpdate = true;
    }
  });
}
