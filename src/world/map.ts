import * as THREE from "three";
import { scene } from "./scene";
import { PLAYERS, seatPos } from "../config";
import { VoxelBatch, Glow, voxMat, hash, buildChunked } from "./voxel";
import { DOCK, PADS, WATER_Y, CAMP, STATION_XZ, VENT_XZ, HUT_XZ, HAMMOCK_XZ, RUINS_XZ, RUINS_EXTRA_XZ, ROCK_XZ, ROCK_EXTRA_XZ, WRECK_XZ, VOLCANO_XZ, BEACH_XZ, SUPPLY_CRATES_XZ, SC, DOCK_E, groundAt, H, slopeAt } from "./island";
import type { Station, TaskType } from "../types";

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
function campfire() { // đống lửa trung tâm = nơi họp khẩn
  at(CAMP[0], CAMP[1], () => {
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; B.box(Math.cos(a) * 1.4, 0.22, Math.sin(a) * 1.4, 0.55, 0.44, 0.55, i % 2 ? 0x8d8a84 : 0x77746f); }
    B.box(0, 0.2, 0, 1.7, 0.25, 0.3, 0x6b4423); B.box(0, 0.2, 0, 0.3, 0.25, 1.7, 0x5a3a1c); B.box(0, 0.42, 0, 1.2, 0.22, 0.28, 0x7a5230);
    GL.add(0, 0.6, 0, 0.55, 0xff7a1a, 5, 0, 0.55); GL.add(0.12, 1.0, 0.05, 0.38, 0xffc83d, 7, 1, 0.4); GL.add(-0.1, 1.35, -0.05, 0.22, 0xfff0a0, 9, 2, 0.3);
    for (let i = 0; i < 5; i++) GL.add(Math.cos(i * 1.3) * 0.5, 0.3 + (i % 2) * 0.1, Math.sin(i * 1.3) * 0.5, 0.12, 0xff5a1a, 3 + i, i, 0.3);
    for (let i = 0; i < PLAYERS; i++) { const { x, z } = seatPos(i); B.box(x, 0.3, z, 0.8, 0.6, 0.8, 0x9a6a3a); B.box(x, 0.62, z, 0.7, 0.06, 0.7, 0xc89a60); }
    const L = new THREE.PointLight(0xff8a2a, 9, 14, 2); L.position.set(0, 1.4 + OY, 0); scene.add(L);
    anim.push((t) => { L.intensity = 8 + Math.sin(t * 9) * 1.6 + Math.sin(t * 5.3) * 1.2; });
    col(0, 0, 2.4, 2.4);
  });
}
function tiki(x: number, z: number) { // đuốc tiki
  at(x, z, () => {
    B.box(x, 1.1, z, 0.16, 2.2, 0.16, 0x6b4423); B.box(x, 2.25, z, 0.36, 0.2, 0.36, 0x4a3018);
    GL.add(x, 2.5, z, 0.4, 0xff8a2a, 6, x, 0.5); GL.add(x, 2.78, z, 0.22, 0xffd24d, 8, x + 1, 0.4); col(x, z, 0.4, 0.4);
  });
}
function hut(x: number, z: number) { // nhà tranh
  at(x, z, () => {
    B.box(x, 0.15, z, 3.7, 0.3, 3.7, 0x8a6238); B.box(x, 1.3, z, 3.1, 2, 3.1, 0xc9a55f);
    for (const [dx, dz] of [[-1.55, -1.55], [1.55, -1.55], [-1.55, 1.55], [1.55, 1.55]]) B.box(x + dx, 1.4, z + dz, 0.3, 2.3, 0.3, 0x6b4423);
    for (let k = 0; k < 4; k++) { const w = 4.5 - k * 1.05; B.box(x, 2.55 + k * 0.45, z, w, 0.45, w, k % 2 ? 0xd9b55a : 0xc9a24a); }
    B.box(x, 1.0, z + 1.57, 0.9, 1.6, 0.06, 0x2a1a10); GL.add(x + 1.2, 1.7, z + 1.58, 0.35, 0xffd88a, 1, x, 0.6);
    solid(x, z, 3.7, 3.7);
  });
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
function sealProp(type: TaskType, x: number, z: number) {
  if (type === "decode") {   // bệ thờ / bảng khắc cổ: ký hiệu niêm phong phát sáng xanh
    B.box(x, 0.35, z, 2.4, 0.7, 1.6, 0xa8a291, 0.06); B.box(x, 0.8, z, 1.9, 0.2, 1.2, 0xbab4a5, 0.06); B.box(x, 1.9, z - 0.3, 1.5, 2.2, 0.3, 0x8f8a7a, 0.07); B.box(x, 3.05, z - 0.3, 1.8, 0.2, 0.4, 0xa8a291);
    for (let r = 0; r < 4; r++) for (let c = -1; c <= 1; c++) if ((r + c) % 2 === 0) GL.add(x + c * 0.42, 1.3 + r * 0.45, z - 0.12, 0.1, 0x4dd8ff, 2, r + c, 0.35);
    for (const dx of [-1, 1]) { B.box(x + dx, 0.95, z + 0.3, 0.14, 0.3, 0.14, 0xeee7cf); GL.add(x + dx, 1.2, z + 0.3, 0.12, 0xffc34d, 6 + dx, 1, 0.5); }
  } else if (type === "fire") {   // cột dẫn năng lượng: trụ kim loại, vòng cảnh báo, đỉnh phóng điện
    B.box(x, 0.4, z, 2.0, 0.8, 2.0, 0x4a4f48); B.box(x, 2.6, z - 0.5, 0.9, 4.4, 0.9, 0x5c625a);
    for (let k = 0; k < 4; k++) B.box(x, 1.0 + k * 1.0, z - 0.5, 1.15, 0.28, 1.15, k % 2 ? 0x1b1b1b : 0xf2c200);
    for (let k = 0; k < 3; k++) B.box(x, 3.2 + k * 0.5, z - 0.5, 1.5 - k * 0.3, 0.18, 1.5 - k * 0.3, 0xc98a4a);
    GL.add(x, 5.0, z - 0.5, 0.7, 0x7fd8ff, 11, 0, 0.35); GL.add(x, 5.0, z - 0.5, 0.35, 0xffffff, 13, 1, 0.5);
    for (let i = 0; i < 4; i++) B.box(x + 0.5 + i * 0.5, 0.1, z + 0.4 - i * 0.3, 0.5, 0.12, 0.14, 0x15120f);
  } else if (type === "radio") {   // đài quan sát / ăng-ten: cột giàn, đĩa thu, đèn đỏ
    B.box(x, 0.3, z, 2.0, 0.6, 2.0, 0x6e7468);
    for (const [dx, dz] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) B.box(x + dx * 0.7, 3.3, z + dz * 0.7 - 0.4, 0.16, 6, 0.16, 0xa9afa6);
    for (let k = 0; k < 5; k++) B.box(x, 1.0 + k * 1.2, z - 0.4, 1.1, 0.1, 1.1, 0x8d9388);
    B.box(x, 6.4, z - 0.4, 0.2, 1.4, 0.2, 0xd8dcd2); B.box(x + 0.5, 5.4, z - 0.4, 0.2, 1.5, 1.7, 0xdfe3da); GL.add(x, 7.2, z - 0.4, 0.3, 0xff3b30, 4, 0, 0.1);
  } else if (type === "supply") {   // hòm tiếp tế / tủ linh kiện kỹ thuật
    B.box(x - 0.6, 0.9, z, 1.0, 1.8, 0.9, 0x5a6b45); B.box(x + 0.6, 0.9, z, 1.0, 1.8, 0.9, 0x4f5f3d); B.box(x, 2.0, z, 2.3, 0.25, 1.0, 0x3f4c31);
    B.box(x - 0.6, 1.0, z + 0.47, 0.8, 0.12, 0.05, 0xf2c200); B.box(x + 0.6, 1.0, z + 0.47, 0.8, 0.12, 0.05, 0xf2c200);
    GL.add(x - 0.6, 1.5, z + 0.5, 0.1, 0xff9a3a, 3, 0, 0.5); GL.add(x + 0.6, 1.5, z + 0.5, 0.1, 0x6fff9a, 5, 1, 0.5);
    B.box(x + 1.8, 0.35, z + 0.5, 0.9, 0.7, 0.9, 0xb5833f); B.box(x - 1.7, 0.3, z + 0.7, 1.0, 0.6, 0.7, 0x3a3f55);
  } else {   // bàn điều khiển phụ gần tượng: bàn nghiêng + 5 đèn chốt niêm phong
    B.box(x, 0.55, z, 2.6, 1.1, 1.1, 0x40463d); B.box(x, 1.2, z - 0.15, 2.5, 0.16, 0.95, 0x2d3029);
    for (let k = 0; k < 5; k++) GL.add(x - 1.0 + k * 0.5, 1.35, z + 0.05, 0.09, k % 2 ? 0xffb02a : 0x6fff9a, 3 + k, k, 0.35);
    for (const dx of [-1.15, 1.15]) B.box(x + dx, 2.0, z - 0.4, 0.14, 1.8, 0.14, 0x6e7468);
    B.box(x, 2.9, z - 0.4, 2.5, 0.3, 0.3, 0xf2c200); GL.add(x, 3.2, z - 0.4, 0.25, 0xff3b30, 4, 2, 0.1);
  }
}

// Trạm nhiệm vụ (phong ấn bom): vật thể riêng theo loại (sealProp) + tấm phát sáng + tấm đá phát sáng (Mesh `m` giữ API cũ: đổi emissive khi xong) + chùm sáng chỉ đường
const TYPES: TaskType[] = ["radio", "decode", "water", "fire", "supply"];
const ICON: Record<TaskType, number> = { radio: 0xffd24d, decode: 0x4dc3ff, fire: 0xff7a1a, water: 0x6fe08a, supply: 0xff9ec4 };
export const stations: Station[] = STATION_XZ.map(([x, z], i) => {
  const type = TYPES[i]; OY = groundAt(x, z);
  sealProp(type, x, z); B.box(x, 0.06, z, 3.2, 0.12, 3.2, type === "decode" ? 0x8f8a7a : 0x6e7468, 0.05);   // "khoác áo" chủ đề phong ấn bom nguyên tử: mỗi trạm một vật thể riêng
  GL.add(x, 3.0 + (type === "fire" ? 3.2 : type === "radio" ? 4.6 : 0), z, 0.3, ICON[type], 2, x, 0.5);
  const m = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.8, 0.14), new THREE.MeshStandardMaterial({ color: 0x1d2a2e, emissive: 0x2a1a00, roughness: 0.4 }));
  m.position.set(x, 1.3 + OY, z + 0.9); m.rotation.x = -0.35; m.castShadow = true; scene.add(m);
  const beam = new THREE.Group();
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 7, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xffaa33, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  cyl.position.y = 3.5; const dia = new THREE.Mesh(new THREE.OctahedronGeometry(0.35), new THREE.MeshBasicMaterial({ color: 0xffcc55, toneMapped: false }));
  beam.add(cyl, dia); beam.position.set(x, OY, z); beam.visible = false; scene.add(beam); (m as any).userData.beam = { beam, dia, y: OY };
  col(x, z, 1.7, 1); OY = 0;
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
scene.add(buildChunked(VB, 48, true, true), GLB.build());   // chia ô 48 m → frustum culling (kể cả pass đổ bóng)

/** Hoạt ảnh: lửa, đốm sáng, thuyền nhấp nhô, chùm sáng trạm nhiệm vụ. */
export function updateMap(t: number, dt: number) {
  GLB.update(t); for (const f of anim) f(t, dt);
  for (const s of stations) {
    const u = (s.m.userData.beam) as { beam: THREE.Group; dia: THREE.Mesh }, on = s.active && !s.done;
    u.beam.visible = on;
    if (on) { u.dia.position.y = 3 + Math.sin(t * 2.5) * 0.3; u.dia.rotation.y = t * 2; (s.m.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.7 + 0.5 * Math.sin(t * 4); }
    else (s.m.material as THREE.MeshStandardMaterial).emissiveIntensity = 1;
  }
}
