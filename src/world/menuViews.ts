import * as THREE from "three";
import { scene } from "./scene";
import { SEA } from "./terrain";
import { CAMP, CHAPEL_XZ, KNIGHT_XZ, LAKE_C, RUINS_XZ, SANCT_CX, SANCT_CZ, VOLCANO_XZ, WATER_Y, groundAt } from "./island";

/**
 * Góc máy cho PHÔNG NỀN TĨNH của màn chờ: cứ vài giây main.ts chụp một khung hình thế giới 3D từ một góc ngẫu nhiên rồi đứng yên (không xoay, không vẽ liên tục → không tốn máy).
 * Mỗi lần gọi trả về một góc khác lần trước: trên cao · thấp (ven hồ, bờ biển) · nhà thờ · núi tuyết · hồ · tượng hiệp sĩ · núi lửa · phế tích.
 */
export interface MenuView { pos: THREE.Vector3; look: THREE.Vector3; fov: number }
const R = (a: number, b: number) => a + Math.random() * (b - a), PI2 = Math.PI * 2;
/** Cao độ mặt đất (hoặc mặt nước nếu ở dưới nước) tại x,z. */
const gy = (x: number, z: number) => Math.max(groundAt(x, z), WATER_Y);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Các đỉnh núi tuyết (tính 1 lần): quét dãy núi phía Bắc, lấy vài điểm cao nhất cách xa nhau. */
let peaks: [number, number, number][] | null = null;
function findPeaks(): [number, number, number][] {
  if (peaks) return peaks;
  const all: [number, number, number][] = [];
  for (let x = -260; x <= 260; x += 6) for (let z = -300; z <= -60; z += 6) all.push([x, z, groundAt(x, z)]);
  all.sort((a, b) => b[2] - a[2]);
  peaks = [];
  for (const p of all) { if (peaks.length >= 5) break; if (p[2] < 40) break; if (peaks.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > 70)) peaks.push(p); }
  return peaks;
}

const KINDS: (() => MenuView)[] = [
  () => { const a = R(0, PI2), r = R(115, 160); return { pos: V(Math.sin(a) * r, Math.max(R(70, 100), gy(Math.sin(a) * r, Math.cos(a) * r) + 30), Math.cos(a) * r), look: V(0, 8, 0), fov: 66 }; },   // 0: toàn đảo từ trên cao
  () => { const a = R(0, PI2), r = R(70, 110); return { pos: V(Math.sin(a) * r, Math.max(R(34, 50), gy(Math.sin(a) * r, Math.cos(a) * r) + 28), Math.cos(a) * r), look: V(0, 10, 0), fov: 66 }; },    // 1: tầm thấp hơn, gần trại
  () => { const a = R(0, PI2), r = R(40, 58), x = CAMP[0] + Math.sin(a) * r, z = CAMP[1] + Math.cos(a) * r; return { pos: V(x, gy(x, z) + R(26, 34), z), look: V(CAMP[0], gy(CAMP[0], CAMP[1]) + 2, CAMP[1]), fov: 66 }; },   // 2: sát đất, nhìn trại lửa
  () => { const s = Math.random() < 0.7, x = s ? R(268, 300) : R(150, 250), z = s ? R(110, 200) : R(80, 104); const y = gy(x, z) + R(10, 40);   // 3: nhà thờ — phần lớn nhìn thẳng mặt tiền (hướng Đông), đôi khi từ phía Bắc
    return { pos: V(x, y, z), look: V(SANCT_CX + (s ? 66 : 0), R(18, 30), SANCT_CZ), fov: 62 }; },
  () => { const ps = findPeaks(); if (!ps.length) return KINDS[0](); const p = ps[Math.floor(Math.random() * ps.length)];   // 4: núi tuyết — đứng phía Nam đỉnh (phía đảo) nhìn lên
    const a = R(-0.7, 0.7), d = R(55, 85), x = p[0] + Math.sin(a) * d, z = p[1] + Math.cos(a) * d; return { pos: V(x, Math.max(gy(x, z) + 8, p[2] * 0.7), z), look: V(p[0], p[2] - 14, p[1]), fov: 64 }; },
  () => { const a = R(0, PI2), x = LAKE_C[0] + Math.sin(a) * 62, z = LAKE_C[1] + Math.cos(a) * 62;   // 5: hồ — từ bờ nhìn qua mặt hồ
    return { pos: V(x, gy(x, z) + R(4, 12), z), look: V(LAKE_C[0], WATER_Y + 3, LAKE_C[1]), fov: 66 }; },
  () => { const x = KNIGHT_XZ[0] + R(95, 130), z = KNIGHT_XZ[1] + R(-60, 40);   // 6: tượng hiệp sĩ đen khổng lồ nhìn từ phía Đông
    return { pos: V(x, gy(x, z) + R(6, 20), z), look: V(KNIGHT_XZ[0], R(35, 55), KNIGHT_XZ[1]), fov: 68 }; },
  () => { const a = R(0, PI2), x = VOLCANO_XZ[0] + Math.sin(a) * 60, z = VOLCANO_XZ[1] + Math.cos(a) * 60;   // 7: núi lửa
    return { pos: V(x, gy(x, z) + R(28, 38), z), look: V(VOLCANO_XZ[0], gy(VOLCANO_XZ[0], VOLCANO_XZ[1]) + 2, VOLCANO_XZ[1]), fov: 66 }; },
  () => { const a = R(0, PI2), x = RUINS_XZ[0] + Math.sin(a) * 52, z = RUINS_XZ[1] + Math.cos(a) * 52;   // 8: phế tích
    return { pos: V(x, gy(x, z) + R(28, 36), z), look: V(RUINS_XZ[0], gy(RUINS_XZ[0], RUINS_XZ[1]) + 3, RUINS_XZ[1]), fov: 66 }; },
  () => { const a = R(0, PI2), x = CHAPEL_XZ[0] + Math.sin(a) * 55, z = CHAPEL_XZ[1] + Math.cos(a) * 55;   // 9: nhà nguyện đổ nát
    return { pos: V(x, gy(x, z) + R(28, 36), z), look: V(CHAPEL_XZ[0], gy(CHAPEL_XZ[0], CHAPEL_XZ[1]) + 3, CHAPEL_XZ[1]), fov: 66 }; },
];
/** Trọng số: nhà thờ, núi tuyết, hồ, tượng hiệp sĩ hay gặp gấp đôi (rừng nhìn từ trên cao khá giống nhau). */
const POOL = [0, 1, 2, 3, 3, 4, 4, 5, 5, 6, 7, 8, 9];
/** Kiểm tra góc máy có bị vật cản sát trước ống kính không (tán cây, thân cây, vách đồi…): bắn vài tia từ camera, trúng gì trong CLEAR mét là loại. Mặt nước hồ/biển không tính. */
const CLEAR = 13, rc = new THREE.Raycaster(), NDC: [number, number][] = [[0, 0], [-0.75, 0], [0.75, 0], [0, 0.65], [-0.75, 0.6], [0.75, 0.6], [-0.6, -0.5], [0.6, -0.5], [0, -0.6]];
function blocked(v: MenuView): boolean {
  const cam = new THREE.PerspectiveCamera(v.fov, 16 / 9, 0.1, CLEAR); cam.position.copy(v.pos); cam.lookAt(v.look); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  const objs: THREE.Object3D[] = []; scene.traverseVisible((o) => { if ((o as THREE.Mesh).isMesh && o !== (SEA as any).water) objs.push(o); });   // chỉ vật đang hiện (Raycaster mặc định cũng dò cả vật bị ẩn)
  rc.near = 0.1; rc.far = CLEAR;
  for (const [x, y] of NDC) { rc.setFromCamera(new THREE.Vector2(x, y), cam); if (rc.intersectObjects(objs, false).length) return true; }
  return false;
}
let lastKind = -1;
/** `force` = chỉ số góc cụ thể (để thử). Mặc định: ngẫu nhiên, khác lần trước. */
export function nextMenuView(force?: number): MenuView {
  let v: MenuView, k = 0;
  for (let n = 0; n < 14; n++) {   // bốc ngẫu nhiên tới khi gặp góc thoáng; hết 14 lần vẫn kẹt → dùng góc trên cao (không bị cây che)
    k = force ?? POOL[Math.floor(Math.random() * POOL.length)];
    if (force === undefined && k === lastKind) continue;
    v = KINDS[k]();
    if (force !== undefined || !blocked(v)) { lastKind = k; return v; }
  }
  lastKind = 0; return KINDS[0]();
}
(window as any).__menuView = nextMenuView;   // thử trong console: __menuView(3)
