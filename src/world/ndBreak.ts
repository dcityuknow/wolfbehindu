import * as THREE from "three";
import { scene } from "./scene";
import { voxMat, hash, type Glow } from "./voxel";
import { impact } from "./fx";
import { sfx } from "../audio";
import { ND_ZC, type NDChair, type NDGlassCell } from "./nhathoparri";

/**
 * Ghế gỗ và kính màu của nhà thờ ăn đạn.
 *  • GHẾ: tách khỏi mesh gộp của nhà thờ thành 1 InstancedMesh riêng (mỗi bộ phận 1 khối 1 m). Trúng lưng trên → lưng gãy văng ra · trúng mặt ngồi → mặt cói tung rơm ·
 *    trúng chân / lưng dưới → cả chiếc ghế sập thành mảnh gỗ. Mảnh gỗ văng theo hướng đạn, rơi xuống sàn, nảy rồi nằm lại một lúc.
 *  • KÍNH: các ô kính màu (Glow tĩnh) vốn không nằm trong lưới va chạm nên đạn xuyên qua. Ở đây dò tia bằng lưới băm 2 m; trúng thì cả mảng kính quanh điểm trúng vỡ
 *    (mép lởm chởm), mảnh kính màu bay ra và rơi. combat.ts cho đạn bay TIẾP qua lỗ vỡ.
 * Mọi mảnh dùng pool riêng (gỗ: vật liệu voxel có đổ sáng · kính: tam giác phát sáng cùng màu ô kính). Toạ độ nhà thờ = toạ độ cục bộ của group (xoay −90°, đặt trong sanctuary.ts).
 */
export interface BreakHit { t: number; kind: "glass" | "wood"; cell?: NDGlassCell; chair?: number; part?: number }

/* ───────────── trạng thái ───────────── */
interface CPart { inst: number; cx: number; cy: number; cz: number; k: number; color: number; alive: boolean }
let grp: THREE.Group | null = null, glowRef: Glow | null = null, floorY = 0;
const inv = new THREE.Matrix4(), QW = new THREE.Quaternion();
let chairs: CPart[][] = [], chairMesh: THREE.InstancedMesh | null = null;
let cmin = [0, 0, 0], cmax = [0, 0, 0];
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

const GCS = 2;                                                        // ô lưới băm của kính (m)
const GH = new Map<number, NDGlassCell[]>();
let gmin = [0, 0, 0], gmax = [0, 0, 0];
const gkey = (ix: number, iy: number, iz: number) => (ix + 40) * 1000000 + (iy + 4) * 1000 + (iz + 60);

export function installNdBreak(group: THREE.Group, chairData: NDChair[], glass: NDGlassCell[], glow: Glow) {
  grp = group; glowRef = glow; group.updateMatrixWorld(true); inv.copy(group.matrixWorld).invert(); group.getWorldQuaternion(QW); floorY = group.position.y;
  /* ghế */
  let n = 0; for (const c of chairData) n += c.parts.length;
  chairMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), voxMat(0xffffff), Math.max(1, n));
  const M = new THREE.Matrix4(), col = new THREE.Color(); let i = 0;
  cmin = [1e9, 1e9, 1e9]; cmax = [-1e9, -1e9, -1e9];
  chairs = chairData.map((c) => c.parts.map((p) => {
    const cx = p.x + 0.5, cy = p.y + 0.5, cz = p.z - ND_ZC + 0.5, j = 1 + (hash(p.x * 1.7, p.y * 2.3, p.z * 3.1) - 0.5) * 0.1;
    M.makeTranslation(cx, cy, cz); chairMesh!.setMatrixAt(i, M); col.setHex(p.c).multiplyScalar(j); chairMesh!.setColorAt(i, col);
    const a = [cx, cy, cz]; for (let k = 0; k < 3; k++) { cmin[k] = Math.min(cmin[k], a[k] - 0.5); cmax[k] = Math.max(cmax[k], a[k] + 0.5); }
    return { inst: i++, cx, cy, cz, k: p.k, color: p.c, alive: true };
  }));
  chairMesh.frustumCulled = false; chairMesh.castShadow = true; chairMesh.receiveShadow = true; group.add(chairMesh);
  /* kính */
  gmin = [1e9, 1e9, 1e9]; gmax = [-1e9, -1e9, -1e9];
  for (const c of glass) {
    const a = [c.x, c.y, c.z]; for (let k = 0; k < 3; k++) { gmin[k] = Math.min(gmin[k], a[k] - c.h); gmax[k] = Math.max(gmax[k], a[k] + c.h); }
    for (let x = Math.floor((c.x - c.h) / GCS); x <= Math.floor((c.x + c.h) / GCS); x++) for (let y = Math.floor((c.y - c.h) / GCS); y <= Math.floor((c.y + c.h) / GCS); y++) for (let z = Math.floor((c.z - c.h) / GCS); z <= Math.floor((c.z + c.h) / GCS); z++) {
      const k = gkey(x, y, z), l = GH.get(k); if (l) l.push(c); else GH.set(k, [c]);
    }
  }
  scene.add(woodMesh, glassMesh);
}

/* ───────────── tia ↔ hộp (toạ độ cục bộ) ───────────── */
const O3 = [0, 0, 0], D3 = [0, 0, 0], SC = [0, 0, 0], SH = [0, 0, 0];
let hitAx = 0, hitSg = 0;
function slabBox(cx: number, cy: number, cz: number, hx: number, hy: number, hz: number, maxT: number): number {
  SC[0] = cx; SC[1] = cy; SC[2] = cz; SH[0] = hx; SH[1] = hy; SH[2] = hz;
  let t0 = 0, t1 = maxT, ea = -1, es = 0;
  for (let a = 0; a < 3; a++) {
    const lo = SC[a] - SH[a], hi = SC[a] + SH[a], o = O3[a], d = D3[a];
    if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) return -1; continue; }
    let ta = (lo - o) / d, tb = (hi - o) / d; if (ta > tb) { const s = ta; ta = tb; tb = s; }
    if (ta > t0) { t0 = ta; ea = a; es = Math.sign(d); }
    if (tb < t1) t1 = tb;
    if (t0 > t1) return -1;
  }
  if (ea < 0) return -1;
  hitAx = ea; hitSg = es; return t0;
}
const _lo = new THREE.Vector3(), _ld = new THREE.Vector3(), _w = new THREE.Vector3(), _w2 = new THREE.Vector3();

/** Điểm trúng đầu tiên (ghế hoặc kính còn nguyên) của tia (o + d·t, d chuẩn hoá) trong [0, maxT]; pháp tuyến thế giới ghi vào n. */
export function breakRay(o: THREE.Vector3, d: THREE.Vector3, maxT: number, n: THREE.Vector3): BreakHit | null {
  if (!grp) return null;
  _lo.copy(o).applyMatrix4(inv); _ld.copy(d).transformDirection(inv);
  O3[0] = _lo.x; O3[1] = _lo.y; O3[2] = _lo.z; D3[0] = _ld.x; D3[1] = _ld.y; D3[2] = _ld.z;
  let best = maxT, res: BreakHit | null = null, bax = 0, bsg = 0;
  /* ghế: vùng bao rồi duyệt từng bộ phận còn nguyên (≈ 500 khối) */
  if (slabBox((cmin[0] + cmax[0]) / 2, (cmin[1] + cmax[1]) / 2, (cmin[2] + cmax[2]) / 2, (cmax[0] - cmin[0]) / 2, (cmax[1] - cmin[1]) / 2, (cmax[2] - cmin[2]) / 2, best) >= 0 || inside(cmin, cmax)) {
    for (let ci = 0; ci < chairs.length; ci++) for (let pi = 0; pi < chairs[ci].length; pi++) {
      const p = chairs[ci][pi]; if (!p.alive) continue;
      const t = slabBox(p.cx, p.cy, p.cz, 0.5, 0.5, 0.5, best);
      if (t >= 0 && t < best) { best = t; bax = hitAx; bsg = hitSg; res = { t, kind: "wood", chair: ci, part: pi }; }
    }
  }
  /* kính: DDA qua lưới băm 2 m, giới hạn trong hộp bao của toàn bộ kính */
  let t0 = 0, t1 = best, ok = true;
  for (let a = 0; a < 3 && ok; a++) {
    if (Math.abs(D3[a]) < 1e-9) { if (O3[a] < gmin[a] || O3[a] > gmax[a]) ok = false; continue; }
    let ta = (gmin[a] - O3[a]) / D3[a], tb = (gmax[a] - O3[a]) / D3[a]; if (ta > tb) { const s = ta; ta = tb; tb = s; }
    if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 > t1) ok = false;
  }
  if (ok) {
    const px = O3[0] + D3[0] * t0, py = O3[1] + D3[1] * t0, pz = O3[2] + D3[2] * t0;
    let ix = Math.floor(px / GCS), iy = Math.floor(py / GCS), iz = Math.floor(pz / GCS);
    const st = [D3[0] > 0 ? 1 : -1, D3[1] > 0 ? 1 : -1, D3[2] > 0 ? 1 : -1], ic = [ix, iy, iz], tM = [0, 0, 0], tD = [0, 0, 0];
    for (let a = 0; a < 3; a++) {
      if (Math.abs(D3[a]) < 1e-9) { tM[a] = Infinity; tD[a] = Infinity; continue; }
      tM[a] = ((D3[a] > 0 ? ic[a] + 1 : ic[a]) * GCS - O3[a]) / D3[a]; tD[a] = GCS / Math.abs(D3[a]);
    }
    let gbest: NDGlassCell | null = null, gb = best, gax = 0, gsg = 0;
    for (let it = 0; it < 600; it++) {
      const l = GH.get(gkey(ic[0], ic[1], ic[2]));
      if (l) for (const c of l) {
        if (c.dead) continue;
        const t = slabBox(c.x, c.y, c.z, c.h, c.h, c.h, gb);
        if (t >= 0 && t < gb) { gb = t; gbest = c; gax = hitAx; gsg = hitSg; }
      }
      const m = tM[0] < tM[1] ? (tM[0] < tM[2] ? 0 : 2) : (tM[1] < tM[2] ? 1 : 2), tn = tM[m];
      if (gb <= tn || tn > t1) break;
      tM[m] += tD[m]; ic[m] += st[m];
    }
    if (gbest) { best = gb; bax = gax; bsg = gsg; res = { t: gb, kind: "glass", cell: gbest }; }
  }
  if (!res) return null;
  n.set(0, 0, 0).setComponent(bax, -bsg).applyQuaternion(QW);
  return res;
}
const inside = (a: number[], b: number[]) => { for (let k = 0; k < 3; k++) if (O3[k] < a[k] || O3[k] > b[k]) return false; return true; };

/* ───────────── mảnh vỡ (pool) ───────────── */
interface Piece { on: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; rx: number; ry: number; rz: number; wx: number; wy: number; wz: number; sx: number; sy: number; sz: number; life: number; rest: boolean }
const mk = (): Piece => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, wx: 0, wy: 0, wz: 0, sx: 0, sy: 0, sz: 0, life: 0, rest: false });
const WN = 480, GN = 900;
const wood = Array.from({ length: WN }, mk), shard = Array.from({ length: GN }, mk);
const woodMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), voxMat(0xffffff), WN);
const tri = new THREE.BufferGeometry();
tri.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-0.5, 0, -0.35, 0.5, 0, -0.2, 0.0, 0, 0.55]), 3)); tri.computeVertexNormals();
const glassMesh = new THREE.InstancedMesh(tri, new THREE.MeshBasicMaterial({ toneMapped: false, side: THREE.DoubleSide, transparent: true, opacity: 0.92 }), GN);
const M4 = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), E4 = new THREE.Euler(), V3 = new THREE.Vector3(), S3 = new THREE.Vector3(), C3 = new THREE.Color();
for (const m of [woodMesh, glassMesh]) { m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false; for (let i = 0; i < m.count; i++) { m.setMatrixAt(i, ZERO); m.setColorAt(i, C3.setRGB(1, 1, 1)); } }
let wi = 0, gi = 0, wAct = 0, gAct = 0;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

function spawnWood(x: number, y: number, z: number, vx: number, vy: number, vz: number, sx: number, sy: number, sz: number, c: THREE.Color) {
  const p = wood[wi], i = wi; wi = (wi + 1) % WN;
  Object.assign(p, { on: true, rest: false, x, y, z, vx, vy, vz, sx, sy, sz, life: rnd(55, 80), rx: rnd(0, 6.28), ry: rnd(0, 6.28), rz: rnd(0, 6.28), wx: rnd(-9, 9), wy: rnd(-9, 9), wz: rnd(-9, 9) });
  woodMesh.setColorAt(i, c); if (woodMesh.instanceColor) woodMesh.instanceColor.needsUpdate = true; wAct++;
}
function spawnShard(x: number, y: number, z: number, vx: number, vy: number, vz: number, s: number, c: THREE.Color) {
  const p = shard[gi], i = gi; gi = (gi + 1) % GN;
  Object.assign(p, { on: true, rest: false, x, y, z, vx, vy, vz, sx: s, sy: s, sz: s * rnd(0.7, 1.4), life: rnd(22, 34), rx: rnd(0, 6.28), ry: rnd(0, 6.28), rz: rnd(0, 6.28), wx: rnd(-10, 10), wy: rnd(-10, 10), wz: rnd(-10, 10) });
  glassMesh.setColorAt(i, c); if (glassMesh.instanceColor) glassMesh.instanceColor.needsUpdate = true; gAct++;
}

/** Mỗi khung hình (main.ts): mảnh gỗ + mảnh kính rơi, nảy, nằm lại rồi co dần. */
export function updateNdBreak(dt: number) {
  if (!wAct && !gAct) return;
  if (dt > 0.1) dt = 0.1;
  if (wAct) {
    let live = 0;
    for (let i = 0; i < WN; i++) {
      const p = wood[i]; if (!p.on) continue;
      p.life -= dt; if (p.life <= 0) { p.on = false; woodMesh.setMatrixAt(i, ZERO); continue; }
      live++;
      const half = Math.min(p.sx, p.sy, p.sz) * 0.5;
      if (!p.rest) {
        p.vy -= 14 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rx += p.wx * dt; p.ry += p.wy * dt; p.rz += p.wz * dt;
        const gy = floorY + 0.03 + half;
        if (p.y < gy) {
          p.y = gy;
          if (Math.abs(p.vy) > 2) { p.vy *= -0.32; p.vx *= 0.55; p.vz *= 0.55; p.wx *= 0.5; p.wy *= 0.5; p.wz *= 0.5; }
          else { p.rest = true; p.vx = p.vy = p.vz = 0; p.rx = 0; p.rz = 0; }               // nằm phẳng trên sàn (mặt mỏng hướng lên)
        }
      }
      const k = Math.min(1, p.life / 1.5);
      E4.set(p.rx, p.ry, p.rz); Q4.setFromEuler(E4);
      woodMesh.setMatrixAt(i, M4.compose(V3.set(p.x, p.y, p.z), Q4, S3.set(p.sx * k, p.sy * k, p.sz * k)));
    }
    woodMesh.instanceMatrix.needsUpdate = true; wAct = live;
  }
  if (gAct) {
    let live = 0;
    for (let i = 0; i < GN; i++) {
      const p = shard[i]; if (!p.on) continue;
      p.life -= dt; if (p.life <= 0) { p.on = false; glassMesh.setMatrixAt(i, ZERO); continue; }
      live++;
      if (!p.rest) {
        p.vy -= 12 * dt; p.vx *= 1 - 0.5 * dt; p.vz *= 1 - 0.5 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rx += p.wx * dt; p.ry += p.wy * dt; p.rz += p.wz * dt;
        if (p.y < floorY + 0.04) {
          p.y = floorY + 0.04;
          if (p.vy < -3 && Math.random() < 0.5) { p.vy *= -0.25; p.vx *= 0.5; p.vz *= 0.5; p.wx *= 0.4; p.wy *= 0.4; p.wz *= 0.4; }
          else { p.rest = true; p.vx = p.vy = p.vz = 0; p.rx = 0; p.rz = 0; }
        }
      }
      const k = Math.min(1, p.life / 1.2);
      E4.set(p.rx, p.ry, p.rz); Q4.setFromEuler(E4);
      glassMesh.setMatrixAt(i, M4.compose(V3.set(p.x, p.y, p.z), Q4, S3.set(p.sx * k, p.sy * k, p.sz * k)));
    }
    glassMesh.instanceMatrix.needsUpdate = true; gAct = live;
  }
}

/* ───────────── ghế gãy ───────────── */
const _c = new THREE.Color();
function breakPart(p: CPart, P: THREE.Vector3, D: THREE.Vector3, power: number, collapse: boolean) {
  if (!p.alive || !grp || !chairMesh) return;
  p.alive = false; chairMesh.setMatrixAt(p.inst, ZERO); chairMesh.instanceMatrix.needsUpdate = true;
  const ctr = _w.set(p.cx, p.cy, p.cz).applyMatrix4(grp.matrixWorld);
  const base = _c.setHex(p.color), straw = p.k === 2;
  const planks = straw ? 4 : collapse ? 9 : 6, small = straw ? 16 : 9, sp = 2.5 + power * 1.8;
  for (let i = 0; i < planks + small; i++) {
    const isPlank = i < planks, k = rnd(0.75, 1.15);
    _w2.copy(ctr).addScaledVector(V3.set(rnd(-0.4, 0.4), rnd(-0.4, 0.4), rnd(-0.4, 0.4)), 1);
    const ox = _w2.x - P.x, oy = _w2.y - P.y, oz = _w2.z - P.z, ol = Math.hypot(ox, oy, oz) || 1, out = rnd(0.6, 2.4), f = rnd(0.5, 1.2) * sp;
    const col = C3.copy(base).multiplyScalar(k);
    if (straw) spawnWood(_w2.x, _w2.y, _w2.z, D.x * f + ox / ol * out + rnd(-1, 1), D.y * f + rnd(1, 3.2), D.z * f + oz / ol * out + rnd(-1, 1), isPlank ? rnd(0.35, 0.6) : rnd(0.05, 0.1), isPlank ? 0.035 : 0.035, isPlank ? 0.035 : rnd(0.05, 0.1), col);
    else if (isPlank) spawnWood(_w2.x, _w2.y, _w2.z, D.x * f + ox / ol * out + rnd(-1, 1), D.y * f + rnd(1.5, 4), D.z * f + oz / ol * out + rnd(-1, 1), rnd(0.3, 0.65), rnd(0.06, 0.12), rnd(0.1, 0.2), col);
    else spawnWood(_w2.x, _w2.y, _w2.z, D.x * f + ox / ol * out + rnd(-1.5, 1.5), D.y * f + rnd(1, 3.5), D.z * f + oz / ol * out + rnd(-1.5, 1.5), rnd(0.05, 0.1), rnd(0.05, 0.1), rnd(0.05, 0.1), col.multiplyScalar(1.15));
  }
}
function breakChair(ci: number, pi: number, P: THREE.Vector3, D: THREE.Vector3, power: number, vol: number) {
  const parts = chairs[ci]; if (!parts) return;
  const p = parts[pi]; if (!p || !p.alive) return;
  if (p.k === 0) { for (const q of parts) breakPart(q, P, D, power, true); }   // chân / lưng dưới gãy → cả chiếc ghế sập
  else breakPart(p, P, D, power, false);                                          // lưng trên gãy lìa · mặt ngồi cói tung rơm
  impact(P, "dust"); sfx.woodBreak(vol);
}

/* ───────────── kính vỡ ───────────── */
let stampN = 0;
const gh = (x: number, y: number, z: number) => { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return s - Math.floor(s); };
function shatter(hit: NDGlassCell, P: THREE.Vector3, D: THREE.Vector3, power: number, vol: number) {
  if (!grp || !glowRef) return;
  const pl = _lo.copy(P).applyMatrix4(inv), R = Math.min(2.6, 0.9 + 0.55 * power), stamp = ++stampN;
  const x0 = Math.floor((pl.x - R - 1) / GCS), x1 = Math.floor((pl.x + R + 1) / GCS), y0 = Math.floor((pl.y - R - 1) / GCS), y1 = Math.floor((pl.y + R + 1) / GCS), z0 = Math.floor((pl.z - R - 1) / GCS), z1 = Math.floor((pl.z + R + 1) / GCS);
  const gone: NDGlassCell[] = [];
  const take = (c: NDGlassCell) => { if (c.dead || c.stamp === stamp) return; c.stamp = stamp; if (c === hit || Math.hypot(c.x - pl.x, c.y - pl.y, c.z - pl.z) < R * (0.6 + 0.4 * gh(c.x, c.y, c.z))) gone.push(c); };
  take(hit);
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) { const l = GH.get(gkey(x, y, z)); if (l) for (const c of l) take(c); }
  let shards = 0; const cap = 90;
  for (const c of gone) {
    c.dead = true; glowRef.hide(c.it);
    const big = c.h > 0.3, n = big ? 3 : Math.random() < 0.55 ? 1 : 0;
    for (let i = 0; i < n && shards < cap; i++, shards++) {
      _w.set(c.x + rnd(-c.h, c.h), c.y + rnd(-c.h, c.h), c.z + rnd(-c.h, c.h)).applyMatrix4(grp.matrixWorld);
      const ox = _w.x - P.x, oy = _w.y - P.y, oz = _w.z - P.z, f = rnd(1, 4) * (0.7 + 0.3 * power), k = rnd(0.9, 1.25);
      spawnShard(_w.x, _w.y, _w.z, D.x * f + ox * rnd(1, 2.4) + rnd(-1.2, 1.2), D.y * f + oy * rnd(1, 2.4) + rnd(0, 1.6), D.z * f + oz * rnd(1, 2.4) + rnd(-1.2, 1.2), big ? rnd(0.22, 0.5) : rnd(0.12, 0.26), C3.setHex(c.color).multiplyScalar(k));
    }
  }
  impact(P, "spark"); sfx.glassBreak(vol);
}

/* ───────────── API cho combat.ts / net.ts ───────────── */
/** Đạn đã trúng `h` tại P bay theo D, sức `power` (1 = súng lục) → phá. Trả về sự kiện để gửi cho người chơi khác (xem replayBreak). */
export function breakHit(h: BreakHit, P: THREE.Vector3, D: THREE.Vector3, power: number): number[] | null {
  if (h.kind === "glass" && h.cell) { if (h.cell.dead) return null; shatter(h.cell, P, D, power, 1); return [0, r2(P.x), r2(P.y), r2(P.z), r2(D.x), r2(D.y), r2(D.z), r2(power), -1]; }
  if (h.kind === "wood" && h.chair !== undefined && h.part !== undefined) {
    breakChair(h.chair, h.part, P, D, power, 1);
    return [1, r2(P.x), r2(P.y), r2(P.z), r2(D.x), r2(D.y), r2(D.z), r2(power), h.chair * 8 + h.part];
  }
  return null;
}
const r2 = (v: number) => Math.round(v * 100) / 100;
const _P = new THREE.Vector3(), _D = new THREE.Vector3();
/** Người chơi khác bắn trúng ghế / kính: dựng lại ĐÚNG cú phá đó trên máy này (vol = độ to theo khoảng cách). */
export function replayBreak(ev: number[], vol = 1) {
  if (!grp || ev.length < 9) return;
  _P.set(ev[1], ev[2], ev[3]); _D.set(ev[4], ev[5], ev[6]);
  if (ev[0] === 1) { breakChair(Math.floor(ev[8] / 8), ev[8] % 8, _P, _D, ev[7], vol); return; }
  const pl = _lo.copy(_P).applyMatrix4(inv); let best: NDGlassCell | null = null, bd = 1.0;
  for (let x = Math.floor((pl.x - 1) / GCS); x <= Math.floor((pl.x + 1) / GCS); x++) for (let y = Math.floor((pl.y - 1) / GCS); y <= Math.floor((pl.y + 1) / GCS); y++) for (let z = Math.floor((pl.z - 1) / GCS); z <= Math.floor((pl.z + 1) / GCS); z++) {
    const l = GH.get(gkey(x, y, z)); if (l) for (const c of l) { if (c.dead) continue; const d = Math.hypot(c.x - pl.x, c.y - pl.y, c.z - pl.z); if (d < bd) { bd = d; best = c; } }
  }
  if (best) shatter(best, _P, _D, ev[7], vol);
}
