import * as THREE from "three";
import { scene } from "./scene";
import { SEATS, seatListeners } from "../config";
import { VoxelBatch, Glow, voxMat, hash, buildChunked } from "./voxel";
import { shade } from "./vxutil";
import { buildFlames, flameTime, makeFireDecor, type Tongue } from "./flameFx";
import { DOCK, PADS, WATER_Y, CAMP, STATION_XZ, VENT_XZ, HUT_XZ, HAMMOCK_XZ, RUINS_XZ, RUINS_EXTRA_XZ, ROCK_XZ, ROCK_EXTRA_XZ, WRECK_XZ, VOLCANO_XZ, BEACH_XZ, SUPPLY_CRATES_XZ, SC, DOCK_E, groundAt, H, slopeAt } from "./island";
import type { Station, TaskType } from "../types";
import { buildStation, buildCabin, type OutpostApi } from "./outposts";

/* ───────────── Dữ liệu logic (va chạm / tầm nhìn) ───────────── */
/** Hộp va chạm [cx, cz, width, depth]. Đảo hoang không có tường: chỉ có vật cản (nhà, đá, bụi, cây, cọc…) + địa hình (island.ts). */
export const WALLS: [number, number, number, number][] = [];
/* Lưới băm 8 m cho WALLS: mỗi khung chỉ xét vài vật cản quanh thực thể thay vì ~8 nghìn (cây, nhà, đá…). Tự dựng lại khi WALLS đổi độ dài hoặc có người gọi touchWalls() (cửa mở/đóng). */
let wallsVer = 0, gridVer = -1, gridLen = -1;
export const touchWalls = () => { wallsVer++; };
const WCELL = 8, wGrid = new Map<number, [number, number, number, number][]>(), W_NONE: [number, number, number, number][] = [];
const wKey = (a: number, b: number) => (a + 512) * 1024 + (b + 512);
/* Tia ↔ hộp vật cản (wallMeshes): lưới 8 m lọc trước → chỉ thử vài hộp dọc tia thay vì cả ~170 hộp (tầm nhìn bot, camera, đạn, hostile gọi mỗi khung). */
const wmGrid = new Map<number, THREE.Mesh[]>(); let wmVer = -1, wmLen = -1;
const _wb = new THREE.Box3();
export function intersectWalls(rc: THREE.Raycaster): THREE.Intersection[] {
  if (wmVer !== wallsVer || wmLen !== wallMeshes.length) {
    wmGrid.clear(); wmVer = wallsVer; wmLen = wallMeshes.length;
    for (const mesh of wallMeshes) {
      mesh.updateWorldMatrix(true, false); _wb.setFromObject(mesh);
      for (let a = Math.floor(_wb.min.x / WCELL); a <= Math.floor(_wb.max.x / WCELL); a++) for (let b = Math.floor(_wb.min.z / WCELL); b <= Math.floor(_wb.max.z / WCELL); b++) {
        const k = wKey(a, b), l = wmGrid.get(k); if (l) l.push(mesh); else wmGrid.set(k, [mesh]);
      }
    }
  }
  const o = rc.ray.origin, d = rc.ray.direction, far = Math.min(rc.far, 900), set = new Set<THREE.Mesh>();
  for (let t = 0; ; t += 3) {
    const tt = Math.min(t, far), l = wmGrid.get(wKey(Math.floor((o.x + d.x * tt) / WCELL), Math.floor((o.z + d.z * tt) / WCELL)));
    if (l) for (const mesh of l) set.add(mesh);
    if (tt >= far) break;
  }
  return set.size ? rc.intersectObjects([...set], false) : [];
}
export function wallsNear(x: number, z: number): [number, number, number, number][] {
  if (gridVer !== wallsVer || gridLen !== WALLS.length) {
    wGrid.clear(); gridVer = wallsVer; gridLen = WALLS.length;
    for (const w of WALLS) {
      const [cx, cz, ww, dd] = w;
      for (let a = Math.floor((cx - ww / 2 - 0.7) / WCELL); a <= Math.floor((cx + ww / 2 + 0.7) / WCELL); a++) for (let b = Math.floor((cz - dd / 2 - 0.7) / WCELL); b <= Math.floor((cz + dd / 2 + 0.7) / WCELL); b++) {
        const k = wKey(a, b), l = wGrid.get(k); if (l) l.push(w); else wGrid.set(k, [w]);
      }
    }
  }
  return wGrid.get(wKey(Math.floor(x / WCELL), Math.floor(z / WCELL))) ?? W_NONE;
}
export const wallMeshes: THREE.Mesh[] = [];
/** Thân cây [x, z, bán kính, độ cao ngọn]: cản tầm nhìn (kiểm tra bằng toán 2D, không tốn mesh). Do terrain.ts điền khi rải cây. */
export const TRUNKS: [number, number, number, number][] = [];
/** Tán cây [x, z, bán kính đáy tán, bán kính đỉnh tán, độ cao đáy, độ cao đỉnh, loại 0 thông · 1 sồi · 2 dừa] — cảnh rơi không dù dùng để biết có đâm vào cây không (cinePath.simFall). */
export const CANOPIES: [number, number, number, number, number, number, number][] = [];
export const VENTS: [number, number][] = VENT_XZ;   // 3 "hang bí mật" của Impostor
/** Vùng đã có công trình — địa hình không rải cây vào đây. [x, z, bán kính] */
export const reserved: [number, number, number][] = PADS.map((p) => [p.x, p.z, p.r]);

const hidden = new THREE.MeshBasicMaterial({ visible: false });
const col = (x: number, z: number, w: number, d: number) => WALLS.push([x, z, w, d]);
/** Độ cao mặt đất của công trình đang dựng: mọi khối/đèn đều cộng thêm OY (công trình được vẽ như thể mặt đất ở y = 0). */
let OY = 0;
/** Vật cản đặc: chặn đường đi + (mặc định) chặn tầm nhìn (fog of war) và camera. */
function solid(x: number, z: number, w: number, d: number, sight = true) {
  WALLS.push([x, z, w, d]);
  if (!sight) return;
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, 3, d), hidden);
  m.position.set(x, OY + 1.5, z); scene.add(m); m.updateMatrixWorld(); wallMeshes.push(m);
}

const VB = new VoxelBatch(true), GLB = new Glow();
/** Bọc VoxelBatch / Glow để tự cộng độ cao mặt đất OY. */
const B = { box: (x: number, y: number, z: number, sx: number, sy: number, sz: number, c: number, j?: number) => VB.box(x, y + OY, z, sx, sy, sz, c, j) };
const GL = { add: (x: number, y: number, z: number, s: number, c: number, sp = 0, ph = 0, mn = 0.35) => GLB.add(x, y + OY, z, s, c, sp, ph, mn) };
const anim: ((t: number, dt: number) => void)[] = [];
const mb = (p: THREE.Object3D, w: number, h: number, d: number, c: number, x: number, y: number, z: number) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), voxMat(c)); m.position.set(x, y, z); m.castShadow = true; p.add(m); return m;
};
/** Chạy hàm dựng công trình với mặt đất đúng độ cao tại (x, z). */
const at = (x: number, z: number, f: () => void) => { OY = groundAt(x, z); f(); OY = 0; };

/* ───── Công trình & đạo cụ ───── */
/** Mọi lưỡi lửa động (lửa trại + đuốc) gom về MỘT mesh dải tam giác (flameFx.ts) — dựng ở cuối file. */
const FLAMES: Tongue[] = [];
const rn = (a: number, b: number, k: number) => a + (b - a) * hash(k * 12.9898, k * 78.233, 5);   // ngẫu nhiên có hạt giống (cố định mỗi lần chạy)
function campfire() { // đống lửa trung tâm = nơi họp khẩn
  at(CAMP[0], CAMP[1], () => {
    const gy = OY;
    // vòng đá xếp không đều (to nhỏ, cao thấp khác nhau) quanh hố lửa + lớp tro đen
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2 + rn(-0.12, 0.12, i + 1), r = 1.38 + rn(-0.1, 0.12, i + 20), w = rn(0.46, 0.68, i + 40), hh = rn(0.28, 0.5, i + 60); B.box(Math.cos(a) * r, hh / 2, Math.sin(a) * r, w, hh, w * rn(0.8, 1.1, i + 80), [0x8d8a84, 0x77746f, 0x9a9690][i % 3]); }
    B.box(0, 0.04, 0, 2.2, 0.08, 2.2, 0x2b2622, 0.1); B.box(0, 0.09, 0, 1.5, 0.06, 1.5, 0x1d1916, 0.1);
    // 2 khúc củi nằm chéo dưới đáy + 6 thanh củi dựng nghiêng chụm lại (kiểu lều) — cháy xém ở đầu
    B.box(0, 0.2, 0, 1.7, 0.25, 0.3, 0x5a3a1c); B.box(0, 0.2, 0, 0.3, 0.25, 1.7, 0x4a3018);
    const logG = new THREE.Group(); logG.position.set(0, gy, 0); scene.add(logG);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3, arm = new THREE.Group(); arm.rotation.y = -a; logG.add(arm);
      const len = 1.15 + rn(-0.1, 0.12, i + 3), lg = mb(arm, 0.17, len, 0.17, i % 2 ? 0x6b4423 : 0x5a3a1c, 0.34, 0.5, 0); lg.rotation.z = 0.5 + rn(-0.06, 0.06, i + 9);
      mb(arm, 0.18, 0.2, 0.18, 0x1c1410, 0.34 - Math.sin(lg.rotation.z) * len * 0.5, 0.5 + Math.cos(lg.rotation.z) * len * 0.5 - 0.05, 0).rotation.z = lg.rotation.z;   // đầu củi cháy than
    }
    // than hồng nhấp nháy dưới đáy lửa
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.18 + (i % 3) * 0.17; GL.add(Math.cos(a) * r, 0.17 + (i % 2) * 0.05, Math.sin(a) * r, 0.14 + (i % 3) * 0.03, i % 2 ? 0xff5a1a : 0xff8a2a, 3 + i * 0.7, i * 1.3, 0.25); }
    // LỬA ĐỘNG: lưỡi giữa cao + vòng lưỡi vừa + vài lưỡi thấp liếm ra ngoài + 2 lưỡi mảnh bốc cao (cùng shader dải lửa của ngựa lửa)
    const F = (x: number, y: number, z: number, L: number, W: number, ph: number, sw: number, lean = 0, ang = 0, hot = 1) => FLAMES.push({ x, y: gy + y, z, L, W, ph, sw, hot, dx: Math.cos(ang) * lean, dy: 1, dz: Math.sin(ang) * lean });
    F(0, 0.28, 0, 1.95, 0.52, 0.3, 0.16, 0.04, 1, 1.05);
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2 + 0.4; F(Math.cos(a) * 0.3, 0.26, Math.sin(a) * 0.3, 1.15 + rn(0, 0.55, i + 100), 0.36 + rn(0, 0.1, i + 120), i * 1.37 + 0.9, 0.24, 0.16, a); }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 1.1; F(Math.cos(a) * 0.55, 0.2, Math.sin(a) * 0.55, 0.55 + rn(0, 0.3, i + 140), 0.24, i * 2.1 + 4, 0.3, 0.42, a, 0.9); }
    F(0.08, 0.3, -0.06, 2.45, 0.2, 5.1, 0.34, 0.1, 2, 0.8); F(-0.1, 0.3, 0.08, 2.2, 0.18, 7.7, 0.38, 0.12, 4, 0.75);
    anim.push(makeFireDecor(scene, 0, gy, 0, { size: 1, sparks: 46, groundR: 4.4, haloY: 1.15, haloR: 2.1, seed: 11 }));
    // đèn lửa: nhấp nháy nhiều tần số + lắc nhẹ vị trí để bóng đổ (người, ghế) chập chờn
    const L = new THREE.PointLight(0xff8a2a, 9, 15, 2); L.position.set(0, 1.4 + gy, 0); scene.add(L);
    anim.push((t) => { const f = 0.82 + 0.12 * Math.sin(t * 9.1) + 0.08 * Math.sin(t * 23.3) + 0.06 * Math.sin(t * 4.3); L.intensity = 10 * f; L.position.x = Math.sin(t * 6.7) * 0.12; L.position.z = Math.cos(t * 5.3) * 0.12; L.position.y = 1.4 + gy + Math.sin(t * 11) * 0.07; });
    col(0, 0, 2.4, 2.4);
  });
}
/** GHẾ QUANH LỬA: rải ngẫu nhiên (config.ts SEATS), mỗi ghế một kiểu (gốc cây / ghế ván / khối đá / khúc gỗ nằm), cao ~0.3 m để người ngồi có đùi nằm ngang trên mặt ghế.
 *  Trục cục bộ của ghế: +z = hướng người ngồi nhìn (về phía lửa); gốc toạ độ = hông người ngồi; mặt ghế phủ z ∈ [−0.22, 0.4] để đỡ cả hông lẫn đùi. */
const seatGroup = new THREE.Group(); scene.add(seatGroup);
function buildSeats() {
  for (const c of [...seatGroup.children]) { seatGroup.remove(c); c.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); }
  SEATS.forEach((s, i) => {
    const g = new THREE.Group(); g.position.set(s.x, groundAt(s.x, s.z), s.z); g.rotation.y = s.yaw; seatGroup.add(g);
    const h = s.h, T = (c: number) => shade(c, s.tone), put = (w: number, hh: number, d: number, c: number, x: number, y: number, z: number) => { const m = mb(g, w, hh, d, T(c), x, y, z); m.receiveShadow = true; return m; };
    if (s.kind === 0) {          // gốc cây: thân + mặt cắt vòng tuổi + rễ bám đất
      put(0.62, h - 0.05, 0.66, 0x6b4423, 0, (h - 0.05) / 2, 0.09); put(0.7, 0.05, 0.72, 0xc89a60, 0, h - 0.025, 0.09); put(0.42, 0.054, 0.44, 0xb08650, 0, h - 0.025, 0.09); put(0.16, 0.056, 0.17, 0x9a7240, 0.02, h - 0.025, 0.1);
      for (const [dx, dz] of [[-0.32, 0.4], [0.33, -0.2], [0.3, 0.42]] as [number, number][]) put(0.16, 0.12, 0.2, 0x5a3a1c, dx, 0.06, dz);
    } else if (s.kind === 1) {   // ghế ván: tấm ván trên hai chân gỗ, đinh sẫm màu
      for (const sx of [-1, 1]) put(0.15, h - 0.06, 0.52, 0x5a3a1c, sx * 0.35, (h - 0.06) / 2, 0.09);
      put(0.98, 0.06, 0.56, 0x9a6a3a, 0, h - 0.03, 0.09); put(0.98, 0.012, 0.18, 0xa8764a, 0, h + 0.002, 0.2); for (const sx of [-1, 1]) put(0.05, 0.02, 0.05, 0x2a1a10, sx * 0.35, h + 0.004, 0.09);
    } else if (s.kind === 2) {   // khối đá phẳng mặt, có rêu
      put(0.76, h - 0.12, 0.72, 0x8d8a84, 0, (h - 0.12) / 2, 0.09); put(0.64, 0.12, 0.62, 0x9e9a93, 0, h - 0.06, 0.09); put(0.26, 0.022, 0.2, 0x4f8a45, -0.14, h + 0.004, 0.16); put(0.12, 0.1, 0.12, 0x77746f, 0.46, 0.05, 0.3);
    } else {                     // khúc gỗ nằm ngang (trục dọc theo x)
      put(1.0, h, 0.54, 0x7a5230, 0, h / 2, 0.09); put(1.0, 0.04, 0.5, 0x8a6038, 0, h - 0.02, 0.09); for (const sx of [-1, 1]) put(0.03, h - 0.06, 0.42, 0xc89a60, sx * 0.505, h / 2, 0.09);
      put(0.2, 0.06, 0.2, 0x5a3a1c, 0.28, h + 0.03, 0.0);   // mấu cành cụt
    }
    void i;
  });
}
seatListeners.push(buildSeats); buildSeats();
function tiki(x: number, z: number) { // đuốc tiki: cột gỗ quấn dây, đầu đuốc bằng chậu than, lửa động + quầng sáng + tàn lửa
  at(x, z, () => {
    const gy = OY;
    B.box(x, 1.1, z, 0.16, 2.2, 0.16, 0x6b4423); for (const y of [0.6, 1.05, 1.5]) B.box(x, y, z, 0.2, 0.07, 0.2, 0x8a5a2a);        // dây quấn
    B.box(x, 2.27, z, 0.28, 0.16, 0.28, 0x4a3018); B.box(x, 2.43, z, 0.42, 0.14, 0.42, 0x2a1a10); B.box(x, 2.54, z, 0.46, 0.08, 0.46, 0x5a3a1c);   // chậu đuốc loe dần lên miệng
    GL.add(x, 2.6, z, 0.3, 0xff5a1a, 6, x, 0.5); GL.add(x + 0.1, 2.62, z - 0.08, 0.12, 0xffb02a, 9, x + 1, 0.35);                                // than hồng ở miệng chậu
    const F = (dx: number, dz: number, L: number, W: number, ph: number, lean: number, ang: number) => FLAMES.push({ x: x + dx, y: gy + 2.58, z: z + dz, L, W, ph: ph + x * 0.37 + z * 0.21, sw: 0.26, hot: 1, dx: Math.cos(ang) * lean, dy: 1, dz: Math.sin(ang) * lean });
    F(0, 0, 0.95, 0.24, 0.4, 0.02, 0); F(0.1, 0.04, 0.62, 0.17, 2.1, 0.2, 0.6); F(-0.1, -0.05, 0.66, 0.18, 4.3, 0.2, 3.7); F(0, 0.1, 0.5, 0.15, 5.9, 0.22, 1.9);
    anim.push(makeFireDecor(scene, x, gy, z, { size: 0.3, sparks: 9, groundR: 1.5, haloY: 2.85, haloR: 0.85, seed: x * 5 + z * 3 }));
    col(x, z, 0.4, 0.4);
  });
}
/** Cầu nối OutpostApi (outposts.ts) → khối voxel của map.ts (tự cộng độ cao mặt đất OY khi gọi trong at()). */
const OUT: OutpostApi = { box: (x, y, z, sx, sy, sz, c, j) => void B.box(x, y, z, sx, sy, sz, c, j), glow: (x, y, z, s, c, sp, ph, mn) => GL.add(x, y, z, s, c, sp, ph, mn), col, solid: (x, z, w, d) => solid(x, z, w, d) };
function hut(x: number, z: number) { // nhà gỗ trại (outposts.ts: móng đá, tường ván, cửa sổ, hiên, mái hai dốc, ống khói, đèn lồng)
  at(x, z, () => { buildCabin(OUT, x, z); solid(x, z, 3.7, 3.7); });
}
function bush(x: number, z: number, c = 0x3a9a48) { // bụi rậm: chắn tầm nhìn
  at(x, z, () => {
    B.box(x, 0.7, z, 2.0, 1.4, 1.8, c, 0.12); B.box(x - 0.5, 1.5, z + 0.1, 1.1, 0.8, 1.1, 0x44ad52, 0.12); B.box(x + 0.6, 1.25, z - 0.3, 0.9, 0.7, 0.9, 0x2f8a40, 0.12);
    for (let i = 0; i < 3; i++) B.box(x + (i - 1) * 0.7, 1.6 + (i % 2) * 0.2, z + 0.95, 0.2, 0.2, 0.2, [0xff7aa8, 0xffd24d, 0xffffff][i], 0.05);
    solid(x, z, 2.2, 2.0);
  });
}
function rockPile(x: number, z: number, s = 1) { // đá lớn chắn tầm nhìn
  at(x, z, () => {
    B.box(x, 0.8 * s, z, 3 * s, 1.6 * s, 2.6 * s, 0x8f8c87, 0.09); B.box(x - 0.3 * s, 2.0 * s, z + 0.2 * s, 2 * s, 1.2 * s, 1.8 * s, 0x9a9690, 0.09); B.box(x + 0.4 * s, 3.0 * s, z - 0.1 * s, 1.1 * s, 0.9 * s, 1.1 * s, 0xa6a29b, 0.09);
    solid(x, z, 3.1 * s, 2.7 * s);
  });
}
function ruins(cx: number, cz: number) { // tàn tích cổ + bàn thờ phát sáng
  at(cx, cz, () => {
    const P: [number, number, number][] = [[-2, 2, 4], [-2, -2, 4], [2, 2, 2.4], [2, -2, 3.2]];
    for (const [dx, dz, h] of P) { B.box(cx + dx, h / 2, cz + dz, 1.1, h, 1.1, 0xbab4a5, 0.08); B.box(cx + dx, h + 0.15, cz + dz, 1.4, 0.3, 1.4, 0xa8a291, 0.08); B.box(cx + dx + 0.56, h * 0.6, cz + dz, 0.06, 0.5, 0.5, 0x4fa05a); solid(cx + dx, cz + dz, 1.2, 1.2); }
    B.box(cx - 2, 4.55, cz, 1.3, 0.7, 5.3, 0xb2ac9b, 0.08);
    B.box(cx, 0.5, cz, 1.8, 1, 1.8, 0xa8a291, 0.08); B.box(cx, 1.05, cz, 1.2, 0.1, 1.2, 0x8f8a7a); GL.add(cx, 1.5, cz, 0.45, 0x4dd8ff, 2, 0, 0.5); col(cx, cz, 1.8, 1.8);
  });
}
function shipwreck(x: number, z: number) { // xác tàu mắc cạn
  at(x, z, () => {
    B.box(x, 0.9, z, 8, 1.6, 3, 0x6b4a2a, 0.08); B.box(x + 3.7, 1.9, z, 1, 2.6, 2.6, 0x7a5532, 0.08); B.box(x - 3.9, 1.3, z, 0.4, 1.4, 2.6, 0x5a3a1c);
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) B.box(x - 3 + i * 1.5, 2.3, z + s * 1.4, 0.25, 1.4 + (i % 2) * 0.5, 0.25, 0x4a3018);
    B.box(x - 1, 4.2, z, 0.3, 6.4, 0.3, 0x4a3018); B.box(x - 1, 5.2, z + 0.05, 0.08, 2.2, 2.4, 0xe9e2cc); B.box(x - 1, 3.4, z + 0.05, 0.08, 0.8, 1.6, 0xd8d0b8);
    B.box(x + 1.5, 1.85, z, 1, 0.5, 1, 0x8a5a2a); B.box(x + 1.5, 2.2, z, 1.1, 0.2, 1.1, 0xd9b45a);
    solid(x, z, 8.2, 3.2);
  });
}
function volcano(cx: number, cz: number) { // núi lửa nhỏ
  at(cx, cz, () => {
    const hw = [3.1, 2.6, 2.1, 1.6, 1.1];
    hw.forEach((w, y) => B.box(cx, y + 0.5, cz, w * 2, 1, w * 2, y % 2 ? 0x6b5b53 : 0x5e504a, 0.1));
    B.box(cx, 5.1, cz, 1.7, 0.3, 1.7, 0x3a2f2c); GL.add(cx, 5.3, cz, 1.0, 0xff5a1a, 3, 0, 0.5); GL.add(cx + 0.3, 5.6, cz - 0.2, 0.5, 0xffb02a, 5, 1, 0.4);
    for (let i = 0; i < 4; i++) GL.add(cx + (i - 1.5) * 0.5, 3.2 - i * 0.6, cz + 1.9 + i * 0.28, 0.22, 0xff6a2a, 2 + i, i, 0.35);
    const L = new THREE.PointLight(0xff6a2a, 14, 12, 2); L.position.set(cx, 6 + OY, cz); scene.add(L); anim.push((t) => { L.intensity = 12 + Math.sin(t * 3) * 3; });
    solid(cx, cz, 6.4, 6.4);
  });
}
function dock() { // cầu tàu ra biển + thuyền con (mực nước cố định nên không cần OY)
  const { x, z0, z1 } = DOCK;
  for (let z = Math.floor(z0); z < z1; z++) VB.box(x, -0.1, z + 0.5, 2.4, 0.2, 0.92, z % 2 ? 0x9a6a3a : 0x8a5c30, 0.06);
  for (let z = Math.floor(z0) + 1; z < z1; z += 3) for (const s of [-1, 1]) { VB.box(x + s * 1.2, -1.0, z, 0.28, 3.5, 0.28, 0x5a3a1c); VB.box(x + s * 1.2, 0.35, z, 0.22, 0.6, 0.22, 0x4a3018); }
  GLB.add(x + 1.2, 0.8, z1 - 1, 0.28, 0xffd24d, 1.5, 0, 0.6); GLB.add(x - 1.2, 0.8, z1 - 1, 0.28, 0xffd24d, 1.5, 1, 0.6);
  const g = new THREE.Group(); mb(g, 1.5, 0.5, 3.8, 0xb8663a, 0, 0.1, 0); mb(g, 1.1, 0.1, 3.0, 0x7a4a26, 0, 0.38, 0); mb(g, 1.6, 0.45, 0.6, 0xb8663a, 0, 0.2, -2.0); mb(g, 0.1, 0.1, 2.2, 0x4a3018, 0.9, 0.5, 0.2);
  g.position.set(x + 2.6, WATER_Y + 0.05, z1 - 7); scene.add(g); anim.push((t) => { g.position.y = WATER_Y + 0.05 + Math.sin(t * 1.2) * 0.06; g.rotation.z = Math.sin(t * 0.9) * 0.05; });
}
function sailboat(x: number, z: number) { // thuyền buồm neo ngoài khơi
  const g = new THREE.Group(); mb(g, 3, 1, 7, 0xf1ead8, 0, 0.5, 0); mb(g, 2.4, 0.15, 5.6, 0x8a5a2e, 0, 1.05, 0.3); mb(g, 2.8, 1, 1.4, 0xf1ead8, 0, 0.5, 3.8); mb(g, 0.25, 7, 0.25, 0x4a3018, 0, 4.4, 0.4);
  for (let k = 0; k < 6; k++) mb(g, 0.08, 0.95, 3.6 - k * 0.55, 0xffffff, 0.05, 2.2 + k * 0.95, -1.1 - k * 0.1 + (k * 0.55) / 2);
  mb(g, 0.1, 0.5, 0.8, 0xd04a4a, 0, 8.1, 0.7);
  g.position.set(x, WATER_Y + 0.1, z); g.rotation.y = 0.5; scene.add(g);
  anim.push((t) => { g.position.y = WATER_Y + 0.1 + Math.sin(t * 0.9 + x) * 0.1; g.rotation.z = Math.sin(t * 0.7 + x) * 0.04; g.rotation.x = Math.sin(t * 0.55) * 0.025; });
}
function crates(x: number, z: number) { at(x, z, () => { B.box(x, 0.5, z, 1, 1, 1, 0xb5833f); B.box(x + 1, 0.5, z, 1, 1, 1, 0xa5733a); B.box(x + 0.4, 1.5, z + 0.05, 1, 1, 1, 0xc59350); col(x + 0.5, z, 2.2, 1.3); }); }
function barrel(x: number, z: number, c = 0xd2553a) { at(x, z, () => { B.box(x, 0.6, z, 0.8, 1.2, 0.8, c); B.box(x, 0.3, z, 0.86, 0.12, 0.86, 0x3a3f55); B.box(x, 0.9, z, 0.86, 0.12, 0.86, 0x3a3f55); col(x, z, 0.9, 0.9); }); }
function hammock(x: number, z: number) { // võng giữa hai cây cọc
  at(x, z, () => {
    B.box(x - 1.6, 1.0, z, 0.25, 2, 0.25, 0x6b4423); B.box(x + 1.6, 1.0, z, 0.25, 2, 0.25, 0x6b4423); B.box(x, 1.05, z, 3.0, 0.14, 0.9, 0xe0728a); B.box(x, 0.97, z, 2.2, 0.08, 0.7, 0xf2a0b4);
    col(x - 1.6, z, 0.4, 0.4); col(x + 1.6, z, 0.4, 0.4);
  });
}
function umbrella(x: number, z: number, c: number) { // dù bãi biển
  at(x, z, () => {
    B.box(x, 1.2, z, 0.12, 2.4, 0.12, 0xeeeeee); for (let k = 0; k < 3; k++) B.box(x, 2.5 + k * 0.18, z, 3.2 - k * 1.0, 0.18, 3.2 - k * 1.0, k % 2 ? 0xffffff : c, 0.03);
    B.box(x + 1.5, 0.2, z + 0.4, 0.8, 0.4, 1.6, 0x6aa0e6); col(x, z, 0.3, 0.3);
  });
}

/* ───── Bố trí (toạ độ trong island.ts; mặt bằng đã được san phẳng ở đó) ───── */
campfire();
for (const [x, z] of [[4.6, 4.6], [-4.6, 4.6], [4.6, -4.6], [-4.6, -4.6]]) tiki(x, z);
HUT_XZ.forEach(([x, z]) => hut(x, z));                       // trại phía Tây
hammock(...HAMMOCK_XZ); crates(HAMMOCK_XZ[0] + 4, HAMMOCK_XZ[1] - 2); barrel(HAMMOCK_XZ[0] + 3, HAMMOCK_XZ[1] + 2.4, 0xe0b030);
ruins(...RUINS_XZ);                                          // Đông-Bắc: tàn tích
RUINS_EXTRA_XZ.forEach(([x, z]) => ruins(x, z));             // vùng hoang dã mở rộng: thêm 2 tàn tích cổ
[...ROCK_XZ, ...ROCK_EXTRA_XZ].forEach(([x, z, s]) => rockPile(x, z, s));
shipwreck(...WRECK_XZ);                                      // vịnh phía Nam: xác tàu
volcano(...VOLCANO_XZ);                                      // Đông-Nam: núi lửa
dock(); for (const [x, z] of [[-40, 238], [250, 40], [-250, -60]]) sailboat(Math.round(x * SC), Math.round(z * SC));   // thuyền buồm ngoài khơi (xa bờ theo đảo mới)
sailboat(DOCK_E.x1 + 24, DOCK_E.z + 20);                     // thuyền neo gần bến thánh địa
crates(SUPPLY_CRATES_XZ[0], SUPPLY_CRATES_XZ[1]); barrel(SUPPLY_CRATES_XZ[0] + 1.4, SUPPLY_CRATES_XZ[1] + 1.4); barrel(SUPPLY_CRATES_XZ[0] + 3, SUPPLY_CRATES_XZ[1] - 0.6, 0x4a8fd2);
crates(BEACH_XZ[0] - 4, BEACH_XZ[1] + 1); barrel(BEACH_XZ[0] - 2.4, BEACH_XZ[1] + 2.6); umbrella(BEACH_XZ[0] + 3, BEACH_XZ[1] - 2, 0xe0528a); umbrella(BEACH_XZ[0] + 4, BEACH_XZ[1] + 3, 0x4da6ff);
/** Bụi rậm rải trên những mảng cỏ bằng phẳng (chắn tầm nhìn). */
for (let x = -105; x <= 105; x += 6) for (let z = -95; z <= 105; z += 6) {
  const px = x + (hash(x, z, 1) - 0.5) * 4, pz = z + (hash(x, z, 2) - 0.5) * 4, ix = Math.floor(px), iz = Math.floor(pz), h = H(ix, iz);
  if (hash(x, z, 3) > 0.4 || h < 4 || h > 28 || slopeAt(ix, iz) > 0) continue;
  let flat = true; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (H(ix + a, iz + b) !== h) flat = false;
  if (!flat || PADS.some((p) => Math.hypot(p.x - px, p.z - pz) < p.r + 2.5) || WALLS.some(([cx, cz, w, d]) => Math.abs(px - cx) < w / 2 + 2 && Math.abs(pz - cz) < d / 2 + 2)) continue;
  bush(px, pz, [0x3a9a48, 0x2f8a40, 0x4aa850][(Math.abs(x + z) | 0) % 3]);
}

/** Diện mạo trạm [E] theo chủ đề ngăn chặn / phong ấn quả bom nguyên tử trong tượng (chỉ là vỏ ngoài: luồng task + checkpoint không đổi). OY đã đặt sẵn. */
function sealProp(type: TaskType, x: number, z: number) { buildStation(OUT, type, x, z); }   // v5.2: dựng lại hoàn toàn trong outposts.ts (nền bê tông + bàn console có khung màn hình + công trình theo chủ đề)

// Trạm nhiệm vụ (phong ấn bom): vật thể riêng theo loại (sealProp) + tấm phát sáng + tấm đá phát sáng (Mesh `m` giữ API cũ: đổi emissive khi xong) + chùm sáng chỉ đường
const TYPES: TaskType[] = ["radio", "decode", "water", "fire", "supply"];
export const stations: Station[] = STATION_XZ.map(([x, z], i) => {
  const type = TYPES[i]; OY = groundAt(x, z);
  sealProp(type, x, z);   // mỗi trạm một công trình riêng theo chủ đề phong ấn bom nguyên tử (va chạm của bàn console do outposts.ts khai báo)
  const m = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.8, 0.14), new THREE.MeshStandardMaterial({ color: 0x1d2a2e, emissive: 0x2a1a00, roughness: 0.4 }));
  m.position.set(x, 1.3 + OY, z + 0.9); m.rotation.x = -0.35; m.castShadow = true; scene.add(m);
  const beam = new THREE.Group();
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 7, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xffaa33, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  cyl.position.y = 3.5; const dia = new THREE.Mesh(new THREE.OctahedronGeometry(0.35), new THREE.MeshBasicMaterial({ color: 0xffcc55, toneMapped: false }));
  beam.add(cyl, dia); beam.position.set(x, OY, z); beam.visible = false; scene.add(beam); (m as any).userData.beam = { beam, dia, y: OY };
  OY = 0;
  return { x, z, type, m, active: false, done: false };
});
[...stations].sort(() => Math.random() - 0.5).slice(0, 3).forEach((s) => { s.active = true; (s.m.material as THREE.MeshStandardMaterial).emissive.setHex(0xffaa00); });

// Hang bí mật (vent): hố có vòng đá, đốm sáng xanh
for (const [x, z] of VENTS) {
  OY = groundAt(x, z);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; B.box(x + Math.cos(a) * 1.15, 0.2, z + Math.sin(a) * 1.15, 0.6, 0.4, 0.6, i % 2 ? 0x8d8a84 : 0x77746f); }
  B.box(x, 0.04, z, 2.0, 0.08, 2.0, 0x15120f);
  for (let i = -2; i <= 2; i++) GL.add(x + i * 0.3, 0.14, z + (i % 2) * 0.3, 0.1, 0x3dff7a, 2, i * 0.7, 0.2);
  OY = 0;
}

// Đưa vào scene
scene.add(buildChunked(VB, 48, true, true), GLB.build(), buildFlames(FLAMES));   // chia ô 48 m → frustum culling (kể cả pass đổ bóng)

/** Hoạt ảnh: lửa, đốm sáng, thuyền nhấp nhô, chùm sáng trạm nhiệm vụ. */
export function updateMap(t: number, dt: number) {
  flameTime.value = t; GLB.update(t); for (const f of anim) f(t, dt);
  for (const s of stations) {
    const u = (s.m.userData.beam) as { beam: THREE.Group; dia: THREE.Mesh }, on = s.active && !s.done;
    u.beam.visible = on;
    if (on) { u.dia.position.y = 3 + Math.sin(t * 2.5) * 0.3; u.dia.rotation.y = t * 2; (s.m.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.7 + 0.5 * Math.sin(t * 4); }
    else (s.m.material as THREE.MeshStandardMaterial).emissiveIntensity = 1;
  }
}
