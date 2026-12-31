import * as THREE from "three";
import { GUNS, GRENADE, SWAP, type GunId } from "../config";
import { W, MV } from "../weaponState";
import { POUCH, setSlide, type GunRig } from "./guns";
import type { Entity } from "../types";

/**
 * Hoạt ảnh vũ khí của người chơi ở góc thứ ba (port từ thirdperson.js của game tham khảo):
 *  · Đổi súng: tay phải vươn RA SAU lưng (hoặc xuống bao ở hông) nắm súng ở dây đeo, kéo súng vòng qua vai ra trước theo tay; súng cũ cất về dây đeo trước.
 *  · Nạp đạn: nghiêng súng, tay trái rút băng cũ (rơi xuống đất), móc băng mới ở túi hông trái, nhét vào, kéo khóa nòng / thanh trượt rồi trả tay về ốp tay.
 *  · Lựu đạn: tay phải móc túi hông trái lấy lựu đạn → giữ chuột: tay trái giật chốt, người ngả ra sau, tay phải vươn ra sau → thả chuột: vung tay từ sau ra trước, người chồm theo.
 * Toạ độ ở đây là toạ độ THÂN nhân vật (chân y=0, mặt nhìn +z, lưng -z). Tay: nhóm xoay quanh vai, ống tay dài 12 điểm ảnh hướng xuống -y.
 */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const e3 = (x: number) => x * x * (3 - 2 * x);
export const cl = (u: number, a: number, b: number) => Math.min(1, Math.max(0, (u - a) / (b - a)));
const mix = (o: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, t: number) => o.copy(a).lerp(b, t);

export const SH = { r: V(0.336, 1.344, 0), l: V(-0.336, 1.344, 0) }, REACH = 0.588;   // vai (tâm xoay tay) · khoảng từ vai tới giữa bàn tay
const DOWN = V(0, -1, 0), AX = V(1, 0, 0), _a = V(), _e = new THREE.Euler();
const LA = 4 * 0.056, LB = 6.8 * 0.056, _q = new THREE.Quaternion(), _qx = new THREE.Quaternion(), _zw = V(), _pole = V();   // bắp tay · (cẳng tay + nửa bàn tay)
export const ELBOW_REST = -0.22;   // cùi chỏ hơi gập khi buông tay
/** Đưa bàn tay tới đúng điểm target bằng 2 đốt xương (bắp tay + cẳng tay) có KHỚP CÙI CHỎ: cùi chỏ gập xuống và hơi chìa ra ngoài như người cầm súng thật; xa quá thì tay duỗi thẳng và kéo dài nhẹ. */
export function reach(arm: THREE.Object3D, sh: THREE.Vector3, target: THREE.Vector3) {
  _a.copy(target).sub(sh); const D = _a.length() || 1e-3; _a.divideScalar(D);
  const el = arm.userData.elbow as THREE.Object3D | undefined;
  arm.quaternion.setFromUnitVectors(DOWN, _a);
  if (!el) { arm.scale.y = Math.max(0.8, Math.min(1.5, D / REACH)); return; }
  const tot = LA + LB, d = Math.min(D, tot * 0.995), cg = Math.max(-1, Math.min(1, (LA * LA + LB * LB - d * d) / (2 * LA * LB))), gam = Math.acos(cg), bend = Math.PI - gam;
  const ca = Math.max(-1, Math.min(1, (LA * LA + d * d - LB * LB) / (2 * LA * d))), al = Math.acos(ca);
  _zw.set(0, 0, 1).applyQuaternion(arm.quaternion); _pole.set(Math.sign(sh.x) * 0.45, -1, 0);
  const sg = _zw.dot(_pole) >= 0 ? 1 : -1;
  _qx.setFromAxisAngle(AX, -sg * al); arm.quaternion.multiply(_qx);
  el.rotation.set(sg * bend, 0, 0);
  arm.scale.y = D > tot ? Math.min(1.5, D / tot) : 1;
}
const relax = (arm: THREE.Object3D, x: number, z: number) => { arm.quaternion.setFromEuler(_e.set(x, 0, z)); arm.scale.y = 1; if (arm.userData.elbow) arm.userData.elbow.rotation.set(ELBOW_REST - Math.max(0, -x) * 0.5, 0, 0); };
/** Duỗi thẳng ngón trỏ (chỉ tay / bấm nút) sau khi đã gọi curlArm. */
export function pointIndex(arm: THREE.Object3D) { const l = arm.userData.lph; if (l) l.set([0, 0.7, 0.7, 0.7], 0.5); }
/* ───── DÁNG NẮM LỰU ĐẠN — dùng chung cho góc thứ nhất (camera.ts) và góc thứ ba ───── */
/** Vị trí cổ tay, hướng ống tay so với quả lựu đạn ở góc thứ nhất. */
export const NADE_FP = { pos: V(0.087, 0.006, 0.087), dir: V(0.25, -0.5, 0.83).normalize(), q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, -1, 0), V(1, 0, 0), V(0, 0, 1))) };
type Lph = { parts: { thumb: { pivot: THREE.Object3D }[] } };
/** Ngón cái ôm ngang thân lựu đạn (hold) hoặc trả về dáng gốc. Gọi SAU khi co ngón vì hàm co ngón ghi đè góc ngón cái. */
export function nadeThumb(lph: Lph, hold: boolean) {
  const [t1, t2] = lph.parts.thumb.map((p) => p.pivot), sock = t1.parent!;
  if (!hold) { sock.rotation.set(0.28, -0.42, -0.58); t2.rotation.z = 0; return; }
  sock.rotation.set(1.047, -0.732, -1.042); t1.rotation.set(0.951, 0, 0.157); t2.rotation.set(-0.048, 0, 0.401);
}
// quả lựu đạn trong hệ bàn tay chuẩn (lấy đúng từ góc thứ nhất) — nghịch đảo
const HAND_FROM_NADE = (() => {
  const hand = new THREE.Matrix4().compose(NADE_FP.pos, NADE_FP.q, V(1, 1, 1));
  const lph = new THREE.Matrix4().compose(V(0, 0, 0.045), new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(-1, 0, 0), V(0, 0, -1), V(0, -1, 0))), V(0.08, 0.08, 0.08));
  const inHand = hand.multiply(lph).invert().multiply(new THREE.Matrix4().makeScale(1.25, 1.25, 1.25));
  return inHand.invert();
})();
const _nw = new THREE.Matrix4(), _nm = new THREE.Matrix4(), _np = V(), _ns = V(), _nt = V(), _nq = new THREE.Quaternion(), _gpos = V();
/** Góc thứ ba: đưa tay + xoay cổ tay sao cho quả lựu đạn đứng thẳng tại `at`, ngón cái quay ra sau lưng (phía camera). Đặt luôn quả `nade`. */
function holdNade(arm: THREE.Object3D, nade: THREE.Object3D, at: THREE.Vector3) {
  const u = arm.userData, lph = u.lph as { root: THREE.Object3D } | undefined, el = u.elbow as THREE.Object3D, hand = u.hand as THREE.Object3D;
  nade.position.copy(at); nade.rotation.set(0, 0, 0); nade.scale.setScalar(1);
  if (!lph) { reach(arm, SH.r, at); return; }
  lph.root.updateMatrix(); hand.updateMatrix();
  const k = (Math.abs(lph.root.scale.x) * hand.scale.x) / 0.08 * 1.25;   // lựu đạn to theo cỡ bàn tay như ở góc thứ nhất
  nade.scale.set(k, k, -k);   // bàn tay phải của lính là bản lật gương → lật quả lựu đạn theo
  _nt.copy(at);
  for (let i = 0; i < 4; i++) {
    reach(arm, SH.r, _nt); arm.updateMatrix(); el.updateMatrix();
    _nw.compose(at, _nq.identity(), _ns.set(k, k, -k)).multiply(HAND_FROM_NADE).multiply(_nm.copy(lph.root.matrix).invert());   // hướng cổ tay cần có (toạ độ thân)
    _nm.multiplyMatrices(arm.matrix, el.matrix).invert().multiply(_nw).decompose(_np, hand.quaternion, _ns);
    hand.updateMatrix();
    // quả lựu đạn thực sự nằm ở đâu trong tay → bù sai số vào đích với tới
    _nm.multiplyMatrices(arm.matrix, el.matrix).multiply(hand.matrix).multiply(lph.root.matrix);
    _gpos.setFromMatrixPosition(_nw.copy(HAND_FROM_NADE).invert().premultiply(_nm));
    if (i < 3) _nt.add(at).sub(_gpos);
  }
  nade.position.copy(_gpos);
}

/** Nắm các ngón tay (c = độ nắm 0..1.6). */
export function curlArm(arm: THREE.Object3D, c: number, th: number) {
  const u = arm.userData; if (!u.fingers) return;
  if (u.lph) { nadeThumb(u.lph, false); u.lph.curl(Math.min(1.15, Math.max(0, c) / 2.2), Math.min(1, Math.max(0, th) * 0.95), u.indexCurl); return; }   // bàn tay đa giác (lowPolyHand.ts): c = 1.5 ≈ nắm báng súng
  const w = u.inw as number;
  (u.fingers as THREE.Object3D[]).forEach((f, k) => {
    const curl = c * (1 + 0.035 * k);
    f.rotation.z = w * curl * 0.48;
    const mid = f.userData.mid as THREE.Object3D | undefined;
    const tip = f.userData.tip as THREE.Object3D | undefined;
    if (mid) mid.rotation.z = w * curl * 0.34;
    if (tip) tip.rotation.z = w * curl * 0.24;
  });
  const thumb = u.thumb as THREE.Object3D; thumb.rotation.z = w * th * 0.52;
  const thumbTip = thumb.userData.tip as THREE.Object3D | undefined;
  if (thumbTip) thumbTip.rotation.z = w * th * 0.38;
}
/* ───── XOAY CỔ TAY KHI CẦM SÚNG ─────
 * Bàn tay dựng sẵn: 4 ngón xếp chồng nhau theo trục z của bàn tay (ngón trỏ ở +z cạnh ngón cái, ngón út ở -z), mặt ngón nằm ở phía x = inw.
 * reach() chỉ xoay cả cánh tay theo cung ngắn nhất (không xoay quanh trục cẳng tay) nên trục xếp ngón của bàn tay đứng thẳng như đang nắm cột cờ,
 * trong khi súng nằm ngang → các ngón chạy DỌC theo cánh tay như nắm đấm đấm tới, trông như lộn ngược.
 * gripHand xoay riêng bàn tay (khớp cổ tay) để trục xếp ngón (z) song song trục vật đang nắm — ngón thành các dải ngang chồng lên nhau, vòng qua báng / ốp tay như ảnh mẫu —
 * ngón cái hướng theo +axis, mặt ngón hướng vào thân súng (face). axis & face ở toạ độ THÂN. */
const _gq = new THREE.Quaternion(), _gm = new THREE.Matrix4(), _gx = V(), _gy = V(), _gz = V(), _gf = V();
let gripErr = false;
export function gripHand(arm: THREE.Object3D, axis: THREE.Vector3, face: THREE.Vector3, target: number, dt: number) {
  try { gripHand0(arm, axis, face, target, dt); } catch (err) { if (!gripErr) { gripErr = true; console.error("[gripHand]", err); } }   // lỗi ở đây không được làm chết cả game
}
function gripHand0(arm: THREE.Object3D, axis: THREE.Vector3, face: THREE.Vector3, target: number, dt: number) {
  const hand = arm.userData.hand as THREE.Object3D | undefined, el = arm.userData.elbow as THREE.Object3D | undefined; if (!hand || !el) return;
  const k = (arm.userData.gk = (arm.userData.gk ?? 0) + (target - (arm.userData.gk ?? 0)) * Math.min(1, dt * 12)) as number;
  if (k < 0.002) { hand.quaternion.identity(); return; }
  _gq.copy(arm.quaternion).multiply(el.quaternion).invert();            // toạ độ thân → toạ độ khuỷu (nơi bàn tay gắn vào)
  _gz.copy(axis).applyQuaternion(_gq).normalize();                       // trục xếp ngón (thumb side)
  _gf.copy(face).applyQuaternion(_gq); _gf.addScaledVector(_gz, -_gf.dot(_gz));
  if (_gf.lengthSq() < 1e-6) { hand.quaternion.identity(); return; }
  _gf.normalize(); _gx.copy(_gf).multiplyScalar(arm.userData.inw as number);   // trục x của bàn tay: mặt ngón nằm ở x = inw
  _gy.crossVectors(_gz, _gx);                                             // y = z × x → hệ trục thuận
  _gm.makeBasis(_gx, _gy, _gz);
  hand.quaternion.identity().slerp(_gq.setFromRotationMatrix(_gm), k);
}
const GR_AXIS_R = V(0, 1, 0), GR_FACE_R = V(-1, 0, 0), GR_AXIS_L = V(0, 0, 1), GR_FACE_L = V(0, 1, 0), _ga = V(), GR_FACE_PL = V(1, 0, 0), _gfc = V(), _gqh = new THREE.Quaternion();   // toạ độ SÚNG: tay phải ôm báng dọc (ngón vòng sang trái thân súng) · tay trái ôm ốp tay dọc nòng, ngón vòng lên trên
/** DÁNG TRƯNG BÀY (thẻ mô phỏng ở Chợ): ôm súng chéo trước ngực, nòng chĩa sang một bên và hơi chúc xuống — để lộ rõ mặt và quân phục.
 *  Tay ở x âm (tay phải của nhân vật) co khuỷu chìa ra ngoài, vòng cẳng tay ra TRƯỚC súng ôm lấy báng cầm; tay ở x dương đỡ ốp tay (súng ngắn: đỡ dưới báng).
 *  Gọi SAU poseFull để ghi đè tư thế. */
const PQ = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), V(0.9, -0.2, 0.39).normalize()), P_AT = V(-0.12, 1.09, 0.33), P_WRAP = V(-0.07, -0.02, 0);
const _pg = V(), _pf = V(), _pa = V(), _pn = V(), _sw = new THREE.Quaternion();
export function presentPose(rig: GunRig, id: GunId, armL: THREE.Object3D, armR: THREE.Object3D) {
  const h = rig.holder, m = rig.models[id]; if (!m) return;
  h.position.copy(P_AT); h.quaternion.copy(PQ); h.scale.setScalar(1); h.updateMatrix();
  _pg.copy(GRIPV[id]).add(P_WRAP).applyMatrix4(h.matrix);   // lệch ra mặt trước báng cầm: lòng bàn tay úp từ ngoài vào
  _pf.copy(id === "pistol" ? PISTOL_L : (m.userData.fore as THREE.Vector3)).applyMatrix4(h.matrix);
  reach(armL, SH.l, _pg); reach(armR, SH.r, _pf);
  armL.quaternion.premultiply(_sw.setFromAxisAngle(_pa.copy(_pg).sub(SH.l).normalize(), -0.9));   // xoay quanh trục vai → bàn tay: đưa khuỷu ra ngoài, bàn tay vẫn ở đúng chỗ
  curlArm(armL, 1.5, 0.8); curlArm(armR, 1.3, 0.7);
  armL.userData.gk = armR.userData.gk = 1;
  gripHand(armL, _pa.set(0, 1, 0).applyQuaternion(PQ), _pn.set(1, 0, 0).applyQuaternion(PQ), 1, 1);
  gripHand(armR, _pa.set(0, 0, 1).applyQuaternion(PQ), _pn.set(0, 1, 0).applyQuaternion(PQ), 1, 1);
}
export function resetArms(armL: THREE.Object3D, armR: THREE.Object3D) { for (const a of [armL, armR]) { a.scale.y = 1; if (a.userData.elbow) a.userData.elbow.rotation.set(ELBOW_REST, 0, 0); curlArm(a, 0.9, 0.5); } }

/* ───── mốc bàn tay khi cầm lựu đạn ───── */
const GP = {
  rest: V(0.3, 0.85, 0.08), lrest: V(-0.3, 0.9, 0.12), hip: V(-0.18, 0.84, 0.22), chest: V(0.2, 1.12, 0.42), back: V(0.33, 1.52, -0.5), fwd: V(0.26, 1.38, 0.62), low: V(0.12, 0.88, 0.55),
  pin: V(0.13, 1.2, 0.43), pull: V(-0.14, 1.14, 0.28), lwind: V(-0.22, 1.28, 0.52),
};
const PULL = V(-0.27, -0.06, -0.15);
const SGP: Record<GunId, [number, number, number]> = { pistol: [-0.06, 0.05, 0.1], rifle: [0.05, 0.07, 0.12], sniper: [0.06, 0.06, 0.1] };   // chỗ tay trái kéo thanh trượt / khóa nòng (toạ độ súng)
const HO = V(-0.04, -0.02, 0);
const PISTOL_L = V(0.035, -0.11, -0.01), _pl = V();   // súng ngắn: tay trái đỡ dưới, bên trái báng
/** Chỗ lòng bàn tay phải ôm trên khẩu súng (giữa báng cầm, toạ độ súng): gốc súng nằm trên thân, báng thòng xuống dưới → bàn tay phải nằm ở báng chứ không ở thân súng. */
const GRIPV: Record<GunId, THREE.Vector3> = { pistol: V(0, -0.06, -0.01), rifle: V(0, -0.07, -0.01), sniper: V(0, -0.08, -0.03) }, _hr = V();                                                                                                                // tay nắm băng lệch khỏi tâm băng
const CB = V(0.38, 1.5, -0.3), CPS = V(0.34, 1.0, 0.3);                                                                                       // điểm tay vòng qua vai (súng sau lưng) · (súng ngắn ở hông)

/* ───── Đường đi của băng đạn + bàn tay trái khi nạp (u = 0..1) — dùng chung cho góc thứ ba và thứ nhất, toạ độ SÚNG ───── */
export interface RelOut { tl: number; mp: THREE.Vector3; hv: THREE.Vector3; magOn: boolean; rack: number }
export const newRelOut = (): RelOut => ({ tl: 0, mp: V(), hv: V(), magOn: true, rack: 0 });
const T1 = V(), T2 = V(), T3 = V();
/** [0-.12] nghiêng súng, tay trái nắm băng | [.12-.30] rút băng cũ, vứt | [.30-.48] tay xuống túi lấy băng mới | [.48-.72] đưa băng mới lên, nhét vào | [.72-.82] tay lên thân súng | [.82-.95] kéo khóa nòng | tay về ốp tay.
 *  po = vị trí túi băng đạn (toạ độ súng). */
export function reloadPose(m: THREE.Object3D, id: GunId, u: number, po: THREE.Vector3, o: RelOut) {
  const ud = m.userData, mb = ud.magHome as THREE.Vector3, fg = ud.fore as THREE.Vector3, tr = ud.travel as number, sg = SGP[id], hv = o.hv, mp = o.mp;
  const dn = T1.copy(mb); dn.y -= 0.24;
  o.tl = e3(cl(u, 0, 0.12)) * (1 - e3(cl(u, 0.74, 0.86)));
  o.rack = e3(cl(u, 0.82, 0.9)) * (1 - e3(cl(u, 0.92, 0.95)));
  if (u < 0.12) { mp.copy(mb); hv.lerpVectors(fg, T2.copy(mb).add(HO), e3(u / 0.12)); }
  else if (u < 0.3) { mp.lerpVectors(mb, dn, e3(cl(u, 0.12, 0.3))); hv.copy(mp).add(HO); }
  else if (u < 0.44) { hv.lerpVectors(T2.copy(dn).add(HO), po, e3(cl(u, 0.3, 0.44))); mp.copy(po); }
  else if (u < 0.48) { hv.copy(po); mp.copy(po); }
  else if (u < 0.6) { mp.lerpVectors(po, dn, e3(cl(u, 0.48, 0.6))); hv.copy(mp).add(HO); }
  else if (u < 0.72) { mp.lerpVectors(dn, mb, e3(cl(u, 0.6, 0.72))); hv.copy(mp).add(HO); }
  else if (u < 0.82) { mp.copy(mb); hv.lerpVectors(T2.copy(mb).add(HO), T3.set(...sg), e3(cl(u, 0.72, 0.82))); }
  else if (u < 0.95) { mp.copy(mb); hv.set(...sg); hv.z -= tr * o.rack; }
  else { mp.copy(mb); hv.lerpVectors(T3.set(...sg), fg, e3(cl(u, 0.95, 1))); }
  o.magOn = u < 0.3 || u >= 0.44;   // băng cũ đã vứt (.30) → tay rỗng đi lấy; có băng mới từ .44
}
/** Thanh trượt / khóa nòng: lùi khi bắn (súng ngắm: bẻ khóa nòng suốt thời gian chờ giữa 2 phát) và khi kéo lên đạn lúc nạp. */
export function slideK(id: GunId, rack: number) {
  if (id === "sniper") { const T = 1 / GUNS[2].rate; return Math.max(rack, W.cd > 0 ? Math.sin(Math.PI * Math.min(1, 1 - W.cd / T)) : 0); }
  return Math.max(rack, W.kick);
}

/* ───── đặt khẩu súng `type` ở vị trí w (0 = trên dây đeo / bao, 1 = sẵn sàng bắn): quỹ đạo cong vòng qua vai, súng xoay dần từ hướng đeo sang hướng bắn ───── */
const RP = V(), READYQ = new THREE.Quaternion(), K0 = V(), K5 = V(), Rf = V(), Lf = V();
function swingGun(rig: GunRig, type: GunId, w: number) {
  const G = rig.sgr[type]!, c = type === "pistol" ? CPS : CB, a = (1 - w) * (1 - w), b = 2 * (1 - w) * w, d = w * w, sc = rig.sscale[type]!, h = rig.holder;
  h.position.set(G.x * a + c.x * b + RP.x * d, G.y * a + c.y * b + RP.y * d, G.z * a + c.z * b + RP.z * d);
  h.quaternion.copy(rig.sq[type]!).slerp(READYQ, w); h.scale.setScalar(sc + (1 - sc) * w);
}
const slotOf = () => (W.nade ? "grenade" : GUNS[W.cur].id);

/** Giá súng đầy đủ của người chơi — gọi mỗi frame trước poseMe. Trả về độ nghiêng thân (rad, dương = chồm tới, âm = ngả ra sau). */
export function poseFull(e: Entity, rig: GunRig, armL: THREE.Object3D, armR: THREE.Object3D, dt: number, swing: number, gid?: GunId, nadeOn = false): number {   // gid: ép khẩu súng cầm (dùng cho màn intro, không phụ thuộc W.cur)
  const st = rig.st, id = gid ?? GUNS[W.cur].id, gr = gid ? nadeOn : W.nade, slot = gid ? (nadeOn ? "grenade" : gid) : slotOf(), held = rig.holder, nade = rig.nade!;
  const busy = MV.roll > 0 || MV.swimK > 0.5;
  const showSlung = (hand: GunId | null) => { for (const t of Object.keys(rig.slung) as GunId[]) { rig.slung[t]!.visible = t !== hand; rig.models[t]!.visible = t === hand; } };
  const showHooks = (n: number) => rig.hooks.forEach((h, i) => (h.visible = i < n));
  // hai tay bận (lăn / bơi): súng đeo ra sau lưng, lựu đạn móc hông
  if (busy) {
    showSlung(null); showHooks(W.grenades); nade.visible = false; st.handPrev = null; st.busy = true; st.lean = 0; st.leanS = 0; resetArms(armL, armR); gripHand(armL, AX, AX, 0, 1); gripHand(armR, AX, AX, 0, 1); return 0;
  }
  if (st.busy) { st.busy = false; st.swPrev = slot; if (!gr) { st.swOld = null; st.swNew = id; st.swT = 0; st.swOn = true; st.swS1 = 0; st.swLen = SWAP.reach + SWAP.draw; } }   // lăn / bơi xong: rút lại súng từ sau lưng
  // ---- theo dõi đổi súng ----
  if (st.swPrev === null) st.swPrev = slot;
  if (slot !== st.swPrev) {
    st.swPrev = slot;
    if (!gr) { st.swOld = st.handPrev; st.swNew = id; st.swT = 0; st.swOn = true; st.swS1 = st.swOld ? SWAP.stow : 0; st.swLen = st.swS1 + SWAP.reach + SWAP.draw; }
    else if (st.handPrev) { st.swOld = st.handPrev; st.swNew = st.handPrev; st.swT = 0; st.swOn = true; st.swS1 = SWAP.stow; st.swLen = SWAP.stow; }   // lấy lựu đạn: cất súng đang cầm về chỗ đeo trước
    else st.swOn = false;
  }
  if (st.swOn) {
    st.swT += dt;
    if (st.swT >= st.swLen) st.swOn = false;
    else if (st.swT < st.swS1) { st.swPh = 0; st.swU = st.swT / st.swS1; }
    else if (st.swT < st.swS1 + SWAP.reach) { st.swPh = 1; st.swU = (st.swT - st.swS1) / SWAP.reach; }
    else { st.swPh = 2; st.swU = (st.swT - st.swS1 - SWAP.reach) / SWAP.draw; }
  }
  const nadeHand = gr && !st.swOn;   // đã cất súng xong mới móc lựu đạn
  let lean = 0;

  if (nadeHand) {
    /* ───── LỰU ĐẠN ───── */
    const D = GRENADE.draw, PT = GRENADE.pin, TH = GRENADE.throwT, drawT = W.gDrawT, throwing = W.gThrowT > 0;
    const inHand = !(throwing && W.gThrown) && (drawT >= D * 0.45 || W.gHold || W.gAuto || throwing);
    let useL = false;
    if (throwing) {            // VUNG TAY: từ sau ra trước, người chồm theo
      const u = 1 - W.gThrowT / TH;
      if (u < 0.7) mix(Rf, GP.back, GP.fwd, e3(cl(u, 0, 0.7))); else mix(Rf, GP.fwd, GP.low, e3(cl(u, 0.7, 1)));
      lean = -0.42 + (0.3 + 0.42) * e3(cl(u, 0, 0.65)); if (u > 0.8) lean = 0.3 * (1 - e3(cl(u, 0.8, 1)));
      mix(Lf, GP.lwind, GP.lrest, e3(cl(u, 0, 1))); useL = true;
    } else if (W.gHold || W.gAuto) {   // giữ chuột: tay trái giật chốt rồi người ngả ra sau, tay phải vươn ra sau
      const u = Math.min(1, W.gHoldT / PT), wu = e3(cl(W.gHoldT, PT * 0.7, PT * 1.2));
      mix(Rf, GP.chest, GP.back, wu);
      if (u < 0.45) mix(Lf, GP.lrest, GP.pin, e3(cl(u, 0, 0.45)));         // tay trái với tới chốt
      else if (u < 0.7) mix(Lf, GP.pin, GP.pull, e3(cl(u, 0.45, 0.7)));    // giật chốt ra
      else mix(Lf, GP.pull, GP.lwind, e3(cl(u, 0.7, 1)));                   // dang ra giữ thăng bằng
      useL = true; lean = -0.42 * wu + 0.08 * Math.sin(Math.min(1, u / 0.5) * Math.PI);
    } else if (drawT < D) {    // MÓC TÚI: tay phải vươn sang hông trái, thò vào túi, rút lựu đạn lên ngực
      const u = Math.max(0, drawT) / D;
      if (u < 0.45) mix(Rf, GP.rest, GP.hip, e3(cl(u, 0, 0.45))); else mix(Rf, GP.hip, GP.chest, e3(cl(u, 0.45, 1)));
      lean = 0.2 * Math.sin(Math.min(1, u / 0.55) * Math.PI);
    } else Rf.copy(GP.chest);
    const k = Math.min(1, dt * 22); st.rp.lerp(Rf, k); if (useL) st.lp.lerp(Lf, k);
    nade.visible = inHand; (nade.userData.pin as THREE.Object3D).visible = !W.gPin;
    showSlung(null); showHooks(W.grenades - (inHand ? 1 : 0)); st.handPrev = null;
    const open = throwing && W.gThrown;
    curlArm(armR, open ? 0.3 : 0.95, 0.8); gripHand(armL, AX, AX, 0, dt); armR.userData.gk = 0;
    if (armR.userData.lph) nadeThumb(armR.userData.lph, !open);
    holdNade(armR, nade, st.rp);
    { nade.updateMatrix(); GP.pin.set(-0.04, 0.118, 0).applyMatrix4(nade.matrix); GP.pull.copy(GP.pin).add(PULL);}   // tay trái giật đúng vòng chốt
    if (useL) { reach(armL, SH.l, st.lp); curlArm(armL, 1.0, 0.8); } else { relax(armL, swing * 0.8, 0.05); curlArm(armL, 0.9, 0.5); }
  } else {
    /* ───── SÚNG: sẵn sàng bắn / nạp đạn / đổi súng ───── */
    nade.visible = false; showHooks(W.grenades); st.rp.copy(GP.rest);
    const ptA = Math.max(-1.2, Math.min(1.35, -e.pitch)) * 0.9, pt = ptA * e.aim + 0.04 * (1 - e.aim);   // e.pitch dương = nhìn xuống; chưa ngắm thì hạ nòng chếch xuống
    const ak = e.aim, pis = id === "pistol", xA = pis ? 0.12 : 0.18, yA = pis ? 0.1 : id === "rifle" ? 0.03 : 0.07, zA = pis ? 0.42 : id === "rifle" ? 0.3 : 0.3;   // ngắm: báng súng áp vai, thân súng ngang cằm, tay cầm báng cùi chỏ gập dưới sườn · chưa ngắm: súng ngang trước ngực
    RP.set(0.16 + (xA - 0.16) * ak, -0.2 + (yA + 0.2) * ak, 0.34 + (zA - 0.34) * ak).applyAxisAngle(AX, -pt);   // tay giữ nguyên chỗ cũ, thân súng được nâng lên ngang vai / cằm, báng nằm trong tay
    RP.y += 1.344; READYQ.setFromEuler(_e.set(-pt, 0, 0));   // đưa về toạ độ thân (vai ở y=1.344) + xoay súng theo góc ngẩng/cúi  ← dòng này trước đây bị nuốt vào comment nên súng nằm dưới đất
    let handType: GunId | null = id, magOn = true, rack = 0; const L = K5;
    const rel = !gr && W.reload > 0 ? Math.min(1, 1 - W.reload / W.reloadDur) : -1;
    if (st.swOn) {
      let kL = 0;
      if (st.swPh === 0) { handType = st.swOld; swingGun(rig, st.swOld!, 1 - e3(st.swU)); kL = 1 - e3(cl(st.swU, 0, 0.45)); }        // cất súng cũ: tay đưa súng về chỗ đeo
      else if (st.swPh === 1) { handType = null; held.position.lerpVectors(st.swOld ? rig.sgr[st.swOld]! : GP.rest, rig.sgr[st.swNew]!, e3(st.swU)); }   // tay (không) vươn ra sau tới chỗ súng mới
      else { handType = st.swNew; swingGun(rig, st.swNew, e3(st.swU)); kL = e3(cl(st.swU, 0.5, 1)); }                               // nắm báng, kéo súng từ sau lưng ra trước theo tay
      held.updateMatrix(); L.copy(GP.lrest);
      if (handType && kL > 0) L.lerp(K0.copy(handType === "pistol" ? PISTOL_L : (rig.models[handType]!.userData.fore as THREE.Vector3)).applyMatrix4(held.matrix), kL);
      lean = -0.14 * (st.swPh === 0 ? e3(st.swU) : st.swPh === 1 ? 1 : 1 - e3(st.swU));   // ngả người ra sau khi vươn tay lấy súng
    } else {
      const m = rig.models[id]!;
      let tl = 0; if (rel >= 0) tl = e3(cl(rel, 0, 0.12)) * (1 - e3(cl(rel, 0.74, 0.86)));
      held.position.copy(RP); held.position.x -= 0.06 * tl; held.position.y -= 0.08 * tl;
      held.rotation.set(-pt - 0.3 * tl, 0, -0.5 * tl); held.scale.setScalar(1); held.updateMatrix();   // nghiêng súng cho tay trái với tới băng đạn
      if (rel < 0) L.copy(pis ? PISTOL_L : (m.userData.fore as THREE.Vector3)).applyMatrix4(held.matrix);
      else {
        const po = _po.copy(POUCH).applyMatrix4(_inv.copy(held.matrix).invert()), o = _ro; reloadPose(m, id, rel, po, o);
        m.userData.mag.position.copy(o.mp); magOn = o.magOn; rack = o.rack; L.copy(o.hv).applyMatrix4(held.matrix);
        if (pis && rel > 0.95) L.lerp(_pl.copy(PISTOL_L).applyMatrix4(held.matrix), cl(rel, 0.95, 1));
        lean = 0.07 * o.tl;   // hơi gù xuống khi nạp đạn
      }
    }
    // hiện súng đang cầm / súng đeo; trả băng đạn về chỗ cũ ở các súng không đang nạp
    for (const t of Object.keys(rig.slung) as GunId[]) {
      const mm = rig.models[t]!, on = t === handType; mm.visible = on; rig.slung[t]!.visible = !on;
      if (!(on && rel >= 0 && !st.swOn)) { const mg = mm.userData.mag as THREE.Object3D; mg.position.copy(mm.userData.magHome as THREE.Vector3); mg.visible = true; }
      if (on) { if (rel >= 0 && !st.swOn) (mm.userData.mag as THREE.Object3D).visible = magOn; setSlide(mm, slideK(t, rack)); }
    }
    st.handPrev = handType;
    held.updateMatrix(); reach(armR, SH.r, handType && !(st.swOn && st.swPh === 1) ? _hr.copy(GRIPV[handType]).applyMatrix4(held.matrix) : held.position); reach(armL, SH.l, L); curlArm(armR, 1.5, 0.9); curlArm(armL, 1.4, 0.9);   // tay phải ôm báng, tay trái đỡ ốp tay
    {   // cổ tay: ngón vòng NGANG qua báng / ốp tay (chỉ khi đang giữ súng sẵn sàng; nạp đạn / đổi súng thì nhả ra để tay làm việc khác)
      const gk = st.swOn || rel >= 0 ? 0 : 1; _gqh.copy(held.quaternion);
      gripHand(armR, _ga.copy(GR_AXIS_R).applyQuaternion(_gqh), _gfc.copy(GR_FACE_R).applyQuaternion(_gqh), gk, dt);
      gripHand(armL, _ga.copy(pis ? GR_AXIS_R : GR_AXIS_L).applyQuaternion(_gqh), _gfc.copy(pis ? GR_FACE_PL : GR_FACE_L).applyQuaternion(_gqh), gk, dt);
    }
  }
  // làm mượt độ nghiêng thân
  st.leanS += (lean - st.leanS) * Math.min(1, dt * (nadeHand ? 16 : 10));
  st.lean = st.leanS;
  return st.leanS;
}
const _po = V(), _inv = new THREE.Matrix4(), _ro = newRelOut();
