import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { buildSoldier, mergeDef, nativeDef } from "../world/soldier";
import { attachGun, equipGun, type GunRig } from "../world/guns";
import { curlArm } from "../world/gunpose";
import { COLORS, SQUAD } from "../config";
import { lookOf } from "../profile/look";
import { owns, profile } from "../profile/store";

/**
 * Bộ dụng cụ ĐIỆN ẢNH cho màn "Kiến thức công nghệ" (techScenes.ts):
 *  · môi trường phản chiếu (RoomEnvironment → PMREM) + ánh sáng key / rim, sương mù, tone-mapping ACES
 *  · sàn bóng có PHẢN CHIẾU lính (bản lật gương dưới sàn) + lưới neon + hồ sáng, nền trời gradient, bụi bay
 *  · đạo cụ bo vát (khoá, gói dữ liệu, khối chuỗi, bánh răng, két sắt, màn hình, khoá…) dùng vật liệu kim loại / kính / phát sáng
 *  · nhãn "kính holo" thay chữ phẳng · lớp phủ vignette + bo góc + viền (cuối mỗi khung hình)
 *  · LÍNH THẬT của game: buildSoldier + súng + đồng phục đúng quốc gia (SQUAD); riêng "bạn" mặc đúng bộ đang trang bị.
 */
export const C = { green: 0x4be0a0, purple: 0xb27cff, blue: 0x6aa8ff, gold: 0xffcf5a, red: 0xff5a7a, grey: 0x7a86a8, dark: 0x1c2650, cyan: 0x39e6ff, orange: 0xf6851b };
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const seg = (T: number, a: number, b: number) => clamp01((T - a) / (b - a));
export const sm = (x: number) => x * x * (3 - 2 * x);
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const shade = (c: number, f: number) => new THREE.Color(c).multiplyScalar(f).getHex();
export const mixC = (a: number, b: number, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();
export type Upd = (T: number) => void;
/** Danh sách hàm cập nhật mỗi khung hình của một cảnh (techScenes.ts gọi sau s.update). */
export const upd = (scene: THREE.Scene) => ((scene.userData.upd ??= []) as Upd[]);

/* ───────────────── texture dùng chung ───────────────── */
const TXC: Record<string, THREE.Texture> = {};
function canvasTex(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  if (TXC[key]) return TXC[key];
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return (TXC[key] = t);
}
export const glowTex = () => canvasTex("glow", 128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.22, "rgba(255,255,255,.55)"); r.addColorStop(0.55, "rgba(255,255,255,.12)"); r.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
const streakTex = () => canvasTex("streak", 256, 32, (g) => { const r = g.createLinearGradient(0, 0, 256, 0); r.addColorStop(0, "rgba(255,255,255,0)"); r.addColorStop(0.5, "rgba(255,255,255,.95)"); r.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = r; g.fillRect(0, 12, 256, 8); const v = g.createLinearGradient(0, 0, 0, 32); v.addColorStop(0, "rgba(0,0,0,1)"); v.addColorStop(0.5, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,1)"); g.globalCompositeOperation = "destination-out"; g.fillStyle = v; g.fillRect(0, 0, 256, 32); });
const vGradTex = () => canvasTex("vgrad", 4, 64, (g) => { const r = g.createLinearGradient(0, 0, 0, 64); r.addColorStop(0, "rgba(255,255,255,0)"); r.addColorStop(0.7, "rgba(255,255,255,.55)"); r.addColorStop(1, "rgba(255,255,255,1)"); g.fillStyle = r; g.fillRect(0, 0, 4, 64); });
const blobTex = () => canvasTex("blob", 64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, "rgba(0,0,0,.75)"); r.addColorStop(0.6, "rgba(0,0,0,.28)"); r.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });

/* ───────────────── vật liệu ───────────────── */
export const M = {
  metal: (c: number, rough = 0.28, metal = 0.9) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal }),
  matte: (c: number, rough = 0.7) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: 0.1 }),
  /** vật phát sáng: lõi màu c, tự phát sáng e */
  neon: (c: number, e = 2.2) => new THREE.MeshStandardMaterial({ color: shade(c, 0.35), emissive: c, emissiveIntensity: e, roughness: 0.45, metalness: 0 }),
  glass: (c: number, o = 0.2) => new THREE.MeshPhysicalMaterial({ color: c, transparent: true, opacity: o, roughness: 0.05, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, depthWrite: false, envMapIntensity: 1.6 }),
  add: (c: number, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false }),
};
export const rbox = (w: number, h: number, d: number, r = 0.06, seg = 3) => new RoundedBoxGeometry(w, h, d, seg, r);
export const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; };

/** Quầng sáng cộng màu (giả bloom). */
export function halo(color: number, size: number, op = 0.8) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.setScalar(size); return s;
}
/** Vệt sáng ngang kiểu ống kính anamorphic. */
export function flare(color: number, w: number, h: number, op = 0.6) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: streakTex(), color, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.set(w, h, 1); return s;
}
export const setOp = (s: THREE.Sprite, o: number) => { s.material.opacity = o; s.visible = o > 0.01; };

/* ───────────────── môi trường + cảnh nền ───────────────── */
let ENV: THREE.Texture | null = null;
export function envOf(r: THREE.WebGLRenderer) { if (!ENV) { const p = new THREE.PMREMGenerator(r); ENV = p.fromScene(new RoomEnvironment(), 0.04).texture; p.dispose(); } return ENV; }

const SKY_V = `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`;
const SKY_F = `varying vec3 vP; uniform vec3 uTop, uBot, uA, uB; uniform vec3 dA, dB;
void main(){ vec3 d = normalize(vP); float h = smoothstep(-0.05, 0.9, d.y); vec3 c = mix(uBot, uTop, h);
  c += uA * pow(max(dot(d, normalize(dA)), 0.), 5.) * .55 + uB * pow(max(dot(d, normalize(dB)), 0.), 5.) * .55;
  gl_FragColor = vec4(c, 1.);\n#include <colorspace_fragment>\n}`;
const FLOOR_F = `varying vec3 vW; uniform vec3 uCol; uniform float uT; uniform vec2 uC;
void main(){ vec2 p = vW.xz; vec2 q = p; vec2 g = abs(fract(q - .5) - .5) / fwidth(q); float line = 1. - min(min(g.x, g.y), 1.);
  vec2 g5 = abs(fract(q / 5. - .5) - .5) / fwidth(q / 5.); float l5 = 1. - min(min(g5.x, g5.y), 1.);
  float d = length(p - uC); float fade = exp(-d * d * .006); float wave = smoothstep(.55, 1., 1. - abs(fract(d * .09 - uT * .12) - .5) * 2.);
  float a = (line * .35 + l5 * .6) * fade + wave * .22 * fade;
  gl_FragColor = vec4(uCol * a, a); }`;
/** Dựng nền điện ảnh: trời gradient + 2 quầng màu, sương mù, sàn bóng (phản chiếu) + lưới neon quét sóng, bụi bay, đèn key / rim. */
export function stage(scene: THREE.Scene, r: THREE.WebGLRenderer, o: { a?: number; b?: number; focus?: [number, number]; key?: number } = {}) {
  const A = o.a ?? C.blue, B = o.b ?? C.purple;
  scene.environment = envOf(r); scene.environmentIntensity = 0.42;
  scene.fog = new THREE.FogExp2(0x060a1c, 0.024);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(80, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: SKY_V, fragmentShader: SKY_F, uniforms: { uTop: { value: new THREE.Color(0x03050f) }, uBot: { value: new THREE.Color(0x0e1740) }, uA: { value: new THREE.Color(A).multiplyScalar(0.55) }, uB: { value: new THREE.Color(B).multiplyScalar(0.55) }, dA: { value: new THREE.Vector3(-0.8, 0.25, -0.6) }, dB: { value: new THREE.Vector3(0.85, 0.2, -0.5) } } }));
  sky.renderOrder = -10; scene.add(sky);
  // sàn tối bóng (nửa trong suốt → thấy bản phản chiếu của lính dưới sàn) + lưới neon
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshStandardMaterial({ color: 0x05081a, roughness: 0.32, metalness: 0.75, transparent: true, opacity: 0.8, depthWrite: false }));
  floor.rotation.x = -Math.PI / 2; floor.renderOrder = 1; scene.add(floor);
  const fm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`, fragmentShader: FLOOR_F, uniforms: { uCol: { value: new THREE.Color(A) }, uT: { value: 0 }, uC: { value: new THREE.Vector2(...(o.focus ?? [0, 0])) } } });
  const grid = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), fm); grid.rotation.x = -Math.PI / 2; grid.position.y = 0.004; grid.renderOrder = 2; scene.add(grid);
  // đèn: hemisphere nhẹ + key ấm phía trước + 2 rim màu phía sau (viền sáng điện ảnh quanh lính)
  scene.add(new THREE.HemisphereLight(0x5a6aa8, 0x070a18, 0.55));
  const key = new THREE.DirectionalLight(0xfff0dc, o.key ?? 2.4); key.position.set(-3.5, 7, 7); scene.add(key);
  const r1 = new THREE.DirectionalLight(A, 3.2); r1.position.set(-6, 4, -6); scene.add(r1);
  const r2 = new THREE.DirectionalLight(B, 3.2); r2.position.set(6, 4, -6); scene.add(r2);
  const fill = new THREE.PointLight(A, 14, 16, 2); fill.position.set(0, 0.4, 5); scene.add(fill);
  // bụi sáng lơ lửng
  const N = 90, pos = new Float32Array(N * 3), ph = Array.from({ length: N }, (_, i) => i * 1.7);
  const dust = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(pos, 3)), new THREE.PointsMaterial({ map: glowTex(), color: 0xaecbff, size: 0.11, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
  dust.frustumCulled = false; scene.add(dust);
  upd(scene).push((T) => {
    fm.uniforms.uT.value = T;
    for (let i = 0; i < N; i++) { const p = ph[i]; pos[i * 3] = Math.sin(p * 3.1 + T * 0.07 * (1 + (i % 5) * 0.2)) * 9; pos[i * 3 + 1] = ((p * 0.73 + T * (0.05 + (i % 7) * 0.012)) % 1) * 5.5; pos[i * 3 + 2] = Math.cos(p * 2.3) * 5 - 0.5; }
    (dust.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  });
  return { floor, grid };
}
/** Vệt bóng tiếp đất dưới chân. */
export const blob = (w: number, d = w) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = 0.012; m.renderOrder = 3; return m; };
/** Hồ sáng màu trên sàn (cộng màu). */
export const pool = (color: number, size: number, op = 0.5) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: glowTex(), color, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending })); m.rotation.x = -Math.PI / 2; m.position.y = 0.02; m.renderOrder = 3; return m; };
/** Cột sáng (volumetric giả): hình trụ rỗng cộng màu, mờ dần lên trên. */
export function beam(color: number, r: number, h: number, op = 0.35) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r, h, 28, 1, true), new THREE.MeshBasicMaterial({ color, alphaMap: vGradTex(), transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  m.position.y = h / 2; return m;
}

/* ───────────────── nhãn "kính holo" ───────────────── */
function fitFont(g: CanvasRenderingContext2D, text: string, px: number, maxW: number, weight: number) { for (; px > 16; px -= 2) { g.font = `${weight} ${px}px system-ui,"Segoe UI",sans-serif`; if (g.measureText(text).width <= maxW) break; } }
export function label(text: string, o: { color?: string; size?: number; w?: number; sub?: string; subColor?: string; accent?: number } = {}) {
  const W = 660, H = o.sub ? 210 : 140, c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d")!, ac = "#" + new THREE.Color(o.accent ?? 0x6aa8ff).getHexString();
  g.shadowColor = ac; g.shadowBlur = 26; g.fillStyle = "rgba(8,12,32,.72)"; g.beginPath(); g.roundRect(18, 18, W - 36, H - 36, 26); g.fill(); g.shadowBlur = 0;
  const gr = g.createLinearGradient(18, 18, W - 18, H - 18); gr.addColorStop(0, "rgba(255,255,255,.12)"); gr.addColorStop(0.5, "rgba(255,255,255,.02)"); gr.addColorStop(1, "rgba(255,255,255,.08)"); g.fillStyle = gr; g.fill();
  g.strokeStyle = ac; g.globalAlpha = 0.85; g.lineWidth = 3; g.stroke(); g.globalAlpha = 1;
  g.fillStyle = ac; g.beginPath(); g.roundRect(34, 34, 8, H - 68, 4); g.fill();   // thanh nhấn bên trái
  g.textAlign = "center"; g.textBaseline = "middle"; g.shadowColor = "#000b"; g.shadowBlur = 8;
  fitFont(g, text, o.size ?? 60, W - 100, 800); g.fillStyle = o.color ?? "#eef3ff"; g.fillText(text, W / 2 + 8, o.sub ? 78 : H / 2 + 2);
  if (o.sub) { fitFont(g, o.sub, 36, W - 100, 500); g.fillStyle = o.subColor ?? "#a9b8e8"; g.fillText(o.sub, W / 2 + 8, 146); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, fog: false }));
  const w = (o.w ?? 3) * 1.25; s.scale.set(w, (w * H) / W, 1); s.renderOrder = 20; return s;
}
/** Biểu tượng emoji trong viên kính tròn phát sáng. */
export function badge(ch: string, color = C.blue, size = 1) {
  const c = document.createElement("canvas"); c.width = c.height = 192; const g = c.getContext("2d")!, ac = "#" + new THREE.Color(color).getHexString();
  g.shadowColor = ac; g.shadowBlur = 24; g.fillStyle = "rgba(8,12,32,.8)"; g.beginPath(); g.arc(96, 96, 72, 0, 7); g.fill(); g.shadowBlur = 0; g.strokeStyle = ac; g.lineWidth = 5; g.stroke();
  g.font = "84px system-ui,'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(ch, 96, 104);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, fog: false })); s.scale.set(size, size, 1); s.renderOrder = 21; return s;
}
/** Thẻ bài: mặt trước / sau vẽ mã hex (ciphertext) + khung phát sáng. */
export function cardTex(seed: number, bg = "#1c0f3d", fg = "#c9a8ff", edge = "#b27cff", head = "🔒") {
  const c = document.createElement("canvas"); c.width = 160; c.height = 224; const g = c.getContext("2d")!;
  const gr = g.createLinearGradient(0, 0, 160, 224); gr.addColorStop(0, bg); gr.addColorStop(1, "#080618"); g.fillStyle = gr; g.fillRect(0, 0, 160, 224);
  g.strokeStyle = edge; g.lineWidth = 7; g.strokeRect(5, 5, 150, 214); g.strokeStyle = edge; g.globalAlpha = 0.35; g.lineWidth = 2; g.strokeRect(16, 16, 128, 192); g.globalAlpha = 1;
  g.fillStyle = fg; g.font = "bold 15px ui-monospace,Consolas,monospace"; let s = seed * 7919 + 13;
  for (let r = 0; r < 9; r++) { let line = ""; for (let i = 0; i < 9; i++) { s = (s * 9301 + 49297) % 233280; line += "0123456789abcdef"[s % 16]; } g.fillText(line, 22, 100 + r * 17); }
  g.font = "46px system-ui,'Apple Color Emoji','Noto Color Emoji',sans-serif"; g.textAlign = "center"; g.fillText(head, 80, 62);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/* ───────────────── đạo cụ ───────────────── */
export function lock3d(c = C.gold) {
  const g = new THREE.Group(), body = mesh(rbox(0.58, 0.46, 0.26, 0.08), M.metal(c, 0.22, 0.9)); g.add(body);
  const sh = mesh(new THREE.TorusGeometry(0.17, 0.05, 14, 28, Math.PI), M.metal(0xe4ebff, 0.15, 1), 0, 0.23, 0); g.add(sh);
  g.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 16), M.matte(0x120c04, 0.5), 0, 0.04, 0.13).rotateX(Math.PI / 2), mesh(rbox(0.04, 0.14, 0.06, 0.015), M.matte(0x120c04, 0.5), 0, -0.05, 0.135));
  const h = halo(c, 1.5, 0.35); h.position.z = 0.1; g.add(h);
  return Object.assign(g, { open(v: number) { sh.position.y = 0.23 + 0.15 * v; sh.rotation.z = -0.55 * v; } });
}
/** Gói dữ liệu: xanh (rõ) hoặc khối ciphertext tím nhấp nháy quay quanh lõi. */
export function packet() {
  const g = new THREE.Group(), plain = new THREE.Group(), enc = new THREE.Group(), minis: THREE.Mesh[] = [];
  plain.add(mesh(rbox(0.36, 0.36, 0.36, 0.07), M.neon(C.green, 1.6)), mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), M.add(0xffffff, 0.9)), halo(C.green, 1.5, 0.7));
  for (let i = 0; i < 8; i++) { const m = mesh(new THREE.OctahedronGeometry(0.1 + (i % 3) * 0.02), M.neon(C.purple, 2.6)); enc.add(m); minis.push(m); }
  enc.add(halo(C.purple, 1.7, 0.75), mesh(new THREE.TorusGeometry(0.3, 0.012, 6, 36), M.add(C.purple, 0.8)));
  g.add(plain, enc);
  return Object.assign(g, {
    set(e: boolean) { plain.visible = !e; enc.visible = e; },
    tick(T: number) { minis.forEach((m, i) => { m.position.set(Math.sin(T * 7 + i * 2.1) * 0.27, Math.cos(T * 6 + i * 1.3) * 0.27, Math.sin(T * 5 + i) * 0.27); m.rotation.set(T * 3 + i, T * 2, 0); }); g.rotation.y = T * 2; },
  });
}
export function envelope() {
  const g = new THREE.Group(); g.add(mesh(rbox(0.54, 0.36, 0.05, 0.02), M.matte(0xf3efe3, 0.55)));
  const fl = mesh(new THREE.ConeGeometry(0.27, 0.2, 3), M.matte(0xe6e0d0, 0.6), 0, 0.09, 0.03); fl.rotation.z = Math.PI; fl.scale.set(1, 1, 0.25); g.add(fl);
  g.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 20), M.neon(C.red, 1.2), 0, 0.02, 0.05).rotateX(Math.PI / 2), halo(C.purple, 0.9, 0.5)); return g;
}
export function crown() {
  const g = new THREE.Group(); g.add(mesh(new THREE.CylinderGeometry(0.31, 0.27, 0.2, 24), M.metal(C.gold, 0.2, 1)));
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, c = mesh(new THREE.ConeGeometry(0.075, 0.28, 6), M.metal(C.gold, 0.2, 1), Math.cos(a) * 0.25, 0.24, Math.sin(a) * 0.25); g.add(c, mesh(new THREE.SphereGeometry(0.04, 10, 8), M.neon(C.red, 1.6), Math.cos(a) * 0.25, 0.4, Math.sin(a) * 0.25)); }
  g.add(halo(C.gold, 1.6, 0.55)); return g;
}
export function coin(c = C.gold) {
  const g = new THREE.Group(), body = mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.07, 32), M.metal(c, 0.22, 1)); body.rotation.x = Math.PI / 2; g.add(body);
  const ring = mesh(new THREE.TorusGeometry(0.17, 0.014, 8, 32), M.metal(shade(c, 1.3), 0.2, 1), 0, 0, 0.04); g.add(ring, mesh(new THREE.TorusGeometry(0.17, 0.014, 8, 32), M.metal(shade(c, 1.3), 0.2, 1), 0, 0, -0.04), halo(c, 0.9, 0.4)); return g;
}
/** Đường nối phát sáng (ống mảnh + lõi cộng màu). */
export function link(a: THREE.Vector3, b: THREE.Vector3, c = 0x4a6ad0) {
  const len = a.distanceTo(b), g = new THREE.Group(), core = mesh(new THREE.CylinderGeometry(0.028, 0.028, len, 8), M.add(c, 0.95)), glowM = mesh(new THREE.CylinderGeometry(0.09, 0.09, len, 10), M.add(c, 0.16));
  g.add(core, glowM); g.position.copy(a).lerp(b, 0.5); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); return g;
}
function gearShape(teeth: number, r0: number, r1: number, hole: number) {
  const sh = new THREE.Shape(), n = teeth;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, w = Math.PI / n, pts: [number, number][] = [[a - w * 0.5, r0], [a - w * 0.28, r1], [a + w * 0.28, r1], [a + w * 0.5, r0]];
    pts.forEach(([t, r], j) => { const x = Math.cos(t) * r, y = Math.sin(t) * r; if (i === 0 && j === 0) sh.moveTo(x, y); else sh.lineTo(x, y); });
  }
  sh.closePath(); const h = new THREE.Path(); h.absarc(0, 0, hole, 0, Math.PI * 2, true); sh.holes.push(h); return sh;
}
export function gear(c = C.gold) {
  const geo = new THREE.ExtrudeGeometry(gearShape(10, 0.56, 0.78, 0.2), { depth: 0.2, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.035, bevelSegments: 2, curveSegments: 6 }); geo.translate(0, 0, -0.1);
  const g = new THREE.Group(); g.add(mesh(geo, M.metal(c, 0.25, 1)), mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.34, 20), M.neon(C.cyan, 2.2)).rotateX(Math.PI / 2), halo(c, 2.6, 0.22)); return g;
}
export function keyProp(c = C.gold) {
  const g = new THREE.Group(), m = M.metal(c, 0.2, 1);
  g.add(mesh(new THREE.TorusGeometry(0.2, 0.065, 12, 24), m), mesh(rbox(0.8, 0.08, 0.08, 0.02), m, 0.5, 0, 0), mesh(rbox(0.12, 0.26, 0.08, 0.02), m, 0.74, -0.12, 0), mesh(rbox(0.12, 0.18, 0.08, 0.02), m, 0.55, -0.09, 0), halo(c, 1.4, 0.4));
  g.children.forEach((o) => { if (!(o instanceof THREE.Sprite)) (o as THREE.Object3D).position.x -= 0.4; }); return g;
}
/** Khối "block" của chuỗi: thân kính tối + viền cạnh phát sáng. */
export function chainBlock(color = C.blue, w = 1.2, h = 0.46, d = 1) {
  const g = new THREE.Group(), geo = rbox(w, h, d, 0.07);
  g.add(mesh(geo, M.metal(shade(color, 0.28), 0.25, 0.8)), new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w + 0.01, h + 0.01, d + 0.01)), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9 })));
  g.add(mesh(new THREE.PlaneGeometry(w * 0.7, 0.05), M.add(color, 0.9), 0, 0, d / 2 + 0.012)); return g;
}
export function monitor() {
  const g = new THREE.Group(), c = document.createElement("canvas"); c.width = 320; c.height = 200; const x = c.getContext("2d")!;
  const gr = x.createLinearGradient(0, 0, 0, 200); gr.addColorStop(0, "#142a66"); gr.addColorStop(1, "#0a1438"); x.fillStyle = gr; x.fillRect(0, 0, 320, 200);
  x.fillStyle = "#6aa8ff"; x.fillRect(18, 18, 120, 12); x.fillStyle = "#35508f"; for (let i = 0; i < 4; i++) x.fillRect(18, 48 + i * 22, 200 - i * 24, 9);
  x.fillStyle = "#4be0a0"; x.beginPath(); x.roundRect(200, 140, 100, 38, 10); x.fill(); x.fillStyle = "#052"; x.font = "bold 20px system-ui"; x.textAlign = "center"; x.fillText("Connect", 250, 166);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  g.add(mesh(rbox(1.7, 1.15, 0.1, 0.05), M.metal(0x1a2250, 0.3, 0.7), 0, 1.35, 0), mesh(new THREE.PlaneGeometry(1.5, 0.95), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), 0, 1.35, 0.056), mesh(rbox(0.16, 0.5, 0.14, 0.04), M.metal(0x1a2250, 0.3, 0.7), 0, 0.5, 0), mesh(rbox(0.7, 0.07, 0.4, 0.03), M.metal(0x1a2250, 0.3, 0.7), 0, 0.2, 0), halo(C.blue, 3, 0.2));
  return g;
}
export function dice() {
  const g = new THREE.Group(); g.add(mesh(rbox(0.9, 0.9, 0.9, 0.14, 4), new THREE.MeshPhysicalMaterial({ color: 0xf4f6ff, roughness: 0.2, clearcoat: 1, metalness: 0.1 })));
  const pip = M.matte(0x1a1030, 0.4);
  for (const [px, py, pz] of [[0, 0.455, 0], [0.455, 0, 0], [0, 0, 0.455], [0, -0.455, 0], [-0.455, 0, 0], [0, 0, -0.455]] as number[][]) { const d = mesh(new THREE.SphereGeometry(0.1, 12, 10), pip, px, py, pz); d.scale.set(px ? 0.3 : 1, py ? 0.3 : 1, pz ? 0.3 : 1); g.add(d); }
  g.add(halo(C.purple, 2.4, 0.3)); return g;
}
export function vault(color = C.purple) {
  const g = new THREE.Group();
  g.add(mesh(rbox(3.3, 3, 1.5, 0.16), M.metal(0x161a3a, 0.28, 0.85), 0, 1.5, 0));
  g.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(3.32, 3.02, 1.52)), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.7 })).translateY(1.5));
  const door = new THREE.Group(), dm = M.metal(0x2a2f66, 0.2, 0.95);
  door.add(mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.22, 40), dm).rotateX(Math.PI / 2), mesh(new THREE.TorusGeometry(1.0, 0.07, 10, 48), M.neon(color, 2.4)), mesh(new THREE.TorusGeometry(0.62, 0.035, 8, 40), M.add(color, 0.9)));
  for (let i = 0; i < 3; i++) { const s = mesh(rbox(1.5, 0.09, 0.12, 0.03), M.metal(0xb9c0ee, 0.2, 1), 0, 0, 0.14); s.rotation.z = (i / 3) * Math.PI; door.add(s); }
  door.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.2, 20), M.metal(color, 0.2, 1)).rotateX(Math.PI / 2).translateY(0.0)); door.position.set(0, 1.5, 0.78); g.add(door);
  g.add(halo(color, 6, 0.28)); return Object.assign(g, { door }); }
export function machine() {
  const g = new THREE.Group(), core = mesh(new THREE.SphereGeometry(0.98, 36, 24), M.metal(0x0b1030, 0.12, 1), 0, 1.7, 0); g.add(core);
  const ring = mesh(new THREE.TorusGeometry(1.4, 0.06, 10, 64), M.neon(C.purple, 2.2), 0, 1.7, 0), ring2 = mesh(new THREE.TorusGeometry(1.2, 0.03, 8, 64), M.add(C.blue, 0.8), 0, 1.7, 0); g.add(ring, ring2);
  const eye = mesh(new THREE.SphereGeometry(0.26, 20, 14), M.neon(C.purple, 3), 0, 1.7, 0.78); g.add(eye, halo(C.purple, 4.6, 0.45));
  g.add(mesh(new THREE.CylinderGeometry(0.9, 1.1, 0.35, 28), M.metal(0x10153a, 0.3, 0.9), 0, 0.17, 0), mesh(new THREE.TorusGeometry(1.0, 0.025, 8, 48), M.add(C.purple, 0.9), 0, 0.36, 0).rotateX(Math.PI / 2));
  return Object.assign(g, { core, ring, ring2, eye });
}
export function glassBox(w = 3.2, h = 1.9, d = 1.8, color = C.purple) {
  const g = new THREE.Group(); g.add(mesh(rbox(w, h, d, 0.12), M.glass(color, 0.16), 0, h / 2, 0));
  g.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d)), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85 })).translateY(h / 2));
  g.add(mesh(rbox(w + 0.2, 0.14, d + 0.2, 0.05), M.metal(0x161a3a, 0.3, 0.85), 0, 0.07, 0)); return g;
}
export function fox() {
  const g = new THREE.Group(), o = M.metal(C.orange, 0.35, 0.3), w = M.matte(0xfff3e6, 0.5);
  const head = mesh(new THREE.IcosahedronGeometry(0.72, 0), o, 0, 1.25, 0); head.scale.set(1, 0.86, 0.9); g.add(head);
  for (const s of [-1, 1]) { const e = mesh(new THREE.ConeGeometry(0.28, 0.62, 4), o, s * 0.5, 1.85, 0); e.rotation.z = -s * 0.28; g.add(e, mesh(new THREE.ConeGeometry(0.12, 0.34, 4), M.matte(0x5a2a10), s * 0.5, 1.82, 0.08).rotateZ(-s * 0.28)); g.add(mesh(new THREE.SphereGeometry(0.075, 10, 8), M.matte(0x120a06), s * 0.27, 1.32, 0.6)); }
  g.add(mesh(new THREE.ConeGeometry(0.34, 0.5, 4), w, 0, 1.0, 0.5).rotateX(Math.PI / 2 + 0.3), mesh(new THREE.SphereGeometry(0.07, 10, 8), M.matte(0x120a06), 0, 1.0, 0.8), halo(C.orange, 3.2, 0.3), mesh(new THREE.CylinderGeometry(0.8, 0.95, 0.16, 24), M.metal(0x1a2250, 0.3, 0.8), 0, 0.4, 0));
  return Object.assign(g, { head });
}
export function pen() {
  const g = new THREE.Group(), m = M.metal(C.gold, 0.2, 1);
  g.add(mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.6, 12), m, 0, 0.3, 0), mesh(new THREE.ConeGeometry(0.05, 0.16, 10), M.metal(0xeef2ff, 0.15, 1), 0, -0.08, 0).rotateX(Math.PI), halo(C.gold, 0.9, 0.5));
  g.rotation.z = 0.7; return g;
}
export function eyeball() {
  const g = new THREE.Group(); g.add(mesh(new THREE.SphereGeometry(0.5, 28, 20), new THREE.MeshPhysicalMaterial({ color: 0xeef6ff, roughness: 0.15, clearcoat: 1 })));
  const iris = mesh(new THREE.CircleGeometry(0.24, 28), M.neon(C.cyan, 1.6), 0, 0, 0.495), pup = mesh(new THREE.CircleGeometry(0.1, 20), new THREE.MeshBasicMaterial({ color: 0x02040a }), 0, 0, 0.5);
  const look = new THREE.Group(); look.add(iris, pup); g.add(look, halo(C.cyan, 2.2, 0.4)); return Object.assign(g, { look });
}

/* ───────────────── LÍNH THẬT CỦA GAME ───────────────── */
/** Một bản lính trong cảnh (hoặc bản phản chiếu của nó): các khớp đã ánh xạ sang bản nhân bản. */
interface Part { g: THREE.Group; armL: THREE.Object3D; armR: THREE.Object3D; elbowL: THREE.Object3D; elbowR: THREE.Object3D; handR: THREE.Object3D; hip: THREE.Object3D; head: THREE.Object3D; pivot: THREE.Object3D; sling: THREE.Object3D | undefined }
export interface Actor { root: THREE.Group; mirror: THREE.Group | null; ready(): void; slung(): void; arms(l: number, r: number, spread?: number): void; rightArm(x: number, elbow: number): void; cheer(k: number): void; breathe(T: number, ph?: number): void; lift(y: number): void; handR(): THREE.Vector3 }
let SMAT: THREE.MeshStandardMaterial | null = null;
const sharedMat = () => (SMAT ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.02 }));
/** MẪU lính dựng bằng đúng hàm của game (buildSoldier + súng + đồng phục đúng nước), đã cầm súng sẵn (ngón tay đã gập). Dựng tốn thời gian nên mỗi người chỉ dựng MỘT lần, các cảnh nhân bản từ mẫu. */
interface Tpl { s: ReturnType<typeof buildSoldier>; rig: GunRig; nodes: THREE.Object3D[]; idx: Map<THREE.Object3D, number> }
const TPL = new Map<string, Tpl>();
const keyOf = (i: number, me: boolean) => (me ? "me" : "s" + (i % SQUAD.length));
function template(i: number, me: boolean): Tpl {
  const key = keyOf(i, me); let t = TPL.get(key); if (t) return t;
  const L = me ? lookOf(profile().equipped, owns) : null, def = me ? mergeDef(nativeDef(SQUAD[0]), L!) : nativeDef(SQUAD[i % SQUAD.length]);
  const s = buildSoldier(def, sharedMat(), COLORS[i % COLORS.length]), rig = attachGun(s.g, "rifle", false, def.pack ? -0.3 : -0.16, L?.guns); equipGun(rig, "rifle");
  s.armL.rotation.set(-0.75, 0, 0.3); s.armR.rotation.set(-0.75, 0, -0.3);
  for (const a of [s.armL, s.armR]) { a.userData.elbow.rotation.x = -1.0; curlArm(a, 1.4, 0.8); }   // ngón tay gập ôm báng súng: nhân bản sẽ mang theo dáng này
  rig.pivot.rotation.x = 0.1; rig.pivot.position.y = 1.204;
  const nodes: THREE.Object3D[] = [], idx = new Map<THREE.Object3D, number>(); s.g.traverse((o) => { idx.set(o, nodes.length); nodes.push(o); });
  TPL.set(key, (t = { s, rig, nodes, idx })); return t;
}
/** Dựng sẵn các mẫu lính (gọi lúc rảnh khi mở màn để lúc cuộn tới cảnh không bị khựng). */
export function prewarmActors(): (() => boolean) {
  const todo: [number, boolean][] = [[0, true], [1, false], [2, false], [3, false], [4, false], [5, false]];
  return () => { const n = todo.shift(); if (!n) return false; try { template(n[0], n[1]); } catch { /* bỏ qua */ } return todo.length > 0; };
}
function instance(tp: Tpl): Part {
  // Object3D.clone() sao chép userData bằng JSON (mà userData của lính chứa cả đối tượng 3D → rất chậm): gỡ tạm rồi trả lại
  const saved = tp.nodes.map((o) => o.userData); for (const o of tp.nodes) o.userData = {};
  const g = tp.s.g.clone(true); tp.nodes.forEach((o, k) => { o.userData = saved[k]; });
  const nodes: THREE.Object3D[] = []; g.traverse((o) => nodes.push(o));
  const m = (o: THREE.Object3D) => nodes[tp.idx.get(o)!];
  return { g, armL: m(tp.s.armL), armR: m(tp.s.armR), elbowL: m(tp.s.armL.userData.elbow), elbowR: m(tp.s.armR.userData.elbow), handR: m(tp.s.armR.userData.hand), hip: m(tp.s.hip), head: m(tp.s.head), pivot: m(tp.rig.pivot), sling: tp.rig.slung.rifle ? m(tp.rig.slung.rifle) : undefined };
}
/** Lính thật của game đặt vào cảnh. i = chỉ số trong SQUAD; me = true → mặc đúng bộ ĐANG TRANG BỊ của người chơi. Kèm bản lật gương dưới sàn để tạo phản chiếu. */
export function actor(i: number, o: { me?: boolean; reflect?: boolean } = {}): Actor {
  const tp = template(i, !!o.me), root = new THREE.Group(), a = instance(tp), parts = [a]; root.add(a.g);
  let mirror: THREE.Group | null = null;
  if (o.reflect !== false) { const b = instance(tp); parts.push(b); mirror = new THREE.Group(); mirror.scale.y = -1; mirror.add(b.g); root.add(mirror); }
  const each = (f: (p: Part) => void) => parts.forEach(f);
  const act: Actor = {
    root, mirror,
    /** nâng người lên cao y (nhảy / bay): bản phản chiếu đi xuống đối xứng qua sàn */
    lift(y) { root.position.y = y; if (mirror) mirror.position.y = -2 * y; },
    ready() { each((p) => { p.pivot.visible = true; p.armL.rotation.set(-0.75, 0, 0.3); p.armR.rotation.set(-0.75, 0, -0.3); p.elbowL.rotation.x = p.elbowR.rotation.x = -1.0; p.pivot.rotation.x = 0.1; p.pivot.position.y = 1.204; if (p.sling) p.sling.visible = false; }); },
    /** súng đeo sau lưng, tay buông tự nhiên (để làm động tác) */
    slung() { each((p) => { p.pivot.visible = false; if (p.sling) p.sling.visible = true; p.elbowL.rotation.x = p.elbowR.rotation.x = -0.25; p.armL.rotation.set(0, 0, 0.12); p.armR.rotation.set(0, 0, -0.12); }); },
    /** tay trái / phải (rad quanh trục x, âm = đưa ra trước / lên cao), spread = dang ngang */
    arms(l, r, spread = 0.12) { each((p) => { p.armL.rotation.set(l, 0, spread); p.armR.rotation.set(r, 0, -spread); }); },
    rightArm(x, elbow) { each((p) => { p.armR.rotation.set(x, 0, -0.18); p.elbowR.rotation.x = elbow; }); },
    cheer(k) { each((p) => { p.pivot.visible = false; if (p.sling) p.sling.visible = true; p.armL.rotation.set(-2.6 * k, 0, 0.35 * k); p.armR.rotation.set(-2.6 * k, 0, -0.35 * k); p.elbowL.rotation.x = p.elbowR.rotation.x = -0.35 * k; }); },
    breathe(T, ph = 0) { each((p) => { p.g.position.y = 0.012 * Math.sin(T * 1.8 + ph); p.head.rotation.y = 0.1 * Math.sin(T * 0.7 + ph); p.head.rotation.x = 0.03 * Math.sin(T * 1.3 + ph); }); },
    handR() { root.updateWorldMatrix(true, true); return parts[0].handR.getWorldPosition(new THREE.Vector3()); },
  };
  act.ready(); return act;
}
/** Chỗ bàn tay phải (toạ độ thế giới) — dùng để phong bì bay ra từ tay lính. */
export const handPos = (a: Actor) => a.handR();

/* ───────────────── lớp phủ cuối khung hình: bo góc + vignette + viền ───────────────── */
const OV_V = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
const OV_F = `varying vec2 vUv; uniform vec2 uRes; uniform float uRad, uT, uMode;
float sdr(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){ vec2 px = (vUv - .5) * uRes; float d = sdr(px, uRes * .5, uRad);
  if (uMode < .5) { gl_FragColor = vec4(0., 0., 0., smoothstep(-.5, .8, d)); return; }   // chế độ 0: xoá phần ngoài bo góc
  vec2 u = vUv - .5; float v = smoothstep(.25, .95, length(u * vec2(1.05, 1.25)) * 1.25); float edge = smoothstep(-2.2, -.6, d) * (1. - smoothstep(-.6, .6, d));
  float g = (hash(vUv * uRes + uT) - .5) * .045; vec3 c = vec3(.01, .02, .06) * v * .95 + g + vec3(.42, .55, 1.) * edge * .22;
  gl_FragColor = vec4(max(c, 0.), v * .78 + edge * .3 + .02); }`;
export function makeOverlay() {
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const U = { uRes: { value: new THREE.Vector2(1, 1) }, uRad: { value: 22 }, uT: { value: 0 }, uMode: { value: 0 } };
  const mk = (mode: number, blend: Partial<THREE.ShaderMaterialParameters>) => { const m = new THREE.ShaderMaterial({ vertexShader: OV_V, fragmentShader: OV_F, transparent: true, depthTest: false, depthWrite: false, uniforms: { ...U, uMode: { value: mode } }, ...blend }); const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; q.renderOrder = mode; scene.add(q); return m; };
  const mats = [mk(1, {}), mk(0, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor })];
  return { scene, cam, set(w: number, h: number, rad: number, T: number) { for (const m of mats) { m.uniforms.uRes.value.set(w, h); m.uniforms.uRad.value = rad; m.uniforms.uT.value = T % 7; } } };
}
