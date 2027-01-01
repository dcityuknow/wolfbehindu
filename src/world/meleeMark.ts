import * as THREE from "three";
import { scene } from "./scene";
import { groundAt, terrainRay } from "./island";
import { voxelRay } from "./voxhit";
import { bulletRay } from "./shootable";
import { meleeSnd } from "./meleeSounds";
import { me } from "./characters";
import { sparks } from "./meleeVfx";

/** DẤU VẾT kiếm khí trên đất, cỏ, núi, tường, cây: vết chém cháy sém, lõi sáng nguội dần. Chỉ là hình ảnh. */
const MAX = 90, LIFE = 12;
type Mark = { g: THREE.Group; t: number; at: THREE.Vector3 };
const marks: Mark[] = [];
let texs: THREE.Texture[] | null = null;
function textures() {
  if (texs) return texs;
  return (texs = [0, 1].map((glow) => {
    const cv = document.createElement("canvas"); cv.width = 256; cv.height = 64;
    const x = cv.getContext("2d")!; x.translate(128, 32);
    x.fillStyle = x.strokeStyle = x.shadowColor = glow ? "#fff" : "#120c08"; x.shadowBlur = glow ? 8 : 12;
    const h = glow ? 5 : 13;
    x.beginPath(); x.moveTo(-122, 0); x.quadraticCurveTo(0, -h * 2, 122, 0); x.quadraticCurveTo(0, h, -122, 0); x.fill();
    x.lineWidth = glow ? 2 : 4;   // vết nứt rẽ nhánh
    for (let i = 0; i < 9; i++) { const u = -80 + i * 20, s = i % 2 ? 1 : -1; x.beginPath(); x.moveTo(u, 0); x.lineTo(u + 9, s * 10); x.lineTo(u + 22, s * (18 + (i % 3) * 5)); x.stroke(); }
    return new THREE.CanvasTexture(cv);
  }));
}
const mat = (i: number, color: number) => new THREE.MeshBasicMaterial({ map: textures()[i], color, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, blending: i ? THREE.AdditiveBlending : THREE.NormalBlending });
const Z = new THREE.Vector3(0, 0, 1);

/* ── HỐ NỨT: vết nứt toả tròn + lõi sáng + đá vỡ trồi lên + bụi ── */
let pits: THREE.Texture[] | null = null;
function pitTextures() {
  if (pits) return pits;
  return (pits = [0, 1].map((glow) => {
    const cv = document.createElement("canvas"); cv.width = cv.height = 256;
    const x = cv.getContext("2d")!; x.translate(128, 128);
    const core = x.createRadialGradient(0, 0, 0, 0, 0, glow ? 60 : 72);
    core.addColorStop(0, glow ? "#fff" : "#0b0705"); core.addColorStop(0.55, glow ? "#fff8" : "#1d130ce0"); core.addColorStop(1, "#0000");
    x.fillStyle = core; x.beginPath(); x.arc(0, 0, 72, 0, 7); x.fill();
    x.strokeStyle = glow ? "#fff" : "#140d08"; x.lineCap = "round";
    for (let i = 0; i < 11; i++) {   // mỗi khe nứt gãy khúc, nhỏ dần ra ngoài
      let a = (i / 11) * 6.283 + (i % 3) * 0.17, r = 14, px = Math.cos(a) * r, py = Math.sin(a) * r;
      for (let k = 0; k < 4; k++) {
        a += ((i * 7 + k * 5) % 9 - 4) * 0.09; r += 18 + ((i + k) % 3) * 7;
        const nx = Math.cos(a) * r, ny = Math.sin(a) * r;
        x.lineWidth = (glow ? 4 : 10) * (1 - k * 0.22); x.beginPath(); x.moveTo(px, py); x.lineTo(nx, ny); x.stroke(); px = nx; py = ny;
      }
    }
    return new THREE.CanvasTexture(cv);
  }));
}
const rockGeo = new THREE.DodecahedronGeometry(1, 0), rockMat = new THREE.MeshStandardMaterial({ color: 0x6b5a48, roughness: 1, flatShading: true });
let puff: THREE.Texture | null = null;
function puffTex() {
  if (puff) return puff;
  const cv = document.createElement("canvas"); cv.width = cv.height = 64;
  const x = cv.getContext("2d")!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "#ffff"); g.addColorStop(1, "#fff0"); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return (puff = new THREE.CanvasTexture(cv));
}
export function crater(at: THREE.Vector3, color: number, size = 1) {
  if (marks.some((m) => m.t < 0.3 && m.at.distanceTo(at) < 0.5)) return;
  const h = (x: number, z: number) => Math.max(-0.6, Math.min(0.6, groundAt(at.x + x, at.z + z) - at.y));
  const geo = new THREE.PlaneGeometry(2.1 * size, 2.1 * size, 10, 10).rotateY(0).rotateX(-Math.PI / 2).rotateY(Math.random() * 6.28);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, h(p.getX(i), p.getZ(i)) + 0.08);
  const g = new THREE.Group(), burn = mat(0, 0xffffff), hot = mat(1, color);
  burn.map = pitTextures()[0]; hot.map = pitTextures()[1];
  g.add(new THREE.Mesh(geo, burn), new THREE.Mesh(geo, hot));
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, 11), d = new THREE.Object3D();
  for (let i = 0; i < 11; i++) {   // mảng đất đá bị hất nghiêng quanh miệng hố
    const a = (i / 11) * 6.283 + Math.random() * 0.4, r = (0.34 + Math.random() * 0.3) * size, s = (0.07 + Math.random() * 0.09) * size;
    d.position.set(Math.sin(a) * r, h(Math.sin(a) * r, Math.cos(a) * r) + s * 0.6, Math.cos(a) * r);
    d.rotation.set(-0.6, a, Math.random() - 0.5, "YXZ"); d.scale.set(s, s * 0.6, s * 1.5); d.updateMatrix(); rocks.setMatrixAt(i, d.matrix);
  }
  const dustMat = new THREE.SpriteMaterial({ map: puffTex(), color: 0xb9a58a, transparent: true, depthWrite: false });
  const dust = new THREE.Group();
  for (let i = 0; i < 4; i++) { const s = new THREE.Sprite(dustMat); s.position.set(Math.sin(i * 1.7) * 0.4 * size, 0.2, Math.cos(i * 1.7) * 0.4 * size); dust.add(s); }
  g.add(rocks, dust); g.position.copy(at);
  push(g, at);
  const near = 1 - Math.hypot(me().x - at.x, me().z - at.z) / 35;
  if (near > 0) meleeSnd.stick(near);
  sparks(at, color, 24, 6, 0.6); sparks(at, 0x8a6a45, 14, 4, 0.7, 12);
}
function push(g: THREE.Group, at: THREE.Vector3) {
  scene.add(g);
  if (!marks.length) { last = performance.now(); requestAnimationFrame(tick); }
  marks.push({ g, t: 0, at: at.clone() });
  if (marks.length > MAX) remove(marks.shift()!);
}
function remove(m: Mark) { scene.remove(m.g); const [a, b] = m.g.children as THREE.Mesh[]; a.geometry.dispose(); (a.material as THREE.Material).dispose(); (b.material as THREE.Material).dispose();
  const [rocks, dust] = m.g.children.slice(2) as [THREE.InstancedMesh?, THREE.Group?];
  rocks?.dispose(); (dust?.children[0] as THREE.Sprite | undefined)?.material.dispose(); }
let last = 0;
function tick() {
  const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
  for (let i = marks.length - 1; i >= 0; i--) {
    const m = marks[i]; m.t += dt;
    const [burn, hot] = (m.g.children as THREE.Mesh[]).map((c) => c.material as THREE.MeshBasicMaterial);
    burn.opacity = 0.8 * Math.min(1, (LIFE - m.t) / 3); hot.opacity = Math.max(0, 1 - m.t / 4);
    const [rocks, dust] = m.g.children.slice(2) as [THREE.InstancedMesh?, THREE.Group?];
    if (rocks) rocks.position.y = -0.3 * Math.max(0, m.t - LIFE + 2);   // đá lún dần trước khi biến mất
    if (dust) {
      for (const s of dust.children as THREE.Sprite[]) { s.scale.setScalar(0.4 + Math.min(1.3, m.t) * 0.9); s.position.y += dt * 0.5; s.material.opacity = Math.max(0, 0.55 * (1 - m.t / 1.3)); }
      dust.visible = m.t < 1.3;
    }
    if (m.t >= LIFE) { remove(m); marks.splice(i, 1); }
  }
  if (marks.length) requestAnimationFrame(tick);
}
export function mark(at: THREE.Vector3, n: THREE.Vector3, color: number, size = 1.4, angle = Math.random() * 6.28) {
  if (marks.some((m) => m.t < 0.3 && m.at.distanceTo(at) < 0.4)) return;
  const onGround = n.y > 0.6 && Math.abs(at.y - groundAt(at.x, at.z)) < 0.3;
  const geo = new THREE.PlaneGeometry(size, size * 0.35, 8, 3).rotateZ(angle);
  if (onGround) {   // ôm sát theo mặt đất gồ ghề
    geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, Math.max(-0.5, Math.min(0.5, groundAt(at.x + p.getX(i), at.z + p.getZ(i)) - at.y)) + 0.05);
  }
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, mat(0, 0xffffff)), new THREE.Mesh(geo, mat(1, color)));
  g.position.copy(at);
  if (!onGround) { g.quaternion.setFromUnitVectors(Z, n); g.position.addScaledVector(n, 0.04); }
  push(g, at);
  sparks(at, color, 12, 4, 0.4);
  if (onGround) sparks(at, 0x6fae3a, 8, 3, 0.6, 9);   // cỏ bị xới tung
}
/** Kiếm khí đi từ a tới b: chạm đất / núi / tường / cây thì để lại vết và trả về true. */
const d = new THREE.Vector3(), n = new THREE.Vector3(), hit = new THREE.Vector3();
export function strike(a: THREE.Vector3, b: THREE.Vector3, color: number, extra = 0, size = 1.4, angle?: number) {
  d.subVectors(b, a); const len = d.length(); if (len < 0.02) return false; d.divideScalar(len);
  let t = len + extra, found = false;
  const tg = terrainRay(a.x, a.y, a.z, d.x, d.y, d.z, t);
  if (tg >= 0) {
    t = tg; found = true; const x = a.x + d.x * tg, z = a.z + d.z * tg;
    n.set(groundAt(x - 0.5, z) - groundAt(x + 0.5, z), 1, groundAt(x, z - 0.5) - groundAt(x, z + 0.5)).normalize();
  }
  const v = voxelRay(a, d, t, n); if (v) { t = v.t; found = true; }
  const s = bulletRay(a, d, t, n); if (s) { t = s.t; found = true; }
  if (found) {
    hit.copy(a).addScaledVector(d, t);
    // kiếm khí cắm xuống đất → hố nứt; đường chém / vật đứng → vết chém
    if (angle === undefined && n.y > 0.6 && Math.abs(hit.y - groundAt(hit.x, hit.z)) < 0.3) crater(hit, color, Math.min(1.6, size * 0.6));
    else mark(hit, n, color, size, angle);
  }
  return found;
}
