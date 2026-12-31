import * as THREE from "three";
import { scene } from "./scene";
import { voxMat, boxMatrix, type Pose } from "./voxel";
import { groundAt } from "./island";
import { impact } from "./fx";
import { treeBoxGeom, treesNear, type TreeRec, type TreeBox } from "./shootable";
import { TREE_GEO, treeMat } from "./treeLook";

/**
 * Hậu quả của đạn lên cây + mảnh vụn:
 *  • Trúng lá: lá bay ra và rơi xoay chậm xuống đất; khối tán trúng đạn co nhỏ dần, hết "máu" thì biến mất → bắn liên tục thì cây trơ trụi.
 *  • Trúng thân: mảnh gỗ nhỏ văng tung toé theo pháp tuyến. Dồn đủ sát thương quanh 1 độ cao → thân gãy làm đôi tại đúng chỗ bắn:
 *    phần trên (thân + toàn bộ tán nằm trên điểm gãy) đổ ngả theo hướng đạn bay, đập xuống đất; gốc cây còn lại.
 *  • chips(): mảnh đá / kim loại nhỏ bắn ra khi trúng công trình.
 * Mọi hạt dùng chung 1 InstancedMesh (1 draw call).
 */
const N = 1000;
interface P { x: number; y: number; z: number; vx: number; vy: number; vz: number; s: number; life: number; max: number; rx: number; ry: number; rz: number; wx: number; wy: number; wz: number; leaf: boolean; rest: boolean; ph: number; on: boolean }
const ps: P[] = Array.from({ length: N }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0, life: 0, max: 1, rx: 0, ry: 0, rz: 0, wx: 0, wy: 0, wz: 0, leaf: false, rest: false, ph: 0, on: false }));
const geo = new THREE.BoxGeometry(1, 1, 1);
const pm = new THREE.InstancedMesh(geo, voxMat(0xffffff), N);
pm.frustumCulled = false; pm.castShadow = false; pm.receiveShadow = false; pm.count = N;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color(), Q0 = new THREE.Quaternion();
for (let i = 0; i < N; i++) { pm.setMatrixAt(i, M.makeScale(0, 0, 0)); pm.setColorAt(i, C.setRGB(1, 1, 1)); }
scene.add(pm);
let pi = 0, active = 0;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
function spawn(leaf: boolean, x: number, y: number, z: number, vx: number, vy: number, vz: number, s: number, life: number, r: number, g: number, b: number) {
  const p = ps[pi], i = pi; pi = (pi + 1) % N;
  p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.s = s; p.life = p.max = life; p.leaf = leaf; p.rest = false; p.on = true; p.ph = Math.random() * 6.28;
  p.rx = rnd(0, 6.28); p.ry = rnd(0, 6.28); p.rz = rnd(0, 6.28); p.wx = rnd(-6, 6); p.wy = rnd(-6, 6); p.wz = rnd(-6, 6);
  pm.setColorAt(i, C.setRGB(r, g, b)); if (pm.instanceColor) pm.instanceColor.needsUpdate = true; active++;
}
/** Lá rụng: n chiếc quanh p (bán kính spread), màu (r,g,b) 0..1. */
export function leaves(p: THREE.Vector3, n: number, rgb: [number, number, number], spread = 1.2) {
  for (let i = 0; i < n; i++) {
    const k = rnd(0.85, 1.15);
    spawn(true, p.x + rnd(-spread, spread), p.y + rnd(-spread * 0.6, spread * 0.6), p.z + rnd(-spread, spread), rnd(-1.4, 1.4), rnd(0.2, 1.6), rnd(-1.4, 1.4), rnd(0.16, 0.3), rnd(5, 9), rgb[0] * k, rgb[1] * k, rgb[2] * k);
  }
}
/** Mảnh vụn nhỏ (gỗ / đá / kim loại) văng ra từ p theo pháp tuyến n. */
export function chips(p: THREE.Vector3, n: number, rgb: [number, number, number], nrm: THREE.Vector3, speed = 4) {
  for (let i = 0; i < n; i++) {
    const k = rnd(0.7, 1.2), sp = speed * rnd(0.4, 1.2);
    spawn(false, p.x, p.y, p.z, nrm.x * sp + rnd(-2, 2), nrm.y * sp + rnd(0.5, 3.2), nrm.z * sp + rnd(-2, 2), rnd(0.05, 0.13), rnd(1.2, 2.6), rgb[0] * k, rgb[1] * k, rgb[2] * k);
  }
}

/* ───────── cây ───────── */
const G6 = [0, 0, 0, 0, 0, 0];
function applyBox(tb: TreeBox) {
  const m = tb.b.mesh; if (!m) return;
  treeBoxGeom(tb, G6);
  if (tb.gone) M.makeScale(0, 0, 0); else boxMatrix(tb.b, tb.i, G6, M);
  m.setMatrixAt(tb.i, M); m.instanceMatrix.addUpdateRange(tb.i * 16, 16); m.instanceMatrix.needsUpdate = true;
}
const col = (tb: TreeBox): [number, number, number] => { const o = tb.i * 9; return [tb.b.d[o + 6], tb.b.d[o + 7], tb.b.d[o + 8]]; };
const pt = new THREE.Vector3();
function leafBurst(tb: TreeBox, n: number) {
  const o = tb.i * 9, d = tb.b.d; pt.set(d[o], d[o + 1], d[o + 2]); leaves(pt, n, col(tb), Math.max(0.8, Math.min(3.5, d[o + 3] * 0.45)));
}

/** Đạn trúng khối `tb` của cây `t` tại p, bay theo dir, pháp tuyến n, sức `power` (1 = viên súng lục). */
export function shootTree(t: TreeRec, tb: TreeBox, p: THREE.Vector3, dir: THREE.Vector3, n: THREE.Vector3, power: number) {
  if (tb.leaf) {
    const hit = [tb];
    for (const o of t.boxes) if (o !== tb && o.leaf && !o.gone) {                       // tán kề điểm trúng cũng rụng bớt
      const g = treeBoxGeom(o, G6); if (Math.abs(p.x - g[0]) < g[3] + 1.6 && Math.abs(p.y - g[1]) < g[4] + 1.6 && Math.abs(p.z - g[2]) < g[5] + 1.6) hit.push(o);
    }
    for (const b of hit) {
      b.dmg += b === tb ? power : power * 0.55;
      if (b.dmg >= b.cap) { b.gone = true; applyBox(b); leafBurst(b, 12 + ((Math.random() * 8) | 0)); }
      else { applyBox(b); if (b === tb) leaves(p, 4 + Math.round(power * 3), col(b), 0.9); else if (Math.random() < 0.6) leaves(p, 2, col(b), 1.4); }
    }
    return;
  }
  // thân / cành: mảnh gỗ văng ra, dồn sát thương theo độ cao
  const wc = col(tb); chips(p, 6 + Math.round(power * 3), [wc[0] * 1.15, wc[1] * 1.1, wc[2]], n, 4.5);
  if (t.felled) return;
  t.hits.push([p.y, power]); if (t.hits.length > 120) t.hits.shift();
  let sum = 0; for (const [y, w] of t.hits) if (Math.abs(y - p.y) < 0.9) sum += w;
  if (sum >= t.need) breakTree(t, Math.max(t.y0 + 0.5, Math.min(t.top - 0.6, p.y)), dir, tb);
}

/**
 * SÓNG NỔ lên cây (lựu đạn): sức nổ ≈ 45 lần một viên súng lục ở sát tâm, giảm dần tới 0 ở bán kính R.
 *  • Tán lá: mỗi khối lá trong tầm bị tước theo khoảng cách (sát tâm: trụi hẳn · xa hơn: thưa dần) → lá bay tung toé.
 *  • Thân: sức nổ tại thân đủ lớn → GÃY NGAY tại độ cao quả nổ, đổ ra xa tâm nổ; chưa đủ thì dồn sát thương (nổ lần sau / bắn tiếp sẽ gãy) và văng mảnh gỗ.
 */
export function blastTrees(c: THREE.Vector3, R: number) {
  let spawned = 0;
  for (const t of treesNear(c.x, c.z, R + 4)) {
    const dh = Math.hypot(t.x - c.x, t.z - c.z), ty = Math.max(t.y0 + 0.4, Math.min(t.top - 0.6, c.y)), dist = Math.hypot(dh, ty - c.y);
    // 1) tán lá
    for (const b of t.boxes) {
      if (!b.leaf || b.gone) continue;
      const g = treeBoxGeom(b, G6), dd = Math.max(0, Math.hypot(Math.hypot(g[0] - c.x, g[2] - c.z), (g[1] - c.y) * 0.4) - Math.max(g[3], g[5]) * 0.7);   // theo chiều ngang là chính: tán cao trên đầu vẫn bị sóng nổ quét tới
      if (dd >= R) continue;
      b.dmg += b.cap * Math.min(1.6, 2.6 * (1 - dd / R));
      if (b.dmg >= b.cap) { b.gone = true; applyBox(b); if (spawned < 260) { const n = 10 + ((Math.random() * 8) | 0); leafBurst(b, n); spawned += n; } }
      else { applyBox(b); if (spawned < 260 && Math.random() < 0.5) { leafBurst(b, 4); spawned += 4; } }
    }
    // 2) thân
    if (dist >= R || t.felled) continue;
    const P = 45 * Math.pow(1 - dist / R, 1.15);
    let trunk: TreeBox | null = null;
    for (const b of t.boxes) if (!b.leaf && !b.gone) { const g = treeBoxGeom(b, G6); if (ty >= g[1] - g[4] && ty <= g[1] + g[4]) { trunk = b; break; } trunk ??= b; }
    if (!trunk) continue;
    pt.set(t.x, ty, t.z); const nrm = new THREE.Vector3(t.x - c.x, 0.4, t.z - c.z).normalize(); const wc = col(trunk);
    chips(pt, 10 + Math.round(P * 0.3), [wc[0] * 1.15, wc[1] * 1.1, wc[2]], nrm, 6);
    t.hits.push([ty, P]); if (t.hits.length > 120) t.hits.shift();
    let sum = 0; for (const [y, w] of t.hits) if (Math.abs(y - ty) < 1.1) sum += w;
    if (sum >= t.need) { const dir = new THREE.Vector3(t.x - c.x, 0, t.z - c.z); if (dir.lengthSq() < 0.04) dir.set(Math.random() - 0.5, 0, Math.random() - 0.5); breakTree(t, Math.max(t.y0 + 0.6, Math.min(t.top - 0.6, ty)), dir.normalize(), trunk); }
  }
}

interface Fall { g: THREE.Group; k: THREE.Vector3; th: number; om: number; ground: number; h: number; done: boolean; t: number; x: number; z: number }
const falls: Fall[] = [], fallen: THREE.Group[] = [];
const UP = new THREE.Vector3(0, 1, 0);
function breakTree(t: TreeRec, yb: number, dir: THREE.Vector3, hitBox: TreeBox) {
  t.felled = true;
  const items: number[] = [];                                                            // x,y,z,sx,sy,sz,r,g,b
  let px = t.x, pz = t.z, ref: TreeBox | null = null;
  const litems: number[] = [];   // tán lá tách riêng (khác hình với thân)
  const lcount: TreeBox[] = [];
  const poses = new Map<number, Pose>();   // chỉ số trong items → hướng đoạn gỗ
  const tilt = (tb: TreeBox, f = 1) => { const p = tb.b.pose?.get(tb.i); if (p) poses.set(items.length / 9, { ...p, len: p.len * f }); return p; };
  for (const tb of t.boxes) {
    if (tb.gone) continue;
    const g = treeBoxGeom(tb, G6), bot = g[1] - g[4], top = g[1] + g[4], c = col(tb);
    if (tb.leaf) {
      if (g[1] > yb) { litems.push(g[0], g[1], g[2], g[3] * 2, g[4] * 2, g[5] * 2, c[0], c[1], c[2]); tb.gone = true; applyBox(tb); lcount.push(tb); }
    } else if (bot >= yb - 1e-3) { tilt(tb); items.push(g[0], g[1], g[2], g[3] * 2, g[4] * 2, g[5] * 2, c[0], c[1], c[2]); tb.gone = true; applyBox(tb); }
    else if (top > yb) {                                                                // thân đi qua điểm gãy: cắt đôi
      const f = (top - yb) / (top - bot), p = tilt(tb, f), sh = p ? (p.len * (1 - f)) / 2 : 0;
      items.push(g[0] + (p ? p.u.x * sh : 0), p ? g[1] + p.u.y * sh : (yb + top) / 2, g[2] + (p ? p.u.z * sh : 0), g[3] * 2, top - yb, g[5] * 2, c[0], c[1], c[2]);
      tb.cut = yb; applyBox(tb); if (!ref || Math.hypot(g[0] - t.x, g[2] - t.z) < Math.hypot(px - t.x, pz - t.z)) { ref = tb; px = g[0]; pz = g[2]; }
    }
  }
  const grp = new THREE.Group();
  for (const [list, part] of [[items, "wood"], [litems, "leaf"]] as const) {
    const n = list.length / 9; if (!n) continue;
    const im = new THREE.InstancedMesh(TREE_GEO[part][0], treeMat(part), n);
    for (let i = 0; i < n; i++) {
      const o = i * 9;
      const p = part === "wood" ? poses.get(i) : undefined;
      im.setMatrixAt(i, M.compose(V.set(list[o] - px, list[o + 1] - yb, list[o + 2] - pz), p ? p.q : Q0, p ? S.set(p.w, p.len, p.w) : S.set(list[o + 3], list[o + 4], list[o + 5])));
      im.setColorAt(i, C.setRGB(list[o + 6], list[o + 7], list[o + 8]));
    }
    im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; grp.add(im);
  }
  grp.position.set(px, yb, pz); scene.add(grp);
  grp.updateMatrixWorld(true);
  if (t.decals) for (const [dg, dy, ds] of t.decals) if (dy > yb && dg.userData.s === ds) grp.attach(dg);   // vết đạn nằm phía trên điểm gãy đổ xuống cùng thân cây (không bị bỏ lại lơ lửng)
  t.decals = undefined;
  const f = new THREE.Vector3(dir.x, 0, dir.z); if (f.lengthSq() < 1e-6) f.set(1, 0, 0); f.normalize();
  const ground = groundAt(px, pz);
  falls.push({ g: grp, k: new THREE.Vector3().crossVectors(UP, f).normalize(), th: 0, om: 0.18, ground, h: Math.max(0.3, yb - ground), done: false, t: 0, x: px, z: pz });
  // cập nhật dữ liệu logic: thân thấp lại, tán không còn chắn tầm nhìn / dù
  if (t.trunk) t.trunk[3] = yb;
  if (t.canopy) { t.canopy[2] = 0; t.canopy[3] = 0; t.canopy[5] = yb; t.canopy[4] = yb; }
  for (const lb of lcount.slice(0, 6)) leafBurst(lb, 6);
  pt.set(px, yb, pz); chips(pt, 18, [0.55, 0.38, 0.22], new THREE.Vector3(-f.x, 0.4, -f.z), 5); woodCrack(true);
  while (fallen.length + falls.length > 22) { const g = fallen.shift(); if (!g) break; scene.remove(g); for (const c of g.children) if (c instanceof THREE.InstancedMesh) c.dispose(); }
}

let actx: AudioContext | null = null;
function woodCrack(big: boolean) {                                                       // tiếng gỗ nứt (nhiễu lọc băng thông) — không cần file âm thanh
  try {
    actx = actx ?? new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    const dur = big ? 0.7 : 0.2, len = Math.floor(actx.sampleRate * dur), buf = actx.createBuffer(1, len, actx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) { const e = Math.exp(-i / (len * (big ? 0.28 : 0.15))); d[i] = (Math.random() * 2 - 1) * e * (big ? (i % 900 < 60 ? 1 : 0.5) : 1); }
    const s = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain(); s.buffer = buf; f.type = "bandpass"; f.frequency.value = big ? 520 : 1400; f.Q.value = 0.8; g.gain.value = big ? 0.5 : 0.18;
    s.connect(f); f.connect(g); g.connect(actx.destination); s.start();
  } catch { /* âm thanh bị chặn: bỏ qua */ }
}
export const woodHitSfx = () => woodCrack(false);

/** Các thân cây đã GÃY (đang đổ hoặc đã nằm đất) có gốc quanh (x, z) bán kính r — để lửa cháy lan sang cả khúc gỗ đổ. */
export function logsNear(x: number, z: number, r: number): THREE.Group[] {
  const out: THREE.Group[] = [];
  for (const f of falls) if (Math.hypot(f.x - x, f.z - z) < r) out.push(f.g);
  for (const g of fallen) if (g.parent && Math.hypot(g.position.x - x, g.position.z - z) < r) out.push(g);
  return out;
}

/* ───────── va chạm khúc gỗ đã đổ ───────── */
interface Seg { ax: number; az: number; bx: number; bz: number; r: number; lo: number; hi: number }
const A = new THREE.Vector3(), B = new THREE.Vector3(), IM = new THREE.Matrix4();
/** Cây vừa nằm xuống: ghi mỗi đoạn gỗ (không tính lá) thành 1 đoạn thẳng có bán kính, theo đúng vị trí đang nhìn thấy. */
function solidify(g: THREE.Group) {
  const segs: Seg[] = [];
  g.updateMatrixWorld(true);
  for (const im of g.children) {
    if (!(im instanceof THREE.InstancedMesh) || im.material !== treeMat("wood")) continue;
    for (let i = 0; i < im.count; i++) {
      im.getMatrixAt(i, IM);
      const e = IM.elements, r = Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[8], e[9], e[10])) / 2;
      IM.premultiply(im.matrixWorld);
      A.set(0, -0.5, 0).applyMatrix4(IM); B.set(0, 0.5, 0).applyMatrix4(IM);
      segs.push({ ax: A.x, az: A.z, bx: B.x, bz: B.z, r, lo: Math.min(A.y, B.y) - r, hi: Math.max(A.y, B.y) + r });
    }
  }
  g.userData.segs = segs;
}
/** Đẩy người (vòng tròn bán kính `rad`, chân ở độ cao y) ra khỏi các khúc gỗ. Chân cao hơn mặt gỗ (đang nhảy) thì đi qua được. */
export function pushFromLogs(p: { x: number; z: number }, y: number, rad: number): boolean {
  let hit = false;
  for (const g of fallen) {
    if (!g.parent) continue;
    for (const s of (g.userData.segs ?? []) as Seg[]) {
      if (y > s.hi - 0.2 || y + 1.5 < s.lo) continue;
      const vx = s.bx - s.ax, vz = s.bz - s.az, l2 = vx * vx + vz * vz;
      const k = l2 > 1e-8 ? Math.max(0, Math.min(1, ((p.x - s.ax) * vx + (p.z - s.az) * vz) / l2)) : 0;
      let dx = p.x - (s.ax + vx * k), dz = p.z - (s.az + vz * k), d = Math.hypot(dx, dz);
      const min = s.r + rad;
      if (d >= min) continue;
      if (d < 1e-4) { const l = Math.sqrt(l2) || 1; dx = -vz / l; dz = vx / l; d = 1; p.x += dx * min; p.z += dz * min; }
      else { p.x += (dx / d) * (min - d); p.z += (dz / d) * (min - d); }
      hit = true;
    }
  }
  return hit;
}

/** Mỗi khung hình: hạt + cây đang đổ. */
export function updateDebris(dt: number) {
  if (dt > 0.1) dt = 0.1;
  for (const f of falls) {
    if (f.done) continue;
    f.t += dt; f.om += (2.6 * Math.sin(f.th) + 0.5) * dt; f.th += f.om * dt;
    if (f.th >= 1.5) {                                                                   // đập xuống đất
      f.th = 1.5; f.done = true; pt.set(f.x, f.ground + 0.3, f.z);
      leaves(pt.set(f.x + f.k.z * -4, f.ground + 1.2, f.z + f.k.x * 4), 26, [0.2, 0.45, 0.2], 3.2); impact(pt, "dust"); woodCrack(true);
      f.g.quaternion.setFromAxisAngle(f.k, f.th); f.g.position.set(f.x, f.ground + 0.35, f.z); solidify(f.g);
      fallen.push(f.g);
    }
    const s = Math.sin(f.th);
    f.g.quaternion.setFromAxisAngle(f.k, f.th); f.g.position.set(f.x, f.ground + f.h * (1 - s) + 0.35 * s, f.z);
  }
  for (let i = falls.length - 1; i >= 0; i--) if (falls[i].done) falls.splice(i, 1);
  if (!active) return;
  let live = 0;
  for (let i = 0; i < N; i++) {
    const p = ps[i]; if (!p.on) continue;
    p.life -= dt;
    if (p.life <= 0) { p.on = false; pm.setMatrixAt(i, M.makeScale(0, 0, 0)); continue; }
    live++;
    if (!p.rest) {
      if (p.leaf) {                                                                      // lá: rơi chậm, đung đưa, xoay
        p.vy = Math.max(p.vy - 7 * dt, -1.5); p.vx += Math.sin(p.life * 3 + p.ph) * 2.2 * dt; p.vz += Math.cos(p.life * 2.6 + p.ph) * 2.2 * dt;
        p.vx *= 1 - 1.4 * dt; p.vz *= 1 - 1.4 * dt;
      } else { p.vy -= 15 * dt; p.vx *= 1 - 0.6 * dt; p.vz *= 1 - 0.6 * dt; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rx += p.wx * dt; p.ry += p.wy * dt; p.rz += p.wz * dt;
      const gy = groundAt(p.x, p.z) + p.s * 0.5;
      if (p.y < gy) { p.y = gy; if (!p.leaf && Math.abs(p.vy) > 2.2) { p.vy *= -0.3; p.vx *= 0.5; p.vz *= 0.5; p.wx *= 0.5; p.wy *= 0.5; p.wz *= 0.5; } else { p.rest = true; p.vx = p.vy = p.vz = 0; if (p.leaf) { p.rx = 0; p.rz = 0; } } }
    }
    const k = Math.min(1, p.life / 0.6);                                                 // thu nhỏ dần ở nửa giây cuối
    const sc = p.s * k, sz = p.leaf ? 0.12 : 1;
    E.set(p.rx, p.ry, p.rz); Q.setFromEuler(E);
    pm.setMatrixAt(i, M.compose(V.set(p.x, p.y, p.z), Q, S.set(sc, sc * (p.leaf ? 0.15 : 1), sc * (p.leaf ? 1 : sz))));
  }
  pm.instanceMatrix.needsUpdate = true;
  active = live;
}
