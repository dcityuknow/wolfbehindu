import * as THREE from "three";
import { scene, MOBILE_GFX } from "./scene";
import { strike } from "./meleeMark";
import { ghost, ghostMat } from "./meleeArray";

/** HIỆU ỨNG CẬN CHIẾN: kiếm quang, kiếm ảnh, hào quang, tia lửa, vệt lưỡi. Chỉ là hình ảnh, không đụng sát thương. */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a: number) => (Math.random() - 0.5) * a;
type Fx = { o: THREE.Object3D; t: number; life: number; delay: number; step: (k: number, dt: number) => void };
const live: Fx[] = [];
export function add(o: THREE.Object3D, life: number, step: Fx["step"], delay = 0) {
  o.visible = false; scene.add(o); live.push({ o, t: 0, life, delay, step });
}

/* ── lưỡi liềm quét: thân màu đậm (rõ cả ban ngày) + viền trắng nóng + vân khí ── */
const arcMat = (color: number) => new THREE.ShaderMaterial({
  transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide,
  uniforms: { c: { value: new THREE.Color(color) }, k: { value: 0 } },
  vertexShader: "varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
  fragmentShader: `uniform vec3 c;uniform float k;varying vec2 q;
void main(){
  float head=min(1.,k*2.6), tail=smoothstep(head-.85,head,q.x)*step(q.x,head);
  float streak=.65+.35*sin(q.y*38.+sin(q.x*9.-k*14.)*3.);
  float a=tail*smoothstep(0.,.55,q.y)*streak*(1.-smoothstep(.45,1.,k));
  float hot=pow(q.y,7.)*tail*(1.-k);
  gl_FragColor=vec4(c*a*1.5+vec3(hot*1.4), a*.7);
  #include <colorspace_fragment>
}`,
});
function arcGeo(r: number, angle: number, width: number) {
  const g = new THREE.PlaneGeometry(1, 1, 64, 4), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i), a = (u - 0.5) * angle, d = r - width * (1 - uv.getY(i)) * Math.sin(Math.PI * (0.06 + u * 0.88));
    p.setXYZ(i, Math.sin(a) * d, 0, Math.cos(a) * d);
  }
  return g;
}
type ArcOpt = { roll?: number; life?: number; speed?: number; delay?: number; flip?: boolean; spin?: number; width?: number; grow?: number };
export function crescent(at: THREE.Vector3, yaw: number, r: number, angle: number, color: number, o: ArcOpt = {}) {
  const m = new THREE.Mesh(arcGeo(r, Math.min(angle, Math.PI * 2), o.width ?? r * 0.45), arcMat(color));
  m.position.copy(at); m.rotation.set(0, yaw, o.roll ?? 0, "YXZ"); if (o.flip) m.scale.x = -1;
  const f = V(Math.sin(yaw), 0, Math.cos(yaw));
  const prev = at.clone(), front = V(), top = V();
  let cut = false;
  add(m, o.life ?? 0.32, (k, dt) => {
    (m.material as THREE.ShaderMaterial).uniforms.k.value = k;
    m.position.addScaledVector(f, (o.speed ?? 0) * dt); m.rotation.y += (o.spin ?? 0) * dt;
    if (!cut) {
      front.copy(m.position).addScaledVector(f, r);
      const tilt = o.roll ?? 0;
      cut = strike(prev, front, color, 0, Math.min(3.5, r), tilt) || (Math.abs(tilt) > 1 && strike(top.copy(front).setY(at.y + 0.5), front.setY(at.y - 2), color, 0, r));
      prev.copy(m.position).addScaledVector(f, r);
    }
    const s = 1 + k * (o.grow ?? 0.15); m.scale.set(o.flip ? -s : s, 1, s);
  }, o.delay);
}

/* ── kiếm ảnh: đúng hình vũ khí đang cầm (mũi hướng +z) ── */
const glow = (color: number, opacity = 0.8) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
export function phantom(color: number, life: number, size: number, path: (k: number, p: THREE.Vector3, look: THREE.Vector3) => void, delay = 0) {
  const g = new THREE.Group(), m = ghostMat(color), look = V(), prev = V();
  let stuck = false, started = false;
  g.add(ghost(m)); g.scale.setScalar(size);
  add(g, life, (k) => {
    if (!stuck) {
      path(k, g.position, look); g.lookAt(look);
      if (started) stuck = strike(prev, g.position, color, size * 0.6, 0.6 + size * 0.6);
      prev.copy(g.position); started = true;
    }
    m.uniforms.o.value = Math.min(1, k * 8, (1 - k) * 3);
  }, delay);
}
/** vòng sóng / trận đồ trên mặt đất */
export function ring(at: THREE.Vector3, r: number, color: number, life = 0.6, delay = 0, runes = false) {
  const g = new THREE.Group(), mk = (a: number, b: number, n: number) => new THREE.Mesh(new THREE.RingGeometry(a, b, n).rotateX(-Math.PI / 2), glow(color));
  g.add(mk(0.92, 1, 64));
  if (runes) g.add(mk(0.66, 0.69, 6), mk(0.74, 0.77, 3), mk(0.4, 0.43, 5));
  g.position.copy(at);
  add(g, life, (k) => {
    g.scale.setScalar(Math.max(0.01, r * (runes ? Math.min(1, k * 4) : 1 - (1 - k) ** 3))); g.rotation.y = k * 3;
    g.children.forEach((c: any) => (c.material.opacity = 1 - k));
  }, delay);
}

/* ── hạt sáng (một Points dùng chung) ── */
const N = MOBILE_GFX ? 250 : 700;
const P = new Float32Array(N * 3), C = new Float32Array(N * 3), S = new Float32Array(N);
const parts = Array.from({ length: N }, () => ({ v: V(), c: new THREE.Color(), t: 0, life: 1, size: 0, g: 0 }));
const pg = new THREE.BufferGeometry();
for (const [n, a, s] of [["position", P, 3], ["col", C, 3], ["size", S, 1]] as const) pg.setAttribute(n, new THREE.BufferAttribute(a, s));
const points = new THREE.Points(pg, new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: "attribute vec3 col;attribute float size;varying vec3 c;void main(){c=col;vec4 m=modelViewMatrix*vec4(position,1.);gl_PointSize=min(64.,size*600./-m.z);gl_Position=projectionMatrix*m;}",
  fragmentShader: "varying vec3 c;void main(){float d=length(gl_PointCoord-.5)*2.;float a=max(0.,1.-d);gl_FragColor=vec4(c*a+vec3(pow(a,4.))*length(c)*.4,1.);\n#include <colorspace_fragment>\n}",
}));
points.frustumCulled = false; scene.add(points);
let pi = 0;
export function spark(p: THREE.Vector3, v: THREE.Vector3, color: number, life = 0.5, size = 0.08, gravity = 6) {
  const i = pi++ % N, o = parts[i];
  o.v.copy(v); o.c.set(color); o.t = o.life = life; o.size = size; o.g = gravity; p.toArray(P, i * 3);
}
export function sparks(p: THREE.Vector3, color: number, n: number, speed: number, life = 0.45, gravity = 8) {
  for (let i = 0; i < n; i++) spark(p, V(rnd(speed), rnd(speed) + speed * 0.2, rnd(speed)), color, life * (0.5 + Math.random()), 0.05 + Math.random() * 0.07, gravity);
}

/* ── chớp sáng: 1 đèn cố định (thêm đèn lúc chạy sẽ làm biên dịch lại shader) ── */
const light = new THREE.PointLight(0xffffff, 0, 9, 2); scene.add(light);
export function flash(p: THREE.Vector3, color: number, power = 25) { light.position.copy(p); light.color.set(color); light.intensity = power; }

/* ── hào quang trên lưỡi vũ khí ── */
let dot: THREE.Texture | null = null;
function dotTex() {
  if (dot) return dot;
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const x = c.getContext("2d")!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "#fff"); g.addColorStop(0.35, "#fff6"); g.addColorStop(1, "#fff0");
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return (dot = new THREE.CanvasTexture(c));
}
/** [chân lưỡi, mũi lưỡi] theo trục y của mô hình, đúng thứ tự trong bảng MELEE */
const SPAN = [[0.15, 1.05], [0.15, 1.05], [0.8, 1.3], [0.13, 0.62], [1.15, 1.65], [0.2, 1.45]];
export function addAura(g: THREE.Group, i: number, color: number) {
  const [a, b] = SPAN[i];
  for (let j = 0; j < 7; j++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex(), color, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.position.y = a + ((b - a) * j) / 6; s.name = "aura"; g.add(s);
  }
}

/* ── vệt lưỡi: dải sáng nối các vị trí thật của lưỡi trong lúc vung ── */
const TN = 14;
export function makeTrail(i: number, color: number) {
  const pos = new Float32Array(TN * 6), col = new Float32Array(TN * 6), idx: number[] = [], c = new THREE.Color(color);
  for (let k = 0; k < TN - 1; k++) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry(); g.setIndex(idx);
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  m.frustumCulled = false; m.visible = false; scene.add(m);
  const hist: THREE.Vector3[][] = [], [lo, hi] = SPAN[i]; let clock = 0;
  const base = V(), tipPos = V();
  return {
    update(w: THREE.Object3D, swing: number, dt: number, mask = 1) {
      clock += dt;
      w.children.forEach((s, j) => { if (s.name === "aura") s.scale.setScalar(0.2 + 0.05 * Math.sin(clock * 9 + j) + swing * 0.18); });
      w.updateWorldMatrix(true, false);
      const tip = w.localToWorld(V(0, hi, 0));
      if (Math.random() < dt * (swing > 0 ? 60 : 9)) spark(w.localToWorld(V(0, lo + Math.random() * (hi - lo), 0)), V(rnd(0.3), 0.5, rnd(0.3)), color, 0.45, 0.035, -0.5);
      if (swing > 0) {   // chèn thêm mẫu giữa hai khung để vệt cong, không gãy góc khi vung nhanh
        w.localToWorld(base.set(0, lo, 0)); tipPos.copy(tip);
        const prev = hist[0];
        if (prev) {
          const len = base.distanceTo(tipPos);
          for (const f of [1 / 3, 2 / 3]) {
            const a = prev[0].clone().lerp(base, f), b = prev[1].clone().lerp(tipPos, f).sub(a).setLength(len).add(a);
            hist.unshift([a, b]);
          }
        }
        hist.unshift([base.clone(), tipPos.clone()]);
      } else hist.splice(-2);
      if (hist.length > TN) hist.length = TN;
      m.visible = hist.length > 1; m.layers.mask = mask;
      for (let k = 0; k < TN; k++) {
        const h = hist[Math.min(k, hist.length - 1)]; if (!h) break;
        h[0].toArray(pos, k * 6); h[1].toArray(pos, k * 6 + 3);
        const f = k < hist.length ? (1 - k / TN) ** 2 : 0;
        col.set([c.r * f * 0.35, c.g * f * 0.35, c.b * f * 0.35, c.r * f + f * f * 0.5, c.g * f + f * f * 0.5, c.b * f + f * f * 0.5], k * 6);
      }
      g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true;
    },
    dispose() { scene.remove(m); g.dispose(); (m.material as THREE.Material).dispose(); },
  };
}

export function updateVfx(dt: number) {
  for (let i = live.length - 1; i >= 0; i--) {
    const f = live[i];
    if (f.delay > 0) { f.delay -= dt; continue; }
    f.t += dt; f.o.visible = true;
    if (f.t < f.life) { f.step(f.t / f.life, dt); continue; }
    scene.remove(f.o); f.o.traverse((o: any) => { o.geometry?.dispose(); o.material?.dispose(); }); live.splice(i, 1);
  }
  for (let i = 0; i < N; i++) {
    const o = parts[i]; o.t = Math.max(0, o.t - dt);
    const k = o.t / o.life;
    o.v.y -= o.g * dt; P[i * 3] += o.v.x * dt; P[i * 3 + 1] += o.v.y * dt; P[i * 3 + 2] += o.v.z * dt;
    C[i * 3] = o.c.r * k; C[i * 3 + 1] = o.c.g * k; C[i * 3 + 2] = o.c.b * k; S[i] = o.t ? o.size : 0;
  }
  for (const n of ["position", "col", "size"]) pg.attributes[n].needsUpdate = true;
  light.intensity *= Math.exp(-dt * 12);
}
