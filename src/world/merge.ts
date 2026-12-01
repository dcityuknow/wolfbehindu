import * as THREE from "three";
import { voxMat, type VoxelBatch } from "./voxel";

/**
 * Gộp các VoxelBatch toàn khối CANH THEO LƯỚI NGUYÊN (mặt đất địa hình: khối 1×1×1 và cột 1×n×1) thành mesh chỉ giữ những MẶT nhìn thấy.
 * Hình ảnh y hệt InstancedMesh hộp: cùng pixel-texture 8×8 trên mỗi mặt, cùng màu từng khối (đã có nhiễu), cùng vật liệu voxMat —
 * nhưng chỉ ~1–2 mặt (2–4 tam giác) cho mỗi khối đất thay vì 12 tam giác, nên GPU nhẹ hơn nhiều. Mỗi batch (ô 64 m) = 1 mesh có frustum culling.
 * noDown: bỏ mặt hướng xuống (đáy địa hình — không thể nhìn thấy). Hàng xóm được kiểm tra trên TOÀN BỘ các batch (không lộ khe ở ranh giới ô). Khối không canh lưới (nếu có) được trả lại để dựng bằng cách cũ.
 */
export const DIRS: [number, number, number, [number, number, number][]][] = [
  [1, 0, 0, [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]]], [-1, 0, 0, [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]]],
  [0, 1, 0, [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]]], [0, -1, 0, [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]],
  [0, 0, 1, [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]]], [0, 0, -1, [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]]],
];
export const UVS: [number, number][] = [[0, 0], [0, 1], [1, 1], [1, 0]];
const key = (x: number, y: number, z: number) => ((x + 2048) * 4096 + (z + 2048)) * 256 + (y + 32);

export function mergeAlignedBatches(batches: VoxelBatch[], cast: boolean, receive: boolean, noDown = false): { group: THREE.Group; leftover: VoxelBatch[] } {
  const occ = new Set<number>();
  type Bx = { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; o: number; src: number };
  const per: Bx[][] = batches.map(() => []), leftover: VoxelBatch[] = [];
  batches.forEach((b, bi) => {
    let bad = false;
    for (let i = 0; i < b.count; i++) {
      const o = i * 9, d = b.d, sx = d[o + 3], sy = d[o + 4], sz = d[o + 5];
      const x0 = Math.round(d[o] - sx / 2), y0 = Math.round(d[o + 1] - sy / 2), z0 = Math.round(d[o + 2] - sz / 2), x1 = Math.round(d[o] + sx / 2), y1 = Math.round(d[o + 1] + sy / 2), z1 = Math.round(d[o + 2] + sz / 2);
      if (Math.abs(x1 - x0 - sx) > 1e-4 || Math.abs(y1 - y0 - sy) > 1e-4 || Math.abs(z1 - z0 - sz) > 1e-4 || Math.abs(d[o] - sx / 2 - x0) > 1e-4 || Math.abs(d[o + 1] - sy / 2 - y0) > 1e-4 || Math.abs(d[o + 2] - sz / 2 - z0) > 1e-4) { bad = true; break; }
      per[bi].push({ x0, y0, z0, x1, y1, z1, o, src: bi });
    }
    if (bad) { per[bi] = []; leftover.push(b); return; }
    for (const q of per[bi]) for (let x = q.x0; x < q.x1; x++) for (let y = q.y0; y < q.y1; y++) for (let z = q.z0; z < q.z1; z++) occ.add(key(x, y, z));
  });
  const group = new THREE.Group(), mat = voxMat(0xffffff, { vertexColors: true });
  batches.forEach((b, bi) => {
    const boxes = per[bi]; if (!boxes.length) return;
    const masks = new Uint8Array(boxes.length); let faces = 0;
    boxes.forEach((q, i) => {
      let m = 0;
      for (let d = 0; d < 6; d++) {
        const [dx, dy, dz] = DIRS[d]; let hidden = true;
        if (noDown && dy < 0) continue;                                                         // mặt dưới của mặt đất không bao giờ nhìn thấy
        if (dx) { const x = dx > 0 ? q.x1 : q.x0 - 1; for (let y = q.y0; y < q.y1 && hidden; y++) for (let z = q.z0; z < q.z1; z++) if (!occ.has(key(x, y, z))) { hidden = false; break; } }
        else if (dy) { const y = dy > 0 ? q.y1 : q.y0 - 1; for (let x = q.x0; x < q.x1 && hidden; x++) for (let z = q.z0; z < q.z1; z++) if (!occ.has(key(x, y, z))) { hidden = false; break; } }
        else { const z = dz > 0 ? q.z1 : q.z0 - 1; for (let x = q.x0; x < q.x1 && hidden; x++) for (let y = q.y0; y < q.y1; y++) if (!occ.has(key(x, y, z))) { hidden = false; break; } }
        if (!hidden) { m |= 1 << d; faces++; }
      }
      masks[i] = m;
    });
    const P = new Int16Array(faces * 12), N = new Int8Array(faces * 12), C = new Float32Array(faces * 12), U = new Uint8Array(faces * 8), I = faces * 4 < 65535 ? new Uint16Array(faces * 6) : new Uint32Array(faces * 6);
    let f = 0;
    boxes.forEach((q, i) => {
      const m = masks[i]; if (!m) return;
      const o = q.o, r = b.d[o + 6], g = b.d[o + 7], bl = b.d[o + 8], ext = [q.x1 - q.x0, q.y1 - q.y0, q.z1 - q.z0];
      for (let d = 0; d < 6; d++) {
        if (!(m & (1 << d))) continue;
        const [dx, dy, dz, cr] = DIRS[d], v0 = f * 4;
        for (let k = 0; k < 4; k++) {
          const p = (v0 + k) * 3, u = (v0 + k) * 2;
          P[p] = q.x0 + cr[k][0] * ext[0]; P[p + 1] = q.y0 + cr[k][1] * ext[1]; P[p + 2] = q.z0 + cr[k][2] * ext[2];
          N[p] = dx * 127; N[p + 1] = dy * 127; N[p + 2] = dz * 127;
          C[p] = r; C[p + 1] = g; C[p + 2] = bl;
          U[u] = UVS[k][0] * 255; U[u + 1] = UVS[k][1] * 255;
        }
        const t = f * 6; I[t] = v0; I[t + 1] = v0 + 1; I[t + 2] = v0 + 2; I[t + 3] = v0; I[t + 4] = v0 + 2; I[t + 5] = v0 + 3; f++;
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(P, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(N, 3, true));
    geo.setAttribute("color", new THREE.BufferAttribute(C, 3)); geo.setAttribute("uv", new THREE.BufferAttribute(U, 2, true)); geo.setIndex(new THREE.BufferAttribute(I, 1));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = cast; mesh.receiveShadow = receive; group.add(mesh);
  });
  return { group, leftover };
}
