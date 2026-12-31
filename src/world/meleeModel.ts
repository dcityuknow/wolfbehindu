import * as THREE from "three";
import { PAL } from "../profile/meleeShapes";

const V = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
const cache = new Map<string, THREE.Texture>();
function tex(key: string, draw: (c: CanvasRenderingContext2D, r: () => number) => void, srgb = true) {
  let t = cache.get(key);
  if (!t) {
    const cv = document.createElement("canvas"); cv.width = cv.height = 512;
    let seed = 7; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    draw(cv.getContext("2d")!, r); t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; cache.set(key, t);
  }
  return t;
}
/** môi trường phản chiếu cho kim loại (không cần renderer) */
function env() {
  const t = tex("env", (c) => {
    const g = c.createLinearGradient(0, 0, 0, 512); [[0, "#ffffff"], [0.45, "#c3cad6"], [0.52, "#77706a"], [1, "#b3a796"]].forEach(([s, v]) => g.addColorStop(s as number, v as string));
    c.fillStyle = g; c.fillRect(0, 0, 512, 512); c.fillStyle = "#fff";
    for (const x of [40, 210, 380]) c.fillRect(x, 60, 36, 190);   // dải đèn → vệt sáng chạy trên lưỡi
  });
  t.mapping = THREE.EquirectangularReflectionMapping; return t;
}
/** thép: vân xước (mẫu chẵn) hoặc vân Damascus gợn sóng (mẫu lẻ) */
const steel = (damascus: boolean) => tex("steel" + damascus, (c, r) => {
  c.fillStyle = "#e4e4e4"; c.fillRect(0, 0, 512, 512);
  if (damascus) for (let i = -10; i < 70; i++) {
    c.strokeStyle = i % 2 ? "#8c8c8c" : "#ffffff"; c.lineWidth = 2 + r() * 4; c.beginPath();
    const ph = r() * 6; for (let x = 0; x <= 512; x += 8) c.lineTo(x, i * 9 + Math.sin(x / 31 + ph) * 11 + Math.sin(x / 11 + i) * 4); c.stroke();
  }
  for (let i = 0; i < 1400; i++) { c.fillStyle = r() < 0.5 ? "#0000001c" : "#ffffff45"; c.fillRect(r() * 512, r() * 512, 20 + r() * 90, 1); }
});
/** kim loại chạm khắc hoa văn cuộn */
const engrave = () => tex("engrave", (c, r) => {
  c.fillStyle = "#bbb"; c.fillRect(0, 0, 512, 512); c.lineWidth = 5;
  for (let i = 0; i < 150; i++) {
    const x = r() * 512, y = r() * 512, d = r() < 0.5 ? 1 : -1;
    for (const [col, o] of [["#444", 0], ["#fff", 4]] as const) { c.strokeStyle = col; c.beginPath(); for (let a = 0; a < 9; a += 0.3) c.lineTo(x + o + Math.cos(a * d) * a * 4, y + o + Math.sin(a * d) * a * 4); c.stroke(); }
  }
});
const wrap = () => tex("wrap", (c, r) => {
  c.fillStyle = "#999"; c.fillRect(0, 0, 512, 512);
  for (let i = -512; i < 1024; i += 64) for (const d of [1, -1]) { c.strokeStyle = "#333"; c.lineWidth = 12; c.beginPath(); c.moveTo(i, 0); c.lineTo(i + d * 512, 512); c.stroke(); }
  for (let i = 0; i < 2500; i++) { c.fillStyle = r() < 0.5 ? "#0004" : "#fff3"; c.fillRect(r() * 512, r() * 512, 3, 3); }
});
const mat = (color: number, map: THREE.Texture | null, metal = 1, rough = 0.3) =>
  new THREE.MeshStandardMaterial({ color, map, bumpMap: map, bumpScale: 0.6, metalness: metal, roughness: rough, envMap: env(), envMapIntensity: 1.5 });

/** Lưỡi: chạy theo đường sống `path`, bề rộng 2 phía theo `w(t)`; tiết diện kim cương có rãnh máu, 6 mặt vát sắc cạnh. */
function blade(path: number[][], w: (t: number) => [number, number], thick: number, m: THREE.Material, fuller: boolean) {
  const c = new THREE.SplineCurve(path.map(([x, y]) => new THREE.Vector2(x, y))), N = 64, rings: THREE.Vector3[][] = [], pos: number[] = [], uv: number[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, p = c.getPointAt(t), d = c.getTangentAt(t), nx = d.y, ny = -d.x, [a, b] = w(t), z = thick * (1 - t * 0.6), f = fuller && t < 0.72 ? 0.35 : 1;
    const q = (s: number, h: number) => V(p.x + nx * s, p.y + ny * s, h);
    rings.push([q(a, 0), q(a * 0.55, z), q(0, z * f), q(-b * 0.55, z), q(-b, 0), q(-b * 0.55, -z), q(0, -z * f), q(a * 0.55, -z)]);
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < 8; j++) {
    const k = (j + 1) % 8, quad = [[i, j], [i, k], [i + 1, j], [i, k], [i + 1, k], [i + 1, j]];
    for (const [r, s] of quad) { const v = rings[r][s]; pos.push(v.x, v.y, v.z); uv.push(v.x * 3, v.y * 1.6); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  return new THREE.Mesh(g, m);
}
/** sừng / càng thuôn nhọn theo đường cong */
function horn(pts: number[][], r: number, m: THREE.Material) {
  const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => V(x, y))), g = new THREE.TubeGeometry(c, 32, r, 10), p = g.attributes.position, q = V(0, 0);
  for (let i = 0; i < p.count; i++) { const t = Math.floor(i / 11) / 32, o = c.getPointAt(t); q.fromBufferAttribute(p, i).sub(o).multiplyScalar(1 - 0.93 * t).add(o); p.setXYZ(i, q.x, q.y, q.z); }
  g.computeVertexNormals(); return new THREE.Mesh(g, m);
}
const lathe = (prof: number[][], m: THREE.Material) => new THREE.Mesh(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 20), m);
const GUARD = [
  [[0, 0], [0.09, -0.005], [0.17, 0.025]], [[0, 0], [0.11, -0.025], [0.17, 0.05], [0.13, 0.12]],
  [[0, 0], [0.08, 0.04], [0.19, -0.03], [0.22, -0.1]], [[0, -0.02], [0.13, 0], [0.11, 0.1], [0.17, 0.18]],
];

export function buildMelee(t: number, k = 0): THREE.Group {
  const [sc, gc, jc, lc] = PAL[(k + t * 3) % 8], g = new THREE.Group(), v = k % 4;
  const S = mat(sc, steel(k % 2 === 1), 1, 0.24), G = mat(gc, engrave(), 1, 0.34), L = mat(lc, wrap(), 0.1, 0.8);
  const J = mat(jc, null, 0.3, 0.08); J.emissive.set(jc); J.emissiveIntensity = k >= 6 ? 0.5 : 0.15;
  const long = t === 2 || t === 4, gy = long ? 1.1 : 0.11, tip = (x: number, at = 0.82) => (x < at ? 1 : Math.max(0.02, (1 - x) / (1 - at)));
  const sym = (f: (x: number) => number) => (x: number): [number, number] => [f(x), f(x)];
  const wave = (x: number) => (v === 2 ? Math.sin(x * 34) * 0.012 : 0);

  if (t === 0) {
    const half = [0.052, 0.058, 0.056, 0.078][v], len = [0.92, 0.96, 0.98, 1.05][v];
    g.add(blade([[0, gy], [0, gy + len]], sym((x) => (half * (v === 1 ? 0.8 + 0.6 * Math.sin(x * 2.6) * x : 1 - x * 0.2) + wave(x)) * tip(x)), 0.013, S, v !== 2));
  } else if (t === 1) {
    const bend = [0.09, 0.17, 0.05, 0.13][v];
    g.add(blade([[0, gy], [bend * 0.2, 0.55], [bend, 0.98 + v * 0.03]], (x) => [(0.042 + [0.045, 0.012, 0.07, 0.035][v] * x * x) * tip(x, 0.86) + wave(x), 0.032 * tip(x, 0.7)], 0.012, S, true));
  } else if (t === 2) {
    const reach = [0.72, 0.85, 0.66, 0.8][v];
    g.add(blade([[0, 1.16], [reach * 0.4, 1.3], [reach * 0.8, 1.13], [reach, 0.76 - v * 0.03]], (x) => [0.035 * tip(x, 0.6), (0.11 - x * 0.04 + (v === 3 ? Math.max(0, Math.sin(x * 22)) * 0.035 : 0)) * tip(x, 0.65)], 0.014, S, true));
    if (k >= 4) g.add(blade([[0, 1.14], [-0.25, 1.2], [-0.4, 0.96]], (x) => [0.05 * tip(x, 0.5), 0.02 * tip(x, 0.5)], 0.01, S, false));
    g.add(horn([[0, 1.12], [-0.12, 1.2], [-0.16, 1.34]], 0.035, G));
  } else if (t === 3) {
    g.add(blade([[0, gy], [[0, 0.012, 0.035, -0.008][v], 0.33], [[0, 0.02, 0.13, -0.02][v], 0.53]], sym((x) => (0.042 + (v === 0 ? Math.sin(x * 3) * 0.018 : 0) + (v === 1 ? Math.sin(x * 26) * 0.01 : 0)) * tip(x, 0.55)), 0.011, S, v !== 1));
  } else {
    const len = [0.45, 0.58, 0.5, 0.55][v];
    g.add(blade([[0, gy], [0, gy + len]], sym((x) => (v === 1 ? 0.04 : 0.03 + 0.05 * Math.sin(Math.min(1, x * 1.6) * Math.PI)) * tip(x, 0.6)), 0.016, S, true));
    if (v >= 2) for (const s of v === 2 ? [1, -1] : [1]) g.add(horn([[0, 1.15], [s * 0.17, 1.2], [s * 0.2, 1.33], [s * 0.15, 1.5]], 0.03, v === 2 ? S : G));
    if (v === 3) g.add(blade([[0, 1.28], [-0.17, 1.3], [-0.22, 1.46]], sym((x) => 0.045 * tip(x, 0.4)), 0.01, S, false));
  }
  // cán + chuôi quấn da
  const bot = long ? -0.4 : -0.18;
  g.add(lathe([[0.019, bot], [0.022, gy]], long ? mat(lc, wrap(), 0.4, 0.55) : L));
  if (long) g.add(lathe([[0.027, -0.12], [0.027, 0.18]], L));
  for (const y of long ? [-0.14, 0.18, 0.62, gy - 0.1] : [bot + 0.01, -0.035, gy - 0.05]) g.add(lathe([[0.02, y], [0.031, y + 0.008], [0.026, y + 0.018], [0.031, y + 0.028], [0.02, y + 0.036]], G));
  // chắn tay + bọc chân lưỡi + ngọc
  if (t !== 2) for (const s of [1, -1]) g.add(horn(GUARD[(k + t) % 4].map(([x, y]) => [s * x * (long ? 0.7 : t === 3 ? 0.55 : 1), gy + y * (t === 3 ? 0.55 : 1)]), 0.03, G));
  const collar = lathe([[0.022, gy - 0.05], [0.058, gy - 0.012], [0.05, gy + 0.03], [0.034, gy + 0.085], [0.001, gy + 0.12]], G); collar.scale.z = 0.55; g.add(collar);
  for (const [r, y, z] of [[0.026, gy, 0.034], [0.026, gy, -0.034], [0.022, bot - 0.065, 0]]) { const j = new THREE.Mesh(new THREE.OctahedronGeometry(r, 1), J); j.position.set(0, y, z); g.add(j); }
  g.add(long ? lathe([[0.001, bot - 0.17], [0.026, bot - 0.02], [0.02, bot]], G) : lathe([[0.001, bot - 0.045], [0.034, bot - 0.035], [0.042, bot - 0.012], [0.024, bot]], G));
  return g;
}
