import * as THREE from "three";
import { scene, renderer, camera } from "./scene";
import { groundAt, surfaceAt } from "./island";

/** Hiệu ứng chiến đấu: vệt đạn, tia lửa/bụi/máu, nổ lựu đạn. Mọi vật thể đều dùng lại (pool) — không sinh rác mỗi phát bắn. */
const bGeo = new THREE.BoxGeometry(1, 1, 1);

/* ── vệt đạn ── */
const tMat = new THREE.MeshBasicMaterial({ color: 0xffe6a0, fog: false });
const tr = Array.from({ length: 32 }, () => { const m = new THREE.Mesh(bGeo, tMat); m.visible = false; m.frustumCulled = false; scene.add(m); return { m, t: 0 }; });
let ti = 0;
/** Vệt đạn ngoại hình (vật phẩm slot trail): chỉ đổi màu, không đổi kích thước / thời gian sống / sát thương. */
let trailOn = false;
/** Có đang dùng vệt đạn màu (vật phẩm slot trail)? Khi có: chớp lửa nòng + tia lửa tóe ra cũng cùng màu đó. */
export const trailActive = () => trailOn;
export const setTracerColor = (hex: number | null) => { trailOn = hex != null; tMat.color.setHex(hex ?? 0xffe6a0); PM.zap.color.setHex(hex ?? 0xffd27a); };
export function tracer(a: THREE.Vector3, b: THREE.Vector3) {
  const len = a.distanceTo(b); if (len < 0.5) return;
  const o = tr[ti++ % tr.length]; o.t = 0.07; o.m.visible = true;
  o.m.position.copy(a).add(b).multiplyScalar(0.5); o.m.scale.set(0.014, 0.014, len); o.m.lookAt(b);
}

/* ── hạt (tia lửa, bụi, máu, nước, lửa) ── */
export type Kind = "dust" | "spark" | "blood" | "water" | "fire" | "zap";   // zap = tia lửa theo màu vệt đạn (bắn trúng tường + tóe ra ở nòng)
const PM: Record<Kind, THREE.MeshBasicMaterial> = {
  dust: new THREE.MeshBasicMaterial({ color: 0xcdb98c }), spark: new THREE.MeshBasicMaterial({ color: 0xffd27a, fog: false }),
  zap: new THREE.MeshBasicMaterial({ color: 0xffd27a, fog: false }), blood: new THREE.MeshBasicMaterial({ color: 0xb81c1c }), water: new THREE.MeshBasicMaterial({ color: 0xaee0ff }), fire: new THREE.MeshBasicMaterial({ color: 0xff9a2a, fog: false }),
};
const parts = Array.from({ length: 360 }, () => { const m = new THREE.Mesh(bGeo, PM.dust); m.visible = false; m.frustumCulled = false; scene.add(m); return { m, v: new THREE.Vector3(), t: 0, t0: 1, s: 0.06 }; });
let pi = 0;
export function burst(p: THREE.Vector3, kind: Kind, n: number, speed = 3, size = 0.07, life = 0.5, up = 1.5) {
  for (let k = 0; k < n; k++) {
    const o = parts[pi++ % parts.length]; o.m.material = PM[kind]; o.m.position.copy(p);
    o.v.set((Math.random() - 0.5) * speed, Math.random() * speed * 0.7 + up, (Math.random() - 0.5) * speed);
    o.t = o.t0 = life * (0.6 + Math.random() * 0.6); o.s = size * (0.6 + Math.random() * 0.8); o.m.scale.setScalar(o.s); o.m.visible = true;
  }
}
export const impact = (p: THREE.Vector3, kind: Kind) => burst(p, kind, kind === "blood" ? 7 : 5, 2.6, 0.06, 0.45, 0.8);



/* ── vết đạn trên đất / đá / kim loại (decal, vòng đệm) ──
 * dirt: lỗ đen nhỏ trên đất · stone: lỗ đen + quầng đá vỡ sáng (nhà thờ, cửa gỗ) · metal: vết xước bạc sáng + quầng cháy (tượng giáp đen — lỗ đen sẽ chìm vào nền tối nên dùng màu sáng). */
const hGeo = new THREE.PlaneGeometry(1, 1);
type HoleKind = "dirt" | "stone" | "metal" | "wood";
const mk = (c: number, o: number, off: number) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, polygonOffset: true, polygonOffsetFactor: off, polygonOffsetUnits: off });
// MỌI loại vết đạn cùng kích thước nhỏ như vết trên đất (0,07–0,10 m, vành ×2); chỉ khác màu theo vật liệu.
const SZ: [number, number] = [0.07, 0.03];
const HM: Record<HoleKind, { rim: THREE.Material; mid: THREE.Material; core: THREE.Material; n: number; size: [number, number]; rimK: number }> = {
  dirt: { rim: mk(0x3a3226, 0.6, -1), mid: mk(0x3a3226, 0.6, -1), core: mk(0x0c0c0c, 0.9, -2), n: 80, size: SZ, rimK: 2 },
  stone: { rim: mk(0xb9b09a, 0.6, -1), mid: mk(0x4a4338, 0.7, -2), core: mk(0x070707, 0.95, -3), n: 120, size: SZ, rimK: 2 },
  metal: { rim: mk(0x2b2b2b, 0.5, -1), mid: mk(0xc9ced4, 0.9, -2), core: mk(0x101114, 0.95, -3), n: 120, size: SZ, rimK: 2 },
  wood: { rim: mk(0xa8794a, 0.7, -1), mid: mk(0x3a2614, 0.8, -2), core: mk(0x120b05, 0.95, -3), n: 100, size: SZ, rimK: 2 },
};
const holePool = (k: HoleKind) => Array.from({ length: HM[k].n }, () => {
  const m = HM[k], g = new THREE.Group(), rim = new THREE.Mesh(hGeo, m.rim), mid = new THREE.Mesh(hGeo, m.mid), core = new THREE.Mesh(hGeo, m.core);
  rim.scale.setScalar(m.rimK); mid.scale.setScalar(m.rimK * 0.55); mid.position.z = 0.0008; core.position.z = 0.0016;   // vành · quầng · lỗ
  g.add(rim, mid, core); g.visible = false; scene.add(g); return g;
});
const pools: Record<HoleKind, THREE.Group[]> = { dirt: holePool("dirt"), stone: holePool("stone"), metal: holePool("metal"), wood: holePool("wood") }, hoi: Record<HoleKind, number> = { dirt: 0, stone: 0, metal: 0, wood: 0 };
/** Vết đạn tại p, mặt phẳng vuông góc với pháp tuyến n. kind chọn kiểu vết theo vật liệu. */
let holeSerial = 0;
export function hole(p: THREE.Vector3, n: THREE.Vector3, kind: HoleKind = "dirt"): THREE.Group {
  const pool = pools[kind], g = pool[hoi[kind]++ % pool.length], s = HM[kind].size[0] + Math.random() * HM[kind].size[1];
  if (g.parent !== scene) scene.add(g);                                                  // nhóm có thể đang dính vào cây đã đổ → trả về thế giới
  g.userData.s = ++holeSerial;
  g.position.copy(p).addScaledVector(n, 0.02); g.lookAt(_hp.copy(p).add(n)); g.rotateZ(Math.random() * 6.28); g.scale.setScalar(s); g.visible = true;
  return g;
}
const _hp = new THREE.Vector3();

/* ── nước tóe: cột nước + vòng sóng lan trên mặt nước ── */
const wRing = new THREE.RingGeometry(0.85, 1, 28);
const ringPool = Array.from({ length: 10 }, () => { const m = new THREE.Mesh(wRing, new THREE.MeshBasicMaterial({ color: 0xe6f6ff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, fog: false })); m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 2; scene.add(m); return { m, t: 0, r: 1 }; });
let rpi = 0;
export function splash(p: THREE.Vector3, big = 1) {
  const q = new THREE.Vector3(p.x, surfaceAt(p.x, p.z) + 0.05, p.z);
  burst(q, "water", Math.round(18 * big), 3.6 * big, 0.09, 0.75, 3.8 * big);
  const o = ringPool[rpi++ % ringPool.length]; o.t = 0.6; o.r = 1.3 * big; o.m.position.copy(q); o.m.visible = true;
}


/* ── nổ dưới nước: cột nước trắng phọt cao + bọt tung toé + 3 vòng sóng ── */
const colGeo = new THREE.CylinderGeometry(0.7, 1, 1, 14, 1, true);
interface Col { m: THREE.Mesh; t: number; h: number; y: number }
const cols: Col[] = [];
export function waterBlast(p: THREE.Vector3, radius: number) {
  const sy = surfaceAt(p.x, p.z), q = new THREE.Vector3(p.x, sy + 0.05, p.z), k = radius / 6.5;
  burst(q, "water", 46, 9 * k, 0.14, 1.1, 9 * k); burst(q, "water", 26, 4 * k, 0.2, 1.4, 12 * k);
  splash(q, 3.2 * k);
  setTimeout(() => splash(q, 4.6 * k), 90); setTimeout(() => splash(q, 6 * k), 190);
  const m = new THREE.Mesh(colGeo, new THREE.MeshBasicMaterial({ color: 0xeaf8ff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, fog: false }));
  m.position.copy(q); scene.add(m); cols.push({ m, t: 0.9, h: 7 * k, y: sy });
  exLight.position.copy(q).setY(sy + 1.5); exLight.color.setHex(0x9fd8ff); lightKick = 40;
}
let lightKick = 0;

/* ── bơi: bọt nước bắn lên theo nhịp tay, sóng lan, bọt phía sau; nhảy xuống nước thì tóe lớn ── */
let swT = 0, swR = 0, wasIn = false;
export function swimFx(dt: number, x: number, z: number, rot: number, inWater: boolean, swimming: boolean, speed: number, under = false) {
  const WY = surfaceAt(x, z);
  if (inWater && !wasIn) splash(_hp.set(x, WY, z), 1.6);   // vừa xuống nước
  wasIn = inWater;
  if (!inWater || under) return;   // lặn hẳn: không còn bọt trên mặt (bọt khí do water.ts lo)
  swT -= dt; swR -= dt;
  const fx = Math.sin(rot), fz = Math.cos(rot), rx = Math.cos(rot), rz = -Math.sin(rot);
  if (swimming && swT <= 0) {   // mỗi nhịp quạt tay: bọt bắn lên từ hai bên vai + bọt kéo theo sau
    swT = 0.13; const side = Math.random() < 0.5 ? -1 : 1, k = Math.min(1, speed / 4);
    _hq.set(x + fx * 0.5 + rx * 0.4 * side, WY + 0.05, z + fz * 0.5 + rz * 0.4 * side);
    burst(_hq, "water", 5, 2.2 + 1.2 * k, 0.07, 0.6, 2.4 + 1.4 * k);
    _hq.set(x - fx * 0.5, WY + 0.05, z - fz * 0.5); burst(_hq, "water", 3, 1.4, 0.06, 0.5, 1.2);
  }
  if ((swimming || speed > 0.3) && swR <= 0) { swR = swimming ? 0.32 : 0.7; splash(_hq.set(x - fx * 0.3, WY, z - fz * 0.3), 0.35); }
  else if (!swimming && swR <= 0) { swR = 1.4; splash(_hq.set(x, WY, z), 0.25); }   // đứng đạp nước: gợn nhẹ
}
const _hq = new THREE.Vector3();

/* ── mảnh vỡ bay / rơi có trọng lực: băng đạn cũ rơi xuống đất, chốt lựu đạn bị giật bay đi ── */
interface Deb { m: THREE.Object3D; v: THREE.Vector3; sp: THREE.Vector3; t: number }
const debs: Deb[] = [];
const magGeo = new THREE.BoxGeometry(0.04, 0.12, 0.06), magM = { blue: new THREE.MeshStandardMaterial({ color: 0x3a7fe0, roughness: 0.6 }), yel: new THREE.MeshStandardMaterial({ color: 0xe0a030, roughness: 0.6 }) };
const pinMat = new THREE.MeshStandardMaterial({ color: 0xd8d8e0, roughness: 0.35, metalness: 0.8 }), pinRing = new THREE.TorusGeometry(0.02, 0.005, 5, 10), pinStem = new THREE.BoxGeometry(0.05, 0.01, 0.01);
function addDeb(m: THREE.Object3D, p: THREE.Vector3, v: THREE.Vector3, life: number) {
  m.position.copy(p); scene.add(m);
  debs.push({ m, v: v.clone(), sp: new THREE.Vector3((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9), t: life });
  if (debs.length > 24) { const o = debs.shift()!; scene.remove(o.m); }
}
/** Băng đạn cũ rơi khỏi súng ở vị trí p. */
export function dropMag(p: THREE.Vector3, pistol: boolean) {
  const m = new THREE.Mesh(magGeo, pistol ? magM.blue : magM.yel); m.castShadow = true;
  addDeb(m, p, new THREE.Vector3((Math.random() - 0.5) * 0.8, -0.5, (Math.random() - 0.5) * 0.8), 4);
}
/** Chốt lựu đạn bị giật ra, bay theo hướng v. */
export function flyPin(p: THREE.Vector3, v: THREE.Vector3) {
  const g = new THREE.Group(), r = new THREE.Mesh(pinRing, pinMat), s = new THREE.Mesh(pinStem, pinMat); s.position.x = 0.03; g.add(r, s);
  addDeb(g, p, v, 2.5);
}

/* ── NỔ LỰU ĐẠN (v2): chớp trắng + quả cầu lửa + hào quang đỏ (đều gấp 3 cỡ cũ) + sóng xung kích + khói + mảnh vụn + vết cháy dưới đất ──
 * Dùng POOL dựng sẵn (4 bộ) — không new Mesh/Material lúc nổ → không giật khung hình, shader được biên dịch trước ở 2 khung đầu tiên. 1 PointLight cố định. */
const exLight = new THREE.PointLight(0xffa24a, 0, 24, 2); scene.add(exLight);
const sGeo = new THREE.SphereGeometry(1, 14, 10), rGeo = new THREE.RingGeometry(0.85, 1, 36);
const mkEx = (c: number, o: number, add = false, fog = false) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, fog, depthWrite: false, side: THREE.DoubleSide, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
interface Ex { core: THREE.Mesh; flash: THREE.Mesh; aura: THREE.Mesh; ring: THREE.Mesh; smoke: THREE.Mesh[]; sv: THREE.Vector3[]; ss: number[]; t: number; r: number; on: boolean }
const SMOKE_N = 9, EX_T = 0.95, SMOKE_T = 2.0;
const exPool: Ex[] = Array.from({ length: 4 }, () => {
  const mk = (m: THREE.Material, g: THREE.BufferGeometry = sGeo) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.visible = true; o.scale.setScalar(0.001); scene.add(o); return o; };
  const smokeM = mkEx(0x4a443c, 0.55, false, true);
  const e: Ex = { core: mk(mkEx(0xffa030, 0.9)), flash: mk(mkEx(0xfff4c8, 1, true)), aura: mk(mkEx(0xff5a1a, 0.4, true)), ring: mk(mkEx(0xffe2a0, 0.8), rGeo), smoke: [], sv: [], ss: [], t: 0, r: 6, on: false };
  e.ring.rotation.x = -Math.PI / 2;
  for (let i = 0; i < SMOKE_N; i++) { e.smoke.push(mk(smokeM)); e.sv.push(new THREE.Vector3()); e.ss.push(1); }
  return e;
});
let exWarm = 2;                                                                                  // 2 khung đầu cho các vật liệu nổ được render một lần (biên dịch shader) rồi ẩn đi
const exHide = (e: Ex) => { e.core.visible = e.flash.visible = e.aura.visible = e.ring.visible = false; for (const s of e.smoke) s.visible = false; };
/* VẾT CHÁY trên đất khi KHÔNG khoét được hố (giữ lại, xoay vòng 12 vết): quầng tro viền lởm chởm + lõi cháy đen + vài vệt tia toả ra + mảnh đất/than văng quanh.
 * Mỗi lần nổ dựng lại hình ngẫu nhiên nên không quả nào giống quả nào. */
const scMat = { halo: mkEx(0x2a2117, 0.5), core: mkEx(0x0d0a07, 0.8), streak: mkEx(0x14100b, 0.7) };
const chunkMat = [0x3a2d1f, 0x26201a, 0x4a3623].map((c) => new THREE.MeshBasicMaterial({ color: c })), chunkGeo = new THREE.BoxGeometry(1, 1, 1);
const SC_CHUNKS = 9;
/** Đa giác lởm chởm nằm phẳng (mặt XZ): bán kính R, độ gồ ghề jag. */
function blobGeo(R: number, jag: number) {
  const N = 28, pos: number[] = [0, 0, 0], idx: number[] = [], ph = Math.random() * 6.28, f2 = 2 + ((Math.random() * 3) | 0), f3 = 5 + ((Math.random() * 3) | 0);
  for (let i = 0; i < N; i++) { const a = (i / N) * 6.2832, rr = R * (1 + jag * (0.5 * Math.sin(a * f2 + ph) + 0.35 * Math.sin(a * f3 - ph * 1.7) + (Math.random() - 0.5) * 0.5)); pos.push(Math.cos(a) * rr, 0, Math.sin(a) * rr * 0.92); }
  for (let i = 0; i < N; i++) idx.push(0, 1 + i, 1 + ((i + 1) % N));
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}
/** Vài vệt nhọn toả ra từ tâm vụ nổ. */
function streakGeo(R: number) {
  const pos: number[] = [], n = 5 + ((Math.random() * 4) | 0), a0 = Math.random() * 6.28;
  for (let k = 0; k < n; k++) {
    const a = a0 + (k / n) * 6.2832 + (Math.random() - 0.5) * 0.5, L = R * (1.0 + Math.random() * 0.75), w = R * (0.07 + Math.random() * 0.07), c = Math.cos(a), s = Math.sin(a), r0 = R * 0.3;
    pos.push(c * r0 - s * w, 0, s * r0 + c * w, c * r0 + s * w, 0, s * r0 - c * w, c * L, 0, s * L);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); return g;
}
const scorches = Array.from({ length: 12 }, () => {
  const g = new THREE.Group(), halo = new THREE.Mesh(blobGeo(1, 0), scMat.halo), core = new THREE.Mesh(blobGeo(1, 0), scMat.core), streak = new THREE.Mesh(streakGeo(1), scMat.streak);
  halo.renderOrder = 1; streak.renderOrder = 2; core.renderOrder = 3; core.position.y = 0.006; streak.position.y = 0.004;
  const chunks = Array.from({ length: SC_CHUNKS }, (_, i) => { const m = new THREE.Mesh(chunkGeo, chunkMat[i % chunkMat.length]); g.add(m); return m; });
  g.add(halo, streak, core); g.visible = false; scene.add(g); return { g, halo, core, streak, chunks };
});
let sci = 0;
function scorch(p: THREE.Vector3, r: number) {
  const gy = groundAt(p.x, p.z); if (p.y - gy > 3.2 || surfaceAt(p.x, p.z) > gy + 0.01) return;      // chỉ khi nổ sát mặt đất liền
  const o = scorches[sci++ % scorches.length], k = 0.85 + Math.random() * 0.3, R = r * 0.72 * k;
  o.halo.geometry.dispose(); o.core.geometry.dispose(); o.streak.geometry.dispose();
  o.halo.geometry = blobGeo(R, 0.34); o.core.geometry = blobGeo(R * 0.55, 0.28); o.streak.geometry = streakGeo(R);
  o.g.position.set(p.x, gy + 0.05, p.z); o.g.rotation.y = Math.random() * 6.28; o.g.visible = true;
  // mảnh đất / than văng quanh, đặt theo độ cao đất thật tại chỗ (địa hình bậc thang → không lơ lửng)
  o.g.updateMatrixWorld(true);
  for (const c of o.chunks) {
    const a = Math.random() * 6.2832, d = R * (0.3 + Math.random() * 0.85), ox = Math.cos(a) * d, oz = Math.sin(a) * d, th = o.g.rotation.y;   // (ox,oz) = lệch trong hệ TRỜI; đổi sang hệ cục bộ của nhóm đang xoay th
    const lx = ox * Math.cos(th) - oz * Math.sin(th), lz = ox * Math.sin(th) + oz * Math.cos(th), wx = p.x + ox, wz = p.z + oz;
    const sx = 0.1 + Math.random() * 0.26, sy = 0.07 + Math.random() * 0.16, sz = 0.1 + Math.random() * 0.26, wy = groundAt(wx, wz) - o.g.position.y;
    c.scale.set(sx, sy, sz); c.rotation.set(0, Math.random() * 6.28, 0); c.position.set(lx, wy + sy * 0.5, lz); c.visible = true;
  }
}
export function explosion(p: THREE.Vector3, radius: number, scorchIt = true) {
  const e = exPool.find((x) => !x.on) ?? exPool.reduce((a, b) => (a.t > b.t ? a : b));
  e.on = true; e.t = 0; e.r = radius;
  const gy = Math.max(groundAt(p.x, p.z), p.y - 1.4) + 0.08;
  for (const m of [e.core, e.flash, e.aura]) { m.position.copy(p); m.visible = true; }
  e.ring.position.set(p.x, gy, p.z); e.ring.visible = true;
  e.smoke.forEach((s, i) => { s.position.set(p.x + (Math.random() - 0.5) * radius * 0.5, p.y + 0.3 + Math.random() * 0.8, p.z + (Math.random() - 0.5) * radius * 0.5); s.visible = true; e.sv[i].set((Math.random() - 0.5) * 3.5, 2.2 + Math.random() * 3.2, (Math.random() - 0.5) * 3.5); e.ss[i] = 0.7 + Math.random() * 0.8; });
  burst(p, "fire", 70, 13, 0.26, 1.0, 4); burst(p, "dust", 60, 10, 0.34, 1.5, 2.4); burst(p, "spark", 36, 18, 0.09, 0.8, 4.5);
  burst(p, "dust", 26, 7, 0.55, 1.8, 6.5);                                                    // cục đất / mảnh lớn bắn lên cao
  exLight.position.copy(p).setY(p.y + 1.5); if (scorchIt) scorch(p, radius);   // có hố nổ thì không vẽ vệt cháy phẳng (sẽ lơ lửng trên hố)
}

/** Ẩn các vệt cháy phẳng nằm trong bán kính r (khi hố nổ mới khoét xuống ngay chỗ đó). */
export function hideScorchNear(x: number, z: number, r: number) { for (const o of scorches) if (o.g.visible && Math.hypot(o.g.position.x - x, o.g.position.z - z) < r) o.g.visible = false; }

export function updateFx(dt: number) {
  updateBlood(dt);
  for (const o of tr) if (o.m.visible && (o.t -= dt) <= 0) o.m.visible = false;
  for (const o of parts) {
    if (!o.m.visible) continue;
    if ((o.t -= dt) <= 0) { o.m.visible = false; continue; }
    o.v.y -= 9 * dt; o.m.position.addScaledVector(o.v, dt);
    const gy = groundAt(o.m.position.x, o.m.position.z) + 0.03; if (o.m.position.y < gy) { o.m.position.y = gy; o.v.set(o.v.x * 0.4, 0, o.v.z * 0.4); }
    o.m.scale.setScalar(o.s * (o.t / o.t0));
  }
  for (let i = cols.length - 1; i >= 0; i--) {
    const c = cols[i]; c.t -= dt; if (c.t <= 0) { scene.remove(c.m); (c.m.material as THREE.Material).dispose(); cols.splice(i, 1); continue; }
    const k = 1 - c.t / 0.9, up = Math.sin(Math.min(1, k * 1.6) * Math.PI / 2); c.m.scale.set(0.8 + k * 1.2, Math.max(0.01, c.h * up), 0.8 + k * 1.2); c.m.position.y = c.y + 0.05 + c.m.scale.y / 2;
    (c.m.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - k * k);
  }
  for (const o of ringPool) {
    if (!o.m.visible) continue;
    o.t -= dt; if (o.t <= 0) { o.m.visible = false; continue; }
    const k = 1 - o.t / 0.6; o.m.scale.setScalar(0.2 + k * o.r); (o.m.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.7;
  }
  for (let i = debs.length - 1; i >= 0; i--) {
    const o = debs[i]; o.t -= dt; if (o.t <= 0) { scene.remove(o.m); debs.splice(i, 1); continue; }
    o.v.y -= 12 * dt; o.m.position.addScaledVector(o.v, dt);
    const gy = groundAt(o.m.position.x, o.m.position.z) + 0.03;
    if (o.m.position.y < gy) { o.m.position.y = gy; o.v.set(o.v.x * 0.3, Math.abs(o.v.y) > 2 ? -o.v.y * 0.25 : 0, o.v.z * 0.3); o.sp.multiplyScalar(0.4); }
    o.m.rotation.x += o.sp.x * dt; o.m.rotation.y += o.sp.y * dt; o.m.rotation.z += o.sp.z * dt;
  }
  if (exWarm > 0 && --exWarm === 0) for (const e of exPool) exHide(e);
  let light = 0, boost = 0;
  for (const e of exPool) {
    if (!e.on) continue;
    e.t += dt; const k = e.t / EX_T, r = e.r;
    if (k < 1) {
      const kk = Math.min(1, k * 5);
      e.flash.scale.setScalar(0.5 + kk * r * 0.9); (e.flash.material as THREE.MeshBasicMaterial).opacity = 1 - kk;                     // chớp trắng chói ~0,19 s
      e.core.scale.setScalar(0.6 + Math.pow(k, 0.6) * r * 1.35); (e.core.material as THREE.MeshBasicMaterial).opacity = 0.9 * Math.pow(1 - k, 1.3);   // quả cầu lửa (cũ r·0,45 → ×3)
      e.aura.scale.setScalar(1 + Math.pow(k, 0.5) * r * 1.9); (e.aura.material as THREE.MeshBasicMaterial).opacity = 0.38 * (1 - k);              // hào quang đỏ rộng
      e.ring.scale.setScalar(0.5 + k * r * 3); (e.ring.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.85;                          // sóng xung kích (×3)
      light = Math.max(light, (1 - k) * 240); boost = Math.max(boost, 1 - k);
    } else { e.core.visible = e.flash.visible = e.aura.visible = e.ring.visible = false; }
    const ks = e.t / SMOKE_T;
    if (ks < 1) {
      e.smoke.forEach((s, i) => { s.position.addScaledVector(e.sv[i], dt); e.sv[i].multiplyScalar(1 - dt * 0.9); s.scale.setScalar(e.ss[i] * (0.8 + ks * 4.2)); });
      (e.smoke[0].material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - ks * ks);
    } else { exHide(e); e.on = false; }
  }
  exLight.distance = boost > 0.02 ? 64 : 24;
  if (lightKick > 0) { light = Math.max(light, lightKick); lightKick = Math.max(0, lightKick - dt * 120); if (lightKick === 0) exLight.color.setHex(0xffa24a); }
  exLight.intensity = light;
}

/* ── Vệt máu trên sàn: vũng + vệt lê + tia bắn tung toé. KHÔNG biến mất theo thời gian — chỉ xoá khi bắt đầu ván mới (clearBlood). ── */
const bloodTexs = [0, 1, 2].map((v) => {
  const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d")!; let s = 7 + v * 31;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let k = 0; k < 16; k++) {   // vũng: nhiều vệt tròn chồng nhau + vài giọt văng ra mép
    const a = rnd() * 6.283, d = k < 3 ? 0 : 14 + rnd() * 30, r = k < 3 ? 34 - k * 4 : 7 + rnd() * 16, cx = 64 + Math.cos(a) * d, cy = 64 + Math.sin(a) * d;
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, "rgba(120,6,6,1)"); g.addColorStop(0.7, "rgba(150,12,12,0.95)"); g.addColorStop(1, "rgba(150,12,12,0)");
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, 6.283); x.fill();
  }
  for (let k = 0; k < 7; k++) { const a = rnd() * 6.283, d = 44 + rnd() * 18; x.fillStyle = "rgba(135,10,10,.95)"; x.beginPath(); x.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 2 + rnd() * 3, 0, 6.283); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
});
const bloodMats = bloodTexs.map((map) => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
const bloodGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const bloods: { m: THREE.Mesh; s: number; sx: number; sz: number; t: number }[] = [];
const rr = (a: number, b: number) => a + Math.random() * (b - a);
function decal(x: number, y: number, z: number, sx: number, sz: number, yaw: number, grow = 0) {
  const m = new THREE.Mesh(bloodGeo, bloodMats[(Math.random() * 3) | 0]); m.position.set(x, y + 0.025 + bloods.length * 0.0004, z); m.rotation.y = yaw; m.frustumCulled = true; m.renderOrder = 2;
  m.scale.set(sx * (grow ? 0.15 : 1), 1, sz * (grow ? 0.15 : 1)); scene.add(m); bloods.push({ m, s: grow, sx, sz, t: 0 });
}
/** Xác đổ xuống ở (x, z): vũng máu lớn dưới thân (loang dần), vệt máu lê theo hướng ngã, và các vệt bắn rải quanh sàn. */
export function bloodPool(x: number, z: number, heading: number, big = 1) {
  const y = groundAt(x, z); if (y < 0) return;
  decal(x, y, z, rr(1.7, 2.3) * big, rr(1.5, 2.1) * big, rr(0, 6.28), 1);
  decal(x + Math.sin(heading) * 0.5, y, z + Math.cos(heading) * 0.5, rr(0.6, 0.9) * big, rr(1.6, 2.4) * big, heading + rr(-0.4, 0.4), 1);   // vệt máu lê
  for (let k = 0; k < 11; k++) {
    const a = rr(0, 6.28), d = rr(0.9, 2.9) * big, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, gy = groundAt(px, pz);
    if (Math.abs(gy - y) > 0.01) continue;   // chỉ bắn lên cùng một mặt phẳng (không dán lơ lửng cạnh bậc)
    const s = rr(0.25, 0.75); decal(px, y, pz, s, s * rr(0.7, 1.4), rr(0, 6.28));
  }
}
export function clearBlood() { for (const b of bloods) scene.remove(b.m); bloods.length = 0; }
/** Vũng máu loang ra trong ~2,5 giây rồi giữ nguyên mãi mãi. */
export function updateBlood(dt: number) {
  for (const b of bloods) { if (!b.s || b.t >= 1) continue; b.t = Math.min(1, b.t + dt / 2.5); const k = 0.15 + 0.85 * (1 - Math.pow(1 - b.t, 3)); b.m.scale.set(b.sx * k, 1, b.sz * k); }
}


/** Biên dịch trước shader của mọi vật liệu hiệu ứng (vết đạn, hạt, máu, vết cháy…) lúc nạp game — lần đầu bắn trúng / nổ / chảy máu không còn bị khựng vài chục ms. */
export function warmFx() {
  const mats: THREE.Material[] = [tMat, ...Object.values(PM), ...Object.values(scMat), ...chunkMat, ...bloodMats];
  for (const k of Object.keys(HM) as HoleKind[]) mats.push(HM[k].rim, HM[k].mid, HM[k].core);
  const tmp = mats.map((m) => { const o = new THREE.Mesh(k0, m); o.frustumCulled = false; scene.add(o); return o; });
  try { renderer.compile(scene, camera); } catch { /* môi trường không hỗ trợ: bỏ qua */ }
  for (const o of tmp) scene.remove(o);
}
const k0 = new THREE.PlaneGeometry(0.001, 0.001);
