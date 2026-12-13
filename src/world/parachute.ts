import * as THREE from "three";
import { SB, T, rbox } from "./smooth";

/**
 * DÙ CÁNH (ram-air) chi tiết — dùng trong cảnh nhảy dù (cine3d.ts → makeChute).
 *
 * Hệ toạ độ GIỮ NGUYÊN như bản cũ để hoạt ảnh bung dù / đáp đất không phải sửa:
 *  - tán dù là một cung tròn bán kính R, đỉnh ở y ≈ 0.3, rộng ≈ ±3.8 theo x, dài CH = 2.9 theo z (miệng hút gió ở phía -z);
 *  - dây dù xoè hình quạt xuống đai yên ở y = -2.3 … -3.1, hai bên x = ±0.28.
 *
 * Thành phần: cánh một khối mịn (các ô phồng giữa hai gân, đầu cánh thon + bịt kín) · miệng hút gió viền be · vây ổn định hai đầu ·
 * lớp in trên nóc (vân ripstop, đường may đôi, viền neon, tấm nền + chữ Z phong cách Z DELTA, Z nhỏ ở hai ô ngoài) ·
 * dây dù 4 hàng A-B-C-D gộp tầng qua 4 điểm nối rồi về dây đai · slider · dây phanh + toggle · túi dù phụ treo sau mép thoát.
 */

/* ───────────── thông số hình học ───────────── */
const C = 11, R = 5.4, TH = 0.78, CH = 2.9, Y0 = 0.3;            // C ô (cell), bán kính cung, nửa góc cung, bề dài (chord), cao độ đỉnh
const SUB = 6;                                                    // số đoạn chia mỗi ô theo chiều ngang
const NU = C * SUB, NHT = 26, NHB = 18;                           // lưới: ngang · số hàng mặt trên · số hàng mặt dưới
const HX = 0.28;                                                  // nửa khoảng cách hai dây đai

/** Bảng màu: vải olive hai tông luân phiên + viền be (cùng tông ba lô) + điểm nhấn xanh băng lấy từ logo Z DELTA. */
const COL = { A: 0x8c9d63, B: 0x788a51, dA: 0x7a8b5a, dB: 0x6c7d4f, tan: 0xc7b684, trim: 0x39462a, cap: 0x56633c, line: 0xe9e4d0, ice: 0x44d4ff };

/* ───────────── mặt cắt cánh ───────────── */
const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const yt = (v: number) => 5 * 0.16 * (0.2969 * Math.sqrt(v) - 0.126 * v - 0.3516 * v * v + 0.2843 * v ** 3 - 0.1036 * v ** 4);   // nửa dày kiểu NACA, đơn vị = chord

/**
 * Điểm trên mặt cánh. u ∈ [-1,1] dọc sải · v ∈ [0,1] từ mép đón gió (v=0, z=-CH/2) đến mép thoát · top = mặt trên/dưới.
 * off = đẩy ra theo pháp tuyến cung (dùng cho lớp in / miệng hút gió).
 */
function surf(u: number, v: number, top: boolean, off = 0, out = new THREE.Vector3()) {
  const au = Math.abs(u), th = u * TH, taper = 1 - 0.28 * au ** 4, thick = 1 - 0.45 * au ** 4;
  const ch = CH * taper, z = -ch / 2 + v * ch;
  const uc = (u + 1) / 2 * C, k = Math.min(C - 1, Math.floor(uc)), f = uc - k;
  const puff = Math.pow(Math.sin(Math.PI * f), 0.62), wv = Math.pow(Math.sin(Math.PI * Math.min(1, v * 1.04)), 0.55);   // ô phồng giữa hai gân, tắt dần về mũi / mép thoát
  const cam = 0.035 * CH * 4 * v * (1 - v) - 0.13 * v;                                                                  // độ võng + hơi chúi về sau
  const t = yt(v) * ch * thick;
  const y = top ? cam + t + 0.115 * puff * wv * thick : cam - t * 0.62 - 0.03 * puff * wv * thick;
  const r = y + off, sx = Math.sin(th), cy = Math.cos(th);
  return out.set(R * sx + sx * r, R * (cy - 1) + Y0 + cy * r, z);
}

/* ───────────── logo Z (phong cách màn Loading Z DELTA) ───────────── */
/** Đa giác chữ Z: chữ nghiêng (đầu chữ lệch phải), hai góc đối diện vát. Toạ độ 0..1. */
const ZP: [number, number][] = [[0, 0.09], [0.09, 0], [1, 0], [1, 0.23], [0.43, 0.77], [1, 0.77], [1, 0.91], [0.91, 1], [0, 1], [0, 0.77], [0.57, 0.23], [0, 0.23]];
function zPath(x: CanvasRenderingContext2D, cx: number, cy: number, H: number, grow = 0) {
  const W = H * 0.95, sk = H * 0.28;
  x.beginPath();
  ZP.forEach(([px, py], i) => {
    const X = cx + (px - 0.5) * (W + grow * 2) + (0.5 - py) * sk, Y = cy + (py - 0.5) * (H + grow * 2);
    i ? x.lineTo(X, Y) : x.moveTo(X, Y);
  });
  x.closePath();
}
function drawZ(x: CanvasRenderingContext2D, cx: number, cy: number, H: number, glow: number) {
  const W = H * 0.95, sk = H * 0.28;
  /* vệt nhiễu glitch ngang hai bên chữ */
  let sd = 7; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 16; i++) {
    const y = cy + (rnd() - 0.5) * H * 1.02, len = H * (0.25 + rnd() * 0.9), side = rnd() < 0.5 ? -1 : 1, x0 = cx + side * (W * 0.5 + sk * 0.3 + rnd() * H * 0.12);
    x.fillStyle = `rgba(${rnd() < 0.5 ? "120,225,255" : "210,250,255"},${0.25 + rnd() * 0.5})`; x.fillRect(side < 0 ? x0 - len : x0, y, len, 2 + rnd() * 3);
  }
  /* vầng sáng */
  x.save(); x.shadowColor = "rgba(40,190,255,0.95)"; x.shadowBlur = glow; x.fillStyle = "#1aa6ff"; zPath(x, cx, cy, H); x.fill(); x.fill(); x.restore();
  /* thân chữ: gradient trắng băng → xanh lơ → xanh dương đậm */
  const g = x.createLinearGradient(cx - W * 0.45 + sk * 0.5, cy - H / 2, cx + W * 0.45 - sk * 0.5, cy + H / 2);
  g.addColorStop(0, "#f4feff"); g.addColorStop(0.38, "#8fe8ff"); g.addColorStop(0.72, "#27b8ff"); g.addColorStop(1, "#0a63f0");
  x.fillStyle = g; zPath(x, cx, cy, H); x.fill();
  /* hai lát cắt lệch ngang (glitch) */
  for (const [a, b, dx] of [[0.30, 0.37, 0.07], [0.64, 0.69, -0.06]] as number[][]) {
    x.save(); x.beginPath(); x.rect(cx - W, cy + (a - 0.5) * H, W * 2 + sk * 2, (b - a) * H); x.clip(); x.translate(dx * H, 0);
    x.fillStyle = "rgba(170,240,255,0.92)"; zPath(x, cx, cy, H); x.fill(); x.restore();
  }
  /* viền sáng bên trong + viền xanh bên ngoài cho nổi khối */
  x.lineJoin = "miter"; x.lineWidth = Math.max(2, H * 0.012); x.strokeStyle = "rgba(255,255,255,0.9)"; zPath(x, cx, cy, H, -H * 0.012); x.stroke();
  x.lineWidth = Math.max(2, H * 0.016); x.strokeStyle = "rgba(10,120,255,0.95)"; zPath(x, cx, cy, H, H * 0.004); x.stroke();
}

/** Canvas in lên nóc dù: u → ngang (arc), v → dọc (mép đón gió ở trên cùng). Nền trong suốt. */
function topDecal() {
  const W = 2048, H = 704, cv = document.createElement("canvas"); cv.width = W; cv.height = H; const x = cv.getContext("2d")!;
  const cw = W / C;
  /* vân ripstop mờ */
  x.lineWidth = 1;
  for (let i = 0; i < W; i += 22) { x.strokeStyle = i % 44 ? "rgba(0,0,0,0.05)" : "rgba(0,0,0,0.09)"; x.beginPath(); x.moveTo(i, 0); x.lineTo(i, H); x.stroke(); }
  for (let j = 0; j < H; j += 22) { x.strokeStyle = j % 44 ? "rgba(0,0,0,0.05)" : "rgba(0,0,0,0.09)"; x.beginPath(); x.moveTo(0, j); x.lineTo(W, j); x.stroke(); }
  /* đường may đôi hai bên mỗi gân */
  x.setLineDash([16, 11]); x.lineWidth = 3;
  for (let k = 1; k < C; k++) for (const d of [-11, 11]) { x.strokeStyle = "rgba(236,238,205,0.42)"; x.beginPath(); x.moveTo(k * cw + d, 46); x.lineTo(k * cw + d, H - 30); x.stroke(); }
  x.setLineDash([]);
  /* viền neon xanh băng sát dải be ở mép đón gió và dải tối ở mép thoát */
  for (const [y, a] of [[0.048, 0.95], [0.956, 0.7]]) { x.fillStyle = `rgba(68,212,255,${a})`; x.fillRect(0, y * H - 2, W, 4); }
  /* Z nhỏ ở hai ô ngoài cùng */
  for (const k of [1.5, C - 1.5]) { x.save(); x.globalAlpha = 0.95; drawZ(x, k * cw, H * 0.5, 118, 16); x.restore(); }
  /* tấm nền cho logo chính: hình chữ nhật vát góc, nền xanh rêu tối, viền be + viền neon */
  const cx = W / 2, cy = H / 2, pw = 820, ph = 560, cut = 52;
  const plate = (g: number) => { const l = cx - pw / 2 - g, r = cx + pw / 2 + g, t = cy - ph / 2 - g, b = cy + ph / 2 + g, c = cut + g; x.beginPath(); x.moveTo(l + c, t); x.lineTo(r, t); x.lineTo(r, b - c); x.lineTo(r - c, b); x.lineTo(l, b); x.lineTo(l, t + c); x.closePath(); };
  const pg = x.createLinearGradient(0, cy - ph / 2, 0, cy + ph / 2); pg.addColorStop(0, "rgba(14,22,12,0.88)"); pg.addColorStop(1, "rgba(30,42,22,0.88)");
  plate(0); x.fillStyle = pg; x.fill();
  plate(-14); x.lineWidth = 6; x.strokeStyle = "rgba(199,182,132,0.95)"; x.stroke();
  plate(-30); x.lineWidth = 2.5; x.strokeStyle = "rgba(68,212,255,0.75)"; x.stroke();
  x.fillStyle = "rgba(68,212,255,0.07)"; for (let y = cy - ph / 2 + 40; y < cy + ph / 2 - 30; y += 9) x.fillRect(cx - pw / 2 + 36, y, pw - 72, 2);   // vạch quét mờ
  drawZ(x, cx, cy, 392, 44);
  return cv;
}
const tex = (cv: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

/* ───────────── dựng một lần, dùng chung cho mọi chiếc dù ───────────── */
interface Shared { wing: THREE.BufferGeometry; wingM: THREE.Material; decal: THREE.BufferGeometry; decalM: THREE.Material; mouth: THREE.BufferGeometry; mouthM: THREE.Material; gear: THREE.Mesh; lines: THREE.BufferGeometry; lineM: THREE.Material }
let SH: Shared | null = null;

function build(): Shared {
  const NS = NHT + NHB, cols = NU + 1, N = (NS + 1) * cols;
  const pos = new Float32Array((N + 2 * (NS + 2)) * 3), col = new Float32Array((N + 2 * (NS + 2)) * 3), uv = new Float32Array(N * 2);
  const idx: number[] = [], c = new THREE.Color(), p = new THREE.Vector3();
  const rowV = (j: number) => j <= NHT ? Math.pow(1 - j / NHT, 1.8) : Math.pow((j - NHT) / NHB, 1.8);   // dày đặc ở mũi cánh

  for (let j = 0; j <= NS; j++) {
    const top = j <= NHT, v = rowV(j);
    for (let i = 0; i < cols; i++) {
      const u = -1 + 2 * i / NU, n = j * cols + i, uc = (u + 1) / 2 * C, k = Math.min(C - 1, Math.floor(uc)), f = uc - k;
      surf(u, v, top, 0, p); pos.set([p.x, p.y, p.z], n * 3);
      uv[n * 2] = (u + 1) / 2; uv[n * 2 + 1] = 1 - v;
      /* màu đỉnh: hai tông luân phiên, tối ở rãnh gân và về phía mép thoát; mặt dưới sẫm hơn */
      const ao = 0.70 + 0.30 * Math.pow(Math.sin(Math.PI * f), 0.55);
      let hex = top ? (k % 2 ? COL.B : COL.A) : (k % 2 ? COL.dB : COL.dA), m = ao;
      if (top && v < 0.047) { hex = COL.tan; m = 0.95 + 0.05 * ao; }          // dải gia cố mép đón gió
      else if (v > 0.957) { hex = COL.trim; m = 1; }                         // viền mép thoát
      else m *= 1 - 0.14 * sstep(0.55, 1, v) - (top ? 0 : 0.06);
      c.setHex(hex).multiplyScalar(m); col.set([c.r, c.g, c.b], n * 3);
    }
  }
  for (let j = 0; j < NS; j++) for (let i = 0; i < NU; i++) { const a = j * cols + i, b = a + 1, d = a + cols, e = d + 1; idx.push(a, b, d, b, e, d); }

  /* mặt bịt hai đầu cánh: quạt tam giác từ tâm vòng mặt cắt, pháp tuyến hướng ra ngoài */
  const capN: [number, number][] = [];
  for (const [side, i] of [[-1, 0], [1, NU]] as number[][]) {
    const base = N + (side < 0 ? 0 : NS + 2), cen = new THREE.Vector3();
    for (let j = 0; j <= NS; j++) { const n = j * cols + i; pos.set([pos[n * 3], pos[n * 3 + 1], pos[n * 3 + 2]], (base + j) * 3); cen.x += pos[n * 3]; cen.y += pos[n * 3 + 1]; cen.z += pos[n * 3 + 2]; }
    cen.multiplyScalar(1 / (NS + 1)); pos.set([cen.x, cen.y, cen.z], (base + NS + 1) * 3);
    for (let j = 0; j <= NS + 1; j++) { c.setHex(COL.cap).multiplyScalar(0.92); col.set([c.r, c.g, c.b], (base + j) * 3); }
    for (let j = 0; j < NS; j++) idx.push(base + j, base + j + 1, base + NS + 1);
    capN.push([base, side]);
  }
  const wing = new THREE.BufferGeometry();
  wing.setAttribute("position", new THREE.BufferAttribute(pos, 3)); wing.setAttribute("color", new THREE.BufferAttribute(col, 3)); wing.setIndex(idx);
  wing.computeVertexNormals();
  const nrm = wing.attributes.normal as THREE.BufferAttribute;
  for (const [base, side] of capN) { const nx = side * Math.cos(TH), ny = -Math.sin(TH); for (let j = 0; j <= NS + 1; j++) nrm.setXYZ(base + j, nx, ny, 0); }   // pháp tuyến mặt bịt = tiếp tuyến cung, hướng ra ngoài
  const wingM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, emissive: 0x1e2714, side: THREE.DoubleSide });

  /* lớp in trên nóc: chép các hàng mặt trên, đẩy ra ngoài một chút */
  const dN = (NHT + 1) * cols, dp = new Float32Array(dN * 3), du = new Float32Array(dN * 2), di: number[] = [];
  for (let n = 0; n < dN; n++) {
    const nx = nrm.getX(n), ny = nrm.getY(n), nz = nrm.getZ(n);
    dp[n * 3] = pos[n * 3] + nx * 0.011; dp[n * 3 + 1] = pos[n * 3 + 1] + ny * 0.011; dp[n * 3 + 2] = pos[n * 3 + 2] + nz * 0.011; du[n * 2] = uv[n * 2]; du[n * 2 + 1] = uv[n * 2 + 1];
  }
  for (let j = 0; j < NHT; j++) for (let i = 0; i < NU; i++) { const a = j * cols + i, b = a + 1, d = a + cols, e = d + 1; di.push(a, b, d, b, e, d); }
  const decal = new THREE.BufferGeometry(); decal.setAttribute("position", new THREE.BufferAttribute(dp, 3)); decal.setAttribute("uv", new THREE.BufferAttribute(du, 2)); decal.setIndex(di);
  const decalM = new THREE.MeshBasicMaterial({ map: tex(topDecal()), transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });

  /* miệng hút gió: viền be + lỗ đen ở mặt dưới sát mũi, mỗi ô một cái */
  const mp: number[] = [], mc: number[] = [], mi: number[] = [];
  const patch = (k: number, f0: number, f1: number, v0: number, v1: number, off: number, hex: number) => {
    const NX = 6, NY = 3, o = mp.length / 3; c.setHex(hex);
    for (let b = 0; b <= NY; b++) for (let a = 0; a <= NX; a++) { const u = -1 + 2 * (k + f0 + (f1 - f0) * a / NX) / C, v = v0 + (v1 - v0) * b / NY; surf(u, v, false, -off, p); mp.push(p.x, p.y, p.z); mc.push(c.r, c.g, c.b); }
    for (let b = 0; b < NY; b++) for (let a = 0; a < NX; a++) { const s = o + b * (NX + 1) + a; mi.push(s, s + 1, s + NX + 1, s + 1, s + NX + 2, s + NX + 1); }
  };
  for (let k = 0; k < C; k++) { patch(k, 0.08, 0.92, 0.0, 0.105, 0.008, COL.tan); patch(k, 0.15, 0.85, 0.012, 0.085, 0.016, 0x0b0e08); }
  const mouth = new THREE.BufferGeometry(); mouth.setAttribute("position", new THREE.Float32BufferAttribute(mp, 3)); mouth.setAttribute("color", new THREE.Float32BufferAttribute(mc, 3)); mouth.setIndex(mi);
  const mouthM = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });

  /* ── phụ kiện (một mesh màu đỉnh): vây ổn định, slider, dây đai, toggle, túi dù phụ ── */
  const G = new SB();
  const fin = (sx: number) => {   // vây tam giác thang rủ xuống từ mép dưới đầu cánh, hơi loe ra ngoài
    const a = surf(sx, 0.04, false), b = surf(sx, 0.96, false), th = sx * TH, dx = -Math.sin(th), dy = -Math.cos(th);
    const q = [a, b, new THREE.Vector3(b.x + dx * 0.42 + sx * 0.12, b.y + dy * 0.42, b.z - 0.12), new THREE.Vector3(a.x + dx * 0.86 + sx * 0.2, a.y + dy * 0.86, a.z + 0.1)];
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(q.flatMap((v) => [v.x, v.y, v.z]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals();
    G.add(g, (x, y) => ((x - a.x) * dx + (y - a.y) * dy) > 0.2 ? 0x2d8fae : COL.B);   // đỉnh trên màu olive, đỉnh dưới ngả xanh băng
  };
  fin(-1); fin(1);
  G.add(rbox(0.95, 0.035, 0.42, 0.012, 2), 0x4d5a38, T(0, -1.95, 0));                                            // slider
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) G.add(rbox(0.06, 0.05, 0.06, 0.015, 2), 0x15170f, T(sx * 0.4, -1.95, sz * 0.15));
  for (const sx of [-1, 1]) {
    G.add(rbox(0.07, 0.82, 0.03, 0.01, 2), 0x5b6049, T(sx * HX, -2.71, 0));                                      // dây đai vai
    G.add(rbox(0.012, 0.8, 0.034, 0.004, 1), COL.ice, T(sx * HX, -2.71, 0));
    G.add(rbox(0.1, 0.075, 0.055, 0.015, 2), 0x1b1d17, T(sx * HX, -2.3, 0));                                     // khoá nối
    G.add(rbox(0.055, 0.1, 0.055, 0.02, 2), 0x15170f, T(sx * 0.46, -2.5, 0.36));                                 // toggle phanh
    G.add(rbox(0.058, 0.025, 0.058, 0.01, 1), COL.ice, T(sx * 0.46, -2.46, 0.36));
  }
  G.add(rbox(0.44, 0.3, 0.38, 0.09, 3), COL.tan, T(0, -0.15, 1.62));                                             // túi dù phụ treo sau mép thoát
  G.add(rbox(0.22, 0.02, 0.05, 0.008, 1), COL.ice, T(0, -0.005, 1.62));
  G.add(rbox(0.02, 0.3, 0.02, 0.008, 1), 0xeae4d0, T(0, 0.14, 1.5, 0.35));
  const gear = G.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.05, side: THREE.DoubleSide }), false);

  /* ── dây dù: 4 hàng A-B-C-D, mỗi nhóm 3 gân gộp về một điểm nối rồi về dây đai; dây phanh từ mép thoát xuống toggle ── */
  const L: number[] = [], rows = [0.1, 0.38, 0.64, 0.88], q = new THREE.Vector3();
  const seg = (a: THREE.Vector3 | number[], b: THREE.Vector3 | number[]) => { const A = Array.isArray(a) ? a : [a.x, a.y, a.z], B = Array.isArray(b) ? b : [b.x, b.y, b.z]; L.push(...A, ...B); };
  for (let r = 0; r < rows.length; r++) {
    const zr = (r - 1.5) * 0.11;
    for (let grp = 0; grp < 4; grp++) {
      let jx = 0; const ks = [0, 1, 2].map((d) => grp * 3 + d), pts = ks.map((k) => surf(-1 + 2 * k / C, rows[r], false, -0.02, new THREE.Vector3()));
      for (const a of pts) jx += a.x; jx = jx / pts.length * 0.42;
      const J = [jx, -1.72 - r * 0.05, zr * 1.4 + (r - 1.5) * 0.03], sg = jx < 0 ? -1 : 1;
      for (const a of pts) seg(a, J);
      seg(J, [sg * HX, -2.3, zr]);
    }
  }
  for (const sx of [-1, 1]) for (const u of [0.35, 0.6]) { surf(sx * u, 0.99, false, 0, q); seg(q, [sx * 0.46, -2.44, 0.36]); seg([sx * 0.46, -2.55, 0.36], [sx * HX, -2.3, 0.05]); }
  seg([0, 0.12, 1.5], surf(0, 0.99, false, 0, new THREE.Vector3()));                                                // dây kéo túi dù phụ
  const lines = new THREE.BufferGeometry(); lines.setAttribute("position", new THREE.Float32BufferAttribute(L, 3));
  return { wing, wingM, decal, decalM, mouth, mouthM, gear, lines, lineM: new THREE.LineBasicMaterial({ color: COL.line }) };
}

/** Dựng một chiếc dù mới (hình học / vật liệu / texture dùng chung, nên rất nhẹ khi có nhiều người nhảy). */
export function buildParachute(): THREE.Group {
  const S = SH ??= build(), g = new THREE.Group();
  const wing = new THREE.Mesh(S.wing, S.wingM); wing.castShadow = false;
  const decal = new THREE.Mesh(S.decal, S.decalM); decal.renderOrder = 2;
  const mouth = new THREE.Mesh(S.mouth, S.mouthM), gear = S.gear.clone(), lines = new THREE.LineSegments(S.lines, S.lineM);
  g.add(wing, decal, mouth, gear, lines);
  return g;
}
