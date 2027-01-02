import * as THREE from "three";
import type { Entity } from "../types";

/**
 * NGOẠI HÌNH THỨC TỈNH: quái thú khổng lồ (model ag.obj, đóng gói thành public/models/awaken.bin). Muốn đổi cỡ / màu / mắt / chuyển động → chỉ sửa tệp này.
 * Model không có xương → tay, chân, đuôi chuyển động bằng shader (uốn đỉnh theo vùng). Toạ độ model: y cao (-0.40 → 0.41), mặt nhìn +z.
 */
export const BOSS_H = 9;          // chiều cao (m) — lính thường ~1,85 m
export const BOSS_RADIUS = 2.4;   // bán kính trúng đạn / va chạm (m)
const EYE = { x: 0.042, y: 0.231, z: 0.434, r: 0.011, color: 0xff2a1a };
const ARMOR = 0x5a4474, SHADE = 0x1c1228, BONE = 0xeaddba, CHEST = 0x7a2c4c, MOUTH = 0x6a0c16;
const MIN_Y = -0.4038, HEIGHT = 0.8093, MID_Z = 0.12, HIDDEN = 31, TAG_Y = BOSS_H + 1;

const U = { awkT: { value: 0 }, awkPh: { value: 0 }, awkWalk: { value: 0 }, awkAtk: { value: 0 } };
let loading: Promise<THREE.Group | null> | null = null, model: THREE.Group | null = null;
const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.3, emissive: 0x2c1048, emissiveIntensity: 0.9 });
mat.onBeforeCompile = (s) => {
  Object.assign(s.uniforms, U);
  s.vertexShader = `uniform float awkT, awkPh, awkWalk, awkAtk;
vec3 awkTurn(vec3 p, vec2 c, float a) { float y = p.y - c.x, z = p.z - c.y, cs = cos(a), sn = sin(a); return vec3(p.x, c.x + y * cs - z * sn, c.y + y * sn + z * cs); }
` + s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
{
  float side = sign(position.x), ax = abs(position.x);
  float arm = smoothstep(0.17, 0.25, ax) * smoothstep(-0.28, -0.18, position.y) * smoothstep(0.2, 0.06, position.y);
  float leg = (1.0 - arm) * smoothstep(-0.09, -0.24, position.y) * smoothstep(-0.2, -0.08, position.z) * smoothstep(0.0, 0.07, ax);
  float tail = smoothstep(-0.12, -0.4, position.z) * smoothstep(0.05, -0.1, position.y);
  float step_ = sin(awkPh) * side * awkWalk;
  transformed = mix(transformed, awkTurn(transformed, vec2(-0.12, 0.05), step_ * 0.55), leg);
  transformed = mix(transformed, awkTurn(transformed, vec2(0.13, 0.08), -step_ * 0.35 - awkAtk * 1.5), arm);
  transformed.x += sin(awkT * 2.2 + position.z * 9.0) * 0.09 * tail;
  transformed.y += sin(awkT * 1.6) * 0.006 * smoothstep(-0.15, 0.1, position.y);
}`);
};

/** Tô màu theo hình khối (file không kèm màu): đầu gai / sừng / móng = xương, khe lõm = tối, còn lại = giáp tím đen. */
function paint(pos: Float32Array, index: Uint32Array, nrm: ArrayLike<number>) {
  const n = pos.length / 3, sum = new Float32Array(n * 3), cnt = new Uint16Array(n), len = new Float32Array(n), col = new Float32Array(n * 3);
  for (let i = 0; i < index.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = index[i + k], b = index[i + ((k + 1) % 3)];
    for (const [p, q] of [[a, b], [b, a]]) { for (let d = 0; d < 3; d++) sum[p * 3 + d] += pos[q * 3 + d]; cnt[p]++; len[p] += Math.hypot(pos[p * 3] - pos[q * 3], pos[p * 3 + 1] - pos[q * 3 + 1], pos[p * 3 + 2] - pos[q * 3 + 2]); }
  }
  const armor = new THREE.Color(ARMOR), shade = new THREE.Color(SHADE), bone = new THREE.Color(BONE), chest = new THREE.Color(CHEST), mouth = new THREE.Color(MOUTH), c = new THREE.Color();
  const smooth = THREE.MathUtils.smoothstep;
  for (let v = 0; v < n; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2], m = cnt[v] || 1;
    let bulge = 0; for (let d = 0; d < 3; d++) bulge += nrm[v * 3 + d] * (pos[v * 3 + d] - sum[v * 3 + d] / m);
    bulge /= len[v] / m || 1;   // > 0: đỉnh nhọn lồi · < 0: khe lõm
    c.copy(armor);
    if (y > -0.02 && y < 0.14 && Math.abs(x) < 0.13 && z > 0.1) c.lerp(chest, 0.7);
    c.lerp(shade, smooth(-bulge, 0.03, 0.22));
    c.lerp(bone, smooth(bulge, 0.18, 0.42));
    if (y > 0.28 && Math.abs(x) > 0.075) c.lerp(bone, smooth(y, 0.28, 0.33));   // cặp sừng lớn
    if (Math.abs(x) < 0.05 && y > 0.1 && y < 0.17 && z > 0.33 && bulge < 0.1) c.copy(mouth);
    col.set([c.r, c.g, c.b], v * 3);
  }
  return col;
}

function build(buf: ArrayBuffer): THREE.Group {
  const dv = new DataView(buf);
  if (dv.getUint32(0, false) !== 0x41574b31) throw new Error("bad model file");   // "AWK1"
  const nv = dv.getUint32(4, true), nt = dv.getUint32(8, true), f = (i: number) => dv.getFloat32(12 + i * 4, true);
  const q = new Uint16Array(buf, 36, nv * 3), pos = new Float32Array(nv * 3);
  for (let i = 0; i < pos.length; i++) pos[i] = f(i % 3) + (q[i] / 65535) * f(3 + (i % 3));
  const index = new Uint32Array(buf, Math.ceil((36 + nv * 6) / 4) * 4, nt * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setIndex(new THREE.BufferAttribute(index, 1)); geo.computeVertexNormals();
  geo.setAttribute("color", new THREE.BufferAttribute(paint(pos, index, geo.attributes.normal.array), 3));
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false;
  for (const s of [-1, 1]) {   // mắt phát sáng
    const eye = new THREE.Mesh(new THREE.SphereGeometry(EYE.r, 12, 8), new THREE.MeshBasicMaterial({ color: EYE.color, toneMapped: false }));
    const halo = new THREE.Mesh(new THREE.SphereGeometry(EYE.r * 2, 12, 8), new THREE.MeshBasicMaterial({ color: EYE.color, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
    eye.position.set(s * EYE.x, EYE.y, EYE.z); eye.add(halo); mesh.add(eye);
  }
  const k = BOSS_H / HEIGHT; mesh.scale.setScalar(k); mesh.position.set(0, -MIN_Y * k, -MID_Z * k);
  const g = new THREE.Group(); g.add(mesh); return g;
}
/** Nạp model một lần (gọi sớm lúc vào ván để khi thức tỉnh hiện ngay). */
export function loadAwaken() {
  return (loading ??= fetch("/models/awaken.bin").then(async (r) => { if (!r.ok) throw new Error(String(r.status)); return (model = build(await r.arrayBuffer())); })
    .catch((e) => { console.warn("[awaken] không nạp được model", e); loading = null; return null; }));
}

const ring = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.22, 8, 64), new THREE.MeshBasicMaterial({ color: 0xc04bff }));
ring.rotation.x = Math.PI / 2; ring.position.y = 0.15;
const aura = new THREE.PointLight(0x9b30ff, 220, 30); aura.position.set(0, 5, 3.5);
const root = new THREE.Group(); root.name = "awakened"; root.add(ring, aura);
let worn: Entity | null = null, px = 0, pz = 0, walk = 0, atk = 0;

/** Ẩn thân lính (kể cả súng / vũ khí gắn thêm sau) bằng layer — không đụng cờ visible mà các hệ khác đang bật tắt. Bảng tên giữ lại. */
function hide(o: THREE.Object3D, tag: THREE.Object3D | undefined) {
  for (const c of o.children) {
    if (c === root || c === tag) continue;
    if (c.userData.awkMask === undefined) { c.userData.awkMask = c.layers.mask; c.layers.set(HIDDEN); }
    hide(c, tag);
  }
}
const show = (o: THREE.Object3D) => o.traverse((c) => { if (c.userData.awkMask !== undefined) { c.layers.mask = c.userData.awkMask; c.userData.awkMask = undefined; } });

export function morph(e: Entity, mine: boolean) {
  worn = e; px = e.x; pz = e.z; walk = atk = 0;
  e.g.scale.setScalar(1); e.g.add(root);
  const tag = e.g.userData.tag as THREE.Object3D | undefined;
  if (tag) { tag.position.y = TAG_Y; tag.scale.set(3, 0.76, 1); tag.visible = !mine; }   // của mình thì ẩn để không che thanh máu
  void loadAwaken().then((m) => { if (m && worn === e) { root.add(m); updateAwakenLook(e, 0); } });
}
export function unmorph(e: Entity) {
  worn = null; e.g.remove(root); if (model) root.remove(model); show(e.g);
  const tag = e.g.userData.tag as THREE.Object3D | undefined;
  if (tag) { tag.position.y = 2.25; tag.scale.set(0.95, 0.24, 1); tag.visible = true; }
}
/** Vung tay khi ra đòn. */
export const awakenStrike = () => { atk = 1; };
export function updateAwakenLook(e: Entity, dt: number) {
  if (!model || model.parent !== root) return;   // model chưa nạp xong: tạm thấy lính thường
  hide(e.g, e.g.userData.tag);
  const speed = dt > 0 ? Math.hypot(e.x - px, e.z - pz) / dt : 0; px = e.x; pz = e.z;
  walk += ((speed > 0.5 ? 1 : 0) - walk) * Math.min(1, dt * 8); atk = Math.max(0, atk - dt * 2.5);
  U.awkT.value += dt; U.awkPh.value += Math.min(speed, 9) * dt * 0.9; U.awkWalk.value = walk; U.awkAtk.value = Math.sin(Math.PI * atk);
  model.position.y = Math.abs(Math.sin(U.awkPh.value)) * 0.35 * walk;
  mat.emissive.setHex((e.flash ?? 0) > 0 ? 0x521030 : 0x2c1048);
  ring.rotation.z += dt * 3;
}
