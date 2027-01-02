import * as THREE from "three";
import { lt } from "../i18n/logs";
import { emit } from "../events";
import { myLook, cleanLook } from "../profile/apply";
import { emptyLook, type LookData } from "../profile/look";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { scene, camera } from "./scene";
import { hb, vn } from "./vxutil";
import { ISLE, STEP, H, groundAt, walkable, canStep, slopeAt, PADS, PREC, CAMP, inRect, dist6, limit } from "./island";
import { wallsNear } from "./map";
import { me, entities } from "./characters";
import { RID } from "./riders";
import type { Entity } from "../types";
import { G } from "../state";
import { NET, isHuman } from "../net/state";
import { CINE } from "./cineState";
import { HORSE_GLB_B64 } from "./horseGlb";
import { W, MV, resetNade, baseMaxHp } from "../weaponState";
import { PLAYER_SPEED, COMBAT, ALTITUDE as ALT } from "../config";
import { newFrostU, setFrost, injectFrost, type FrostU } from "./frost";
import { burst, bloodPool } from "./fx";
import { hooks } from "../gameplay/combat";
import { sfx, horseVoice, warmHorseVoices } from "../audio";
import { toast } from "../ui/dom";
import { locale } from "../i18n";
import type { HorseCoatLook, HorseSetLook, SaddleLook } from "../profile/types";
import { buildGear, type Gear } from "./horseGear";
import { smoothHorse, injectCoat, leatherMap, buildHair, buildHooves, buildEyes } from "./horseSkin";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/**
 * NGỰA HOANG: HORSE.count con rải ngẫu nhiên khắp đảo (mỗi lần vào game một kiểu), mỗi con một màu lông.
 * Mô hình = Horse.glb của three.js (examples/webgl_morphtargets_horse — model by mirada, rome.mrdoob.com), nhúng sẵn trong horseGlb.ts.
 * File chỉ có 1 chu kỳ PHI NƯỚC ĐẠI (15 morph target) nên:
 *   · đứng yên = tư thế TRUNG BÌNH của cả chu kỳ (chân dưới thân) · đi bộ / nước kiệu = tư thế trung bình + biên độ nhỏ / vừa của chu kỳ · phi = biên độ 1,0
 *   · gặm cỏ = shader bẻ cổ + đầu xuống (uGraze) · màu lông = tô lại màu đỉnh theo 6 vùng (thân, bờm/đuôi, chóp, móng, mõm, mắt)
 * Bộ não: đứng yên → gặm cỏ / đi / nước kiệu / thỉnh thoảng phi, tự tránh nước, cây, nhà, dốc quá 1 khối. Chỉnh ở HORSE và COATS.
 */
export const HORSE = {
  count: 22, minGap: 38, roam: 34, walk: 1.5, trot: 3.8, gallop: 8, scale: 0.0115, size: 1.18, drawDist: 320,
  hp: 140,           // máu ngựa: trúng đạn / lựu đạn mất máu, hết máu thì ngã chết
  bleedDps: 1,       // máu mất mỗi giây khi còn đang chảy máu (vết thương)
  tameTime: 1.6,     // giây thu phục (bấm E gần ngựa hoang)
  mountTime: 0.6,    // giây leo lên yên
  reach: 2.7,        // khoảng cách tối đa tới thân ngựa để bấm E
  hpMul: 3,          // cưỡi ngựa: máu người chơi (tối đa + hiện tại) nhân lên
  rideMul: 3,        // tốc độ tối đa khi cưỡi = PLAYER_SPEED × rideMul
  rideAccel: 4,      // m/s² — bắt đầu ngang tốc độ chạy bộ rồi tăng dần tới tối đa
  jumpV: 8,          // vận tốc nhảy (m/s) — Space khi đang cưỡi
  gravity: 26,       // trọng lực của ngựa lúc nhảy (đỉnh nhảy ≈ jumpV²/2g ≈ 1,2 m)
  maxRise: 2.1,      // bậc đất / vật cản cao tối đa (m) mà ngựa nhảy lên được
  autoMin: 0.85,     // tự nhảy qua vật cản khi tốc độ ≥ 85 % tốc độ tối đa (đang đà chạy x3)
};

interface Coat { name: string; body: number; mane: number; light: number; hoof: number; muzzle: number; legs?: number; dapple?: number; patch?: number }
export const COATS: Coat[] = [
  { name: "Ngựa đen", body: 0x17171b, mane: 0x09090b, light: 0x2a2a30, hoof: 0x050505, muzzle: 0x26262b },
  { name: "Ngựa trắng", body: 0xefefeb, mane: 0xdedcd4, light: 0xffffff, hoof: 0x8a8478, muzzle: 0xd9a9a5 },
  { name: "Ngựa xám", body: 0x8c9096, mane: 0x4c4f55, light: 0xb0b3b8, hoof: 0x222222, muzzle: 0x5d6066, dapple: 0x767a81 },
  { name: "Ngựa nâu", body: 0x7b4a2b, mane: 0x15100c, light: 0x2b2018, hoof: 0x0c0907, muzzle: 0x2a1d16, legs: 0x1d1511 },
  { name: "Ngựa nâu đỏ", body: 0xa0521f, mane: 0x6b3213, light: 0xd8a566, hoof: 0x2a1a10, muzzle: 0x7a4020 },
  { name: "Ngựa nâu sẫm", body: 0x4b2f20, mane: 0x1a110b, light: 0x2b1c12, hoof: 0x0a0705, muzzle: 0x20150e, legs: 0x2a1b12 },
  { name: "Ngựa vàng kem", body: 0xd6b06a, mane: 0xf5eddb, light: 0xffffff, hoof: 0x6a5a40, muzzle: 0xc89a8a },
  { name: "Ngựa đốm nâu trắng", body: 0xf0ece4, mane: 0x3b2416, light: 0xf0ece4, hoof: 0x4a4036, muzzle: 0xd9b0a6, patch: 0x6a3d22 },
  { name: "Ngựa xám bạc", body: 0xc4c7cb, mane: 0x6a6e74, light: 0xe6e8ea, hoof: 0x2a2a2a, muzzle: 0x8a8d92, dapple: 0xa0a4a9 },
  { name: "Ngựa đen vớ trắng", body: 0x1a1a1e, mane: 0x09090b, light: 0xf1efe8, hoof: 0x6a6258, muzzle: 0x2a2a30, legs: 0xf1efe8 },
  { name: "Ngựa vàng nâu", body: 0xb88a4e, mane: 0x15110e, light: 0x2a2018, hoof: 0x0c0907, muzzle: 0x2a1d16, legs: 0x1c1612 },
];

/* ───── nạp Horse.glb (một lần) ───── */
interface Rig { nM: number; geo: THREE.BufferGeometry; cat: Uint8Array; meanY: Float32Array; times: Float32Array; vals: Float32Array; nT: number; dur: number }
let RIG: Rig | null = null, loadFailed = false;
let rigWaiters: Array<(ok: boolean) => void> = [];   // chợ / phòng thay đồ chờ mô hình ngựa nạp xong (khai báo TRƯỚC hàm load bên dưới)
const rigDone = (ok: boolean) => { const w = rigWaiters; rigWaiters = []; for (const f of w) f(ok); };
// 6 màu đỉnh gốc của file (tuyến tính): thân · móng · mõm · bờm/đuôi · chóp (trán/đuôi) · mắt
const CAT_COL = [[0.38, 0.11, 0.04], [0.1, 0.02, 0.01], [0.11, 0.04, 0.04], [0.05, 0.01, 0.01], [0.52, 0.28, 0.15], [0.04, 0.01, 0.01]];
(function load() {
  try {
    const bin = atob(HORSE_GLB_B64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    new GLTFLoader().parse(u8.buffer, "", (gltf) => {
      const mesh = gltf.scene.children[0] as THREE.Mesh, geo = mesh.geometry, clip = gltf.animations[0], tr = clip.tracks[0];
      const P = geo.attributes.position, C = geo.attributes.color, mp = geo.morphAttributes.position, nT = mp.length, cat = new Uint8Array(P.count), meanY = new Float32Array(P.count);
      for (let i = 0; i < P.count; i++) {
        let best = 0, bd = 9;
        for (let k = 0; k < CAT_COL.length; k++) { const d = Math.abs(C.getX(i) - CAT_COL[k][0]) + Math.abs(C.getY(i) - CAT_COL[k][1]) + Math.abs(C.getZ(i) - CAT_COL[k][2]); if (d < bd) { bd = d; best = k; } }
        cat[i] = best; let s = 0; for (let k = 0; k < nT; k++) s += P.getY(i) + mp[k].getY(i); meanY[i] = s / nT;
      }
      geo.morphAttributes.position.push(new THREE.BufferAttribute(standTarget(P, mp), 3));   // morph thứ 16 = TƯ THẾ ĐỨNG (chân thẳng, đuôi cụp)
      const fine = smoothHorse(geo, cat, meanY);   // bo mịn lưới + thêm thuộc tính cho map
      RIG = { nM: nT + 1, ...fine, times: tr.times as Float32Array, vals: tr.values as Float32Array, nT, dur: clip.duration };
      rigDone(true);
    }, (e) => { loadFailed = true; console.warn("[horses] không đọc được Horse.glb", e); rigDone(false); });
  } catch (e) { loadFailed = true; console.warn("[horses] lỗi nạp Horse.glb", e); rigDone(false); }
})();


/**
 * TƯ THẾ ĐỨNG: file chỉ có chu kỳ phi nên tư thế trung bình có chân trước vẹo (móng lùi, gối đưa ra trước) và đuôi bay ngang.
 * Dựng thêm 1 morph target: bốn chân thẳng đứng (dịch z từng đỉnh chân về đường thẳng) + đuôi cụp xuống quanh gốc đuôi. Trả về độ lệch so với mô hình gốc.
 */
const FZ: [number, number][] = [[22, 42.5], [30, 43.5], [38, 48], [54, 59.5], [62, 57], [68, 59], [95, 52]], FT = 52;      // đường tâm chân trước (z theo độ cao) của tư thế trung bình · z đích
const HZ: [number, number][] = [[22, -85], [30, -87], [36, -91.5], [44, -88], [66, -96], [78, -98], [95, -90]], HT = -92;   // chân sau
const TAIL_Y = 135, TAIL_Z = -98, TAIL_DROOP = 1.18;                                                                        // gốc đuôi · góc cụp (≈ 68°)
const ssm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const polyAt = (A: [number, number][], y: number) => { if (y <= A[0][0]) return A[0][1]; for (let i = 1; i < A.length; i++) if (y <= A[i][0]) return A[i - 1][1] + (A[i][1] - A[i - 1][1]) * (y - A[i - 1][0]) / (A[i][0] - A[i - 1][0]); return A[A.length - 1][1]; };
function standTarget(P: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, mp: (THREE.BufferAttribute | THREE.InterleavedBufferAttribute)[]) {
  const n = P.count, out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    let mx = 0, my = 0, mz = 0; for (const t of mp) { mx += t.getX(i); my += t.getY(i); mz += t.getZ(i); }
    const x0 = P.getX(i), y0 = P.getY(i), z0 = P.getZ(i), x = x0 + mx / mp.length; let y = y0 + my / mp.length, z = z0 + mz / mp.length;   // đỉnh ở tư thế trung bình
    if (y < 100) {
      const w = 1 - ssm(70, 98, y);                                                // chỉ phần chân (dưới ~70), mờ dần lên thân
      if (z > 20 && z < 100) z += (FT - polyAt(FZ, y)) * w;                        // chân trước: dựng thẳng đứng
      else if (z < -60 && z > -125) z += (HT - polyAt(HZ, y)) * w;                 // chân sau: duỗi gần thẳng
    }
    if (z < -100 && y > 100) {                                                     // đuôi: cụp xuống, càng xa gốc càng cụp
      const k = TAIL_DROOP * ssm(-100, -135, z), u = TAIL_Z - z, v = y - TAIL_Y, c = Math.cos(k), sn = Math.sin(k);
      z = TAIL_Z - (u * c + v * sn); y = TAIL_Y + (-u * sn + v * c);
    }
    out[i * 3] = x - x0; out[i * 3 + 1] = y - y0; out[i * 3 + 2] = z - z0;
  }
  return out;
}

/** Tô lại màu đỉnh theo màu lông (mỗi con một bản geometry riêng); ranh giới giữa các vùng chuyển mềm. */
function paint(geo: THREE.BufferGeometry, R: Rig, c: Coat, seed: number) {
  const P = geo.attributes.position, Wt = geo.attributes.aW.array, col = new Float32Array(P.count * 3), t = new THREE.Color(), t2 = new THREE.Color();
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), low = 1 - THREE.MathUtils.smoothstep(R.meanY[i], 60, 72);   // phần chân dưới
    t.setHex(c.body);
    if (c.patch) t.lerp(t2.setHex(c.patch), THREE.MathUtils.smoothstep(vn(x / 42 + 3, y / 42, z / 42, seed), 0.46, 0.6));   // mảng đốm lớn
    else if (c.dapple) t.lerp(t2.setHex(c.dapple), THREE.MathUtils.smoothstep(vn(x / 9, y / 9, z / 9, seed), 0.52, 0.72));   // đốm tròn nhỏ
    else if (((c.body >> 8) & 255) > 180) t.multiplyScalar(1 - 0.22 * THREE.MathUtils.smoothstep(vn(x / 11, y / 11, z / 11, seed), 0.5, 0.75));
    if (c.legs !== undefined) t.lerp(t2.setHex(c.legs), low);
    const hex = [0, c.hoof, c.muzzle, c.mane, c.light, new THREE.Color(c.body).multiplyScalar(0.55).getHex()];   // quanh mắt: da sẫm, mắt là lưới riêng
    let r = 0, g = 0, b = 0, sum = 0;
    for (let k = 0; k < 6; k++) {
      const w = Wt[i * 6 + k] ** 3; if (!w) continue;
      const q = k === 0 ? t : t2.setHex(k === 4 && geo.attributes.aRest.getZ(i) < -95 ? c.mane : hex[k]);   // chóp đuôi cùng màu đuôi
      r += q.r * w; g += q.g * w; b += q.b * w; sum += w;
    }
    const j = (1 + (vn(x / 16, y / 16, z / 16, seed + 4) - 0.5) * 0.14) / sum;   // loang sáng tối nhẹ
    col[i * 3] = Math.min(1, r * j); col[i * 3 + 1] = Math.min(1, g * j); col[i * 3 + 2] = Math.min(1, b * j);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
}

// độ lệch chạm đất theo biên độ a (đo sẵn: trung bình đáy mô hình qua 15 khung; đơn vị mô hình)
const YOFF_A = [0, 0.2, 0.4, 0.55, 0.7, 1], YOFF_V = [24.1, 22.5, 19.0, 16.3, 13.6, 7.5];
function yOff(a: number) { for (let i = 1; i < YOFF_A.length; i++) if (a <= YOFF_A[i]) return THREE.MathUtils.lerp(YOFF_V[i - 1], YOFF_V[i], (a - YOFF_A[i - 1]) / (YOFF_A[i] - YOFF_A[i - 1])); return YOFF_V[YOFF_V.length - 1]; }

/** Lưng ngựa chỗ đặt yên cao / thấp hơn lúc đứng bao nhiêu (m) ở đúng khung hình này — yên + người cưỡi bám theo, không lún vào thân. */
let backCache: { v: number[]; stand: number } | null = null;
function backLift(mesh: THREE.Mesh) {
  const g = RIG!.geo, P = g.attributes.position, MP = g.morphAttributes.position, inf = mesh.morphTargetInfluences!;
  if (!backCache) {   // các đỉnh sống lưng dưới yên (yên ở z = 0 của gốc ⇔ z = -25 trên mô hình)
    const R = g.attributes.aRest, near: number[] = [];
    for (let i = 0; i < R.count; i++) if (Math.abs(R.getX(i)) < 9 && Math.abs(R.getZ(i) + 25) < 22 && R.getY(i) > 70) near.push(i);
    const top = Math.max(...near.map((i) => R.getY(i))), v = near.filter((i) => R.getY(i) > top - 7);
    backCache = { v, stand: (v.reduce((t, i) => t + R.getY(i), 0) / v.length) * HORSE.scale - yOff(0) * HORSE.scale };
  }
  let sum = 0;
  for (const i of backCache.v) { let y = P.getY(i); for (let k = 0; k < MP.length; k++) if (inf[k]) y += inf[k] * MP[k].getY(i); sum += y; }
  return (sum / backCache.v.length) * HORSE.scale + mesh.position.y - backCache.stand;
}

function makeHorse(R: Rig, c: Coat, seed: number) {
  const geo = R.geo.clone(); paint(geo, R, c, seed);
  const uGraze = { value: 0 }, uF = newFrostU();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0 });
  m.onBeforeCompile = (sh) => {   // gặm cỏ: bẻ cổ + đầu xuống quanh khớp vai (sau khi morph đã áp) — góc dồn dần từ gốc cổ tới mõm
    sh.uniforms.uGraze = uGraze;
    sh.vertexShader = "uniform float uGraze;\n" + sh.vertexShader.replace("#include <morphtarget_vertex>", `#include <morphtarget_vertex>
      { float w = smoothstep(40.0, 95.0, transformed.z) * smoothstep(112.0, 128.0, transformed.y), cs = cos(uGraze * w), sn = sin(uGraze * w);
        vec2 d = vec2(transformed.y - 125.0, transformed.z - 45.0);
        transformed.y = 125.0 + d.x * cs - d.y * sn; transformed.z = 45.0 + d.x * sn + d.y * cs; }`);
    injectCoat(sh);
    injectFrost(sh, uF, 0.12);   // băng giá phủ từng ô trên lông ngựa khi ở trên núi cao lâu (toạ độ đỉnh theo đơn vị mô hình ≈ 87 đơn vị / mét → ô ≈ 10 cm)
  };
  m.customProgramCacheKey = () => "horseCoatFrost2";
  const mesh = new THREE.Mesh(geo, m); mesh.castShadow = true; mesh.receiveShadow = true; mesh.scale.setScalar(HORSE.scale); mesh.frustumCulled = false;   // morph + shader làm bounding sphere sai → tắt culling (chỉ 11 con)
  const root = new THREE.Group(); root.rotation.order = "YXZ"; root.add(mesh); root.scale.setScalar(HORSE.size);   // lưng ≈ 1,65 m cho cân với người
  const hm = new THREE.MeshStandardMaterial({ color: c.mane, vertexColors: true, roughness: 0.45, side: THREE.DoubleSide });
  hm.onBeforeCompile = (sh) => {
    sh.uniforms.uGraze = uGraze;
    sh.vertexShader = "uniform float uGraze;\n" + sh.vertexShader.replace("#include <morphtarget_vertex>", `#include <morphtarget_vertex>
      { float w = smoothstep(40.0, 95.0, transformed.z) * smoothstep(112.0, 128.0, transformed.y), cs = cos(uGraze * w), sn = sin(uGraze * w);
        vec2 d = vec2(transformed.y - 125.0, transformed.z - 45.0);
        transformed.y = 125.0 + d.x * cs - d.y * sn; transformed.z = 45.0 + d.x * sn + d.y * cs; }`);
  };
  hm.customProgramCacheKey = () => "horseHair1";
  const hair = new THREE.Mesh(buildHair(R.geo, R.cat), hm); hair.name = "hair"; hair.frustumCulled = false;
  hair.morphTargetInfluences = mesh.morphTargetInfluences; hair.morphTargetDictionary = mesh.morphTargetDictionary; mesh.add(hair);
  const EG = buildEyes(R.geo, R.cat), uT = { value: 0 }, uPop = { value: 0 }, DS = THREE.DoubleSide;
  mesh.userData.eyePop = uPop;   // giáp đầu dày: đẩy mắt nổi ra
  for (const [name, g, m] of [
    ["eye", EG.eye, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, side: DS })],
    ["lid", EG.lid, new THREE.MeshStandardMaterial({ vertexColors: true, color: c.body, roughness: 0.6, side: DS })],
    ["glint", EG.glint, new THREE.MeshBasicMaterial({ color: 0xffffff, side: DS })],
    ["eyefire", EG.fire, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: DS })],
  ] as const) {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uGraze = uGraze; sh.uniforms.uT = uT; sh.uniforms.uPop = uPop;
      sh.vertexShader = "uniform float uGraze, uT, uPop;\n" + sh.vertexShader.replace("#include <morphtarget_vertex>", `#include <morphtarget_vertex>
        transformed.x += sign(position.x) * uPop;
        ${name === "eyefire" ? "{ float k = 1.0 - color.r / 0.55; transformed.y += sin(uT * 11.0 + transformed.z * 0.45 + transformed.x) * 1.8 * k; transformed.z += sin(uT * 7.0 + transformed.y * 0.6) * k; }" : ""}
        { float w = smoothstep(40.0, 95.0, transformed.z) * smoothstep(112.0, 128.0, transformed.y), cs = cos(uGraze * w), sn = sin(uGraze * w);
          vec2 d = vec2(transformed.y - 125.0, transformed.z - 45.0);
          transformed.y = 125.0 + d.x * cs - d.y * sn; transformed.z = 45.0 + d.x * sn + d.y * cs; }`);
    };
    m.customProgramCacheKey = () => "horseEye-" + name;
    const e = new THREE.Mesh(g, m); e.name = name; e.frustumCulled = false; e.visible = name !== "eyefire";
    if (name === "eyefire") e.onBeforeRender = () => { uT.value = performance.now() / 1000; };
    e.morphTargetInfluences = mesh.morphTargetInfluences; e.morphTargetDictionary = mesh.morphTargetDictionary; mesh.add(e);
  }
  const HG = buildHooves(R.geo, R.cat);
  for (const [name, g, color, rough] of [["hoof", HG.hoof, c.hoof, 0.32], ["feather", HG.feather, c.legs ?? c.body, 0.55]] as const) {
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: new THREE.Color(color).lerp(new THREE.Color(0x8a7a68), name === "hoof" ? 0.45 : 0), vertexColors: true, roughness: rough, side: THREE.DoubleSide }));
    m.name = name; m.frustumCulled = false; m.morphTargetInfluences = mesh.morphTargetInfluences; m.morphTargetDictionary = mesh.morphTargetDictionary; mesh.add(m);
  }
  // yên ngựa (chỉ hiện sau khi thu phục): đệm đỏ + yên da + bàn đạp
  const saddle = new THREE.Group(), sm = (c: number) => { const mt = new THREE.MeshStandardMaterial({ color: c, roughness: 0.62, map: leatherMap, bumpMap: leatherMap, bumpScale: 0.6 }); mt.onBeforeCompile = (sh) => injectFrost(sh, uF, 14, 0.4); mt.customProgramCacheKey = () => "saddleFrost1"; return mt; };
  const sb = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => { const b = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * 0.45), sm(c)); b.userData.orig = c;
    if (w > 0.42) {   // uốn đệm / thân yên ôm sống lưng, mép rủ xuống hai bên
      b.geometry.dispose(); b.geometry = new THREE.BoxGeometry(w, h, d, 16, 4, 12);
      const p = b.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) { const u = (2 * p.getX(i)) / w, v = (2 * p.getZ(i)) / d; p.setY(i, p.getY(i) - 0.17 * u * u * (h < 0.1 ? 1 : 0.5) + 0.035 * v * v); p.setX(i, p.getX(i) * (1 - 0.12 * v * v * v * v)); }
      b.geometry.computeVertexNormals();
    }
    b.position.set(x, y, z); b.castShadow = true; saddle.add(b); };
  sb(0.66, 0.05, 0.86, 0, 0, 0, 0xa01818); sb(0.46, 0.09, 0.62, 0, 0.07, -0.02, 0x5a2f14); sb(0.4, 0.15, 0.1, 0, 0.14, -0.3, 0x4a2410); sb(0.4, 0.1, 0.1, 0, 0.12, 0.26, 0x4a2410);
  for (const sx of [-1, 1]) { sb(0.04, 0.2, 0.05, sx * 0.5, -0.08, 0, 0x2a1a10); sb(0.1, 0.03, 0.12, sx * 0.55, -0.2, 0.02, 0x7a7a80); }   // dây + bàn đạp đặt ngoài thân ngựa, ngang chân người cưỡi
  saddle.position.set(0, 1.36, 0); saddle.visible = false; root.add(saddle);
  return { root, mesh, uGraze, saddle, uF };
}
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/* ───── chọn chỗ đứng ngẫu nhiên ───── */
function wallNear(x: number, z: number, r: number) {
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [cx, cz, w, d] of wallsNear(x + a * 8, z + b * 8)) {
    const nx = Math.max(cx - w / 2, Math.min(x, cx + w / 2)), nz = Math.max(cz - d / 2, Math.min(z, cz + d / 2));
    if (Math.hypot(x - nx, z - nz) < r) return true;
  }
  return false;
}
/** Vật cản tại (x,z) bán kính r: trả về hộp [cx, cz, rộng, sâu] hoặc null. */
function wallHit(x: number, z: number, r: number): [number, number, number, number] | null {
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const w of wallsNear(x + a * 8, z + b * 8)) {
    const [cx, cz, ww, dd] = w, nx = Math.max(cx - ww / 2, Math.min(x, cx + ww / 2)), nz = Math.max(cz - dd / 2, Math.min(z, cz + dd / 2));
    if (Math.hypot(x - nx, z - nz) < r) return w;
  }
  return null;
}
/** Vật cản nhỏ (gốc cây, thùng, hòm, bia…) thì nhảy qua được; tường / nhà dài thì không. */
const jumpable = (w: [number, number, number, number]) => w[2] <= 3.6 && w[3] <= 3.6;
function goodSpot(x: number, z: number) {
  if (!walkable(x, z)) return false;
  const ix = Math.floor(x), iz = Math.floor(z), h = H(ix, iz);
  if (h < 1 || h > 36) return false;                                                   // không đứng sát mép nước / không lên đỉnh núi tuyết
  if (dist6(x, z) > limit(x, z) - 14) return false;                                    // cách bờ biển
  if (Math.hypot(x - CAMP[0], z - CAMP[1]) < 22 || inRect(x, z, PREC, 12)) return false;   // không đè lên trại lửa / thánh địa
  if (PADS.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + 7)) return false;          // không vào công trình / ao
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (slopeAt(ix + a, iz + b) > 1 || !walkable(x + a, z + b)) return false;   // chỗ bằng phẳng khô ráo
  if (wallNear(x, z, 2.6)) return false;
  let free = 0; for (let k = 0; k < 8; k++) { const an = (k / 8) * Math.PI * 2, tx = x + Math.cos(an) * 6, tz = z + Math.sin(an) * 6; if (walkable(tx, tz) && !wallNear(tx, tz, 1.2) && canStep(x, z, groundAt(x, z), tx, tz)) free++; }
  return free >= 5;                                                                    // không kẹt giữa rừng rậm
}
function pickSpots(n: number): [number, number][] {
  const out: [number, number][] = []; let gap = HORSE.minGap;
  for (let tries = 0; out.length < n && tries < 20000; tries++) {
    if (tries && tries % 1500 === 0) gap = Math.max(12, gap - 8);                      // khó tìm chỗ thì nới dần khoảng cách tối thiểu
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * ISLE * 0.95, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (out.some((p) => Math.hypot(p[0] - x, p[1] - z) < gap) || !goodSpot(x, z)) continue;
    out.push([x, z]);
  }
  return out;
}

/* ───── bầy ngựa ───── */
interface Horse { name: string; root: THREE.Group; mesh: THREE.Mesh; uGraze: { value: number }; uF: FrostU; cold: number; x: number; y: number; z: number; rot: number; hx: number; hz: number; st: 0 | 1 | 2 | 3 | 4; t: number; tx: number; tz: number; clk: number; a: number; graze: number; pitch: number; sp: number; seed: number;
  hp: number; dead: boolean; deadT: number; side: number; tamed: boolean; tameT: number; autoT: number; rider: boolean; mt: number; bleedT: number; bleedAcc: number; wl: [number, number, number]; kick: number; neighCd: number; saddle: THREE.Group; saddleK: number; air: boolean; vy: number; airK: number; airP: number; jcd: number; vcd: number; vt: number; alertCd: number; pst: number; fast: boolean; fastCd: number; gear?: Gear;
  /** BOT: lính AI đang cưỡi con này (chỉ số lính, -1 = không; chỉ có nghĩa trên máy chạy AI) · lính đã thu phục con này (-1 = hoang / do người chơi thu phục) · lính đang thu phục dở · giây kẹt vật cản · nhịp vó */
  bot: number; own: number; tb: number; stk: number; hf: number }
export type HorseT = Horse;
/* ───── PvP: ngựa đồng bộ qua mạng. Mỗi con có MỘT chủ (người đang thu phục/cưỡi, nếu không thì bot-master) chạy AI + phát vị trí; các máy khác chỉ "diễn lại". ───── */
export const HNET = { send: (_m: Record<string, unknown>) => {} };
export const HOWN = new Map<number, number>();
const HTGT = new Map<number, number[]>();
const ownerOf = (i: number) => { const o = HOWN.get(i); return o !== undefined && !NET.gone.has(o) ? o : NET.master; };
const puppet = (i: number) => NET.on && ownerOf(i) !== G.slot;
const claim = (h: Horse) => { const i = HORSES.indexOf(h); if (NET.on && i >= 0 && HOWN.get(i) !== G.slot) { HOWN.set(i, G.slot); HNET.send({ t: "hm", i, on: 1 }); } };
const release = (h: Horse) => { const i = HORSES.indexOf(h); if (NET.on && i >= 0 && HOWN.get(i) === G.slot) { HOWN.delete(i); HNET.send({ t: "hm", i, on: 0 }); } };
const r2 = (n: number) => Math.round(n * 100) / 100;
export function horseSnap(): number[][] {
  const out: number[][] = [];
  HORSES.forEach((h, i) => { if (ownerOf(i) === G.slot) out.push([i, r2(h.x), r2(h.y), r2(h.z), r2(h.rot), h.st, r2(h.sp), h.dead ? 1 : 0, h.tamed ? 1 : 0, Math.round(h.hp), (h === ride || h.bot >= 0) ? 1 : 0, h.air ? 1 : 0, r2(h.vy), h === ride ? G.slot : h.bot]); });   // [13] = chỉ số lính đang ngồi trên yên (người hoặc bot) → máy khác vẽ đúng tư thế cưỡi
  return out;
}
export function horseApply(from: number, list: number[][]) { for (const a of list) if (HORSES[a[0]] && ownerOf(a[0]) === from) HTGT.set(a[0], a); }
/* ── PvP: ngựa mang skin của NGƯỜI THU PHỤC. Người thu phục gửi {t:"hs"} (màu lông + yên + giáp), máy khác tô lại đúng con ngựa đó. ── */
const HSKIN = new Map<number, LookData>();   // skin nhận từ mạng, theo chỉ số ngựa
const skinOf = (L: LookData) => ({ horse: L.horse, saddle: L.saddle, horseSet: L.horseSet });
/** Skin đi theo NGƯỜI ĐANG CƯỠI: lên ngựa → ngựa mang skin người đó; xuống ngựa → ngựa về bình thường (l = null). */
const sendSkin = (h: Horse, on: boolean) => { const i = HORSES.indexOf(h); if (NET.on && i >= 0) HNET.send({ t: "hs", i, l: on ? skinOf(myLook()) : null }); };
/** tin nhắn skin cho con ngựa tôi đang cưỡi (gọi khi có máy mới vào) */
export const horseSkinsMine = (): Record<string, unknown>[] => { const i = ride ? HORSES.indexOf(ride) : -1; return i >= 0 ? [{ t: "hs", i, l: skinOf(myLook()) }] : []; };
export function horseSkin(i: number, raw: unknown) {
  if (!Number.isInteger(i) || i < 0 || i > 64) return;
  const L = raw ? cleanLook(raw) : null;
  if (L) HSKIN.set(i, L); else HSKIN.delete(i);
  void horseRigReady().then((ok) => { const h = HORSES[i]; if (ok && h && HSKIN.get(i) === (L ?? undefined)) styleWith(h, L ?? emptyLook()); });
}
/**
 * Máy khác nhận / thả quyền điều khiển ngựa i.
 *  · Hai người cùng bấm E vào một con ngựa: người có SỐ GHẾ THẤP HƠN thắng, người kia bị huỷ thu phục / bị hất xuống (trước đây cả hai cùng nghĩ mình là chủ → ngựa kẹt).
 *  · Chủ cũ thả ngựa (xuống ngựa): xoá cờ "đang có người cưỡi" — bản tin cuối của chủ cũ có thể không bao giờ tới nơi, cờ cũ bị kẹt = ngựa đi xuyên người + không bấm E được.
 */
export function horseOwn(i: number, from: number, on: boolean) {
  const h = HORSES[i];
  if (on) {
    if (h && (ride === h || taming === h)) {
      if (from > G.slot) { HNET.send({ t: "hm", i, on: 1 }); return; }   // tôi thắng: nhắc lại cho người kia biết
      if (taming === h) cancelTame(h, true);
      if (ride === h) dismount(true);
    }
    if (h && (h.bot >= 0 || h.tb >= 0)) { h.bot = -1; h.tb = -1; h.rider = false; h.tameT = 0; h.mt = 1; }   // người thật giành ngựa với bot → bot nhường (AI tự nhận ra ở khung sau)
    HOWN.set(i, from);
  } else if (HOWN.get(i) === from) {
    HOWN.delete(i);
    if (h && ride !== h) { h.rider = false; h.mt = 1; h.tameT = 0; }
  }
}
export function horseHurt(i: number, dmg: number) { const h = HORSES[i]; if (h && !puppet(i)) hitHorse(h, dmg, V.set(h.x, h.y + 1.1, h.z)); }
export const HORSES: Horse[] = [];
let ready = false;

let spawnN = 0;
function spawn(R: Rig) {
  const orig = Math.random;
  if (NET.on) { let a = (NET.seed + ++spawnN * 7919) >>> 0; Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }   // cùng hạt giống → mọi máy có cùng bầy ngựa
  try { spawnReal(R); } finally { Math.random = orig; }
}
function spawnReal(R: Rig) {
  ready = true;
  const order = COATS.map((_, i) => i).sort(() => Math.random() - 0.5);   // đủ mọi màu, vị trí mỗi màu ngẫu nhiên
  pickSpots(HORSE.count).forEach(([x, z], k) => {
    const coat = COATS[order[k % COATS.length]], seed = 100 + k * 17, p = makeHorse(R, coat, seed);
    scene.add(p.root);
    HORSES.push({ name: coat.name, root: p.root, mesh: p.mesh, uGraze: p.uGraze, uF: p.uF, cold: 0, x, y: groundAt(x, z), z, rot: Math.random() * Math.PI * 2, hx: x, hz: z, st: 0, t: 1 + Math.random() * 4, tx: x, tz: z, clk: Math.random() * 1.5, a: 0, graze: 0, pitch: 0, sp: 0, seed,
      hp: HORSE.hp, dead: false, deadT: 0, side: Math.random() < 0.5 ? -1 : 1, tamed: false, tameT: 0, autoT: 0, rider: false, mt: 1, bleedT: 0, bleedAcc: 0, wl: [0, 1.1, 0], kick: 0, neighCd: 0, saddle: p.saddle, saddleK: 0, air: false, vy: 0, airK: 0, airP: 0, jcd: 0, vcd: 0, vt: 3 + Math.random() * 14, alertCd: 0, pst: 0, fast: false, fastCd: 0, bot: -1, own: -1, tb: -1, stk: 0, hf: 0 });
  });
  HORSES.forEach((h, i) => { const L = HSKIN.get(i); if (L) styleWith(h, L); });   // skin ngựa đã nhận từ chủ ngựa trước khi ngựa được dựng
}

/** Đường thẳng tới (tx,tz) có đi được không (đất khô, bậc ≤ 1 khối, không đụng cây / nhà). */
function pathOK(x: number, z: number, tx: number, tz: number) {
  const L = Math.hypot(tx - x, tz - z), n = Math.ceil(L), dx = (tx - x) / L, dz = (tz - z) / L;
  let px = x, pz = z;
  for (let i = 1; i <= n; i++) { const qx = x + dx * Math.min(L, i), qz = z + dz * Math.min(L, i); if (!canStep(px, pz, groundAt(px, pz), qx, qz) || wallNear(qx, qz, 1.1) || H(Math.floor(qx), Math.floor(qz)) < 1) return false; px = qx; pz = qz; }
  return true;
}
function choose(h: Horse) {
  const r = Math.random();
  if (h.tamed) { h.st = r < 0.5 ? 1 : 0; h.t = 4 + Math.random() * 6; return; }                // ngựa đã thu phục: đứng yên chờ chủ (gặm cỏ / đứng)
  if (r < 0.38) { h.st = 1; h.t = 5 + Math.random() * 8; return; }                      // gặm cỏ
  for (let k = 0; k < 8; k++) {                                                        // đi / nước kiệu / phi tới điểm ngẫu nhiên gần nhà
    const gal = r > 0.92, a = Math.random() * Math.PI * 2, d = 7 + Math.random() * (gal ? 28 : r > 0.7 ? 20 : 13), tx = h.x + Math.cos(a) * d, tz = h.z + Math.sin(a) * d;
    if (Math.hypot(tx - h.hx, tz - h.hz) > HORSE.roam || !pathOK(h.x, h.z, tx, tz)) continue;
    h.tx = tx; h.tz = tz; h.st = gal ? 4 : r > 0.7 ? 3 : 2; h.t = 40; return;
  }
  h.st = 0; h.t = 2 + Math.random() * 3;                                               // không có đường → đứng thêm chút
}

const V = new THREE.Vector3(), V2 = new THREE.Vector3(), AMP = [0, 0, 0.4, 0.72, 1.0];   // biên độ hoạt hình theo trạng thái (đứng · gặm · đi · kiệu · phi)
const ease = (u: number) => u * u * (3 - 2 * u);
const lerpN = THREE.MathUtils.lerp, clampN = THREE.MathUtils.clamp;
const vi = () => locale.lang === "vi";
export const RIDE_Y = 0.9 + 1.4 * (HORSE.size - 1);   // người chơi (gốc ở chân) ngồi TRÊN yên: hông cao hơn lưng ngựa (đã đo: lưng ≈ 1,4 m) để chân vắt ra ngoài thân, không lẫn vào ngựa
const near60 = (h: Horse) => { const m = me(); return Math.hypot(m.x - h.x, m.z - h.z) < 60; };


/* ═════════════ TIẾNG NGỰA (mẫu render sẵn — audio.ts / world/horseSounds.ts) ═════════════ */
type Say = "whinny" | "call" | "alert" | "nicker" | "snort" | "blow" | "squeal" | "groan";
const POOL: Record<Say, string[]> = { whinny: ["neigh_long", "neigh_mid"], call: ["neigh_mid", "neigh_short"], alert: ["neigh_short", "snort"], nicker: ["nicker", "nicker_soft"], snort: ["snort", "snort_small"], blow: ["blow"], squeal: ["squeal"], groan: ["groan"] };
const rnd = (a: number, b: number) => a + Math.random() * (b - a), pickOf = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const CD: V3x = new THREE.Vector3();
type V3x = THREE.Vector3;
/** Ngựa `h` cất tiếng: to nhỏ theo khoảng cách tới camera, lệch trái/phải theo hướng nghe, mỗi con một cao độ riêng (+ chút ngẫu nhiên). */
function say(h: Horse, kind: Say, gain = 1, maxD = 80): void {
  if (h.vcd > 0 && kind !== "squeal" && kind !== "groan") return;
  const dx = h.x - camera.position.x, dz = h.z - camera.position.z, d = Math.hypot(dx, dz, h.y + 1.4 - camera.position.y); if (d > maxD) return;
  camera.getWorldDirection(CD); const l = Math.hypot(CD.x, CD.z) || 1, rx = -CD.z / l, rz = CD.x / l, pan = d > 1 ? clampN((dx * rx + dz * rz) / d, -1, 1) * 0.85 : 0;
  const vol = gain * (0.18 + 0.82 * Math.pow(clampN(1 - d / maxD, 0, 1), 1.4)), big = 0.93 + ((h.seed * 7) % 13) / 13 * 0.14;   // con nhỏ giọng cao, con lớn giọng trầm
  const dur = horseVoice(pickOf(POOL[kind]), clampN(vol, 0, 1), pan, big * rnd(0.95, 1.05));
  if (dur > 0) h.vcd = dur * 0.8 + 0.4;
}
/** Tiếng ngựa theo NGỮ CẢNH, gọi mỗi khung hình cho từng con còn sống: đứng gặm cỏ → khịt / thở phì / hừ nhẹ · phi bắt đầu → hí · thấy người lạ gần → khịt cảnh giác / hí · ngựa đã thu phục thấy chủ → hừ chào · đang cưỡi → khịt thở theo nhịp chạy, hí khi bứt tốc. */
function voiceTick(h: Horse, dt: number, far: number, pl: ReturnType<typeof me> | null) {
  h.vcd -= dt; h.vt -= dt; h.alertCd -= dt; h.fastCd -= dt;
  if (far > 95) { if (h.vt < 0) h.vt = rnd(4, 10); h.pst = h.st; return; }
  const maxV = PLAYER_SPEED * HORSE.rideMul, dPl = pl ? Math.hypot(pl.x - h.x, pl.z - h.z) : 999;
  if (h.rider) {   // ── đang được cưỡi ──
    const fast = h.sp > maxV * 0.62;
    if (fast && !h.fast && h.fastCd <= 0 && h.mt >= 1) { say(h, "whinny", 0.85); h.fastCd = 22; }   // vừa bứt lên tốc độ cao: hí phấn khích
    h.fast = fast;
    if (h.vt <= 0 && h.mt >= 1 && !h.air) { say(h, fast ? pickOf<Say>(["snort", "snort", "blow"]) : h.sp > 0.5 ? pickOf<Say>(["blow", "nicker"]) : pickOf<Say>(["blow", "snort", "nicker", "call"]), fast ? 0.8 : 0.7); h.vt = fast ? rnd(4, 9) : rnd(9, 20); }
    h.pst = h.st; return;
  }
  h.fast = false;
  if (h.st === 4 && h.pst !== 4) { if (Math.random() < 0.75) say(h, Math.random() < 0.6 ? "whinny" : "call", 1); h.vt = rnd(8, 18); }   // bắt đầu phi (tự hứng / hoảng) → hí
  h.pst = h.st;
  if (!h.tamed && h.alertCd <= 0 && dPl < 17 && pl && dPl > 3) {   // người lạ tới gần: khịt cảnh giác, đôi khi hí báo
    say(h, Math.random() < 0.7 ? "alert" : "snort", 0.9); h.alertCd = rnd(28, 50); h.vt = Math.max(h.vt, 6); return;
  }
  if (h.tamed && h.alertCd <= 0 && dPl < 12 && dPl > 2.5 && pl) { say(h, pickOf<Say>(["nicker", "nicker", "call"]), 0.9); h.alertCd = rnd(24, 40); return; }   // ngựa quen chủ: hừ chào
  if (h.vt > 0) return;
  const r = Math.random(); let k: Say;
  if (h.st === 1) k = r < 0.42 ? "blow" : r < 0.72 ? "nicker" : "snort";                  // gặm cỏ: thở phì, hừ nhẹ, thi thoảng khịt
  else if (h.st === 2 || h.st === 3) k = r < 0.5 ? "snort" : r < 0.8 ? "nicker" : "call";  // đi / kiệu
  else if (h.st === 4) k = r < 0.5 ? "whinny" : "snort";                                    // phi
  else k = r < 0.3 ? "call" : r < 0.55 ? "whinny" : r < 0.78 ? "blow" : "snort";            // đứng yên: thỉnh thoảng gọi bầy
  say(h, k, k === "whinny" || k === "call" ? 1 : 0.75); h.vt = rnd(10, 32);
}

/* ═════════════ NGỰA: MẤT MÁU · CHẢY MÁU · CHẾT ═════════════ */
/** Tia bắn trúng ngựa? (mỗi con = vài khối cầu: thân · mông · cổ · đầu). Trả về khoảng cách + có trúng đầu không. */
const BODY_SPH: [number, number, number][] = [[-0.6, 1.0, 0.6], [0, 1.0, 0.62], [0.55, 1.1, 0.55], [-1.1, 1.0, 0.5], [1.05, 1.5, 0.42], [1.5, 1.6, 0.33]];   // [dọc thân, cao, bán kính] — 2 khối cuối = cổ/đầu
function raySphere(o: THREE.Vector3, d: THREE.Vector3, cx: number, cy: number, cz: number, r: number, max: number) {
  const ox = o.x - cx, oy = o.y - cy, oz = o.z - cz, b = ox * d.x + oy * d.y + oz * d.z, c = ox * ox + oy * oy + oz * oz - r * r, disc = b * b - c;
  if (disc < 0) return -1; const sq = Math.sqrt(disc); let t = -b - sq; if (t < 0) t = -b + sq;
  return t >= 0 && t <= max ? t : -1;
}
export function horseRay(o: THREE.Vector3, d: THREE.Vector3, max: number): { t: number; h: Horse; head: boolean } | null {
  let best: { t: number; h: Horse; head: boolean } | null = null;
  for (const h of HORSES) {
    if (h.dead || !h.root.visible || h.rider) continue;
    const sn = Math.sin(h.rot), cs = Math.cos(h.rot);
    BODY_SPH.forEach(([f, y, r], k) => {
      const K = HORSE.size, t = raySphere(o, d, h.x + sn * f * K, h.y + y * K, h.z + cs * f * K, r * K, best ? best.t : max);
      if (t >= 0 && (!best || t < best.t)) best = { t, h, head: k >= 4 };
    });
  }
  return best;
}
/** Ngựa trúng đạn: mất máu, chảy máu (vết thương rỉ máu một lúc), hí lên; hết máu thì ngã chết. Ngựa hoang bị bắn thì hoảng chạy. */
export function hitHorse(h: Horse, dmg: number, p: THREE.Vector3) {
  if (h.dead) return;
  const hi = HORSES.indexOf(h);
  if (NET.on && hi >= 0 && puppet(hi)) { HNET.send({ t: "hh", i: hi, d: Math.round(dmg) }); h.kick = 1; burst(p, "blood", 12, 3.4, 0.07, 0.65, 1.2); return; }   // ngựa của máy khác: báo cho chủ, ở đây chỉ hiệu ứng
  h.hp -= dmg; h.kick = 1; h.bleedT = Math.min(9, h.bleedT + 3 + dmg / 12);
  const dx = p.x - h.x, dz = p.z - h.z, c = Math.cos(h.rot), s = Math.sin(h.rot); h.wl = [dx * c - dz * s, p.y - h.y, dx * s + dz * c];   // vị trí vết thương (toạ độ theo thân ngựa)
  burst(p, "blood", 16, 3.4, 0.07, 0.65, 1.2);
  if (h.tameT > 0) cancelTame(h, true);
  if (h.hp <= 0) return void killHorse(h);
  if (h.neighCd <= 0) { say(h, Math.random() < 0.7 ? "squeal" : "whinny", 1); h.neighCd = 1.2; }   // trúng đạn: hí thét đau
  if (!h.tamed && !h.rider) panic(h);
}
/** Các con ngựa nằm trong tầm chém `reach`, góc `arc` (cos) quanh hướng `yaw` từ người ở (x, y, z). Như đạn: không tính con đang có người cưỡi. */
export function meleeHorses(x: number, y: number, z: number, yaw: number, reach: number, arc: number): { h: Horse; p: THREE.Vector3 }[] {
  const out: { h: Horse; p: THREE.Vector3 }[] = [], K = HORSE.size, fx = Math.sin(yaw), fz = Math.cos(yaw);
  for (const h of HORSES) {
    if (h.dead || h.rider || !h.root.visible || Math.abs(h.y - y) > 2.2) continue;
    for (const a of [-0.65 * K, 0, 0.65 * K]) {   // đầu / thân / mông: trúng phần nào trong tầm cũng tính (một lần mỗi con)
      const px = h.x + Math.sin(h.rot) * a, pz = h.z + Math.cos(h.rot) * a, dx = px - x, dz = pz - z, d = Math.hypot(dx, dz);
      if (d - 0.42 * K > reach || (d > 0.9 && (dx * fx + dz * fz) / d < arc)) continue;
      out.push({ h, p: new THREE.Vector3(px, h.y + 1.1 * K, pz) }); break;
    }
  }
  return out;
}
/** Lựu đạn nổ: ngựa trong bán kính mất máu theo khoảng cách (như người), bị hất ra. */
export function blastHorses(p: THREE.Vector3, radius: number, dmgMax: number) {
  for (const h of HORSES) {
    if (h.dead) continue;
    const d = Math.max(0, V2.set(h.x, h.y + 1, h.z).distanceTo(p) - 0.7); if (d >= radius) continue;
    const dmg = dmgMax * Math.pow(1 - d / radius, 1.3), dx = h.x - p.x, dz = h.z - p.z, l = Math.hypot(dx, dz) || 1, push = Math.min(1.5, 2.5 / (d + 1));
    if (!h.rider) { const nx = h.x + (dx / l) * push, nz = h.z + (dz / l) * push; if (canStep(h.x, h.z, groundAt(h.x, h.z), nx, nz) && !wallNear(nx, nz, 1.0)) { h.x = nx; h.z = nz; } }
    hitHorse(h, dmg, V.set(h.x, h.y + 1.1, h.z));
  }
}
function panic(h: Horse) {   // hoảng: phi khỏi người bắn
  const m = me(), away = Math.atan2(h.x - m.x, h.z - m.z);
  for (let k = 0; k < 10; k++) {
    const a = away + (Math.random() - 0.5) * 1.6, d = 18 + Math.random() * 16, tx = h.x + Math.sin(a) * d, tz = h.z + Math.cos(a) * d;
    if (!pathOK(h.x, h.z, tx, tz)) continue; h.tx = tx; h.tz = tz; h.hx = tx; h.hz = tz; h.st = 4; h.t = 40; return;
  }
}
function killHorse(h: Horse) {
  if (h.dead) return;
  h.dead = true; h.hp = 0; h.deadT = 0; h.st = 0; h.sp = 0; h.air = false; h.vy = 0; h.y = groundAt(h.x, h.z);
  if (taming === h) cancelTame(h, false);
  if (ride === h) dismount(true);
  if (h.bot >= 0) botDrop(h, true);   // lính AI đang cưỡi bị hất xuống
  h.tb = -1;
  bloodPool(h.x, h.z, h.rot, 1);   // vũng máu loang dưới thân ngựa
  burst(V.set(h.x, h.y + 1.1, h.z), "blood", 46, 5.5, 0.09, 0.95, 2.4);
  h.bleedT = 3; h.wl = [0, 0.35, 0];
  say(h, "groan", 1.1, 95); if (near60(h)) sfx.fall();   // ngã chết: rên hấp hối
}

/* ═════════════ THU PHỤC NGỰA (E) ═════════════ */
let ride: Horse | null = null, taming: Horse | null = null;
export const ridden = () => ride;
/** PvP: có con ngựa nào do máy này điều khiển đang được cưỡi / đang bay không (→ gửi bản tin ngựa dày hơn) */
export const horseBusy = () => !!ride || HORSES.some((h, i) => (h.air || h.bot >= 0) && ownerOf(i) === G.slot);
const mkMat = (c: number) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
const ringGeo = new THREE.RingGeometry(0.86, 1, 64).rotateX(-Math.PI / 2);
const TFX = { ring: new THREE.Mesh(ringGeo, mkMat(0xffd86a)), ring2: new THREE.Mesh(ringGeo, mkMat(0xfff2b0)), flash: new THREE.Mesh(ringGeo, mkMat(0xffffff)), pillar: new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 32, 1, true), mkMat(0xffe08a)), flashT: 0, x: 0, y: 0, z: 0, acc: 0 };
for (const o of [TFX.ring, TFX.ring2, TFX.flash, TFX.pillar]) { o.visible = false; o.frustumCulled = false; o.renderOrder = 4; scene.add(o); }
const heartTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d")!; x.font = "bold 50px sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.lineWidth = 6; x.strokeStyle = "#fff"; x.strokeText("♥", 32, 36); x.fillStyle = "#ff4d6d"; x.fillText("♥", 32, 36); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const hearts = Array.from({ length: 8 }, () => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTex, transparent: true, depthWrite: false, fog: false })); sp.visible = false; sp.renderOrder = 6; scene.add(sp); return { sp, t: 0, vx: 0, vz: 0 }; });
function hideTameFx() { TFX.ring.visible = TFX.ring2.visible = TFX.pillar.visible = false; }
function startTame(h: Horse) {
  claim(h);
  taming = h; h.tameT = 0.001; h.st = 0; h.t = 5; TFX.acc = 0; say(h, "nicker", 0.8);   // bị tiếp cận: hừ khẽ, dịu dần
  toast(lt("🐎 Taming the horse… stay close and still"));
}
function cancelTame(h: Horse, say: boolean) {
  if (ride !== h) release(h);
  h.tameT = 0; if (taming === h) taming = null; hideTameFx();
  if (say) toast(lt("🐎 Taming interrupted"));
}
function tameTick(h: Horse, dt: number) {
  const u = clampN(h.tameT / HORSE.tameTime, 0, 1), k = ease(u), r = lerpN(3.4, 1.5, k);
  TFX.ring.visible = TFX.ring2.visible = TFX.pillar.visible = true;
  TFX.ring.position.set(h.x, h.y + 0.06, h.z); TFX.ring.scale.set(r, 1, r); TFX.ring.rotation.y += dt * 2.2; (TFX.ring.material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.55 * u;
  TFX.ring2.position.set(h.x, h.y + 0.08, h.z); TFX.ring2.scale.set(r * 0.68, 1, r * 0.68); TFX.ring2.rotation.y -= dt * 3.4; (TFX.ring2.material as THREE.MeshBasicMaterial).opacity = 0.25 + 0.5 * u;
  TFX.pillar.position.set(h.x, h.y + 1.6, h.z); TFX.pillar.scale.set(r * 0.62, 3.2, r * 0.62); (TFX.pillar.material as THREE.MeshBasicMaterial).opacity = 0.08 + 0.2 * u;
  TFX.acc += dt; while (TFX.acc > 0.035) {   // tia sáng bay lên từ vòng tròn
    TFX.acc -= 0.035; const a = Math.random() * Math.PI * 2; burst(V.set(h.x + Math.cos(a) * r * 0.9, h.y + 0.1, h.z + Math.sin(a) * r * 0.9), "spark", 1, 0.5, 0.075, 1.0, 2.4);
  }
}
/** Màu lông + yên theo ngoại hình của NGƯỜI CHƠI (món ngựa, slot horse) — chỉ áp lên con ngựa bạn thu phục; shader băng giá + gặm cỏ giữ nguyên (chỉ đổi màu đỉnh / màu vật liệu). */
function styleMine(h: Horse) { styleWith(h, myLook()); }
function styleWith(h: Horse, L: LookData) {
  const orig = COATS.find((c) => c.name === h.name);
  if (L.horse) paint(h.mesh.geometry as THREE.BufferGeometry, RIG!, { name: h.name, ...L.horse }, h.seed);
  else if (orig && RIG) paint(h.mesh.geometry as THREE.BufferGeometry, RIG, orig, h.seed);
  (h.mesh.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  ((h.mesh.getObjectByName("hair") as THREE.Mesh).material as THREE.MeshStandardMaterial).color.setHex(L.horse?.mane ?? orig?.mane ?? 0x15100c);
  const tint = (n: string, v: number) => ((h.mesh.getObjectByName(n) as THREE.Mesh).material as THREE.MeshStandardMaterial).color.setHex(v);
  tint("hoof", new THREE.Color(L.horse?.hoof ?? orig?.hoof ?? 0x2a2018).lerp(new THREE.Color(0x8a7a68), 0.45).getHex()); tint("feather", L.horse?.legs ?? L.horse?.body ?? orig?.legs ?? orig?.body ?? 0x3a2a1c);
  tint("lid", L.horse?.body ?? orig?.body ?? 0x6a4a30);
  paintSaddle(h.saddle, L.saddle);
  if (h.gear) { h.gear.dispose(); h.gear = undefined; }   // bộ giáp ngựa (đầu / ngực / lưng / chân + yên + hào quang) — chỉ trên con ngựa bạn thu phục
  if (L.horseSet && RIG) h.gear = buildGear({ geo: RIG.geo, cat: RIG.cat, S: L.horseSet, saddle: h.saddle, uGraze: h.uGraze, mesh: h.mesh, parent: h.root, scale: HORSE.scale });
}
/** Tô màu yên theo bộ yên `S` (không có = màu gốc). Dùng chung cho ngựa trong ván và ngựa xem trước ở chợ / phòng thay đồ. */
function paintSaddle(saddle: THREE.Group, S: SaddleLook | undefined) {
  saddle.children.forEach((c, i) => {
    const m = (c as THREE.Mesh).material as THREE.MeshStandardMaterial, o = c.userData.orig as number | undefined; if (o === undefined) return;
    m.color.setHex(!S ? o : i === 0 ? S.pad : i === 1 ? S.leather : i === 2 || i === 3 ? shadeHex(S.leather, 0.82) : i === 4 || i === 6 ? S.dark : o);   // 0 đệm · 1 yên · 2-3 cổ/đuôi yên · 4,6 dây
  });
}
const shadeHex = (hex: number, f: number) => { const r = Math.min(255, Math.round(((hex >> 16) & 255) * f)), g = Math.min(255, Math.round(((hex >> 8) & 255) * f)), b = Math.min(255, Math.round((hex & 255) * f)); return (r << 16) | (g << 8) | b; };
function finishTame(h: Horse) {
  h.tameT = 0; taming = null; h.tamed = true; hideTameFx(); h.autoT = 0.5;
  emit({ type: "horse:tamed", coat: Math.max(0, COATS.findIndex((c) => c.name === h.name)) });
  TFX.flashT = 1; TFX.x = h.x; TFX.y = h.y; TFX.z = h.z;
  burst(V.set(h.x, h.y + 0.8, h.z), "spark", 40, 6, 0.1, 1.3, 3.6);
  hearts.forEach((o) => { o.t = 1.1 + Math.random() * 0.7; o.vx = (Math.random() - 0.5) * 0.9; o.vz = (Math.random() - 0.5) * 0.9; o.sp.position.set(h.x + (Math.random() - 0.5) * 1.6, h.y + 1.4 + Math.random() * 0.8, h.z + (Math.random() - 0.5) * 1.6); o.sp.scale.setScalar(0.35 + Math.random() * 0.3); o.sp.visible = true; });
  sfx.tame(); say(h, "whinny", 1); toast(lt("✨ Tamed: {0}!", h.name));
}
function fxTick(dt: number) {   // vòng sáng nổ ra khi thu phục xong + trái tim bay lên
  if (TFX.flashT > 0) {
    TFX.flashT = Math.max(0, TFX.flashT - dt * 1.6); const e = 1 - TFX.flashT, f = TFX.flash;
    f.visible = TFX.flashT > 0; f.position.set(TFX.x, TFX.y + 0.1, TFX.z); f.scale.setScalar(1 + 4.5 * (1 - Math.pow(1 - e, 3))); (f.material as THREE.MeshBasicMaterial).opacity = TFX.flashT * 0.9;
  }
  for (const o of hearts) {
    if (!o.sp.visible) continue; o.t -= dt; if (o.t <= 0) { o.sp.visible = false; continue; }
    o.sp.position.x += o.vx * dt; o.sp.position.z += o.vz * dt; o.sp.position.y += 1.15 * dt; (o.sp.material as THREE.SpriteMaterial).opacity = Math.min(1, o.t / 0.5);
  }
}

/* ═════════════ CƯỠI NGỰA ═════════════ */
const canAct = () => G.phase === "play" && !G.mini && !G.ghost && !CINE.active && me().seat < 0 && !MV.inWater && MV.roll <= 0;
function nearHorse(): Horse | null {
  const m = me(); let best: Horse | null = null, bd = HORSE.reach;
  for (const h of HORSES) {
    if (h.dead || h.rider || h.tb >= 0 || !h.root.visible || Math.abs(h.y - m.y) > 2.2) continue;
    for (const o of [-0.9, 0, 0.9]) { const d = Math.hypot(m.x - (h.x + Math.sin(h.rot) * o), m.z - (h.z + Math.cos(h.rot) * o)); if (d < bd) { bd = d; best = h; } }
  }
  return best;
}
/** Phím E: đang cưỡi → xuống ngựa · gần ngựa hoang → thu phục (xong tự lên ngựa) · gần ngựa đã thu phục → lên ngựa. Trả về true nếu đã xử lý. */
export function horseAction(): boolean {
  if (ride) { if (ride.mt >= 1) dismount(false); return true; }
  if (!canAct()) return false;
  if (taming) return true;
  const h = nearHorse(); if (!h) return false;
  if (h.tamed) mount(h); else startTame(h);
  return true;
}
export function horsePrompt(): string {
  if (ride) return vi() ? "[E] Xuống ngựa" : "[E] Dismount";
  if (!canAct() || taming) return "";
  const h = nearHorse(); if (!h) return "";
  return h.tamed ? (vi() ? "[E] Lên ngựa" : "[E] Mount horse") : (vi() ? "[E] Thu phục ngựa" : "[E] Tame horse");
}
let mount0 = { x: 0, y: 0, z: 0 }, hoofAcc = 0;
function mount(h: Horse) {
  claim(h); h.own = -1; styleMine(h); sendSkin(h, true);   // lên yên: ngựa mang skin của NGƯỜI CƯỠI (máy khác cũng thấy)
  const m = me(); ride = h; h.rider = true; h.mt = 0; h.autoT = 0; h.st = 4; h.sp = 0; h.air = false; h.vy = 0; h.jcd = 0; MV.riding = true; mount0 = { x: m.x, y: m.y, z: m.z }; hoofAcc = 0;
  resetNade();   // cất lựu đạn nếu đang cầm
  W.maxHp = baseMaxHp() * HORSE.hpMul; W.hp = W.hp * HORSE.hpMul;   // cưỡi ngựa: máu ×3 (cả tối đa lẫn hiện tại)
  say(h, Math.random() < 0.5 ? "nicker" : "snort", 0.8); h.vt = rnd(6, 12);   // lên yên: hừ / khịt
  toast(lt("🐎 Mounted — HP x{0}, speed builds up to x{1}", HORSE.hpMul, HORSE.rideMul));
}
/** Xuống ngựa (bấm E) hoặc bị hất xuống (ngựa chết / hết ván). Máu về mức thường theo tỉ lệ. */
function dismount(forced: boolean) {
  const h = ride; if (!h) return;
  styleWith(h, emptyLook()); sendSkin(h, false);   // xuống ngựa: ngựa về bình thường
  say(h, "nicker", 0.7); const m = me(); ride = null; h.rider = false; h.mt = 1; release(h); MV.riding = false; h.st = 0; h.t = 3;
  if (W.hp > 0) W.hp = Math.max(1, W.hp / HORSE.hpMul); W.maxHp = baseMaxHp();
  const c = Math.cos(h.rot), s = Math.sin(h.rot);
  for (const side of [1, -1]) { const x = h.x + c * 1.35 * side, z = h.z - s * 1.35 * side; if (walkable(x, z) && canStep(h.x, h.z, groundAt(h.x, h.z), x, z)) { m.x = x; m.z = z; break; } }
  m.y = Math.max(m.y, groundAt(m.x, m.z) + 0.3); m.vy = forced ? 4.5 : 2.2; m.px = NaN; m.legRot = m.rot;
}
/** Dọn trạng thái cưỡi khi ván kết thúc / người chơi chết / họp. */
function forceReset() { if (taming) cancelTame(taming, false); if (ride) dismount(true); MV.riding = false; if (!ride) W.maxHp = baseMaxHp(); }
/** Rời ngựa ngay (bị lỗ đen hút đi họp). */
export const leaveHorse = () => forceReset();
export function resetHorses() { untiltRiders();   // ván mới: ngựa mới ở chỗ mới (ngựa chết sống lại, mất thu phục)
  forceReset(); hideTameFx(); for (const o of hearts) o.sp.visible = false;
  for (const h of HORSES) scene.remove(h.root); HORSES.length = 0; ready = false; HSKIN.clear();
}
/* Người cưỡi gắn CỨNG vào yên: ngựa ngả bao nhiêu (quanh gốc ở chân ngựa) thì người dời và ngả đúng bấy nhiêu. Chỉ đổi hình vẽ, không đổi vị trí logic. */
const TILTED = new Set<THREE.Object3D>(), qTilt = new THREE.Quaternion(), axTilt = new THREE.Vector3();
function untiltRiders() { for (const g of TILTED) { g.rotation.x = 0; g.rotation.z = 0; } TILTED.clear(); }
function seatRider(g: THREE.Object3D, h: Horse, yaw: number, lift: number) {
  const p = h.root.rotation.x, fwd = Math.sin(p) * lift;
  g.position.set(h.x + Math.sin(h.rot) * fwd, h.root.position.y + Math.cos(p) * lift, h.z + Math.cos(h.rot) * fwd);
  g.rotation.order = "YXZ"; g.rotation.set(0, yaw, 0);
  g.quaternion.premultiply(qTilt.setFromAxisAngle(axTilt.set(Math.cos(h.rot), 0, -Math.sin(h.rot)), p));
  TILTED.add(g);
}
/** Ngựa đi từ (h.x,h.z) tới (nx,nz) được không. Đang bay: leo được bậc cao hơn theo độ cao thật, và bay qua vật cản nhỏ khi đã cách mặt đất > 0,4 m. */
/** Độ lấn vào con ngựa khác (m) nếu h đứng ở (x, z): mỗi con = 3 hình tròn dọc thân. Cao hơn hẳn (đang nhảy qua) thì không tính. */
function overlap(h: Horse, x: number, z: number) {
  const K = HORSE.size, R2 = 0.84 * K, F = [-0.65 * K, 0, 0.65 * K];
  let deep = 0;
  for (const o of HORSES) {
    if (o === h || o.dead || Math.abs(o.x - x) > 4 || Math.abs(o.z - z) > 4 || Math.abs(o.y - h.y) > 1.3) continue;
    for (const a of F) for (const b of F) deep = Math.max(deep, R2 - Math.hypot(x + Math.sin(h.rot) * a - o.x - Math.sin(o.rot) * b, z + Math.cos(h.rot) * a - o.z - Math.cos(o.rot) * b));
  }
  return deep;
}
/** Bị con khác chặn: chỉ cấm bước LẤN SÂU THÊM — đang chồng sẵn (xoay người, đồng bộ mạng) vẫn lùi ra được. */
const blockedByHorse = (h: Horse, nx: number, nz: number) => { const d = overlap(h, nx, nz); return d > 0.02 && d > overlap(h, h.x, h.z) + 0.001; };
const can = (h: Horse, nx: number, nz: number) => {
  if (blockedByHorse(h, nx, nz)) return false;
  if (!canStep(h.x, h.z, h.air ? h.y : groundAt(h.x, h.z), nx, nz) || H(Math.floor(nx), Math.floor(nz)) < 1) return false;
  const w = wallHit(nx, nz, 1.0);
  return !w || (h.air && h.y - groundAt(nx, nz) > 0.4 && jumpable(w));
};
function launch(h: Horse) {
  h.air = true; h.vy = HORSE.jumpV; h.jcd = 0;
  sfx.hoof(1); if (Math.random() < 0.5) say(h, "snort", 0.7);   // nhảy: khịt gắng sức
  burst(V.set(h.x, h.y + 0.1, h.z), "dust", 8, 2.2, 0.09, 0.6, 0.6);
}
/** Space khi đang cưỡi: ngựa nhảy (chỉ khi đã ngồi vững trên yên và đang chạm đất). */
export function horseJump(): boolean {
  const h = ride; if (!h || h.mt < 1 || h.air || h.dead) return false;
  launch(h); return true;
}
/** Đáp xuống mà dính vào vật cản (gốc cây…) thì đẩy ngựa ra chỗ trống gần nhất dọc hướng chạy. */
function unstick(h: Horse) {
  const sn = Math.sin(h.rot), cs = Math.cos(h.rot);
  for (let d = 0.5; d <= 6; d += 0.5) for (const sg of [1, -1]) {
    const x = h.x + sn * d * sg, z = h.z + cs * d * sg;
    if (walkable(x, z) && !wallHit(x, z, 1.0) && H(Math.floor(x), Math.floor(z)) >= 1 && canStep(h.x, h.z, h.y, x, z)) { h.x = x; h.z = z; return; }
  }
}
/**
 * Đang đà chạy gần tối đa (x3) mà phía trước có vật cản NHẢY QUA ĐƯỢC (bậc đất cao > 1 khối nhưng ≤ maxRise, gốc cây / thùng / hòm nhỏ) → ngựa tự nhảy.
 * Chỉ nhảy khi cả đường bay + chỗ đáp đều an toàn (không rơi xuống nước, không đâm vào tường / nhà). Nước, vách quá cao, tường dài thì không nhảy.
 */
function autoJump(h: Horse, rs: number) {
  const sn = Math.sin(h.rot), cs = Math.cos(h.rot), gy0 = groundAt(h.x, h.z), look = clampN(rs * 0.32, 3, 7);
  let hit = -1, rise = 0, prev = gy0;
  for (let d = 1.2; d <= look; d += 0.4) {
    const px = h.x + sn * d, pz = h.z + cs * d;
    if (!walkable(px, pz) || H(Math.floor(px), Math.floor(pz)) < 1) return;      // mép nước / ngoài đảo: nhảy cũng không qua
    const w = wallHit(px, pz, 1.0);
    if (w) { if (!jumpable(w)) return; hit = d; break; }
    const g = groundAt(px, pz);
    if (g - prev > STEP + 0.01) { rise = g - gy0; if (rise > HORSE.maxRise) return; hit = d; break; }
    prev = g;
  }
  if (hit < 0) return;
  // cất cánh đúng lúc: đủ cao khi tới chân vật cản (vật cản càng cao càng phải nhảy sớm)
  const q = Math.max(0.45, rise - STEP + 0.25), disc = HORSE.jumpV * HORSE.jumpV - 2 * HORSE.gravity * q;
  const tNeed = disc > 0 ? (HORSE.jumpV - Math.sqrt(disc)) / HORSE.gravity : HORSE.jumpV / HORSE.gravity;
  if (hit > Math.max(2.2, rs * tNeed + 1.0)) return;
  // kiểm tra đường bay + chỗ đáp
  const D = rs * (2 * HORSE.jumpV / HORSE.gravity) * 0.95;
  for (let d = 1; d <= D; d += 1) {
    const px = h.x + sn * d, pz = h.z + cs * d;
    if (!walkable(px, pz) || H(Math.floor(px), Math.floor(pz)) < 1) return;
    const w = wallHit(px, pz, 1.0); if (w && (!jumpable(w) || d > D - 1.8)) return;
    if (groundAt(px, pz) - gy0 > HORSE.maxRise) return;
  }
  const lx = h.x + sn * D, lz = h.z + cs * D;
  if (!walkable(lx, lz) || wallHit(lx, lz, 1.3)) return;
  launch(h);
}
/**
 * Điều khiển lúc đang cưỡi (main.ts gọi thay cho đi bộ): hướng = hướng camera (W/A/S/D), ngựa quay dần về hướng đó.
 * Tốc độ: đứng yên → bắt đầu ngang tốc độ CHẠY BỘ của lính (PLAYER_SPEED) → tăng dần (rideAccel) tới tối đa = PLAYER_SPEED × rideMul (x3). Thả phím: giảm tốc rồi dừng. Quay gắt thì phanh bớt.
 */
export function rideStep(dt: number, vx: number, vz: number, l: number, yaw: number) {
  const h = ride, m = me(); if (!h) return;
  if (h.mt < 1) {   // leo lên yên: người nhảy cung tròn từ chỗ đứng lên yên, ngựa đứng yên
    h.mt = Math.min(1, h.mt + dt / HORSE.mountTime); const k = ease(h.mt);
    m.x = lerpN(mount0.x, h.x, k); m.z = lerpN(mount0.z, h.z, k); m.y = lerpN(mount0.y, h.y + RIDE_Y, k) + Math.sin(Math.PI * k) * 0.55; m.vy = 0; m.px = m.x; m.pz = m.z;
    m.rot = yaw; m.legRot = m.rot; m.legBack = false; h.sp = 0; return;
  }
  const maxV = PLAYER_SPEED * HORSE.rideMul;
  h.jcd = Math.max(0, h.jcd - dt);
  let rs = h.sp, diff = 0;
  if (l > 0) {
    diff = wrap(Math.atan2(vx, vz) - h.rot);
    const turn = lerpN(4.8, 2.1, clampN(rs / maxV, 0, 1)); h.rot += clampN(diff, -turn * dt, turn * dt);
    if (rs < PLAYER_SPEED) rs = Math.min(PLAYER_SPEED, rs + 26 * dt);          // xuất phát: nhanh chóng lên tốc độ chạy bộ
    else if (Math.abs(diff) > 1.25) rs = Math.max(PLAYER_SPEED * 0.6, rs - 16 * dt);   // quay gắt: phanh
    else rs = Math.min(maxV, rs + HORSE.rideAccel * dt);                         // chạy thẳng: tăng dần tới x3
  } else rs = Math.max(0, rs - (h.air ? 2 : 16) * dt);                           // thả phím: giảm tốc (đang bay thì gần như giữ đà)
  if (l > 0 && !h.air && h.jcd <= 0 && rs >= maxV * HORSE.autoMin && Math.abs(diff) < 0.6) autoJump(h, rs);   // đang đà x3 gặp vật cản → tự nhảy
  const step = rs * dt * (l > 0 && Math.abs(diff) > 0.2 ? Math.max(0.35, Math.cos(diff)) : 1), nx = h.x + Math.sin(h.rot) * step, nz = h.z + Math.cos(h.rot) * step;
  if (can(h, nx, nz)) { h.x = nx; h.z = nz; }
  else if (can(h, nx, h.z)) { h.x = nx; rs *= 0.9; } else if (can(h, h.x, nz)) { h.z = nz; rs *= 0.9; }   // trượt dọc vật cản
  else rs = Math.min(rs, PLAYER_SPEED * 0.4) * 0.6;                                                           // đâm vào vật cản
  h.sp = rs;
  if (!h.air) hoofAcc += rs * dt; if (hoofAcc > 3) { hoofAcc = 0; sfx.hoof(clampN(0.5 + rs / maxV * 0.5, 0.4, 1)); }   // tiếng vó theo nhịp
  m.x = h.x; m.z = h.z; m.y = h.y + RIDE_Y + backLift(h.mesh) * HORSE.size; m.vy = 0; m.px = m.x; m.pz = m.z;
  m.rot = yaw; m.legBack = false; m.legRot = m.rot + clampN(wrap(h.rot - m.rot), -1.2, 1.2);   // thân quay theo chuột (ngắm bắn), hông / chân theo hướng ngựa
}

/** Băng giá trên ngựa (giống người chơi, xem altitude.ts): ở trên độ cao ALT.frostFrom thì phủ dần — đứng yên lâu phủ nhanh hơn đi / chạy (moveMul); tự đi lên núi hay đang được cưỡi đều bị. Xuống thấp hoặc gần lửa trại thì tan dần. */
function frostTick(h: Horse, dt: number) {
  if (h.y > ALT.frostFrom) {
    const alt = clampN((h.y - ALT.frostFrom) / (ALT.peak - ALT.frostFrom), 0, 1);
    h.cold += (ALT.rateLow + (ALT.rateHigh - ALT.rateLow) * alt) * (h.sp > 1 ? ALT.moveMul : 1) * dt;
  } else h.cold -= ALT.warm * dt;
  if (Math.hypot(h.x - CAMP[0], h.z - CAMP[1]) < ALT.campR) h.cold -= ALT.campWarm * dt;
  h.cold = clampN(h.cold, 0, 1);
  setFrost(h.uF, h.cold);
}
const SADDLE_Y = 1.36;

/* ───── NGỰA XEM TRƯỚC (chợ + phòng thay đồ: ảnh vật phẩm ngựa / yên và khung "nhân vật cưỡi ngựa") ───── */
/** Chờ mô hình Horse.glb nạp xong (true) — false nếu nạp lỗi. Nạp xong rồi thì trả về ngay. */
export function horseRigReady(): Promise<boolean> {
  return RIG ? Promise.resolve(true) : loadFailed ? Promise.resolve(false) : new Promise<boolean>((r) => rigWaiters.push(r));
}
/**
 * Ngựa THẬT (cùng Horse.glb + cùng cách tô màu với ngựa trong ván) đứng yên, nhìn về +z, chân chạm y = 0, yên đặt đúng chỗ người ngồi (RIDE_Y).
 * `coat` = màu lông (không có → nâu đỏ), `saddle` = bộ màu yên, `withSaddle` = có đặt yên lên lưng hay không. Chưa nạp xong mô hình → null.
 * Mỗi lần gọi là một bản geometry riêng → gọi disposeGroup() khi bỏ.
 */
export function buildHorsePreview(coat: HorseCoatLook | undefined, saddle: SaddleLook | undefined, withSaddle: boolean, set?: HorseSetLook): THREE.Group | null {
  if (!RIG) return null;
  const p = makeHorse(RIG, coat ? { name: "preview", ...coat } : COATS[4], 123), inf = p.mesh.morphTargetInfluences!;
  for (let i = 0; i < RIG.nT; i++) inf[i] = 0; inf[RIG.nT] = 1;                                   // đúng tư thế ĐỨNG của ngựa trong ván khi đứng yên (a = 0)
  p.mesh.position.set(0, -yOff(0) * HORSE.scale, 25 * HORSE.scale);
  p.saddle.visible = withSaddle; p.saddle.position.y = SADDLE_Y; paintSaddle(p.saddle, saddle);
  if (set) buildGear({ geo: RIG.geo, cat: RIG.cat, S: set, saddle: p.saddle, uGraze: p.uGraze, mesh: p.mesh, parent: p.root, scale: HORSE.scale }).update(0, 0.4, inf, 0);   // ảnh chợ: giáp + hào quang
  return p.root;
}
/**
 * NGỰA SỐNG cho khung xem trước "nhân vật cưỡi ngựa": cùng cách hoạt hình morph như ngựa trong ván (đứng → đi → kiệu → phi theo tốc độ `sp`, nhảy = bốn chân duỗi + ngẩng / chúi mũi) và mặc bộ giáp `set` nếu có.
 * `step()` trả về độ cao hông người cưỡi so với mặt đất (RIDE_Y, nhún theo nhịp phi) — avatarView đặt người lên đó. Khi bỏ: dispose() rồi disposeGroup(root).
 */
export interface HorseLive { root: THREE.Group; step(dt: number, t: number, sp: number, jumping: boolean, vy: number): number; dispose(): void }
export function makeHorseLive(coat: HorseCoatLook | undefined, saddle: SaddleLook | undefined, set?: HorseSetLook): HorseLive | null {
  if (!RIG) return null;
  const R = RIG, p = makeHorse(R, coat ? { name: "preview", ...coat } : COATS[4], 123), inf = p.mesh.morphTargetInfluences!, nT = R.nT, tm = R.times, vv = R.vals, nk = tm.length;
  p.saddle.visible = true; p.saddle.position.y = SADDLE_Y; paintSaddle(p.saddle, saddle);
  const gear = set ? buildGear({ geo: R.geo, cat: R.cat, S: set, saddle: p.saddle, uGraze: p.uGraze, mesh: p.mesh, parent: p.root, scale: HORSE.scale }) : null;
  let a = 0, clk = 0, airK = 0, airP = 0;
  return {
    root: p.root,
    step(dt, t, sp, jumping, vy) {
      a += ((sp < 0.3 ? 0 : sp < 6 ? 0.4 : sp < 11 ? 0.72 : 1) - a) * Math.min(1, dt * 4);
      const moving = sp > 0.15, asp = 3 + Math.min(sp, 21) * 0.5;
      if (moving) clk = (clk + dt * R.dur * (0.32 + 0.16 * asp)) % R.dur;
      airK += ((jumping ? 1 : 0) - airK) * Math.min(1, dt * (jumping ? 14 : 9));
      airP += ((jumping ? clampN(-vy * 0.05, -0.35, 0.3) : 0) - airP) * Math.min(1, dt * 10);
      let i0 = 0; while (i0 < nk - 2 && clk >= tm[i0 + 1]) i0++;
      const f = Math.max(0, Math.min(1, (clk - tm[i0]) / (tm[i0 + 1] - tm[i0]))), aa = moving || a > 0.02 ? a : 0;
      for (let k = 0; k < nT; k++) inf[k] = lerpN(aa * (vv[i0 * nT + k] * (1 - f) + vv[(i0 + 1) * nT + k] * f), k === 1 ? 1 : 0, airK);
      inf[nT] = lerpN(1 - aa, 0, airK);
      p.uGraze.value = 0.07 * Math.sin(t * 0.8);
      const bob = moving ? Math.abs(Math.sin(clk / R.dur * Math.PI * 2 * 2)) : 0;
      p.root.rotation.set(airP, 0, 0);
      p.mesh.position.set(0, -lerpN(yOff(a), 0, airK) * HORSE.scale + bob * 0.03 * a, 25 * HORSE.scale);
      const lift = backLift(p.mesh); p.saddle.position.y = SADDLE_Y + lift;
      gear?.update(dt, t, inf, p.uGraze.value);
      return RIDE_Y + lift * HORSE.size;
    },
    dispose() { gear?.dispose(); },
  };
}
export function updateHorses(dt: number, t: number) {
  if (!ready) { if (RIG) { spawn(RIG); warmHorseVoices(); } else return; }
  const R = RIG!, pl = G.phase === "play" && !CINE.active && !G.ghost ? me() : null, nT = R.nT, tm = R.times, vv = R.vals, nk = tm.length;
  if ((ride || taming) && (!pl || W.hp <= 0)) forceReset();
  untiltRiders(); fxTick(dt); RID.clear();
  for (const h of HORSES) {
    const hidx = HORSES.indexOf(h), pup = puppet(hidx);
    if (pup) { const tg = HTGT.get(hidx); if (tg) {   // ngựa do máy khác điều khiển: bám theo bản tin
      const k = 1 - Math.exp(-dt * 10), jump = Math.hypot(tg[1] - h.x, tg[3] - h.z) > 6;
      if (jump) { h.x = tg[1]; h.z = tg[3]; h.rot = tg[4]; } else { h.x += (tg[1] - h.x) * k; h.z += (tg[3] - h.z) * k; h.rot += wrap(tg[4] - h.rot) * k; }
      h.st = tg[5] as 0 | 1 | 2 | 3 | 4; h.sp = tg[6]; h.tamed = !!tg[8]; h.hp = tg[9]; { const ow = HOWN.get(hidx); h.rider = !!tg[10] && ow !== undefined && !NET.gone.has(ow); if (!h.rider) h.bot = -1; } h.mt = 1; if (tg[7] && !h.dead) killHorse(h);
      // nhảy: chủ ngựa gửi cả độ cao + cờ "đang bay" → máy này diễn đúng cú nhảy (trước đây ngựa đứng yên dưới đất còn người cưỡi thì bay lên)
      h.air = !!tg[11]; h.vy = tg[12] ?? 0; h.y += (tg[2] - h.y) * (h.air ? Math.min(1, dt * 22) : k); if (Math.abs(tg[2] - h.y) > 3) h.y = tg[2];
    } }
    if (!pup && h.bot >= 0 && G.phase !== "play") botDrop(h, true);   // họp / hết ván: bot xuống ngựa
    if (!pup) h.rider = h === ride || h.bot >= 0;   // chủ ngựa là máy này: chỉ "có người cưỡi" khi CHÍNH MÌNH đang cưỡi (cờ cũ nhận từ mạng không được giữ lại)
    const far = camera.position.distanceTo(V.set(h.x, h.y, h.z)), vis = CINE.active || far < HORSE.drawDist || h.rider;
    h.root.visible = vis; if (!vis) continue;
    h.kick = Math.max(0, h.kick - dt * 3); h.neighCd = Math.max(0, h.neighCd - dt);
    frostTick(h, dt);
    if (!h.dead) voiceTick(h, dt, far, pl);
    // ── chảy máu: máu rỉ ra từ vết thương, mất máu dần cho tới khi vết thương ngừng ──
    if (h.bleedT > 0) {
      h.bleedT -= dt;
      if (!h.dead) { h.hp -= HORSE.bleedDps * dt; if (h.hp <= 0) killHorse(h); }
      h.bleedAcc += dt;
      if (h.bleedAcc > 0.07) {
        h.bleedAcc = 0; const c = Math.cos(h.rot), s = Math.sin(h.rot), w = h.wl;
        burst(V.set(h.x + w[0] * c + w[2] * s, h.y + w[1], h.z - w[0] * s + w[2] * c), "blood", 2, 1.1, 0.055, 0.6, 0.1);
      }
    }
    if (h.dead) {   // ngã nằm nghiêng bên sườn rồi nằm yên (xác ở lại, vũng máu dưới thân)
      h.deadT += dt; const k = ease(Math.min(1, h.deadT / 0.8)), c = Math.cos(h.rot), s = Math.sin(h.rot);
      for (let i = 0; i < nT; i++) h.mesh.morphTargetInfluences![i] = 1 / nT; h.mesh.morphTargetInfluences![nT] = 0;
      h.uGraze.value = 0.5 * k; h.saddle.position.y = SADDLE_Y;
      h.root.position.set(h.x + c * h.side * 0.55 * k, h.y + 0.3 * k, h.z - s * h.side * 0.55 * k); h.root.rotation.set(h.pitch * (1 - k), h.rot, h.side * (Math.PI / 2) * k);
      h.mesh.position.set(0, -yOff(0) * HORSE.scale, 25 * HORSE.scale);
      continue;
    }
    // ── thu phục ──
    if (h === taming) {
      const m = me();
      if (!pl || Math.hypot(m.x - h.x, m.z - h.z) > HORSE.reach + 2.4) cancelTame(h, true);
      else {
        h.tameT += dt; h.st = 0; h.t = 1; h.rot += wrap(Math.atan2(m.x - h.x, m.z - h.z) - h.rot) * Math.min(1, dt * 3);   // ngựa dịu lại, quay mặt về phía người
        tameTick(h, dt); if (h.tameT >= HORSE.tameTime) finishTame(h);
      }
    }
    if (h.autoT > 0 && !h.rider) { h.autoT -= dt; if (h.autoT <= 0 && pl && canAct() && !ride && nearHorse() === h) mount(h); }   // thu phục xong → tự leo lên cưỡi
    h.saddleK += ((h.tamed ? 1 : 0) - h.saddleK) * Math.min(1, dt * 6); h.saddle.visible = h.saddleK > 0.02; h.saddle.scale.setScalar(Math.max(0.01, h.saddleK));
    // ── não: đổi trạng thái (ngựa đang được cưỡi do rideStep điều khiển) ──
    if (!h.rider && !pup) {
      h.t -= dt;
      if (h.st <= 1) { if (h.t <= 0) choose(h); }
      else {
        const dx = h.tx - h.x, dz = h.tz - h.z, d = Math.hypot(dx, dz);
        if (d < 1.3 || h.t <= 0) { h.st = 0; h.t = 1.5 + Math.random() * 3; }
        else {
          const want = h.st === 4 ? HORSE.gallop : h.st === 3 ? HORSE.trot : HORSE.walk, diff = wrap(Math.atan2(dx, dz) - h.rot);
          h.rot += diff * Math.min(1, dt * (h.st === 4 ? 2.2 : h.st === 3 ? 2.8 : 2.4));
          const go = Math.abs(diff) < 0.7 ? 1 : 0.15;
          h.sp += (want * go - h.sp) * Math.min(1, dt * 2.5);
          const nx = h.x + Math.sin(h.rot) * h.sp * dt, nz = h.z + Math.cos(h.rot) * h.sp * dt;
          const hit = pl && Math.hypot(pl.x - (nx + Math.sin(h.rot) * 1.5), pl.z - (nz + Math.cos(h.rot) * 1.5)) < 1.7;   // người chơi chắn đường → đứng lại
          if (!hit && !blockedByHorse(h, nx, nz) && canStep(h.x, h.z, groundAt(h.x, h.z), nx, nz) && !wallNear(nx, nz, 1.0) && H(Math.floor(nx), Math.floor(nz)) >= 1) { h.x = nx; h.z = nz; }
          else { h.st = 0; h.t = 1 + Math.random() * 2; }
        }
      }
      if (h.st <= 1) h.sp += (0 - h.sp) * Math.min(1, dt * 4);
    }
    // ── người chơi không đi xuyên ngựa (3 vòng tròn dọc thân) ──
    if (pl && !h.rider && Math.abs(pl.y - h.y) < 1.8) for (const o of [-0.9, 0, 0.9]) {
      const cx = h.x + Math.sin(h.rot) * o, cz = h.z + Math.cos(h.rot) * o, dx = pl.x - cx, dz = pl.z - cz, d = Math.hypot(dx, dz);
      if (d < 1.0) { const k = d > 1e-4 ? (1.0 - d) / d : 0; pl.x += (d > 1e-4 ? dx : 1) * k; pl.z += dz * k; }
    }
    // ── dáng đứng: bám đất, nghiêng theo dốc ──
    const sn = Math.sin(h.rot), cs = Math.cos(h.rot), gy = groundAt(h.x, h.z), gf = groundAt(h.x + sn * 1.2, h.z + cs * 1.2), gbk = groundAt(h.x - sn * 1.2, h.z - cs * 1.2);
    if (pup && HTGT.has(hidx)) { /* ngựa của máy khác: độ cao lấy từ bản tin (ở trên), không tự rơi / không tự bám đất */ }
    else if (h.air) {   // đang nhảy: bay theo trọng lực tới khi chạm đất (có thể đáp lên bậc cao hơn)
      h.vy -= HORSE.gravity * dt; h.y += h.vy * dt;
      if (h.y <= gy && (h.vy <= 0 || h.y < gy - 0.01)) {
        h.y = gy; h.air = false; h.jcd = 0.25;
        if (wallHit(h.x, h.z, 0.9)) unstick(h);
        if (near60(h)) { sfx.hoof(1); sfx.hoof(0.7); }
        if (Math.random() < 0.35) say(h, "blow", 0.6);
        burst(V.set(h.x, h.y + 0.1, h.z), "dust", 10, 2.8, 0.1, 0.7, 0.7);
        if (h.rider) hooks.shake(0.18);
        h.vy = 0;
      }
    } else {   // nâng thân vừa đủ để móng trước / sau không cắm vào sườn dốc (tối đa 0,7 m, tránh bị vách đẩy bổng)
      const k = Math.tan(h.pitch), front = groundAt(h.x + sn * 0.9, h.z + cs * 0.9) + 0.9 * k, back = groundAt(h.x - sn * 0.9, h.z - cs * 0.9) - 0.9 * k;
      const ty = Math.min(gy + 0.7, Math.max(gy, front, back));
      h.y += (ty - h.y) * Math.min(1, dt * (ty > h.y ? 20 : 9));
    }
    h.airK += ((h.air ? 1 : 0) - h.airK) * Math.min(1, dt * (h.air ? 14 : 9));
    h.airP += ((h.air ? clampN(-h.vy * 0.05, -0.35, 0.3) : 0) - h.airP) * Math.min(1, dt * 10);   // bay lên: ngẩng đầu · rơi xuống: chúi mũi
    h.pitch += (Math.max(-0.55, Math.min(0.55, -Math.atan2(gf - gbk, 2.4))) - h.pitch) * Math.min(1, dt * 8);
    h.graze += ((h.st === 1 && !h.rider ? 1 : 0) - h.graze) * Math.min(1, dt * 1.5);
    // ── hoạt hình morph: a = biên độ quanh tư thế trung bình; clk chạy theo tốc độ thật (đỡ trượt chân) ──
    const aT = h.rider ? (h.sp < 0.3 ? 0 : h.sp < 6 ? 0.4 : h.sp < 11 ? 0.72 : 1) : AMP[h.st] * Math.min(1, h.sp / (h.st === 4 ? HORSE.gallop : h.st === 3 ? HORSE.trot : HORSE.walk) + 0.001);   // cưỡi: đi → kiệu → phi theo tốc độ
    h.a += (aT - h.a) * Math.min(1, dt * 4);
    const moving = h.sp > 0.15, asp = h.rider ? 3 + Math.min(h.sp, 21) * 0.5 : h.sp;
    if (moving) h.clk = (h.clk + dt * R.dur * (0.32 + 0.16 * asp)) % R.dur;                // ~0,6 chu kỳ/s lúc đi bộ · ~0,95 lúc kiệu · ~1,6 lúc phi
    let i0 = 0; while (i0 < nk - 2 && h.clk >= tm[i0 + 1]) i0++;
    const f = Math.max(0, Math.min(1, (h.clk - tm[i0]) / (tm[i0 + 1] - tm[i0]))), inf = h.mesh.morphTargetInfluences!, a = moving || h.a > 0.02 ? h.a : 0;
    for (let k = 0; k < nT; k++) inf[k] = lerpN(a * (vv[i0 * nT + k] * (1 - f) + vv[(i0 + 1) * nT + k] * f), k === 1 ? 1 : 0, h.airK);   // lúc nhảy: tư thế bốn chân duỗi (morph 1)
    inf[nT] = lerpN(1 - a, 0, h.airK);                                                                                                       // đứng yên = tư thế ĐỨNG (chân thẳng, đuôi cụp); chạy càng nhanh càng chuyển sang chu kỳ phi, đuôi bay lên
    h.uGraze.value = 1.15 * h.graze + 0.07 * Math.sin(t * 0.8 + h.seed) * (1 - h.graze) + 0.06 * h.graze * Math.sin(t * 4.5 + h.seed) + h.kick * 0.45;   // đứng: đầu gật nhẹ · gặm: cúi + nhai · trúng đạn: hất đầu
    // ── đặt mô hình: đáy chân chạm đất theo biên độ hiện tại ──
    h.root.position.set(h.x, h.y + Math.sin(h.kick * Math.PI) * 0.05, h.z); h.root.rotation.set(h.pitch + h.airP - h.kick * 0.1, h.rot, 0);
    h.mesh.position.set(0, -lerpN(yOff(h.a), 0, h.airK) * HORSE.scale + (moving ? Math.abs(Math.sin(h.clk / R.dur * Math.PI * 2 * 2)) * 0.03 * h.a : 0), 25 * HORSE.scale);
    const lift = backLift(h.mesh); h.saddle.position.y = SADDLE_Y + lift;
    h.gear?.update(dt, t, inf, h.uGraze.value);   // giáp bám theo morph vừa tính + hạt hào quang
    // ── người cưỡi bám theo yên (mesh người đã được main.ts đặt trước đó → cập nhật lại độ cao) ──
    if (h === ride && h.mt >= 1 && pl) { pl.y = h.y + RIDE_Y + lift * HORSE.size; if (!pl.g.userData.posed) seatRider(pl.g, h, pl.g.rotation.y, pl.y - h.y); }
    // ── lính khác (bot máy này / bot + người máy khác) ngồi trên yên: ghi vào RID (characters.ts vẽ tư thế cưỡi) và bám theo ngựa ──
    { const rb = h === ride ? G.slot : pup ? (HTGT.get(hidx)?.[13] ?? -1) : h.bot;
      if (h.rider && rb >= 0 && rb !== G.slot) {
        RID.set(rb, h);
        const e = entities[rb];
        if (e && h.mt >= 1 && !isHuman(rb) && !e.dead && !e.out) {   // người thật máy khác: vị trí do bản tin của họ quyết định, chỉ bot mới bị ghim lên yên
          e.x = h.x; e.z = h.z; e.y = h.y + RIDE_Y + lift * HORSE.size; e.vy = 0; e.px = e.x; e.pz = e.z; e.rot = h.rot; e.legRot = h.rot;
          seatRider(e.g, h, e.rot, e.y - h.y);   // main.ts đã đồng bộ mesh trước khi ngựa di chuyển ở khung này → đặt lại cho khớp
        }
        else if (e && h.mt >= 1 && !e.dead && !e.out && !e.g.userData.posed) seatRider(e.g, h, e.g.rotation.y, RIDE_Y + lift * HORSE.size);   // người chơi khác
      } else if (h === ride) RID.set(G.slot, h);
    }
  }
}


/* ═════════════ BOT LÍNH: THU PHỤC · CƯỠI · NHẢY NGỰA ═════════════
 * gameplay/botHorse.ts QUYẾT ĐỊNH (thấy ngựa → chạy lại → thu phục → lên yên → phi ngẫu nhiên → xuống), phần dưới là THÂN: dùng đúng luật ngựa của người chơi
 * (thời gian thu phục, leo yên, tăng tốc dần tới x3, tự nhảy qua vật cản, nhảy khi bị chặn). Chạy trên máy chạy AI (solo: mọi bot; PvP: bot-master) —
 * máy khác chỉ "diễn lại" qua bản tin ngựa (horseSnap[13] = chỉ số lính ngồi trên yên → RID → tư thế cưỡi).
 */
const BM = new Map<number, { x: number; y: number; z: number }>();   // chỗ bot đứng trước khi nhảy lên yên
/** Bot `i` có được phép dùng con ngựa này không: còn sống, không ai cưỡi / đang thu phục, không phải ngựa của NGƯỜI (người chơi đã thu phục thì bot không đụng tới), do máy này điều khiển. */
export function botCanUse(h: Horse, i: number): boolean {
  const hi = HORSES.indexOf(h); if (hi < 0 || h.dead || h.rider || h.air || taming === h || puppet(hi)) return false;
  if (h.bot >= 0 || (h.tb >= 0 && h.tb !== i)) return false;
  const ow = HOWN.get(hi); if (ow !== undefined && ow !== G.slot) return false;
  return h.tamed ? h.own >= 0 : true;
}
/** Con ngựa dùng được GẦN nhất trong bán kính r (cùng tầng độ cao); `skip` = ngựa đã có bot khác nhắm tới. */
export function botFindHorse(x: number, y: number, z: number, r: number, i: number, skip: (h: Horse) => boolean): Horse | null {
  let best: Horse | null = null, bd = r;
  for (const h of HORSES) { if (!botCanUse(h, i) || skip(h) || Math.abs(h.y - y) > 4) continue; const d = Math.hypot(h.x - x, h.z - z); if (d < bd) { bd = d; best = h; } }
  return best;
}
/** Bot đứng sát ngựa hoang, giữ yên HORSE.tameTime giây → thu phục (ngựa dịu lại, quay mặt về phía bot). Trả về true khi xong. */
export function botTame(e: Entity, h: Horse, dt: number): boolean {
  if (h.tamed) return true;
  if (h.tb !== e.i) { claim(h); h.tb = e.i; h.tameT = 0.001; say(h, "nicker", 0.7); }
  h.st = 0; h.t = 1; h.sp *= 0.8; h.rot += wrap(Math.atan2(e.x - h.x, e.z - h.z) - h.rot) * Math.min(1, dt * 3);
  h.tameT += dt;
  if (Math.random() < dt * 14 && near60(h)) { const a = Math.random() * Math.PI * 2; burst(V.set(h.x + Math.cos(a) * 1.8, h.y + 0.1, h.z + Math.sin(a) * 1.8), "spark", 1, 0.5, 0.075, 1.0, 2.4); }   // tia sáng nhỏ như lúc người chơi thu phục
  if (h.tameT < HORSE.tameTime) return false;
  h.tameT = 0; h.tb = -1; h.tamed = true; h.own = e.i; h.autoT = 0;
  if (near60(h)) { burst(V.set(h.x, h.y + 0.8, h.z), "spark", 22, 6, 0.1, 1.3, 3.6); sfx.tame(); }
  say(h, "whinny", 0.8, 60);
  return true;
}
export function botTameCancel(h: Horse) { if (h.tb < 0) return; h.tb = -1; h.tameT = 0; if (ride !== h && taming !== h) release(h); }
/** Bot nhảy lên yên (leo cung tròn trong HORSE.mountTime, do botRideStep làm tiếp). */
export function botMount(e: Entity, h: Horse) {
  claim(h); h.tb = -1; h.tameT = 0; h.own = e.i; h.bot = e.i; h.rider = true; h.mt = 0; h.autoT = 0; h.st = 4; h.sp = 0; h.air = false; h.vy = 0; h.jcd = 0; h.stk = 0; h.hf = 0;
  BM.set(e.i, { x: e.x, y: e.y, z: e.z }); e.vy = 0;
  say(h, Math.random() < 0.5 ? "nicker" : "snort", 0.7, 60); h.vt = rnd(6, 12);
}
/** Có vật cản NHẢY QUA ĐƯỢC ngay trước mũi (gốc cây / thùng / bậc đất cao hơn 1 khối nhưng ≤ maxRise) và chỗ đáp an toàn. */
function jumpOver(h: Horse) {
  const sn = Math.sin(h.rot), cs = Math.cos(h.rot);
  for (const d of [1.4, 2.2]) {
    const px = h.x + sn * d, pz = h.z + cs * d, w = wallHit(px, pz, 1.0);
    if (w) return jumpable(w) && walkable(h.x + sn * (d + 2.8), h.z + cs * (d + 2.8)) && !wallHit(h.x + sn * (d + 2.8), h.z + cs * (d + 2.8), 1.2);
    const rise = groundAt(px, pz) - h.y; if (rise > STEP + 0.01 && rise <= HORSE.maxRise) return true;
  }
  return false;
}
/**
 * Mỗi khung hình khi bot đang ngồi trên yên: phi về (tx, tz) — `far` = khoảng cách còn lại tới ĐÍCH CUỐI (xa thì phi hết tốc, gần thì thả chậm).
 * Cùng luật với rideStep của người chơi: xuất phát ở tốc độ chạy bộ rồi tăng dần tới x3, cua gắt thì phanh, đang đà lớn gặp vật cản thì TỰ NHẢY,
 * bị chặn mà vật cản nhảy qua được thì NHẢY. Kẹt lâu (h.stk) → AI cho bot xuống ngựa đi bộ.
 */
export function botRideStep(e: Entity, h: Horse, dt: number, tx: number, tz: number, far: number) {
  if (h.mt < 1) {   // leo lên yên: nhảy cung tròn từ chỗ đứng lên yên, ngựa đứng yên
    h.mt = Math.min(1, h.mt + dt / HORSE.mountTime); const k = ease(h.mt), m0 = BM.get(e.i) ?? { x: e.x, y: e.y, z: e.z };
    e.x = lerpN(m0.x, h.x, k); e.z = lerpN(m0.z, h.z, k); e.y = lerpN(m0.y, h.y + RIDE_Y, k) + Math.sin(Math.PI * k) * 0.55; e.vy = 0; e.px = e.x; e.pz = e.z;
    e.legRot = e.rot; h.sp = 0; return;
  }
  const maxV = PLAYER_SPEED * HORSE.rideMul, dx = tx - h.x, dz = tz - h.z, go = Math.hypot(dx, dz) > 1.2;
  h.jcd = Math.max(0, h.jcd - dt);
  let rs = h.sp, diff = 0;
  if (go) {
    diff = wrap(Math.atan2(dx, dz) - h.rot);
    const turn = lerpN(4.8, 2.1, clampN(rs / maxV, 0, 1)); h.rot += clampN(diff, -turn * dt, turn * dt);
    const ad = Math.abs(diff), cap = ad > 0.9 ? PLAYER_SPEED * 0.7 : ad > 0.45 ? PLAYER_SPEED * 1.4 : maxV * (far > 26 ? 0.92 : far > 12 ? 0.62 : 0.38);
    if (rs < PLAYER_SPEED * 0.8) rs = Math.min(PLAYER_SPEED * 0.8, rs + 26 * dt);
    else if (rs < cap) rs = Math.min(cap, rs + HORSE.rideAccel * 1.6 * dt);
    else rs = Math.max(cap, rs - 14 * dt);
  } else rs = Math.max(0, rs - 16 * dt);
  if (go && !h.air && h.jcd <= 0 && rs >= maxV * HORSE.autoMin && Math.abs(diff) < 0.6) autoJump(h, rs);   // đang đà x3 gặp vật cản → tự nhảy (y như người chơi)
  const step = rs * dt * (go && Math.abs(diff) > 0.2 ? Math.max(0.35, Math.cos(diff)) : 1), nx = h.x + Math.sin(h.rot) * step, nz = h.z + Math.cos(h.rot) * step;
  if (can(h, nx, nz)) { h.x = nx; h.z = nz; }
  else if (can(h, nx, h.z)) { h.x = nx; rs *= 0.9; } else if (can(h, h.x, nz)) { h.z = nz; rs *= 0.9; }
  else {
    rs = Math.min(rs, PLAYER_SPEED * 0.4) * 0.6;
    if (go && !h.air && h.jcd <= 0 && jumpOver(h)) { rs = Math.max(rs, PLAYER_SPEED); launch(h); }   // bị chặn bởi vật cản thấp → NHẢY qua
  }
  h.sp = rs;
  h.stk = go && !h.air && rs < PLAYER_SPEED * 0.5 ? h.stk + dt : Math.max(0, h.stk - dt * 2);
  e.x = h.x; e.z = h.z; e.y = h.y + RIDE_Y + backLift(h.mesh) * HORSE.size; e.vy = 0; e.px = e.x; e.pz = e.z; e.rot = h.rot; e.legRot = h.rot; e.legBack = false;
  if (!h.air) h.hf += rs * dt;
  if (h.hf > 3) { h.hf = 0; const d = Math.hypot(h.x - camera.position.x, h.z - camera.position.z); if (d < 45) sfx.hoof(clampN(0.5 + rs / maxV * 0.5, 0.4, 1) * clampN(1 - d / 45, 0.1, 1)); }   // tiếng vó nhỏ dần theo khoảng cách
}
/** Bot xuống ngựa (chủ động hoặc bị hất): đứng cạnh thân ngựa, ngựa ở lại (vẫn là ngựa đã thu phục, đứng chờ). */
function botDrop(h: Horse, forced: boolean) {
  const i = h.bot, e = entities[i]; h.bot = -1; h.rider = false; h.mt = 1; h.stk = 0; release(h); h.st = 0; h.t = 3 + Math.random() * 4; h.sp *= 0.5;
  if (!e) return;
  say(h, "nicker", 0.5, 50);
  const c = Math.cos(h.rot), sn = Math.sin(h.rot);
  for (const side of [1, -1]) { const x = h.x + c * 1.35 * side, z = h.z - sn * 1.35 * side; if (walkable(x, z) && canStep(h.x, h.z, groundAt(h.x, h.z), x, z)) { e.x = x; e.z = z; break; } }
  e.y = Math.max(e.y, groundAt(e.x, e.z) + 0.3); e.vy = forced ? 4.5 : 2.2; e.px = e.x; e.pz = e.z; e.legRot = e.rot; e.wait = 0.5;
}
export function botDismount(i: number, forced = false) { const h = HORSES.find((x) => x.bot === i); if (h) botDrop(h, forced); }
/** Bot `i` đang ngồi trên con ngựa nào (do máy này điều khiển). */
export const botHorseOf = (i: number): Horse | null => HORSES.find((x) => x.bot === i) ?? null;
