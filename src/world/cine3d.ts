import * as THREE from "three";
import { scene, camera, sun, hemi, sky, sunOrb, torch } from "./scene";
import { realLook } from "./daycycle";
import { buildSoldier, defOf, PX, shade } from "./soldier";
import { attachGun, type GunRig } from "./guns";
import { curlArm } from "./gunpose";
import { buildBlackHawk } from "./blackhawk";
import { COLORS, SQUAD, type GunId } from "../config";
import { CINE, VO } from "./cineState";
import { reserved, WALLS, CANOPIES } from "./map";
import { groundAt, walkable, H, slopeAt, CAMP_Y, CORE_R } from "./island";
import { reachable } from "./nav";
import { cineSfx, heliSfx } from "../audio";
import { say, voicePreload, voiceStop } from "../voice";
import { N, EXT, DEP_ORDER, SHOTS, rollDeploy, shotsEnd, T_DEP, PLANE_YAW, SEAT, planeAt, toWorld, RANK, TJ, DZ, LAND, stateOf, smooth, lerp, storm, DIVE, DEP, ALERT_LEAD, diveReset } from "./cinePath";
import { CALLSIGNS } from "../story";
import { t as t_ } from "../i18n";
import { cloudTexture } from "./cloudTex";

/**
 * Cảnh mở đầu 3D voxel — 5 phân cảnh khớp kịch bản 60 giây (CUTSCENE trong story.ts):
 *  0 (0:00) khoang máy bay: master shot toàn cảnh → cận cảnh biểu cảm từng người (giận, nghi, sợ, buồn, lạnh lùng, cười gượng…) → kẻ nội gián bấm bộ phát tín hiệu · 1 đèn xanh, ramp mở, lần lượt nhảy · 2 (0:22) rơi tự do vào tâm bão, sét, bộ đàm nhiễu ·
 *  3 (0:38) đồng hồ độ cao báo đỏ, dù tự bung, đập đầu, ngất · 4 (0:48) màn đen, rơi xuyên tán rừng xuống bùn, camera vút lên thấy cả đảo và những chiếc dù rải rác.
 * Mỗi beat là hàm thuần của (beat, t) nên bấm bỏ qua / nhảy beat vẫn đúng trạng thái. Quỹ đạo nằm ở cinePath.ts.
 */
/**
 * Phân cảnh 0 (khoang máy bay) — LỊCH CÚ MÁY. Muốn đổi nhịp phim chỉ cần sửa mấy số này (giây tính từ đầu phân cảnh):
 *  master shot (cuối khoang nhìn lên) → mỗi người một cú cận cảnh theo thứ tự SHOT → lùi ra toàn cảnh, ai cũng quay sang nhìn nhau.
 *  id 1 Bravo = TỨC GIẬN · 3 Delta = LẠNH LÙNG nhếch mép · 4 Echo = SỢ HÃI · 5 Foxtrot = BUỒN · 0 Bạn = VÔ CẢM đáng ngờ · 6 Golf = cười gượng, kẻ bấm bộ phát · 2 Charlie = hoang tưởng, gằn giọng.
 *  4 lính mới (11 nước = 11 lính): 7 Hotel = quân y, cười lo lắng · 8 India = kỹ sư thông tin, soi từng người · 9 Juliet = xạ thủ, lạnh như băng · 10 Kilo = tân binh, sợ hãi.
 */
const CAB = 45;
const SHOT: { id: number; a: number; e: number }[] = [
  { id: 1, a: 3.8, e: 6.8 }, { id: 3, a: 6.8, e: 9.4 }, { id: 4, a: 9.4, e: 12.0 }, { id: 5, a: 12.0, e: 14.6 },
  { id: 7, a: 14.6, e: 17.8 }, { id: 8, a: 17.8, e: 21.8 },
  { id: 0, a: 21.8, e: 25.1 }, { id: 9, a: 25.1, e: 27.9 }, { id: 10, a: 27.9, e: 30.9 }, { id: 6, a: 30.9, e: 36.9 }, { id: 2, a: 36.9, e: 42.7 },
];
const MASTER2 = 42.7;                                              // từ giây này: lùi ra toàn cảnh lần hai
const shotAt = (t: number) => SHOT.find((s) => t >= s.a && t < s.e);
const SA = (id: number) => SHOT.find((s) => s.id === id)!.a;       // giây bắt đầu cú cận cảnh của người id
/** Mọi điểm cắt cảnh (cả cắt trong cùng một người) — mỗi lần cắt có tiếng "bụp" + nhoè chuyển động. */
const SUBCUTS = [SA(8) + 1.6, SA(6) + 1.7, SA(6) + 3.2, SA(6) + 5.0, SA(4) + 1.5, SA(5) + 0.9, SA(0) + 1.4, SA(0) + 2.6, SA(2) + 1.5, SA(2) + 4.2];
const CUTS = [0, ...SHOT.map((s) => s.a), ...SUBCUTS, MASTER2].sort((x, y) => x - y);
/** Đèn "key" bám theo máy quay ở từng cú cận cảnh: [màu, cường độ] — đỏ gắt cho giận dữ, lạnh xanh cho nghi kỵ, xanh bệnh cho sợ hãi, cam ấm cho nỗi buồn… */
const KEY: Record<number, [number, number]> = { 7: [0x7be0a0, 2.6], 8: [0xa0b8ff, 2.4], 9: [0xd8e8ff, 2.2], 10: [0xffd8a0, 2.8], 1: [0xff3a22, 3.2], 3: [0x8fd8ee, 2.6], 4: [0xd0f0d8, 2.8], 5: [0xffbe84, 2.6], 0: [0x9ab4ff, 2.4], 6: [0x5af0b4, 3.0], 2: [0xff7a3a, 3.2] };
const WFLASH = [2.6, 8.9, 13.4, 19.7, 26.1, 30.6, 34.8, 39.4];   // thời điểm sét xa loé qua cửa sổ
export const BEAT_MIN = [CAB, 12, 16, 10.8 + EXT, 12];   // thời lượng hình ảnh mỗi phân cảnh (giây) — tổng 60 + EXT giây (phân cảnh 4 dài thêm để thấy rõ cú rơi)
const GUN_IDS: GunId[] = ["rifle", "pistol", "rifle", "pistol", "rifle", "sniper", "pistol", "pistol", "rifle", "sniper", "rifle"];

/* ───────────── ánh sáng / bầu trời theo từng cảnh ───────────── */
interface Look { top: number; mid: number; hor: number; fog: number; fogD: number; hemi: number; hemiC: number; sun: number; sunC: number; cloud: number; stars: number; orb: number }
const NIGHT0: Look = { top: 0x070b24, mid: 0x16224a, hor: 0x2b3c68, fog: 0x1d2a4d, fogD: 0.0035, hemi: 0.95, hemiC: 0x8fa4ff, sun: 0.55, sunC: 0xa9c0ff, cloud: 0x2a3558, stars: 1, orb: 0 };
const STORM0: Look = { top: 0x0d1016, mid: 0x1f252d, hor: 0x39424d, fog: 0x2a313a, fogD: 0.011, hemi: 0.6, hemiC: 0x9aa6b8, sun: 0.18, sunC: 0x8899aa, cloud: 0x20252c, stars: 0, orb: 0 };
const BLACK: Look = { top: 0x000000, mid: 0x020306, hor: 0x05070b, fog: 0x020306, fogD: 0.02, hemi: 0.02, hemiC: 0x333344, sun: 0, sunC: 0x000000, cloud: 0x050608, stars: 0, orb: 0 };
const DAWN: Look = { top: 0x4a78b4, mid: 0xf2a679, hor: 0xffd9a3, fog: 0xf0cfa4, fogD: 0.0055, hemi: 1.15, hemiC: 0xffe0c0, sun: 2.0, sunC: 0xffc890, cloud: 0xf2c9a8, stars: 0, orb: 1 };
const INTERIOR0: Look = { ...NIGHT0, hemi: 0.22, hemiC: 0x4f8294, sun: 0, fogD: 0.002 };   // trong khoang: tối, ánh teal nhẹ, đèn đỏ/xanh làm chủ đạo (Chiaroscuro)
const GREY0: Look = { top: 0x34445a, mid: 0x62788e, hor: 0xa3b4c0, fog: 0x8798a6, fogD: 0.0055, hemi: 0.95, hemiC: 0xb8cadb, sun: 0.4, sunC: 0xcfd9e2, cloud: 0x7b8a99, stars: 0, orb: 0 };   // bình minh xám lạnh trên biển
/** Ánh sáng cú máy bung dù: bão xé mây, mặt trời thấp (golden hour) chiếu ngược từ phía sau nhân vật → viền sáng (rim light) quanh người + dù; trời trên cao xanh thẫm, chân trời cam. */
const BREAK0: Look = { top: 0x182544, mid: 0x6f6385, hor: 0xffb070, fog: 0xe8a070, fogD: 0.0017, hemi: 1.0, hemiC: 0x9fb8ff, sun: 3.6, sunC: 0xffa75a, cloud: 0x6a5468, stars: 0, orb: 1 };
const FOREST_LOW0: Look = { top: 0x16302b, mid: 0x24493f, hor: 0x4a6b5c, fog: 0x2c4a40, fogD: 0.016, hemi: 0.75, hemiC: 0x8fd0b4, sun: 1.7, sunC: 0xe6f4c8, cloud: 0x24493f, stars: 0, orb: 0 };    // rừng ẩm xanh rêu, tia nắng xuyên kẽ lá
const FOREST_HIGH0: Look = { ...FOREST_LOW0, top: 0x3c6a6a, mid: 0x6a9b8a, hor: 0xb9d6b8, fog: 0x7fa593, fogD: 0.0045, hemi: 0.95 };
/** Các bộ ánh sáng đang dùng. Mỗi lần phim bắt đầu, buildLooks() dựng lại từ GIỜ THẬT của người chơi (daycycle.realLook): trưa thì bão là mây xám nhưng vẫn sáng, đêm thì bão tối đen,
 *  chiều tối thì dù bung dưới nắng cam… — khớp với trời khi vào đảo. Các hằng *0 ở trên chỉ còn giữ "gu" kịch bản (màu mây bão, rừng ẩm...). */
let NIGHT = NIGHT0, STORM = STORM0, GREY = GREY0, BREAK = BREAK0, FOREST_LOW = FOREST_LOW0, FOREST_HIGH = FOREST_HIGH0, INTERIOR = INTERIOR0;
let LOOK_DAY = 1, ORB_C = 0xfff6c8;   // 1 = ban ngày … 0 = đêm (làm nhỏ lens flare khi "mặt trời" thực ra là trăng) · màu quả cầu sáng trên trời
const mixHex = (a: number, b: number, k: number) => { const r = lerp((a >> 16) & 255, (b >> 16) & 255, k), g = lerp((a >> 8) & 255, (b >> 8) & 255, k), bl = lerp(a & 255, b & 255, k); return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl); };
const mixLook = (a: Look, b: Look, k: number): Look => ({
  top: mixHex(a.top, b.top, k), mid: mixHex(a.mid, b.mid, k), hor: mixHex(a.hor, b.hor, k), fog: mixHex(a.fog, b.fog, k), fogD: lerp(a.fogD, b.fogD, k), hemi: lerp(a.hemi, b.hemi, k),
  hemiC: mixHex(a.hemiC, b.hemiC, k), sun: lerp(a.sun, b.sun, k), sunC: mixHex(a.sunC, b.sunC, k), cloud: mixHex(a.cloud, b.cloud, k), stars: lerp(a.stars, b.stars, k), orb: lerp(a.orb, b.orb, k),
});

const scaleHex = (c: number, f: number) => (Math.min(255, Math.round(((c >> 16) & 255) * f)) << 16) | (Math.min(255, Math.round(((c >> 8) & 255) * f)) << 8) | Math.min(255, Math.round((c & 255) * f));
function buildLooks() {
  const r = realLook(), d = r.day; LOOK_DAY = d; ORB_C = r.orbC;
  NIGHT = { top: r.top, mid: r.mid, hor: r.hor, fog: r.fog, fogD: lerp(0.0035, 0.0048, d), hemi: r.hemi, hemiC: r.hemiC, sun: r.sun, sunC: r.sunC, cloud: r.cloud, stars: r.stars, orb: 0 };   // "trời quang" đúng giờ thật
  INTERIOR = { ...NIGHT, hemi: lerp(0.55, 0.6, d), hemiC: 0x7fb4c8, sun: 0, fogD: INTERIOR0.fogD };   // khoang có đèn trần: ánh nền trắng-lạnh, ban đêm không còn tối đen
  const sf = lerp(1, 2.6, d);   // bão ban ngày: xám sáng hơn nhiều so với bão ban đêm
  STORM = { top: mixHex(scaleHex(STORM0.top, sf), r.top, 0.2), mid: mixHex(scaleHex(STORM0.mid, sf), r.mid, 0.2), hor: mixHex(scaleHex(STORM0.hor, sf), r.hor, 0.2), fog: mixHex(scaleHex(STORM0.fog, lerp(1, 2.8, d)), r.fog, 0.2), fogD: STORM0.fogD,
    hemi: lerp(STORM0.hemi, r.hemi * 0.62, d), hemiC: mixHex(STORM0.hemiC, r.hemiC, d * 0.5), sun: lerp(STORM0.sun, r.sun * 0.14, d), sunC: STORM0.sunC, cloud: scaleHex(STORM0.cloud, lerp(1, 2.4, d)), stars: 0, orb: 0 };
  const gf = lerp(0.22, 1, d);   // trời xám sau bão: tối theo giờ
  GREY = { top: scaleHex(GREY0.top, gf), mid: scaleHex(GREY0.mid, gf), hor: scaleHex(GREY0.hor, gf), fog: scaleHex(GREY0.fog, gf), fogD: GREY0.fogD, hemi: r.hemi * 0.6, hemiC: mixHex(GREY0.hemiC, r.hemiC, 0.4), sun: r.sun * 0.125, sunC: mixHex(GREY0.sunC, r.sunC, 0.5), cloud: scaleHex(GREY0.cloud, gf), stars: 0, orb: 0 };
  BREAK = { ...NIGHT, fogD: Math.min(BREAK0.fogD, 0.0017), hemi: r.hemi * 0.9, sun: Math.max(r.sun * 1.12, 1.9), orb: 1 };   // mây xé ra → đúng trời hiện tại (nắng / hoàng hôn / trăng), ngược sáng làm viền sáng quanh người
  const forest = (high: boolean): Look => ({ ...NIGHT, fog: mixHex(r.fog, scaleHex(high ? FOREST_HIGH0.fog : FOREST_LOW0.fog, lerp(0.3, 1, d)), 0.45), fogD: high ? FOREST_HIGH0.fogD : FOREST_LOW0.fogD,
    hemi: Math.max(r.hemi * (high ? 0.6 : 0.48), 0.5), hemiC: mixHex(r.hemiC, FOREST_LOW0.hemiC, 0.35 * d), sun: r.sun * 0.53, stars: 0, orb: 0 });
  FOREST_LOW = forest(false); FOREST_HIGH = forest(true);
  setSunEl(Math.min(0.75, Math.max(0.2, r.sunEl)));   // mặt trời cao thật theo giờ (không xuống quá thấp / lên quá đỉnh để vẫn có ánh viền)
}

/* ───────────── dựng đối tượng (một lần) ───────────── */
const cineLight = new THREE.PointLight(0xff3a1a, 0, 10, 2); scene.add(cineLight);   // đèn đỏ báo nhảy (tạo sẵn để không phải biên dịch lại shader giữa chừng)
const root = new THREE.Group();
const mt = (c: number, r = 0.85, m = 0.1) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
const mb = (c: number) => new THREE.MeshBasicMaterial({ color: c, fog: false });
const bx = (g: THREE.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) => { const k = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); k.position.set(x, y, z); g.add(k); return k; };

const plane = new THREE.Group(); let doors: THREE.Group[] = [], rotorMain: THREE.Group, rotorTail: THREE.Group;   // trực thăng Black Hawk (blackhawk.ts) · cửa trượt hai bên hông · cánh quạt chính / đuôi
const lampMat = mb(0xff2a2a), tipR = mb(0xff2020), tipG = mb(0x20ff40);
const cabLampMat = mb(0xfff4d8), cabLedMat = mb(0x40ff90), cabPoolMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.4, fog: false, side: THREE.DoubleSide });   // đèn trần khoang · LED chỉ lối · vệt sáng cộng dồn (không phải PointLight → không làm biên dịch lại shader)
const PANE_DARK = 0x0b1424, PANE_FLASH = 0x7ba0d4, paneMat = mb(PANE_DARK);   // kính cửa sổ phía trong khoang: tối, chớp sáng theo sét xa
const GHOST_Z = 0, GHOST_Y = 1.5;
let ghost: THREE.Mesh, ghostMat: THREE.MeshBasicMaterial;                     // bóng phản chiếu mờ của một gương mặt trên kính (cú "người vô cảm nhìn ra cửa sổ")
{ // TRỰC THĂNG SIKORSKY MH-60 BLACK HAWK cỡ lớn dựng bằng voxel (xem blackhawk.ts): vỏ, kính, động cơ, rotor, đuôi, bánh đáp, súng cửa hông, cửa trượt. Ở đây chỉ dựng NỘI THẤT khoang (ghế, đai, đèn, cửa sổ trong).
  const dark = mt(0x2c3322, 0.9), strap = mt(0x3a4a2e, 0.95);
  for (const z of [-5.7, -3.8, -1.9, 0, 5.7]) for (const sx of [-1, 1]) { bx(plane, 0.03, 0.62, 0.82, sx * 1.935, 1.5, z, dark); bx(plane, 0.02, 0.5, 0.7, sx * 1.92, 1.5, z, paneMat); }   // khung + ô kính phía trong khoang (chớp theo sét)
  { // bóng phản chiếu trên kính cửa sổ bên phải (đối diện ghế người chơi, ngang z = 0)
    const cv = document.createElement("canvas"); cv.width = 64; cv.height = 80; const x = cv.getContext("2d")!; x.filter = "blur(1.6px)";
    const gr = x.createRadialGradient(32, 34, 4, 32, 36, 30); gr.addColorStop(0, "rgba(150,185,225,.9)"); gr.addColorStop(1, "rgba(60,90,130,0)"); x.fillStyle = gr; x.beginPath(); x.ellipse(32, 36, 19, 26, 0, 0, 6.3); x.fill();
    x.fillStyle = "rgba(255,255,255,.95)"; x.fillRect(20, 31, 9, 3); x.fillRect(36, 31, 9, 3); x.fillStyle = "rgba(10,20,40,.7)"; x.fillRect(25, 47, 15, 2); x.fillStyle = "rgba(100,140,190,.7)"; x.beginPath(); x.ellipse(32, 78, 26, 16, 0, 0, 6.3); x.fill();
    const tex = new THREE.CanvasTexture(cv); ghostMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, fog: false });
    ghost = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.42), ghostMat); ghost.position.set(1.925, GHOST_Y, GHOST_Z); ghost.rotation.y = -Math.PI / 2; ghost.visible = false; plane.add(ghost);
  }
  // băng ghế dọc hai bên + dây đai tựa lưng + đèn trần + đèn báo nhảy
  bx(plane, 0.5, 0.5, 12, -1.65, 0.25, -1, dark); bx(plane, 0.5, 0.5, 12, 1.65, 0.25, -1, dark);
  for (const sx of [-1, 1]) { bx(plane, 0.08, 1.3, 7.2, sx * 1.86, 1.15, -3.4, strap); bx(plane, 0.08, 1.3, 2.2, sx * 1.86, 1.15, 5.7, strap); }   // dây đai chỉ ở đoạn vách đặc — chừa trống ô cửa hông (z 0.5 → 4.5)
  bx(plane, 0.25, 0.05, 11.8, 0, 2.95, -0.9, mb(0x602020)); bx(plane, 0.35, 0.2, 0.35, 0, 2.9, 6.2, lampMat);
  { // ĐÈN KHOANG: panel trắng ấm trên trần + vệt sáng trên sàn + quầng quanh đèn + LED chỉ lối + đèn báo động đỏ (nhấp nháy cùng đèn báo nhảy) — ban đêm khoang vẫn có ánh đèn thật
    const gc = document.createElement("canvas"); gc.width = gc.height = 64; const g = gc.getContext("2d")!, gr = g.createRadialGradient(32, 32, 1, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,236,190,1)"); gr.addColorStop(0.45, "rgba(255,220,160,0.4)"); gr.addColorStop(1, "rgba(255,210,150,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); cabPoolMat.map = new THREE.CanvasTexture(gc);
    for (let z = -6; z <= 5.4; z += 2.4) {
      bx(plane, 0.5, 0.05, 1.0, 0, 2.93, z, cabLampMat);
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), cabPoolMat); pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.05, z); plane.add(pool);            // vệt sáng trên sàn / ghế
      const halo = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.8), cabPoolMat); halo.rotation.x = Math.PI / 2; halo.position.set(0, 2.9, z); plane.add(halo);          // quầng quanh đèn (nhìn từ dưới lên)
    }
    for (const x of [-1.38, 1.38]) for (let z = -6.8; z <= 5.6; z += 1.2) bx(plane, 0.05, 0.03, 0.26, x, 0.04, z, cabLedMat);   // LED chỉ lối dọc hai mép lối đi
    for (const x of [-1.2, 1.2]) for (const z of [-6.4, -2.2, 3.0]) bx(plane, 0.22, 0.16, 0.22, x, 2.9, z, lampMat);          // đèn báo động đỏ trên trần
  }
  plane.rotation.y = PLANE_YAW; root.add(plane);
}

let tabCv: HTMLCanvasElement, tabTex: THREE.Texture[] = [], tabState = -1;
/** Màn hình tablet của đội trưởng: bản đồ số xanh → báo đỏ nhấp nháy "SAT-LINK COMPROMISED". */
function drawTab(st: number) {
  const x = tabCv.getContext("2d")!, bad = st > 0, hot = st === 1;
  x.fillStyle = bad ? (hot ? "#3a0707" : "#1a0404") : "#062a30"; x.fillRect(0, 0, 256, 180);
  x.strokeStyle = bad ? "#8a2020" : "#1fa8b8"; x.lineWidth = 1; for (let k = 0; k <= 256; k += 32) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k, 180); x.stroke(); } for (let k = 0; k <= 180; k += 30) { x.beginPath(); x.moveTo(0, k); x.lineTo(256, k); x.stroke(); }
  x.fillStyle = bad ? "#ff4a4a" : "#6ff"; x.beginPath(); x.arc(150, 92, 7, 0, 6.3); x.fill(); x.font = "bold 20px monospace"; x.textAlign = "center";
  x.fillText(bad ? "⚠ SAT-LINK" : "SAT-LINK OK", 128, bad ? 34 : 24); if (bad) { x.fillText("COMPROMISED", 128, 160); }
  for (const t of tabTex) t.needsUpdate = true;
}
let tablet: THREE.Mesh, led: THREE.Mesh;   // máy tính bảng bản đồ số của đội trưởng · đèn LED bộ phát tín hiệu của kẻ nội gián
/**
 * Khuôn mặt hoạt hình phủ lên mặt voxel (đơn vị "px" = 1 điểm ảnh voxel của đầu):
 *  mắt (lòng trắng + con ngươi đảo/co giãn), mí chớp/nheo, lông mày xoay/nhướn từng bên, MIỆNG nhiều đoạn (cười · mếu · nhếch mép · há · nghiến răng),
 *  giọt mồ hôi, nước mắt, gân xanh ở cơ hàm, cơ hàm bạnh ra; kèm tai nghe, mic, bộ đàm trước ngực có đèn LED.
 */
interface Face {
  ex?: (o: import("./robloxHead").ExprOpt) => void;   // đầu Roblox: lái mặt của chính đầu đó, KHÔNG vẽ lớp mặt voxel đè lên
  w: THREE.Mesh[]; pu: THREE.Mesh[]; lid: THREE.Mesh[]; br: THREE.Mesh[]; ledM: THREE.MeshBasicMaterial;
  mi: THREE.Mesh[]; mt: THREE.Mesh[]; sw: THREE.Mesh[]; tear: THREE.Mesh; wet: THREE.Mesh[]; vein: THREE.Group[]; jaw: THREE.Mesh[];
}
/**
 * Tham số biểu cảm (mọi thứ mặc định 0 / trung tính):
 *  blink·squint = mí khép (chớp / nheo) · gaze·gazeY = hướng nhìn ngang / dọc (-1..1) · brow = góc lông mày (+ giận: đầu mày cụp xuống, − buồn/sợ: đầu mày xếch lên) · lift = nâng/hạ cả hai mày ·
 *  asym = nhướn một bên mày (+) · wide = trợn mắt · pupil = co/giãn đồng tử (1 = bình thường) · mouth = độ mấp máy khi nói ·
 *  curve = độ cong khoé miệng (+ cười, − mếu) · skew = nhếch lệch một bên · gap = độ há miệng (px) · mw = nửa bề rộng miệng (px) · teeth = lộ răng ·
 *  sweat = mồ hôi · tear = nước mắt · vein = gân xanh · jaw = cơ hàm bạnh.
 */
interface FaceOpt { blink: number; squint: number; gaze: number; gazeY: number; brow: number; lift: number; asym: number; wide: number; pupil: number; mouth: number; curve: number; skew: number; gap: number; mw: number; teeth: number; sweat: number; tear: number; vein: number; jaw: number }
const fm = new Map<number, THREE.MeshStandardMaterial>();
const fmat = (c: number) => { let m = fm.get(c); if (!m) { m = new THREE.MeshStandardMaterial({ color: c, roughness: 1, metalness: 0 }); fm.set(c, m); } return m; };
const MOUTH_LIP = new THREE.MeshStandardMaterial({ color: 0x6a2a28, roughness: 1 }), MOUTH_IN = new THREE.MeshStandardMaterial({ color: 0x2a0a0a, roughness: 1 }), TEETH_A = new THREE.MeshStandardMaterial({ color: 0xf2eee2, roughness: 0.8 }), TEETH_B = new THREE.MeshStandardMaterial({ color: 0xd9d3c4, roughness: 0.8 });
const ZF = 4 * PX + 0.004, MCOL = [-3, -2, -1, 0, 1, 2, 3], DEF_OPT: FaceOpt = { blink: 0, squint: 0, gaze: 0, gazeY: 0, brow: 0.15, lift: 0, asym: 0, wide: 0, pupil: 1, mouth: 0, curve: 0, skew: 0, gap: 0, mw: 2, teeth: 0, sweat: 0, tear: 0, vein: 0, jaw: 0 };
function buildFace(g: THREE.Group, skin: number, hair: number, ex?: Face["ex"]): Face {
  const P = PX, zf = ZF, wetM = new THREE.MeshBasicMaterial({ color: 0xcfe9ff, transparent: true, opacity: 0.55, depthWrite: false }), dropM = new THREE.MeshBasicMaterial({ color: 0xbfe4ff });
  const put = (w: number, h: number, c: number | THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = g) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w * P, h * P, 0.006), typeof c === "number" ? fmat(c) : c); m.position.set(x * P, y * P, z); parent.add(m); return m; };
  const F = { ex, w: [], pu: [], lid: [], br: [], mouth: null as any, ledM: new THREE.MeshBasicMaterial({ color: 0x20ff60 }), mi: [], mt: [], sw: [], tear: null as any, wet: [], vein: [], jaw: [] } as Face;
  if (!ex) {   // đầu voxel cũ: mắt/mày/miệng/mồ hôi phủ lên mặt
  for (const sx of [-1, 1]) {
    F.w.push(put(2.3, 1.5, 0xf4f4f0, sx * 2, 27.5, zf)); F.pu.push(put(1.1, 1.2, 0x1b1410, sx * 2, 27.5, zf + 0.003));
    F.lid.push(put(2.5, 1.7, skin, sx * 2, 27.5, zf + 0.006)); F.br.push(put(2.9, 0.65, hair, sx * 2.3, 28.75, zf + 0.004));
    F.wet.push(put(2.3, 0.35, wetM, sx * 2, 26.55, zf + 0.007)); F.wet[F.wet.length - 1].visible = false;
    // gân xanh ở góc hàm + cơ hàm bạnh
    const vg = new THREE.Group(); vg.position.set(sx * 3.3 * P, 25.9 * P, zf + 0.004); const vc = 0x5486a6;
    put(0.45, 2.3, vc, 0, 0, 0, vg); put(1.0, 0.4, vc, -sx * 0.5, 0.9, 0, vg); put(0.9, 0.4, vc, -sx * 0.45, -0.7, 0, vg); vg.visible = false; g.add(vg); F.vein.push(vg);
    const jw = put(1.3, 2.3, shade(skin, 0.74), sx * 3.1, 25.2, zf + 0.002); jw.visible = false; F.jaw.push(jw);
  }
  // miệng = 7 cột dọc rộng 1px: mỗi cột cao theo độ há, đặt theo đường cong (cười/mếu/nhếch); cột trong = môi/khoang miệng, cột trên = răng
  for (const x of MCOL) { F.mi.push(put(1, 1, MOUTH_LIP, x, 25.5, zf + 0.002)); F.mt.push(put(1, 1, x & 1 ? TEETH_A : TEETH_B, x, 25.5, zf + 0.0035)); F.mt[F.mt.length - 1].visible = false; }
  for (const [x, y] of [[-3.75, 28.7], [3.75, 28.9], [3.7, 27.4]]) { const m = put(0.6, 1, dropM, x, y, zf + 0.004); m.visible = false; F.sw.push(m); }
  F.tear = put(0.6, 1, dropM, -2, 26.5, zf + 0.008); F.tear.visible = false;
  }
  const dk = 0x1c1f22, box = (w: number, h: number, d: number, c: number | THREE.Material, x: number, y: number, z: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w * P, h * P, d * P), typeof c === "number" ? fmat(c) : c); m.position.set(x * P, y * P, z * P); g.add(m); return m; };
  if (!ex) { box(1.2, 2.6, 2.2, dk, 4.9, 27.5, 0.2); box(0.5, 0.5, 0.5, F.ledM, 5.6, 28.4, 0.2);              // tai nghe + đèn tai
  box(0.5, 0.5, 4.4, dk, 4.5, 25.9, 2.3); box(1.5, 1.1, 1.1, dk, 3.2, 25.4, 4.4); }                  // mic gập sát má tới gần miệng (đầu Roblox có tai nghe + mic riêng)
  box(2.4, 3.4, 1.3, 0x23282b, -3, 21, 2.7); box(0.45, 6, 0.45, dk, -3.4, 25.5, 2.5); box(0.7, 0.7, 0.4, F.ledM, -2.6, 22.3, 3.5);   // bộ đàm trước ngực + ăng-ten + LED
  return F;
}
function faceUpdate(F: Face, o: FaceOpt, g: number) {
  const P = PX, cover = Math.min(1, Math.max(o.blink, o.squint)), ck = S.clock;
  if (F.ex) {   // đầu Roblox: đổi tham số cine → tham số mặt của đầu (miệng/mắt/mày/mồ hôi do chính đầu vẽ)
    const talk = o.mouth > 0.05 ? 0.5 + 2.6 * o.mouth : 0, gap = Math.max(o.gap, talk), mw = Math.max(o.mw, talk ? 2 + 1.6 * o.mouth : 0);
    F.ex({ eo: cover > 0.97 ? 0.06 : (1 - cover) * (1 + 0.5 * o.wide), gx: o.gaze, gy: o.gazeY, pupil: o.pupil, bl: (o.lift + 0.25 * o.wide - o.asym * 0.3) * 1.6, br: (o.lift + 0.25 * o.wide + o.asym * 0.5) * 1.6, ba: o.brow,
      open: gap > 0.45 ? gap / 3.4 : 0, w: mw * 0.9, curve: 0.2 + o.curve * 1.4, skew: o.skew, teeth: o.teeth, sweat: o.sweat, tear: o.tear, vein: o.vein, t: ck + g * 0.13 });
    const glitch = VO.glitch > 0 && Math.random() > 0.45, spk = talk > 0 && VO.speaker >= 0;
    F.ledM.color.setHex(glitch ? 0xff2020 : spk ? 0x7ff4ff : Math.sin(ck * 3 + g) > 0.6 ? 0x20ff60 : 0x0a3014);
    return;
  }
  for (let k = 0; k < 2; k++) {
    const sx = k ? 1 : -1, lid = F.lid[k], pu = F.pu[k], w = F.w[k];
    w.scale.set(1 + 0.12 * o.wide, 1 + 0.5 * o.wide, 1); w.position.y = (27.5 + 0.12 * o.wide) * P;
    lid.visible = cover > 0.02; lid.scale.y = Math.max(cover, 0.001); lid.position.y = (27.5 + 0.85 - cover * 0.85) * P;
    pu.position.x = (sx * 2 + o.gaze * 0.6) * P; pu.position.y = (27.5 + 0.12 * o.wide + o.gazeY * 0.3) * P; pu.scale.set(o.pupil, o.pupil * (1 + 0.25 * o.wide), 1); pu.visible = cover < 0.97;
    const br = F.br[k]; br.position.y = (28.75 + o.lift + 0.25 * o.wide + (sx > 0 ? o.asym : -o.asym * 0.6) * 0.5) * P; br.rotation.z = sx * o.brow * 0.5 + (sx > 0 ? -o.asym * 0.1 : 0);
    F.vein[k].visible = o.vein > 0.05; F.vein[k].scale.set(1, (0.6 + 0.5 * o.vein) * (1 + 0.15 * Math.sin(ck * 9 + g + k)), 1);
    F.jaw[k].visible = o.jaw > 0.05; F.jaw[k].scale.set(1, 0.5 + 0.7 * o.jaw, 1);
    F.wet[k].visible = o.tear > 0.1; F.wet[k].scale.x = k ? 0.7 : 1;
  }
  // miệng: 7 cột theo đường cong curve/skew; há → khoang miệng tối + hàng răng trên
  const talk = o.mouth > 0.05 ? 0.5 + 2.6 * o.mouth : 0, gap = Math.max(o.gap, talk), mw = Math.max(o.mw, talk ? 2 + 1.6 * o.mouth : 0), open = gap > 0.45, thick = open ? gap : 0.42, base = 25.5 - (talk ? 0.5 * Math.min(talk, 1.2) : 0);
  const tOn = open && (o.teeth > 0.5 || (talk > 0 && gap > 1.3));
  F.mi.forEach((m, k) => {
    const x = MCOL[k], on = Math.abs(x) <= mw + 0.5, yc = base + o.curve * 1.6 * (x / 3) ** 2 + o.skew * (x / 3), t = F.mt[k];
    m.visible = on; t.visible = on && tOn; if (!on) return;
    m.material = open ? MOUTH_IN : MOUTH_LIP; m.scale.y = thick; m.position.y = yc * P;
    if (tOn) { t.scale.y = gap * 0.62; t.position.y = (yc + gap / 2 - gap * 0.34) * P; }
  });
  // mồ hôi lăn xuống thái dương, nước mắt lăn trên má
  F.sw.forEach((m, k) => { const on = o.sweat > 0.12 + 0.28 * k; m.visible = on; if (!on) return; const ph = (ck * 0.55 + k * 0.37 + g * 0.13) % 1, y0 = [28.7, 28.9, 27.4][k]; m.position.y = (y0 - ph * 3.0) * P; m.scale.y = 0.9 + 0.5 * ph; });
  F.tear.visible = o.tear > 0.45; if (F.tear.visible) { const ph = (ck * 0.5) % 1; F.tear.position.y = (26.5 - ph * 2.4) * P; F.tear.scale.y = 0.8 + 0.8 * ph; }
  const glitch = VO.glitch > 0 && Math.random() > 0.45, spk = talk > 0 && VO.speaker >= 0;
  F.ledM.color.setHex(glitch ? 0xff2020 : spk ? 0x7ff4ff : Math.sin(ck * 3 + g) > 0.6 ? 0x20ff60 : 0x0a3014);
}
/** Biểu cảm theo từng phân cảnh / từng người. */
function faceOf(i: number, b: number, t: number, c: number, ct: number, mode: string): FaceOpt {
  const talk = VO.speaker === i ? 0.2 + 0.8 * Math.abs(Math.sin(c * 11 + i)) * (0.55 + 0.45 * Math.sin(c * 4.3 + 1)) : 0;
  const bl = (c + i * 1.13) % (2.6 + (i % 3) * 0.7) < 0.13 ? 1 : 0;
  const o: FaceOpt = { ...DEF_OPT, blink: bl, gaze: Math.sin(c * 0.8 + i * 2.1) * 0.6, mouth: talk };
  if (i === 0 && mode === "crash") { o.blink = 1; o.squint = 1; o.brow = -0.5; o.lift = 0.3; o.gap = 3.4; o.mw = 2.3; o.mouth = 0; o.gaze = 0; return o; }   // chết: nhắm nghiền mắt, há hốc miệng
  if (b === 0) cabinFace(o, i, t, c);
  else if (b === 1) { o.brow = 0.35; o.squint = 0.1; if (i === 1) { o.brow = 0.6; o.lift = 0.1; } }
  else if (b === 2) { o.squint = 0.45; o.brow = -0.2; o.mouth = Math.max(talk, 0.35 + 0.5 * Math.abs(Math.sin(c * 7 + i * 1.7))); if (i === 2 && ct > 22) { o.squint = 0; o.brow = -0.7; o.lift = 0.5; o.mouth = 1; o.gaze = Math.sin(c * 9); } }
  else if (b === 3) { o.squint = 0.3; o.brow = -0.15; const u = t - EXT;   // u = giây tính từ lúc đồng hồ độ cao báo đỏ
    if (i === 0) { const k = smooth(3.8, 6.5, u); o.blink = Math.max(bl, k); o.squint = 0; o.brow = lerp(-0.45, 0, k); o.mouth = u < (DIVE.uo ?? 2.4) ? 0.55 : 0.18 * k; o.gaze = u < (DIVE.uo ?? 2.4) ? Math.sin(c * 12) * 0.5 : 0;
      const pn = DIVE.armed && preOpen() ? smooth(-ALERT_LEAD, 0, u) : 0;   // hoảng loạn khi đồng hồ báo đỏ mà chưa bung dù
      if (pn > 0) { o.wide = 0.8 * pn; o.pupil = 1 - 0.35 * pn; o.brow = -0.6 * pn; o.lift = 0.4 * pn; o.sweat = pn; o.gap = 1.2 * pn; o.mw = 2.2; }
      if (DIVE.fail && mode === "fall") { o.wide = 1; o.pupil = 0.55; o.brow = -0.8; o.lift = 0.5; o.gap = 3.2 + Math.sin(c * 20) * 0.4; o.mw = 2.4; o.teeth = 1; o.sweat = 1; o.blink = 0; o.squint = 0; o.mouth = 0; } } }
  else if (i === 0) { o.blink = 1; o.mouth = 0.22; o.brow = 0; }
  else o.brow = 0;
  return o;
}

/* ───────────── PHÂN CẢNH 0 · diễn xuất khuôn mặt từng người (hàm thuần của t) ───────────── */
/** Biểu cảm "lộ ra" dần ngay trước khi máy quay vào mặt (k = 0.3 là trạng thái căng thẳng ngầm lúc toàn cảnh → 1 ở đỉnh biểu cảm). */
const exprK = (i: number, t: number) => 0.3 + 0.7 * smooth(SA(i) - 0.7, SA(i) + 0.6, t);
function cabinFace(o: FaceOpt, i: number, t: number, c: number) {
  const a = SA(i), r = t - a, k = exprK(i, t);
  switch (i) {
    case 1: // BRAVO (đội trưởng) · TỨC GIẬN, căm phẫn: nghiến răng, cơ hàm bạnh gân xanh, mắt tóe lửa nhìn thẳng như muốn ăn tươi nuốt sống kẻ phản bội
      o.brow = 0.35 + 0.65 * k; o.lift = -0.4 * k; o.squint = 0.32 * k; o.pupil = 1 - 0.3 * k; o.gaze = 0; o.gazeY = -0.15 * k; o.blink = 0;
      o.curve = -0.6 * k; o.gap = 0.9 * k; o.mw = 2 + 1.1 * k; o.teeth = k > 0.7 ? 1 : 0; o.vein = k; o.jaw = k * (0.65 + 0.35 * Math.sin(c * 9)); break;
    case 3: // DELTA · NGHI HOẶC / LẠNH LÙNG: liếc ngang qua khe ghế, nhếch nửa miệng thách thức, một bên mày nhướn nhưng cơ mặt căng cứng
      o.asym = 1.1 * k; o.brow = 0.12; o.squint = 0.3 * k; o.pupil = 1 - 0.1 * k; o.gaze = lerp(0.2, -1, smooth(a - 0.4, a + 0.8, t)); o.blink = (c % 3.6) < 0.16 ? 1 : 0;
      o.skew = 1.15 * k + 0.2 * Math.sin(c * 5) * smooth(a + 1.2, a + 1.8, t); o.curve = 0.3 * k; o.mw = 2 + 0.6 * k; o.jaw = 0.35 * k; break;
    case 4: { // ECHO · LO LẮNG / SỢ HÃI: mồ hôi túa, mắt trợn đảo liên tục, thở dốc há miệng, tay bấu chặt mép ghế
      const sl = Math.floor(c * 3.6 + i * 5); o.wide = 0.9 * k; o.pupil = 1 - 0.38 * k; o.brow = -0.5 * k; o.lift = 0.35 * k; o.blink = 0; o.gaze = ((sl * 0.618034) % 1) * 2 - 1; o.gazeY = (((sl * 0.382) % 1) - 0.5) * 0.8;
      o.gap = k * (0.8 + 0.55 * (0.5 + 0.5 * Math.sin(c * 7))); o.curve = -0.25 * k; o.mw = 1.7; o.sweat = k; break; }
    case 5: // FOXTROT · BUỒN BÃ: mày cụp xuống, mắt nhìn xuống ráo hoảnh, môi mếu run run, nước mắt lăn trên má
      o.brow = -0.9 * k; o.lift = -0.05 * k; o.squint = 0.25 * k; o.gazeY = -k; o.gaze = Math.sin(c * 0.6) * 0.3; o.curve = -k * (1 + 0.12 * Math.sin(c * 11)); o.mw = 1.9; o.tear = smooth(a + 0.3, a + 1.1, t); o.blink = (c % 3.1) < 0.2 ? 1 : 0; break;
    case 0: // BẠN · BÌNH TĨNH ĐÁNG NGỜ / VÔ CẢM: mặt phẳng lặng như tờ, ít chớp, ánh mắt thẫn thờ nhìn ra ô cửa sổ nhỏ — rồi trượt theo bóng phản chiếu
      o.brow = 0.05; o.squint = 0.1; o.pupil = 0.95; o.blink = (c % 4.3) < 0.15 ? 1 : 0; o.curve = -0.04; o.mw = 2;
      o.gaze = lerp(0, 0.95, smooth(a + 1.5, a + 2.7, t)) - 0.7 * smooth(a + 3.0, a + 3.3, t); break;
    case 6: { // GOLF (kẻ bấm bộ phát) · CƯỜI GƯỢNG toe toét rồi vụt tắt, mắt liếc quét quanh, mồ hôi lạnh, sau cùng nhếch mép hài lòng
      const gr = smooth(a - 0.4, a + 0.25, t) * (1 - smooth(a + 1.6, a + 1.85, t)), sm = smooth(a + 4.9, a + 5.4, t);
      o.curve = 0.95 * gr + 0.3 * sm; o.skew = 0.9 * sm; o.gap = 0.85 * gr; o.teeth = gr > 0.5 ? 1 : 0; o.mw = lerp(2, 3.3, gr); o.wide = 0.25 * gr; o.lift = 0.25 * gr; o.sweat = 0.5 * smooth(a + 1.6, a + 2.3, t) * (1 - sm);
      o.gaze = r > 1.7 && r < 4.6 ? Math.sin(r * 3.2) * 0.95 : 0; o.blink = gr > 0.3 ? 0 : o.blink; o.squint = 0.12 * sm; o.brow = 0.2; break; }
    case 2: { // CHARLIE · HOANG TƯỞNG / HUNG HĂNG: mắt đảo giật, gằn giọng "Nhìn cái gì? Mày hả? Hay là mày?" rồi trừng trừng nhìn thẳng
      const tw = r < 1.9 ? Math.floor(c * 5.5) : 0, who = r < 1.9 ? ((tw * 0.754877) % 1) * 2 - 1 : r < 3.0 ? -0.9 : r < 3.9 ? 0.9 : 0;
      o.brow = 0.35 + 0.6 * k; o.lift = -0.25 * k; o.squint = 0.25 * k; o.pupil = 1 - 0.2 * k; o.gaze = who; o.blink = 0;
      o.curve = -0.7 * k; o.gap = 0.6 * k; o.mw = 2.4; o.teeth = k > 0.6 ? 1 : 0; o.vein = 0.6 * k; o.jaw = 0.5 * k; break; }
    case 7: // HOTEL (quân y) · CƯỜI LO LẮNG: nụ cười gượng run run, mày nhướn, mắt đảo nhanh, mồ hôi, cố pha trò cho đỡ căng
      o.curve = 0.55 * k; o.gap = 0.25 * k; o.mw = 2.2; o.brow = -0.3 * k; o.lift = 0.3 * k; o.sweat = 0.7 * k; o.gaze = Math.sin(c * 2.4) * 0.8; o.blink = (c % 2.4) < 0.14 ? 1 : 0; break;
    case 8: // INDIA (kỹ sư thông tin) · SOI XÉT: nheo mắt, nhìn quét chậm từng người như đang đọc nhật ký, nhếch một bên mày
      o.squint = 0.38 * k; o.brow = 0.18 * k; o.asym = 0.6 * k; o.gaze = lerp(-0.8, 0.9, smooth(a, a + 3.6, t)); o.curve = -0.12 * k; o.mw = 2; o.jaw = 0.25 * k; o.pupil = 1 - 0.1 * k; o.blink = (c % 4.0) < 0.13 ? 1 : 0; break;
    case 9: // JULIET (xạ thủ) · LẠNH NHƯ BĂNG: gần như không biểu cảm, mắt nheo như đang ngắm qua kính, chỉ liếc đúng hai lần
      o.squint = 0.5 * k; o.pupil = 1 - 0.18 * k; o.brow = 0.1; o.gaze = r < 1.2 ? -0.9 : r < 2.2 ? 0.9 : 0; o.blink = (c % 5.2) < 0.12 ? 1 : 0; o.curve = 0.05; o.mw = 2; o.jaw = 0.2 * k; break;
    case 10: // KILO (tân binh) · HOẢNG SỢ: mắt mở to, mày xếch, môi mếu run, mồ hôi và nước mắt chực trào
      o.wide = 0.8 * k; o.pupil = 1 - 0.3 * k; o.brow = -0.75 * k; o.lift = 0.4 * k; o.curve = -0.55 * k * (1 + 0.1 * Math.sin(c * 9)); o.gap = 0.35 * k; o.mw = 1.8; o.sweat = 0.8 * k; o.gazeY = -0.4 * k; o.tear = smooth(a + 1.0, a + 1.8, t); o.blink = (c % 1.8) < 0.15 ? 1 : 0; break;
  }
}

import { buildParaPack, type Pack } from "./parapack";   // ba lô dù mịn kiểu ảnh mẫu
interface Fx { g: THREE.Group; pilot: THREE.Group; bridle: THREE.Mesh; ring: THREE.Mesh; puffs: THREE.Mesh[]; drops: THREE.Mesh[]; puffM: THREE.MeshBasicMaterial; dropM: THREE.MeshBasicMaterial; ringM: THREE.MeshBasicMaterial }
interface Rig { face: Face; rig: THREE.Group; s: ReturnType<typeof buildSoldier>; chute: THREE.Group; gun: GunRig; pack: Pack; fx: Fx }
let knuckM: THREE.MeshStandardMaterial, photo: THREE.Group, photoTex: THREE.CanvasTexture, ball: THREE.Group, scanner: THREE.Group;   // + quả bóng chày của Hotel · máy dò cầm tay của India   // bàn tay bấu ghế trắng bệch (Echo) · tấm ảnh gia đình Foxtrot cầm trên tay
const rigs: Rig[] = [];
/** Dù cánh (ram-air) như ảnh minh họa: tán cong hình cánh gồm nhiều ô xanh olive có gân tối màu, miệng hút gió phía trước, dây xoè hình quạt dồn về đai yên, túi dù phụ nhỏ treo giữa. */
/** Dù phóng to CK lần cho dễ thấy logo; HANG = khoảng cách từ tán dù xuống người treo. */
const CK = 1.5, HANG = 3.55 * CK;
const makeChute = (_c: number) => {
  const g = new THREE.Group(), cell = mt(0xa3b08a, 0.9), cell2 = mt(0x91a077, 0.9), rib = mt(0x4c5a3a, 0.95), mouth = mb(0x1a1f14), bag = mt(0xd2ccb4, 0.95);
  const C = 9, R = 5.4, SP = 0.84, CH = 2.9;
  for (let k = 0; k < C; k++) {
    const u = (k + 0.5) / C * 2 - 1, th = u * 0.78, x = R * Math.sin(th), y = R * (Math.cos(th) - 1) + 0.3;
    const c = bx(g, SP - 0.05, 0.42, CH, x, y, 0, k % 2 ? cell2 : cell); c.rotation.z = -th;
    const m = bx(g, SP - 0.16, 0.16, 0.06, x, y - 0.02, -CH / 2 - 0.02, mouth); m.rotation.z = -th;                       // miệng hút gió phía trước
  }
  /* Logo "Z" voxel (nền vàng, chữ Z đen) in trên nóc dù, đọc đúng chiều khi nhìn từ trên xuống (đầu chữ hướng về phía miệng hút gió). */
  const ZM = ["111111111", "111111111", "000001110", "000011100", "000111000", "001110000", "011100000", "111111111", "111111111"], GN = 11, VS = 0.26;
  const yellow = new THREE.InstancedMesh(new THREE.BoxGeometry(VS, 0.05, VS), mb(0xffd21a), GN * GN), black = new THREE.InstancedMesh(new THREE.BoxGeometry(VS, 0.09, VS), mb(0x0b0b0b), 81);
  const dm = new THREE.Object3D(); let ny = 0, nk = 0;
  for (let r = 0; r < GN; r++) for (let q = 0; q < GN; q++) {
    const x = (q - (GN - 1) / 2) * VS, th = Math.asin(x / R), yb = R * (Math.cos(th) - 1) + 0.3 + 0.21;   // bám theo đường cong của tán dù
    dm.rotation.set(0, 0, -th); dm.position.set(x, yb + 0.025, (r - (GN - 1) / 2) * VS); dm.updateMatrix(); yellow.setMatrixAt(ny++, dm.matrix);
    if (r >= 1 && r <= 9 && q >= 1 && q <= 9 && ZM[r - 1][q - 1] === "1") { dm.position.set(x, yb + 0.07, (r - (GN - 1) / 2) * VS); dm.updateMatrix(); black.setMatrixAt(nk++, dm.matrix); }
  }
  black.count = nk; g.add(yellow, black);
  const pts: number[] = [], hx = 0.28;
  for (let k = 0; k <= C; k++) {
    const u = k / C * 2 - 1, th = u * 0.78, x = R * Math.sin(th), y = R * (Math.cos(th) - 1) + 0.3;
    if (k > 0 && k < C) { const r = bx(g, 0.07, 0.5, CH, x, y, 0, rib); r.rotation.z = -th; }
    for (const z of [-CH / 2 + 0.2, 0, CH / 2 - 0.2]) pts.push(x, y - 0.22, z, Math.sign(x) * hx, -2.3, z * 0.12);               // dây xoè hình quạt xuống đai yên
  }
  pts.push(-hx, -2.3, 0, -hx, -3.1, 0, hx, -2.3, 0, hx, -3.1, 0);                                                           // dây đai vai
  const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xe6e6dc })));
  bx(g, 0.5, 0.42, 0.5, 0, -0.9, 0.5, bag); bx(g, 0.04, 1.0, 0.04, 0, -0.2, 0.5, rib);                                      // túi dù phụ treo giữa các dây
  return g;
};
/** Hiệu ứng dù bung: dù phụ (kéo dù chính ra), dây nối, vòng khí, khói/bụi bung ra từ ba lô, nước mưa văng khỏi tán dù. Tất cả là hàm thuần của ou (giây kể từ lúc bung). */
const FXR = (() => { let sd = 11; return () => ((sd = (sd * 16807) % 2147483647) / 2147483647); })();
const PUFF = Array.from({ length: 16 }, () => { const a = FXR() * 6.283, e = FXR() * 1.2 - 0.3; return { dx: Math.cos(a) * Math.cos(e), dy: Math.sin(e) + 0.4, dz: Math.sin(a) * Math.cos(e), k: 0.5 + 0.5 * FXR(), s: 0.35 + 0.35 * FXR() }; });
const DROP = Array.from({ length: 26 }, () => ({ x: (FXR() * 2 - 1) * 5.5, z: (FXR() * 2 - 1) * 2, vx: 0, vy: 1 + FXR() * 3.5, vz: (FXR() * 2 - 1) * 2, d: FXR() * 0.25 }));
for (const d of DROP) d.vx = d.x * (0.5 + FXR() * 0.6);
function buildFx(): Fx {
  const g = new THREE.Group(); g.visible = false;
  const white = new THREE.MeshBasicMaterial({ color: 0xece6d2, fog: false }), puffM = new THREE.MeshBasicMaterial({ color: 0xd9dde0, transparent: true, depthWrite: false, fog: false });
  const dropM = new THREE.MeshBasicMaterial({ color: 0xcfe3ff, transparent: true, depthWrite: false, fog: false }), ringM = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const pilot = new THREE.Group(); for (const [w, h, y] of [[0.62, 0.06, 0], [0.42, 0.06, 0.06], [0.2, 0.06, 0.12]] as number[][]) bx(pilot, w, h, w, 0, y, 0, white); g.add(pilot);
  const bridle = new THREE.Mesh(new THREE.BoxGeometry(0.025, 1, 0.025), white); g.add(bridle);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.0, 28), ringM); ring.rotation.x = -Math.PI / 2; g.add(ring);
  const puffs = PUFF.map(() => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), puffM); g.add(m); return m; });
  const drops = DROP.map(() => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.05), dropM); g.add(m); return m; });
  return { g, pilot, bridle, ring, puffs, drops, puffM, dropM, ringM };
}
function deployFx(r: Rig, ou: number, b2: number) {
  const F = r.fx, ox = 0, oy = lerp(0.25, 1.02 - HANG, b2), oz = lerp(0.12, -0.25, b2);   // vị trí ba lô trong hệ toạ độ rig
  F.g.visible = ou > 0 && ou < 1.7;
  if (!F.g.visible) return;
  const pl = ou < 0.8, L = 5.4 * (1 - Math.exp(-9 * ou)), py = oy + 0.25 + L;
  F.pilot.visible = F.bridle.visible = pl;
  if (pl) { const s = 1 - smooth(0.5, 0.8, ou); F.pilot.position.set(ox + Math.sin(ou * 30) * 0.05, py, oz); F.pilot.scale.setScalar(s * (0.6 + 0.4 * smooth(0, 0.12, ou)));
    F.bridle.position.set(ox, (oy + 0.25 + py) / 2, oz); F.bridle.scale.y = Math.max(0.01, py - oy - 0.25); }
  F.ring.visible = ou < 0.48; F.ring.position.set(ox, oy, oz); F.ring.scale.setScalar(0.3 + 8 * ou); F.ringM.opacity = 0.6 * (1 - smooth(0, 0.46, ou));
  const pv = ou < 0.75, pf = 1 - smooth(0.15, 0.75, ou); F.puffM.opacity = 0.75 * pf;
  F.puffs.forEach((m, k) => { m.visible = pv; if (!pv) return; const p = PUFF[k], d = 3.4 * (1 - Math.exp(-6 * ou)) * p.k; m.position.set(ox + p.dx * d, oy + p.dy * d, oz + p.dz * d); m.scale.setScalar(p.s * (1 + 3.5 * ou)); m.rotation.set(ou * 3 + k, ou * 2, 0); });
  F.dropM.opacity = 0.9 * (1 - smooth(1.1, 1.6, ou));
  F.drops.forEach((m, k) => { const p = DROP[k], tt = ou - 0.42 - p.d; m.visible = tt > 0 && ou < 1.65; if (!m.visible) return;
    m.position.set(ox + p.x + p.vx * tt, 0.2 + p.vy * tt - 4.9 * tt * tt, oz + p.z * 0.6 + p.vz * tt); m.rotation.z = Math.atan2(p.vx, p.vy - 9.8 * tt) * 0.5; });
}
/** Ảnh gia đình của Foxtrot (pixel-art 100x70): bố mặc áo sơ mi + quần jeans (đồ thường, không phải đồ lính), mẹ mặc váy, bé gái váy vàng bím tóc — nắm tay nhau trước nhà, dưới nắng. */
function drawFamilyPhoto(x: CanvasRenderingContext2D) {
  const R = (px: number, py: number, w: number, h: number, c: string) => { x.fillStyle = c; x.fillRect(px, py, w, h); };
  // trời (3 dải) + mặt trời + mây
  R(0, 0, 100, 18, "#6fb4ea"); R(0, 18, 100, 14, "#8cc6ef"); R(0, 32, 100, 20, "#b4dcf5");
  R(80, 4, 10, 10, "#ffe066"); R(82, 2, 6, 14, "#ffe066"); R(78, 6, 14, 6, "#ffe066"); R(82, 6, 6, 6, "#fff3a8");
  for (const [cx, cy] of [[8, 8], [40, 5], [60, 14]]) { R(cx, cy, 14, 4, "#fff"); R(cx + 3, cy - 2, 8, 3, "#fff"); R(cx + 2, cy + 4, 10, 1, "#dbeaf5"); }
  // đồi xa + cây + nhà
  R(0, 40, 100, 12, "#6aa84f"); R(0, 36, 30, 6, "#7dbb5e"); R(55, 38, 45, 5, "#7dbb5e");
  R(4, 24, 3, 18, "#6b4a2b"); R(0, 14, 11, 8, "#3f8f3a"); R(-2, 20, 15, 7, "#4fa646"); R(2, 10, 7, 5, "#3f8f3a"); R(3, 21, 2, 2, "#e53935"); R(8, 24, 2, 2, "#e53935");
  R(76, 30, 20, 13, "#f1e2c2"); R(74, 24, 24, 3, "#b5432f"); R(76, 21, 20, 3, "#c0503a"); R(79, 18, 14, 3, "#b5432f"); R(84, 34, 5, 9, "#7a4e2d"); R(78, 32, 4, 4, "#9fd3f2"); R(90, 32, 4, 4, "#9fd3f2"); R(92, 14, 3, 6, "#8a5a44");
  // đồng cỏ + lối đi + hoa
  R(0, 48, 100, 22, "#5fa044"); R(0, 52, 100, 18, "#68ad4a"); R(0, 60, 100, 10, "#5a9a40");
  for (let k = 0; k < 70; k++) { const px = (k * 37 + 11) % 98, py = 50 + ((k * 53) % 19), c = ["#e53935", "#ffd54f", "#fff", "#f48fb1"][k % 4]; R(px, py, 1, 1, c); }
  R(0, 48, 100, 1, "#8bc96a");
  const SK = "#f1c9a0", SKD = "#d9a97f";
  // ───── BÉ GÁI (giữa, trước): váy vàng, bím tóc, đi giày đỏ
  { const cx = 50, f = 66;
    R(cx - 3, f - 3, 2, 3, "#c0392b"); R(cx + 1, f - 3, 2, 3, "#c0392b");                                   // giày
    R(cx - 3, f - 7, 2, 4, SK); R(cx + 1, f - 7, 2, 4, SK);                                                     // chân
    R(cx - 5, f - 15, 10, 8, "#ffd23f"); R(cx - 6, f - 9, 12, 2, "#ffc107"); R(cx - 2, f - 15, 4, 1, "#fff3b0");  // váy vàng + viền + cổ
    R(cx - 7, f - 15, 2, 6, SK); R(cx + 5, f - 15, 2, 6, SK);                                                   // hai tay giơ sang nắm tay bố mẹ
    R(cx - 4, f - 22, 8, 7, SK); R(cx - 5, f - 24, 10, 4, "#7a4a24"); R(cx - 5, f - 21, 2, 4, "#7a4a24"); R(cx + 3, f - 21, 2, 4, "#7a4a24");   // đầu + tóc
    R(cx - 7, f - 21, 2, 5, "#7a4a24"); R(cx + 5, f - 21, 2, 5, "#7a4a24"); R(cx - 7, f - 22, 2, 2, "#e91e63"); R(cx + 5, f - 22, 2, 2, "#e91e63");   // bím tóc + nơ hồng
    R(cx - 2, f - 19, 1, 1, "#2b1b12"); R(cx + 1, f - 19, 1, 1, "#2b1b12"); R(cx - 2, f - 17, 4, 1, "#c0392b"); R(cx - 3, f - 18, 1, 1, "#f48a8a"); R(cx + 2, f - 18, 1, 1, "#f48a8a"); }   // mắt, miệng cười, má hồng
  // ───── BỐ (trái): sơ mi caro xanh, quần jeans, giày nâu
  { const cx = 30, f = 62;
    R(cx - 5, f - 3, 5, 3, "#4a3322"); R(cx + 1, f - 3, 5, 3, "#4a3322");                                         // giày
    R(cx - 5, f - 17, 5, 14, "#2f4f86"); R(cx + 1, f - 17, 5, 14, "#2f4f86"); R(cx - 5, f - 17, 11, 2, "#27426f"); R(cx, f - 15, 1, 12, "#25406a");   // quần jeans
    R(cx - 6, f - 31, 12, 15, "#3f7cc0"); for (let k = 0; k < 6; k++) { R(cx - 6, f - 31 + k * 3, 12, 1, "#2f63a0"); } for (let k = 0; k < 4; k++) R(cx - 6 + k * 3, f - 31, 1, 15, "#2f63a0");   // áo sơ mi caro
    R(cx - 2, f - 31, 4, 3, "#e8f1fa"); R(cx - 1, f - 28, 2, 12, "#2f63a0");                                      // cổ áo, hàng khuy
    R(cx - 9, f - 30, 3, 11, "#3f7cc0"); R(cx - 9, f - 19, 3, 3, SK);                                              // tay trái buông
    R(cx + 6, f - 30, 3, 16, "#3f7cc0"); R(cx + 6, f - 14, 3, 3, SK); R(cx + 9, f - 12, 5, 2, SK);                  // tay phải nắm tay con
    R(cx - 4, f - 39, 8, 8, SK); R(cx - 5, f - 41, 10, 4, "#4a2f1a"); R(cx - 5, f - 38, 1, 3, "#4a2f1a"); R(cx + 4, f - 38, 1, 3, "#4a2f1a");   // đầu + tóc
    R(cx - 3, f - 36, 2, 1, "#2b1b12"); R(cx + 1, f - 36, 2, 1, "#2b1b12"); R(cx - 3, f - 33, 6, 1, "#fff"); R(cx - 2, f - 34, 4, 1, "#b0463a"); R(cx - 1, f - 35, 2, 1, SKD);   // mắt, nụ cười lộ răng, mũi
    R(cx - 4, f - 33, 8, 1, "#6b4a30"); }                                                                           // râu mỏng
  // ───── MẸ (phải): váy đỏ, tóc dài đen, khuyên tai
  { const cx = 70, f = 62;
    R(cx - 4, f - 3, 3, 3, "#7a1f2b"); R(cx + 1, f - 3, 3, 3, "#7a1f2b"); R(cx - 3, f - 9, 2, 6, SK); R(cx + 1, f - 9, 2, 6, SK);   // giày, chân
    R(cx - 7, f - 17, 14, 8, "#d62839"); R(cx - 8, f - 11, 16, 2, "#b71c2c"); R(cx - 6, f - 17, 12, 3, "#e0414f");  // váy xoè
    R(cx - 5, f - 29, 10, 12, "#f4e4d2"); R(cx - 5, f - 20, 10, 2, "#d62839"); R(cx - 3, f - 29, 6, 2, SK);           // áo trắng kem + thắt lưng + cổ áo
    R(cx - 8, f - 28, 3, 13, "#f4e4d2"); R(cx - 8, f - 15, 3, 3, SK); R(cx - 15, f - 12, 8, 2, SK);                    // tay trái nắm tay con
    R(cx + 5, f - 28, 3, 9, "#f4e4d2"); R(cx + 5, f - 19, 3, 3, SK);                                                    // tay phải
    R(cx - 5, f - 37, 10, 4, "#1c1410"); R(cx - 6, f - 36, 2, 15, "#1c1410"); R(cx + 4, f - 36, 2, 15, "#1c1410");     // tóc dài đen sau vai
    R(cx - 4, f - 35, 8, 8, SK); R(cx - 4, f - 36, 8, 2, "#1c1410"); R(cx - 5, f - 35, 1, 4, "#1c1410"); R(cx + 4, f - 35, 1, 4, "#1c1410");   // mặt + mái
    R(cx - 3, f - 32, 2, 1, "#2b1b12"); R(cx + 1, f - 32, 2, 1, "#2b1b12"); R(cx - 2, f - 29, 4, 1, "#c0392b"); R(cx - 4, f - 30, 1, 1, "#f48a8a"); R(cx + 3, f - 30, 1, 1, "#f48a8a");   // mắt, môi đỏ, má hồng
    R(cx - 5, f - 29, 1, 2, "#ffd54f"); R(cx + 4, f - 29, 1, 2, "#ffd54f"); }                                           // khuyên tai
  // viền ảnh cũ: nhoè góc + vệt sáng
  R(0, 0, 100, 1, "rgba(0,0,0,0.12)"); R(0, 69, 100, 1, "rgba(0,0,0,0.18)"); R(0, 0, 1, 70, "rgba(0,0,0,0.12)"); R(99, 0, 1, 70, "rgba(0,0,0,0.12)");
}
function buildRigs() {
  if (rigs.length) return;
  for (let i = 0; i < N; i++) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
    const s = buildSoldier(defOf(SQUAD[i]), m, COLORS[i]), gun = attachGun(s.g, GUN_IDS[i], false, defOf(SQUAD[i]).pack ? -0.30 : -0.16);
    // Cảnh mở đầu: sau lưng là ba lô dù nên TẤT CẢ súng đeo ở hông (không vắt sau lưng, không cầm tay): súng dài hai bên hông, súng ngắn trong bao, lựu đạn + túi đạn hông trái
    const HIP: Record<string, { p: [number, number, number]; s: number }> = { rifle: { p: [-0.4, 0.8, -0.1], s: 0.85 }, sniper: { p: [0.4, 0.78, -0.1], s: 0.72 } };
    for (const t of ["rifle", "sniper"] as const) { const sl = gun.slung[t]!, h = HIP[t]; sl.position.set(...h.p); sl.scale.setScalar(h.s); sl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0.04).normalize()); }
    for (const t of Object.keys(gun.slung) as GunId[]) gun.slung[t]!.visible = true;
    const pack = buildParaPack(s.g), fx = buildFx();
    const rig = new THREE.Group(), chute = makeChute(COLORS[i]); chute.visible = false; rig.add(s.g, chute, fx.g); root.add(rig);
    rigs.push({ rig, s, chute, gun, pack, fx, face: buildFace(s.g, defOf(SQUAD[i]).skin, defOf(SQUAD[i]).hair, s.expr) });
  }
  { // Echo (id 4): bàn tay bấu mép ghế — hộp da nhợt đè lên bàn tay, đổi từ màu da sang trắng bệch theo độ siết
    knuckM = new THREE.MeshStandardMaterial({ color: 0xf0c9a2, roughness: 0.9 });
    for (const arm of [rigs[4].s.armL, rigs[4].s.armR]) { const h = new THREE.Mesh(new THREE.BoxGeometry(4.6 * PX, 2.8 * PX, 4.6 * PX), knuckM); h.position.set(0, -1.3 * PX, 0); arm.userData.hand.add(h); }   // lòng bàn tay trắng bệch
    // Foxtrot (id 5): tấm ảnh nhỏ (bố + con gái dưới nắng) pixel-art
    const cv = document.createElement("canvas"); cv.width = 100; cv.height = 70; const x = cv.getContext("2d")!;
    drawFamilyPhoto(x);
    photoTex = new THREE.CanvasTexture(cv); photoTex.magFilter = THREE.NearestFilter; photoTex.minFilter = THREE.NearestFilter;
    photo = new THREE.Group(); const fr = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.15, 0.008), new THREE.MeshStandardMaterial({ color: 0xf3efe4, roughness: 0.8 })); photo.add(fr);
    const im = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.119), new THREE.MeshBasicMaterial({ map: photoTex })); im.position.z = 0.0045; photo.add(im);
    const im2 = im.clone(); im2.position.z = -0.0045; im2.rotation.y = Math.PI; photo.add(im2);   // ảnh in hai mặt: người cầm nhìn thấy, máy quay cũng thấy
    photo.position.set(0, 1.2, 0.72); photo.rotation.x = -0.2; photo.scale.setScalar(1.5); photo.visible = false; rigs[5].s.g.add(photo);
  }
  { // Hotel (id 7): quả bóng chày tung lên bắt lại · India (id 8): máy dò cầm tay có ăng-ten + màn hình sáng
    ball = new THREE.Group(); const bm = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85 * PX, 1), new THREE.MeshStandardMaterial({ color: 0xf4f1e8, roughness: 0.7, flatShading: true }));
    const seam = new THREE.Mesh(new THREE.TorusGeometry(0.62 * PX, 0.09 * PX, 4, 14), new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.8 })); seam.rotation.y = Math.PI / 2; seam.scale.set(1, 1, 1.0);
    const seam2 = seam.clone(); seam2.rotation.set(0.9, Math.PI / 2, 0); ball.add(bm, seam, seam2); ball.visible = false; ball.traverse((o) => { o.castShadow = true; }); rigs[7].s.g.add(ball);
    scanner = new THREE.Group(); const dk2 = new THREE.MeshStandardMaterial({ color: 0x252b30, roughness: 0.6 });
    const sb = new THREE.Mesh(new THREE.BoxGeometry(3.2 * PX, 5.6 * PX, 1.6 * PX), dk2), sc = new THREE.Mesh(new THREE.BoxGeometry(2.4 * PX, 1.9 * PX, 0.2 * PX), new THREE.MeshBasicMaterial({ color: 0x5af0ff })); sc.position.set(0, 1.0 * PX, -0.85 * PX);
    const an = new THREE.Mesh(new THREE.BoxGeometry(0.5 * PX, 4.2 * PX, 0.5 * PX), dk2); an.position.set(1.0 * PX, 4.6 * PX, 0);
    const an2 = new THREE.Mesh(new THREE.BoxGeometry(0.8 * PX, 0.8 * PX, 0.8 * PX), new THREE.MeshBasicMaterial({ color: 0xff3b30 })); an2.position.set(1.0 * PX, 6.9 * PX, 0);
    scanner.add(sb, sc, an, an2); scanner.visible = false; rigs[8].s.g.add(scanner);
  }
  tabCv = document.createElement("canvas"); tabCv.width = 256; tabCv.height = 180; drawTab(0);
  const t1 = new THREE.CanvasTexture(tabCv), t2 = t1.clone(); t2.wrapS = THREE.RepeatWrapping; t2.repeat.x = -1; t2.needsUpdate = true; tabTex = [t1, t2];
  const edge = new THREE.MeshStandardMaterial({ color: 0x15181a, roughness: 0.6 });
  tablet = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.025, 0.3), [edge, edge, new THREE.MeshBasicMaterial({ map: t1 }), new THREE.MeshBasicMaterial({ map: t2 }), edge, edge]); tablet.position.set(0, 0.95, 0.5); tablet.rotation.x = -0.6; rigs[1].rig.add(tablet);
  led = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.03), mb(0xff2020)); led.position.set(0.1, 1.12, 0.14); rigs[6].s.g.add(led);
}
/* mây bão, sao, mưa */
const cloudMat = new THREE.SpriteMaterial({ map: cloudTexture(), color: 0x2a3558, transparent: true, depthWrite: false, fog: false, opacity: 0.96 });   // mây bông mềm (sprite), không còn khối hộp
const clouds = new THREE.Group();
{ let sd = 7; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  for (let c = 0; c < 90; c++) { const cl = new THREE.Group(); cl.position.set(-330 + rnd() * 560, 60 + rnd() * 640, -200 + rnd() * 400);
    for (let b = 0; b < 4; b++) { const sp = new THREE.Sprite(cloudMat); const w = 34 + rnd() * 36; sp.scale.set(w, w * (0.4 + rnd() * 0.14), 1); sp.position.set((rnd() - 0.5) * 30, (rnd() - 0.5) * 5, (rnd() - 0.5) * 22); cl.add(sp); } clouds.add(cl); }
  root.add(clouds); }
const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false });
const stars = (() => { const p: number[] = []; for (let i = 0; i < 380; i++) { const a = Math.random() * 6.283, e = 0.08 + Math.random() * 1.4, r = 380; p.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); const pt = new THREE.Points(g, starMat); pt.frustumCulled = false; root.add(pt); return pt; })();
const RN = 450, rp = new Float32Array(RN * 3), rpos = new Float32Array(RN * 6);
for (let i = 0; i < RN; i++) { rp[i * 3] = (Math.random() - 0.5) * 50; rp[i * 3 + 1] = Math.random() * 35 - 10; rp[i * 3 + 2] = (Math.random() - 0.5) * 50; }
const rainMat = new THREE.LineBasicMaterial({ color: 0xaec0d8, transparent: true, opacity: 0.5, fog: false, depthWrite: false });
const rain = (() => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(rpos, 3)); const l = new THREE.LineSegments(g, rainMat); l.frustumCulled = false; root.add(l); return l; })();

/* ───────────── Hiệu ứng rơi chết: lá · cành gãy · bụi đất · máu bắn + vũng máu lan (khối voxel) ───────────── */
let TREM = 0, IMPF = 0, SCREAM = false;   // TREM: rung màn hình dư chấn (0..1, giảm dần) · IMPF: chớp trắng lúc đập đất
const FXG = new THREE.Group(); root.add(FXG);
interface Pt { m: THREE.Mesh; v: THREE.Vector3; kind: number; rest: boolean; ph: number; life: number }
const GEO1 = new THREE.BoxGeometry(1, 1, 1), mstd = (c: number, r = 1) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
const LEAFM = [[0x2d6a3a, 0x347a41, 0x285f34], [0x4d9a3a, 0x5aa843, 0x428c33], [0x2f9e4f, 0x3fb85a, 0x2a8f45]].map((a) => a.map((c) => mstd(c)));   // lá thông / sồi / dừa
const WOODM = mstd(0x5b4128), BLOODM = mstd(0xa00a0a, 0.55), DIRTM = [mstd(0x6b5a3e), mstd(0x7a6a4c), mstd(0x54472f)];
const PT: Pt[][] = [[], [], [], []], PN = [150, 30, 150, 70], PI = [0, 0, 0, 0];   // 0 lá · 1 cành · 2 giọt máu · 3 bụi đất
PN.forEach((n, k) => { for (let i = 0; i < n; i++) { const m = new THREE.Mesh(GEO1, k === 1 ? WOODM : k === 2 ? BLOODM : k === 3 ? DIRTM[i % 3] : LEAFM[0][0]); m.visible = false; m.frustumCulled = false; FXG.add(m); PT[k].push({ m, v: new THREE.Vector3(), kind: k, rest: false, ph: Math.random() * 6.28, life: 0 }); } });
const R_ = Math.random;
function emit(k: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, leafKind = 0) {
  const p = PT[k][PI[k]++ % PN[k]], m = p.m; p.v.set(vx, vy, vz); p.rest = false; p.life = 2.5 + R_() * 1.5; m.visible = true; m.position.set(x, y, z); m.rotation.set(R_() * 6.28, R_() * 6.28, R_() * 6.28);
  if (k === 0) { const s0 = 0.17 + R_() * 0.14; m.scale.set(s0, 0.05, s0); m.material = LEAFM[leafKind][(R_() * 3) | 0]; }
  else if (k === 1) m.scale.set(0.08 + R_() * 0.05, 0.08 + R_() * 0.05, 0.45 + R_() * 0.5);
  else if (k === 2) { const s1 = 0.06 + R_() * 0.07; m.scale.set(s1, s1, s1); }
  else { const s2 = 0.1 + R_() * 0.12; m.scale.set(s2, s2, s2); }
}
const burstLeaves = (x: number, y: number, z: number, n: number, kind: number) => { for (let i = 0; i < n; i++) emit(0, x + (R_() - 0.5) * 3, y + (R_() - 0.5) * 2.4, z + (R_() - 0.5) * 3, (R_() - 0.5) * 5, 1 + R_() * 5, (R_() - 0.5) * 5, kind); };
const burstBranches = (x: number, y: number, z: number, n: number) => { for (let i = 0; i < n; i++) emit(1, x + (R_() - 0.5) * 2, y + (R_() - 0.5) * 2, z + (R_() - 0.5) * 2, (R_() - 0.5) * 7, 1 + R_() * 4, (R_() - 0.5) * 7); };
const burstBlood = (x: number, y: number, z: number, n: number, sp: number) => { for (let i = 0; i < n; i++) { const a = R_() * 6.283, s = sp * (0.25 + R_() * 0.9); emit(2, x, y, z, Math.cos(a) * s, 1.5 + R_() * sp * 0.9, Math.sin(a) * s); } };
const burstDirt = (x: number, y: number, z: number, n: number, sp: number) => { for (let i = 0; i < n; i++) { const a = R_() * 6.283, s = sp * (0.2 + R_() * 0.9); emit(3, x, y + 0.1, z, Math.cos(a) * s, 1 + R_() * sp * 0.7, Math.sin(a) * s); } };
/* vệt máu trên đất: ô vuông 0.5 m đặt đúng mặt khối đất (kiểu voxel), chồng lên nhau thì đậm dần */
const DEC_N = 1100, dec = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.03, 0.5), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }), DEC_N);
dec.count = 0; dec.frustumCulled = false; FXG.add(dec);
const decKeys = new Map<string, number>(), BLC = [0x8a0b0b, 0xa31212, 0x6e0808, 0x7d0d0d].map((c) => new THREE.Color(c)), _dm = new THREE.Matrix4();
function addDecal(x: number, z: number) {
  const gx = Math.floor(x * 2) / 2 + 0.25, gz = Math.floor(z * 2) / 2 + 0.25, key = gx + "," + gz, ex = decKeys.get(key);
  if (ex !== undefined) { dec.setColorAt(ex, BLC[2]); if (dec.instanceColor) dec.instanceColor.needsUpdate = true; return; }
  if (dec.count >= DEC_N) return;
  const i = dec.count++; decKeys.set(key, i); _dm.makeTranslation(gx, groundAt(gx, gz) + 0.04 + (i % 7) * 0.0007, gz); dec.setMatrixAt(i, _dm); dec.setColorAt(i, BLC[(R_() * 3) | 0]);
  dec.instanceMatrix.needsUpdate = true; if (dec.instanceColor) dec.instanceColor.needsUpdate = true;
}
interface Pool { x: number; z: number; t0: number; dur: number; cells: { dx: number; dz: number; r: number }[]; k: number }
const pools: Pool[] = [];
/** Vũng máu loe dần từ (x, z): bán kính tới R trong ~dur giây, mép lởm chởm. */
function startPool(x: number, z: number, R: number, dur: number) {
  const cells: Pool["cells"] = [];
  for (let gx = -R; gx <= R; gx += 0.5) for (let gz = -R; gz <= R; gz += 0.5) { const r = Math.hypot(gx, gz), th = R * (0.62 + 0.5 * (Math.abs(Math.sin((x + gx) * 12.9898 + (z + gz) * 78.233) * 43758.5453) % 1)); if (r <= th) cells.push({ dx: gx, dz: gz, r: r / th }); }
  cells.sort((a, b) => a.r - b.r); pools.push({ x, z, t0: S.clock, dur, cells, k: 0 });
}
function clearFx() {
  for (const a of PT) for (const p of a) p.m.visible = false;
  dec.count = 0; decKeys.clear(); pools.length = 0; TREM = 0; IMPF = 0; lastSmear = { x: 1e9, z: 1e9 };
}
function updateFx(dt: number, t: number) {
  for (const a of PT) for (const p of a) {
    const m = p.m; if (!m.visible || p.rest) continue;
    if (p.kind === 0) {   // lá: rơi lả tả, chao qua chao lại
      p.v.y = Math.max(p.v.y - 5 * dt, -3.2); m.position.x += (p.v.x + Math.sin(t * 4 + p.ph) * 1.1) * dt; m.position.z += (p.v.z + Math.cos(t * 3.4 + p.ph) * 1.1) * dt;
      p.v.x *= 1 - 0.8 * dt; p.v.z *= 1 - 0.8 * dt; m.rotation.x += 3 * dt; m.rotation.z += 2.4 * dt;
    } else { p.v.y -= 14 * dt; m.position.x += p.v.x * dt; m.position.z += p.v.z * dt; if (p.kind === 1) { m.rotation.x += 5 * dt; m.rotation.y += 3 * dt; } }
    m.position.y += p.v.y * dt;
    const g = groundAt(m.position.x, m.position.z) + (p.kind === 0 ? 0.03 : 0.05);
    if (m.position.y <= g) {
      m.position.y = g; p.rest = true;
      if (p.kind === 2) { addDecal(m.position.x, m.position.z); m.visible = false; }   // giọt máu rơi xuống đất → thành vệt máu
      else if (p.kind === 0) m.rotation.set(0, m.rotation.y, 0);
      else if (p.kind === 1) m.rotation.set(0.1, m.rotation.y, 0.1);
    }
    if (p.kind === 3) { p.life -= dt; if (p.life <= 0) m.visible = false; }
  }
  for (const p of pools) { const u = 1 - Math.exp(-(S.clock - p.t0) / (p.dur * 0.45)); while (p.k < p.cells.length && p.cells[p.k].r <= u * 1.02) { const c = p.cells[p.k++]; addDecal(p.x + c.dx, p.z + c.dz); } }
}
let lastSmear = { x: 1e9, z: 1e9 };
/** Hiệu ứng theo mốc thời gian của cú rơi không dù: đâm tán cây · mỗi lần đập/nảy · vệt máu khi lăn · vũng máu lúc nằm im. d = giây từ lúc hết hạn bung dù. */
function failFx(dt: number, d: number, w: { x: number; y: number; z: number }) {
  const T = DIVE, gy = (x: number, z: number) => groundAt(x, z);
  if (T.treeHit && !T.th && d >= T.treeHit.d) {   // ĐÂM VÀO CÂY: cành gãy răng rắc, lá rụng như mưa, mảnh cành văng ra
    T.th = true; const h = T.treeHit; burstLeaves(h.x, h.y, h.z, 100, h.k); burstBranches(h.x, h.y, h.z, 18);
    cineSfx.snap(); cineSfx.rustle(); window.setTimeout(() => cineSfx.snap(), 80); window.setTimeout(() => cineSfx.snap(), 190); window.setTimeout(() => cineSfx.crunch(), 250); window.setTimeout(() => cineSfx.rustle(), 420);
    TREM = Math.max(TREM, 0.6); burstBlood(h.x, h.y, h.z, 14, 4);
  }
  if (T.treeHit && T.th && d < T.tc) { for (let i = 0; i < 3; i++) emit(0, w.x + (R_() - 0.5) * 1.6, w.y + (R_() - 0.5) * 1.2, w.z + (R_() - 0.5) * 1.6, (R_() - 0.5) * 3, R_() * 2, (R_() - 0.5) * 3, T.treeHit.k); if (R_() < 0.25) emit(1, w.x, w.y, w.z, (R_() - 0.5) * 4, R_() * 2, (R_() - 0.5) * 4); }   // vừa rơi xuyên tán vừa vãi lá, cành
  while (T.nb < T.bounces.length && d >= T.bounces[T.nb].d) {   // đập đất / nảy
    const bo = T.bounces[T.nb], first = T.nb === 0, k = Math.min(1, bo.v / 40), g0 = gy(bo.x, bo.z); T.nb++;
    if (first) {
      cineSfx.slam(); window.setTimeout(() => cineSfx.crunch(), 70); window.setTimeout(() => cineSfx.crunch(), 190);
      TREM = 1; IMPF = 1; burstDirt(bo.x, g0, bo.z, 60, 8); burstBlood(bo.x, g0 + 0.3, bo.z, 90, 10); startPool(bo.x, bo.z, 1.7, 1.2);
    } else {
      cineSfx.bounce(0.35 + 0.65 * k); TREM = Math.max(TREM, 0.25 + 0.5 * k); IMPF = Math.max(IMPF, 0.2 * k);
      burstDirt(bo.x, g0, bo.z, 8 + 14 * k, 4 + 3 * k); burstBlood(bo.x, g0 + 0.3, bo.z, 14 + 20 * k, 5 + 3 * k);
    }
  }
  if (T.tc >= 0 && d >= T.tc && T.cur.contact && T.cur.hs > 1.2) {   // đang lăn/trượt: để lại vệt máu dọc đường + máu rỉ
    if (Math.hypot(w.x - lastSmear.x, w.z - lastSmear.z) > 0.35) { lastSmear = { x: w.x, z: w.z }; for (let i = 0; i < 3; i++) addDecal(w.x + (R_() - 0.5) * 0.8, w.z + (R_() - 0.5) * 0.8); if (R_() < 0.5) burstBlood(w.x, gy(w.x, w.z) + 0.4, w.z, 2, 2.5); }
  }
  if (T.tr >= 0 && d >= T.tr && !T.hit) { T.hit = true; startPool(w.x, w.z, 2.8, 4.5); }   // nằm im: máu loang thành vũng lớn dần
}

/* ───────────── trạng thái chạy ───────────── */
const S = { beat: -1, t: 0, clock: 0, cut: 0 };
let GL: number[] = [], env: any = null;
let ovFade: HTMLElement | null, ovFlash: HTMLElement | null, ovBlur: HTMLElement | null, ovLidT: HTMLElement | null, ovLidB: HTMLElement | null, ovAlt: HTMLElement | null, ovAltV: HTMLElement | null, ovVig: HTMLElement | null, ovRays: HTMLElement | null;
let ovGrade: HTMLElement | null = null, ovDof: HTMLElement | null = null, ovFlare: HTMLElement | null = null;
let ovStatic: HTMLElement | null, ovTag: HTMLElement | null, tagId = -2, ovKey: HTMLElement | null = null, ovKeyBar: HTMLElement | null = null, ovDead: HTMLElement | null = null;
let depPrev = -1;
let LZ = 0, fired = new Set<number>();   // LZ: vị trí dọc khoang của camera (để đặt đèn đỏ bên cạnh khuôn mặt)
const V = new THREE.Vector3(), P0 = new THREE.Vector3(), T0 = new THREE.Vector3(), P1 = new THREE.Vector3(), T1 = new THREE.Vector3(), CEN = new THREE.Vector3();

/** Mỗi lính rơi xuống một điểm NGẪU NHIÊN khác nhau trên đảo: trong đất liền, không đè lên nhà/đá/bụi/cây, cách nhau ít nhất ~10m. */
function pickLandings() {
  const pts: { x: number; z: number; a: number }[] = [];
  for (let i = 0; i < N; i++) {
    let p: { x: number; z: number; a: number } | null = null;
    for (let tries = 0; tries < 600 && !p; tries++) {
      const x = (Math.random() * 2 - 1) * CORE_R, z = (Math.random() * 2 - 1) * CORE_R, minD = Math.max(8, 20 - tries * 0.03), ix = Math.floor(x), iz = Math.floor(z);
      if (Math.hypot(x, z) > CORE_R || !walkable(x, z) || !reachable(x, z) || H(ix, iz) < 3 || H(ix, iz) > 30 || slopeAt(ix, iz) > 1) continue;   // đồng cỏ/đồi thoải, nối được tới lửa trại
      if (reserved.some(([rx, rz, rr]) => Math.hypot(rx - x, rz - z) < rr + 1.5)) continue;
      if (WALLS.some(([cx, cz, w, d]) => Math.abs(x - cx) < w / 2 + 1.4 && Math.abs(z - cz) < d / 2 + 1.4)) continue;
      if (pts.some((q) => Math.hypot(q.x - x, q.z - z) < minD)) continue;
      p = { x, z, a: Math.random() * Math.PI * 2 };
    }
    pts.push(p ?? LAND[i]);   // hiếm: không tìm được chỗ -> dùng điểm mặc định
  }
  LAND.splice(0, LAND.length, ...pts);
}
/** Dựng trực thăng voxel (~0.4s) lần đầu bắt đầu phim, không làm chậm lúc tải game. */
function ensureBH() { if (rotorMain) return; const bh = buildBlackHawk({ tipR, tipG }); plane.add(bh.body); doors = bh.doors; rotorMain = bh.rotorMain; rotorTail = bh.rotorTail; }
export function cineBegin() {
  ensureBH(); rollDeploy();   // bốc ngẫu nhiên 3–6 bot được quay cận cảnh khi bung dù
  pickLandings();
  buildRigs();
  GL = LAND.map((l) => groundAt(l.x, l.z));
  const u = (sky.material as THREE.ShaderMaterial).uniforms, fog = scene.fog as THREE.FogExp2;
  env = { hemiI: hemi.intensity, hemiC: hemi.color.getHex(), sunI: sun.intensity, sunC: sun.color.getHex(), fogC: fog.color.getHex(), fogD: fog.density, top: u.top.value.getHex(), mid: u.mid.value.getHex(), hor: u.hor.value.getHex(), bg: (scene.background as THREE.Color).getHex(), torchI: torch.intensity, hg: hemi.groundColor.getHex(), orb: sunOrb.visible, fov: camera.fov, far: camera.far };
  buildLooks(); (sky.material as THREE.ShaderMaterial).uniforms.uEnc.value = 1;   // ánh sáng cảnh phim lấy từ GIỜ THẬT (daycycle.realLook)
  ovFade = document.getElementById("cineFade"); ovFlash = document.getElementById("cineFlash"); ovBlur = document.getElementById("cineBlur"); ovLidT = document.getElementById("cineLidT"); ovLidB = document.getElementById("cineLidB");
  ovAlt = document.getElementById("cineAlt"); ovAltV = document.getElementById("cineAltV"); ovVig = document.getElementById("cineVig"); ovRays = document.getElementById("cineRays"); fired = new Set(); cineSfx.ambStart(); heliSfx.start(); voicePreload(); ovStatic = document.getElementById("cineStatic"); ovGrade = document.getElementById("cineGrade"); ovDof = document.getElementById("cineDof"); ovFlare = document.getElementById("cineFlare"); ovTag = document.getElementById("cineTag"); tagId = -2;
  ovKey = document.getElementById("cineKey"); ovKeyBar = document.getElementById("cineKeyBar"); ovDead = document.getElementById("cineDead"); diveReset(); DIVE.trees = CANOPIES; clearFx();
  S.beat = 0; S.t = 0; S.clock = 0; S.cut = 0; camera.far = 1500; camera.updateProjectionMatrix();
  scene.add(root); CINE.active = true;
}
/** Nhảy tới giây t của phân cảnh hiện tại (để xem thử / chỉnh từng cú máy; lời thoại và âm thanh sẽ không phát lại). */
export function cineSeek(t: number) { S.t = Math.max(0, Math.min(t, BEAT_MIN[Math.max(0, S.beat)] - 0.001)); fired = new Set(); for (let e = 0; e < 99; e++) fired.add(e); }
export function cineBeat(b: number) { S.beat = b; S.t = 0; fired = new Set(); voiceStop(); if (b === 1 || b === 2 || b === 3) S.cut = 1; }
export function cineEnd() {
  if (!CINE.active) return;
  CINE.active = false; SCREAM = false; cineSfx.screamStop(); scene.remove(root); cineLight.intensity = 0; cineSfx.ambStop(); heliSfx.stop(); voiceStop();
  const u = (sky.material as THREE.ShaderMaterial).uniforms, fog = scene.fog as THREE.FogExp2;
  hemi.intensity = env.hemiI; hemi.color.setHex(env.hemiC); sun.intensity = env.sunI; sun.color.setHex(env.sunC); fog.color.setHex(env.fogC); fog.density = env.fogD;
  u.top.value.setHex(env.top); u.mid.value.setHex(env.mid); u.hor.value.setHex(env.hor); (scene.background as THREE.Color).setHex(env.bg); torch.intensity = env.torchI;
  sunOrb.visible = env.orb; sky.position.set(0, 0, 0); camera.fov = env.fov; camera.far = env.far; camera.rotation.set(0, 0, 0); camera.updateProjectionMatrix();
  for (const o of [ovFade, ovFlash, ovAlt, ovVig, ovRays, ovKey, ovGrade, ovDof, ovFlare]) if (o) o.style.opacity = "0";
  CINE.hero = false; hemi.groundColor.setHex(env.hg); cineLight.distance = 10;
  ovDead?.classList.remove("on"); diveReset(); clearFx();
}
/** Người chơi bấm E (hoặc chạm vào nút E): bung dù. Chỉ có tác dụng khi cảnh báo đang bật.
 *  v29: KHÔNG cắt cảnh, KHÔNG nhảy thời gian, KHÔNG đổi camera: dù bung ngay tại chỗ (~0.25s sau khi bấm) và camera giữ nguyên góc đang quay,
 *  sau đó mới từ từ orbit quanh nhân vật (xem heroCam). */
export function cineDeploy() {
  if (S.beat !== 3 || !DIVE.armed || DIVE.ok || DIVE.fail) return false;
  const u = S.t - EXT;
  DIVE.ok = true; DIVE.press = S.clock; DIVE.uo = Math.min(DEP, u + DEPLOY_LAG);
  heroInit(u);
  const ev = EV[3]; for (let e = 0; e < ev.length; e++) if (ev[e].t < Math.max(S.t, EXT + 2.3)) fired.add(e);   // bỏ các tiếng còi báo động (đã bung dù thì không còn báo nữa)
  voiceStop();
  setTimeout(() => { if (CINE.active && S.beat === 3 && DIVE.ok) cineSfx.chute(); }, DEPLOY_LAG * 1000);   // tiếng dù bung đúng lúc nắp ba lô bật
  setTimeout(() => { if (CINE.active && S.beat === 3 && DIVE.ok) cineSfx.thunder(false); }, 420);
  return true;
}
/** Sau khi chết: chơi lại đoạn nhảy dù (quay lại ngay trước lúc cảnh báo bật). */
export function cineRetry() {
  if (S.beat !== 3 || !DIVE.fail) return false;
  diveReset(); clearFx(); TREM = 0; SCREAM = false; cineSfx.screamStop();
  S.t = EXT - ALERT_LEAD - 0.8; S.cut = 1; voiceStop(); fired = new Set();
  const ev = EV[3]; for (let e = 0; e < ev.length; e++) if (ev[e].t < S.t) fired.add(e);
  return true;
}
/** Đang trong đoạn bấm E (chưa bung dù) hoặc đang ở màn chết: cutscene không được tự sang cảnh sau / bỏ qua cảnh. */
export const cineBlocked = () => S.beat === 3 && (!DIVE.ok || DIVE.fail);
export const cineDead = () => DIVE.fail && DIVE.tr >= 0 && S.t - EXT - DEP - DIVE.tr > 1.8;
export const cineRemain = () => BEAT_MIN[Math.max(0, S.beat)] - S.t;

/* ───────────── tư thế từng người ───────────── */
function armsLow(r: Rig, th = -0.95) { r.s.armL.rotation.set(th, 0, 0.3); r.s.armR.rotation.set(th, 0, -0.3); r.s.armL.userData.elbow.rotation.x = r.s.armR.userData.elbow.rotation.x = -0.25 + 0.4 * th; r.gun.pivot.rotation.x = th + Math.PI / 2; }
function poseSoldier(i: number, ct: number, rise: number) {
  const r = rigs[i], st = stateOf(i, ct, GL[i], groundAt), c = S.clock, g = r.s.g;
  r.rig.rotation.order = "XYZ"; r.rig.rotation.set(0, 0, 0); g.rotation.set(0, 0, 0); g.position.set(0, 0, 0); r.s.legL.rotation.set(0, 0, 0); r.s.legR.rotation.set(0, 0, 0);
  r.chute.visible = false; r.chute.position.set(0, 0, 0); r.chute.scale.set(1, 1, 1); r.chute.rotation.set(0, 0, 0); r.gun.pivot.visible = false; r.gun.extra.visible = true;   // không cầm súng: súng đeo hông
  r.s.legL.userData.knee.rotation.x = r.s.legR.userData.knee.rotation.x = 0; curl(r, 0.9, 0.5); r.s.armL.userData.elbow.rotation.x = r.s.armR.userData.elbow.rotation.x = -0.22;   // khớp gối thẳng, cùi chỏ hơi gập, bàn tay buông lỏng
  r.fx.g.visible = false; r.pack.lidG.rotation.x = 0; r.pack.lidG.position.y = 0.3; r.pack.body.scale.y = 1;
  switch (st.mode) {
    case "seat": case "walk": { // ngồi trên ghế → đứng dậy, đi tới ramp xếp hàng
      const sit = 1 - st.stand, sw = Math.sin(c * 7 + i) * (st.walking ? 0.6 : 0.12) * st.stand;
      r.rig.position.set(st.wx, st.wy, st.wz); r.rig.rotation.y = st.wyaw;
      g.position.y = -0.17 * sit + Math.sin(c * 8 + i * 1.3) * 0.015 * sit;
      r.s.legL.rotation.x = (-Math.PI / 2) * sit + sw; r.s.legR.rotation.x = (-Math.PI / 2) * sit - sw;
      r.s.legL.userData.knee.rotation.x = (Math.PI / 2) * sit + Math.max(0, sw) * 1.2; r.s.legR.userData.knee.rotation.x = (Math.PI / 2) * sit + Math.max(0, -sw) * 1.2;   // ngồi: cẳng chân buông xuống, đi: gối gập
      armsLow(r, -0.5 + Math.sin(c * 2 + i) * 0.02); break;   // tay đặt thả lỏng (không cầm súng)
    }
    case "fall": { // rơi tự do, sấp, dang tay
      const w = Math.sin(c * 9 + i) * (i === 0 && DIVE.fail ? 0.45 : 0.1);   // không có dù: quờ quạng tay chân
      // HOẢNG HỐT (người chơi, lúc cảnh báo bật mà chưa bấm E): tay chân quơ loạn, rồi tay phải với ra sau lưng mò dây giật dù ở ba lô, bàn tay xoè run run
      const u0 = S.t - EXT, pn = i === 0 && S.beat === 3 && preOpen() && (DIVE.armed || DIVE.fail) ? (DIVE.fail ? 1 : smooth(-ALERT_LEAD, -ALERT_LEAD + 0.5, u0)) : 0, rch = pn > 0 ? smooth(-1.4, -0.4, DIVE.fail ? 9 : u0) : 0;
      const tum = i === 2 ? smooth(22, 22.6, ct) : 0;   // người bị sóng xung kích của tia sét hất văng: xoay tít mất kiểm soát
      const jb = st.js !== undefined ? smooth(0, 0.6, st.js) : 1, yF = st.ey !== undefined && jb < 1 ? st.ey + Math.atan2(Math.sin(Math.PI / 2 - st.ey), Math.cos(Math.PI / 2 - st.ey)) * jb : Math.PI / 2;   // vừa bước khỏi cửa hông: xoay dần về hướng rơi, từ đứng sang sấp
      r.rig.position.set(st.wx, st.wy, st.wz); r.rig.rotation.set(Math.sin(c * 6 + i) * 0.12 + tum * (ct - 22) * 4.5, yF, tum * (ct - 22) * 3.2);
      if (i === 0 && DIVE.fail && st.hd !== undefined) { r.rig.rotation.order = "YXZ"; r.rig.rotation.set(st.spin ?? 0, st.hd, 0); }   // không dù: quay đầu theo hướng rơi, lộn nhào nếu đâm vào cây
      g.rotation.x = (Math.PI / 2) * jb; g.position.set(0, 0, -0.9 * jb);
      r.s.armL.rotation.set(-0.3 + 0.9 * pn * Math.sin(c * 13), 0, -1.3 + w - 0.5 * pn * Math.sin(c * 11 + 1)); r.s.armR.rotation.set(lerp(-0.3 + 0.9 * pn * Math.sin(c * 12 + 2), 1.15 + 0.2 * Math.sin(c * 15), rch), 0, lerp(1.3 - w + 0.5 * pn * Math.sin(c * 10), 0.35 + 0.12 * Math.sin(c * 17 + 1), rch));
      r.s.legL.rotation.set(0.3 + 0.55 * pn * Math.sin(c * 10), 0, -0.35); r.s.legR.rotation.set(0.3 - 0.55 * pn * Math.sin(c * 10 + 1.5), 0, 0.35); r.s.legL.userData.knee.rotation.x = r.s.legR.userData.knee.rotation.x = 0.35 + 0.5 * pn * Math.abs(Math.sin(c * 10)); curl(r, 0.8 - 0.6 * pn, 0.7);
      if (rch > 0) { r.s.armR.userData.elbow.rotation.x = lerp(r.s.armR.userData.elbow.rotation.x, -0.55 + 0.2 * Math.sin(c * 15), rch); curlArm(r.s.armR, 0.1, 0.1); }   // tay phải xoè ra mò ba lô
      if (pn > 0) r.rig.rotation.x += pn * Math.sin(c * 8) * 0.1; break;
    }
    case "crash": { // KHÔNG bấm E: đập đất cái RẦM, nảy lên, LĂN LỐC theo đà (lộn nhào đầu-chân), tay chân quăng quật, dừng lại nằm sấp/ngửa
      const sp = st.spin ?? 0, hs = st.hs ?? 0, fl = Math.min(1, hs / 5);
      r.rig.rotation.order = "YXZ"; r.rig.rotation.set(sp, st.hd ?? 0, 0);
      r.rig.position.set(st.wx, st.wy + 0.3 + 0.62 * Math.abs(Math.sin(sp)), st.wz);   // người đang lộn thì tâm thân nhấc lên theo góc xoay
      g.rotation.x = Math.PI / 2; g.position.set(0, 0, -0.9);
      r.s.armL.rotation.set(-0.3 + 0.9 * Math.sin(sp * 2) * fl, 0, -1.45 + 0.3 * Math.sin(sp * 3) * fl); r.s.armR.rotation.set(-0.5 + 0.9 * Math.sin(sp * 2 + 1.3) * fl, 0, 1.3 - 0.3 * Math.sin(sp * 3) * fl);
      r.s.legL.rotation.set(0.25 + 0.6 * Math.sin(sp * 2 + 2) * fl, 0, -0.55); r.s.legR.rotation.set(0.1 + 0.6 * Math.sin(sp * 2 + 3.4) * fl, 0, 0.3);
      r.s.legL.userData.knee.rotation.x = 0.2 + 0.5 * fl * Math.abs(Math.sin(sp)); r.s.legR.userData.knee.rotation.x = 0.55; curl(r, 0.3, 0.2); break;
    }
    case "chute": { // treo dưới dù, gió bão làm lắc mạnh
      const A = 0.06 + 0.42 * storm(ct), ou = st.ou, b1 = smooth(0, 0.5, ou), b2 = smooth(0, 0.6, ou), tau = Math.max(0, ou - 0.4);
      // Trình tự bung dù (ou = giây kể từ lúc bung): 0 nắp ba lô bật, dù phụ vọt lên · 0.1–0.4 dù chính bị kéo ra thành dải dài · 0.4+ phồng bung, nảy qua lại rồi ổn định · người bị giật thẳng lên, chân hất
      const yaw = ct * 0.25 + i, d0 = (((yaw - Math.PI / 2) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;   // quay ngắn nhất từ hướng rơi sang hướng treo
      r.rig.position.set(st.wx, st.wy + HANG * b2, st.wz);
      r.rig.rotation.set(Math.sin(ct * 1.5 + i) * A * 0.6 * b2 + (1 - b2) * Math.sin(c * 6 + i) * 0.12, Math.PI / 2 + d0 * b2, Math.sin(ct * 1.9 + i * 2.1) * A * b2);
      const jolt = Math.exp(-5 * ou) * smooth(0, 0.08, ou);
      const limp = i === 0 && S.beat === 3 && DIVE.ok ? smooth(1.6, 4.4, ou) : 0;   // bị giật dù đập đầu → dần buông thõng, ngất (khớp mắt nhắm ở faceOf)
      g.rotation.x = (Math.PI / 2) * (1 - b2) + 0.4 * limp; g.position.set(0, -HANG * b2 - 0.3 * jolt, -0.9 * (1 - b2));
      const sy = lerp(0.25, 1, smooth(0.1, 0.35, ou)), sx = ou < 0.4 ? lerp(0.06, 0.14, smooth(0.1, 0.4, ou)) : 1 - 0.86 * Math.exp(-5 * tau) * Math.cos(11 * tau), sz = ou < 0.4 ? lerp(0.3, 0.5, smooth(0.1, 0.4, ou)) : 1 - 0.5 * Math.exp(-4 * tau) * Math.cos(9 * tau);
      const anc = -HANG * b2 + 1.34 * b2 + 0.4 * (1 - b2), rock = smooth(0.38, 0.5, ou);
      r.chute.visible = ou > 0.08; r.chute.position.set(0, anc + 2.7 * CK * sy, 0); r.chute.scale.set(sx * CK, sy * CK * (1 + 0.04 * Math.sin(ct * 5 + i) * b2), sz * CK);
      r.chute.rotation.set(0.28 * rock * Math.exp(-3 * tau) * Math.sin(8 * tau + 1), 0, 0.22 * rock * Math.exp(-3.5 * tau) * Math.sin(9 * tau));
      r.pack.lidG.rotation.x = -1.5 * smooth(0, 0.1, ou); const pk = 1 - 0.55 * smooth(0.15, 0.5, ou); r.pack.body.scale.y = pk; r.pack.lidG.position.y = 0.3 * pk;
      r.s.armL.rotation.set(lerp(lerp(-0.3, -2.9, b1), 0.15, limp), 0, lerp(lerp(-1.3, 0.15, b1), 0.2, limp)); r.s.armR.rotation.set(lerp(lerp(-0.3, -2.9, b1), 0.15, limp), 0, lerp(lerp(1.3, -0.15, b1), -0.2, limp));
      r.s.legL.rotation.set(lerp(0.3, Math.sin(c * 2 + i) * 0.15, b1) - 0.9 * jolt, 0, lerp(-0.35, 0, b1)); r.s.legR.rotation.set(lerp(0.3, -Math.sin(c * 2 + i) * 0.15, b1) - 0.9 * jolt, 0, lerp(0.35, 0, b1));
      r.s.legL.userData.knee.rotation.x = r.s.legR.userData.knee.rotation.x = 0.25 + 0.2 * Math.sin(c * 2 + i); curl(r, lerp(1.1, 0.3, limp), 0.8);   // đầu gối hơi co, tay nắm dây dù
      deployFx(r, ou, b2);
      if (i === 0 && S.beat >= 4) { // người bị ngất: buông thõng, tụt qua tán lá — dù mắc lại trên ngọn cây
        r.s.armL.rotation.set(0.15, 0, 0.2); r.s.armR.rotation.set(0.15, 0, -0.2); r.s.legL.rotation.x = 0.25; r.s.legR.rotation.x = -0.1; g.rotation.x = 0.4;
        const top = GL[0] + 7.5; if (r.rig.position.y < top) r.chute.position.y = top - r.rig.position.y; r.chute.scale.set(0.9 * CK, 0.55 * CK, 0.9 * CK);
      }
      break;
    }
    case "landed": { // chạm đất, ngã nằm ngửa; dù xẹp xuống bên cạnh. rise > 0: ngồi/đứng dậy
      const L = st.land * (1 - rise), e = smooth(0, 1, st.land);
      r.pack.lidG.rotation.x = -1.5; r.pack.body.scale.y = 0.45; r.pack.lidG.position.y = 0.3 * 0.45;
      r.rig.position.set(st.wx, st.wy, st.wz); r.rig.rotation.y = LAND[i].a + Math.PI + 0.6 * Math.sin(i * 2.7);
      g.rotation.x = (-Math.PI / 2) * L; g.position.set(0, 0.13 * L, 0.9 * L); armsLow(r, lerp(-0.95, 0.12, L));
      r.chute.visible = true; r.chute.position.set(lerp(0, 3.0 * CK, e), lerp(HANG, 0.05, e), lerp(0, 0.8 * CK, e)); r.chute.scale.set((1 + 0.1 * e) * CK, lerp(1, 0.09, e) * CK, (1 + 0.1 * e) * CK); r.chute.rotation.y = i;
      if (i === 0 && S.beat >= 4) { r.chute.position.set(0, 7.5, 0.8); r.chute.scale.set(0.9 * CK, 0.55 * CK, 0.9 * CK); r.chute.rotation.y = 0.4; }   // chiếc dù trắng vắt vẻo trên ngọn cây như dấu hiệu chỉ điểm
      break;
    }
  }
  // diễn xuất trong khoang (phân cảnh 0): mỗi người một kiểu biểu cảm + dáng ngồi (xem cabinFace / cabinBody); kẻ nội gián (id 6) liếc quanh rồi bấm bộ phát tín hiệu
  const inCab = S.beat === 0, tt = S.t;
  ball.visible = ball.visible && inCab; scanner.visible = scanner.visible && inCab;
  tablet.visible = inCab; led.visible = inCab && tt > SA(6) + 4.3 && Math.sin(c * 14) > -0.2;
  if (i === 5) photo.visible = inCab;
  if (i === 1 && inCab) { const ts = tt < 0.6 ? 0 : 1 + (Math.floor(c * 2.5) % 2); if (ts !== tabState) { tabState = ts; drawTab(ts); } }
  faceUpdate(r.face, faceOf(i, S.beat, tt, c, ct, st.mode), i);
  if (inCab) cabinBody(i, r, tt, c);
}
/** Gập các ngón tay: c = độ nắm (0 duỗi → 1.6 nắm chặt), th = độ co ngón cái. Mỗi ngón gập hai đốt, ngón sau lệch pha nhẹ cho tự nhiên. */
function curl(r: Rig, c: number, th: number) { for (const arm of [r.s.armL, r.s.armR]) curlArm(arm, c, th); }
/** Dáng ngồi / cử động thân của từng người trong khoang. Cúi–nghiêng–quay đều xoay quanh hông (không quanh chân) nên đầu dịch chuyển tự nhiên. */
const HIP = new THREE.Vector3(0, 0.672, 0), HIPR = new THREE.Vector3();
const AVERT = [-0.35, 0.3, 0.35, 0.3, -0.3, -0.3, 0.35, -0.3, 0.3, -0.35, 0.3];   // hướng né mắt lúc toàn cảnh (rad)
const LOOK = [0.5, -0.6, -0.5, -0.3, 0.6, 0.6, -0.7, 0.5, -0.45, -0.55, 0.4];   // cuối cảnh: góc quay đầu của từng người sang nhìn nhau (rad)
/* ───────── CỬ CHỈ TAY theo lời thoại ─────────
 * Mỗi cử chỉ = [xoay vai x, xoay dọc trục tay y, dạng tay z, gập khuỷu, xoay cẳng tay (lật úp/ngửa lòng bàn tay)] cho tay PHẢI + hình dạng 4 ngón + ngón cái.
 * Tay trái dùng cùng số liệu, đảo dấu y / z / xoay cẳng tay (đối xứng gương). Góc được giải bằng động học thuận để lòng bàn tay / hướng ngón đúng ý, không xuyên thân. */
type GS = { p: [number, number, number, number, number]; f: [number, number, number, number]; th: number };
const F_OPEN: GS["f"] = [0.12, 0.12, 0.15, 0.18], F_FLAT: GS["f"] = [0, 0, 0.02, 0.04], F_PT: GS["f"] = [0, 1.05, 1.1, 1.15], F_FIST: GS["f"] = [1.1, 1.15, 1.15, 1.2], F_V: GS["f"] = [0, 0, 1.1, 1.15];
const GST: Record<string, GS> = {
  openUp: { p: [-0.75, 0, -0.15, -0.6, 1.6], f: F_OPEN, th: 0.15 },          // ngửa lòng bàn tay — "giải thích đi", "tôi không biết"
  openUpWide: { p: [-0.3, 0, 0.6, -1.05, 2.2], f: F_OPEN, th: 0.1 },         // dang rộng hai tay ngửa — thách thức / bất lực
  shrug: { p: [0.03, 0.48, -0.02, -1.45, 1.45], f: F_OPEN, th: 0.2 },        // nhún vai, tay ngửa sang bên
  palmDown: { p: [-0.9, 0, -0.15, -0.45, -1.7], f: F_FLAT, th: 0.1 },        // úp bàn tay xuống — "bình tĩnh"
  stop: { p: [-0.89, -0.14, -0.12, -1.4, -1.81], f: F_FLAT, th: 0 },         // giơ lòng bàn tay ra — "đứng yên"
  pointFwd: { p: [-1.5, 0, -0.15, -0.15, 0.1], f: F_PT, th: 0.55 },          // chỉ thẳng ngón trỏ
  pointV: { p: [-1.5, 0, -0.15, -0.15, 0.1], f: F_V, th: 0.8 },              // hai ngón (trỏ + giữa) — "tao đang nhìn mày"
  pointDown: { p: [-1.35, 0, -0.15, 0, 0.1], f: F_PT, th: 0.55 },            // chỉ xuống
  pointUp: { p: [-1.2, 0, -0.15, -1.35, -0.2], f: F_PT, th: 0.55 },          // dựng ngón trỏ — cảnh cáo
  pointSide: { p: [-0.16, 1.01, -0.77, -1.6, -2.71], f: F_PT, th: 0.55 },    // chỉ sang bên
  pointAcross: { p: [-1.97, -1.25, -0.62, -0.27, -0.3], f: F_PT, th: 0.55 }, // chỉ chéo qua người
  fistUp: { p: [-1.05, 0, -0.3, -1.05, -0.2], f: F_FIST, th: 0.95 },         // nắm đấm giơ lên — quyết liệt
  chest: { p: [0.15, -1.09, 0.73, -1.59, 0.5], f: F_FLAT, th: 0.2 },         // áp tay lên ngực
  prayer: { p: [-0.85, -0.11, -0.58, -0.74, -0.13], f: F_FLAT, th: 0.05 },   // chắp tay cầu xin
};
/** Trộn tay `a` (side: 1 = trái, -1 = phải) về cử chỉ `name` với trọng số k; wx/wz/we = rung / lắc thêm (vai, ngang, khuỷu). */
function gest(a: THREE.Object3D, side: 1 | -1, name: string, k: number, wx = 0, wz = 0, we = 0) {
  if (k < 0.002) return;
  const G = GST[name], m = side === 1 ? -1 : 1, u = a.userData, el = u.elbow as THREE.Object3D, l = u.lph; if (!G) return;
  a.rotation.set(lerp(a.rotation.x, G.p[0] + wx, k), lerp(a.rotation.y, G.p[1] * m, k), lerp(a.rotation.z, G.p[2] * m + wz, k));
  el.rotation.x = lerp(el.rotation.x, G.p[3] + we, k); el.rotation.y = lerp(el.rotation.y, G.p[4] * m, k);
  if (!l) return;
  if (!u.fsw) { u.fsw = 1; const os = l.set.bind(l), oc = l.curl.bind(l); l.set = (f: number[], t: number) => { u.fs = f; u.fth = t; os(f, t); }; l.curl = (c: number, t: number, ix = c) => { u.fs = [ix, c, c * 1.035, c * 1.07]; u.fth = t; oc(c, t, ix); }; }
  const b: number[] = u.fs || [0.41, 0.41, 0.42, 0.44];
  l.set(b.map((v, j) => lerp(v, G.f[j], k)), lerp(u.fth ?? 0.45, G.th, k));
}

function cabinBody(i: number, r: Rig, t: number, c: number) {
  const g = r.s.g, a = SA(i), rel = t - a, k = exprK(i, t), fin = smooth(MASTER2 + 0.2, MASTER2 + 1.0, t);
  const idle = 1 - smooth(a - 0.7, a + 0.6, t);   // trước cú cận cảnh của mình: ngồi cứng đờ, cúi mặt/né ánh mắt, không dám nhìn thẳng ai
  let pitch = 0.1 * idle, yaw = fin * LOOK[i] + idle * AVERT[i], roll = 0, bob = 0, grip = 0;
  // en = mức "vào vai" của tư thế riêng (0 = dáng ngồi chung → 1 = tư thế cá tính), mờ dần ở cuối phân cảnh để không giật khi đứng dậy
  const en = smooth(0.25 + 0.08 * i, 1.7 + 0.08 * i, t) * (1 - smooth(CAB - 1.4, CAB - 0.3, t)), L = r.s.armL, R = r.s.armR, P = PX;
  /** Đặt tay về tư thế [x, y(xoay dọc trục tay), z, khuỷu] — trộn từ tư thế nghỉ (tay đặt trên đùi) theo en. */
  L.userData.elbow.rotation.y = R.userData.elbow.rotation.y = 0;   // cẳng tay lật (roll) do cử chỉ đặt — reset mỗi khung
  const REST: [number, number, number, number] = [-0.5, 0, 0.3, -0.45];
  const armTo = (a: THREE.Object3D, side: 1 | -1, x: number, y: number, z: number, e: number, k = en) => { a.rotation.set(lerp(REST[0], x, k), lerp(REST[1], y, k), lerp(REST[2] * side, z, k)); a.userData.elbow.rotation.x = lerp(REST[3], e, k); };
  switch (i) {
    case 1: pitch += 0.1 * k; r.s.armL.rotation.x = r.s.armR.rotation.x = -0.9 - 0.04 * Math.sin(c * 21) * k; r.s.armL.userData.elbow.rotation.x = r.s.armR.userData.elbow.rotation.x = -0.9; break;                     // đội trưởng rướn người, siết máy tính bảng, tay run vì giận
    case 3: pitch += -0.05 * k - 0.1 * en; yaw += -0.3 * k * (1 - fin);                                                                    // Delta ngả lưng, hai tay gối sau gáy, chân duỗi dài thư thả
      armTo(L, 1, -2.9, 0, 0.2, -1.5); armTo(R, -1, -2.9, 0, -0.2, -1.5); curl(r, 0.45, 0.4); break;
    case 4: { const br = Math.sin(c * 10); bob = 0.012 * br * k; pitch += 0.035 * br * k; roll = 0.012 * Math.sin(c * 29) * k; grip = k;   // Echo thở dốc, run bần bật, bấu chặt ghế
      r.s.armL.rotation.set(-0.28, 0, 0.02); r.s.armR.rotation.set(-0.28, 0, -0.02); break; }   // hai bàn tay vừa chạm mép băng ghế
    case 5: pitch += 0.12 * k; yaw += 0.1 * Math.sin(c * 0.5) * k;                                                                          // Foxtrot cúi đầu, hai tay nâng tấm ảnh
      r.s.armL.rotation.set(-1.0, 0, 0.45); r.s.armR.rotation.set(-1.0, 0, -0.45); r.s.armL.userData.elbow.rotation.x = r.s.armR.userData.elbow.rotation.x = -1.0; break;
    case 0: { const p = smooth(0.3, 0.7, 0.5 + 0.5 * Math.sin(c * 0.55)) * en;                                                          // BẠN: im lặng, thỉnh thoảng đưa tay phải lên siết dây đai ngực (đang tự trấn an)
      armTo(R, -1, 0, -0.7, -0.2, -1.7, p); curlArm(R, lerp(0.9, 1.35, p), 0.6); break; }
    case 6: { // Golf: ngoái đầu liếc quanh rồi nhấc tay bấm bộ phát (sau khi tắt nụ cười gượng)
      const p = smooth(a + 3.2, a + 3.7, t) * (1 - smooth(a + 4.7, a + 5.2, t));
      r.s.armR.rotation.set(lerp(-0.95, -1.15, p), 0, lerp(-0.3, -0.55, p)); yaw += -0.55 * smooth(a + 1.9, a + 2.4, t) * (1 - smooth(a + 3.0, a + 3.4, t)); break; }
    case 7: { pitch += -0.04 * k; yaw += 0.2 * Math.sin(c * 1.3) * k;                                                                      // Hotel: ngọ nguậy, quay đầu như đang tìm người để pha trò — tay phải tung quả bóng chày lên rồi chụp lại
      const T = 0.82, u = (c % T) / T, REL = 0.16, CAT = 0.8, rise = smooth(0, REL, u) * (1 - smooth(0.5, CAT, u));
      armTo(R, -1, lerp(-0.8, -0.9, rise), lerp(-0.2, -0.3, rise), lerp(-0.2, -0.3, rise), lerp(-0.5, -1.0, rise));
      const hold = new THREE.Vector3(3.0 * P, 19.0 * P, 9.8 * P), up = new THREE.Vector3(2.8 * P, 23.5 * P, 9.8 * P);
      if (u < REL) ball.position.lerpVectors(hold, up, smooth(0, REL, u));
      else if (u < CAT) { const w = (u - REL) / (CAT - REL); ball.position.lerpVectors(up, hold, w); ball.position.y += 0.42 * 4 * w * (1 - w); ball.rotation.set(w * 12, w * 8, 0); }
      else { ball.position.copy(hold); ball.rotation.set(0.4, 0.3, 0); }
      const closing = Math.max(1 - smooth(REL, REL + 0.06, u), smooth(CAT - 0.05, CAT + 0.04, u));
      curlArm(R, lerp(0.3, 1.2, closing), 0.5); break; }
    case 8: { pitch += 0.05 * k; roll = 0.03 * k * Math.sin(c * 0.7);                                                                     // India: nghiêng đầu soi xét — tay trái giơ máy dò, tay phải gõ phím
      const tap = Math.max(0, Math.sin(c * 9)) * (0.4 + 0.6 * k);
      armTo(L, 1, -0.8, 0, 0.4, -0.5); armTo(R, -1, -1.15, 0, -0.55, -0.15 - 0.1 * tap); curlArm(L, 1.2, 0.7); curlArm(R, 0.9 + 0.3 * tap, 0.2);
      scanner.position.set(-2.1 * P, 21.4 * P, 9.6 * P); scanner.rotation.set(-0.25, 0, 0); scanner.position.y += (1 - en) * -3 * P; break; }
    case 9: pitch += -0.07 * en; armTo(L, 1, -0.7, 0.9, 0.7, -1.1); armTo(R, -1, -0.85, -0.9, -0.7, -1.15); curl(r, 0.6, 0.4); break;    // Juliet: khoanh tay trước ngực, hơi ngửa cằm — lạnh như băng
    case 10: { bob = 0.008 * Math.sin(c * 14) * k; pitch += 0.08 * k;                                                                      // Kilo: run rẩy, hai tay đan chặt trước ngực
      r.s.armL.rotation.set(-1.0, 0, 0.3); r.s.armR.rotation.set(-1.0, 0, -0.3); r.s.armL.userData.elbow.rotation.x = r.s.armR.userData.elbow.rotation.x = -1.0; break; }
    case 2: { // Charlie: giật mình quay sang Golf khi nghe tiếng bíp, rồi quay đi quay lại gằn giọng theo từng câu
      yaw += 0.55 * smooth(a + 0.3, a + 0.7, t) * (1 - smooth(a + 1.4, a + 1.8, t)) + 0.6 * smooth(a + 1.9, a + 2.3, t) * (1 - smooth(a + 3.0, a + 3.3, t)) - 0.5 * smooth(a + 3.0, a + 3.3, t) * (1 - smooth(a + 3.9, a + 4.3, t));
      roll = 0.01 * Math.sin(c * 17) * k;                                                                                                 // + hai tay: tay trái xoè, tay phải nắm đấm đập vào lòng bàn tay
      const sl = Math.pow(Math.max(0, Math.sin(c * 3.4)), 6) * (0.35 + 0.65 * k);
      armTo(L, 1, -0.8, 0, 0.4, -0.2); armTo(R, -1, -0.9, 0, -0.4 - 0.28 * sl, -0.1); curlArm(L, 0.25, 0.3); curlArm(R, 1.5, 0.9); break; }
  }
  // CHÂN: mỗi người một kiểu ngồi (hông, gối, độ dạng chân) — chỉ áp khi đang ngồi
  {
    const sitK = Math.min(1, Math.max(0, -r.s.legL.rotation.x / (Math.PI / 2))) * en, B = Math.PI / 2;
    const LG: Record<number, [number, number, number, number, number, number]> = {   // [hông L, gối L, hông R, gối R, z L, z R]
      3: [-0.9, 0.4, -0.9, 0.4, -0.14, 0.14],                                          // duỗi thẳng dài, dạng chân thư giãn
      9: [-0.85, 0.3, -0.85, 0.3, 0.1, -0.1],                                          // duỗi chân, bắt chéo cổ chân
      2: [-B, B, -B, B, -0.2, 0.2],                                                   // ngồi dạng chân hung hăng
      4: [-1.75, 2.0, -1.75, 2.0, 0.05, -0.05],                                       // co gối sát ngực vì sợ
      8: [-1.15, 0.95, -1.15, 0.95, 0.04, -0.04],                                     // hơi duỗi, gọn gàng
      7: [-B, B, -B + 0.05 * Math.sin(c * 13), B - 0.1 + 0.14 * Math.abs(Math.sin(c * 6.5)), 0, 0],   // rung đùi, gõ mũi giày
      10: [-B, B + 0.22 * Math.abs(Math.sin(c * 14)), -B, B + 0.22 * Math.abs(Math.sin(c * 14 + 1.3)), 0.06, -0.06],   // run chân, hai đầu gối khép sát
    };
    const lg = LG[i];
    if (lg && sitK > 0) { const l = r.s.legL, rr = r.s.legR; l.rotation.set(lerp(l.rotation.x, lg[0], sitK), 0, lg[4] * sitK); rr.rotation.set(lerp(rr.rotation.x, lg[2], sitK), 0, lg[5] * sitK);
      l.userData.knee.rotation.x = lerp(l.userData.knee.rotation.x, lg[1], sitK); rr.userData.knee.rotation.x = lerp(rr.userData.knee.rotation.x, lg[3], sitK); }
  }
  if (i === 7) ball.visible = true; if (i === 8) scanner.visible = true;
  if (i === 4) curl(r, 0.5 + 0.9 * grip, 0.4 + 0.6 * grip);                // Echo: ngón tay co quắp bấu mép ghế
  if (i === 5) curl(r, 0.9, 0.6);                                           // Foxtrot: ngón tay giữ hai mép ảnh
  if (i === 10) curl(r, 1.2, 0.8);                                          // Kilo: hai bàn tay siết vào nhau
  if (i === 1) curl(r, 1.0 + 0.3 * Math.sin(c * 21) * k, 0.8);              // Bravo: nắm chặt máy tính bảng, run vì giận
  if (i === 6) { const p = smooth(SA(6) + 3.2, SA(6) + 3.7, t) * (1 - smooth(SA(6) + 4.7, SA(6) + 5.2, t)); curlArm(r.s.armR, 0.9 - 0.7 * p, 0.5); }   // Golf: duỗi ngón trỏ bấm nút
  knuckM.color.setHex(i === 4 ? lerpHex(0xf0c9a2, 0xf6f2ea, grip) : 0xf0c9a2);
  g.rotation.set(pitch, yaw, roll); g.position.y += bob;
  HIPR.copy(HIP).applyEuler(g.rotation); g.position.add(HIP).sub(HIPR);
  void rel;
  { // ───── CỬ CHỈ TAY THEO LỜI THOẠI: mở / úp / ngửa lòng bàn tay, chỉ ngón, nắm đấm, chắp tay... (thời điểm tương đối theo SA(i) = lúc bắt đầu cú cận cảnh) ─────
    const out = 1 - smooth(CAB - 1.4, CAB - 0.3, t), q = (r0: number, r1: number, base = a) => smooth(base + r0, base + r0 + 0.3, t) * (1 - smooth(base + r1 - 0.3, base + r1, t)) * out, w = Math.sin(c * 7), tr = Math.sin(c * 23);
    switch (i) {
      case 1: gest(R, -1, "pointFwd", q(0.6, 2.9, 0), 0.1 * Math.sin(c * 9)); gest(R, -1, "pointFwd", q(0.3, 1.9), 0.04, 0.12 * Math.sin(c * 5)); gest(R, -1, "fistUp", q(2.0, 3.6), 0.07 * Math.sin(c * 17));   // "có kẻ tuồn tọa độ" (gõ ngón vào màn hình) · "có chuột..." (quét ngón) · "tao sẽ tìm ra mày" (nắm đấm)
        gest(R, -1, "stop", q(MASTER2, MASTER2 + 1.6, 0)); break;                                                                                   // "Nobody moves" — giơ lòng bàn tay
      case 3: gest(R, -1, "palmDown", q(0.1, 1.3), 0, 0.1 * w); gest(R, -1, "pointDown", q(1.35, 2.7), 0.05 * Math.sin(c * 9)); break;                // "Easy" (úp tay trấn an) · "right here" (chỉ xuống ghế)
      case 4: gest(L, 1, "shrug", q(0.1, 1.35), 0, 0, 0.05 * tr); gest(R, -1, "shrug", q(0.1, 1.35), 0, 0, 0.05 * tr);                                 // "It can't be one of us" — hai tay ngửa run run
        gest(L, 1, "prayer", q(1.4, 3.4), 0.015 * tr); gest(R, -1, "prayer", q(1.4, 3.4), 0.015 * tr); break;                                         // "please, not us" — chắp tay van xin
      case 5: curlArm(L, 0.9, 0.5 + 0.35 * Math.sin(c * 1.8)); curlArm(R, 0.9, 0.5 + 0.35 * Math.sin(c * 1.8 + 1.5)); break;                          // vuốt nhẹ mép tấm ảnh bằng ngón cái
      case 0: gest(L, 1, "palmDown", q(0.3, 1.6), 0.05 * Math.sin(c * 3)); gest(R, -1, "palmDown", q(0.3, 1.6), 0.05 * Math.sin(c * 3 + 1));          // "Stay calm" — hai tay úp ấn xuống
        gest(R, -1, "pointUp", q(1.8, 3.4), 0, 0.08 * w); break;                                                                                     // "Panic is what the spy wants" — dựng ngón trỏ
      case 6: gest(L, 1, "shrug", q(0.3, 1.7)); gest(R, -1, "shrug", q(0.3, 1.7)); gest(L, 1, "openUp", q(1.8, 3.1), 0.04 * w);                         // "Relax" nhún vai · "it's just my beacon" xoè tay
        gest(L, 1, "openUpWide", q(5.3, 7.2), 0, 0, 0.04 * w); gest(R, -1, "openUpWide", q(5.3, 7.2), 0, 0, 0.04 * w); break;                          // "Why is everybody staring at me?" — dang tay ngửa
      case 7: gest(L, 1, "chest", q(0.1, 1.2)); gest(L, 1, "openUp", q(1.2, 2.2), 0.03 * w); gest(L, 1, "palmDown", q(2.2, 3.4), 0, 0.28 * Math.sin(c * 6)); break;   // "I'm the medic" tay lên ngực · "I fix people" xoè tay · "I don't hurt them" úp tay phẩy ngang
      case 8: gest(R, -1, "pointAcross", q(0.15, 1.9), 0.05 * Math.sin(c * 8)); gest(R, -1, "pointUp", q(2.0, 3.7), 0, 0.05 * w); break;               // "Check the sat-link logs" chỉ vào máy · "left a trace" dựng ngón
      case 9: gest(R, -1, "pointV", q(0.2, 1.9), 0.03, 0.22 * Math.sin(c * 3)); gest(R, -1, "pointUp", q(2.0, 3.5), 0, 0.03 * w); break;               // "I'm watching all of you" hai ngón quét qua cả nhóm · "One wrong move" dựng ngón
      case 2: gest(L, 1, "openUpWide", q(0.4, 1.7), 0, 0, 0.04 * w); gest(R, -1, "openUpWide", q(0.4, 1.7), 0, 0, 0.04 * w);                         // "What are you looking at?" — dang hai tay ngửa thách thức
        gest(R, -1, "pointFwd", q(1.85, 2.85), 0.1 * Math.sin(c * 10)); gest(R, -1, "pointSide", q(3.0, 3.75), 0, 0.06 * Math.sin(c * 9));          // "You?" chỉ thẳng · "Or was it you?" chỉ sang người khác
        gest(R, -1, "pointFwd", q(3.8, 4.7), 0.1 * Math.sin(c * 10)); break;
      case 10: gest(L, 1, "shrug", q(1.6, 3.7), 0.03 * tr); gest(R, -1, "shrug", q(1.6, 3.7), 0.03 * tr); break;                                         // "I'm not ready to die" — hai tay ngửa run lẩy bẩy
    }
  }
}

const lerpHex = (a: number, b: number, k: number) => mixHex(a, b, k);

/* ───────────── camera từng cảnh ───────────── */
const look = (p: THREE.Vector3, t: THREE.Vector3, shake = 0) => {
  camera.position.copy(p); if (shake) camera.position.add(V.set((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake));
  camera.lookAt(t); if (shake) camera.rotateZ((Math.random() - 0.5) * shake * 0.03);
};
const setFov = (f: number) => { if (Math.abs(camera.fov - f) > 0.05) { camera.fov = f; camera.updateProjectionMatrix(); } };
const Wv = (ct: number, lx: number, ly: number, lz: number, v: THREE.Vector3) => { const w = toWorld(ct, lx, ly, lz); return v.set(w.x, w.y, w.z); };
/** Chớp sét theo từng phân cảnh (giây trong phân cảnh). */
const flashAt: Record<number, number[]> = { 1: [2.2, 4.9, 8.4, 10.6], 2: [0.8, 1.05, 3.7, 5.0, 8.2, 8.5, 11.9, 12.1, 14.6], 3: [0.3, 2.6, 4.9, 7.4, 9.9, 12.4, EXT + 0.3, EXT + 1.7, EXT + 3.6, EXT + 5.5] };
/* ───────────── Tia sét NHÌN THẤY được (phân cảnh 3 rơi vào tâm bão + đoạn rơi tự do của phân cảnh 4) ─────────────
 * Trước đây mỗi lần chớp chỉ có tiếng sấm + loé trắng cả màn hình, không thấy tia sét. Giờ mỗi lần chớp (flashAt) còn có một TIA SÉT thật:
 * đường zigzag từ tầng mây xuống, có nhánh, 3 lớp cộng sáng (lõi trắng · quầng xanh), đánh 2 nhịp (đánh – tắt – đánh lại) và mây / bầu trời / sương sáng bừng theo.
 * Là hàm thuần của (phân cảnh, t): hình dạng chọn theo chỉ số lần chớp nên bấm bỏ qua / nhảy cảnh vẫn đúng. Vị trí chốt vào thế giới ngay lúc đánh
 * (ở trước mặt máy quay, lệch trái/phải theo BOLT_ANCH) rồi đứng yên → máy quay xoay 360° thì tia sét trôi theo đúng hướng như thật. */
const BOLT_H = 240, BOLT_D = 210;
const BOLT_LAYERS: [number, number, number][] = [[14, 0x6f93ff, 0.16], [5, 0xb4cdff, 0.5], [1.5, 0xffffff, 1]];   // [bề rộng m, màu, độ sáng]
const BOLT_ANCH = [-26, 22, -8, 34, -38, 14, -18, 28];   // lệch ngang (độ) so với hướng nhìn, theo thứ tự lần chớp
const LN_CLOUD = new THREE.Color(0xcfdcff), LN_SKY = new THREE.Color(0x9db8f0);
const boltGroup = new THREE.Group(); boltGroup.visible = false; root.add(boltGroup);
const boltMats = BOLT_LAYERS.map(([, c, o]) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
const boltShapes: THREE.Group[] = [11, 23, 37].map((seed) => {
  let sd = seed; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const polys: number[][][] = [], main: number[][] = []; let x = 0;
  for (let i = 0; i <= 20; i++) { main.push([x, BOLT_H / 2 - (BOLT_H * i) / 20]); x += (rnd() - 0.5) * 22 - x * 0.12; }
  polys.push(main);
  for (let k = 0; k < 3; k++) { const st = main[3 + Math.floor(rnd() * 12)], dir = rnd() < 0.5 ? -1 : 1, br: number[][] = [[st[0], st[1]]]; let bx = st[0], by = st[1];
    for (let i = 0; i < 6; i++) { bx += dir * (6 + rnd() * 10); by -= 10 + rnd() * 14; br.push([bx, by]); } polys.push(br); }   // 3 nhánh rẽ ra hai bên
  const g = new THREE.Group(); g.visible = false;
  BOLT_LAYERS.forEach(([w], li) => {
    const pos: number[] = [], idx: number[] = [];
    polys.forEach((pl, pi) => { const hw = (pi === 0 ? w : w * 0.55) / 2, base = pos.length / 3;
      pl.forEach(([px, py], i) => { const tk = pi === 0 ? 1 : 1 - i / (pl.length * 1.3); pos.push(px - hw * tk, py, 0, px + hw * tk, py, 0); });   // nhánh mảnh dần về đầu mút
      for (let i = 0; i < pl.length - 1; i++) { const q = base + i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } });
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
    const m = new THREE.Mesh(geo, boltMats[li]); m.frustumCulled = false; g.add(m);
  });
  boltGroup.add(g); return g;
});
const _bv = new THREE.Vector3(), _bf = new THREE.Vector3(), BS = { b: -1, k: -1, x: 0, y: 0, z: 0 };
/** Cập nhật tia sét của khung hình hiện tại. Trả về độ sáng 0..1 của cú chớp (để làm mây / trời / sương sáng theo). */
function updateBolt(b: number, t: number): number {
  boltGroup.visible = false;
  if (b !== 2 && b !== 3) return 0;
  const fl = flashAt[b] ?? []; let k = -1;
  for (let i = 0; i < fl.length; i++) if (t >= fl[i] && (b !== 3 || fl[i] < EXT || CINE.hero)) k = i;   // phân cảnh 4: chỉ các cú chớp trước lúc dù bung
  if (k < 0) return 0;
  const age = t - fl[k], I = Math.max(Math.exp(-age * 9), age > 0.11 ? 0.85 * Math.exp(-(age - 0.11) * 13) : 0);   // đánh · tắt · đánh lại
  if (I < 0.03) return I;
  if (BS.b !== b || BS.k !== k || age < 0.1) {   // chốt vị trí trong 0.1 s đầu: tia đánh đúng chỗ người xem đang nhìn, sau đó đứng yên trong thế giới
    camera.getWorldDirection(_bf);
    let hx = _bf.x, hz = _bf.z;
    if (Math.hypot(hx, hz) < 0.35) { _bv.set(0, 1, 0).applyQuaternion(camera.quaternion); hx = _bv.x; hz = _bv.z; }   // máy nhìn thẳng xuống: lấy hướng "lên" của màn hình
    const yaw = Math.atan2(hx, hz) + (BOLT_ANCH[k % BOLT_ANCH.length] * Math.PI) / 180;
    BS.b = b; BS.k = k; BS.x = camera.position.x + Math.sin(yaw) * BOLT_D; BS.z = camera.position.z + Math.cos(yaw) * BOLT_D;
    BS.y = camera.position.y + Math.max(-0.6, Math.min(0.6, _bf.y)) * BOLT_D * 0.5;
  }
  boltGroup.position.set(BS.x, BS.y, BS.z);
  boltGroup.rotation.y = Math.atan2(camera.position.x - BS.x, camera.position.z - BS.z);   // luôn quay mặt về máy quay (tia thẳng đứng nên chỉ cần xoay quanh trục Y)
  boltGroup.scale.x = k % 2 ? -1 : 1;
  boltShapes.forEach((g, i) => { g.visible = i === k % boltShapes.length; });
  const e = Math.min(1, I * 1.4); boltMats.forEach((m, i) => { m.opacity = BOLT_LAYERS[i][2] * e; });
  boltGroup.visible = true;
  return I;
}
/** Tim đập dồn dần: nhịp thưa lúc toàn cảnh, nhanh hơn ở cuối. */
const HEARTS: number[] = (() => { const o: number[] = []; for (let t = 1.5; t < CAB - 0.5; t += t < 12 ? 1.1 : t < 22 ? 0.9 : 0.7) o.push(t); return o; })();
/** Âm thanh theo mốc thời gian trong từng phân cảnh. */
const EV: { t: number; f: () => void }[][] = [
  [...HEARTS.map((t) => ({ t, f: () => cineSfx.heart() })), ...CUTS.filter((t) => t > 0).map((t) => ({ t, f: () => cineSfx.cut() })),
    ...[0.9, 2.5, SA(4) + 0.2, SA(4) + 1.0, SA(4) + 1.8, SA(4) + 2.4, SA(10) + 0.2, SA(10) + 1.2, MASTER2 + 0.6].map((t) => ({ t, f: () => cineSfx.breath() })),                       // thở gấp
    { t: SA(6) + 4.2, f: () => cineSfx.beep() },
    // lời thoại: mỗi người nói đúng trong cú cận cảnh của mình (giờ khớp với VOICE trong story.ts)
    { t: 0.5, f: () => say("v1") }, { t: SA(1) + 0.15, f: () => say("v1b") }, { t: SA(3) + 0.1, f: () => say("v7") }, { t: SA(4) + 0.05, f: () => say("v8") },
    { t: SA(5) + 0.1, f: () => say("v9") }, { t: SA(0) + 0.3, f: () => say("v10") }, { t: SA(6) + 0.25, f: () => say("v11") },
    { t: SA(7) + 0.15, f: () => say("v13") }, { t: SA(8) + 0.15, f: () => say("v14") }, { t: SA(9) + 0.2, f: () => say("v15") }, { t: SA(10) + 0.15, f: () => say("v16") },
    { t: SA(2) + 0.4, f: () => say("v2") }, { t: SA(2) + 1.9, f: () => say("v2b") }, { t: SA(2) + 3.0, f: () => say("v2c") }, { t: MASTER2 + 0.05, f: () => say("v12") }],      // bíp của bộ phát tín hiệu · lời thoại
  [{ t: 0.8, f: () => say("v3") }, { t: 5.4, f: () => say("v17") }, ...[2.4, 6.4, 9.2].map((t) => ({ t, f: () => cineSfx.cut() })), ...[...Array(N).keys()].map((k) => ({ t: TJ(k) - 0.05, f: () => cineSfx.whoosh() }))],
  [...[0.8, 3.7, 5.0, 8.2, 14.6].map((t) => ({ t: t + 0.15, f: () => cineSfx.thunder(false) })), { t: 12.0, f: () => cineSfx.thunder(true) }, { t: 2.0, f: () => say("v4a") }, { t: 5.2, f: () => say("v4b") }, { t: 8.0, f: () => say("v4c") }, { t: 4.6, f: () => cineSfx.static(0.5, 0.6) }, { t: 7.5, f: () => cineSfx.static(0.5, 0.6) }],
  [...[-2.1, -1.6, -1.1, -0.6, -0.1, 0.4, 0.9, 1.4, 1.9].map((t) => ({ t: t + EXT, f: () => cineSfx.alarm() })), { t: EXT - ALERT_LEAD, f: () => say("v5e") }, ...[-1.9, -1.3, -0.7, -0.1, 0.5, 1.1, 1.7].map((t) => ({ t: t + EXT, f: () => { if (!DIVE.ok && !DIVE.fail) cineSfx.breath(); } })),
  ],   // tiếng vút + dù bung của từng đồng đội: bắn động theo T_DEP/SHOTS mỗi ván (xem cineUpdate)   // mỗi đồng đội bung dù: camera lia tới (vút) + tiếng dù bung            // cảnh báo độ cao · dù bung "BOOM"
  [{ t: 2.35, f: () => cineSfx.crack() }, { t: 2.5, f: () => cineSfx.crack() }, { t: 2.9, f: () => cineSfx.thud() },
    ...[4.2, 5.3, 6.9, 8.4].map((t) => ({ t, f: () => cineSfx.drip() })), ...[5.0, 7.2, 9.0].map((t) => ({ t, f: () => cineSfx.cricket() })), { t: 10.0, f: () => cineSfx.beep(0.6) }, { t: 6.4, f: () => say("v6") }],   // rừng đêm · bíp ở 0:58
];

/** Mỗi đồng đội bung dù: camera lia nhanh tới người đó (SH_A giây trước lúc bung → SH_B giây sau), zoom dần vào tán dù có logo, rồi lia về góc nhìn của người chơi. */
const SH_A = 0.4, SH_B = 0.8;
let WHIP = 0;   // độ "vút" của camera (0..1) để nhoè chuyển động
function shotOf(k: number, p: number, tc: number, w: { x: number; y: number; z: number }, i: number, oP: THREE.Vector3, oT: THREE.Vector3): number {
  oT.set(w.x, w.y + lerp(0.8, HANG + 0.4, smooth(0, 0.5, tc)), w.z);   // nhìn người đang rơi → tán dù bung ra
  const v = k % 3;
  if (v === 0) { oP.set(oT.x + lerp(3, 1, p), oT.y + lerp(15, 10, p), oT.z + lerp(7, 2, p)); return lerp(46, 34, p); }                                   // từ trên cao nhìn thẳng xuống nóc dù (thấy rõ logo), dolly vào
  if (v === 1) { const a = 0.6 + i * 1.3 + p * 1.7, r = lerp(17, 11, p); oP.set(oT.x + Math.cos(a) * r, oT.y + lerp(8, 10, p), oT.z + Math.sin(a) * r); return lerp(44, 34, p); }   // xoay vòng quanh, hạ gần dần
  oP.set(oT.x - lerp(11, 6, p), oT.y + lerp(12, 11, p), oT.z - lerp(9, 4, p)); return lerp(50, 36, p);                                                   // chéo từ trên-sau xuống
}
/* ───────── PHÂN CẢNH 0 · máy quay trong khoang ───────── */
/** Cú cận cảnh khuôn mặt người i. Máy đứng phía lối đi: dolly-in chớp nhoáng d[0]→d[1] (~0.4s, ease-out) rồi trôi chậm tới d[2]; fov co dần cùng nhịp (f).
 *  az = lệch góc quanh đầu (rad, + về phía đuôi), el = độ cao máy so với mắt, ty/tz = chỗ nhìn lệch so với tâm đầu, roll = nghiêng máy (Dutch angle). */
interface Cu { d: [number, number, number]; f: [number, number, number]; az?: number; el?: number; ty?: number; tz?: number; roll?: number }
const HEADY = 1.31;   // độ cao tâm vùng mắt–miệng của người ngồi, tính từ sàn (đầu cao 1.4, mũ che phía trên)
function faceCam(i: number, u: number, dur: number, ct: number, s: Cu) {
  const q = 1 - Math.exp(-u * 7), sl = Math.min(1, u / dur), d = lerp(s.d[0], s.d[1], q) + (s.d[2] - s.d[1]) * sl, f = lerp(s.f[0], s.f[1], q) + (s.f[2] - s.f[1]) * sl;
  const sx = SEAT[i].x, sz = SEAT[i].z, dir = -Math.sign(sx), az = s.az ?? 0, face = 0.224;   // dir = hướng mặt người ngồi (về phía lối đi)
  Wv(ct, sx + dir * (face + d) * Math.cos(az), HEADY + (s.el ?? 0), sz + (face + d) * Math.sin(az), P0);
  Wv(ct, sx + dir * face, HEADY + (s.ty ?? 0), sz + (s.tz ?? 0), T0);
  setFov(f); look(P0, T0, 0.004 + 0.003 * Math.sin(S.clock * 3)); if (s.roll) camera.rotateZ(s.roll);
}
function cabinCam(t: number, ct: number) {
  let lc = 0; for (const x of CUTS) if (t >= x) lc = x;
  WHIP = t > 0.05 ? 0.9 * Math.exp(-(t - lc) * 18) : 0;   // mỗi lần cắt cảnh: nhoè chuyển động rất ngắn
  const sd = shotAt(t);
  if (!sd) { // MASTER SHOT: góc rộng từ cuối khoang nhìn lên, hơi tiến vào; cuối cảnh lùi ra
    const fin = t >= MASTER2, u = fin ? t - MASTER2 : t, lz = fin ? lerp(4.4, 6.2, smooth(0, 2.3, u)) : lerp(6.4, 5.4, smooth(0, 3.8, u));
    Wv(ct, Math.sin(S.clock * 0.7) * 0.05, 1.6, lz, P0); Wv(ct, 0, 1.25, -6.5, T0); setFov(fin ? lerp(56, 64, Math.min(1, u / 2.3)) : 64); LZ = lz - 1;
    look(P0, T0, 0.006); camera.rotateZ(0.012 * Math.sin(S.clock * 1.3)); return;
  }
  const u = t - sd.a, dur = sd.e - sd.a; LZ = SEAT[sd.id].z;
  switch (sd.id) {
    case 1: faceCam(1, u, dur, ct, { d: [2.4, 1.5, 1.1], f: [36, 28, 24], az: 0.3, roll: 0.04 }); break;                                    // đội trưởng giận dữ
    case 3: faceCam(3, u, dur, ct, { d: [2.6, 1.7, 1.3], f: [34, 26, 22], az: -0.5, roll: -0.05 }); break;                                  // Delta nhếch mép, nhìn chéo qua vai
    case 4: if (u < 1.5) faceCam(4, u, 1.5, ct, { d: [2.4, 1.5, 1.15], f: [34, 26, 23] });                                                 // Echo: mặt đẫm mồ hôi…
      else { const k = (u - 1.5) / 1.1; setFov(34); Wv(ct, lerp(-0.2, -0.45, k), 0.95, SEAT[4].z + 0.55, P0); Wv(ct, -1.4, 0.62, SEAT[4].z, T0); look(P0, T0, 0.006); } break;   // …rồi bàn tay bấu mép ghế
    case 5: faceCam(5, u, dur, ct, { d: [2.4, 1.9, 1.6], f: [34, 30, 26], ty: lerp(-0.35, 0, smooth(0.5, 1.5, u)), az: -0.15 }); break;       // Foxtrot: tấm ảnh → ngước lên mặt rưng rưng
    case 0:
      if (u < 1.4) faceCam(0, u, 1.4, ct, { d: [2.4, 1.5, 1.15], f: [34, 26, 22] });                                                       // BẠN: mặt lạnh như tiền
      else if (u < 2.6) { const k = (u - 1.4) / 1.2; setFov(40); Wv(ct, lerp(-0.2, 0.5, k), 1.5, 0.75, P0); Wv(ct, 1.82, 1.5, GHOST_Z, T0); look(P0, T0, 0.003); }   // POV nhìn ô cửa sổ, bóng phản chiếu lướt qua
      else faceCam(0, u - 2.6, 0.7, ct, { d: [1.4, 1.1, 0.95], f: [24, 20, 18], ty: 0.04, az: 0.1 }); break;                               // mắt trượt theo bóng
    case 6:
      if (u < 1.7) faceCam(6, u, 1.7, ct, { d: [2.6, 1.6, 1.2], f: [34, 26, 23], az: 0.2 });                                               // cười gượng
      else if (u < 3.2) faceCam(6, u - 1.7, 1.5, ct, { d: [1.4, 1.1, 0.95], f: [24, 20, 18], az: 0.25, ty: 0.04 });                       // mắt liếc quét
      else if (u < 5.0) { const k = (u - 3.2) / 1.8; setFov(30); Wv(ct, lerp(0.2, 0.0, k), 1.15, -4.1, P0); Wv(ct, -1.3, 0.98, -4.88, T0); look(P0, T0, 0.003); }   // tay bấm bộ phát tín hiệu
      else faceCam(6, u - 5.0, 1.0, ct, { d: [1.6, 1.2, 1.0], f: [28, 24, 22], az: -0.2 }); break;                                        // nhếch mép hài lòng
    case 7: faceCam(7, u, dur, ct, { d: [2.4, 1.6, 1.2], f: [34, 27, 23], az: 0.25, roll: 0.03 }); break;                                   // Hotel: cười lo lắng
    case 8: if (u < 1.6) faceCam(8, u, 1.6, ct, { d: [2.4, 1.5, 1.15], f: [34, 26, 22], az: -0.2 });                                           // India: soi xét…
      else faceCam(8, u - 1.6, 2.4, ct, { d: [1.5, 1.15, 0.95], f: [24, 20, 18], az: 0.3, ty: 0.03 }); break;                                 // …mắt quét qua từng người
    case 9: faceCam(9, u, dur, ct, { d: [2.6, 1.8, 1.4], f: [32, 26, 21], az: 0.1, ty: 0.02 }); break;                                       // Juliet: ánh mắt xạ thủ, rất chậm
    case 10: faceCam(10, u, dur, ct, { d: [2.2, 1.4, 1.05], f: [34, 26, 22], az: -0.25, roll: -0.04 }); break;                               // Kilo: tân binh run sợ
    case 2:
      if (u < 1.5) faceCam(2, u, 1.5, ct, { d: [1.5, 1.15, 1.0], f: [24, 20, 18], ty: 0.04, az: 0.15 });                                   // Charlie: mắt đảo giật
      else if (u < 4.2) faceCam(2, u - 1.5, 2.7, ct, { d: [2.2, 1.4, 1.1], f: [34, 26, 22], az: -0.3, roll: 0.05 });                       // gằn giọng
      else faceCam(2, u - 4.2, 1.6, ct, { d: [1.5, 1.05, 0.85], f: [26, 21, 19], ty: 0.0 }); break;                                                  // trừng trừng nhìn thẳng
  }
}

/** Camera điện ảnh cho cảnh rơi không dù: cắt sang máy tĩnh thấp sát đất, đặt giữa điểm đập và chỗ nằm im, nhìn ngược lên người đang lao xuống; đập đất → rung theo từng cú nảy (TREM), bám theo người lăn lốc, rồi chậm rãi tiến lại gần trước khi tối sầm. */
function failCam(t: number, win: { x: number; y: number; z: number }[]) {
  const w = win[0], sc = t - EXT - DEP, tc = Math.max(DIVE.tc, 0.5), I = stateOf(0, 26 + EXT + DEP + Math.max(DIVE.tr, 2) + 0.5, GL[0], groundAt), b0 = DIVE.bounces[0] ?? { x: I.wx, z: I.wz };
  const k = Math.min(1, sc / tc), after = Math.max(0, sc - tc), push = smooth(0, 4.5, after), mx = (b0.x + I.wx) / 2, mz = (b0.z + I.wz) / 2, e = Math.max(k * 0.6, push);
  const px = mx + lerp(8.5, 5.5, e), pz = mz + lerp(6.5, 4.2, e);
  P0.set(px, groundAt(px, pz) + lerp(1.0, 0.9, push), pz);
  if (sc < tc) { T0.set(w.x, w.y + 0.2, w.z); setFov(lerp(46, 62, k * k)); look(P0, T0, 0.015 + 0.06 * k * k + 0.5 * TREM); }
  else { T0.set(w.x, w.y + 0.3, w.z); setFov(lerp(62, 48, push)); look(P0, T0, 0.9 * TREM + 0.004); camera.rotateZ(0.05 * TREM); }
}

/* ───────────── CÚ MÁY ĐIỆN ẢNH "BUNG DÙ" (sau khi bấm E) — v29: liền mạch với cảnh chờ bấm E ─────────────
 *  Không còn cắt sang "video": máy GIỮ NGUYÊN góc panicCam đang quay lúc bấm (HERO = ảnh chụp góc đó, toạ độ tương đối so với người chơi).
 *  0  → 0.25s  tay giật dây, nắp ba lô bật (máy vẫn y góc cũ)
 *  A · h 0→2.4  dù bung ngay trong khung; máy lùi ra + thu hẹp ống kính dần để lọt cả người lẫn tán dù; máy "trễ" nhịp rơi → cảm giác lực giật
 *  B · h 0.8→5.6 orbit ~175° quanh nhân vật + dù: từ NGƯỢC SÁNG sang THUẬN SÁNG (mặt trời được đặt theo góc bắt đầu), máy cẩu dần lên cao
 *  C · h 3.6→7.5 kéo xa, nhìn xuống cả đảo; vignette + nhoè + tối dần = nhân vật ngất
 * h = đồng hồ của cú máy (0 = lúc dù bung), được co giãn nhẹ (HERO.K ≤ 1) để cú máy luôn kết thúc đúng cuối phân cảnh dù bấm sớm hay muộn.
 * Ánh sáng 3 điểm: KEY = đèn điểm xanh lạnh cạnh máy · RIM/BACK = mặt trời thấp ấm đặt phía sau chủ thể · FILL = hemisphere. */
const DEPLOY_LAG = 0.25;   // giây từ lúc bấm E tới lúc dù bung
const FOG_H = { hi: 650, lo: 70, e: 2.3, col: 0x6b7886, tint: 0.55 };   // sương mù theo độ cao khi nhảy dù: hi = độ cao sương đặc nhất (m) · lo = dưới mức này sương tan hết · e = độ đặc (2.3 ≈ che 90% mặt đất bên dưới; tăng = đặc hơn, 4.6 ≈ 99%) · col/tint = màu sương
let SUN_AZ = 2.2, SUN_EL = 0.24;   // hướng mặt trời (phương vị trên mặt phẳng xz, độ cao); phương vị được đặt lại theo góc camera lúc bấm E
const SUNDIR = new THREE.Vector3();
function setSun(az: number, el: number) { SUN_AZ = az; SUN_EL = el; SUNDIR.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)); }
function setSunEl(el: number) { setSun(SUN_AZ, el); }
setSun(SUN_AZ, SUN_EL);
/** Góc camera panicCam ghi lại mỗi khung (TƯƠNG ĐỐI so với người chơi): vị trí máy, điểm ngắm, fov, độ rung. */
const PANIC = { px: 4.6, py: -3.2, pz: 2.6, tx: 0.6, ty: 0, tz: 0, fov: 58, sh: 0.05, k: 0 };
const HERO = { az0: 0, el0: 0, d0: 7, ox: 0, oy: 0, oz: 0, fov0: 55, sh0: 0.05, k0: 0, lag0: 0, K: 1 };
/** Cú máy hết hiệu lực bung dù ở u này (cuối phân cảnh − chút) → tính hệ số co giãn thời gian K. */
function heroInit(u: number) {
  const P = PANIC, dx = P.px - P.tx, dy = P.py - P.ty, dz = P.pz - P.tz, hd = Math.hypot(dx, dz);
  HERO.az0 = Math.atan2(dz, dx); HERO.el0 = Math.atan2(dy, hd); HERO.d0 = Math.hypot(hd, dy);
  HERO.ox = P.tx; HERO.oy = P.ty; HERO.oz = P.tz; HERO.fov0 = P.fov; HERO.sh0 = P.sh; HERO.k0 = P.k;
  HERO.K = Math.min(1, 7.5 / Math.max(3, BEAT_MIN[3] - EXT - 0.06 - (DIVE.uo ?? DEP)));
  const ct = 26 + EXT + u; HERO.lag0 = lagAvg(ct) - stateOf(0, ct, GL[0], groundAt).wy;
  setSun(HERO.az0 - Math.PI + 0.5, SUN_EL);   // máy bắt đầu ở phía đối diện mặt trời (ngược sáng)
}
/** Đồng hồ cú máy: < 0 trước lúc dù bung, 0 = lúc bung, sau đó chạy ×K. */
const heroH = (u: number) => { const ou = u - (DIVE.uo ?? DEP); return ou < 0 ? ou : ou * HERO.K; };
/** Chưa bung dù thật (kể cả 0.25s sau khi bấm E): nhân vật vẫn đang mò dây giật. */
const preOpen = () => !DIVE.ok || (DIVE.uo !== null && S.t - EXT < DIVE.uo);
const lagAvg = (c: number) => { let a = 0; for (let k = 0; k < 7; k++) a += stateOf(0, c - 0.8 * k / 6, GL[0], groundAt).wy; return a / 7; };   // độ cao người chơi lấy trung bình 0.8s gần nhất → máy "trễ" khi vận tốc đổi đột ngột
const H_FLARE = { k: 0, x: 0, y: 0, d: 0 };   // lens flare: độ sáng · vị trí mặt trời trên màn hình (px) · độ lệch khỏi tâm
function heroCam(t: number, ct: number, w: { x: number; y: number; z: number }) {
  const u = t - EXT, ou = u - (DIVE.uo ?? DEP), hh = Math.max(0, heroH(u)), pk = ou > 0 ? Math.exp(-ou * 4) : 0, clk = S.clock;
  const lag = ((lagAvg(ct) - w.y) - HERO.lag0) * (ou > 0 ? Math.exp(-1.3 * ou) : 1);   // < 0 sau khi dù bung: máy tụt xuống so với người → người "bật" lên trong khung rồi lắng lại
  const orb = smooth(0.8, 5.6, hh), pull = smooth(3.6, 8.1, hh), rv = smooth(0.1, 2.4, hh), sT = smooth(0, 1.6, hh), hand = smooth(0, 0.8, hh);
  const az = HERO.az0 + 2.5 * orb;   // orbit ~143° (chậm, mượt hơn trước ~178°)
  const el = lerp(lerp(HERO.el0, -0.2, smooth(0, 1.8, hh)), 0.26, smooth(1.6, 6.0, hh)) + 0.12 * pull;   // hạ thấp, ngước nhìn tán dù đè lên nền mây bão (góc anh hùng) rồi cẩu dần lên cao
  const dist = lerp(HERO.d0, 20, rv) - 3 * smooth(1.8, 4.6, hh) + 13 * pull;   // gần hơn để người + dù đầy khung, đẩy vào nhẹ giữa cú máy rồi kéo xa toàn cảnh cuối   // lùi ra để cả người lẫn tán dù (rộng ~11m, cao ~6m trên đầu) lọt trọn khung
  const fov = lerp(HERO.fov0, 40, rv) + 6 * pk;   // + nhấp fov lúc dù bung (punch-in/out)
  T0.set(w.x + lerp(HERO.ox, 0, sT), w.y + lerp(HERO.oy, 3.4, sT) + lag, w.z + lerp(HERO.oz, 0, sT));   // điểm ngắm: từ đúng chỗ cũ → tâm cụm người + dù
  const ce = Math.cos(el) * dist;
  P0.set(T0.x + Math.cos(az) * ce, T0.y + Math.sin(el) * dist, T0.z + Math.sin(az) * ce);
  P0.x += hand * (0.07 * Math.sin(clk * 1.9) + 0.04 * Math.sin(clk * 3.7 + 1)); P0.y += hand * (0.06 * Math.sin(clk * 1.3 + 2) + 0.03 * Math.sin(clk * 4.1)); P0.z += hand * (0.07 * Math.sin(clk * 1.6 + 4));   // rung tay nhẹ (handheld)
  P0.y = Math.max(P0.y, groundAt(P0.x, P0.z) + 3);
  setFov(fov); look(P0, T0, lerp(HERO.sh0, 0.012, hand) + 0.3 * pk);
  const rollP = 0.1 * Math.sin(clk * 2.1) + 0.05 * HERO.k0 * Math.sin(clk * 9), rollH = 0.04 * Math.sin(hh * 0.8 + 0.5) + 0.07 * pk * Math.sin(ou * 9);
  camera.rotateZ(lerp(rollP, rollH, hand));   // nghiêng khung (dutch) liền mạch từ panicCam + giật lúc bung
  // ── ánh sáng ──
  const C = P1.set(w.x, w.y + 3.2, w.z), fadeIn = smooth(0, 0.8, S.clock - DIVE.press);
  sun.position.copy(C).addScaledVector(SUNDIR, 70); sun.target.position.copy(C); sun.target.updateMatrixWorld();   // rim/back light
  cineLight.color.setHex(0xbcd4ff); cineLight.distance = 90;                                                       // key light mềm, lệch trái-trên so với máy
  cineLight.position.copy(V.set(-0.55, 0.4, 0.1).multiplyScalar(dist * 0.45).applyQuaternion(camera.quaternion).add(camera.position));
  cineLight.intensity = dist * dist * 1.15 * (0.9 + 0.1 * smooth(0, 1.4, hh)) * (1 - 0.6 * smooth(4.8, 7.0, hh)) * fadeIn;   // E ≈ hằng số theo khoảng cách; sáng dần từ lúc bấm (không bật đột ngột)
  sunOrb.position.copy(camera.position).addScaledVector(SUNDIR, 330);
  // ── lens flare: chiếu hướng mặt trời lên màn hình ──
  const fw = camera.getWorldDirection(T1), dp = fw.dot(SUNDIR);
  const sp = V.copy(camera.position).addScaledVector(SUNDIR, 300).project(camera), W = innerWidth, H = innerHeight;
  H_FLARE.x = (sp.x * 0.5 + 0.5) * W; H_FLARE.y = (-sp.y * 0.5 + 0.5) * H; H_FLARE.d = Math.hypot(sp.x, sp.y);
  H_FLARE.k = 0.1 * smooth(0.05, 0.55, dp) * smooth(0, 1.6, hh) * (1 - smooth(3.4, 5.2, hh)) * (1 - 0.35 * smooth(0.6, 1.6, H_FLARE.d));
}

/** Cảnh chờ bấm E: máy đứng NGOÀI, ba góc cắt gắt theo nhịp hoảng loạn — (A) từ dưới-trước nhìn lên khuôn mặt hoảng hốt · (B) từ trên-sau thấy ba lô + tay đang với ra sau · (C) áp sát tay mò dây giật, rung mạnh dần. */
function panicCam(t: number, w: { x: number; y: number; z: number }) {
  const u = t - EXT, k = smooth(-ALERT_LEAD, DEP, u), clk = S.clock;
  let fov: number;
  if (u < -0.5) { const s = lerp(1, 0.8, smooth(-ALERT_LEAD, -0.5, u)); P0.set(w.x + 4.6 * s, w.y - 3.2 * s, w.z + 2.6 * s); T0.set(w.x + 0.6, w.y, w.z); fov = 58; }
  else if (u < 1.0) { const s = lerp(1, 0.85, smooth(-0.5, 1.0, u)); P0.set(w.x - 3.8 * s, w.y + 4.0 * s, w.z + 4.4 * s); T0.set(w.x, w.y + 0.1, w.z); fov = 50; }
  else { const s = lerp(1, 0.8, smooth(1.0, 2.4, u)); P0.set(w.x - 3.4 * s, w.y + 4.0 * s, w.z + 4.3 * s); T0.set(w.x - 0.2, w.y + 0.1, w.z); fov = lerp(46, 40, smooth(1.0, 2.4, u)); }
  { const d = T1.copy(T0).sub(P0); V.set(-d.z, 0, d.x).normalize(); T0.addScaledVector(V, 1.5); P0.addScaledVector(V, 1.5 * 0.15); }   // dịch khung: nhân vật lệch sang trái, nhường giữa màn hình cho bảng ĐỘ CAO + nút E
  PANIC.px = P0.x - w.x; PANIC.py = P0.y - w.y; PANIC.pz = P0.z - w.z; PANIC.tx = T0.x - w.x; PANIC.ty = T0.y - w.y; PANIC.tz = T0.z - w.z; PANIC.fov = fov; PANIC.sh = 0.04 + 0.16 * k; PANIC.k = k;   // v29: ghi lại góc này để cú máy bung dù tiếp nối đúng từ đây
  setFov(fov); look(P0, T0, 0.04 + 0.16 * k); camera.rotateZ(0.1 * Math.sin(clk * 2.1) + 0.05 * k * Math.sin(clk * 9));
}

function camera3d(b: number, t: number, ct: number, win: { x: number; y: number; z: number }[]) {
  WHIP = 0;
  CEN.set(0, 0, 0); for (const w of win) CEN.add(V.set(w.x, w.y, w.z)); CEN.multiplyScalar(1 / N);
  const c = S.clock;
  if (b === 0) { cabinCam(t, ct); return; }   // PHÂN CẢNH 1 · trong khoang: master shot + cận cảnh từng người
  if (b === 1) { // PHÂN CẢNH 2 · (0–2.4s) trong khoang nhìn hàng lính dồn ra cửa hông đang trượt mở → CẮT RA NGOÀI: (2.4–6.4s) toàn cảnh Black Hawk từ phải-trước lia dần ra bên hông, thấy từng người bước ra cửa nhảy → (6.4–9.2s) từ trên cao phía sau nhìn cả đội lao xuống → (9.2s+) lao theo người nhảy cuối
    const CUT1 = [2.4, 6.4, 9.2]; let lc1 = 0; for (const x of CUT1) if (t >= x) lc1 = x; WHIP = lc1 > 0 ? 0.9 * Math.exp(-(t - lc1) * 18) : 0;
    const w6 = win[6]; LZ = DZ - 1.1;
    if (t < 2.4) { const k = t / 2.4; setFov(62); Wv(ct, -1.3, 1.35, lerp(-3.4, -2.4, k), P0); Wv(ct, 1.4, 1.2, DZ + 0.4, T0); look(P0, T0, 0.012); return; }
    const C = Wv(ct, 0, 1.5, 1.0, P1);
    if (t < 6.4) { const k = smooth(2.4, 6.4, t), a = lerp(0.5, 1.55, k), R = lerp(36, 29, k); setFov(46); look(P0.set(C.x + Math.cos(a) * R, C.y + lerp(3, 1, k), C.z + Math.sin(a) * R), T0.set(C.x - 0.5, C.y + 0.5, C.z), 0.015); return; }
    if (t < 9.2) { const k = smooth(6.4, 9.2, t); setFov(52); look(P0.set(C.x - 24 + 6 * k, C.y + 13 - 3 * k, C.z + lerp(20, 26, k)), T0.set(lerp(C.x - 8, CEN.x, 0.6), lerp(C.y - 5, CEN.y, 0.6), lerp(C.z, CEN.z, 0.6)), 0.03); return; }
    setFov(58); look(P0.set(w6.x + 4.5, w6.y + 1.6, w6.z + 2.2), T0.set(w6.x, w6.y + 0.9, w6.z), 0.05); return;
  }
  if (b === 2) { // PHÂN CẢNH 3 · toàn cảnh đội hình bị xé lẻ → POV xoay 360° → áp sát người bị sét hất văng
    const sh = 0.05 + 0.15 * storm(ct);
    if (t < 5) { setFov(58); const a = -2.2 + 0.08 * t; P0.set(CEN.x + Math.cos(a) * 70, CEN.y + 10 + Math.sin(t) * 4, CEN.z + Math.sin(a) * 70); look(P0, CEN, sh); }
    else if (t < 11) {
      const w0 = win[0], a = (t - 5) * 4.2, p = -0.6 + 0.35 * Math.sin(t * 3.1), cp = Math.cos(p); setFov(lerp(75, 85, smooth(5, 8, t)));
      P0.set(w0.x, w0.y + 0.8, w0.z); T0.set(P0.x + Math.cos(a) * cp * 10, P0.y + Math.sin(p) * 10, P0.z + Math.sin(a) * cp * 10);
      look(P0, T0, 0.35); camera.rotateZ((t - 5) * 2.6);
    } else { setFov(64); const w2 = win[2]; P0.set(w2.x - 8, w2.y + 2, w2.z + 7); T0.set(w2.x, w2.y, w2.z); look(P0, T0, 0.3 + 0.5 * smooth(11.7, 12.1, t) * (1 - smooth(12.1, 13.5, t))); }
    return;
  }
  if (b === 3 && DIVE.fail) { failCam(t, win); return; }
  if (b === 3 && DIVE.armed && !DIVE.ok && !DIVE.fail) { panicCam(t, win[0]); return; }   // chờ bấm E: máy ngoài, nhân vật hoảng hốt
  if (b === 3 && DIVE.ok) { heroCam(t, ct, win[0]); return; }   // đã bấm E: máy ngoài điện ảnh (xem heroCam)
  if (b === 3) { // PHÂN CẢNH 4 · POV người chơi: nhìn xuống đồng hồ cảnh báo → giật ngược lên theo lực dù bung → mờ dần, đầu gục, tối sầm
    // t chạy 0 → EXT: rơi tự do, camera nhìn xuống đất từ trên cao (mặt đất to dần) · u = t - EXT: đồng hồ báo đỏ → dù bung (u ≈ 2.4) → ngất
    const w0 = win[0], u = t - EXT, pre = smooth(0, EXT, t), kUp = smooth(2.4, 2.75, u), droop = smooth(3.6, 7, u);
    P0.set(w0.x, w0.y + 1.6, w0.z); let fovF = lerp(lerp(lerp(62, 70, pre), 86, smooth(0, 2.4, u)), 58, kUp);
    T0.set(P0.x + 1, P0.y - 8, P0.z + 2); T1.set(P0.x + 0.4, P0.y + 6, P0.z + 0.3); T0.lerp(T1, kUp); T0.y -= droop * 2;
    let shake = u < 2.4 ? 0.05 + 0.07 * pre : 0.5 * Math.exp(-(u - 2.4) * 3) + 0.01, roll = 0, wmax = 0;
    if (t < EXT + 0.3) for (let k = 0; k < SHOTS.length; k++) {   // lia tới 3–6 người được chọn ngẫu nhiên (SHOTS) lúc họ bung dù, rồi về lại góc người chơi
      const i = SHOTS[k], td = T_DEP(i), wk = smooth(td - SH_A, td - SH_A + 0.22, t) * (1 - smooth(td + SH_B, td + SH_B + 0.22, t));
      if (wk <= 0.001) continue;
      const f = shotOf(k, Math.min(1, Math.max(0, (t - td + SH_A) / (SH_A + SH_B))), t - td, win[i], i, P1, T1);
      P0.lerp(P1, wk); T0.lerp(T1, wk); fovF = lerp(fovF, f, wk); wmax = Math.max(wmax, wk);
      const wh = 4 * wk * (1 - wk); if (wh > WHIP) { WHIP = wh; roll = (k % 2 ? 1 : -1) * 0.22 * wh; }
    }
    setFov(fovF); look(P0, T0, shake * (1 - wmax) + 0.03 * wmax); camera.rotateZ(roll + droop * 0.5 * Math.sin(u * 0.6 + 1)); return;
  }
  // PHÂN CẢNH 5 · máy tĩnh sát mặt bùn khi nhân vật rơi xuống → crane xuyên tán rừng, vút lên nhìn toàn cảnh hòn đảo cô lập
  const L0 = LAND[0], aC = L0.a + 0.6, cx0 = L0.x + Math.cos(aC) * 3.2, cz0 = L0.z + Math.sin(aC) * 3.2, w0 = win[0];
  setFov(t < 5.2 ? 58 : 60);
  if (t < 5.2) { P0.set(cx0, GL[0] + 0.28, cz0); T0.set(L0.x, Math.max(GL[0] + 0.5, w0.y + 1.0), L0.z); look(P0, T0, 0); return; }
  const k = smooth(5.2, 11.3, t), ang = aC + 0.9 * k;
  look(P0.set(lerp(cx0, Math.cos(ang) * 122, k), lerp(GL[0] + 0.28, 96, k), lerp(cz0, Math.sin(ang) * 122, k)), T0.set(lerp(L0.x, 0, k), lerp(GL[0] + 0.4, CAMP_Y + 6, k), lerp(L0.z, 0, k)), 0);
}

/* ───────────── cập nhật mỗi frame ───────────── */
export function cineUpdate(dt: number) {
  if (!CINE.active) return;
  const b = Math.max(0, S.beat);
  S.clock += dt; S.cut = Math.max(0, S.cut - dt * 2.2); const dF = S.t - EXT - DEP, slow = b === 3 && DIVE.fail && DIVE.tc >= 0 && dF >= DIVE.tc && dF < DIVE.tc + 0.5 ? 0.3 : 1;   // quay chậm nửa giây ngay lúc đập đất
  S.t = Math.min(S.t + dt * slow, b === 3 && DIVE.fail ? 999 : BEAT_MIN[b] - 0.001);   // hết thời lượng phân cảnh thì giữ nguyên khung cuối
  const t = S.t, ct = b === 0 ? -CAB + t : b === 1 ? t : b === 2 ? 10 + t : b === 3 ? 26 + t : 36 + EXT + t;
  if (b === 3) {   // ĐOẠN BẤM E: cảnh báo bật ALERT_LEAD giây trước hạn chót; quá hạn mà chưa bấm → không bung dù, rơi chết
    const du = t - EXT;
    const was = DIVE.armed;
    if (!DIVE.ok && !DIVE.fail) DIVE.armed = du >= -ALERT_LEAD;
    if (DIVE.armed && !was) S.cut = 0.6;   // cảnh báo bật: cắt sang máy ngoài (panicCam)
    if (DIVE.armed && !DIVE.ok && !DIVE.fail && du >= DEP) { DIVE.fail = true; DIVE.armed = false; DIVE.tc = -1; DIVE.hit = false; S.cut = 1; voiceStop(); cineSfx.whoosh(); cineSfx.scream(14); SCREAM = true; }   // không bấm: nhân vật HÉT suốt quãng rơi cho tới lúc chạm đất
    if (DIVE.ok && du >= DEP) DIVE.armed = false;
  } else DIVE.armed = false;
  const win: { x: number; y: number; z: number }[] = [];
  for (let i = 0; i < N; i++) { poseSoldier(i, ct, 0); const w = stateOf(i, ct, GL[i], groundAt); win.push({ x: w.wx, y: w.wy, z: w.wz }); }
  const pa = planeAt(Math.min(ct, 60));
  plane.visible = b <= 3; plane.position.set(pa.x, pa.y, pa.z); const dOpen = b <= 0 ? 0 : b === 1 ? smooth(0.2, 1.6, t) : 1; for (const d of doors) d.position.z = 2.5 + 4.2 * dOpen;   // cửa trượt hai bên hông mở dần
  rotorMain.rotation.y += dt * 24; rotorTail.rotation.x += dt * 45;
  const green = ct >= 0, blink = Math.max(0, Math.sin(S.clock * 4.5)) ** 2;
  if (green) lampMat.color.setHex(0x20ff40); else lampMat.color.setHex(mixHex(0x401010, 0xff2a2a, blink));
  tipR.color.setHex(Math.sin(S.clock * 6) > 0 ? 0xff2020 : 0x300808); tipG.color.setHex(Math.sin(S.clock * 6 + 2) > 0 ? 0x20ff40 : 0x083010);
  { const w = toWorld(ct, -0.5, 2.2, LZ + 1.1); cineLight.position.set(w.x, w.y, w.z); cineLight.color.setHex(green ? 0x35ff70 : 0xff2a1a);   // đèn đỏ báo động hắt nửa khuôn mặt · đèn xanh khi cửa mở
    cineLight.intensity = b === 0 || (b === 1 && t < 9) ? (green ? 4.5 : 7 * (0.3 + 0.7 * blink)) : 0; }

  // ánh sáng + bầu trời + bão
  let L = NIGHT, rainK = 0, fade = 0, lid = 0, blur = 0, flash = 0, vig = 0;
  const hero = b === 3 && DIVE.ok && !DIVE.fail, hu = t - EXT, hh = hero ? Math.max(0, heroH(hu)) : 0; CINE.hero = hero;
  if (b === 0) { L = INTERIOR; lid = 0.085 * smooth(0, 0.8, t); vig = shotAt(t) ? 0.5 : 0.28; }   // khoang: tối, dải đen điện ảnh, viền tối góc hình
  else if (b === 1) L = mixLook(INTERIOR, NIGHT, smooth(2.0, 3.0, t));   // 0–2.4s còn trong khoang, từ 2.4s máy quay ra ngoài quay toàn cảnh trực thăng
  else if (b === 2) { L = mixLook(NIGHT, STORM, smooth(0, 3, t)); rainK = smooth(1, 4, t); }
  else if (hero) {
    // v31: dù bung VẪN giữa bão — mưa xiên giữ nguyên tới lúc tối dần, KHÔNG chuyển hoàng hôn, KHÔNG dải đen (letterbox) làm bóp khung hình.
    // Ánh sáng "bão điện ảnh": trời giữ nguyên xám thép, thêm một nguồn sáng viền (rim) lạnh bạc từ sau lưng chủ thể để tán dù + giọt mưa ánh lên giữa nền tối.
    const rim = smooth(0, 1.2, hh);
    L = { ...STORM, sun: STORM.sun + 1.5 * rim, sunC: mixHex(STORM.sunC, 0xcfe0ff, rim), hemi: STORM.hemi * (1 + 0.25 * rim), hemiC: mixHex(STORM.hemiC, 0xb4c8f0, 0.5 * rim) };
    rainK = 1; lid = 0; blur = 12 * smooth(4.2, 7.0, hh); vig = Math.max(0.3 * smooth(0, 0.7, S.clock - DIVE.press), smooth(3.2, 6.2, hh)); fade = smooth(6.2, 7.5, hh); }   // bão giữ nguyên · khung hình đầy đủ · ngất dần ở cuối
  else if (b === 3) { const u = t - EXT, ue = DIVE.fail ? Math.min(u, DEP - 0.01) : u; L = mixLook(STORM, GREY, smooth(5.5, 8.5, ue)); rainK = 1 - smooth(6.6, 8.5, ue);   // bão giữ suốt lúc dù mở, chỉ dịu ở cuối blur = 14 * smooth(3.0, 7.0, ue); vig = smooth(3.4, 7.2, ue); fade = smooth(7.3, 8.5, ue);
    if (DIVE.fail && DIVE.tc >= 0) { const sc = u - DEP - DIVE.tc, sr = u - DEP - DIVE.tr; rainK = 1; blur = 5 * smooth(0, 0.6, sc); vig = 0.35 + 0.4 * smooth(0, 1.2, sc); fade = smooth(0.4, 1.6, sr); } }
  else { L = mixLook(FOREST_LOW, FOREST_HIGH, smooth(5, 11.3, t)); fade = Math.max(1 - smooth(1.9, 2.4, t), smooth(11.3, 12, t)); }
  for (const te of flashAt[b] ?? []) if (t >= te) flash += Math.exp(-(t - te) * 12);
  if (hero && DIVE.uo !== null && hu > DIVE.uo) flash += 0.5 * Math.exp(-(hu - DIVE.uo) * 10);   // chớp trắng ngắn lúc dù nổ bung
  if (b === 3 && DIVE.fail) { flash = Math.max(flash, IMPF); IMPF *= Math.exp(-dt * 6); }   // đập đất: chớp trắng
  flash = Math.min(1, flash);
  let wf = 0; if (b === 0) for (const te of WFLASH) if (t >= te) wf += Math.exp(-(t - te) * 7);   // sét xa ngoài cửa sổ: kính chớp sáng, khoang sáng loé
  wf = Math.min(1, wf); paneMat.color.setHex(mixHex(PANE_DARK, PANE_FLASH, wf));
  { const fl = 1 - 0.2 * Math.max(0, Math.sin(S.clock * 23) * Math.sin(S.clock * 7.3)); cabLampMat.color.setHex(mixHex(0xb0a080, 0xfff4d8, fl)); cabPoolMat.opacity = (0.32 + 0.2 * (1 - LOOK_DAY)) * fl * (1 + 0.5 * wf); }   // đèn khoang chập chờn nhẹ, chớp sáng thêm khi có sét
  const u = (sky.material as THREE.ShaderMaterial).uniforms, fog = scene.fog as THREE.FogExp2;
  u.top.value.setHex(L.top); u.mid.value.setHex(L.mid); u.hor.value.setHex(L.hor); (scene.background as THREE.Color).setHex(L.hor); fog.color.setHex(L.fog); fog.density = L.fogD; u.fogCol.value.setHex(L.fog);
  if (b === 3) {   // v30: SƯƠNG MÙ DÀY THEO ĐỘ CAO — trên cao che gần kín đảo (chỉ thấy loáng thoáng), càng rơi sâu sương càng tan, tới ~FOG_H.lo m thì trong trở lại như cũ
    const h = Math.max(0, win[0].y - GL[0]), s = smooth(FOG_H.lo, FOG_H.hi, h);   // h = độ cao người chơi so với mặt đất chỗ hạ cánh (không phụ thuộc máy quay lắc)
    const kd = h > 1 ? Math.sqrt(FOG_H.e * s) / h : 0;   // FogExp2: độ che = 1 - exp(-(k·d)²); chọn k sao cho mặt đất ngay bên dưới (d ≈ h) bị che ~ 1 - exp(-FOG_H.e·s) → 90% lúc mới nhảy, giảm dần theo s
    fog.density = Math.max(Math.min(L.fogD, 0.0013), kd);
    fog.color.setHex(mixHex(L.fog, FOG_H.col, FOG_H.tint * s)); u.fogCol.value.copy(fog.color);   // sương hơi xám xanh nhạt hơn nền bão ở trên cao
  }
  { const farW = b >= 2 ? 6000 : 1500; if (camera.far !== farW) { camera.far = farW; camera.updateProjectionMatrix(); } }   // tầm nhìn xa để thấy biển tới tận chân trời
  hemi.groundColor.setHex(hero ? mixHex(env.hg, 0x6a4632, smooth(0, 0.8, S.clock - DIVE.press)) : env.hg); hemi.color.setHex(L.hemiC); hemi.intensity = L.hemi + 4 * flash + (b === 0 ? (shotAt(t) ? 0.55 : 1.5) + 0.5 * wf : 0); sun.color.setHex(L.sunC); sun.intensity = L.sun; torch.intensity = b >= 4 ? env.torchI * smooth(0, 1, L.hemi) : 0;
  cloudMat.color.setHex(L.cloud); u.cloudCol.value.setHex(L.cloud); u.uSunI.value = 0; starMat.opacity = L.stars; stars.visible = L.stars > 0.01; sunOrb.visible = L.orb > 0.5; if (sunOrb.visible) (sunOrb.material as THREE.MeshBasicMaterial).color.setHex(ORB_C); clouds.position.x = -6 * ct * (b <= 3 ? 1 : 0);
  clouds.visible = b <= 3;

  if (SCREAM && b === 3 && DIVE.fail && DIVE.tc >= 0 && t - EXT - DEP >= DIVE.tc - 0.02) { SCREAM = false; cineSfx.screamStop(); }   // đập đất → tiếng hét tắt ngấm
  if (b === 3 && DIVE.fail && DIVE.tc >= 0) failFx(dt, t - EXT - DEP, win[0]);
  if (DIVE.fail) updateFx(dt, S.clock);
  TREM *= Math.exp(-dt * 3.2);
  camera3d(b, t, ct, win);
  if (b === 0) { // đèn "key" bám theo máy quay, màu theo cảm xúc từng người; ghost phản chiếu; thẻ tên
    const sd = shotAt(t), K = sd ? KEY[sd.id] : null;
    if (K) { cineLight.color.setHex(K[0]); cineLight.position.copy(V.set(0.3, 0.42, 0.1).applyQuaternion(camera.quaternion).add(camera.position)); cineLight.intensity = K[1] * (sd!.id === 6 || sd!.id === 1 ? 0.8 + 0.2 * blink : 1); }
    const gq = shotAt(t)?.id === 0 ? (t - SA(0) - 1.4) / 1.2 : -1; ghost.visible = gq >= 0 && gq <= 1;
    if (ghost.visible) { ghost.position.z = GHOST_Z + lerp(0.3, -0.3, gq); ghostMat.opacity = 0.6 * Math.sin(Math.PI * gq) ** 0.8; }
    if (ovTag) { const id = sd ? sd.id : -1; if (id !== tagId) { tagId = id; ovTag.textContent = id >= 0 ? CALLSIGNS[id].toUpperCase() : ""; } ovTag.style.opacity = sd ? String(smooth(0.2, 0.5, t - sd.a) * (1 - smooth(sd.e - sd.a - 0.35, sd.e - sd.a - 0.05, t - sd.a))) : "0"; }
  } else { ghost.visible = false; if (ovTag) ovTag.style.opacity = "0"; }
  sky.position.copy(camera.position); stars.position.copy(camera.position);
  { const ln = updateBolt(b, t);   // tia sét nhìn thấy được + mây / bầu trời / sương sáng bừng theo cú chớp
    if (ln > 0.01) { const k = Math.min(1, ln * 0.8);
      cloudMat.color.lerp(LN_CLOUD, 0.7 * k); u.cloudCol.value.lerp(LN_CLOUD, 0.7 * k);
      u.mid.value.lerp(LN_SKY, 0.5 * k); u.hor.value.lerp(LN_SKY, 0.6 * k); (scene.background as THREE.Color).lerp(LN_SKY, 0.6 * k);
      fog.color.lerp(LN_SKY, 0.5 * k); u.fogCol.value.lerp(LN_SKY, 0.5 * k); } }

  // mưa xiên theo gió
  rain.visible = rainK > 0.01; rainMat.opacity = 0.5 * rainK;
  if (rain.visible) {
    const wind = 28 * rainK;
    for (let i = 0; i < RN; i++) {
      let x = rp[i * 3] + wind * dt * 0.6, y = rp[i * 3 + 1] - 55 * dt, z = rp[i * 3 + 2];
      if (y < -12) y += 35; if (x > 25) x -= 50;
      rp[i * 3] = x; rp[i * 3 + 1] = y;
      const hx = camera.position.x + x, hy = camera.position.y + y, hz = camera.position.z + z;
      rpos.set([hx, hy, hz, hx - wind * 0.02, hy + 1.1, hz], i * 6);
    }
    (rain.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  // lớp phủ DOM: chớp sét, tối dần, nhoè + vignette (ngất), đồng hồ độ cao, tia nắng xuyên lá
  if (ovFade) ovFade.style.opacity = String(Math.max(fade, S.cut));
  if (ovFlash) ovFlash.style.opacity = String(0.6 * flash);
  if (ovLidT && ovLidB) { ovLidT.style.height = ovLidB.style.height = lid * 50 + "%"; }
  if (ovBlur) { const bb = Math.max(blur, 7 * WHIP), f = bb > 0.05 ? `blur(${bb.toFixed(1)}px)` : "none"; ovBlur.style.backdropFilter = f; (ovBlur.style as any).webkitBackdropFilter = f; }
  if (ovVig) ovVig.style.opacity = String(vig);
  if (ovGrade) ovGrade.style.opacity = hero ? String(smooth(0, 0.8, S.clock - DIVE.press)) : "0";                       // chỉnh màu teal-cam + hạt phim
  if (ovDof) ovDof.style.opacity = hero ? String(smooth(0, 0.8, S.clock - DIVE.press) * (1 - 0.6 * smooth(5.6, 7.0, hh))) : "0";   // rìa khung nhoè nhẹ (giả độ sâu trường ảnh)
  if (ovFlare) { // lens flare: quầng sáng + vệt anamorphic ngang + 3 vòng ma dọc đường nối mặt trời → tâm màn hình
    const k = hero ? H_FLARE.k : 0; ovFlare.style.opacity = k > 0.01 ? String(k) : "0";
    if (k > 0.01) { const cx = innerWidth / 2, cy = innerHeight / 2, ch = ovFlare.children, dx = H_FLARE.x - cx, dy = H_FLARE.y - cy, ps = [1, 1, -0.22, -0.5, -0.85];
      for (let q = 0; q < ch.length; q++) { const e = ch[q] as HTMLElement, f = ps[q] ?? 1; e.style.left = (q < 2 ? H_FLARE.x : cx + dx * f) + "px"; e.style.top = (q < 2 ? H_FLARE.y : cy + dy * f) + "px"; } } }
  if (ovAlt) {   // đồng hồ độ cao: XANH khi camera đã về người chơi đang rơi tự do → ĐỎ nhấp nháy (cảnh báo, bấm E) khi tới độ cao nguy hiểm
    const live = b === 3 && !DIVE.fail && !DIVE.ok, warn = live && t >= EXT - ALERT_LEAD - 0.1 && t < EXT + 2.45, green = live && !warn && t >= shotsEnd();
    ovAlt.classList.toggle("ok", green);
    ovAlt.style.opacity = warn ? String(0.6 + 0.4 * Math.sin(S.clock * 14)) : green ? String(smooth(shotsEnd(), shotsEnd() + 0.4, t)) : "0";
    if ((warn || green) && ovAltV) { ovAltV.textContent = String(Math.max(0, Math.round(win[0].y - GL[0]))); const h = ovAlt.firstElementChild; if (h) h.textContent = t_(green ? "cine.altOk" : "cine.alt"); }
  }
  if (ovKey) {   // nút E nhấp nháy vàng + thanh đếm ngược; bấm xong hiện xác nhận "ĐÃ BUNG DÙ"
    const show = b === 3 && DIVE.armed && !DIVE.ok, confirm = b === 3 && DIVE.ok && S.clock - DIVE.press < 1.1;
    ovKey.style.opacity = show || confirm ? "1" : "0"; ovKey.classList.toggle("ok", DIVE.ok); ovKey.style.pointerEvents = show ? "auto" : "none";
    if (ovKeyBar && show) ovKeyBar.style.width = (Math.max(0, Math.min(1, (EXT + DEP - t) / (ALERT_LEAD + DEP))) * 100).toFixed(1) + "%";
  }
  if (ovDead) ovDead.classList.toggle("on", b === 3 && DIVE.fail && DIVE.tr >= 0 && t - EXT - DEP - DIVE.tr > 1.8);
  if (ovStatic) ovStatic.style.opacity = String(VO.glitch ? 0.12 + 0.3 * Math.random() : 0);
  if (ovRays) ovRays.style.opacity = String(b === 4 ? 0.55 * smooth(2.6, 4, t) * (1 - smooth(5.4, 8, t)) : 0);

  // nền âm thanh: động cơ ù ù (muffled) → gió rít khi ramp mở → bão → ù đặc như chìm dưới nước → rừng tĩnh lặng
  if (b === 0 || b === 1) cineSfx.ambSet(0, 170, 0, 1500);   // trong khoang + lúc mở cửa: KHÔNG gió/mưa, chỉ có tiếng trực thăng (heliSfx)
  else if (b === 2) { const rain = smooth(0.5, 3.5, t); cineSfx.ambSet(0.45 * rain, 130, (0.4 + 0.3 * flash) * rain, 1400); }   // nhảy hết rồi mới bắt đầu mưa/gió bão, dâng dần
  else if (b === 3) { const u = t - EXT; if (DIVE.fail) { const sc = DIVE.tc >= 0 ? u - DEP - DIVE.tc : -1; cineSfx.ambSet(sc < 0 ? 0.55 : 0, 130, sc < 0 ? 0.7 : 0, 1500); } else if (u < (DIVE.uo ?? 2.4)) cineSfx.ambSet(0.35, 130, 0.3 + 0.2 * smooth(0, EXT, t), 1500); else cineSfx.ambSet(0.35 * (1 - fade), 110, 0.5 * (1 - fade), 1500); }   // dù mở: gió + sấm rền còn nguyên, tắt dần cùng màn hình tối   // gió rít mạnh dần khi rơi gần đất
  else cineSfx.ambSet(0.04 * smooth(2.5, 4, t), 90, 0.02 * smooth(2.5, 4, t), 3200);
  // cánh quạt trực thăng "phạch phạch": trong khoang thì bị bóp nghẹt (thình thịch), cửa trượt mở ra thì tạch sắc + to dần, rồi nhỏ dần khi nhảy ra xa
  if (b === 0) heliSfx.set(0.7, 0);                                                                              // trong khoang: CHỈ nghe trực thăng (bóp nghẹt)
  else if (b === 1) { const o = smooth(0.2, 1.6, t); heliSfx.set(0.7 + 0.3 * o, o); }                            // mở cửa khoang: trực thăng to + sắc hơn
  else if (b === 2) { const away = smooth(0, 4.5, t); heliSfx.set(1 - away, 1, away); }                          // nhảy hết: trực thăng xa dần rồi tắt hẳn
  else heliSfx.set(0, 0);
  const ev = EV[b] ?? []; for (let e = 0; e < ev.length; e++) if (!fired.has(e) && t >= ev[e].t) { fired.add(e); if (t - ev[e].t < 0.7) ev[e].f(); }
  if (b === 3) {   // tiếng vút (chỉ người được quay) + tiếng dù bung (tất cả bot): bắn theo giờ bung của ván này
    const fx = (x: number, f: () => void) => { if (depPrev < x && x <= t && t - x < 0.7) f(); };
    for (const i of DEP_ORDER) { const td = T_DEP(i); if (SHOTS.includes(i)) fx(td - 0.45, () => cineSfx.whoosh()); fx(td, () => cineSfx.pop()); }
    depPrev = t;
  } else depPrev = -1;
}