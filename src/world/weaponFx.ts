import * as THREE from "three";
import { FX_ELEMENTS, type FxElement, type WeaponFxLook } from "../profile/meleeShapes";

/**
 * HÀO QUANG + HIỆU ỨNG NGUYÊN TỐ trên vũ khí (cận chiến lẫn súng). Tự chạy hoạt ảnh bằng onBeforeRender nên hiện ở mọi nơi dựng mô hình:
 * trong ván (ngôi 1 / 3, người chơi khác), phòng thay đồ, ảnh vật phẩm. Chỉ hình ảnh, không đụng sát thương.
 * Bậc 1: hào quang nhịp thở · bậc 2: + hạt nguyên tố (sét: tia điện) · bậc 3: nhiều hơn + vòng sao xoắn quanh lưỡi.
 */
const COL: Record<FxElement, [number, number]> = {
  fire: [0xff2200, 0xff8a10], thunder: [0x3c8cff, 0xe8f6ff], ice: [0x35cfff, 0xe6ffff],
  venom: [0x22e030, 0xd8ff50], shadow: [0x8a20ff, 0xff50d8], holy: [0xffae18, 0xfff2b0],
};
/** [nâng lên (m/vòng đời), tốc độ vòng đời, toả ngang, xoáy] */
const MOTION: Record<FxElement, [number, number, number, number]> = {
  fire: [0.34, 1.5, 0.05, 0], thunder: [0.02, 3.2, 0.13, 0], ice: [-0.2, 0.55, 0.11, 0.4],
  venom: [-0.28, 0.8, 0.04, 0], shadow: [0.22, 0.6, 0.1, 1], holy: [0.1, 0.7, 0.12, 0.7],
};
export const fxColor = (el: FxElement) => COL[el][0];

const VERT = `
uniform float t, h, size, mode; uniform vec4 mo; attribute vec4 seed; varying float a; varying float mixk;
void main(){
  float s = length(modelMatrix[1].xyz);
  vec4 w = modelMatrix * vec4(position, 1.);
  float life = 0., ps = size;
  if (mode < .5) { a = .75 + .25 * sin(t * 3.5 + seed.x * 6.28); mixk = 0.; ps *= .9 + .2 * a; }
  else if (mode < 1.5) {
    life = fract(t * mo.y * (.7 + .6 * seed.w) + seed.x);
    float ang = seed.y * 6.28 + t * 3. * mo.w;
    w.xyz += vec3(cos(ang), 0., sin(ang)) * mo.z * s * life * (.4 + seed.z);
    w.y += mo.x * s * life; w.x += sin(t * 9. + seed.y * 20.) * .012 * s;
    a = sin(3.1416 * life); mixk = 1. - life; ps *= (1. - .6 * life) * (.6 + seed.z);
  } else if (mode < 2.5) {
    float ang = t * 4. + seed.x * 6.28;
    w.xyz += normalize(modelMatrix[0].xyz) * cos(ang) * .11 * s + normalize(modelMatrix[2].xyz) * sin(ang) * .11 * s;
    a = .6 + .4 * sin(t * 11. + seed.y * 30.); mixk = 1.;
  } else { a = 1.; mixk = .6; }
  vec4 mv = viewMatrix * w;
  gl_Position = projectionMatrix * mv;
  float persp = projectionMatrix[2][3] < -.5 ? -mv.z : 1.;
  gl_PointSize = min(160., ps * s * projectionMatrix[1][1] * h * .5 / max(.05, persp));
}`;
const FRAG = `
uniform vec3 c1, c2; uniform float op, isLine; varying float a; varying float mixk;
void main(){
  float f = 1.;
  if (isLine < .5) { float d = length(gl_PointCoord - .5) * 2.; f = pow(max(0., 1. - d), 1.6); }
  vec3 c = mix(c1, c2, clamp(mixk, 0., 1.));
  gl_FragColor = vec4(c, f * a * op);
  #include <colorspace_fragment>
}`;
const _sz = new THREE.Vector2(), _vp = new THREE.Vector4();

function layer(g: THREE.BufferGeometry, el: FxElement, mode: number, size: number, op: number, line = false) {
  const u = { t: { value: 0 }, h: { value: 800 }, size: { value: size }, mode: { value: mode }, op: { value: op }, isLine: { value: line ? 1 : 0 },
    mo: { value: new THREE.Vector4(...MOTION[el]) }, c1: { value: new THREE.Color(COL[el][0]) }, c2: { value: new THREE.Color(COL[el][1]) } };
  const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const o = line ? new THREE.LineSegments(g, m) : new THREE.Points(g, m);
  o.frustumCulled = false;
  o.onBeforeRender = (r) => {
    u.t.value = (performance.now() / 1000) % 1000;
    r.getCurrentViewport(_vp); u.h.value = _vp.w || r.getDrawingBufferSize(_sz).y;
    m.uniformsNeedUpdate = true;
  };
  return o;
}
function geo(pts: THREE.Vector3[]) {
  const g = new THREE.BufferGeometry().setFromPoints(pts);
  const seed = new Float32Array(pts.length * 4); for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
  g.setAttribute("seed", new THREE.BufferAttribute(seed, 4));
  return g;
}

/** `path` = đường gấp khúc dọc lưỡi / thân súng (toạ độ mô hình) · `r` = bán kính hào quang. */
export function makeWeaponFx(fx: WeaponFxLook, path: THREE.Vector3[], r: number): THREE.Group {
  const { tier, el } = fx, root = new THREE.Group(); root.name = "weaponFx"; root.userData.noFrame = true;
  const at = (k: number) => { const x = Math.min(0.9999, Math.max(0, k)) * (path.length - 1), i = Math.floor(x); return path[i].clone().lerp(path[i + 1], x - i); };
  const row = (n: number) => Array.from({ length: n }, (_, i) => at(i / (n - 1)));
  root.add(layer(geo(row(16)), el, 0, r * (3 + tier * 0.7), tier === 1 ? 0.24 : 0.07 + tier * 0.04));
  if (tier < 2) return root;
  root.add(layer(geo(Array.from({ length: tier === 3 ? 70 : 38 }, () => at(Math.random()))), el, 1, r * (el === "fire" ? 2 : 1.1), el === "fire" ? 0.75 : 0.95));
  if (tier === 3) root.add(layer(geo(row(12)), el, 2, r * 0.8, 1));
  if (el === "thunder") {
    const BOLTS = tier, SEG = 7, g = geo(Array.from({ length: BOLTS * SEG * 2 }, () => path[0].clone()));
    const line = layer(g, el, 3, 0, 1, true), glow = layer(g, el, 3, r * 0.75, 0.65), pos = g.attributes.position as THREE.BufferAttribute;
    let next = 0;
    const regen = () => {
      const now = performance.now(); if (now < next) return; next = now + 70;
      let n = 0;
      for (let b = 0; b < BOLTS; b++) {
        const a = Math.random() * 0.7, len = 0.25 + Math.random() * 0.4;
        let prev = at(a);
        for (let s = 1; s <= SEG; s++) {
          const p = at(a + (len * s) / SEG), j = s === SEG ? r * 0.4 : r * 2.6;
          p.x += (Math.random() - 0.5) * j; p.y += (Math.random() - 0.5) * j * 0.5; p.z += (Math.random() - 0.5) * j;
          pos.setXYZ(n++, prev.x, prev.y, prev.z); pos.setXYZ(n++, p.x, p.y, p.z); prev = p;
        }
      }
      pos.needsUpdate = true;
    };
    for (const o of [line, glow]) { const upd = o.onBeforeRender; o.onBeforeRender = (...args) => { regen(); upd.apply(o, args); }; }
    regen(); root.add(line, glow);
  }
  return root;
}

/** Gắn / gỡ hiệu ứng cho một khẩu súng (gọi lại nhiều lần được). Dữ liệu có thể đến từ mạng nên kiểm tra kỹ. */
export function attachGunFx(gun: THREE.Object3D, fx: WeaponFxLook | undefined) {
  const old = gun.children.find((c) => c.name === "weaponFx");
  if (old) { old.removeFromParent(); old.traverse((o: any) => { o.geometry?.dispose(); o.material?.dispose(); }); }
  const muzzle = gun.userData.muzzle as THREE.Vector3 | undefined;
  if (!fx || !muzzle || !FX_ELEMENTS.includes(fx.el) || ![1, 2, 3].includes(fx.tier)) return;
  const g = makeWeaponFx(fx, [new THREE.Vector3(0, muzzle.y, -0.02), new THREE.Vector3(0, muzzle.y, muzzle.z)], 0.065);
  g.traverse((o) => { o.layers.mask = gun.layers.mask; });   // súng góc thứ nhất nằm ở layer riêng
  gun.add(g);
}
