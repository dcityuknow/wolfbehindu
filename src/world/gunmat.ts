import * as THREE from "three";

/**
 * VẬT LIỆU BỀ MẶT CHO SÚNG: chia mỗi mesh súng (màu theo đỉnh) thành các nhóm kim loại / thép / nhựa / gỗ / cao su, mỗi nhóm một vật liệu PBR
 * có map hoa văn riêng (vẽ bằng canvas, không cần tải ảnh) + map môi trường để kim loại có ánh phản chiếu.
 * Màu vẫn lấy từ màu đỉnh nên skin (gunskin.ts) giữ nguyên tác dụng; map chỉ thêm vân / độ nhám / gồ ghề. Chỉ ngoại hình.
 */
const METAL = 0, STEEL = 1, POLYMER = 2, WOOD = 3, RUBBER = 4, GOLD = 5;

/* ───── hoa văn ───── */
const N = 256;
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
function tex(draw: (c: CanvasRenderingContext2D) => void, color = false) {
  const cv = document.createElement("canvas"); cv.width = cv.height = N; draw(cv.getContext("2d")!);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (color) t.colorSpace = THREE.SRGBColorSpace; return t;
}
const gray = (v: number, a = 1) => `rgba(${v},${v},${v},${a})`;
const fill = (c: CanvasRenderingContext2D, v: number) => { c.fillStyle = gray(v); c.fillRect(0, 0, N, N); };
function speckle(c: CanvasRenderingContext2D, n: number, lo: number, hi: number, r: number) {
  for (let i = 0; i < n; i++) { c.fillStyle = gray((lo + rnd() * (hi - lo)) | 0, 0.55); c.beginPath(); c.arc(rnd() * N, rnd() * N, 0.4 + rnd() * r, 0, 7); c.fill(); }
}
/** vệt chải + vết xước mảnh, chạy dọc trục u (dọc nòng súng) */
function brushed(c: CanvasRenderingContext2D, base: number, spread: number, scratches: number) {
  fill(c, base);
  for (let y = 0; y < N; y++) { c.fillStyle = gray((base + (rnd() - 0.5) * spread) | 0, 0.6); c.fillRect(0, y, N, 1); }
  for (let i = 0; i < scratches; i++) { c.strokeStyle = gray(rnd() < 0.5 ? base - 70 : base + 60, 0.5); c.lineWidth = 0.6; const x = rnd() * N, y = rnd() * N; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 10 + rnd() * 50, y + (rnd() - 0.5) * 8); c.stroke(); }
  speckle(c, 500, base - 40, Math.min(255, base + 30), 1.2);
}
/** vân gỗ: thớ dọc trục u, có đường vân đậm uốn lượn và lỗ mạch gỗ */
function grain(c: CanvasRenderingContext2D) {
  fill(c, 225);
  for (let y = 0; y < N; y += 2) { c.fillStyle = gray((195 + rnd() * 60) | 0, 0.7); c.fillRect(0, y, N, 2); }
  for (let i = 0; i < 26; i++) {
    const y0 = rnd() * N, amp = 2 + rnd() * 7, k = 1 + ((rnd() * 2) | 0), ph = rnd() * 7;
    c.strokeStyle = gray((70 + rnd() * 80) | 0, 0.75); c.lineWidth = 0.7 + rnd() * 2.6;
    for (const dy of [-N, 0, N]) { c.beginPath(); for (let x = 0; x <= N; x += 8) c.lineTo(x, y0 + dy + Math.sin((x / N) * Math.PI * 2 * k + ph) * amp); c.stroke(); }
  }
  for (let i = 0; i < 700; i++) { c.fillStyle = gray(60, 0.35); c.fillRect(rnd() * N, rnd() * N, 2 + rnd() * 6, 1); }
}

/** Môi trường studio giả (trời sáng, chân trời, vài đèn hộp) — chỉ gán cho vật liệu súng, không ảnh hưởng cảnh. */
function studio() {
  const t = tex((c) => {
    const g = c.createLinearGradient(0, 0, 0, N); g.addColorStop(0, "#f4f8ff"); g.addColorStop(0.42, "#aab8cc"); g.addColorStop(0.55, "#4a4a48"); g.addColorStop(1, "#1d1b19");
    c.fillStyle = g; c.fillRect(0, 0, N, N);
    c.fillStyle = "#ffffff"; for (const [x, y, w, h] of [[14, 48, 30, 90], [70, 24, 60, 30], [120, 70, 14, 80], [176, 40, 40, 60], [228, 90, 12, 60]]) c.fillRect(x, y, w, h);
  }, true);
  t.mapping = THREE.EquirectangularReflectionMapping; return t;
}

let mats: THREE.MeshStandardMaterial[] | null = null;
function materials() {
  if (mats) return mats;
  const env = studio();
  const metalMap = tex((c) => brushed(c, 215, 46, 60), true), metalRough = tex((c) => brushed(c, 205, 90, 110));
  const polyBump = tex((c) => { fill(c, 128); speckle(c, 5000, 40, 220, 1.6); }), polyMap = tex((c) => { fill(c, 232); speckle(c, 1600, 180, 255, 1.4); }, true);
  const woodMap = tex(grain, true), woodBump = tex(grain);
  const rubber = tex((c) => { fill(c, 90); c.fillStyle = gray(220); for (let y = 0; y < N; y += 16) for (let x = 0; x < N; x += 16) { c.beginPath(); c.arc(x + ((y / 16) % 2) * 8, y, 5, 0, 7); c.fill(); } });
  const make = (boost: number, p: THREE.MeshStandardMaterialParameters) => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, envMap: env, ...p }); m.color.setScalar(boost); return m;   // boost: bù độ sáng cho màu gốc rất tối khi thành kim loại
  };
  mats = [
    make(4.2, { metalness: 0.85, roughness: 0.36, map: metalMap, roughnessMap: metalRough, bumpMap: metalRough, bumpScale: 0.25, envMapIntensity: 1.6 }),
    make(1.35, { metalness: 0.95, roughness: 0.34, map: metalMap, roughnessMap: metalRough, bumpMap: metalRough, bumpScale: 0.2, envMapIntensity: 1.3 }),
    make(1.1, { metalness: 0, roughness: 0.62, map: polyMap, bumpMap: polyBump, bumpScale: 1.1, envMapIntensity: 0.55 }),
    make(1.35, { metalness: 0, roughness: 0.38, map: woodMap, bumpMap: woodBump, bumpScale: 0.5, envMapIntensity: 0.7 }),
    make(1.1, { metalness: 0, roughness: 0.92, bumpMap: rubber, bumpScale: 2, envMapIntensity: 0.25 }),
    make(1.15, { metalness: 1, roughness: 0.3, map: metalMap, roughnessMap: metalRough, bumpMap: metalRough, bumpScale: 0.2, envMapIntensity: 1.35 }),
  ];
  return mats;
}

/* ───── phân loại theo bảng màu gốc của gunsmooth.ts ───── */
const near = (r: number, g: number, b: number, hex: number[]) => hex.some((h) => { const c = _a.setHex(h); return (c.r - r) ** 2 + (c.g - g) ** 2 + (c.b - b) ** 2 < 0.00002; });
const _a = new THREE.Color(), _c = new THREE.Color(), _hsl = { h: 0, s: 0, l: 0 };
const BODY = [0x1c1d21, 0x2b2d33, 0x383b42], FURN = [0x56663f, 0x46543a], ACCENT = [0xffc933], STEELS = [0x8d929b], RUB = [0x121316];

/** loại bề mặt của một tam giác: `o` = màu gốc (biết là bộ phận nào), `n` = màu sau skin (gỗ / mạ vàng / nhựa), (y, z) = tâm tam giác */
function classify(o: ArrayLike<number>, n: ArrayLike<number>, i: number, y: number, z: number) {
  const r = o[i], g = o[i + 1], b = o[i + 2];
  if (near(r, g, b, RUB)) return RUBBER;
  _c.setRGB(n[i], n[i + 1], n[i + 2]).getHSL(_hsl, THREE.SRGBColorSpace);
  const deg = _hsl.h * 360, gold = deg > 36 && deg < 56 && _hsl.s > 0.55 && _hsl.l > 0.3;
  if (gold) return GOLD;
  if (near(r, g, b, STEELS)) return STEEL;
  if (near(r, g, b, FURN)) return deg > 10 && deg < 35 && _hsl.s > 0.25 && _hsl.l < 0.5 ? WOOD : POLYMER;
  if (near(r, g, b, BODY) && y < -0.035 && z > -0.09 && z < 0.04) return POLYMER;   // tay cầm
  if (near(r, g, b, ACCENT) || 0.2126 * _c.r + 0.7152 * _c.g + 0.0722 * _c.b > 0.11) return STEEL;   // màu sáng: không nhân sáng thêm kẻo cháy trắng
  return METAL;
}

/** Chia nhóm + gán vật liệu cho mọi mesh súng dùng vật liệu gốc `base`. Gọi lại sau khi đổi skin được (chia lại theo màu mới). */
export function applyGunSurface(root: THREE.Object3D, base: THREE.Material) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh; if (!mesh.isMesh || mesh.userData.noSkin || (mesh.material !== base && !mesh.userData.surfaced)) return;
    const geo = mesh.geometry, pos = geo.attributes.position as THREE.BufferAttribute, col = geo.attributes.color as THREE.BufferAttribute | undefined;
    if (!col || geo.index) return;
    const cur = col.array as Float32Array, orig = (mesh.userData.origCol as Float32Array | undefined) ?? cur, p = pos.array as Float32Array;
    const tris = pos.count / 3, kind = new Uint8Array(tris);
    for (let t = 0; t < tris; t++) kind[t] = classify(orig, cur, t * 9, (p[t * 9 + 1] + p[t * 9 + 4] + p[t * 9 + 7]) / 3, (p[t * 9 + 2] + p[t * 9 + 5] + p[t * 9 + 8]) / 3);
    // xếp tam giác theo nhóm (mọi thuộc tính + màu gốc cùng đi theo)
    const order = Array.from({ length: tris }, (_, t) => t).sort((a, b) => kind[a] - kind[b]);
    const permute = (arr: Float32Array) => { const src = arr.slice(); order.forEach((t, k) => arr.set(src.subarray(t * 9, t * 9 + 9), k * 9)); };
    for (const name of ["position", "normal", "color"]) { const a = geo.attributes[name] as THREE.BufferAttribute; permute(a.array as Float32Array); a.needsUpdate = true; }
    if (orig !== cur) permute(orig);
    // UV chiếu hộp: mỗi mặt chiếu theo trục pháp tuyến lớn nhất, u luôn chạy dọc nòng (z) để vân gỗ / vệt chải đúng chiều
    const nor = geo.attributes.normal.array as Float32Array, uv = new Float32Array(pos.count * 2);
    for (let t = 0; t < tris; t++) {
      const ax = Math.abs(nor[t * 9] + nor[t * 9 + 3] + nor[t * 9 + 6]), ay = Math.abs(nor[t * 9 + 1] + nor[t * 9 + 4] + nor[t * 9 + 7]), az = Math.abs(nor[t * 9 + 2] + nor[t * 9 + 5] + nor[t * 9 + 8]);
      for (let v = 0; v < 3; v++) {
        const x = p[t * 9 + v * 3], y = p[t * 9 + v * 3 + 1], z = p[t * 9 + v * 3 + 2], j = (t * 3 + v) * 2;
        uv[j] = (az > ax && az > ay ? x : z) * 5; uv[j + 1] = (ax >= ay && !(az > ax) ? y : ay > ax && ay >= az ? x : y) * 9;
      }
    }
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.clearGroups();
    for (let k = 0, start = 0; k <= tris; k++) if (k === tris || (k > 0 && kind[order[k]] !== kind[order[k - 1]])) { if (k > start) geo.addGroup(start * 3, (k - start) * 3, kind[order[start]]); start = k; }
    mesh.material = materials(); mesh.userData.surfaced = true;
  });
}
