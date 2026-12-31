import * as THREE from "three";
import { scene, camera } from "./scene";
import { groundAt } from "./island";
import { treesNear, treeBoxGeom, type TreeRec, type TreeBox } from "./shootable";
import { boxMatrix } from "./voxel";
import { leaves, chips, logsNear } from "./debris";
import { sfx } from "../audio";
import { makeFlamePool, glowTex } from "./flameFx";
import { puff } from "./puffs";

/**
 * LỬA CHÁY CÂY (lựu đạn):
 *  • Nổ gần cây → cây bắt lửa. Lửa là LƯỠI LỬA 3D đung đưa y như lửa trại (flameFx.ts) + quầng sáng ấm; than hồng và khói là khối voxel.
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

/** Hạt: kind 1 than hồng (bay, rơi chậm) · 2 khói. */
interface Pt { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; s: number; kind: number; ph: number; on: boolean }
const mkP = (n: number): Pt[] => Array.from({ length: n }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, s: 0.3, kind: 0, ph: 0, on: false }));
const FP = mkP(NF), SP = mkP(NS);
let fi = 0, si = 0;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
/** Số "ngẫu nhiên" XÁC ĐỊNH theo (vị trí, k) — mọi máy cho cùng kết quả → PvP: lửa lan / cây cháy xong giống hệt nhau ở mọi máy (Math.random mỗi máy một khác → máy này cháy, máy kia không). */
const hsh = (a: number, b: number, k = 0) => { let h = Math.imul(Math.round(a * 10) | 0, 374761393) ^ Math.imul(Math.round(b * 10) | 0, 668265263) ^ Math.imul(k | 0, 2246822519); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function ember(x: number, y: number, z: number) {
  const p = FP[fi]; fi = (fi + 1) % NF;
  p.x = x; p.y = y; p.z = z; p.vx = rnd(-1.6, 1.6); p.vz = rnd(-1.6, 1.6); p.vy = rnd(1.5, 4.5); p.max = p.life = rnd(1.2, 2.6); p.s = rnd(0.07, 0.14); p.kind = 1; p.ph = rnd(0, 6.28); p.on = true;
}
function smoke(x: number, y: number, z: number, big = 1) {
  puff({ x, y, z, vx: rnd(-0.3, 0.7), vz: rnd(-0.3, 0.5), vy: rnd(1.1, 2.0), drag: 0.25, rise: 0, s0: rnd(0.7, 1.1) * big, s1: rnd(2.4, 3.6) * big, life: rnd(2.4, 4.2), a: 0.5, col: 0x45413d });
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
    p.vy -= 3.2 * dt; p.vx += (Math.sin(t * 3 + p.ph) * 1.2 + wind) * dt; if (p.vy < -1.6) p.vy = -1.6;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (p.kind === 1) { const gy = groundAt(p.x, p.z) + 0.04; if (p.y < gy) { p.y = gy; p.vx = p.vy = p.vz = 0; p.life = Math.min(p.life, 0.4); } }
    const sc = p.s * (1 - u * 0.7);
    fIM.setMatrixAt(i, M4.compose(V3.set(p.x, p.y, p.z), Q0, S3.set(sc, sc, sc)));
    fIM.setColorAt(i, CC.setRGB(1 - u * 0.5, 0.32 - u * 0.3, 0.02));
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
  if (tb.gone) M4.copy(ZERO); else boxMatrix(tb.b, tb.i, G6, M4);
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
  accE: number; accS: number; spreadT: number; colT: number; act: LeafB[]; actT: number; started: boolean; spreadN?: number;
  loc?: number[]; green?: boolean[]; c0?: number[]; stage?: number;
}
const burns: Burn[] = [], active = new WeakSet<object>(), done = new WeakSet<object>();
const MAXB = 36;
export const burningCount = () => burns.length;

function base(kind: 0 | 1, delay: number): Burn {
  return { kind, age: -delay, delay, I: 0, leaf: [], wood: [], stumpY: 0, tC: 0, tEnd: 0, collapsed: false, accE: 0, accS: 0, spreadT: 0, colT: 0, act: [], actT: 0, started: false };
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

/* ───────── lưỡi lửa kiểu lửa trại + quầng sáng ───────── */
const SMALL = typeof navigator !== "undefined" && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
const flames = makeFlamePool(SMALL ? 320 : 760);
scene.add(flames.mesh);
const halos = Array.from({ length: SMALL ? 6 : 12 }, () => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xff8a2a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  s.visible = false; s.renderOrder = 3; scene.add(s); return s;
});
const frac = (x: number) => x - Math.floor(x);
/** Số cố định 0..1 theo k: mỗi lưỡi lửa giữ nguyên chỗ, cỡ và pha giữa các khung (không nhảy lung tung). */
const fix = (k: number) => frac(Math.sin(k * 12.9898) * 43758.5453);

/** Đống lửa nhỏ quanh một điểm: 1 lưỡi cao ở giữa + vòng lưỡi thấp hơi chụm, giống đống lửa trại. */
function bonfire(x: number, y: number, z: number, r: number, h: number, I: number, seed: number) {
  flames.push(x, y, z, h * I, r * 1.5 * I, seed, 1);
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047 + seed, c = Math.cos(a), s = Math.sin(a);
    flames.push(x + c * r, y, z + s * r, h * (0.45 + 0.3 * fix(seed + i)) * I, r * 0.95 * I, seed + i * 1.7, 0.9, -c * 0.18, -s * 0.18);
  }
}

function drawTree(b: Burn, dist: number) {
  const t = b.t!, I = b.I, seed = frac(t.x * 0.137 + t.z * 0.291) * 40;
  if (I <= 0.02 || b.age >= b.tEnd) return;
  if (b.collapsed) { bonfire(t.x, b.stumpY - 0.1, t.z, 0.42, 1.9, Math.min(1, I * 2), seed); return; }
  bonfire(t.x, t.y0, t.z, 0.6, 2.1, I, seed);                                       // đống lửa dưới gốc
  const budget = dist < 70 ? (SMALL ? 45 : 90) : dist < 130 ? 30 : 12, m = b.act.length;
  if (!m) return;
  const per = Math.max(1, Math.min(5, Math.floor(budget / m))), step = Math.max(1, Math.ceil(m / budget));
  for (let j = 0; j < m; j += step) {
    const l = b.act[j]; if (l.st !== 1) continue;
    const u = (b.age - l.at) / l.dur, k = I * clamp01(u * 5) * clamp01((1 - u) * 4);      // bùng lên → lụi dần trước khi lá thành tro
    if (k <= 0.03) continue;
    const g = treeBoxGeom(l.b, G6), big = Math.max(0.55, Math.min(1.5, Math.max(g[3], g[5]) * 0.75)) * (step > 1 ? 1.35 : 1);
    for (let n = 0; n < per; n++) {
      const id = l.b.i * 7 + n * 3 + seed, side = n === 0 ? 0 : (n + l.b.i) % 4;
      const ox = n === 0 ? (fix(id) - 0.5) * 0.6 : side < 2 ? (side ? 1 : -1) : fix(id + 1) * 1.8 - 0.9;
      const oz = n === 0 ? (fix(id + 2) - 0.5) * 0.6 : side >= 2 ? (side === 3 ? 1 : -1) : fix(id + 3) * 1.8 - 0.9;
      const oy = n === 0 ? 0.7 : fix(id + 4) * 1.3 - 0.75, sz = big * k * (n === 0 ? 1.15 : 0.7 + 0.3 * fix(id + 5));
      flames.push(g[0] + ox * g[3], g[1] + oy * g[4], g[2] + oz * g[5], 1.9 * sz, 0.85 * sz, id, 0.72, ox * 0.14, oz * 0.14);
    }
  }
}

function drawLog(b: Burn, dist: number) {
  const g = b.g!, n = b.im!.count, I = b.I;
  if (I <= 0.02 || !g.parent) return;
  const count = Math.min(n, dist < 70 ? 22 : 8), step = n / count;
  for (let j = 0; j < count; j++) {
    const i = Math.floor(j * step);
    g.localToWorld(LP.set(b.loc![i * 3], b.loc![i * 3 + 1], b.loc![i * 3 + 2]));
    const sz = (0.55 + 0.45 * fix(i + 3)) * I;
    flames.push(LP.x, LP.y, LP.z, 1.3 * sz, 0.6 * sz, i * 1.7, 0.95);
  }
}

/** Vẽ lại lửa mỗi khung: cây gần camera được cấp lưỡi lửa trước. */
function drawFlames(list: { b: Burn; d: number }[], tn: number) {
  flames.begin();
  for (const { b, d } of list) if (b.kind === 0) drawTree(b, d); else drawLog(b, d);
  flames.end();
  halos.forEach((h, i) => {
    const e = list[i]; if (!(h.visible = !!e && e.b.I > 0.05)) return;
    const b = e.b, t = b.t, flick = 0.85 + 0.15 * Math.sin(tn * 9.1 + i * 2.3) * Math.sin(tn * 4.3 + i);
    if (t) h.position.set(t.x, b.collapsed ? b.stumpY + 0.7 : t.y0 + (t.top - t.y0) * 0.5, t.z); else h.position.copy(b.g!.position).setY(b.g!.position.y + 0.8);
    h.material.opacity = 0.42 * b.I * flick;
    h.scale.setScalar((t && !b.collapsed ? Math.min(9, 3 + (t.top - t.y0) * 0.6) : 2.8) * (0.94 + 0.08 * flick));
  });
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
    if (b.I > 0.02 && b.age < b.tEnd) near.push({ b, d: Math.hypot(x - cp.x, y - cp.y, z - cp.z) });
    if (b.age > b.tEnd + 12) { burns.splice(i, 1); active.delete(key); done.add(key); }
  }
  near.sort((p, q) => p.d - q.d);
  drawFlames(near, tn);
  near = near.filter((e) => e.b.I > 0.2).slice(0, 3);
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
