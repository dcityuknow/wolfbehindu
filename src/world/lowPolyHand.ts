import * as THREE from "three";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * BÀN TAY ĐA GIÁC (low-poly) — port từ mô hình "handvipok.html".
 * Mặt cắt bát giác vát cạnh cho từng đốt ngón, lòng bàn tay điêu khắc 5 tầng (mô cái, mô út, hõm lòng bàn tay, gờ khớp ngón), ngón cái 2 đốt,
 * khối khớp tối màu nằm giữa hai đốt. Dùng flatShading để thấy từng mặt đa giác.
 *
 * HỆ TRỤC CHUẨN (bàn tay PHẢI, đơn vị mô hình, gốc = cổ tay):
 *   +y = hướng ngón tay (khớp gốc ngón ở y ≈ 1.9, đầu ngón giữa ở y ≈ 3.9)
 *   +z = phía LÒNG bàn tay (ngón co về +z)  ·  −z = mu bàn tay
 *   +x = phía ngón cái (ngón trỏ ở +x, ngón út ở −x)
 * Nơi dùng (soldier.ts, camera.ts) bọc `root` trong một nhóm xoay/co giãn để khớp hệ trục của chúng (bàn tay trái = lật gương).
 * Mô hình dựng sẵn hình học MỘT lần (cache) và dùng chung cho mọi bàn tay → 22 bàn tay lính + tay góc nhìn thứ nhất không tốn thêm bộ nhớ.
 */

export interface HandMats { palm: THREE.Material; finger: THREE.Material; joint: THREE.Material; ring: THREE.Material }
/** Một đốt ngón: `pivot` (nhóm xoay theo độ co), `len` = chiều dài đốt (trục +y), `rx` / `rz` = nửa bề ngang / nửa bề dày trung bình (mu = −z, lòng = +z). Skin găng (gloveSkin.ts) gắn phụ kiện vào pivot nên tự co theo ngón. */
export interface HandPart { pivot: THREE.Group; len: number; rx: number; rz: number }
export interface LowPolyHand {
  root: THREE.Group;
  /** vật liệu đang dùng (skin găng đổi màu / phát sáng trực tiếp trên các vật liệu này) */
  mats: HandMats;
  /** trỏ · giữa · áp út · út, mỗi ngón 3 đốt; ngón cái 2 đốt */
  parts: { fingers: HandPart[][]; thumb: HandPart[] };
  /** dữ liệu skin đang gắn (gloveSkin.ts quản lý) */
  skin?: unknown;
  /** t: độ co từng ngón (0 = duỗi, ~0.7 = nắm súng, 1 = co hết cỡ). fingers = [trỏ, giữa, áp út, út] */
  set(fingers: [number, number, number, number], thumb: number): void;
  /** co cả bàn tay: ngón trỏ/giữa/áp út/út theo `c` (út co hơn chút), ngón trỏ có thể co ít/nhiều riêng (index) */
  curl(c: number, thumb: number, index?: number): void;
}

/* ───── hình học (cache) ───── */
interface PhOpt { wBottom: number; wTop: number; dBottom: number; dTop: number; length: number; bevelBottom?: number; bevelTop?: number; tipCurveZ?: number; tipTaperZ?: number; chamferRatio?: number }
const GEO = new Map<string, THREE.BufferGeometry>();
const cached = (key: string, make: () => THREE.BufferGeometry) => { let g = GEO.get(key); if (!g) { g = make(); GEO.set(key, g); } return g; };

/** Đốt ngón / khối trụ bát giác vát hai đầu (chamfered octagonal prism) — đúng cấu trúc của mô hình mẫu. */
function phalanxGeo(o: PhOpt): THREE.BufferGeometry {
  return cached("ph" + JSON.stringify(o), () => {
    const { wBottom, wTop, dBottom, dTop, length, bevelBottom = 0.06, bevelTop = 0.075, tipCurveZ = 0, tipTaperZ = 1, chamferRatio = 0.28 } = o;
    const rings = [
      { y: 0, rx: wBottom * (1 - bevelBottom * 1.6), rz: dBottom * (1 - bevelBottom * 1.6), zOff: 0 },
      { y: bevelBottom, rx: wBottom, rz: dBottom, zOff: 0 },
      { y: length - bevelTop, rx: wTop, rz: dTop, zOff: tipCurveZ * 0.35 },
      { y: length, rx: wTop * (1 - bevelTop * 1.8), rz: dTop * (1 - bevelTop * 1.8) * tipTaperZ, zOff: tipCurveZ },
    ];
    const pos: number[] = [], idx: number[] = [];
    for (const r of rings) {
      const cx = r.rx * (1 - chamferRatio), cz = r.rz * (1 - chamferRatio), z0 = r.zOff, y = r.y;
      for (const p of [[cx, r.rz], [r.rx, cz], [r.rx, -cz], [cx, -r.rz], [-cx, -r.rz], [-r.rx, -cz], [-r.rx, cz], [-cx, r.rz]]) pos.push(p[0], y, p[1] + z0);
    }
    for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < 8; i++) {
      const n = (i + 1) % 8, a = r * 8 + i, b = r * 8 + n, c = (r + 1) * 8 + n, d = (r + 1) * 8 + i;
      idx.push(a, b, c, a, c, d);
    }
    const bc = pos.length / 3; pos.push(0, 0, 0);
    for (let i = 0; i < 8; i++) idx.push(bc, (i + 1) % 8, i);
    const tc = pos.length / 3, tr = rings[rings.length - 1], ts = (rings.length - 1) * 8; pos.push(0, tr.y, tr.zOff);
    for (let i = 0; i < 8; i++) idx.push(tc, ts + i, ts + (i + 1) % 8);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    return toCreasedNormals(g, Math.PI / 3);   // bo mịn mặt vát, chỉ giữ cạnh gắt
  });
}

/** Lòng bàn tay điêu khắc: 5 lát cắt × 10 đỉnh. Y đã dời +1.35 so với mẫu để gốc (y=0) nằm ở cổ tay. */
const PALM_SLICES: number[][][] = [
  [[0.05, -1.35, -0.34], [0.42, -1.35, -0.28], [0.62, -1.35, -0.10], [0.64, -1.35, 0.16], [0.36, -1.35, 0.32], [0.00, -1.35, 0.26], [-0.36, -1.35, 0.30], [-0.56, -1.35, 0.14], [-0.54, -1.35, -0.12], [-0.34, -1.35, -0.28]],
  [[0.06, -1.02, -0.44], [0.56, -1.02, -0.35], [0.85, -1.00, -0.12], [0.90, -0.98, 0.22], [0.48, -0.96, 0.48], [-0.02, -1.00, 0.32], [-0.52, -1.00, 0.40], [-0.78, -1.02, 0.18], [-0.76, -1.04, -0.14], [-0.48, -1.03, -0.36]],
  [[0.04, -0.30, -0.46], [0.62, -0.32, -0.36], [1.04, -0.26, -0.10], [1.06, -0.24, 0.24], [0.54, -0.34, 0.50], [-0.05, -0.32, 0.24], [-0.65, -0.35, 0.36], [-0.96, -0.38, 0.16], [-0.94, -0.40, -0.14], [-0.58, -0.36, -0.37]],
  [[0.02, 0.38, -0.40], [0.58, 0.38, -0.32], [0.92, 0.34, -0.14], [0.94, 0.34, 0.18], [0.45, 0.36, 0.36], [-0.06, 0.34, 0.34], [-0.58, 0.26, 0.32], [-0.98, 0.12, 0.14], [-0.96, 0.10, -0.14], [-0.56, 0.24, -0.33]],
  [[0.02, 0.58, -0.30], [0.52, 0.58, -0.25], [0.82, 0.54, -0.10], [0.82, 0.54, 0.14], [0.40, 0.58, 0.24], [-0.06, 0.55, 0.24], [-0.52, 0.46, 0.22], [-0.86, 0.30, 0.10], [-0.86, 0.28, -0.10], [-0.50, 0.44, -0.26]],
];
const WRIST_Y = 1.35;
function palmGeo(): THREE.BufferGeometry {
  return cached("palm", () => {
    const n = 10, pos: number[] = [], idx: number[] = [];
    for (const s of PALM_SLICES) for (const p of s) pos.push(p[0], p[1] + WRIST_Y, p[2]);
    for (let s = 0; s < PALM_SLICES.length - 1; s++) for (let i = 0; i < n; i++) {
      const nx = (i + 1) % n, a = s * n + i, b = s * n + nx, c = (s + 1) * n + nx, d = (s + 1) * n + i;
      idx.push(a, c, b, a, d, c);   // thứ tự đỉnh NGƯỢC chiều kim đồng hồ nhìn từ ngoài → mặt hướng ra ngoài (trước đây bị ngược nên lòng bàn tay bị cull, mất hẳn)
    }
    const bc = pos.length / 3; pos.push(0.02, -1.35 + WRIST_Y, 0);
    for (let i = 0; i < n; i++) idx.push(bc, i, (i + 1) % n);
    const tc = pos.length / 3, ts = (PALM_SLICES.length - 1) * n; pos.push(0, 0.5 + WRIST_Y, 0);
    for (let i = 0; i < n; i++) idx.push(tc, ts + (i + 1) % n, ts + i);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    return toCreasedNormals(g, Math.PI / 3);   // bo mịn mặt vát, chỉ giữ cạnh gắt
  });
}
const jointGeo = (r: number) => cached("oct" + r.toFixed(3), () => new THREE.OctahedronGeometry(r, 0));

/* ───── lắp ráp ───── */
interface FingerCfg { pos: [number, number, number]; splayZ: number; spreadY: number; baseCurlX: number; w: number; d: number; lengths: [number, number, number] }
const FINGERS: FingerCfg[] = [   // trỏ · giữa · áp út · út (ngón trỏ ở +x gần ngón cái)
  { pos: [0.68, 0.56 + WRIST_Y, 0.02], splayZ: -0.14, spreadY: -0.06, baseCurlX: 0.08, w: 0.20, d: 0.19, lengths: [0.76, 0.56, 0.46] },
  { pos: [0.22, 0.60 + WRIST_Y, 0.01], splayZ: -0.02, spreadY: 0.0, baseCurlX: 0.10, w: 0.21, d: 0.20, lengths: [0.84, 0.62, 0.49] },
  { pos: [-0.25, 0.54 + WRIST_Y, 0.01], splayZ: 0.10, spreadY: 0.05, baseCurlX: 0.12, w: 0.195, d: 0.19, lengths: [0.78, 0.57, 0.46] },
  { pos: [-0.69, 0.36 + WRIST_Y, 0.01], splayZ: 0.23, spreadY: 0.10, baseCurlX: 0.14, w: 0.175, d: 0.17, lengths: [0.60, 0.44, 0.38] },
];
const MAX_CURL = [1.15, 1.25, 0.95];   // rad ở t = 1 (đốt gốc / giữa / đầu)

function mesh(geo: THREE.BufferGeometry, m: THREE.Material) { const o = new THREE.Mesh(geo, m); o.castShadow = true; o.receiveShadow = true; return o; }

export function buildLowPolyHand(M: HandMats): LowPolyHand {
  const root = new THREE.Group(); root.name = "lowPolyHand";
  root.add(mesh(palmGeo(), M.palm));
  const ring = mesh(phalanxGeo({ wBottom: 0.50, wTop: 0.52, dBottom: 0.31, dTop: 0.32, length: 0.08, bevelBottom: 0.01, bevelTop: 0.01, chamferRatio: 0.34 }), M.ring);
  ring.position.y = -0.05; root.add(ring);   // vòng cổ tay tối màu (lọt vào trong ống tay áo)

  const fingers: THREE.Group[][] = [], partsF: HandPart[][] = [];
  FINGERS.forEach((f) => {
    const rp = new THREE.Group(); rp.position.set(...f.pos); rp.rotation.set(f.baseCurlX, f.spreadY, f.splayZ); root.add(rp);
    const piv: THREE.Group[] = [], pf: HandPart[] = []; let parent: THREE.Group = rp;
    f.lengths.forEach((len, i) => {
      const p = new THREE.Group(); if (i > 0) p.position.y = f.lengths[i - 1] + 0.045; parent.add(p);
      const tb = 1 - i * 0.08, tt = 1 - (i + 1) * 0.09, tip = i === 2;
      p.add(mesh(phalanxGeo({ wBottom: f.w * tb, wTop: f.w * tt, dBottom: f.d * tb, dTop: f.d * tt, length: len, bevelBottom: 0.055, bevelTop: tip ? 0.09 : 0.055, tipTaperZ: tip ? 0.85 : 1, chamferRatio: 0.28 }), M.finger));
      const j = mesh(jointGeo(f.w * tb * 0.65), M.joint); j.position.y = 0.01; j.castShadow = false; p.add(j);
      piv.push(p); parent = p; pf.push({ pivot: p, len, rx: f.w * (tb + tt) / 2, rz: f.d * (tb + tt) / 2 });
    });
    fingers.push(piv); partsF.push(pf);
  });

  // ngón cái 2 đốt, đầu ngón hơi cong vào trong
  const sock = new THREE.Group(); sock.position.set(0.95, -0.22 + WRIST_Y, 0.12); sock.rotation.set(0.28, -0.42, -0.58); root.add(sock);
  const t1 = new THREE.Group(); sock.add(t1);
  t1.add(mesh(phalanxGeo({ wBottom: 0.27, wTop: 0.24, dBottom: 0.26, dTop: 0.23, length: 0.68, bevelBottom: 0.06, bevelTop: 0.055, chamferRatio: 0.28 }), M.finger));
  const tj1 = mesh(jointGeo(0.18), M.joint); tj1.castShadow = false; t1.add(tj1);
  const t2 = new THREE.Group(); t2.position.y = 0.68 + 0.045; t1.add(t2);
  t2.add(mesh(phalanxGeo({ wBottom: 0.235, wTop: 0.185, dBottom: 0.225, dTop: 0.165, length: 0.58, bevelBottom: 0.05, bevelTop: 0.09, tipCurveZ: -0.09, tipTaperZ: 0.85, chamferRatio: 0.28 }), M.finger));
  const tj2 = mesh(jointGeo(0.15), M.joint); tj2.castShadow = false; t2.add(tj2);

  const partsT: HandPart[] = [{ pivot: t1, len: 0.68, rx: 0.255, rz: 0.245 }, { pivot: t2, len: 0.58, rx: 0.21, rz: 0.195 }];
  const set = (ft: [number, number, number, number], th: number) => {
    for (let k = 0; k < 4; k++) {
      const t = ft[k], p = fingers[k];
      p[0].rotation.x = t * MAX_CURL[0];
      p[1].rotation.x = 0.06 + t * MAX_CURL[1];
      p[2].rotation.x = 0.06 + t * MAX_CURL[2];
    }
    t1.rotation.x = 0.05 + th * 0.65; t1.rotation.z = th * 0.45; t2.rotation.x = 0.12 + th * 0.85;
  };
  const curl = (c: number, th: number, index = c) => set([index, c, c * 1.035, c * 1.07], th);
  curl(0.15, 0.15);
  return { root, set, curl, mats: M, parts: { fingers: partsF, thumb: partsT } };
}

/**
 * Bọc bàn tay chuẩn vào hệ trục của nơi dùng. Trả về nhóm `frame` (đã xoay / co giãn / dời), gắn vào nhóm bàn tay của bạn.
 * `thumbAxis`, `fingerAxis`, `palmAxis`: hướng (trong hệ nhóm cha) mà trục +x / +y / +z của bàn tay chuẩn sẽ trỏ tới. Phải tạo thành hệ thuận (định thức +1) —
 * bàn tay trái: truyền `mirror = true` (lật trục palm) thay vì đảo trục.
 */
export function frameHand(hand: LowPolyHand, thumbAxis: THREE.Vector3, fingerAxis: THREE.Vector3, palmAxis: THREE.Vector3, scale: number, mirror = false): THREE.Group {
  const f = hand.root;
  f.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(thumbAxis, fingerAxis, palmAxis));
  f.scale.set(scale, scale, mirror ? -scale : scale);
  return f;
}
