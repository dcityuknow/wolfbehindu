import { bossRadius } from "../gameplay/awakeState";
import { buildLowPolyHand, frameHand } from "./lowPolyHand";
import { applyGloveSkin } from "./gloveSkin";
import { t } from "../i18n";
import * as THREE from "three";
import { camera, scene, canvasEl } from "./scene";
import { wallMeshes, intersectWalls } from "./map";
import { me } from "./characters";
import { G } from "../state";
import { SQUAD, GUNS, GRENADE } from "../config";
import { defOf, shade, uniformPaint } from "./soldier";
import { viewSleeveGeo } from "./softBody";
import { applyGunSkin } from "./gunskin";
import { skinsFor } from "../profile/apply";
import { buildGun, buildGrenade, setSlide, type GunRig } from "./guns";
import { reloadPose, newRelOut, slideK, e3, cl, nadeThumb, NADE_FP } from "./gunpose";
import { W, MV, HURT, ROLL_T } from "../weaponState";
import { DEATH } from "../ui/deathSeq";
import { PV, tickPlayerView, deathView } from "./hitreact";
import { CINE, TRIB, BOMB } from "./cineState";
import { groundAt, terrainRay, CAMP_Y, pushFromTerrainWalls } from "./island";

/** Camera 2 chế độ: thứ ba (qua vai) · thứ nhất. Quy ước: hướng nhìn = (sin yaw, cos yaw). */
export type ViewMode = "third" | "first";
export const rig = { mode: "third" as ViewMode, yaw: Math.PI, pitch: 0.5, dist: 6, locked: false };
const ORDER: ViewMode[] = ["third", "first"], LABEL: Record<ViewMode, string> = { third: t("view.third"), first: t("view.first") };

export const facing = (_m?: { rot: number }) => rig.yaw;
export function setView(v: ViewMode) {
  rig.mode = v;
  rig.pitch = v === "first" ? 0 : 0.5;
  const b = document.getElementById("bView"); if (b) b.textContent = `📷 ${LABEL[v]} (V)`;
}
export const cycleView = () => setView(ORDER[(ORDER.indexOf(rig.mode) + 1) % ORDER.length]);

export function bindMouse() {
  const S = 0.0023; let drag = false;
  canvasEl.addEventListener("mousedown", () => { drag = true; });
  addEventListener("mouseup", () => { drag = false; });
  canvasEl.addEventListener("click", () => { if (G.phase === "play" && !G.mini && !rig.locked) canvasEl.requestPointerLock?.(); });
  document.addEventListener("pointerlockchange", () => { rig.locked = document.pointerLockElement === canvasEl; });
  addEventListener("mousemove", (e) => {
    if (!(rig.locked || drag) || G.phase !== "play" || G.mini) return;
    const k = W.scoped ? 0.28 : 1; rig.yaw -= e.movementX * S * k; rig.pitch += e.movementY * S * k;
    rig.pitch = Math.max(rig.mode === "first" ? -1.35 : -1.45, Math.min(rig.mode === "first" ? 1.35 : 1.45, rig.pitch));   // góc 3: ngước hẳn lên trời (−) / nhìn thẳng xuống đất (+)
  });
  canvasEl.addEventListener("wheel", (e) => { if (rig.mode === "third") rig.dist = Math.max(2.5, Math.min(9, rig.dist + Math.sign(e.deltaY) * 0.5)); }, { passive: true });
}

// Súng + hai tay hiện trước mặt ở góc nhìn thứ nhất (viewmodel). Mỗi súng một bộ, chỉ hiện súng đang cầm. p = vị trí · s = tỉ lệ · ads = vị trí khi ngắm.
const VM: Record<string, { p: [number, number, number]; s: number; ads: [number, number, number] }> = {
  // Tỉ lệ thật (s = 1) và vị trí tay cầm như viewmodel.js của game tham khảo (tay phải ~ x .14–.22, y -.2, z -.45)
  pistol: { p: [0.22, -0.2, -0.45], s: 1, ads: [0, -0.13, -0.5] },
  rifle: { p: [0.15, -0.22, -0.45], s: 1, ads: [0, -0.17, -0.45] },
  sniper: { p: [0.15, -0.23, -0.45], s: 1, ads: [0, -0.15, -0.194] },   // ads: kính ngắm sau (gốc súng +0.15 cao, +0.026 dài) trùng tâm camera — thấy ống ngắm / thân súng quanh viền kính như game tham khảo
};
const FP_POUCH = new THREE.Vector3(0.3, -0.4, -0.35);   // túi băng đạn (toạ độ súng, súng đã xoay 180° nên +x = bên trái màn hình, -z = về phía người chơi)
export const fpMats: THREE.Material[] = [];     // vật liệu tay áo + găng ở góc nhìn thứ nhất (altitude.ts phủ băng lên đây)
export const viewGuns: THREE.Group[] = [];
/** Áp lại ngoại hình góc thứ nhất: màu tay áo + găng theo bộ đồ đang mặc, skin 3 súng cầm tay. Gọi khi bắt đầu ván (sau applyLooks). */
export function refreshFpLook() {
  const d0 = defOf(SQUAD[G.slot]), glove = (d0.gloveColor ?? d0.glove ?? d0.skin) as number;
  if (fpMats.length >= 5) {
    fpSleeveGeo();
    (fpMats[1] as THREE.MeshStandardMaterial).color.setHex(glove); (fpMats[2] as THREE.MeshStandardMaterial).color.setHex(glove);
    if (d0.gloveColor !== undefined) { (fpMats[3] as THREE.MeshStandardMaterial).color.setHex(shade(glove, 0.6)); (fpMats[4] as THREE.MeshStandardMaterial).color.setHex(shade(glove, 1.3)); }
    else { (fpMats[3] as THREE.MeshStandardMaterial).color.setHex(0x303a2b); (fpMats[4] as THREE.MeshStandardMaterial).color.setHex(0x596346); }   // bỏ găng có màu / skin → trả khớp + gấu cổ tay về màu gốc
  }
  // SKIN GĂNG (world/gloveSkin.ts): gắn giáp / hào quang / hiệu ứng lên MỌI bàn tay góc thứ nhất (cầm súng, tay trái, lựu đạn, bơi); không skin → gỡ sạch
  for (const a of [...fpHandsR, fpHandL, fpNadeHand, ...swimArms]) { const l = a?.userData.lph; if (l) applyGloveSkin(l, d0.gloveSkin); }
  const skins = skinsFor(0);
  GUNS.forEach((g, i) => {
    const sk = skins[g.id] ?? null, want = sk?.model;
    if (viewGuns[i] && fpModel[i] !== want) swapViewGun(i, g.id, want);   // đổi MẪU súng (hình dáng khác) → dựng lại súng góc nhìn thứ nhất, giữ nguyên bàn tay phải
    if (viewGuns[i]) applyGunSkin(viewGuns[i], sk);
  });
}
/* Ống tay góc thứ nhất: MỘT hình dùng chung cho mọi cánh tay, dựng lại khi đổi bộ đồ (màu rằn ri nướng vào đỉnh). */
const fpSleeves: THREE.Mesh[] = [];
let sleeveGeo: THREE.BufferGeometry | null = null, sleeveKey = "";
function fpSleeveGeo() {
  const def = defOf(SQUAD[G.slot]), key = JSON.stringify(def.uni);
  if (!sleeveGeo || key !== sleeveKey) {
    sleeveKey = key; const old = sleeveGeo;
    sleeveGeo = viewSleeveGeo(uniformPaint(def), def.uni.pal[0], def.uni.kind === "pix");
    for (const m of fpSleeves) m.geometry = sleeveGeo;
    old?.dispose();
  }
  return sleeveGeo;
}
const fpModel: (string | undefined)[] = [];   // mẫu súng đang gắn ở từng viewmodel (undefined = súng gốc)
function swapViewGun(i: number, id: (typeof GUNS)[number]["id"], model: string | undefined) {
  const old = viewGuns[i], right = fpHandsR[i], nu = buildGun(id, model ? { model } : null);
  old.remove(right); nu.add(right); nu.rotation.y = Math.PI; nu.visible = old.visible;
  camera.remove(old); camera.add(nu); nu.traverse((c: THREE.Object3D) => c.layers.set(1));
  old.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry !== sleeveGeo) m.geometry?.dispose?.(); });
  viewGuns[i] = nu; fpModel[i] = model;
}
export const swimArms: THREE.Group[] = [];   // hai tay quạt nước ở góc nhìn thứ nhất khi bơi
export let viewNade: THREE.Group;            // tay phải cầm lựu đạn (góc thứ nhất)
let fpHandL: THREE.Group;                    // tay trái: nắm băng đạn / kéo thanh trượt / giật chốt lựu đạn
let fpNadeHand: THREE.Group;                 // bàn tay phải khi cầm lựu đạn
const fpHandsR: THREE.Group[] = [];           // rig bàn tay phải gắn với từng viewmodel súng
{
  const d0 = defOf(SQUAD[G.slot]), glove = (d0.gloveColor ?? d0.glove ?? d0.skin) as number;
  const mSleeve = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }); fpMats.push(mSleeve);
  // Viewmodel hands: articulated finger-bone hierarchy. The sleeve, palm and
  // phalanges are separate meshes so the rig remains lightweight and stable
  // with the existing reload / grenade / swim animation code.
  const mPalm = new THREE.MeshStandardMaterial({ color: glove, roughness: 0.72, metalness: 0.02 });
  const mFinger = new THREE.MeshStandardMaterial({ color: glove, roughness: 0.72, metalness: 0.02 });
  const mKnuckle = new THREE.MeshStandardMaterial({ color: 0x303a2b, roughness: 0.9 });
  const mSeam = new THREE.MeshStandardMaterial({ color: 0x596346, roughness: 0.92 });
  fpMats.push(mPalm, mFinger, mKnuckle, mSeam);
  const capsuleAlongMinusZ = (radius: number, length: number, material: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length, 4, 8), material);
    mesh.geometry.rotateX(-Math.PI / 2);
    mesh.position.z = -length * 0.5;
    mesh.castShadow = true;
    return mesh;
  };
  type FingerRig = { root: THREE.Bone; joints: THREE.Bone[] };
  /** Bàn tay + cẳng tay. Quy ước: gốc = cổ tay; ống tay kéo về +z (phía vai); ngón chỉ về -z; LÒNG bàn tay quay về -y, MU bàn tay (miếng đệm khớp ngón) ở +y; ngón cái ở -x (tay phải).
   *  left = bản lật gương (ngón cái ở +x). userData.sleeve = nhóm ống tay (co giãn theo độ dài) · userData.hand = nhóm bàn tay (xoay quanh cổ tay = khớp cổ tay).
   *  setGrip(curl, thumb, trig): các ngón co VỀ PHÍA LÒNG BÀN TAY (góc âm quanh trục x); trig = mức co của ngón trỏ so với các ngón còn lại (ngón đặt cò co ít hơn). */
  const makeHandArm = (left = false) => {
    const arm = new THREE.Group(), sleeveG = new THREE.Group(), hand = new THREE.Group(); arm.add(sleeveG, hand); if (left) hand.scale.x = -1;
    const sleeve = new THREE.Mesh(fpSleeveGeo(), mSleeve);   // tay áo bo mịn có nếp vải, bo cổ tay, đai găng (world/softBody.ts)
    sleeve.castShadow = true; sleeve.userData.noSkin = true; sleeveG.add(sleeve); fpSleeves.push(sleeve);
    // BÀN TAY ĐA GIÁC (world/lowPolyHand.ts): hệ trục chuẩn (ngón +y, lòng +z, ngón cái +x) → hệ viewmodel (ngón -z, lòng -y, ngón cái -x). Cổ tay nằm lọt trong ống tay áo.
    const lph = buildLowPolyHand({ palm: mPalm, finger: mFinger, joint: mKnuckle, ring: mSeam });
    frameHand(lph, new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, -1, 0), 0.08);
    lph.root.position.z = 0.045; hand.add(lph.root);
    arm.userData.lph = lph; arm.userData.sleeve = sleeveG; arm.userData.hand = hand;
    arm.userData.setGrip = (curl: number, thumb: number, trig = 0.55) => {
      const k = 0.78;   // curl cũ → độ co mới (cùng tổng góc quấn quanh báng súng)
      lph.set([curl * trig * k, curl * k, curl * k, curl * 1.05 * k], Math.min(1, thumb * 1.05));   // trig = mức co của ngón trỏ (ngón đặt cò co ít hơn)
    };
    (arm.userData.setGrip as (curl:number,thumb:number,trig?:number)=>void)(0.5,0.4);
    arm.visible = false;
    return arm;
  };
  /** Đặt hướng ống tay (dir = từ cổ tay về phía vai, trong hệ của nhóm cha) và hướng bàn tay (handQ, cũng trong hệ nhóm cha) → cổ tay tự gập cho khớp. */
  const aimArm = (arm: THREE.Group, dir: THREE.Vector3, handQ: THREE.Quaternion) => {
    const qa = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir); arm.quaternion.copy(qa);
    (arm.userData.hand as THREE.Group).quaternion.copy(qa).invert().multiply(handQ);
  };
  // Tay phải cầm báng: ngón chỉ về phía nòng (+z súng) rồi quấn quanh mặt trước báng sang trái · lòng bàn tay quay vào thân súng (+x súng) · mu bàn tay hướng ra ngoài · ngón cái ở trên (+y) dọc hông súng · ống tay chạy về phía sau-xuống-phải tới vai
  const RH_Q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1)));
  const RH_DIR = new THREE.Vector3(-0.3, -0.35, -0.9).normalize();
  for (const def of GUNS) {
    const vg = buildGun(def.id);
    const right = makeHandArm(); right.position.set(-0.055, -0.045, -0.075); aimArm(right, RH_DIR, RH_Q); vg.add(right); fpHandsR.push(right);
    vg.rotation.y = Math.PI; vg.visible = false; camera.add(vg); viewGuns.push(vg);
  }
  const mkArm = (left = false) => { const a = makeHandArm(left); a.visible = false; camera.add(a); return a; }; // wrist at origin; sleeve extends toward shoulder (+z)
  swimArms.push(mkArm(false), mkArm(true));   // tay phải · tay trái (lật gương)
  fpHandL = mkArm(true);
  viewNade = new THREE.Group(); const nm = buildGrenade(); nm.scale.setScalar(1.25); viewNade.add(nm); viewNade.userData.model = nm;
  // Tay phải cầm lựu đạn Ở HÔNG QUẢ: lòng bàn tay áp vào mặt bên phải (đè lên cần gạt), các ngón vòng ra phía trước quanh thân, ngón cái gác lên phần trên thân gần cổ — chốt vòng ở bên trái / phía trên để tay trái giật.
  // Hệ trục bàn tay (nhóm viewNade): ngón chỉ ra trước (-z) · lòng bàn tay quay sang trái (-x, về phía quả lựu đạn) · ngón cái hướng lên (+y). Cổ tay đặt sao cho trục quả lựu đạn trùng tâm cung cuộn của các ngón (curl 0.55 → bán kính ≈ 0.097).
  fpNadeHand = makeHandArm(); fpNadeHand.position.copy(NADE_FP.pos);
  aimArm(fpNadeHand, NADE_FP.dir, NADE_FP.q);
  viewNade.add(fpNadeHand);
  viewNade.visible = false; camera.add(viewNade);
  for (const o of [...viewGuns, viewNade, fpHandL, fpNadeHand, ...swimArms, ...fpHandsR]) o.traverse((c: THREE.Object3D) => c.layers.set(1));   // viewmodel ở layer 1: camera chính thấy, camera kính ngắm (layer 0) không thấy
  scene.add(camera);
}
/** Đang nhìn qua kính súng ngắm / góc thứ nhất? (kính ngắm tự chuyển sang góc thứ nhất) */
export const firstNow = () => rig.mode === "first" || W.scoped;
/** Vị trí đầu nòng trong thế giới (điểm xuất phát vệt đạn). */
export function muzzleWorld(out: THREE.Vector3) {
  const o: THREE.Object3D = firstNow() ? viewGuns[W.cur] : (me().g.userData.gunRig as GunRig).models[GUNS[W.cur].id]!;
  o.updateWorldMatrix(true, false);
  return out.copy(o.userData.muzzle as THREE.Vector3).applyMatrix4(o.matrixWorld);
}
/** Vị trí thế giới của băng đạn đang cầm (để thả băng cũ), quả lựu đạn / chốt đang trên tay (để phóng / bắn chốt bay). */
export function magWorld(out: THREE.Vector3) {
  const o: THREE.Object3D = firstNow() ? viewGuns[W.cur] : (me().g.userData.gunRig as GunRig).models[GUNS[W.cur].id]!;
  o.updateWorldMatrix(true, true); (o.userData.mag as THREE.Object3D).getWorldPosition(out); return out;
}
export function nadeWorld(out: THREE.Vector3, pin = false) {
  const o: THREE.Object3D = firstNow() ? (viewNade.userData.model as THREE.Object3D) : (me().g.userData.gunRig as GunRig).nade!;
  o.updateWorldMatrix(true, true);
  if (pin) { (o.userData.pin as THREE.Object3D).getWorldPosition(out); return out; }
  return o.getWorldPosition(out);
}
/** Giữ camera cách vách địa hình ≥ r (cột cao hơn mắt − 0,25 m) để mặt phẳng cắt gần không bao giờ cắt vào vách → hết cảnh nhìn xuyên đồi / núi / tường đất. */
const _cp: [number, number] = [0, 0];
function keepCamClear(r = 0.3) {
  _cp[0] = camera.position.x; _cp[1] = camera.position.z;
  if (pushFromTerrainWalls(_cp, camera.position.y - 0.25, r, 0)) { camera.position.x = _cp[0]; camera.position.z = _cp[1]; }
}
/** Khoảng trống phía trước mắt (m, tối đa 1,6): tường / vách / đồi gần quá thì súng + tay được rút lại, không đâm xuyên vật cản. */
let gunClear = 1.6;
const _fw = new THREE.Vector3(), _gr = new THREE.Raycaster();
function updateGunClear(dt: number) {
  camera.getWorldDirection(_fw);
  const o = camera.position; let d = 1.6;
  _gr.set(o, _fw); _gr.far = d; const wh = intersectWalls(_gr)[0]; if (wh) d = Math.min(d, wh.distance);
  const th = terrainRay(o.x, o.y, o.z, _fw.x, _fw.y, _fw.z, d, 0.2); if (th >= 0) d = Math.min(d, th);
  gunClear += (d - gunClear) * Math.min(1, dt * (d < gunClear ? 18 : 7));   // rút nhanh, thả ra từ từ
}
const lerpN = (a: number, b: number, t: number) => a + (b - a) * t;
const ZAX = new THREE.Vector3(0, 0, 1), _h = new THREE.Vector3(), _s = new THREE.Vector3(), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
/** Đặt bàn tay ở (x,y,z) (toạ độ camera); ống tay xoay + kéo dài về phía vai. handQ (tuỳ chọn) = hướng mong muốn của BÀN TAY trong toạ độ camera → cổ tay gập cho khớp (hk = mức pha trộn 0..1). */
function placeArm(a: THREE.Group, x: number, y: number, z: number, sx: number, roll: number, handQ?: THREE.Quaternion, hk = 1) {
  _h.set(x, y, z); _s.set(sx * 0.3, -0.5, 0.35).sub(_h); const d = _s.length() || 1e-3; _s.divideScalar(d);
  _q1.setFromUnitVectors(ZAX, _s); _q2.setFromAxisAngle(ZAX, roll); a.quaternion.copy(_q1).multiply(_q2);
  a.position.copy(_h); a.scale.set(1, 1, 1); (a.userData.sleeve as THREE.Group).scale.z = Math.max(0.85, Math.min(1.4, d / 0.62)); a.visible = true;   // chỉ co giãn ống tay, không kéo méo bàn tay
  const h = a.userData.hand as THREE.Group;
  if (handQ) { _q2.copy(a.quaternion).invert().multiply(handQ); h.quaternion.identity().slerp(_q2, hk); } else h.quaternion.identity();
}
/** Bơi sải ở góc thứ nhất: súng hạ khuất xuống dưới, hai tay quạt luân phiên: vươn ra trước → kéo xuống nước → nhấc lên vòng về trước. */
function updateSwimArms() {
  const w = MV.swimK;
  if (w < 0.02) { swimArms.forEach((a) => (a.visible = false)); return; }
  const low = -0.8 * (1 - w);
  [[1, 0], [-1, Math.PI]].forEach(([sx, o], i) => { const f = MV.stk + o, sn = Math.sin(f); const cs = Math.cos(f), a = swimArms[i]; placeArm(a, sx * (0.2 + 0.12 * sn), -0.3 - 0.2 * sn + low, -0.58 - 0.2 * cs, sx, sx * 0.4 * sn);
    (a.userData.hand as THREE.Group).rotation.set(0.05 - 0.35 * (0.5 - 0.5 * cs), 0, -sx * 0.08);                      // cổ tay: duỗi khi vươn, gập xuống khi kéo nước
    (a.userData.setGrip as (c: number, t: number, g?: number) => void)(0.14 + 0.18 * (0.5 - 0.5 * cs), 0.2, 1); })   // bàn tay khép hờ, khum lại khi kéo;
}

const ray = new THREE.Raycaster(), V = new THREE.Vector3(), tgt = new THREE.Vector3(), CL = new THREE.Vector3(), CB = new THREE.Vector3();
let lift = 0;
let bob = 0, lastX = 0, lastZ = 0;
const cross = document.getElementById("cross")!, hint = document.getElementById("lockhint")!, scopeEl = document.getElementById("scope")!;
const setDisp = (el: HTMLElement, on: boolean) => { const v = on ? "block" : "none"; if (el.style.display !== v) el.style.display = v; };

/* ───── Súng / tay ở góc nhìn thứ nhất: rút súng, bắn, nạp đạn (tay trái nắm băng → vứt → túi → nhét → kéo khóa nòng), giật chốt + ném lựu đạn ───── */
const _L = new THREE.Vector3(), _po = new THREE.Vector3(), _ro = newRelOut(), _pn = new THREE.Vector3();
const FP_NADE = new THREE.Vector3(0.17, -0.21, -0.5), FP_LREST = new THREE.Vector3(-0.3, -0.5, -0.35);
/** Tay trái đỡ ốp lót kiểu C-grip (toạ độ súng; nòng +z, trái người bắn = +x): bàn tay nằm dưới-bên trái ốp lót, ngón chỉ NGANG sang phải (-x) rồi quấn lên bên phải ốp lót,
 *  lòng bàn tay hướng lên (+y), ngón cái chỉ về phía nòng dọc bên trái. LH_OFF = 0: tay đặt đúng điểm `fore` như góc thứ ba. */
const Q_LEFT = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0), new THREE.Vector3(1, 0, 0))), _qh = new THREE.Quaternion();
/** Vị trí / độ nắm của hai bàn tay trên súng (toạ độ súng; đã chỉnh để bàn tay ÔM SÁT thân súng):
 *  rh = cổ tay phải lùi ra sau để ngón vòng qua mặt trước báng cầm · lh = bàn tay trái dời sang +x để gốc ngón nằm ngay dưới ốp lót và các ngón quấn lên mặt bên (C-grip) thay vì chìa ra ngoài không khí. */
export const GRIP = { rh: [-0.05, -0.05, -0.12], rhCurl: 1.25, lh: [0.085, 0.024, 0], lhCurl: 1.2 };
const LH_OFF = new THREE.Vector3(0, 0, 0);   // độ dời thực tế lấy từ GRIP.lh (chỉ góc thứ nhất; góc thứ ba dùng rig tay khối riêng nên không đổi)
/** SÚNG NGẮN: tay trái không đỡ ốp mà áp vào bên trái + dưới báng, các ngón quấn ngoài ngón tay phải (bản lật gương của tay phải, thấp hơn). */
const PISTOL_LH = new THREE.Vector3(0.045, -0.125, -0.11);
const Q_PISTOL = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1))).premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.12, 0, 0.3)));
let lhk = 0;                                                                         // mức tay trái bám hướng súng (0 khi đang nạp đạn / nhét băng)
function fpWeapons(moving: boolean, rollK: number) {
  const hide = MV.swimK >= 0.9 || rollK >= 0.9;   // bơi / lăn: hai tay bận, súng khuất xuống dưới
  if (W.nade) { fpNade(hide, moving); return; }
  const id = GUNS[W.cur].id, vg = viewGuns[W.cur], c = VM[id], ads = W.adsT, rel = W.reload > 0 ? 1 - W.reload / W.reloadDur : -1;
  const tl = rel >= 0 ? e3(cl(rel, 0, 0.12)) * (1 - e3(cl(rel, 0.74, 0.86))) : 0;
  vg.scale.setScalar(c.s);
  vg.position.set(lerpN(c.p[0], c.ads[0], ads) - tl * 0.05, lerpN(c.p[1], c.ads[1], ads) - tl * 0.1 - W.swapT * 0.4 + (moving ? Math.sin(bob) * 0.012 : 0), lerpN(c.p[2], c.ads[2], ads) + W.kick * 0.07);
  vg.rotation.set(W.kick * 0.12 - tl * 0.35 - W.swapT * 0.5, Math.PI, tl * 0.45);
  vg.position.y -= 1.2 * MV.swimK + 0.8 * rollK;
  { const pull = Math.max(0, 1 - gunClear / 1.25) * (1 - ads * 0.6);   // vật cản trong ~1,25 m trước mặt: súng lùi về + hạ nòng xuống (tay đi theo súng)
    vg.position.z += pull * 0.55; vg.position.y -= pull * 0.1; vg.rotation.x += pull * 0.5; }
  vg.position.x += PV.vx; vg.position.y += PV.vy; vg.position.z += PV.vz; vg.rotation.x += PV.vrx; vg.rotation.z += PV.vrz;   // trúng đạn: súng khựng / tuột xuống
  vg.updateMatrix();
  const mg = vg.userData.mag as THREE.Object3D, home = vg.userData.magHome as THREE.Vector3, fore = vg.userData.fore as THREE.Vector3;
  let magOn = true, rack = 0;
  if (rel >= 0) {
    reloadPose(vg, id, rel, _po.copy(home).add(FP_POUCH), _ro); mg.position.copy(_ro.mp); magOn = _ro.magOn; rack = _ro.rack; _L.copy(_ro.hv);
  } else { mg.position.copy(home); _L.copy(fore); }
  mg.visible = magOn; setSlide(vg, slideK(id, rack));
  lhk += ((rel >= 0 ? 0 : 1) - lhk) * 0.2;
  const pis = id === "pistol";
  if (pis) _L.lerp(PISTOL_LH, lhk); else _L.add(LH_OFF.set(GRIP.lh[0], GRIP.lh[1], GRIP.lh[2]).multiplyScalar(lhk));
  _L.applyMatrix4(vg.matrix);   // lhk giảm dần khi nạp đạn → tay trượt mượt từ ốp lót về băng đạn
  vg.visible = !hide;
  const rightHand = fpHandsR[W.cur];
  rightHand.visible = vg.visible;
  const br = Math.sin(performance.now() * 0.0017) * 0.03, sq = Math.min(1, W.kick * 1.5);   // br: nhịp thở làm các ngón khẽ siết / nới · sq: giật khi bắn
  rightHand.position.set(GRIP.rh[0], GRIP.rh[1], GRIP.rh[2]);
  (rightHand.userData.setGrip as (curl:number,thumb:number,trig?:number)=>void)(GRIP.rhCurl + ads * 0.05 + br + W.kick * 0.06, 0.8, 0.42 + sq * 0.5);   // ngón trỏ đặt cò, bóp lại khi bắn
  if (vg.visible) placeArm(fpHandL, _L.x + PV.hx, _L.y + PV.hy, _L.z, -1, -0.25, _qh.copy(vg.quaternion).multiply(pis ? Q_PISTOL : Q_LEFT), lhk);
  (fpHandL.userData.setGrip as (curl:number,thumb:number,trig?:number)=>void)(rel >= 0 ? 0.55 : GRIP.lhCurl - br, 0.8, 0.95);
}
function fpNade(hide: boolean, moving: boolean) {
  const g = viewNade, D = GRENADE.draw, PT = GRENADE.pin, TH = GRENADE.throwT, throwing = W.gThrowT > 0, hold = W.gHold || W.gAuto;
  let ox = 0, oy = 0, oz = 0, rx = 0, left = false;
  if (throwing) {            // vung tay: từ sau ra trước, quả lựu đạn rời tay giữa chừng
    const u = 1 - W.gThrowT / TH, t = e3(Math.min(1, u / 0.8));
    ox = 0.04 * (1 - t); oy = 0.14 - 0.26 * t; oz = 0.3 - 0.7 * t; rx = 0.55 - 1.05 * t;
  } else if (hold) {         // rút tay ra sau + nghiêng, tay trái giật chốt
    const w = e3(Math.min(1, W.gHoldT / 0.25)); ox = 0.04 * w; oy = 0.14 * w; oz = 0.3 * w; rx = 0.55 * w; left = W.gHoldT / PT < 1;
  } else if (W.gDrawT < D) { // móc túi: quả lựu đạn từ hông trái nhấc lên
    const r = e3(cl(Math.max(0, W.gDrawT), 0, D)); ox = -0.3 * (1 - r); oy = -0.5 * (1 - r); oz = 0.1 * (1 - r);
  }
  g.position.set(FP_NADE.x + ox + PV.vx, FP_NADE.y + PV.vy + oy + (moving ? Math.sin(bob) * 0.012 : 0) - 1.2 * MV.swimK, FP_NADE.z + oz); g.rotation.set(rx, 0, 0); g.updateMatrix();
  (g.userData.model as THREE.Object3D).visible = !(throwing && W.gThrown);
  ((g.userData.model as THREE.Object3D).userData.pin as THREE.Object3D).visible = !W.gPin;
  g.visible = !hide && W.gDrawT > -0.05;
  fpNadeHand.visible = g.visible;
  (fpNadeHand.userData.setGrip as (curl:number,thumb:number,trig?:number)=>void)(throwing && W.gThrown ? 0.12 : 0.55, throwing && W.gThrown ? 0.2 : 0.8, 1);   // ôm hông quả lựu đạn · vừa ném đi thì xòe tay ra
  nadeThumb(fpNadeHand.userData.lph as ReturnType<typeof buildLowPolyHand>, !(throwing && W.gThrown));
  if (!g.visible) return;
  if (left) {                // tay trái với tới chốt → giật ra → dang ra giữ thăng bằng
    const u = Math.min(1, W.gHoldT / PT);
    _pn.set(-0.04 * 1.25, 0.118 * 1.25, 0).applyMatrix4(g.matrix).add(_L.set(-0.02, -0.04, 0.02));
    if (u < 0.45) _L.lerpVectors(FP_LREST, _pn, e3(cl(u, 0.1, 0.45)));
    else if (u < 0.7) _L.lerpVectors(_pn, _po.copy(_pn).add(_ro.hv.set(-0.16, 0, 0)), e3(cl(u, 0.45, 0.7)));
    else _L.lerpVectors(_po.copy(_pn).add(_ro.hv.set(-0.16, 0, 0)), _ro.mp.set(-0.35, -0.35, -0.45), e3(cl(u, 0.7, 1)));
    placeArm(fpHandL, _L.x, _L.y, _L.z, -1, 0);
    (fpHandL.userData.setGrip as (curl:number,thumb:number,trig?:number)=>void)(0.72, 0.9, 0.9);
  }
}
/** LINH HỒN ở góc thứ nhất: giống lúc còn sống nhưng KHÔNG cầm súng — chỉ thấy hai bàn tay xanh trong suốt buông trước người, đung đưa theo bước chân. Dùng lại hai tay bơi (swimArms). */
const ghostSave: { m: THREE.MeshStandardMaterial; color: number; emissive: number; ei: number; tr: boolean; op: number; dw: boolean }[] = [];
let ghostHandsOn = false;
function setGhostHands(on: boolean) {
  if (on === ghostHandsOn) return; ghostHandsOn = on;
  if (on) {
    ghostSave.length = 0;
    for (const m of fpMats as THREE.MeshStandardMaterial[]) {
      ghostSave.push({ m, color: m.color.getHex(), emissive: m.emissive.getHex(), ei: m.emissiveIntensity, tr: m.transparent, op: m.opacity, dw: m.depthWrite });
      m.color.setHex(0xbdf1ff); m.emissive.setHex(0x34b4ff); m.emissiveIntensity = 0.9; m.transparent = true; m.opacity = 0.42; m.depthWrite = false; m.needsUpdate = true;
    }
  } else {
    for (const q of ghostSave) { q.m.color.setHex(q.color); q.m.emissive.setHex(q.emissive); q.m.emissiveIntensity = q.ei; q.m.transparent = q.tr; q.m.opacity = q.op; q.m.depthWrite = q.dw; q.m.needsUpdate = true; }
    ghostSave.length = 0;
  }
}
function ghostHands(t: number, moving: boolean) {
  const sw = moving ? Math.sin(bob * 0.5) : 0, idle = Math.sin(t * 1.7) * 0.012;   // đi bộ: hai tay đưa tới – lui ngược nhau; đứng yên: khẽ trôi
  swimArms.forEach((a, i) => {
    const sx = i === 0 ? 1 : -1;
    placeArm(a, sx * 0.23, -0.25 + idle + (moving ? Math.abs(sw) * 0.02 : 0), -0.52 - sx * sw * 0.08, sx, sx * 0.12);
    (a.userData.hand as THREE.Group).rotation.set(0.08, 0, -sx * 0.06);
    (a.userData.setGrip as (c: number, t: number, g?: number) => void)(0.2 + 0.05 * Math.sin(t * 1.3 + i), 0.3, 1);   // bàn tay khép hờ
  });
}
export const MENU_CAM: { v: { pos: THREE.Vector3; look: THREE.Vector3; fov: number } | null } = { v: null };
/** overview = họp/eject (camera cố định nhìn bàn), menu = quay quanh trạm làm nền cho màn giới thiệu. */
export function updateCamera(dt: number, t: number, shake: number) {
  if (BOMB.active) {   // cảnh bom: camera do knightbomb.ts điều khiển → ẩn súng/tay góc nhìn thứ nhất (nếu không chúng dính theo camera)
    viewGuns.forEach((v) => (v.visible = false)); viewNade.visible = false; fpHandL.visible = false; fpNadeHand.visible = false;
    swimArms.forEach((v) => (v.visible = false)); fpHandsR.forEach((v) => (v.visible = false));
    return;
  }
  if (CINE.active || TRIB.active) return;   // phiên tòa (gameplay/tribunal.ts) tự đặt camera
  // (cảnh mở đầu 3D tự điều khiển camera (world/cine3d.ts)
  const m = me(), sx = (Math.random() - 0.5) * shake, sz = (Math.random() - 0.5) * shake;
  tickPlayerView(dt);   // phản ứng trúng đạn của người chơi (PV): camera + súng + tay góc thứ nhất
  HURT.target *= Math.exp(-dt / HURT.TAU); HURT.tilt += (HURT.target - HURT.tilt) * Math.min(1, dt * 18);   // nghiêng nhanh khi trúng, trả về từ từ
  const rollK = MV.roll > 0 ? Math.sin(Math.PI * (1 - MV.roll / ROLL_T)) : 0, tilt = G.phase === "play" ? -HURT.tilt : 0;   // rollK: 0→1→0 trong cú lăn
  if (document.pointerLockElement && (G.mini || G.phase !== "play")) document.exitPointerLock();
  viewGuns.forEach((v) => (v.visible = false)); viewNade.visible = false; fpHandL.visible = false;
  swimArms.forEach((v) => (v.visible = false));
  const playing = G.phase === "play" && !G.mini;
  setGhostHands(G.ghost && G.phase !== "end");   // hồn ma: tay trong suốt (trả lại vật liệu cũ khi hết ma)
  setDisp(cross, playing && !G.ghost && !W.scoped); setDisp(scopeEl, playing && !G.ghost && W.scoped); setDisp(hint, playing && !rig.locked);
  const fov = (firstNow() ? 78 : 66) * (1 - (GUNS[W.cur].id === "sniper" ? 0.06 : 0.38) * W.adsT);   // ngắm (chuột phải) = zoom · súng ngắm: không zoom cảnh ngoài, zoom nằm trong mặt kính (scene.ts)
  if (Math.abs(camera.fov - fov) > 0.1) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 6); camera.updateProjectionMatrix(); }

  if (G.phase === "menu" && MENU_CAM.v) {   // phông nền tĩnh của màn chờ: góc máy do main.ts chọn (world/menuViews.ts)
    const v = MENU_CAM.v; camera.position.copy(v.pos); if (camera.fov !== v.fov) { camera.fov = v.fov; camera.updateProjectionMatrix(); } camera.lookAt(v.look); camera.updateMatrixWorld(); return;
  }
  if (G.phase === "menu") { // quay quanh đảo
    const a = t * 0.06 + 0.6; camera.position.set(Math.sin(a) * 128, 58, Math.cos(a) * 128); camera.lookAt(0, 9, 0); return;
  }
  if (DEATH.active && firstNow()) { // bị hạ (góc thứ nhất): mắt tụt xuống khi khuỵu gối, đầu gục, rồi đổ ra sau / úp mặt / nghiêng — cùng nhịp với avatar (hitreact.ts); góc thứ ba thì camera quỹ đạo thường nhìn avatar ngã
    const d = deathView(DEATH.t), fx = Math.sin(rig.yaw), fz = Math.cos(rig.yaw), lx = Math.cos(rig.yaw), lz = -Math.sin(rig.yaw);   // lx,lz = hướng "trái" của nhân vật
    camera.position.set(m.x + lx * d.lat + fx * d.fwd + sx, m.y + 1.62 + d.dy, m.z + lz * d.lat + fz * d.fwd + sz);
    camera.rotation.set(-(rig.pitch - W.recoil) * (1 - d.k) + d.pitch, rig.yaw + Math.PI, d.roll);
    m.g.visible = false; camera.updateMatrixWorld(); return;
  }
  if (G.phase === "end" && !DEATH.active) { // kết thúc: nhìn đống lửa từ trên cao (khi họp, camera của người chơi được giữ nguyên)
    const a = t * 0.12; camera.position.set(Math.sin(a) * 3, CAMP_Y + 10.5, 9 + Math.cos(a) * 1.2); camera.lookAt(0, CAMP_Y + 0.5, 0); return;
  }
  if (firstNow()) {
    const moving = Math.hypot(m.x - lastX, m.z - lastZ) > 0.001; bob += moving ? dt * 9 : 0;
    camera.position.set(m.x + sx - Math.sin(rig.yaw) * PV.back, m.y + 1.62 + PV.dy - 0.35 * MV.swimK - 0.6 * rollK + (moving && !MV.swimming ? Math.sin(bob) * 0.035 : 0) + (MV.inWater ? Math.sin(t * 2.1) * 0.03 : 0), m.z + sz - Math.cos(rig.yaw) * PV.back);
    camera.rotation.set(-(rig.pitch - W.recoil) - 0.5 * rollK + PV.pitch, rig.yaw + Math.PI + PV.yaw, tilt + PV.roll + Math.sin(MV.stk) * 0.03 * MV.swimK);
    keepCamClear(0.3); camera.updateMatrixWorld(); updateGunClear(dt);
    if (!G.ghost && playing && m.seat < 0) fpWeapons(moving, rollK);   // đang ngồi họp: không cầm / không thấy vũ khí
    updateSwimArms();
    if (G.ghost && playing) ghostHands(t, moving);
    me().g.visible = false;
  } else {
    me().g.visible = true;
    const px = m.x, big = bossRadius(G.slot) > 0, py = m.y + (big ? 8 : 1.6) + PV.dy * 0.5 - 0.5 * MV.swimK - 0.55 * rollK, pz = m.z;
    const rx = -Math.cos(rig.yaw) * 0.55, rz = Math.sin(rig.yaw) * 0.55;               // lệch qua vai phải
    const ox = px + rx, oz = pz + rz;
    // Camera sau lưng bị vách/đồi chắn → thay vì dí sát vào nhân vật, nâng camera lên cao dần (nhìn từ trên xuống) cho tới khi thoáng.
    const probe = (extra: number) => {
      const p = Math.min(1.45, rig.pitch + extra), cp = Math.cos(p), l = CL.set(Math.sin(rig.yaw) * cp, -Math.sin(p), Math.cos(rig.yaw) * cp);
      const far = big ? rig.dist + 12 : rig.dist;   // spy thức tỉnh: lùi xa để thấy trọn thân
      let d = far;
      ray.set(tgt.set(ox, py, oz), CB.copy(l).negate()); ray.far = d + 0.4;           // camera không xuyên tường
      const hit = intersectWalls(ray)[0]; if (hit) d = Math.max(1.6, hit.distance - 0.35);
      const th = terrainRay(ox, py, oz, -l.x, -l.y, -l.z, d + 0.4, 0.3); if (th >= 0) d = Math.max(1.2, Math.min(d, th - 0.35));   // camera không chui vào đồi
      return { d, p };
    };
    const want = big ? rig.dist + 10 : Math.min(rig.dist, 3.4);
    let best = probe(0), bestExtra = 0;
    for (let ex = 0.2; ex <= 1.0 && best.d < want; ex += 0.2) { const r = probe(ex); if (r.d > best.d + 0.05) { best = r; bestExtra = ex; } }
    lift += (bestExtra - lift) * Math.min(1, dt * 7);                                  // làm mượt để camera không giật
    const fin = probe(lift), L = CL.set(Math.sin(rig.yaw) * Math.cos(fin.p), -Math.sin(fin.p), Math.cos(rig.yaw) * Math.cos(fin.p)), d = fin.d;
    const cx = ox - L.x * d + sx, cz = oz - L.z * d + sz;
    camera.position.set(cx, Math.max(groundAt(cx, cz) + 0.5, py - L.y * d), cz);
    camera.rotation.set(-(fin.p - W.recoil) + PV.pitch * 0.35, rig.yaw + Math.PI + PV.yaw * 0.4, tilt + PV.roll * 0.5);
    keepCamClear(0.32);
  }
  lastX = m.x; lastZ = m.z;
  camera.updateMatrixWorld();
}
export const hideFpLeftHand = () => { if (fpHandL) fpHandL.visible = false; };
