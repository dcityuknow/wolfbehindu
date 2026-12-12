import * as THREE from "three";
import { scene, camera } from "./scene";
import { groundAt } from "./island";
import { treesNear, treeBoxGeom, type TreeRec, type TreeBox } from "./shootable";
import { leaves, chips, logsNear } from "./debris";
import { sfx } from "../audio";

/**
 * LỬA CHÁY CÂY (lựu đạn):
 *  • Nổ gần cây → cây bắt lửa. Lửa là khối voxel cam/đỏ/vàng bốc lên như đống lửa trại (1 InstancedMesh cho lửa + than hồng, 1 cho khói).
 *  • Cháy từ dưới lên: tán lá chuyển cam → đỏ sẫm → đen, co nhỏ rồi tan thành tro rơi xuống; thân sạm dần thành than.
 *  • Cháy lan: cây đang cháy (đủ lâu) châm sang cây có tán cách nhau ≲ 3 m (xác suất theo khoảng cách).
 *  • Cháy xong: phần thân phía trên gãy vụn, CHỈ CÒN GỐC CÂY ĐEN XÌ (thấp ~1–1,6 m) âm ỉ khói một lúc rồi tắt. Gốc giữ nguyên tới hết ván.
 *  • Khúc cây đã bị sóng nổ làm gãy (nằm đất) cũng bị đốt: lá cháy hết, thân sạm đen.
 */
const NF = 1800, NS = 520;
const cube = new THREE.BoxGeometry(1, 1, 1);
const fIM = new THREE.InstancedMesh(cube, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), NF);
const sMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false });
const sIM = new THREE.InstancedMesh(cube, sMat, NS);
for (const m of [fIM, sIM]) { m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false; m.count = m === fIM ? NF : NS; scene.add(m); }
const M4 = new THREE.Matrix4(), V3 = new THREE.Vector3(), S3 = new THREE.Vector3(), Q0 = new THREE.Quaternion(), CC = new THREE.Color();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
for (let i = 0; i < NF; i++) { fIM.setMatrixAt(i, ZERO); fIM.setColorAt(i, CC.setRGB(1, 1, 1)); }
for (let i = 0; i < NS; i++) { sIM.setMatrixAt(i, ZERO); sIM.setColorAt(i, CC.setRGB(1, 1, 1)); }

/** Hạt: kind 0 lửa · 1 than hồng (bay, rơi chậm) · 2 khói. */
interface Pt { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; s: number; kind: number; ph: number; on: boolean }
const mkP = (n: number): Pt[] => Array.from({ length: n }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, s: 0.3, kind: 0, ph: 0, on: false }));
const FP = mkP(NF), SP = mkP(NS);
let fi = 0, si = 0;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
/** Số "ngẫu nhiên" XÁC ĐỊNH theo (vị trí, k) — mọi máy cho cùng kết quả → PvP: lửa lan / cây cháy xong giống hệt nhau ở mọi máy (Math.random mỗi máy một khác → máy này cháy, máy kia không). */
const hsh = (a: number, b: number, k = 0) => { let h = Math.imul(Math.round(a * 10) | 0, 374761393) ^ Math.imul(Math.round(b * 10) | 0, 668265263) ^ Math.imul(k | 0, 2246822519); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function flame(x: number, y: number, z: number, s: number, up = 1) {
  const p = FP[fi], i = fi; fi = (fi + 1) % NF; void i;
  p.x = x; p.y = y; p.z = z; p.vx = rnd(-0.5, 0.5); p.vz = rnd(-0.5, 0.5); p.vy = rnd(1.5, 3.4) * up; p.max = p.life = rnd(0.45, 1.05); p.s = s; p.kind = 0; p.ph = rnd(0, 6.28); p.on = true;
}
function ember(x: number, y: number, z: number) {
  const p = FP[fi]; fi = (fi + 1) % NF;
  p.x = x; p.y = y; p.z = z; p.vx = rnd(-1.6, 1.6); p.vz = rnd(-1.6, 1.6); p.vy = rnd(1.5, 4.5); p.max = p.life = rnd(1.2, 2.6); p.s = rnd(0.07, 0.14); p.kind = 1; p.ph = rnd(0, 6.28); p.on = true;
}
function smoke(x: number, y: number, z: number, big = 1) {
  const p = SP[si]; si = (si + 1) % NS;
  p.x = x; p.y = y; p.z = z; p.vx = rnd(-0.3, 0.7); p.vz = rnd(-0.3, 0.5); p.vy = rnd(1.1, 2.0); p.max = p.life = rnd(2.4, 4.2); p.s = rnd(0.5, 0.9) * big; p.kind = 2; p.ph = rnd(0, 6.28); p.on = true;
}
const stops: [number, number, number][] = [[1, 0.72, 0.1], [1, 0.27, 0.01], [0.62, 0.04, 0.004], [0.12, 0.015, 0.008]];   // lõi vàng → cam → đỏ → đỏ sẫm (giá trị tuyến tính, hiển thị ra như lửa trại voxel)
function flameCol(u: number, out: THREE.Color) {
  const k = Math.min(0.999, Math.max(0, u)) * 3, i = Math.floor(k), f = k - i, a = stops[i], b = stops[i + 1];
  return out.setRGB(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f);
}
let wind = 0;
function updateParticles(dt: number, t: number) {
  wind = Math.sin(t * 0.3) * 0.5;
  let df = false, ds = false;
  for (let i = 0; i < NF; i++) {
    const p = FP[i]; if (!p.on) continue;
    p.life -= dt;
    if (p.life <= 0) { p.on = false; fIM.setMatrixAt(i, ZERO); df = true; continue; }
    const u = 1 - p.life / p.max;
    if (p.kind === 0) { p.vx += (Math.sin(t * 7 + p.ph) * 1.3 + wind) * dt; p.vz += Math.cos(t * 6 + p.ph) * 1.0 * dt; p.vy += 0.8 * dt; }
    else { p.vy -= 3.2 * dt; p.vx += (Math.sin(t * 3 + p.ph) * 1.2 + wind) * dt; if (p.vy < -1.6) p.vy = -1.6; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (p.kind === 1) { const gy = groundAt(p.x, p.z) + 0.04; if (p.y < gy) { p.y = gy; p.vx = p.vy = p.vz = 0; p.life = Math.min(p.life, 0.4); } }
    const sc = p.kind === 0 ? p.s * (1 - u * 0.85) : p.s * (1 - u * 0.7);
    fIM.setMatrixAt(i, M4.compose(V3.set(p.x, p.y, p.z), Q0, S3.set(sc, sc * (p.kind === 0 ? 1.25 : 1), sc)));
    if (p.kind === 0) fIM.setColorAt(i, flameCol(u, CC)); else fIM.setColorAt(i, CC.setRGB(1 - u * 0.5, 0.32 - u * 0.3, 0.02));
    df = true;
  }
  for (let i = 0; i < NS; i++) {
    const p = SP[i]; if (!p.on) continue;
    p.life -= dt;
    if (p.life <= 0) { p.on = false; sIM.setMatrixAt(i, ZERO); ds = true; continue; }
    const u = 1 - p.life / p.max;
    p.vx += wind * 0.8 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy *= 1 - 0.25 * dt;
    const sc = p.s * (0.8 + u * 2.6);
    sIM.setMatrixAt(i, M4.compose(V3.set(p.x, p.y, p.z), Q0, S3.set(sc, sc, sc)));
    const g = 0.03 + u * 0.1; sIM.setColorAt(i, CC.setRGB(g, g, g * 0.96));   // khói xám đậm (tuyến tính)
    ds = true;
  }
  if (df) { fIM.instanceMatrix.needsUpdate = true; if (fIM.instanceColor) fIM.instanceColor.needsUpdate = true; }
  if (ds) { sIM.instanceMatrix.needsUpdate = true; if (sIM.instanceColor) sIM.instanceColor.needsUpdate = true; }
}

/* ───────── cây cháy ───────── */
const G6 = [0, 0, 0, 0, 0, 0];
function applyBox(tb: TreeBox) {
  const m = tb.b.mesh; if (!m) return;
  treeBoxGeom(tb, G6);
  if (tb.gone) M4.copy(ZERO); else M4.compose(V3.set(G6[0], G6[1], G6[2]), Q0, S3.set(G6[3] * 2, G6[4] * 2, G6[5] * 2));
  m.setMatrixAt(tb.i, M4); m.instanceMatrix.addUpdateRange(tb.i * 16, 16); m.instanceMatrix.needsUpdate = true;
}
function tint(tb: TreeBox, r: number, g: number, b: number) {
  const m = tb.b.mesh; if (!m) return;
  m.setColorAt(tb.i, CC.setRGB(r, g, b)); if (m.instanceColor) { m.instanceColor.addUpdateRange(tb.i * 3, 3); m.instanceColor.needsUpdate = true; }
}
const col0 = (tb: TreeBox): [number, number, number] => { const o = tb.i * 9, d = tb.b.d; return [d[o + 6], d[o + 7], d[o + 8]]; };
const mix = (a: [number, number, number], b: [number, number, number], k: number): [number, number, number] => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const HOT: [number, number, number] = [0.9, 0.22, 0.02], EMB: [number, number, number] = [0.22, 0.04, 0.012], COAL: [number, number, number] = [0.011, 0.0085, 0.0075], WOODHOT: [number, number, number] = [0.36, 0.1, 0.03];

interface LeafB { b: TreeBox; at: number; dur: number; c: [number, number, number]; st: number }
interface WoodB { b: TreeBox; c: [number, number, number]; bot: number; top: number; at: number; st: number }
interface Burn {
  kind: 0 | 1; t?: TreeRec; g?: THREE.Group; im?: THREE.InstancedMesh;
  age: number; delay: number; I: number; leaf: LeafB[]; wood: WoodB[]; stumpY: number; tC: number; tEnd: number; collapsed: boolean;
  acc: number; accE: number; accS: number; spreadT: number; colT: number; act: LeafB[]; actT: number; started: boolean; spreadN?: number;
  loc?: number[]; green?: boolean[]; c0?: number[]; stage?: number;
}
const burns: Burn[] = [], active = new WeakSet<object>(), done = new WeakSet<object>();
const MAXB = 36;
export const burningCount = () => burns.length;

function base(kind: 0 | 1, delay: number): Burn {
  return { kind, age: -delay, delay, I: 0, leaf: [], wood: [], stumpY: 0, tC: 0, tEnd: 0, collapsed: false, acc: 0, accE: 0, accS: 0, spreadT: 0, colT: 0, act: [], actT: 0, started: false };
}
/** Cho cây bắt lửa (sau `delay` giây). Trả true nếu mới bắt đầu cháy. */
export function igniteTree(t: TreeRec, delay = 0): boolean {
  if (active.has(t) || done.has(t) || burns.length >= MAXB) return false;
  const b = base(0, delay); b.t = t;
  const hs = Math.max(1, t.top - t.y0);
  let maxEnd = 0, sk = 0; const sr = (a: number, b: number) => a + hsh(t.x, t.z, sk++) * (b - a);   // thời gian cháy của cây: theo vị trí cây, không theo Math.random
  for (const tb of t.boxes) {
    if (tb.gone) continue;
    const g = treeBoxGeom(tb, G6);
    if (tb.leaf) {
      const hf = clamp01((g[1] - t.y0) / hs), at = 0.5 + hf * 3.2 + sr(0, 1.3), dur = sr(3, 5.5);
      b.leaf.push({ b: tb, at, dur, c: col0(tb), st: 0 }); maxEnd = Math.max(maxEnd, at + dur);
    } else b.wood.push({ b: tb, c: col0(tb), bot: g[1] - g[4], top: g[1] + g[4], at: 0, st: 0 });
  }
  if (!b.leaf.length && !b.wood.length) return false;
  active.add(t); t.felled = true;                                                     // đang cháy: đạn/lựu đạn không làm gãy thân kiểu thường nữa
  b.stumpY = Math.min(t.y0 + sr(0.95, 1.65), Math.max(t.y0 + 0.5, t.top - 1));
  b.tC = b.leaf.length ? Math.max(5, maxEnd - 1.5) : 1.5;                             // lúc thân bắt đầu gãy vụn
  b.tEnd = b.tC + 7;
  burns.push(b); return true;
}
/** Đốt khúc cây đã gãy (nhóm khối do debris.breakTree dựng). */
export function igniteLog(g: THREE.Group, delay = 0): boolean {
  const im = g.children[0] as THREE.InstancedMesh | undefined;
  if (!im || !(im as any).isInstancedMesh || active.has(g) || done.has(g) || burns.length >= MAXB) return false;
  active.add(g);
  const b = base(1, delay); b.g = g; b.im = im; b.loc = []; b.green = []; b.c0 = []; b.stage = 0; b.tC = 2.5; b.tEnd = 8;
  for (let i = 0; i < im.count; i++) {
    im.getMatrixAt(i, M4); b.loc.push(M4.elements[12], M4.elements[13], M4.elements[14]);
    if (im.instanceColor) im.getColorAt(i, CC); else CC.setRGB(0.4, 0.3, 0.2);
    b.c0.push(CC.r, CC.g, CC.b); b.green.push(CC.g > CC.r * 1.12 && CC.g > CC.b * 1.2);
  }
  burns.push(b); return true;
}
/** Vụ nổ tại c: cây (và thân gãy) trong `R` mét tính từ hộp bao tán/thân bắt lửa. Gọi SAU blastTrees. */
export function igniteBlast(c: THREE.Vector3, R = 4) {
  for (const t of treesNear(c.x, c.z, R + 6)) {
    const dx = Math.max(t.min[0] - c.x, 0, c.x - t.max[0]), dy = Math.max(t.min[1] - c.y, 0, c.y - t.max[1]), dz = Math.max(t.min[2] - c.z, 0, c.z - t.max[2]), dd = Math.hypot(dx, dy, dz);
    if (dd > R) continue;
    const dl = dd * 0.08 + hsh(t.x, t.z, 991) * 0.4;
    igniteTree(t, dl);
    for (const g of logsNear(t.x, t.z, 1.6)) igniteLog(g, dl + 0.2);
  }
}

const radiusOf = (t: TreeRec) => Math.max(t.max[0] - t.min[0], t.max[2] - t.min[2]) / 2;
const P3 = new THREE.Vector3();
let crT = 0;

function emitTree(b: Burn, dt: number, dist: number) {
  const t = b.t!, lod = dist < 70 ? 1 : dist < 130 ? 0.4 : 0.15, I = b.I * lod;
  // danh sách khối lá đang bốc cháy (làm mới 0,15 s)
  if ((b.actT -= dt) <= 0) { b.actT = 0.15; b.act = b.leaf.filter((l) => l.st === 1); }
  b.acc += dt * I * (60 + Math.min(120, b.act.length * 9));
  while (b.acc >= 1) {
    b.acc -= 1;
    if (b.act.length) {                                                              // lửa bốc ra MẶT NGOÀI của khối lá đang cháy (bên trong khối thì bị che mất)
      const l = b.act[(Math.random() * b.act.length) | 0], g = treeBoxGeom(l.b, G6), sz = rnd(0.55, 1.1) * (0.75 + Math.min(1.2, Math.min(g[3], g[5]) * 0.2)), r = Math.random();
      if (r < 0.5) flame(g[0] + rnd(-1, 1) * g[3] * 0.9, g[1] + g[4] * 0.85, g[2] + rnd(-1, 1) * g[5] * 0.9, sz);
      else if (r < 0.75) flame(g[0] + (Math.random() < 0.5 ? -1 : 1) * g[3] * 1.02, g[1] + rnd(-0.6, 0.8) * g[4], g[2] + rnd(-1, 1) * g[5] * 0.9, sz);
      else flame(g[0] + rnd(-1, 1) * g[3] * 0.9, g[1] + rnd(-0.6, 0.8) * g[4], g[2] + (Math.random() < 0.5 ? -1 : 1) * g[5] * 1.02, sz);
    } else {
      const w = b.wood.filter((x) => !x.b.gone); if (!w.length) break;
      const x = w[(Math.random() * w.length) | 0], g = treeBoxGeom(x.b, G6), top = Math.min(g[1] + g[4], b.collapsed ? b.stumpY + 0.2 : 1e9), sd = Math.random() < 0.5 ? -1 : 1;
      flame(g[0] + (Math.random() < 0.5 ? sd * g[3] * 1.05 : rnd(-1, 1) * g[3]), Math.max(g[1] - g[4], t.y0) + rnd(0, 1) * Math.max(0.2, top - (g[1] - g[4])), g[2] + (Math.random() < 0.5 ? rnd(-1, 1) * g[5] : sd * g[5] * 1.05), rnd(0.45, 0.85) * (b.collapsed ? 0.75 : 1));
    }
  }
  b.accE += dt * I * 6; while (b.accE >= 1) { b.accE -= 1; const l = b.act.length ? b.act[(Math.random() * b.act.length) | 0] : null; if (l) { const g = treeBoxGeom(l.b, G6); ember(g[0] + rnd(-1, 1) * g[3], g[1] + g[4] * 0.9, g[2] + rnd(-1, 1) * g[5]); } else ember(t.x + rnd(-0.4, 0.4), (b.collapsed ? b.stumpY : t.y0 + 1.5) + 0.2, t.z + rnd(-0.4, 0.4)); }
  b.accS += dt * (b.age < b.tEnd ? 3.5 : 2.5) * Math.min(1, lod * 1.5); while (b.accS >= 1) { b.accS -= 1; const l = b.act.length ? b.act[(Math.random() * b.act.length) | 0] : null; if (l) { const g = treeBoxGeom(l.b, G6); smoke(g[0] + rnd(-1, 1) * g[3] * 0.6, g[1] + g[4], g[2] + rnd(-1, 1) * g[5] * 0.6); } else smoke(t.x + rnd(-0.3, 0.3), (b.collapsed ? b.stumpY : t.y0 + 2) + 0.3, t.z + rnd(-0.3, 0.3), 0.8); }
}

function updateTree(b: Burn, dt: number, dist: number) {
  const t = b.t!, a = b.age;
  b.I = a < b.tC + 3.5 ? clamp01(a / 1.8) : clamp01(1 - (a - b.tC - 3.5) / 3.5) * 0.45;            // ngọn lửa mạnh dần → dịu khi chỉ còn gốc
  if (b.I > 0.02 && a < b.tEnd) emitTree(b, dt, dist); else if (a < b.tEnd + 9) { b.accS += dt * 2.5; while (b.accS >= 1) { b.accS -= 1; smoke(t.x + rnd(-0.3, 0.3), b.stumpY + 0.35, t.z + rnd(-0.3, 0.3), 0.7); } if (Math.random() < dt * 2) ember(t.x + rnd(-0.3, 0.3), b.stumpY + 0.2, t.z + rnd(-0.3, 0.3)); }
  const recolor = (b.colT -= dt) <= 0; if (recolor) b.colT = 0.12;
  // tán lá
  for (const l of b.leaf) {
    if (l.st === 2) continue;
    const u = (a - l.at) / l.dur;
    if (u < 0) continue;
    if (l.st === 0) l.st = 1;
    if (u >= 1) {
      l.st = 2; l.b.gone = true; applyBox(l.b);
      const g = treeBoxGeom(l.b, G6); P3.set(G6[0], G6[1], G6[2]); void g;
      leaves(P3, 5, [0.09, 0.08, 0.07], Math.max(0.8, Math.min(3, G6[3] * 0.5))); for (let k = 0; k < 3; k++) ember(P3.x + rnd(-1, 1), P3.y, P3.z + rnd(-1, 1));
      continue;
    }
    if (recolor) {
      const c = u < 0.3 ? mix(l.c, HOT, u / 0.3) : u < 0.65 ? mix(HOT, EMB, (u - 0.3) / 0.35) : mix(EMB, COAL, (u - 0.65) / 0.35);
      tint(l.b, c[0], c[1], c[2]); l.b.dmg = l.b.cap * 0.85 * u; applyBox(l.b);
    }
  }
  // thân: sạm dần thành than
  if (recolor) {
    const k1 = clamp01((a - 0.5) / 2), k2 = clamp01((a - 2.5) / 3.5);
    for (const w of b.wood) if (!w.b.gone && w.st === 0) { const c = k2 > 0 ? mix(WOODHOT, COAL, k2) : mix(w.c, WOODHOT, k1); tint(w.b, c[0], c[1], c[2]); }
  }
  // thân gãy vụn: chỉ còn gốc
  if (a >= b.tC && !b.collapsed) {
    b.collapsed = true;
    for (const w of b.wood) {
      if (w.b.gone) continue;
      if (w.bot >= b.stumpY - 1e-3) { w.st = 1; w.at = b.tC + (1 - clamp01((w.bot - t.y0) / Math.max(1, t.top - t.y0))) * 1.8; }
      else if (w.top > b.stumpY) { w.b.cut = b.stumpY; applyBox(w.b); }
    }
    if (t.trunk) t.trunk[3] = b.stumpY;
    if (t.canopy) { t.canopy[2] = 0; t.canopy[3] = 0; t.canopy[5] = b.stumpY; t.canopy[4] = b.stumpY; }
    P3.set(t.x, b.stumpY, t.z); chips(P3, 14, [0.05, 0.04, 0.035], new THREE.Vector3(0, 1, 0), 3.5);
  }
  for (const w of b.wood) if (w.st === 1 && a >= w.at && !w.b.gone) {
    w.b.gone = true; applyBox(w.b); const g = treeBoxGeom(w.b, G6); void g;
    P3.set(G6[0], G6[1], G6[2]); chips(P3, 5, [0.05, 0.04, 0.035], new THREE.Vector3(0, 1, 0), 3); for (let k = 0; k < 3; k++) ember(P3.x + rnd(-0.4, 0.4), P3.y, P3.z + rnd(-0.4, 0.4));
  }
  // cháy lan
  if (a > 2.5 && a < b.tC + 3.5 && (b.spreadT -= dt) <= 0) {
    b.spreadT = 0.4; b.spreadN = (b.spreadN ?? 0) + 1; const r = radiusOf(t);
    for (const o of treesNear(t.x, t.z, r + 9)) {
      if (o === t || active.has(o) || done.has(o)) continue;
      const gap = Math.hypot(o.x - t.x, o.z - t.z) - r - radiusOf(o);
      if (gap < 3.2 && hsh(o.x + t.z, o.z + t.x, b.spreadN ?? 0) < 0.5 * (1 - Math.max(0, gap) / 3.4)) igniteTree(o, 0.2 + hsh(o.x, o.z, 555) * 0.6);   // cháy lan: xác định theo cặp cây + lần thử thứ n (mọi máy giống nhau)
    }
  }
}

const LP = new THREE.Vector3();
function updateLog(b: Burn, dt: number, dist: number) {
  const g = b.g!, im = b.im!, a = b.age;
  if (!g.parent) { b.age = 1e9; return; }
  b.I = a < b.tEnd - 2 ? clamp01(a / 1.2) : clamp01((b.tEnd - a) / 2);
  const lod = dist < 70 ? 1 : dist < 130 ? 0.4 : 0.15, n = im.count;
  const pickPt = (): THREE.Vector3 | null => { const i = (Math.random() * n) | 0; LP.set(b.loc![i * 3], b.loc![i * 3 + 1], b.loc![i * 3 + 2]); return g.localToWorld(LP); };
  if (b.I > 0.02) {
    b.acc += dt * b.I * lod * 38; while (b.acc >= 1) { b.acc -= 1; const p = pickPt()!; flame(p.x, p.y, p.z, rnd(0.35, 0.7)); }
    b.accE += dt * b.I * lod * 4; while (b.accE >= 1) { b.accE -= 1; const p = pickPt()!; ember(p.x, p.y, p.z); }
  }
  b.accS += dt * 5 * Math.min(1, lod * 1.5); while (b.accS >= 1) { b.accS -= 1; const p = pickPt()!; smoke(p.x, p.y + 0.4, p.z, 0.9); }
  const st = a >= b.tEnd ? 2 : a >= b.tC ? 1 : 0;
  if (st > (b.stage ?? 0)) {
    b.stage = st;
    for (let i = 0; i < n; i++) {
      const c0: [number, number, number] = [b.c0![i * 3], b.c0![i * 3 + 1], b.c0![i * 3 + 2]];
      if (st === 2 && b.green![i]) { im.getMatrixAt(i, M4); im.setMatrixAt(i, M4.copy(ZERO)); continue; }                                   // lá cháy sạch
      const c = st === 1 ? (b.green![i] ? HOT : mix(c0, WOODHOT, 0.8)) : COAL;
      im.setColorAt(i, CC.setRGB(c[0], c[1], c[2]));
    }
    im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
    if (st === 2) { P3.copy(g.position); leaves(P3.setY(P3.y + 1), 10, [0.09, 0.08, 0.07], 3); }
  }
}

/* ───────── đèn lửa (3 đèn dùng chung, gán cho các cây cháy gần camera nhất) ───────── */
const lights = Array.from({ length: 3 }, () => { const l = new THREE.PointLight(0xff7a22, 0, 24, 2); l.castShadow = false; scene.add(l); return l; });

let igniteSnd = 0;
export function updateFire(dt: number) {
  if (dt > 0.1) dt = 0.1;
  const tn = performance.now() / 1000;
  const cp = camera.position;
  let near: { b: Burn; d: number }[] = [];
  for (let i = burns.length - 1; i >= 0; i--) {
    const b = burns[i];
    b.age += dt;
    if (b.age < 0) continue;
    const key = (b.t ?? b.g)!;
    let x: number, y: number, z: number;
    if (b.t) { x = b.t.x; y = b.t.y0 + 2; z = b.t.z; } else { x = b.g!.position.x; y = b.g!.position.y + 1; z = b.g!.position.z; }
    const dist = Math.hypot(x - cp.x, z - cp.z);
    if (!b.started) { b.started = true; if (dist < 90 && tn - igniteSnd > 0.15) { igniteSnd = tn; sfx.ignite(dist); } }
    if (b.kind === 0) updateTree(b, dt, dist); else updateLog(b, dt, dist);
    if (b.I > 0.2 && b.age < b.tEnd) near.push({ b, d: Math.hypot(x - cp.x, y - cp.y, z - cp.z) });
    if (b.age > b.tEnd + 12) { burns.splice(i, 1); active.delete(key); done.add(key); }
  }
  near.sort((p, q) => p.d - q.d); near = near.slice(0, 3);
  for (let i = 0; i < 3; i++) {
    const l = lights[i], n = near[i];
    if (!n) { l.intensity = 0; continue; }
    const b = n.b, t = b.t, flick = 0.8 + 0.2 * Math.sin(tn * 17 + i * 3) + 0.1 * Math.sin(tn * 41 + i);
    if (t) l.position.set(t.x, t.y0 + (t.top - t.y0) * (b.collapsed ? 0.1 : 0.45), t.z); else l.position.copy(b.g!.position).setY(b.g!.position.y + 1);
    l.intensity = 30 * b.I * flick;
  }
  // tiếng lửa tí tách (gần mới nghe)
  if ((crT -= dt) <= 0 && near.length) { crT = rnd(0.07, 0.25); const n = near[0]; if (n.d < 50) sfx.crackle(n.b.I * (1 - n.d / 50)); }
  updateParticles(dt, tn);
}
