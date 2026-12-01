import * as THREE from "three";
import { scene } from "./scene";
import { voxMat } from "./voxel";
import { WALLS, wallMeshes, touchWalls } from "./map";
import { navRefresh } from "./nav";
import { ND_ZC, type NDDoor } from "./nhathoparri";

/**
 * CỬA HÔNG NHÀ THỜ (cổng Đức Mẹ / Thánh Anne ở 2 đầu cánh ngang): 2 cánh gỗ đôi, bấm E khi đứng gần (người chơi hoặc bot tới gần) → cánh quay vào trong ~100°.
 *  • Cửa đóng: có hộp va chạm 2D (WALLS) + hộp vô hình chắn đạn / tầm nhìn / camera (wallMeshes) → bắn vào thấy vết đạn.
 *  • Cửa mở: gỡ cả hai, và cập nhật lưới tìm đường (nav) để bot đi xuyên qua.
 *  • Bot đi tới cách cửa < 2,6 m thì tự mở (như bấm E); cửa đóng lại sau ~12 s nếu không còn ai trong 6 m.
 */
export interface DoorState {
  open: boolean; k: number; autoT: number;           // k = độ mở 0..1 (hoạt ảnh)
  cx: number; cz: number; gy: number;                // tâm cửa (thế giới), độ cao nền
  w: number; d: number;                              // kích thước hộp va chạm (X × Z)
  leaves: THREE.Group[]; dir: 1 | -1;
  col: [number, number, number, number]; blocker: THREE.Mesh;
  sx: number; sz: number;                            // vùng lưới nav bị ảnh hưởng
}
export const DOORS: DoorState[] = [];
const OPEN = 1.75;                                   // rad ≈ 100°

const plank = voxMat(0x7a5232), plankD = voxMat(0x5a3b22), iron = voxMat(0x2a2620), brass = voxMat(0xd9a93a);
function leaf(len: number, h: number, free: 1 | -1): THREE.Group {
  const g = new THREE.Group(), n = Math.max(2, Math.round(len)), pw = len / n;
  for (let i = 0; i < n; i++) {                       // các tấm ván đứng (dày 0,6 theo x, rộng pw theo z), xen 2 tông gỗ
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.6, h, pw), i & 1 ? plank : plankD);
    m.position.set(0, h / 2, free * (i + 0.5) * pw); m.castShadow = m.receiveShadow = true; g.add(m);
  }
  for (const y of [0.9, h / 2, h - 0.9]) {            // đai sắt ngang
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.22, len), iron); b.position.set(0, y, free * len / 2); g.add(b);
  }
  const ring = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.3, 0.3), brass); ring.position.set(0, h * 0.46, free * (len - 0.4)); g.add(ring);   // tay nắm đồng
  return g;
}

/** Dựng cửa vào `group` (nhóm nhà thờ, đã đặt vị trí + xoay) và đăng ký va chạm. */
export function buildNDDoors(group: THREE.Group, specs: NDDoor[]) {
  group.updateMatrixWorld(true);
  for (const s of specs) {
    const w = s.z1 - s.z0, gx = s.x + 0.5;            // tâm độ dày cửa (toạ độ cục bộ x)
    const leaves: THREE.Group[] = [];
    // cánh 1: bản lề ở z0 (+0,3 để cánh nằm trong ô cửa), cánh 2: bản lề ở z1
    for (const [hz, free] of [[s.z0 + 0.3, 1], [s.z1 - 0.3, -1]] as [number, 1 | -1][]) {
      const lf = leaf(w / 2 - 0.3, s.h, free), piv = new THREE.Group();
      piv.position.set(gx, 0.02, hz - ND_ZC); piv.add(lf); group.add(piv); leaves.push(piv);
    }
    const c = group.localToWorld(new THREE.Vector3(gx, 0, (s.z0 + s.z1) / 2 - ND_ZC));
    // hộp trong thế giới: trục z cục bộ → X thế giới, x cục bộ → Z thế giới
    const col: [number, number, number, number] = [c.x, c.z, w, 1.0];
    const blocker = new THREE.Mesh(new THREE.BoxGeometry(w, s.h, 1.0), new THREE.MeshBasicMaterial({ visible: false }));
    blocker.userData.mat = "stone"; blocker.position.set(c.x, c.y + s.h / 2, c.z); scene.add(blocker); blocker.updateMatrixWorld(true);
    const d: DoorState = { open: false, k: 0, autoT: 0, cx: c.x, cz: c.z, gy: c.y, w, d: 1, leaves, dir: s.dir, col, blocker, sx: Math.ceil(w / 2 + 2), sz: 3 };
    WALLS.push(col); wallMeshes.push(blocker);
    DOORS.push(d);
  }
}

function setSolid(d: DoorState, solid: boolean) {
  const wi = WALLS.indexOf(d.col), mi = wallMeshes.indexOf(d.blocker);
  if (solid) { if (wi < 0) WALLS.push(d.col); if (mi < 0) wallMeshes.push(d.blocker); }
  else { if (wi >= 0) WALLS.splice(wi, 1); if (mi >= 0) wallMeshes.splice(mi, 1); }
  touchWalls(); navRefresh(d.cx - d.sx, d.cz - d.sz, d.cx + d.sx, d.cz + d.sz);
}
export function setDoor(d: DoorState, open: boolean, auto = false) {
  if (d.open === open) return;
  d.open = open; d.autoT = auto && open ? 12 : 0;
  setSolid(d, !open);
  doorSfx(open);
}
export const toggleDoor = (d: DoorState) => setDoor(d, !d.open);

/** Cửa gần nhất trong tầm bấm E (≤ 4,2 m trên mặt phẳng, chênh cao < 3 m). */
export function doorNear(x: number, z: number, y: number, r = 4.2): DoorState | null {
  let best: DoorState | null = null, bd = r;
  for (const d of DOORS) {
    const dist = Math.hypot(x - d.cx, z - d.cz);
    if (dist < bd && Math.abs(y - d.gy) < 3) { bd = dist; best = d; }
  }
  return best;
}

let actx: AudioContext | null = null;
function doorSfx(open: boolean) {                    // tiếng cót két + cú thịch nhẹ (WebAudio, không cần file)
  try {
    actx = actx ?? new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain(), f = actx.createBiquadFilter();
    o.type = "sawtooth"; o.frequency.setValueAtTime(open ? 90 : 140, t); o.frequency.linearRampToValueAtTime(open ? 150 : 70, t + 0.7);
    f.type = "lowpass"; f.frequency.value = 520; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.06, t + 0.1); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
    o.connect(f); f.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + 0.85);
    if (!open) { const b = actx.createOscillator(), bg = actx.createGain(); b.type = "sine"; b.frequency.setValueAtTime(70, t + 0.6); b.frequency.exponentialRampToValueAtTime(35, t + 0.8); bg.gain.setValueAtTime(0.0001, t + 0.6); bg.gain.linearRampToValueAtTime(0.14, t + 0.63); bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.9); b.connect(bg); bg.connect(actx.destination); b.start(t + 0.6); b.stop(t + 0.95); }
  } catch { /* trình duyệt chặn âm thanh: bỏ qua */ }
}

const near6 = (who: [number, number, number, boolean][], n: number, d: DoorState) => { for (let i = 0; i < n; i++) if (Math.hypot(who[i][0] - d.cx, who[i][1] - d.cz) < 6) return true; return false; };
/** Mỗi khung: hoạt ảnh cánh cửa + bot tới gần thì tự mở + tự đóng khi vắng người. `who` = danh sách [x, z, y, isBot] của mọi nhân vật còn sống. */
export function updateDoors(dt: number, who: [number, number, number, boolean][], n = who.length) {
  for (const d of DOORS) {
    if (d.autoT > 0) {
      d.autoT -= dt;
      if (d.autoT <= 0 && !near6(who, n, d)) setDoor(d, false);
      else if (d.autoT <= 0) d.autoT = 3;             // vẫn còn người đứng gần: hoãn
    }
    if (!d.open) for (let i = 0; i < n; i++) { const [x, z, y, bot] = who[i]; if (bot && Math.hypot(x - d.cx, z - d.cz) < 2.6 && Math.abs(y - d.gy) < 3) { setDoor(d, true, true); break; } }
    const target = d.open ? 1 : 0;
    d.k += Math.sign(target - d.k) * Math.min(Math.abs(target - d.k), dt * 1.6);
    const e = d.k * d.k * (3 - 2 * d.k), a = e * OPEN * d.dir;      // dir = +1: gian trong ở phía +x → cánh 1 quay +, cánh 2 quay −
    d.leaves[0].rotation.y = a; d.leaves[1].rotation.y = -a;
  }
}
