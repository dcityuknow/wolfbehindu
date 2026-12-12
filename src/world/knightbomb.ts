import * as THREE from "three";
import { camera, scene } from "./scene";
import { KNIGHT } from "./sanctuary";
import { BOMB } from "./cineState";
import { bombSfx } from "../audio";
import { burst } from "./fx";
import { groundAt } from "./island";
import { SEAL } from "../story";
import { sun, sunOrb, hemi, sky } from "./scene";
import { SEA } from "./terrain";
import { COL, armCollapse } from "./collapse";
import { createNukeCloud, type NukeCloud } from "./nukeFx";
import { WATER_Y } from "./island";

/**
 * TƯỢNG HIỆP SĨ ĐEN = công trình phong ấn quả bom nguyên tử.
 *  • playBombCollapse() — Commando THUA (Spy thắng): vết nứt sáng lan trên ngực tượng → vỏ giáp bung ra (mảnh vỡ văng) → lộ quả bom → còi + đếm ngược 5 s → nổ, nấm mây, màn trắng → kết thúc.
 *  • playSealHold()     — Commando THẮNG: không hiệu ứng rườm rà, chỉ xác nhận phong ấn giữ vững.
 * Toàn bộ là lớp hiển thị (không đụng hợp đồng): gọi từ gameplay/round.ts khi finish(). Tọa độ mô hình tượng: x = ngang, y = cao (0..100), z = trước (+); ngực giáp cao ~62.8–72.2 m, nhô tới z ≈ 12 m.
 */
const T_BREAK = 4.6, T_COUNT = 6.4, COUNT_N = 10, T_BOOM = T_COUNT + COUNT_N, POST = 28, T_END = T_BOOM + POST;   // POST = giây sau vụ nổ: camera lùi xa, sóng xung kích, đảo vỡ + chìm
const sm5 = (k: number) => { k = Math.min(1, Math.max(0, k)); return k * k * k * (k * (k * 6 - 15) + 10); };
const CHEST = new THREE.Vector3(0, 69, 0);               // tâm hốc ngực (toạ độ mô hình)
const ez = (k: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, k)), 3);
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const bulgeZ = (x: number, y: number) => { const t = (y - 67.5) / 4.7, e = Math.pow(Math.min(1, Math.abs(x) / 17.5), 4); return 7.5 + 4.7 * Math.sqrt(Math.max(0, 1 - t * t)) * (1 - e); };

/* ───────── DOM phủ lên màn hình (tạo khi cần) ───────── */
let ui: { root: HTMLDivElement; black: HTMLDivElement; flash: HTMLDivElement; banner: HTMLDivElement; count: HTMLDivElement; hud: string; dust: HTMLDivElement; barT: HTMLDivElement; barB: HTMLDivElement } | null = null;
function mkUi() {
  const root = document.createElement("div"); root.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:8;font-family:inherit";
  const d = (css: string) => { const e = document.createElement("div"); e.style.cssText = "position:absolute;" + css; root.appendChild(e); return e; };
  const black = d("inset:0;background:#000;opacity:1"), flash = d("inset:0;background:#fff;opacity:0");
  const banner = d("left:0;right:0;top:9%;text-align:center;font-weight:900;letter-spacing:3px;text-shadow:0 0 18px #000;opacity:0;transition:opacity .4s");
  const count = d("left:0;right:0;bottom:11%;text-align:center;color:#ff3b30;text-shadow:0 0 22px #f00,0 0 6px #000;opacity:0");
  const dust = d("inset:0;opacity:0;mix-blend-mode:multiply;background:radial-gradient(ellipse at 50% 55%,rgba(255,196,140,.55),rgba(120,70,40,.85) 100%)");   // bụi + khói phủ màu cảnh sau vụ nổ
  const barT = d("left:0;right:0;top:0;height:0;background:#000;transition:height 1.4s ease-out"), barB = d("left:0;right:0;bottom:0;height:0;background:#000;transition:height 1.4s ease-out");   // thanh đen chiếu phim
  document.body.appendChild(root);
  const hudEl = document.getElementById("hud"), hud = hudEl?.style.display ?? ""; if (hudEl) hudEl.style.display = "none";
  ui = { root, black, flash, banner, count, hud, dust, barT, barB };
  return ui;
}
function dropUi() { if (!ui) return; const u = ui; ui = null; const h = document.getElementById("hud"); if (h) h.style.display = u.hud; setTimeout(() => u.root.remove(), 500); }
const say = (txt: string, color: string, size = 40) => { if (!ui) return; ui.banner.textContent = txt; ui.banner.style.color = color; ui.banner.style.fontSize = size + "px"; ui.banner.style.opacity = "1"; };

/* ───────── vật thể 3D (dựng lười, 1 lần) ───────── */
const K = KNIGHT.mesh, W = new THREE.Vector3();
const toW = (x: number, y: number, z: number, o = new THREE.Vector3()) => K.localToWorld(o.set(x, y, z));
const glowTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d")!, g = x.createRadialGradient(64, 64, 2, 64, 64, 64); g.addColorStop(0, "rgba(255,240,200,1)"); g.addColorStop(0.3, "rgba(255,150,50,.6)"); g.addColorStop(1, "rgba(255,80,0,0)"); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
const trefoilTex = () => {
  const c = document.createElement("canvas"); c.width = c.height = 256; const x = c.getContext("2d")!;
  x.fillStyle = "#f2c200"; x.beginPath(); x.arc(128, 128, 124, 0, 7); x.fill(); x.fillStyle = "#111";
  for (let k = 0; k < 3; k++) { const a = k * 2.0944 - 2.618; x.beginPath(); x.moveTo(128 + Math.cos(a) * 30, 128 + Math.sin(a) * 30); x.arc(128, 128, 104, a, a + 1.0472); x.lineTo(128 + Math.cos(a + 1.0472) * 30, 128 + Math.sin(a + 1.0472) * 30); x.arc(128, 128, 30, a + 1.0472, a, true); x.fill(); }
  x.beginPath(); x.arc(128, 128, 18, 0, 7); x.fill(); return new THREE.CanvasTexture(c);
};

interface Crack { x0: number; y0: number; x1: number; y1: number; d: number }
function genCracks(): Crack[] {
  const out: Crack[] = [], add = (x: number, y: number, a: number, len: number, depth: number) => {
    let px = x, py = y, ang = a;
    for (let l = 0; l < len; l += 1.5) {
      ang += rnd(-0.4, 0.4); const nx = px + Math.cos(ang) * 1.6, ny = py + Math.sin(ang) * 1.6;
      if (Math.abs(nx) > 17 || ny < 62.5 || ny > 72.5) break;
      out.push({ x0: px, y0: py, x1: nx, y1: ny, d: Math.hypot(nx, ny - 67.5) }); px = nx; py = ny;
      if (depth < 2 && Math.random() < 0.3) add(px, py, ang + (Math.random() < 0.5 ? 0.8 : -0.8), rnd(3, 7), depth + 1);
    }
  };
  for (let i = 0; i < 12; i++) add(rnd(-1.5, 1.5), 67.5 + rnd(-1, 1), (i / 12) * 6.283 + rnd(-0.2, 0.2), rnd(9, 17), 0);
  return out.sort((a, b) => a.d - b.d);
}

let cracksI: THREE.InstancedMesh | null = null, nCracks = 0, bomb: THREE.Group | null = null, bombParts: { band: THREE.MeshBasicMaterial; glow: THREE.Sprite; light: THREE.PointLight } | null = null, cavity: THREE.Mesh | null = null;
let chunks: THREE.InstancedMesh | null = null; const CN = 260; const cv: { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Euler; w: THREE.Vector3; s: number; on: boolean }[] = [];
let origIndex: THREE.BufferAttribute | null = null;
const fire: THREE.Object3D[] = [];

function build() {
  if (bomb) return;
  // vết nứt sáng (gắn vào tượng, toạ độ mô hình)
  const cr = genCracks(); nCracks = cr.length;
  cracksI = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.34, 0.3), new THREE.MeshBasicMaterial({ color: 0xff7a1a, toneMapped: false, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }), nCracks);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  cr.forEach((c, i) => { const mx = (c.x0 + c.x1) / 2, my = (c.y0 + c.y1) / 2, len = Math.hypot(c.x1 - c.x0, c.y1 - c.y0) + 0.3; e.set(0, 0, Math.atan2(c.y1 - c.y0, c.x1 - c.x0)); q.setFromEuler(e); m.compose(new THREE.Vector3(mx, my, bulgeZ(mx, my) + 0.18), q, new THREE.Vector3(len, 1, 1)); cracksI!.setMatrixAt(i, m); });
  cracksI.count = 0; cracksI.frustumCulled = false; cracksI.visible = false; K.add(cracksI);
  // hốc tối sau lớp vỏ vỡ
  cavity = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.MeshBasicMaterial({ color: 0x2a0d04, side: THREE.BackSide }));
  cavity.scale.set(12.5, 5.8, 7); cavity.position.set(CHEST.x, CHEST.y, 2.5); cavity.visible = false; K.add(cavity);
  // quả bom
  bomb = new THREE.Group(); bomb.visible = false;
  const body = new THREE.Mesh(new THREE.SphereGeometry(5, 48, 32), new THREE.MeshStandardMaterial({ color: 0x34382f, metalness: 0.85, roughness: 0.35 }));
  const band = new THREE.MeshBasicMaterial({ color: 0xff7a1a, toneMapped: false });
  const rA = new THREE.Mesh(new THREE.TorusGeometry(5.05, 0.35, 10, 48), band); rA.rotation.x = Math.PI / 2;
  const rB = new THREE.Mesh(new THREE.TorusGeometry(5.05, 0.35, 10, 48), band); rB.rotation.y = Math.PI / 2;
  const tf = new THREE.Mesh(new THREE.CircleGeometry(3.1, 48), new THREE.MeshBasicMaterial({ map: trefoilTex(), toneMapped: false })); tf.rotation.y = Math.PI / 2; tf.position.set(5.04, 0, 0);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true, opacity: 0.5 })); glow.scale.setScalar(36); glow.renderOrder = 10;
  const light = new THREE.PointLight(0xff6a22, 0, 300, 1.2); light.position.set(14, 0, 0);
  bomb.add(body, rA, rB, tf, glow, light); scene.add(bomb); bombParts = { band, glow, light };
  // mảnh vỡ vỏ
  chunks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.45 }), CN);
  chunks.frustumCulled = false; chunks.castShadow = false; chunks.visible = false; chunks.count = CN;
  for (let i = 0; i < CN; i++) { cv.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), s: 0, on: false }); chunks.setMatrixAt(i, m.makeScale(0, 0, 0)); chunks.setColorAt(i, new THREE.Color(0x222222)); }
  scene.add(chunks);
}

/** Khoét hốc ngực: bỏ các mặt giáp nằm trong ellipsoid, và tung chúng ra thành mảnh vỡ. */
function carveChest() {
  const g = K.geometry as THREE.BufferGeometry, pos = g.getAttribute("position"), col = g.getAttribute("color"), idx = g.getIndex()!;
  origIndex ??= idx as THREE.BufferAttribute;
  const a = idx.array, keep: number[] = [], cut: number[] = [];
  for (let i = 0; i < a.length; i += 6) {
    const v = [a[i], a[i + 1], a[i + 2], a[i + 5]]; let x = 0, y = 0, z = 0; for (const k of v) { x += pos.getX(k); y += pos.getY(k); z += pos.getZ(k); } x /= 4; y /= 4; z /= 4;
    const inside = z > 3.5 && (x / 12) ** 2 + ((y - 69) / 5.4) ** 2 < 1;
    if (inside) cut.push(i, v[0]); else for (let k = 0; k < 6; k++) keep.push(a[i + k]);
  }
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(keep), 1));
  const c = new THREE.Color();
  for (let n = 0; n < CN && cut.length; n++) {
    const j = (Math.floor(Math.random() * (cut.length / 2))) * 2, vi = cut[j + 1], big = n < 14, p = cv[n];
    toW(pos.getX(vi), pos.getY(vi), pos.getZ(vi), p.p);
    p.v.set(rnd(6, big ? 14 : 26), rnd(2, 14), rnd(-14, 14)); p.w.set(rnd(-5, 5), rnd(-5, 5), rnd(-5, 5)); p.r.set(rnd(0, 6), rnd(0, 6), rnd(0, 6)); p.s = big ? rnd(2.6, 4.6) : rnd(0.7, 2.2); p.on = true;
    c.setRGB(col.getX(vi), col.getY(vi), col.getZ(vi)).multiplyScalar(0.9); chunks!.setColorAt(n, c);
  }
  if (chunks!.instanceColor) chunks!.instanceColor.needsUpdate = true; chunks!.visible = true;
}

/* ───────── điều phối ───────── */
let run: { t: number; test: boolean; done: () => void; st: number; lastDigit: number; sx: number } | null = null;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();

/** Chạy cảnh vỡ vỏ → lộ bom → đếm ngược → nổ. Resolve khi màn hình đã trắng/đen hẳn (lúc đó hiện bảng kết quả). test = chơi thử: xong thì khôi phục tượng. */
export function playBombCollapse(test = false): Promise<void> {
  if (run) return Promise.resolve();
  build(); const u = mkUi(); BOMB.active = true; BOMB.fog = 0.003; document.exitPointerLock?.();
  const skip = new Set<THREE.Object3D>([sunOrb, SEA.water, SEA.floor, cracksI!, bomb!, cavity!, chunks!]); armCollapse(scene, skip);   // vá shader vỡ-đảo lúc màn hình còn đen
  saved = { fov: Math.min(100, Math.max(45, camera.fov)), near: camera.near, far: camera.far, skyS: sky.scale.x, shI: (sun.shadow as any).intensity ?? 1, floorY: SEA.floor.position.y, hemiI: hemi.intensity };
  saved.fov = Math.min(100, Math.max(45, saved.fov)); camera.near = 0.5; camera.far = 3600; sky.scale.setScalar(3); camera.updateProjectionMatrix();
  COL.uBT.value = -1; SEA.wu.uBT.value = -1; SEA.wu.uBoil.value = 0; fx = null;
  for (const id of ["#meet", "#mini", "#splash"]) { const el = document.querySelector<HTMLElement>(id); if (el) el.style.display = "none"; }
  K.visible = true; KNIGHT.flora.visible = true; if (origIndex) K.geometry.setIndex(origIndex);
  cracksI!.visible = true; cracksI!.count = 0; bomb!.visible = false; cavity!.visible = false; chunks!.visible = false; cv.forEach((c) => (c.on = false));
  u.black.style.opacity = "1"; u.flash.style.opacity = "0"; u.count.style.opacity = "0"; u.banner.style.opacity = "0";
  bombSfx.rumble(T_BREAK);
  return new Promise<void>((res) => { run = { t: 0, test, done: res, st: 0, lastDigit: -1, sx: 0 }; });
}

function cleanup(test: boolean) {
  for (const o of fire) { scene.remove(o); } fire.length = 0; fx = null;
  if (cracksI) cracksI.visible = false; if (bomb) bomb.visible = false; if (cavity) cavity.visible = false; if (chunks) chunks.visible = false; if (debris) debris.visible = false;
  if (test) {   // chơi thử: khôi phục toàn bộ (tượng, đảo, biển, camera, sương, bóng đổ)
    K.visible = true; KNIGHT.flora.visible = true; if (origIndex) K.geometry.setIndex(origIndex);
    COL.uBT.value = -1; SEA.wu.uBT.value = -1; SEA.wu.uBoil.value = 0; SEA.floor.position.y = saved?.floorY ?? -3.02;
  }
  if (saved) { camera.fov = saved.fov; camera.near = saved.near; camera.far = saved.far; sky.scale.setScalar(saved.skyS); camera.updateProjectionMatrix(); (sun.shadow as any).intensity = saved.shI; hemi.intensity = saved.hemiI; saved = null; }
  BOMB.active = false; run = null;
}

/* ───────── hiệu ứng sau vụ nổ ───────── */
const DN = 1100;   // đá vụn voxel bay từ tâm nổ
let debris: THREE.InstancedMesh | null = null; const dv: { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Vector3; w: THREE.Vector3; s: number; on: boolean }[] = [];
let saved: { fov: number; near: number; far: number; skyS: number; shI: number; floorY: number; hemiI: number } | null = null;
function boomFx() {
  const base = new THREE.Vector3(KNIGHT.x, groundAt(KNIGHT.x, KNIGHT.z), KNIGHT.z), c = toW(0, 69, 10);
  const add = (c0: number, o: number) => new THREE.MeshBasicMaterial({ color: c0, transparent: true, opacity: o, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
  const cloud = createNukeCloud();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), add(0xffe6c0, 0.6)), core = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), add(0xffffff, 1));   // vỏ nén sáng + lõi trắng
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.975, 1, 160), new THREE.MeshBasicMaterial({ color: 0xfff0d8, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false })); ring.rotation.x = -Math.PI / 2;
  const lamp = new THREE.PointLight(0xffaa55, 0, 3000, 1);
  for (const o of [dome, core, lamp]) o.position.copy(c); ring.position.set(base.x, WATER_Y + 0.9, base.z); cloud.group.renderOrder = 6;
  scene.add(cloud.group, dome, core, ring, lamp); fire.push(cloud.group, dome, core, ring, lamp);
  burst(c, "fire", 70, 30, 0.9, 1.4, 6); burst(c, "dust", 60, 24, 1.2, 2.2, 5);
  // đá vụn voxel (màu cỏ / đất / đá) văng từ chân tượng
  if (!debris) { debris = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 }), DN); debris.frustumCulled = false; debris.userData.noCol = true; const col = new THREE.Color(), pal = [0x6bb04a, 0x7cc656, 0x8b6a45, 0x80603e, 0x8a8a8a, 0x969696, 0xdccb8a]; for (let i = 0; i < DN; i++) { dv.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Vector3(), w: new THREE.Vector3(), s: 1, on: false }); debris.setColorAt(i, col.setHex(pal[(Math.random() * pal.length) | 0])); } scene.add(debris); }
  for (let i = 0; i < DN; i++) {
    const d = dv[i], a = Math.random() * 6.283, rr = Math.pow(Math.random(), 0.6) * 60, sp = rnd(25, 120) * (1.2 - rr / 90);
    d.p.set(base.x + Math.cos(a) * rr, base.y + rnd(0, 10), base.z + Math.sin(a) * rr); d.v.set(Math.cos(a) * sp * rnd(0.3, 1), rnd(30, 150) * (1.2 - rr / 90), Math.sin(a) * sp * rnd(0.3, 1));
    d.w.set(rnd(-4, 4), rnd(-4, 4), rnd(-4, 4)); d.r.set(rnd(0, 6), rnd(0, 6), rnd(0, 6)); d.s = Math.random() < 0.12 ? rnd(5, 11) : rnd(1.6, 4.2); d.on = true;
  }
  debris.visible = true;
  return { cloud, dome, core, ring, lamp, base, c };
}
let fx: ReturnType<typeof boomFx> | null = null;

/** Gọi mỗi khung hình (main.ts), SAU updateCamera. */
export function updateBomb(dt: number) {
  const r = run; if (!r || !ui || !bomb || !bombParts) return;
  r.t += dt; const t = r.t, T = toW(CHEST.x, CHEST.y, CHEST.z, W).clone();
  // màn đen mờ dần vào cảnh
  if (r.st < 9) ui.black.style.opacity = String(Math.max(0, 1 - t / 0.9));
  // 1) vết nứt lan dần
  if (t < T_BREAK) {
    const k = ez(t / (T_BREAK - 0.4)); cracksI!.count = Math.floor(k * nCracks);
    (cracksI!.material as THREE.MeshBasicMaterial).opacity = 0.65 + 0.35 * Math.sin(t * 14);
    if (t > 0.4 && !r.st) { r.st = 1; say(SEAL.failed, "#ff6a3a"); bombSfx.crack(); }
    if (Math.random() < dt * 2.2) { bombSfx.crack(); burst(toW(rnd(-14, 14), rnd(63, 72), 12, new THREE.Vector3()), "dust", 8, 6, 0.5, 1.2, 2); }
    r.sx = 0.04 + 0.4 * (t / T_BREAK);
  }
  // 2) vỡ vỏ → lộ bom
  if (t >= T_BREAK && r.st < 2) {
    r.st = 2; carveChest(); cracksI!.visible = false; cavity!.visible = true;
    bomb.visible = true; bomb.position.copy(toW(CHEST.x, 69, 8.5, new THREE.Vector3())); bomb.rotation.y = 0;
    bombSfx.shatter(); bombSfx.alarm(T_BOOM - T_BREAK); say(SEAL.exposed, "#ffd24a", 36); r.sx = 1.6;
    burst(bomb.position, "dust", 80, 22, 1.3, 2.4, 5); burst(bomb.position, "spark", 60, 30, 0.35, 1.2, 7); ui.flash.style.opacity = "0.7";
  }
  if (r.st >= 2 && t < T_BOOM) {
    r.sx = Math.max(0.12 + (t - T_COUNT) * 0.1, r.sx - dt * 1.2);
    ui.flash.style.opacity = String(Math.max(0, Number(ui.flash.style.opacity) - dt * 2.2));
    const rate = t < T_COUNT ? 4 : 5 + (t - T_COUNT) * 3, pulse = 0.5 + 0.5 * Math.sin(t * rate * 2);
    bombParts.band.color.setRGB(1, 0.25 + 0.5 * pulse, 0.05 + 0.2 * pulse); bombParts.glow.material.opacity = 0.35 + 0.5 * pulse; bombParts.light.intensity = 40 + 160 * pulse * Math.min(1, (t - T_BREAK) / 2);
    if (t >= T_COUNT) {
      const d = COUNT_N - Math.floor(t - T_COUNT), f = (t - T_COUNT) % 1;
      if (d !== r.lastDigit) { r.lastDigit = d; bombSfx.beep(d === 1); }
      ui.banner.style.opacity = "1"; ui.banner.textContent = SEAL.detonation;
      ui.count.style.opacity = "1"; ui.count.innerHTML = `<div style="font-size:150px;font-weight:900;line-height:1;transform:scale(${1.25 - 0.25 * f});opacity:${1 - 0.35 * f}">${d}</div>`;
    }
  }
  // 3) nổ
  if (t >= T_BOOM && r.st < 3) {
    r.st = 3; fx = boomFx(); bombSfx.nuke(); r.sx = 6; ui.count.style.opacity = "0"; ui.banner.style.opacity = "0"; ui.flash.style.transition = "none"; ui.flash.style.opacity = "1";
    ui.barT.style.height = ui.barB.style.height = "11.5%"; (sun.shadow as any).intensity = 0;   // bóng đổ cũ (mặt đất chưa vỡ) sẽ sai chỗ khi mảnh đảo di chuyển
    for (const [dl, f] of [[0.9, bombSfx.wave], [2.5, () => bombSfx.crumble(10)], [5, () => bombSfx.sink(16)]] as [number, () => void][]) setTimeout(f, dl * 1000);
  }
  if (r.st === 3) {
    const a = t - T_BOOM, post = T_END - T_BOOM;
    if (a > 0.18 && fx) {   // đỉnh sáng: tượng + bom biến mất trong quả cầu lửa
      K.visible = false; KNIGHT.flora.visible = false; bomb.visible = false; chunks!.visible = false;
      ui.flash.style.opacity = String(Math.max(0, 1 - (a - 0.18) / 1.6));
    }
    if (fx) {
      const f = fx, gx = f.base.x, gz = f.base.z;
      COL.uBT.value = Math.max(0.0001, a); COL.uGZ.value.set(gx, 0, gz); SEA.wu.uBT.value = Math.max(0.0001, a); SEA.wu.uBC.value.set(gx, gz);
      SEA.wu.uBoil.value = sm5((a - 4) / 6) * (1 - sm5((a - 20) / 8) * 0.7);
      SEA.floor.position.y = a > 0.3 ? -400 : saved?.floorY ?? -3.02;   // đáy biển sâu: mảnh đảo chìm hẳn, không bị cắt ngang ở y = -3
      f.cloud.update(a, f.base, f.c, 1 - sm5((a - (post - 4)) / 3.5));
      f.dome.scale.setScalar(8 + 380 * ez(a / 1.6)); (f.dome.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.6 * (1 - a / 1.5));
      f.core.scale.setScalar(6 + 80 * ez(a / 1.4)); (f.core.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - a / 1.4);
      const R = Math.max(1, a * SEA.wu.uShock.value); f.ring.scale.setScalar(R); (f.ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.85 * (1 - a / 14));
      f.lamp.intensity = 2500 * Math.max(0, 1 - a / 5); f.lamp.position.set(f.c.x, f.c.y + 60 * ez(a / 4), f.c.z);
      ui.dust.style.opacity = String(0.55 * sm5((a - 2) / 8) * (1 - sm5((a - (post - 5)) / 4) * 0.4));
      hemi.intensity = (saved?.hemiI ?? 1.6) * (1 - 0.35 * sm5((a - 1) / 6));
    }
    r.sx = Math.max(0.25, 6 - a * 1.5);
    const fadeAt = post - 1.2;
    if (a > fadeAt) { ui.flash.style.transition = ""; ui.black.style.opacity = String(Math.min(1, (a - fadeAt) / 1)); }
    if (a >= post) { const done = r.done, test = r.test; r.st = 9; setTimeout(() => { cleanup(test); dropUi(); }, 600); done(); }
  }
  // đá vụn voxel bay
  if (debris && debris.visible && r.st >= 3) {
    for (let i = 0; i < DN; i++) {
      const d = dv[i]; if (!d.on) continue;
      d.v.y -= 22 * dt; d.p.addScaledVector(d.v, dt); d.r.addScaledVector(d.w, dt);
      if (d.p.y < WATER_Y - 1 && d.v.y < 0) { d.on = false; _m.makeScale(0, 0, 0); debris.setMatrixAt(i, _m); if (Math.random() < 0.08) burst(d.p, "dust", 3, 6, 1.2, 1.2, 2); continue; }
      _q.setFromEuler(_e.set(d.r.x, d.r.y, d.r.z)); debris.setMatrixAt(i, _m.compose(d.p, _q, _s.setScalar(d.s)));
    }
    debris.instanceMatrix.needsUpdate = true;
  }
  // mảnh vỡ: rơi theo trọng lực
  if (chunks && chunks.visible) {
    for (let i = 0; i < CN; i++) {
      const c = cv[i]; if (!c.on) continue;
      c.v.y -= 16 * dt; c.p.addScaledVector(c.v, dt); c.r.x += c.w.x * dt; c.r.y += c.w.y * dt; c.r.z += c.w.z * dt;
      const gy = groundAt(c.p.x, c.p.z); if (c.p.y < gy + c.s * 0.4) { c.on = false; burst(c.p, "dust", 4, 5, 0.6, 1, 2); _m.makeScale(0, 0, 0); chunks.setMatrixAt(i, _m); continue; }
      _q.setFromEuler(_e.copy(c.r)); chunks.setMatrixAt(i, _m.compose(c.p, _q, _s.setScalar(c.s)));
    }
    chunks.instanceMatrix.needsUpdate = true;
  }
  // camera: lúc tượng nứt → lộ bom (T_BREAK) camera ÉP SÁT ngực; ngay sau đó ZOOM XA NHANH DẦN suốt lúc đếm ngược 10 s, tới khi thấy trọn hòn đảo (~1,2 km, cao, xoay về Đông-Nam) thì bom mới nổ; sau nổ camera trôi chậm thêm
  {
    const clamp01 = (k: number) => Math.min(1, Math.max(0, k)), p = clamp01(t / T_BREAK), z = clamp01((t - T_BREAK) / (T_BOOM - T_BREAK)), e = Math.pow(z, 2.2), dr = t > T_BOOM ? clamp01((t - T_BOOM) / (T_END - T_BOOM)) : 0, sh = r.sx;
    BOMB.fog = 0.003 - 0.00235 * Math.min(1, e * 1.6);   // sương loãng dần theo độ zoom để thấy trọn đảo từ xa
    const dist = 175 - 62 * ez(p) + 1150 * e + 90 * dr, ang = 0.5 - 0.4 * p + 0.95 * e, hgt = 14 + 360 * Math.pow(e, 1.1) + 40 * dr;
    camera.position.set(T.x + Math.cos(ang) * dist + rnd(-sh, sh), T.y + hgt + rnd(-sh, sh) * 0.6, T.z + Math.sin(ang) * dist + rnd(-sh, sh));
    camera.lookAt(T.x * (1 - 0.5 * e), T.y - 2 + 150 * e, T.z * (1 - 0.5 * e));   // ngắm dần về giữa đảo để thấy trọn đảo
    const fv = (saved?.fov ?? 70) - 26 * e; if (Math.abs(camera.fov - fv) > 0.01) { camera.fov = fv; camera.updateProjectionMatrix(); }
  }
  camera.updateMatrixWorld();
}

/** Commando thắng: phong ấn giữ vững — chỉ một dòng xác nhận ngắn (không hiệu ứng rườm rà). */
export function playSealHold(): Promise<void> {
  if (run || ui) return Promise.resolve();
  bombSfx.seal();
  const el = document.createElement("div");
  el.style.cssText = "position:fixed;inset:0;z-index:8;pointer-events:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;background:radial-gradient(circle,rgba(40,255,140,.18),rgba(0,0,0,.55));color:#6fffb0;text-shadow:0 0 22px #0f6;opacity:0;transition:opacity .6s";
  el.innerHTML = `<div style="font-size:48px;font-weight:900;letter-spacing:3px">${SEAL.held}</div><div style="font-size:18px;color:#cfe">${SEAL.heldSub}</div>`;
  document.body.appendChild(el); requestAnimationFrame(() => (el.style.opacity = "1"));
  return new Promise<void>((res) => setTimeout(() => { el.style.opacity = "0"; setTimeout(() => el.remove(), 700); res(); }, 3000));
}

(window as any).__bombDbg = () => (run ? { t: run.t, st: run.st, cam: camera.position.toArray(), fov: camera.fov } : null);
