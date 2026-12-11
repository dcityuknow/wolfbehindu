import { H, NG, STEP, CORE_R, CAMP, groundAt, walkable, slopeAt, PADS, STATION_XZ, VENT_XZ, HUT_XZ, HAMMOCK_XZ, RUINS_XZ, WRECK_XZ, VOLCANO_XZ, BEACH_XZ, DOCK, PONDS } from "./island";
import { WALLS } from "./map";
import { hash } from "./noise";

/**
 * Tìm đường cho Bot trên địa hình dốc (A* trên lưới ô 1m).
 * Một ô đi được nếu là đất liền (không phải biển/ao), không dính vật cản (WALLS nở ra bằng bán kính thân), và hai ô kề nhau chênh lệch ≤ STEP (1 khối).
 * Lưới được dựng LƯỜI ở lần gọi đầu tiên (sau khi map.ts + terrain.ts đã đăng ký xong mọi vật cản).
 */
const W = NG * 2;
let blocked: Uint8Array | null = null, reach: Uint8Array | null = null;
const idx = (ix: number, iz: number) => (ix + NG) * W + iz + NG;
const inGrid = (ix: number, iz: number) => ix >= -NG && ix < NG && iz >= -NG && iz < NG;

function build() {
  blocked = new Uint8Array(W * W);
  for (let ix = -NG; ix < NG; ix++) for (let iz = -NG; iz < NG; iz++) if (!walkable(ix + 0.5, iz + 0.5)) blocked[idx(ix, iz)] = 1;
  for (const [cx, cz, w, d] of WALLS) {
    const hx = w / 2 + 0.55, hz = d / 2 + 0.55;
    for (let ix = Math.floor(cx - hx); ix <= Math.ceil(cx + hx); ix++) for (let iz = Math.floor(cz - hz); iz <= Math.ceil(cz + hz); iz++)
      if (inGrid(ix, iz) && Math.abs(ix + 0.5 - cx) < hx && Math.abs(iz + 0.5 - cz) < hz) blocked[idx(ix, iz)] = 1;
  }
  // vùng đi tới được từ đống lửa
  reach = new Uint8Array(W * W);
  const s = nearestOpen(0, 4.5); if (!s) return;
  const q: number[] = [s[0], s[1]]; reach[idx(s[0], s[1])] = 1;
  for (let qi = 0; qi < q.length; qi += 2) {
    const x = q[qi], z = q[qi + 1];
    for (const [dx, dz] of N4) { const nx = x + dx, nz = z + dz; if (!inGrid(nx, nz) || reach[idx(nx, nz)] || !edgeOK(x, z, nx, nz)) continue; reach[idx(nx, nz)] = 1; q.push(nx, nz); }
  }
}
/** Tính lại ô chặn trong hình chữ nhật [x0,x1]×[z0,z1] (mét) sau khi WALLS đổi (cửa nhà thờ mở/đóng). Chưa dựng lưới thì thôi (lần dựng đầu sẽ lấy WALLS mới nhất). Ô vừa mở thông với vùng đã tới được thì lan vùng tới được. */
export function navRefresh(x0: number, z0: number, x1: number, z1: number) {
  if (!blocked || !reach) return;
  const opened: number[] = [];
  for (let ix = Math.floor(x0); ix <= Math.ceil(x1); ix++) for (let iz = Math.floor(z0); iz <= Math.ceil(z1); iz++) {
    if (!inGrid(ix, iz)) continue;
    let b = !walkable(ix + 0.5, iz + 0.5);
    if (!b) for (const [cx, cz, w, d] of WALLS) { if (Math.abs(ix + 0.5 - cx) < w / 2 + 0.55 && Math.abs(iz + 0.5 - cz) < d / 2 + 0.55) { b = true; break; } }
    const k = idx(ix, iz), was = blocked[k] === 1; blocked[k] = b ? 1 : 0;
    if (was && !b) opened.push(ix, iz);
  }
  const q: number[] = [];
  for (let i = 0; i < opened.length; i += 2) {      // ô vừa mở: nếu kề ô đã tới được → đánh dấu và lan ra
    const x = opened[i], z = opened[i + 1];
    if (N4.some(([dx, dz]) => inGrid(x + dx, z + dz) && reach![idx(x + dx, z + dz)] && edgeOK(x + dx, z + dz, x, z))) { reach[idx(x, z)] = 1; q.push(x, z); }
  }
  for (let qi = 0; qi < q.length; qi += 2) {
    const x = q[qi], z = q[qi + 1];
    for (const [dx, dz] of N4) { const nx = x + dx, nz = z + dz; if (!inGrid(nx, nz) || reach[idx(nx, nz)] || !edgeOK(x, z, nx, nz)) continue; reach[idx(nx, nz)] = 1; q.push(nx, nz); }
  }
}
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]], N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const gAt = (ix: number, iz: number) => groundAt(ix + 0.5, iz + 0.5);
const open = (ix: number, iz: number) => inGrid(ix, iz) && !blocked![idx(ix, iz)];
/** Bot đi được từ ô (x,z) sang ô (nx,nz) nếu leo lên ≤ JUMP_UP khối (bước 1 khối thì tự bước, bậc 2 khối thì NHẢY — đúng bằng người chơi) và rơi xuống ≤ DROP khối. */
export const JUMP_UP = STEP + 1, DROP = 4;
const edgeOK = (x: number, z: number, nx: number, nz: number) => { if (!open(nx, nz)) return false; const d = gAt(nx, nz) - gAt(x, z); return d <= JUMP_UP + 1e-6 && -d <= DROP; };

/** Ô trống gần (x, z) nhất (tìm trong bán kính 6). */
function nearestOpen(x: number, z: number): [number, number] | null {
  if (!blocked) build();
  const cx = Math.floor(x), cz = Math.floor(z);
  for (let r = 0; r <= 6; r++) for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
    if (open(cx + dx, cz + dz)) return [cx + dx, cz + dz];
  }
  return null;
}
/** Điểm (x, z) có nằm trong vùng đi bộ nối với đống lửa không. */
export function reachable(x: number, z: number) { if (!reach) build(); const ix = Math.floor(x), iz = Math.floor(z); return inGrid(ix, iz) && reach![idx(ix, iz)] === 1; }

/* ── A* CHIA LÁT: mỗi khung chỉ chạy vài mili-giây (navPump), nhiều Bot xếp hàng — không còn khựng cả khung hình khi Bot tìm đường dài ──
 * Mảng kiểu (Float32/Int32) thay cho object + mảng JS, độ cao từng ô tính sẵn (HG) thay vì gọi groundAt hai lần mỗi cạnh, không cấp phát trong vòng lặp → nhanh hơn nhiều lần và không sinh rác. */
const NN = W * W;
const gS = new Float32Array(NN), fS = new Float32Array(NN), from = new Int32Array(NN), stamp = new Int32Array(NN), closed = new Int32Array(NN);
let HG: Float32Array | null = null;
const getHG = () => { if (!HG) { HG = new Float32Array(NN); for (let ix = -NG; ix < NG; ix++) for (let iz = -NG; iz < NG; iz++) HG[idx(ix, iz)] = groundAt(ix + 0.5, iz + 0.5); } return HG; };
let heap = new Int32Array(1 << 16), hn = 0, run = 0;
const hpush = (k: number) => { if (hn >= heap.length) { const h2 = new Int32Array(heap.length * 2); h2.set(heap); heap = h2; } let i = hn++; const fv = fS[k]; while (i > 0) { const p = (i - 1) >> 1; if (fS[heap[p]] <= fv) break; heap[i] = heap[p]; i = p; } heap[i] = k; };
const hpop = () => { const top = heap[0], last = heap[--hn]; if (hn > 0) { const fv = fS[last]; let i = 0; for (;;) { const l = 2 * i + 1; if (l >= hn) break; const r = l + 1, m = r < hn && fS[heap[r]] < fS[heap[l]] ? r : l; if (fS[heap[m]] >= fv) break; heap[i] = heap[m]; i = m; } heap[i] = last; } return top; };
const DX8 = [1, -1, 0, 0, 1, 1, -1, -1], DZ8 = [0, 0, 1, -1, 1, -1, 1, -1];
interface Job { owner: number; a: [number, number]; b: [number, number]; it: number; started: boolean; dead: boolean }
const jobs: Job[] = []; let active: Job | null = null; const finished = new Map<number, [number, number][]>();
/** Xin đường đi cho Bot `owner` (thay yêu cầu cũ của chính Bot đó). Kết quả lấy bằng takePath() ở khung sau. */
export function requestPath(owner: number, x0: number, z0: number, x1: number, z1: number) {
  if (!blocked) build();
  cancelPath(owner);
  const a = nearestOpen(x0, z0), b = nearestOpen(x1, z1);
  if (!a || !b) { finished.set(owner, []); return; }
  jobs.push({ owner, a, b, it: 0, started: false, dead: false });
}
export function cancelPath(owner: number) {
  finished.delete(owner);
  for (let i = jobs.length - 1; i >= 0; i--) if (jobs[i].owner === owner) jobs.splice(i, 1);
  if (active && active.owner === owner) active.dead = true;
}
export function takePath(owner: number): [number, number][] | null { const p = finished.get(owner); if (p) { finished.delete(owner); return p; } return null; }
export const pathPending = (owner: number) => (active?.owner === owner && !active.dead) || jobs.some((j) => j.owner === owner);
function finishJob(j: Job, ok: boolean) {
  if (ok && !j.dead) {
    const gk = idx(j.b[0], j.b[1]), path: [number, number][] = [];
    for (let k = gk; k !== -1; k = from[k]) path.push([((k / W) | 0) - NG + 0.5, (k % W) - NG + 0.5]);
    path.reverse(); finished.set(j.owner, smoothPath(path));
  } else if (!j.dead) finished.set(j.owner, []);
  active = null;
}
/** Chạy A* tối đa `ms` mili-giây trong khung này (gọi mỗi khung từ vòng lặp chính). */
export function navPump(ms = 2.5) {
  const t0 = performance.now(), hg = getHG(), bl = blocked!;
  while (performance.now() - t0 < ms) {
    if (!active) { active = jobs.shift() ?? null; if (!active) return; }
    const j = active;
    if (j.dead) { active = null; continue; }
    const bx = j.b[0], bz = j.b[1], gk = idx(bx, bz);
    if (!j.started) { j.started = true; run++; hn = 0; const sk = idx(j.a[0], j.a[1]); gS[sk] = 0; stamp[sk] = run; from[sk] = -1; fS[sk] = Math.max(Math.abs(j.a[0] - bx), Math.abs(j.a[1] - bz)) + 0.414 * Math.min(Math.abs(j.a[0] - bx), Math.abs(j.a[1] - bz)); hpush(sk); }
    let n = 0;
    while (hn > 0 && n++ < 300) {
      if (j.it++ >= 150000) { hn = 0; break; }                                         // núi cao ở xa cần tìm sâu hơn
      const k = hpop(); if (closed[k] === run) continue; closed[k] = run;
      if (k === gk) { finishJob(j, true); break; }
      const ix = ((k / W) | 0) - NG, iz = (k % W) - NG, hk = hg[k];
      for (let d = 0; d < 8; d++) {
        const dx = DX8[d], dz = DZ8[d], nx = ix + dx, nz = iz + dz;
        if (nx < -NG || nx >= NG || nz < -NG || nz >= NG) continue;
        const nk = idx(nx, nz); if (bl[nk]) continue;
        const rise = hg[nk] - hk; if (rise > JUMP_UP + 1e-6 || -rise > DROP) continue;
        if (dx && dz) {                                                                // không cắt góc: hai ô kề trục cũng phải đi được
          const k1 = idx(ix + dx, iz), k2 = idx(ix, iz + dz);
          if (bl[k1] || hg[k1] - hk > JUMP_UP + 1e-6 || hk - hg[k1] > DROP || bl[k2] || hg[k2] - hk > JUMP_UP + 1e-6 || hk - hg[k2] > DROP) continue;
        }
        const ng = gS[k] + (dx && dz ? 1.414 : 1) + Math.abs(rise) * 0.3 + (rise > STEP + 1e-6 ? 1.5 : 0);   // bậc phải nhảy tốn thêm công
        if (stamp[nk] === run && ng >= gS[nk]) continue;
        const ddx = Math.abs(nx - bx), ddz = Math.abs(nz - bz);
        stamp[nk] = run; gS[nk] = ng; from[nk] = k; fS[nk] = ng + Math.max(ddx, ddz) + 0.414 * Math.min(ddx, ddz); hpush(nk);
      }
    }
    if (active === j && hn === 0) finishJob(j, stamp[gk] === run && closed[gk] === run);   // hết nút mà chưa tới đích = không có đường
  }
}
/** Phiên bản đồng bộ (chạy tới khi xong) — chỉ để tương thích; Bot dùng requestPath/takePath. */
export function findPath(x0: number, z0: number, x1: number, z1: number): [number, number][] {
  const id = -1; requestPath(id, x0, z0, x1, z1);
  for (let g = 0; g < 100000 && pathPending(id); g++) navPump(50);
  return takePath(id) ?? [];
}
/** Đường thẳng giữa hai điểm có đi được không (không vướng ô chặn, không có bậc > STEP). */
function lineClear(ax: number, az: number, bx: number, bz: number) {
  const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 0.4);
  let px = Math.floor(ax), pz = Math.floor(az);
  for (let i = 1; i <= n; i++) {
    const x = Math.floor(ax + ((bx - ax) * i) / n), z = Math.floor(az + ((bz - az) * i) / n);
    if (x === px && z === pz) continue;
    if (!edgeOK(px, pz, x, z)) return false;
    if (x !== px && z !== pz && (!edgeOK(px, pz, x, pz) || !edgeOK(px, pz, px, z))) return false;
    px = x; pz = z;
  }
  return true;
}
function smoothPath(p: [number, number][]) {
  if (p.length < 3) return p;
  const out: [number, number][] = [p[0]]; let i = 0;
  while (i < p.length - 1) { let j = p.length - 1; while (j > i + 1 && !lineClear(p[i][0], p[i][1], p[j][0], p[j][1])) j--; out.push(p[j]); i = j; }
  return out;
}

/** Điểm ngẫu nhiên trên đất dễ đi (đồng cỏ), nối được với đống lửa. */
export function randomNavPoint(): [number, number] {
  if (!reach) build();
  for (let tries = 0; tries < 400; tries++) {
    const x = (Math.random() * 2 - 1) * CORE_R, z = (Math.random() * 2 - 1) * CORE_R, ix = Math.floor(x), iz = Math.floor(z);
    if (Math.hypot(x, z) <= CORE_R && reachable(x, z) && H(ix, iz) >= 3 && H(ix, iz) <= 30 && slopeAt(ix, iz) <= 1) return [x, z];
  }
  return [0, 6];
}

/** Điểm tuần tra của Bot: quanh các công trình + một số điểm rải khắp đồng cỏ. */
let WP: [number, number][] | null = null;
export function waypoints() {
  if (WP) return WP;
  const raw: [number, number][] = [];
  const near = (x: number, z: number, r = 3): [number, number] => { const a = Math.atan2(CAMP[1] - z, CAMP[0] - x); return [x + Math.cos(a) * r, z + Math.sin(a) * r]; };   // đứng phía hướng về lửa trại
  for (const [x, z] of STATION_XZ) raw.push([x, z + 1.9]);   // v5.2: mặt trước (màn hình) của mọi trạm quay về +z và luôn trống (outposts.ts); phía sau/bên hông có công trình nên không đứng theo hướng lửa trại nữa
  for (const [x, z] of VENT_XZ) raw.push(near(x, z, 2.4));
  for (const [x, z] of HUT_XZ) raw.push([x + 3.4, z + 1]);
  raw.push(near(...HAMMOCK_XZ, 3), near(...RUINS_XZ, 4), near(...WRECK_XZ, 5), near(...VOLCANO_XZ, 5), [BEACH_XZ[0], BEACH_XZ[1] - 3], [DOCK.x, DOCK.z0 + 5], [DOCK.x, DOCK.z1 - 3]);
  for (const o of PONDS) raw.push([o.x + o.r + 2.2, o.z]);   // (hồ lớn nằm ngoài khu chơi chính → bị lọc bỏ ở dưới)
  for (const p of PADS) if (!p.pond && Math.hypot(p.x, p.z) < 14) raw.push([p.x + p.r, p.z]);
  for (let i = 0; i < 40; i++) { const x = (hash(i, 31) - 0.5) * 2 * CORE_R, z = (hash(i, 37) - 0.5) * 2 * CORE_R, ix = Math.floor(x), iz = Math.floor(z); if (H(ix, iz) >= 3 && slopeAt(ix, iz) <= 1) raw.push([x, z]); }
  WP = raw.filter(([x, z]) => Math.hypot(x, z) <= CORE_R + 6 && reachable(x, z) && open(Math.floor(x), Math.floor(z)));
  if (!WP.length) WP = [[0, 8]];
  return WP;
}
