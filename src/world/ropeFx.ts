/**
 * Dây thừng bện để trói người vào gốc cây (cảnh xử bắn trong gameplay/tribunal.ts).
 *
 * Mỗi "băng" là MỘT sợi dây tròn (TubeGeometry) quấn nhiều vòng sát nhau quanh cả thân cây lẫn người bị trói,
 * đường quấn là bao lồi (convex hull) bo góc của tiết diện thân cây + tiết diện cơ thể nên dây luôn căng sát,
 * không lơ lửng như khung chữ nhật cũ. Có vân bện xoắn, nút thắt ở phía trước và hai đầu dây thừa rủ xuống.
 *
 * Hệ toạ độ cục bộ (đặt group này vào group đã xoay theo `yaw` của người bị trói):
 *   gốc = tâm thân cây (trên mặt đất), +z = hướng ra phía trước (về phía xạ thủ), +y = lên.
 * Chỉ dùng three, không phụ thuộc phần còn lại của game → xem thử riêng được.
 */
import * as THREE from "three";

export interface RopeSpec {
  /** độ cao (m, so với chân) của vòng dây ĐẦU TIÊN; các vòng sau chồng lên nhau */
  y: number;
  /** nửa bề ngang cơ thể tại vị trí này (m) — thân ≈ 0,22 · có tay ≈ 0,45 */
  bx: number;
  /** mặt trước cơ thể tính từ tâm cây (m) */
  zFront: number;
  /** số vòng quấn */
  turns?: number;
  /** nửa cạnh thân cây (m) — mặc định 0,45 */
  trunk?: number;
  /** bán kính sợi dây (m) */
  r?: number;
}

export interface RopeBand {
  g: THREE.Group;
  /** 0…1: dây quấn dần theo chiều dài */
  reveal(f: number): void;
  /** hiện nút thắt + đuôi dây (gọi khi quấn xong) */
  tie(): void;
}

/* ───────────── vật liệu: vân bện xoắn ───────────── */
let MAT: THREE.MeshStandardMaterial | null = null;
const STRAND = 0.075;   // một chu kỳ vân bện dài ~7,5 cm

function ropeMaterial(): THREE.MeshStandardMaterial {
  if (MAT) return MAT;
  const c = document.createElement("canvas"); c.width = 64; c.height = 32;
  const x = c.getContext("2d")!;
  x.fillStyle = "#b8955a"; x.fillRect(0, 0, 64, 32);
  x.lineCap = "butt";
  for (let k = -2; k < 4; k++) {   // sợi bện chéo: vệt tối + vệt sáng song song, lặp đều nên ghép liền mạch
    x.strokeStyle = "#6f5429"; x.lineWidth = 9; x.beginPath(); x.moveTo(k * 32, 32); x.lineTo(k * 32 + 32, 0); x.stroke();
    x.strokeStyle = "#dcc088"; x.lineWidth = 4; x.beginPath(); x.moveTo(k * 32 + 14, 32); x.lineTo(k * 32 + 46, 0); x.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  MAT = new THREE.MeshStandardMaterial({ map: t, roughness: 1, metalness: 0 });
  return MAT;
}

/* ───────────── đường quấn: đa giác lồi bo góc ───────────── */
type P2 = [number, number];

/** Bo tròn các đỉnh của đa giác lồi bằng cung tròn bán kính ~r, các cạnh thẳng được chia nhỏ ≤ `step`. */
function roundedPoly(poly: P2[], rs: number[], step = 0.1, arc = 7): P2[] {
  const n = poly.length, out: P2[] = [];
  const arcs = poly.map((V, i) => {
    const P = poly[(i + n - 1) % n], N = poly[(i + 1) % n];
    const a: P2 = [P[0] - V[0], P[1] - V[1]], b: P2 = [N[0] - V[0], N[1] - V[1]], la = Math.hypot(...a), lb = Math.hypot(...b);
    const d1: P2 = [a[0] / la, a[1] / la], d2: P2 = [b[0] / lb, b[1] / lb];
    const th = Math.acos(Math.max(-1, Math.min(1, d1[0] * d2[0] + d1[1] * d2[1])));   // góc trong tại đỉnh
    const t = Math.min(rs[i] / Math.tan(th / 2), la * 0.5, lb * 0.5), rr = t * Math.tan(th / 2);
    const A: P2 = [V[0] + d1[0] * t, V[1] + d1[1] * t], B: P2 = [V[0] + d2[0] * t, V[1] + d2[1] * t];
    const bis: P2 = [d1[0] + d2[0], d1[1] + d2[1]], lbis = Math.hypot(...bis) || 1, cd = rr / Math.sin(th / 2);
    const C: P2 = [V[0] + (bis[0] / lbis) * cd, V[1] + (bis[1] / lbis) * cd];
    const a0 = Math.atan2(A[1] - C[1], A[0] - C[0]); let da = Math.atan2(B[1] - C[1], B[0] - C[0]) - a0;
    while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
    const pts: P2[] = []; for (let k = 0; k <= arc; k++) { const q = a0 + (da * k) / arc; pts.push([C[0] + Math.cos(q) * rr, C[1] + Math.sin(q) * rr]); }
    return pts;
  });
  for (let i = 0; i < n; i++) {
    const cur = arcs[i], nxt = arcs[(i + 1) % n], A = cur[cur.length - 1], B = nxt[0];
    out.push(...cur);
    const L = Math.hypot(B[0] - A[0], B[1] - A[1]), m = Math.floor(L / step);
    for (let k = 1; k <= m; k++) out.push([A[0] + ((B[0] - A[0]) * k) / (m + 1), A[1] + ((B[1] - A[1]) * k) / (m + 1)]);
  }
  return out;
}

/** Vòng dây khép kín bắt đầu từ GIỮA mép trước (nơi sẽ thắt nút). */
function loopPath(s: Required<Pick<RopeSpec, "bx" | "zFront" | "trunk">> & { r: number }): P2[] {
  const T = s.trunk + s.r * 1.05, zf = s.zFront + s.r, bx = Math.max(0.1, s.bx + s.r), zt = s.trunk + s.r * 0.3;   // zt: mép trước thân cây
  const poly: P2[] = [[bx, zf], [T, zt], [T, -T], [-T, -T], [-T, zt], [-bx, zf]];
  const pts = roundedPoly(poly, [0.09, 0.07, 0.13, 0.13, 0.07, 0.09]);
  let k0 = 0, best = 1e9;   // bắt đầu từ điểm gần GIỮA mép trước nhất (nơi sẽ thắt nút)
  pts.forEach((p, i) => { if (Math.abs(p[1] - zf) < 1e-6 && Math.abs(p[0]) < best) { best = Math.abs(p[0]); k0 = i; } });
  return [...pts.slice(k0), ...pts.slice(0, k0)];
}

/* ───────────── dựng một băng dây ───────────── */
export function ropeBand(spec: RopeSpec): RopeBand {
  const r = spec.r ?? 0.027, turns = spec.turns ?? 2, trunk = spec.trunk ?? 0.45, mat = ropeMaterial();
  const base = loopPath({ bx: spec.bx, zFront: spec.zFront, trunk, r });
  const rise = r * 2 * 0.98;   // các vòng nằm sát nhau
  const pts: THREE.Vector3[] = [];
  let seed = Math.round(spec.y * 1000 + spec.bx * 77) | 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);   // nhiễu ổn định, không đổi giữa các lần chạy
  for (let t = 0; t < turns; t++) base.forEach((p, i) => {
    const f = (t * base.length + i) / (turns * base.length), j = rnd() * 0.004;
    pts.push(new THREE.Vector3(p[0] + j, spec.y + f * rise * turns + Math.sin(f * 40) * 0.003, p[1] + j));
  });
  const endY = spec.y + rise * turns;
  pts.push(new THREE.Vector3(base[0][0], endY, base[0][1]));   // khép lại đúng chỗ bắt đầu (nơi thắt nút)
  const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal");
  const radial = 7, segs = Math.max(120, pts.length * 3), geo = new THREE.TubeGeometry(curve, segs, r, radial, false);
  const len = curve.getLength(), uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (len / (STRAND * 2)));   // vân bện đều theo chiều dài, không bị giãn
  const g = new THREE.Group(), mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true; g.add(mesh);

  // nút thắt + đuôi dây (ẩn tới khi buộc xong)
  const knot = new THREE.Group(); knot.visible = false;
  const kp = pts[pts.length - 1], k0 = pts[0];
  const ball = (x: number, y: number, z: number, rad: number, sx = 1, sy = 1, sz = 1) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(rad, 10, 8), mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; return m;
  };
  knot.add(ball(kp.x, kp.y - r * 0.4, kp.z + r * 0.9, r * 1.9, 1.15, 0.95, 0.9), ball(k0.x + r * 1.4, k0.y + r * 0.4, k0.z + r * 1.1, r * 1.35), ball(kp.x - r * 1.6, kp.y - r * 0.2, kp.z + r * 1.3, r * 1.25));
  const tail = (dx: number, len2: number, sway: number) => {
    const c = new THREE.CatmullRomCurve3([
      new THREE.Vector3(kp.x + dx * 0.4, kp.y - r * 1.2, kp.z + r * 2.2),
      new THREE.Vector3(kp.x + dx, kp.y - len2 * 0.35, kp.z + r * 3.4 + sway * 0.4),
      new THREE.Vector3(kp.x + dx * 1.5 + sway * 0.3, kp.y - len2 * 0.7, kp.z + r * 4.2 + sway),
      new THREE.Vector3(kp.x + dx * 1.7 + sway * 0.6, kp.y - len2, kp.z + r * 4.4 + sway * 1.4),
    ]);
    const tg = new THREE.TubeGeometry(c, 14, r * 0.78, 6, false), tuv = tg.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < tuv.count; i++) tuv.setX(i, tuv.getX(i) * (c.getLength() / (STRAND * 2)));
    const m = new THREE.Mesh(tg, mat); m.castShadow = true;
    const tip = ball(kp.x + dx * 1.7 + sway * 0.6, kp.y - len2, kp.z + r * 4.4 + sway * 1.4, r * 0.95, 1, 1.5, 1); return [m, tip];   // đầu dây tước xơ
  };
  knot.add(...tail(0.02, 0.28, 0.015), ...tail(-0.035, 0.19, -0.01));
  g.add(knot);

  const idxCount = geo.index!.count, ring = radial * 6;
  const reveal = (f: number) => { const n = Math.max(0, Math.min(segs, Math.floor(f * segs))); geo.setDrawRange(0, n * ring > idxCount ? idxCount : n * ring); };
  reveal(0);
  return { g, reveal, tie: () => { knot.visible = true; } };
}
