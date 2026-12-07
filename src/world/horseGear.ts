import * as THREE from "three";
import type { HorseSetLook } from "../profile/types";

/**
 * BỘ GIÁP NGỰA (slot horseSet): giáp đầu + cổ, giáp ngực, giáp lưng / hông, giáp chân, yên có trang trí, sừng / mão / gạc, lửa bờm + đuôi, mắt phát sáng và HÀO QUANG (viền sáng quanh thân + hạt lấp lánh + vòng sáng dưới đất).
 * Chỉ là NGOẠI HÌNH — không đụng tới máu, tốc độ, hitbox của ngựa.
 *
 * Cách dựng (không cần mô hình mới): mỗi miếng giáp là một "lớp vỏ" cắt từ CHÍNH các mặt tam giác của Horse.glb (theo vùng: đầu-cổ / ngực / lưng / chân), phồng ra ngoài vài đơn vị theo pháp tuyến.
 * Lớp vỏ dùng lại đúng 16 morph target của ngựa → chạy, phi, nhảy đều bám sát cơ thể; cùng shader bẻ cổ gặm cỏ (uGraze). Đường nối giữa các tấm giáp phát sáng (tọa độ trọng tâm của từng tam giác).
 * Sừng / mão / gạc / lửa bờm đặt theo các đỉnh "neo" trên đầu, cổ, đuôi — vị trí tính lại mỗi khung hình từ morph.
 * Toạ độ trong `holder` là đơn vị mô hình (1 m ≈ 87 đơn vị); hào quang + hạt nằm ở hệ mét của thân ngựa.
 */
export interface Gear { root: THREE.Group; update(dt: number, t: number, inf: ArrayLike<number>, graze: number): void; dispose(): void }
interface Opts { geo: THREE.BufferGeometry; cat: Uint8Array; S: HorseSetLook; saddle: THREE.Group; uGraze: { value: number }; mesh: THREE.Mesh; parent: THREE.Object3D; scale: number }

const sst = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const rnd = Math.random;

/* ───── hai họa tiết dùng chung: ngọn lửa (hình giọt) + chấm sáng mềm ───── */
let _flame: THREE.CanvasTexture | null = null, _glow: THREE.CanvasTexture | null = null;
function flameTex() {
  if (_flame) return _flame;
  const c = document.createElement("canvas"); c.width = 64; c.height = 128; const x = c.getContext("2d")!;
  const g = x.createLinearGradient(0, 128, 0, 0); g.addColorStop(0, "rgba(255,255,255,0.95)"); g.addColorStop(0.45, "rgba(255,255,255,0.6)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.beginPath(); x.moveTo(32, 2); x.bezierCurveTo(58, 42, 64, 100, 32, 126); x.bezierCurveTo(0, 100, 6, 42, 32, 2); x.fill();
  _flame = new THREE.CanvasTexture(c); _flame.colorSpace = THREE.SRGBColorSpace; return _flame;
}
function glowTex() {
  if (_glow) return _glow;
  const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d")!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.3, "rgba(255,255,255,0.55)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  _glow = new THREE.CanvasTexture(c); _glow.colorSpace = THREE.SRGBColorSpace; return _glow;
}

/** Bẻ cổ gặm cỏ — giống hệt shader của thân ngựa (horses.ts) để lớp giáp không bị tách khỏi cổ. */
const GRAZE_VS = `#include <morphtarget_vertex>
  { float w = smoothstep(40.0, 95.0, transformed.z) * smoothstep(112.0, 128.0, transformed.y), cs = cos(uGraze * w), sn = sin(uGraze * w);
    vec2 d = vec2(transformed.y - 125.0, transformed.z - 45.0);
    transformed.y = 125.0 + d.x * cs - d.y * sn; transformed.z = 45.0 + d.x * sn + d.y * cs; }`;

type Region = "head" | "chest" | "legs" | "torso";
const regionOf = (cy: number, cz: number): Region | null => {
  if (cz > 55 && cy >= 128) return "head";                         // đầu + cổ
  if (cz > 22 && cz <= 75 && cy > 78 && cy < 128) return "chest";   // ngực / vai
  if ((cz > 22 && cy < 80) || (cz < -68 && cy < 100)) return "legs"; // bốn chân
  if (cz <= 40 && cz > -100 && cy >= 112) return "torso";          // lưng + hông
  return null;
};

export function buildGear(o: Opts): Gear {
  const { geo, cat, S, saddle, uGraze, mesh, parent, scale } = o;
  const P = geo.attributes.position, MP = geo.morphAttributes.position, nM = MP.length, nMean = Math.max(1, nM - 1), IDX = geo.index!, nV = P.count, nF = IDX.count / 3;   // morph cuối = tư thế đứng → không tính vào tư thế trung bình
  // tư thế trung bình + pháp tuyến mượt (để phồng lớp vỏ ra ngoài)
  const MX = new Float32Array(nV), MY = new Float32Array(nV), MZ = new Float32Array(nV), NX = new Float32Array(nV), NY = new Float32Array(nV), NZ = new Float32Array(nV);
  for (let i = 0; i < nV; i++) { let x = 0, y = 0, z = 0; for (let m = 0; m < nMean; m++) { x += MP[m].getX(i); y += MP[m].getY(i); z += MP[m].getZ(i); } MX[i] = P.getX(i) + x / nMean; MY[i] = P.getY(i) + y / nMean; MZ[i] = P.getZ(i) + z / nMean; }
  const faces: Record<Region, number[]> = { head: [], chest: [], legs: [], torso: [] }, all: number[] = [];
  for (let f = 0; f < nF; f++) {
    const a = IDX.getX(3 * f), b = IDX.getX(3 * f + 1), c = IDX.getX(3 * f + 2); all.push(f);
    const ux = MX[b] - MX[a], uy = MY[b] - MY[a], uz = MZ[b] - MZ[a], vx = MX[c] - MX[a], vy = MY[c] - MY[a], vz = MZ[c] - MZ[a];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;   // pháp tuyến mặt (theo diện tích) cộng vào 3 đỉnh
    for (const v of [a, b, c]) { NX[v] += nx; NY[v] += ny; NZ[v] += nz; }
    const r = regionOf((MY[a] + MY[b] + MY[c]) / 3, (MZ[a] + MZ[b] + MZ[c]) / 3); if (r) faces[r].push(f);
  }
  for (let i = 0; i < nV; i++) { const l = Math.hypot(NX[i], NY[i], NZ[i]) || 1; NX[i] /= l; NY[i] /= l; NZ[i] /= l; }

  /** Lớp vỏ từ danh sách mặt: không chia sẻ đỉnh (mỗi mặt phẳng riêng, có toạ độ trọng tâm để vẽ đường nối sáng), cùng morph như thân ngựa. */
  const shell = (fs: number[], dOf: (y: number) => number, col: number | null): THREE.BufferGeometry => {
    const n = fs.length * 3, pos = new Float32Array(n * 3), bary = new Float32Array(n * 3), seed = new Float32Array(n), colr = new Float32Array(n * 3), mor = MP.map(() => new Float32Array(n * 3));
    const base = new THREE.Color(col ?? 0xffffff), tmp = new THREE.Color();
    fs.forEach((f, fi) => {
      const s = hash(f + 1);
      for (let k = 0; k < 3; k++) {
        const v = IDX.getX(3 * f + k), j = fi * 3 + k, d = dOf(MY[v]);
        pos[j * 3] = P.getX(v) + NX[v] * d; pos[j * 3 + 1] = P.getY(v) + NY[v] * d; pos[j * 3 + 2] = P.getZ(v) + NZ[v] * d;
        for (let m = 0; m < nM; m++) { mor[m][j * 3] = MP[m].getX(v); mor[m][j * 3 + 1] = MP[m].getY(v); mor[m][j * 3 + 2] = MP[m].getZ(v); }
        bary[j * 3 + k] = 1; seed[j] = s;
        tmp.copy(base).multiplyScalar(0.84 + 0.3 * s); colr[j * 3] = tmp.r; colr[j * 3 + 1] = tmp.g; colr[j * 3 + 2] = tmp.b;
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aBary", new THREE.BufferAttribute(bary, 3)); g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1)); g.setAttribute("color", new THREE.BufferAttribute(colr, 3));
    g.morphAttributes.position = mor.map((a) => new THREE.BufferAttribute(a, 3)); g.morphTargetsRelative = true; g.computeVertexNormals();
    return g;
  };

  const root = new THREE.Group(), holder = new THREE.Group(); holder.scale.setScalar(scale); root.add(holder);
  const uT = { value: 0 }, uGlow = { value: new THREE.Color(S.glow) };
  const disposables: Array<{ dispose(): void }> = [], shells: THREE.Mesh[] = [];

  /* ───── giáp: vật liệu kim loại + đường nối phát sáng ───── */
  const armorMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.5, flatShading: true });
  armorMat.onBeforeCompile = (sh) => {
    sh.uniforms.uGraze = uGraze; sh.uniforms.uT = uT; sh.uniforms.uGlow = uGlow;
    sh.vertexShader = "uniform float uGraze; attribute vec3 aBary; attribute float aSeed; varying vec3 vBary; varying float vSeed;\n" + sh.vertexShader.replace("#include <morphtarget_vertex>", GRAZE_VS + "\n vBary = aBary; vSeed = aSeed;");
    sh.fragmentShader = "uniform float uT; uniform vec3 uGlow; varying vec3 vBary; varying float vSeed;\n" + sh.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      { float e = min(min(vBary.x, vBary.y), vBary.z), w = fwidth(e), line = 1.0 - smoothstep(0.0, max(0.04, w * 2.2), e);
        float on = step(0.4, vSeed), rune = step(0.92, vSeed), pulse = 0.78 + 0.22 * sin(uT * 2.6 + vSeed * 40.0);
        totalEmissiveRadiance += uGlow * (line * on * 1.5 + rune * 0.28) * pulse; }`);
  };
  armorMat.customProgramCacheKey = () => "horseArmorGlow1"; disposables.push(armorMat);
  const addShell = (fs: number[], dOf: (y: number) => number, col: number) => { if (!fs.length) return; const g = shell(fs, dOf, col), m = new THREE.Mesh(g, armorMat); m.frustumCulled = false; m.castShadow = true; holder.add(m); shells.push(m); disposables.push(g); };
  addShell(faces.head, () => 2.8, S.metal);
  addShell(faces.chest, () => 3.4, S.metal);
  addShell(faces.torso, () => 2.4, S.metal2);
  addShell(faces.legs, (y) => 3.1 + 1.4 * (1 - sst(40, 58, y)), S.metal);   // cổ chân phồng hơn thành "ủng giáp"

  /* ───── hào quang: hai lớp viền sáng bám theo hình thân ngựa ───── */
  const rimMat = (op: number) => { const m = new THREE.MeshBasicMaterial({ color: S.aura.color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, side: THREE.BackSide, depthWrite: false, fog: false }); m.onBeforeCompile = (sh) => { sh.uniforms.uGraze = uGraze; sh.vertexShader = "uniform float uGraze;\n" + sh.vertexShader.replace("#include <morphtarget_vertex>", GRAZE_VS); }; m.customProgramCacheKey = () => "horseRimGlow1"; disposables.push(m); return m; };
  for (const [d, op] of [[6, 0.3], [11, 0.13]] as [number, number][]) { const g = shell(all, () => d, null), m = new THREE.Mesh(g, rimMat(op)); m.frustumCulled = false; m.renderOrder = 3; holder.add(m); shells.push(m); disposables.push(g); }

  /* ───── điểm neo (đầu, cổ, đuôi, mắt) chọn từ tư thế trung bình ───── */
  const headV: number[] = []; for (let i = 0; i < nV; i++) if (MZ[i] > 86 && MY[i] > 125) headV.push(i);
  const best = (list: number[], score: (i: number) => number) => { let b = -1, bs = -1e9; for (const i of list) { const s = score(i); if (s > bs) { bs = s; b = i; } } return b; };
  const earR = best(headV.filter((i) => MX[i] > 3), (i) => MY[i]), earL = best(headV.filter((i) => MX[i] < -3), (i) => MY[i]), nose = best(headV, (i) => MZ[i]);
  const crest: number[] = []; for (let z0 = 52; z0 < 104; z0 += 9) { const b = best(Array.from({ length: nV }, (_, i) => i).filter((i) => Math.abs(MX[i]) < 10 && MZ[i] >= z0 && MZ[i] < z0 + 9 && MY[i] > 130), (i) => MY[i]); if (b >= 0) crest.push(b); }   // sống bờm
  const tailV = Array.from({ length: nV }, (_, i) => i).filter((i) => MZ[i] < -125).sort((a, b) => MZ[a] - MZ[b]).filter((_, k) => k % 3 === 0).slice(0, 4);
  const eyesR: number[] = [], eyesL: number[] = []; for (let i = 0; i < nV; i++) if (cat[i] === 5) (MX[i] >= 0 ? eyesR : eyesL).push(i);
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _o = new THREE.Vector3(), _f = new THREE.Vector3(), _q = new THREE.Quaternion();
  let curInf: ArrayLike<number> = [], curGraze = 0;
  const vpos = (i: number, out: THREE.Vector3) => {   // đỉnh i sau morph + bẻ cổ (cùng công thức với shader)
    let x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    for (let m = 0; m < nM; m++) { const w = curInf[m]; if (w) { x += w * MP[m].getX(i); y += w * MP[m].getY(i); z += w * MP[m].getZ(i); } }
    if (curGraze) { const w = sst(40, 95, z) * sst(112, 128, y), c = Math.cos(curGraze * w), s = Math.sin(curGraze * w), dy = y - 125, dz = z - 45; y = 125 + dy * c - dz * s; z = 45 + dy * s + dz * c; }
    return out.set(x, y, z);
  };
  const avg = (list: number[], out: THREE.Vector3) => { out.set(0, 0, 0); for (const i of list) out.add(vpos(i, _c)); return list.length ? out.multiplyScalar(1 / list.length) : out; };

  /* ───── đồ trang trí đầu (theo kiểu): sừng · gạc · mão · mào · sừng đơn ───── */
  const trimMat = new THREE.MeshStandardMaterial({ color: S.trim, roughness: 0.4, metalness: 0.45, flatShading: true, emissive: S.glow, emissiveIntensity: 0.22 }), gemMat = new THREE.MeshBasicMaterial({ color: S.glow }), darkMat = new THREE.MeshStandardMaterial({ color: S.metal2, roughness: 0.4, metalness: 0.5, flatShading: true });
  disposables.push(trimMat, gemMat, darkMat);
  const headG = new THREE.Group(); headG.visible = earR >= 0 && earL >= 0 && nose >= 0; holder.add(headG);
  const part = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => { const p = new THREE.Mesh(g, m); p.position.set(x, y, z); p.rotation.set(rx, ry, rz); p.castShadow = true; headG.add(p); disposables.push(g); return p; };
  const cone = (r: number, h: number, seg = 6) => { const g = new THREE.ConeGeometry(r, h, seg); g.translate(0, h / 2, 0); return g; };
  const cyl = (r0: number, r1: number, h: number, seg = 6) => { const g = new THREE.CylinderGeometry(r1, r0, h, seg); g.translate(0, h / 2, 0); return g; };
  const hs = S.head;
  if (hs === "horned") for (const sx of [-1, 1]) { part(cone(3.6, 26), trimMat, sx * 8, 2, -2, -0.5, 0, -sx * 0.5); part(cone(2.4, 14), trimMat, sx * 14.2, 20, -12, -0.9, 0, -sx * 0.9); part(cyl(4.6, 4.6, 4), darkMat, sx * 8, 0, -2, -0.5, 0, -sx * 0.5); }
  else if (hs === "spike") { part(cone(3.6, 40, 5), trimMat, 0, 2, 14, 0.75, 0, 0); part(cone(2.6, 14, 5), gemMat, 0, 30, 36, 0.75, 0, 0); part(cyl(5.2, 5.2, 4, 7), darkMat, 0, 0, 10, 0.75, 0, 0); }
  else if (hs === "crown") { part(cyl(9.5, 9.5, 4, 10), trimMat, 0, 4, 2, -0.15, 0, 0); for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2; part(cone(1.7, 9 + (k % 2) * 3, 4), trimMat, Math.sin(a) * 9, 7, 2 + Math.cos(a) * 9, 0, 0, 0); } part(new THREE.OctahedronGeometry(2.6), gemMat, 0, 8, 12); }
  else if (hs === "crest") for (let k = 0; k < 4; k++) { const g = new THREE.BoxGeometry(1.8, 11 - k * 1.8, 9); g.translate(0, (11 - k * 1.8) / 2, 0); part(g, k % 2 ? darkMat : trimMat, 0, 4 - k * 0.6, 2 + k * 9, -0.35, 0, 0); }
  else for (const sx of [-1, 1]) { part(cyl(2, 1.4, 30, 5), trimMat, sx * 7, 2, -2, -0.35, 0, -sx * 0.5); for (const [h, y, z, l] of [[0.5, 12, -7, 14], [0.9, 20, -11, 12], [1.2, 27, -15, 9]] as number[][]) part(cyl(1.4, 0.8, l, 5), trimMat, sx * (7 + h * 4.2), y, z, -0.3, 0, -sx * (0.9 + h * 0.4)); }
  const restO = new THREE.Vector3(), restF = new THREE.Vector3();
  if (headG.visible) { curInf = new Array(nM).fill(0); for (let m = 0; m < nMean; m++) (curInf as number[])[m] = 1 / nMean; restO.copy(vpos(earR, _a)).add(vpos(earL, _b)).multiplyScalar(0.5); restF.copy(vpos(nose, _c)).sub(restO).normalize(); }

  /* ───── lửa / ánh sáng ở bờm + đuôi, mắt phát sáng ───── */
  const flames: { g: THREE.Group; v: number; w: number; h: number; ph: number; lean: number }[] = [];
  const mkFlame = (v: number, w: number, h: number, lean: number) => {
    const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ map: flameTex(), color: S.plume ?? S.glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), pg = new THREE.PlaneGeometry(1, 1); pg.translate(0, 0.5, 0); disposables.push(m, pg);
    const a = new THREE.Mesh(pg, m), b = new THREE.Mesh(pg, m); b.rotation.y = Math.PI / 2; g.add(a, b); g.renderOrder = 4; holder.add(g); flames.push({ g, v, w, h, ph: rnd() * 6.28, lean });
  };
  if (S.plume !== null) { crest.forEach((v, k) => mkFlame(v, 15, 26 - k * 1.5, -0.45)); tailV.forEach((v, k) => mkFlame(v, 22, 46 - k * 5, -0.8)); }
  const eyeMat = new THREE.SpriteMaterial({ map: glowTex(), color: S.glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }); disposables.push(eyeMat);
  const eyeR = new THREE.Sprite(eyeMat), eyeL = new THREE.Sprite(eyeMat); eyeR.visible = eyesR.length > 0; eyeL.visible = eyesL.length > 0; holder.add(eyeR, eyeL);

  /* ───── yên: thêm giáp yên, đầu yên + ngọc, cánh yên (nằm cùng nhóm yên → ẩn / hiện / co theo yên) ───── */
  const sadd: THREE.Object3D[] = [], sMat = (c: number, emi = 0) => { const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.4, metalness: 0.5, flatShading: true, emissive: S.glow, emissiveIntensity: emi }); disposables.push(m); return m; };
  const sbox = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material, rx = 0, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d), b = new THREE.Mesh(g, m); b.position.set(x, y, z); b.rotation.set(rx, 0, rz); b.castShadow = true; saddle.add(b); sadd.push(b); disposables.push(g); };
  sbox(0.4, 0.2, 0.05, 0, 0.19, 0.31, sMat(S.metal2), -0.35);                 // yếm đầu yên
  sbox(0.42, 0.04, 0.06, 0, 0.3, 0.27, sMat(S.trim, 0.2), -0.35);             // viền trên
  sbox(0.36, 0.2, 0.05, 0, 0.18, -0.33, sMat(S.metal2), 0.35);                // lưng yên
  for (const sx of [-1, 1]) { sbox(0.05, 0.26, 0.6, sx * 0.34, -0.06, 0, sMat(S.metal), 0, sx * 0.15); sbox(0.02, 0.2, 0.5, sx * 0.375, -0.06, 0, sMat(S.trim, 0.6), 0, sx * 0.15); sbox(0.1, 0.18, 0.04, sx * 0.2, 0.2, -0.36, sMat(S.trim, 0.3), 0.35, sx * -0.5); }
  { const gm = new THREE.OctahedronGeometry(0.045), gem = new THREE.Mesh(gm, new THREE.MeshBasicMaterial({ color: S.glow })); gem.position.set(0, 0.25, 0.33); saddle.add(gem); sadd.push(gem); disposables.push(gm, gem.material as THREE.Material); }

  /* ───── hào quang: vòng sáng dưới đất + hạt lấp lánh quanh thân ───── */
  const ringG = new THREE.RingGeometry(0.95, 1.22, 48), ringM = new THREE.MeshBasicMaterial({ color: S.aura.color, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), ring = new THREE.Mesh(ringG, ringM);
  ring.rotation.x = -Math.PI / 2; ring.scale.set(0.95, 1.9, 1); ring.position.set(0, 0.03, 0.35);
  const poolG = new THREE.PlaneGeometry(3.4, 5.2), poolM = new THREE.MeshBasicMaterial({ map: glowTex(), color: S.aura.color2, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), pool = new THREE.Mesh(poolG, poolM);
  pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.025, 0.35); root.add(pool, ring); disposables.push(ringG, ringM, poolG, poolM);

  const kind = S.aura.kind, N = kind === "snow" ? 80 : kind === "ember" ? 72 : kind === "bolt" ? 42 : 56;
  const ppos = new Float32Array(N * 3), pcol = new Float32Array(N * 3), age = new Float32Array(N), life = new Float32Array(N), pvx = new Float32Array(N), pvy = new Float32Array(N), pvz = new Float32Array(N), pa = new Float32Array(N), pr = new Float32Array(N), pk = new Float32Array(N);
  const c1 = new THREE.Color(S.aura.color), c2 = new THREE.Color(S.aura.color2), cc = new THREE.Color();
  const CZ = 0.35;   // giữa thân ngựa theo trục z (m)
  const spawn = (i: number, first: boolean) => {
    pk[i] = rnd(); pa[i] = rnd() * 6.283; pr[i] = 0.55 + rnd() * 0.55; age[i] = first ? rnd() * 2 : 0;
    const bx = (rnd() - 0.5) * 1.0, bz = CZ + (rnd() - 0.5) * 2.5;
    if (kind === "ember") { life[i] = 1.2 + rnd() * 1.4; ppos[i * 3] = bx; ppos[i * 3 + 1] = 0.1 + rnd() * 1.3; ppos[i * 3 + 2] = bz; pvx[i] = (rnd() - 0.5) * 0.3; pvy[i] = 0.5 + rnd() * 0.7; pvz[i] = -0.3 - rnd() * 0.4; }
    else if (kind === "snow") { life[i] = 3 + rnd() * 2; ppos[i * 3] = (rnd() - 0.5) * 2.4; ppos[i * 3 + 1] = first ? rnd() * 2.6 : 2.5 + rnd() * 0.4; ppos[i * 3 + 2] = CZ + (rnd() - 0.5) * 3.2; pvx[i] = (rnd() - 0.5) * 0.2; pvy[i] = -0.35 - rnd() * 0.3; pvz[i] = (rnd() - 0.5) * 0.2; }
    else if (kind === "leaf") { life[i] = 2.5 + rnd() * 2; ppos[i * 3] = bx * 1.4; ppos[i * 3 + 1] = 0.1 + rnd() * 1.2; ppos[i * 3 + 2] = bz; pvx[i] = 0; pvy[i] = 0.22 + rnd() * 0.25; pvz[i] = (rnd() - 0.5) * 0.2; }
    else if (kind === "bolt") { life[i] = 0.08 + rnd() * 0.22; const a = rnd() * 6.283; ppos[i * 3] = Math.cos(a) * (0.35 + rnd() * 0.25); ppos[i * 3 + 1] = 0.1 + rnd() * 1.9; ppos[i * 3 + 2] = bz; pvx[i] = pvy[i] = pvz[i] = 0; }
    else if (kind === "void") { life[i] = 2.2 + rnd() * 1.8; pr[i] = 0.9 + rnd() * 0.5; pvy[i] = 0.1 + rnd() * 0.25; pvx[i] = (rnd() < 0.5 ? -1 : 1) * (0.8 + rnd() * 1.1); ppos[i * 3 + 1] = 0.1 + rnd() * 0.6; }
    else { life[i] = 1.3 + rnd() * 1.6; const a = rnd() * 6.283; pr[i] = 0.55 + rnd() * 0.5; ppos[i * 3] = Math.cos(a) * pr[i]; ppos[i * 3 + 1] = 0.15 + rnd() * 2.1; ppos[i * 3 + 2] = bz; pvx[i] = pvy[i] = pvz[i] = 0; }   // star
  };
  for (let i = 0; i < N; i++) spawn(i, true);
  const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.BufferAttribute(ppos, 3)); pg.setAttribute("color", new THREE.BufferAttribute(pcol, 3));
  const SZ: Record<string, number> = { ember: 0.1, snow: 0.085, star: 0.13, leaf: 0.09, bolt: 0.12, void: 0.1 };
  const pm = new THREE.PointsMaterial({ size: SZ[kind] ?? 0.1, map: glowTex(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, fog: false }), pts = new THREE.Points(pg, pm); pts.frustumCulled = false; pts.renderOrder = 5; root.add(pts); disposables.push(pg, pm);
  const stepParticles = (dt: number, t: number) => {
    for (let i = 0; i < N; i++) {
      age[i] += dt; if (age[i] >= life[i]) spawn(i, false);
      const u = age[i] / life[i], x = i * 3;
      if (kind === "ember") { ppos[x] += (pvx[i] + Math.sin(t * 3 + pa[i]) * 0.15) * dt; ppos[x + 1] += pvy[i] * dt; ppos[x + 2] += pvz[i] * dt; }
      else if (kind === "snow") { ppos[x] += (pvx[i] + Math.sin(t * 0.9 + pa[i]) * 0.18) * dt; ppos[x + 1] += pvy[i] * dt; ppos[x + 2] += pvz[i] * dt; if (ppos[x + 1] < 0.02) age[i] = life[i]; }
      else if (kind === "leaf") { ppos[x] += Math.sin(t * 1.4 + pa[i]) * 0.25 * dt; ppos[x + 1] += pvy[i] * dt; ppos[x + 2] += pvz[i] * dt; }
      else if (kind === "void") { pa[i] += pvx[i] * dt; const r = pr[i] * (1 - 0.45 * u); ppos[x] = Math.cos(pa[i]) * r * 0.75; ppos[x + 2] = CZ + Math.sin(pa[i]) * r * 1.5; ppos[x + 1] += pvy[i] * dt; }
      else if (kind === "star") { const a = pa[i] + t * 0.35 * (pk[i] > 0.5 ? 1 : -1); ppos[x] = Math.cos(a) * pr[i]; ppos[x + 2] = CZ + Math.sin(a) * pr[i] * 1.7; ppos[x + 1] += Math.sin(t + pa[i]) * 0.05 * dt; }
      const f = kind === "bolt" ? (rnd() < 0.7 ? 1 : 0.25) : Math.pow(Math.sin(Math.PI * Math.min(1, u)), 0.7) * (kind === "star" ? 0.6 + 0.4 * Math.sin(t * 6 + pa[i] * 3) : 1);
      cc.copy(c1).lerp(c2, pk[i]).multiplyScalar(f); pcol[x] = cc.r; pcol[x + 1] = cc.g; pcol[x + 2] = cc.b;
    }
    (pg.attributes.position as THREE.BufferAttribute).needsUpdate = true; (pg.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  };

  root.userData.gear = true; parent.add(root);
  stepParticles(0, 0);
  return {
    root,
    update(dt, t, inf, graze) {
      uT.value = t; curInf = inf; curGraze = graze;
      holder.position.copy(mesh.position);
      for (const m of shells) { const mi = m.morphTargetInfluences; if (mi) for (let k = 0; k < nM; k++) mi[k] = inf[k] ?? 0; }
      if (headG.visible) {   // đầu: gốc giữa hai tai, xoay theo hướng mõm so với lúc đứng yên
        _o.copy(vpos(earR, _a)).add(vpos(earL, _b)).multiplyScalar(0.5); _f.copy(vpos(nose, _c)).sub(_o).normalize();
        headG.position.copy(_o); headG.quaternion.setFromUnitVectors(restF, _f);
      }
      for (const f of flames) {
        vpos(f.v, f.g.position); const k = 0.85 + 0.3 * Math.sin(t * 9 + f.ph) + 0.12 * Math.sin(t * 17 + f.ph * 2);
        f.g.scale.set(f.w * (0.85 + 0.2 * Math.sin(t * 7 + f.ph)), f.h * k, f.w); f.g.rotation.x = f.lean + 0.08 * Math.sin(t * 5 + f.ph);
      }
      if (eyeR.visible) { avg(eyesR, eyeR.position); eyeR.position.x += 2; eyeR.scale.setScalar(15 + 3 * Math.sin(t * 4)); }
      if (eyeL.visible) { avg(eyesL, eyeL.position); eyeL.position.x -= 2; eyeL.scale.setScalar(15 + 3 * Math.sin(t * 4 + 1)); }
      ringM.opacity = 0.3 + 0.12 * Math.sin(t * 2.2); ring.scale.setScalar(1); ring.scale.set(0.95 + 0.04 * Math.sin(t * 2.2), 1.9 + 0.08 * Math.sin(t * 2.2), 1); poolM.opacity = 0.3 + 0.1 * Math.sin(t * 1.6 + 1);
      stepParticles(dt, t);
    },
    dispose() {
      root.removeFromParent(); for (const s of sadd) s.removeFromParent();
      for (const d of disposables) d.dispose();
    },
  };
}
