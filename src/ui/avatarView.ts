import { PX } from "../world/vxutil";
import { buildMelee } from "../world/meleeModel";
import { MeleeAnimator } from "../world/meleePose";
import { MELEE_SLOTS } from "../profile/meleeShapes";
import * as THREE from "three";
import { BARE_HAT, lookOf } from "../profile/look";
import { owns, profile } from "../profile/store";
import type { Item, Slot } from "../profile/types";
import { buildSoldier, mergeDef, nativeDef } from "../world/soldier";
import { attachGun, equipGun } from "../world/guns";
import { curlArm, presentPose } from "../world/gunpose";
import { COLORS, SQUAD, GUNS, type GunId } from "../config";
import { W, MV, ROLL_T } from "../weaponState";
import { poseFull, e3, cl } from "../world/gunpose";
import { setFlash, type GunRig } from "../world/guns";
import type { Entity } from "../types";
import { makeHorseLive, horseRigReady, type HorseLive } from "../world/horses";
import type { ExprOpt } from "../world/robloxHead";

/**
 * Nhân vật 3D dùng chung cho PHÒNG THAY ĐỒ và CHỢ: xoay bằng chuột, mặc đồ đang trang bị + món đang xem thử.
 * Dùng một renderer riêng (không đụng tới cảnh game).
 */
export const GUN_OF: Partial<Record<Slot, "pistol" | "rifle" | "sniper">> = { gunPistol: "pistol", gunRifle: "rifle", gunSniper: "sniper" };

/** Dựng người lính với bộ `L` (xem profile/look.ts), cầm súng `gid` ở dáng hạ thấp như Bot đi tuần (characters.ts). */
export function makeAvatar(L: ReturnType<typeof lookOf>, gid: "pistol" | "rifle" | "sniper", mounted = false): THREE.Group {
  const def = mergeDef(nativeDef(SQUAD[0]), L);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  const s = buildSoldier(def, mat, COLORS[0]), g = s.g;
  const rig = attachGun(g, gid, false, def.pack ? -0.30 : -0.16, L.guns); equipGun(rig, gid);
  const th = -0.75; s.armL.rotation.set(th, 0, 0.3); s.armR.rotation.set(th, 0, -0.3);
  for (const a of [s.armL, s.armR]) { a.userData.elbow.rotation.x = -1.0; curlArm(a, 1.4, 0.8); }
  rig.pivot.rotation.x = 0.1; rig.pivot.position.y = 1.204;
  if (mounted) {   // dáng ngồi yên: giống hệt nhánh cưỡi ngựa trong ván (characters.ts) — đùi đưa ra trước và dạng sang hai bên thân ngựa, gối gập
    s.legL.rotation.set(-1.1, 0, -0.9); s.legR.rotation.set(-1.1, 0, 0.9);
    for (const l of [s.legL, s.legR]) { const kn = l.userData.knee; if (kn) kn.rotation.x = 1.1; }
  }
  return g;
}

/* ───── NHÂN VẬT SỐNG: dùng đúng bộ tư thế góc thứ ba của game (giá súng đầy đủ + poseFull trong gunpose.ts) ─────
 * Tự diễn ngẫu nhiên: đứng cầm súng · chạy · chạy + bắn · bắn · nhảy · nạp đạn · lăn. Click vào nhân vật → dừng (về dáng đứng cầm súng); rê chuột ra khỏi → tiếp tục. */
type K = "slash" | "idle" | "run" | "shoot" | "runshoot" | "reload" | "roll" | "jump" | "runjump";
interface Act { k: K; t: number; dur: number }
interface Live { /** xem ba lô: không mang vũ khí, đứng yên, tay buông */ bare?: boolean; melee?: { w: THREE.Group; anim: MeleeAnimator; step: number }; trail?: number; shot: boolean; g: THREE.Group; s: ReturnType<typeof buildSoldier>; rig: GunRig; gid: GunId; act: Act; last: K; ph: number; spd: number; aim: number; kick: number; cd: number; flash: number; e: Entity; mounted: boolean; vy: number; jumping: boolean }
const HIP = 0.75, JUMP_SCALE = 0.6, REST: Act = { k: "idle", t: 0, dur: 1e9 };   // JUMP_SCALE: nhảy thấp hơn trong ván để đầu không vượt khung hình
const LOWPTS: [number, number, number][] = [[0, 1.7, 0.1], [0, 0.75, -0.25], [0, 1.3, -0.25]];
const _v = new THREE.Vector3();
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const bendKnees = (s: ReturnType<typeof buildSoldier>) => { for (const l of [s.legL, s.legR]) { const a = l.rotation.x, k = l.userData.knee as THREE.Object3D | undefined; if (k) k.rotation.x = Math.max(0, a) * 1.1 + (a < -0.9 ? -(a + 0.9) * 1.3 : 0) + 0.04; } };

export function makeLive(L: ReturnType<typeof lookOf>, gid: GunId, mounted = false): Live {
  const def = mergeDef(nativeDef(SQUAD[0]), L);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  const s = buildSoldier(def, mat, COLORS[0]), g = s.g; g.rotation.order = "YXZ";
  const rig = attachGun(g, gid, true, def.pack ? -0.30 : -0.16, L.guns);   // full = cùng giá súng như người chơi trong ván
  // vệt đạn màu đang mặc / xem thử: chớp lửa nòng của MÔ HÌNH NÀY đổi sang đúng màu đó (vật liệu riêng — không đụng bản dùng chung trong ván)
  if (L.trail != null) for (const m of Object.values(rig.models)) { const fl = m?.userData.flash as THREE.Mesh | undefined; if (fl) fl.material = new THREE.MeshBasicMaterial({ color: L.trail, transparent: true, opacity: 0.95, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }); }
  return { trail: L.trail ?? undefined, shot: false, g, s, rig, gid, act: { k: "idle", t: 0, dur: 0.6 }, last: "idle", ph: 0, spd: 0, aim: 0, kick: 0, cd: 0, flash: 0, e: { aim: 0, pitch: 0 } as Entity, mounted, vy: 0, jumping: false };
}
function pickAct(v: Live): Act {
  const after = v.last === "shoot" || v.last === "runshoot";
  let k: K;
  if (v.melee) {   // cận chiến: đứng → chém (lần lượt các nhát combo) → chạy
    k = v.last === "idle" ? "slash" : v.last === "slash" ? "run" : "idle"; v.last = k;
    if (k === "slash") { v.melee.anim.play(-(v.melee.step++ % 3)); return { k, t: 0, dur: 1.7 }; }
    return { k, t: 0, dur: rnd(1.5, 2.5) };
  }
  if (after && Math.random() < 0.45) k = "reload";
  else { const pool: K[] = v.trail != null ? ["shoot", "shoot", "shoot", "runshoot", "runshoot", "run", ...(v.mounted ? [] : ["roll" as K]), "idle"] : ["run", "run", "runshoot", "shoot", "shoot", "jump", "runjump", ...(v.mounted ? [] : ["roll" as K]), "idle"]; do k = pool[Math.floor(Math.random() * pool.length)]; while (k === v.last); }   // có vệt đạn: bắn nhiều hơn để thấy rõ vệt + tia lửa
  v.last = k;
  const rl = Math.min(2.2, GUNS.find((q) => q.id === v.gid)!.reload);
  const dur = k === "idle" ? rnd(0.8, 1.5) : k === "run" ? rnd(2, 3.2) : k === "shoot" ? rnd(1.8, 2.6) : k === "runshoot" ? rnd(2, 3) : k === "reload" ? rl : k === "roll" ? ROLL_T : v.mounted ? 0.615 : 0.8;   // nhảy: 2·5.6/14 = 0,8 s như trong ván
  return { k, t: 0, dur };
}
/** Cho nhân vật cầm vũ khí cận chiến (cùng cách gắn như trong ván — gameplay/meleeView.ts). */
function holdMelee(v: Live, type: number, k: number) {
  const w = buildMelee(type, k); v.g.add(w);
  const { armL, armR, legL, legR, hip, head } = v.s; Object.assign(v.g.userData, { armL, armR, legL, legR, hip, head });   // MeleeAnimator tìm khớp tay / chân ở đây (như characters.ts) — thiếu là lỗi, khung hình đứng im
  v.rig.holder.visible = false; v.melee = { w, anim: new MeleeAnimator(type), step: 0 }; for (const s of Object.values(v.rig.slung)) s!.visible = false; v.trail = undefined;   // không bắn vệt đạn khi cầm vũ khí cận chiến
}
/** Vũ khí lạnh đeo trên người khi xem mục CẬN CHIẾN: đại kiếm · thương · lưỡi hái sau lưng, song dao hai bên hông. Món đang cầm trên tay thì không đeo nữa. */
const BACK_CARRY: { type: number; x: number; y: number; z: number; rz: number }[] = [
  { type: 5, x: 0.02, y: 1.06, z: -0.23, rz: Math.PI - 0.62 },   // đại kiếm: chuôi trên vai phải, mũi chúc sang trái
  { type: 4, x: 0, y: 1.14, z: -0.31, rz: 0.62 },                // thương: bắt chéo, mũi lên phía vai trái
  { type: 2, x: -0.04, y: 1.12, z: -0.38, rz: -0.12 },           // lưỡi hái: gần thẳng đứng ngoài cùng
];
function wearMelee(g: THREE.Group, held: number, skins: Record<number, number> | undefined) {
  const add = (type: number, x: number, y: number, z: number, rz: number, ry: number, scale: number) => {
    const w = buildMelee(type, skins?.[type] ?? 0, true), mid = new THREE.Box3().setFromObject(w).getCenter(new THREE.Vector3());
    const inner = new THREE.Group(), outer = new THREE.Group();
    w.position.y = -mid.y; w.rotation.y = ry; inner.add(w); inner.scale.setScalar(scale); inner.rotation.z = rz;
    outer.add(inner); outer.position.set(x, y, z); g.add(outer);
  };
  for (const c of BACK_CARRY) if (c.type !== held) add(c.type, c.x, c.y, c.z, c.rz, 0, 0.85);
  if (held !== 3) for (const s of [1, -1]) add(3, s * 0.29, 0.66, -0.03, Math.PI + s * 0.22, Math.PI / 2, 0.85);
}
/** Một khung hình: chọn / kết thúc hành động, đặt chân + thân + tay giống animateCrew / poseMe (characters.ts), tay cầm súng qua poseFull. Trả về độ cao nhảy (cho bóng dưới chân). */
function stepLive(v: Live, dt: number, t: number, paused: boolean): number {
  const { s, rig, gid, g } = v;
  v.act.t += dt;
  const busyAct = v.act.k === "jump" || v.act.k === "runjump" || v.act.k === "roll";   // nhảy / lăn đang dở thì cho xong (≤ 0,8 s) rồi mới đứng yên
  if (paused) { if ((!busyAct || v.act.t >= v.act.dur) && v.act.dur < 1e8) v.act = { ...REST }; }
  else if (v.act.t >= v.act.dur || v.act.dur > 1e8) v.act = pickAct(v);   // hết hành động (hoặc vừa thả chuột sau khi bị dừng) → chọn hành động ngẫu nhiên kế tiếp
  const a = v.act, k = a.k;
  const moving = k === "run" || k === "runshoot" || k === "runjump", aiming = k === "shoot" || k === "runshoot", jumping = k === "jump" || k === "runjump", rolling = k === "roll", reloading = k === "reload";
  v.spd += ((moving ? (v.mounted ? 12 : 4.8) : 0) - v.spd) * Math.min(1, dt * 8);
  v.aim += ((aiming ? 1 : 0) - v.aim) * Math.min(1, dt * 9);
  const jy = jumping ? Math.max(0, v.mounted ? 8 * a.t - 13 * a.t * a.t : 5.6 * a.t - 7 * a.t * a.t) * JUMP_SCALE : 0;   // cưỡi ngựa: vận tốc nhảy 8, trọng lực 26 như trong ván
  v.jumping = jumping; v.vy = v.mounted ? 8 - 26 * a.t : 0;
  // bắn: tần suất theo từng loại súng (AK xả từng loạt, súng ngắn lẻ tẻ, súng ngắm chậm)
  v.kick = Math.max(0, v.kick - dt * 7); v.cd = Math.max(0, v.cd - dt); v.flash = Math.max(0, v.flash - dt);
  if (aiming && v.aim > 0.8 && v.cd <= 0) {
    if (gid !== "rifle" || a.t % 0.9 < 0.55) { v.kick = 1; v.flash = 0.05; v.shot = true; v.cd = gid === "rifle" ? 0.11 : gid === "pistol" ? 0.24 : 1.15; } else v.cd = 0.05;
  }
  setFlash(rig.models[gid], v.flash > 0 && aiming);
  // chân: vung theo nhịp chạy (trên không chỉ còn 30% biên độ như trong ván)
  const kk = Math.min(1, v.spd / 3) * (jy > 0.18 ? 0.3 : 1); v.ph += Math.min(v.spd, 8) * dt * 2.3;
  const sw = Math.sin(v.ph) * 0.8 * kk;
  s.legL.rotation.set(sw, 0, 0); s.legR.rotation.set(-sw, 0, 0); bendKnees(s);
  s.hip.rotation.y = -sw * 0.2; s.hip.rotation.z = Math.sin(v.ph) * 0.035 * kk;
  if (v.mounted) { s.legL.rotation.set(-1.1, 0, -0.9); s.legR.rotation.set(-1.1, 0, 0.9); for (const l of [s.legL, s.legR]) { const kn = l.userData.knee; if (kn) kn.rotation.x = 1.1; } s.hip.rotation.set(0, 0, 0); }   // ngồi yên: đùi đưa ra trước + dạng hai bên, gối gập (giống nhánh cưỡi trong characters.ts)
  // tay + súng: poseFull đọc W / MV toàn cục của ván → mượn tạm rồi trả lại nguyên vẹn
  const sv = [W.reload, W.reloadDur, W.kick, W.cd, MV.roll, MV.swimK];
  W.reload = reloading ? Math.max(0.001, a.dur - a.t) : 0; W.reloadDur = a.dur; W.kick = v.kick; W.cd = gid === "sniper" ? v.cd : 0; MV.roll = rolling ? 0.5 : 0; MV.swimK = 0;
  v.e.aim = v.aim; v.e.pitch = 0.04 * Math.sin(t * 1.3);
  rig.pivot.visible = true;
  const gl = poseFull(v.e, rig, s.armL, s.armR, dt, sw, gid);
  [W.reload, W.reloadDur, W.kick, W.cd, MV.roll, MV.swimK] = sv as [number, number, number, number, number, number];
  // thân: ngả / chồm theo thao tác súng (rút súng, nạp đạn…) + giật nhẹ khi bắn; giữ nguyên chỗ hông khi nghiêng
  let lean = gl - 0.04 * v.kick;
  g.rotation.x = lean; g.scale.y = 1; g.position.set(0, HIP * (1 - Math.cos(lean)) + (v.mounted ? 0 : jy), -HIP * Math.sin(lean));
  if (rolling) {   // lăn (Shift): chồm → co người → lộn trọn một vòng → bật dậy — y hệt poseMe
    const ru = Math.min(1, a.t / ROLL_T), tuck = e3(cl(ru, 0.08, 0.3)) * (1 - e3(cl(ru, 0.85, 1)));
    lean = 2 * Math.PI * e3(cl(ru, 0.08, 0.92)) + 0.45 * Math.sin(Math.PI * cl(ru, 0, 0.2));
    g.rotation.x = lean; g.scale.y = 1 - 0.22 * tuck; g.position.set(0, HIP * (1 - Math.cos(lean)), -HIP * Math.sin(lean));
    s.hip.rotation.set(0, 0, 0);
    s.legL.rotation.x = s.legR.rotation.x = -1.55 * tuck;
    const ax = -1.3 - 1.5 * (1 - tuck); s.armL.rotation.set(ax, 0, -0.12); s.armR.rotation.set(ax, 0, 0.12);
    bendKnees(s); rig.pivot.visible = false;
    g.updateMatrixWorld(true);
    const al = s.legL.rotation.x, fy = HIP - HIP * Math.cos(al), fz = -HIP * Math.sin(al); let mn = 1e9;
    for (const [x, y, z] of [...LOWPTS, [0.14, fy, fz], [-0.14, fy, fz]] as [number, number, number][]) { _v.set(x, y, z).applyMatrix4(g.matrixWorld); if (_v.y < mn) mn = _v.y; }
    g.position.y += 0.04 - mn;   // điểm thấp nhất (đầu / lưng / chân) vừa chạm sàn
  }
  if (v.melee) {   // cầm vũ khí cận chiến đúng dáng như trong ván
    v.melee.anim.apply(g, v.melee.w, { dt, speed: v.spd, legs: !v.mounted, stowed: rolling });
    v.rig.pivot.visible = false;   // cận chiến: cất HẾT đồ súng (súng đeo lưng, bao súng, túi đạn, lựu đạn)
  } else if (v.bare) {   // xem ba lô: không vũ khí, hai tay buông xuôi
    v.rig.pivot.visible = false;
    for (const [arm, sx] of [[s.armL, -1], [s.armR, 1]] as const) {
      arm.rotation.set(0, 0, sx * 0.08); arm.userData.elbow.rotation.x = -0.12; (arm.userData.hand as THREE.Object3D).quaternion.identity(); curlArm(arm, 0.4, 0.4);
    }
  }
  return jy;
}

/** Bệ trưng bày: đế kim loại tối, vòng đèn vàng + xanh và cột sáng mờ (chỉ cho thẻ mô phỏng của CHỢ). Mặt bệ ở y = 0. */
function makePodium() {
  const g = new THREE.Group(), spin = new THREE.Group(); g.add(spin);
  const metal = new THREE.MeshStandardMaterial({ color: 0x1b2533, roughness: 0.45, metalness: 0.6 });
  const glow = (color: number, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const gold = glow(0xffc25c), cyan = glow(0x46d9ff);
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, y: number, to: THREE.Object3D = g) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; to.add(m); return m; };
  const ring = (r0: number, r1: number, mat: THREE.Material, y: number, to: THREE.Object3D = g, from = 0, len = Math.PI * 2) => { add(new THREE.RingGeometry(r0, r1, 72, 1, from, len), mat, y, to).rotation.x = -Math.PI / 2; };
  add(new THREE.CylinderGeometry(0.66, 0.72, 0.07, 56), metal, -0.035);
  add(new THREE.CylinderGeometry(0.82, 0.88, 0.09, 12), metal, -0.115);
  ring(0.5, 0.535, gold, 0.004); ring(0.6, 0.64, gold, 0.005); ring(0, 0.5, glow(0x2a6f9a, 0.22), 0.002);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    ring(0.7, 0.79, cyan, -0.068, g, a + 0.08, Math.PI / 4 - 0.16);
    const lamp = add(new THREE.BoxGeometry(0.05, 0.055, 0.02), gold, -0.115); lamp.position.set(Math.sin(a) * 0.852, -0.115, Math.cos(a) * 0.852); lamp.rotation.y = a;
  }
  for (let i = 0; i < 3; i++) ring(0.93, 0.945, glow(0x46d9ff, 0.55), -0.16, spin, (i * Math.PI * 2) / 3, 1.5);
  ring(1.01, 1.018, glow(0x46d9ff, 0.25), -0.16);
  // cột sáng: ảnh dải chuyển sắc đậm ở chân, tắt dần lên trên
  const cv = document.createElement("canvas"); cv.width = 4; cv.height = 64;
  const c = cv.getContext("2d")!, gr = c.createLinearGradient(0, 64, 0, 0); gr.addColorStop(0, "rgba(255,200,110,.55)"); gr.addColorStop(1, "rgba(255,200,110,0)"); c.fillStyle = gr; c.fillRect(0, 0, 4, 64);
  const tex = new THREE.CanvasTexture(cv), beam = glow(0xffffff, 0.45); beam.map = tex;
  add(new THREE.CylinderGeometry(0.69, 0.62, 0.42, 56, 1, true), beam, 0.21);
  return {
    g,
    step(dt: number) { spin.rotation.y += dt * 0.5; },
    dispose() { tex.dispose(); g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); },
  };
}

/* ───── MẶT SỐNG khi xem thử MẮT (chợ / phòng thay đồ): chớp mắt tự nhiên (thỉnh thoảng chớp đôi), mắt đảo nhìn quanh, đầu hơi nghiêng theo ánh nhìn,
 * và luân phiên các cảm xúc (vui · ngạc nhiên · giận · buồn · tinh nghịch · buồn ngủ · sợ · cười híp mắt). Chuyển cảm xúc mượt (nội suy), bấm vào nhân vật để đổi ngay cảm xúc kế tiếp. ───── */
const EMOTIONS: { name: string; o: ExprOpt; hold: number }[] = [
  { name: "neutral", o: {}, hold: 2.4 },
  { name: "happy", o: { eo: 0.82, bl: 0.5, br: 0.5, curve: 0.95, open: 0.3, w: 2.6, teeth: 1 }, hold: 2.6 },
  { name: "surprised", o: { eo: 1.42, bl: 1, br: 1, open: 0.9, w: 1.3, curve: 0, pupil: 0.8, ba: -0.2 }, hold: 2.0 },
  { name: "angry", o: { eo: 0.72, ba: 0.85, curve: -0.5, open: 0.18, teeth: 1, w: 2.2, vein: 0.8 }, hold: 2.4 },
  { name: "sad", o: { eo: 0.74, ba: -0.75, curve: -0.75, w: 1.5, tear: 0.9, gy: -0.5 }, hold: 2.8 },
  { name: "smug", o: { eo: 0.66, bl: 0.9, br: -0.1, skew: 0.9, curve: 0.7, w: 2.1 }, hold: 2.4 },
  { name: "sleepy", o: { eo: 0.3, curve: 0.05, open: 0.55, w: 1.6, gy: -0.3 }, hold: 2.8 },
  { name: "scared", o: { eo: 1.36, ba: -0.85, sweat: 0.95, open: 0.5, curve: -0.35, w: 1.7, pupil: 0.62 }, hold: 2.2 },
  { name: "laugh", o: { eo: 0.34, bl: 0.4, br: 0.4, open: 1, curve: 1, w: 3.1, teeth: 1 }, hold: 2.4 },
];
const EXPR_KEYS: (keyof ExprOpt)[] = ["eo", "gx", "gy", "bl", "br", "ba", "open", "w", "curve", "skew", "teeth", "sweat", "tear", "vein", "pupil"];
const EXPR_NEUTRAL: Record<string, number> = { eo: 1, gx: 0, gy: 0, bl: 0, br: 0, ba: 0, open: 0, w: 1.7, curve: 0.2, skew: 0, teeth: 0, sweat: 0, tear: 0, vein: 0, pupil: 1 };
interface FaceAnim { cur: Record<string, number>; idx: number; hold: number; blinkIn: number; blinkT: number; again: boolean; gazeIn: number; gx: number; gy: number; t: number }
function newFaceAnim(): FaceAnim { return { cur: { ...EXPR_NEUTRAL }, idx: 0, hold: EMOTIONS[0].hold, blinkIn: rnd(1.2, 2.6), blinkT: -1, again: false, gazeIn: rnd(0.6, 1.6), gx: 0, gy: 0, t: 0 }; }
function stepFace(f: FaceAnim, s: ReturnType<typeof buildSoldier>, dt: number) {
  f.t += dt; f.hold -= dt;
  if (f.hold <= 0) { f.idx = (f.idx + 1) % EMOTIONS.length; f.hold = EMOTIONS[f.idx].hold; }
  const em = EMOTIONS[f.idx].o, k = Math.min(1, dt * 7);
  // ánh nhìn: thỉnh thoảng đảo sang điểm mới (saccade), cảm xúc nào có hướng nhìn riêng (buồn → nhìn xuống) thì theo cảm xúc đó
  f.gazeIn -= dt; if (f.gazeIn <= 0) { f.gazeIn = rnd(0.7, 2.2); f.gx = rnd(-0.85, 0.85); f.gy = rnd(-0.35, 0.4); }
  for (const key of EXPR_KEYS) {
    let tg = (em as Record<string, number | undefined>)[key] ?? EXPR_NEUTRAL[key];
    if (key === "gx") tg = f.gx; else if (key === "gy" && em.gy === undefined) tg = f.gy;
    f.cur[key] += (tg - f.cur[key]) * (key === "gx" || key === "gy" ? Math.min(1, dt * 14) : k);
  }
  // chớp mắt: ~0,17 s khép–mở, cách nhau 1,8–4,5 s, 22% chớp đôi
  f.blinkIn -= dt; if (f.blinkIn <= 0 && f.blinkT < 0) { f.blinkT = 0; f.again = Math.random() < 0.22; }
  let bl = 0; if (f.blinkT >= 0) { f.blinkT += dt; const u = f.blinkT / 0.17; bl = u >= 1 ? 0 : Math.sin(Math.PI * u); if (u >= 1) { f.blinkT = -1; f.blinkIn = f.again ? 0.12 : rnd(1.8, 4.5); f.again = false; } }
  const c = f.cur, breathe = Math.sin(f.t * 1.6) * 0.012;
  s.expr?.({ eo: Math.max(0.06, c.eo * (1 - 0.96 * bl) + breathe), gx: c.gx, gy: c.gy, pupil: c.pupil, bl: c.bl, br: c.br, ba: c.ba, open: Math.max(0, c.open + (c.open > 0.4 ? Math.sin(f.t * 9) * 0.03 : 0)), w: c.w, curve: c.curve, skew: c.skew, teeth: c.teeth, sweat: c.sweat, tear: c.tear, vein: c.vein, t: f.t });
  const hd = s.head; if (hd) { hd.rotation.y += (c.gx * 0.16 + Math.sin(f.t * 0.7) * 0.05 - hd.rotation.y) * Math.min(1, dt * 4); hd.rotation.x += (-c.gy * 0.1 + (c.ba < -0.3 ? 0.07 : 0) + Math.sin(f.t * 1.1) * 0.025 - hd.rotation.x) * Math.min(1, dt * 4); hd.rotation.z += (Math.sin(f.t * 0.5) * 0.03 + c.skew * 0.05 - hd.rotation.z) * Math.min(1, dt * 3); }
}
export function disposeGroup(g: THREE.Object3D) { g.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); }); }

/** Điểm neo trên mô hình (toạ độ pixel trong khung) để thẻ xem trước kẻ đường chú thích. */
export type AnchorName = "head" | "gun" | "armor" | "back";
export type Anchors = Record<AnchorName, { x: number; y: number }>;
/** `stage` = thẻ mô phỏng của CHỢ: bệ phát sáng, đèn viền, tự diễn động tác (tắt được bằng nút để đứng trưng bày), xoay 360° bằng nút, phóng to được. */
export interface AvatarOpts { stage?: boolean; onAnchors?: (a: Anchors) => void }
export interface AvatarView { /** bật / tắt diễn động tác · xoay 360° · đổi mức phóng to · về góc nhìn đầu (chỉ dùng cho `stage`) */ setAction(on: boolean): void; setSpin(on: boolean): void; zoom(): void; reset(): void; /** mặc thử `sel` (một món, nhiều món cùng lúc — mỗi slot một món —, hoặc null = chỉ đồ đang trang bị); `slot` = mục đang xem: quyết định loại súng cầm trên tay + chế độ cận mặt */ show(sel: Item | Item[] | null, slot: Slot): void; dispose(): void }

/** `view` = khung chứa (đo kích thước), `cv` = canvas nằm trong đó. */
export function createAvatarView(view: HTMLElement, cv: HTMLCanvasElement, opts: AvatarOpts = {}): AvatarView {
  const stage = !!opts.stage, FRONT = 0.32;
  let acting = true, spinning = false, zoomStep = 0;
  const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, 0.1, 50); cam.position.set(0, 1.15, 4.6); cam.lookAt(0, 0.95, 0);
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x303848, 1.7)); const sun = new THREE.DirectionalLight(0xffffff, 2.6); sun.position.set(2.5, 4, 3.5); scene.add(sun);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1.1, 40), new THREE.MeshBasicMaterial({ color: 0x1a2252, transparent: true, opacity: 0.8 })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
  const podium = stage ? makePodium() : null;
  if (podium) {
    scene.remove(floor); scene.add(podium.g);
    const rimL = new THREE.DirectionalLight(0x4fd8ff, 2.2); rimL.position.set(-3, 2.2, -2.5);
    const rimR = new THREE.DirectionalLight(0xffb45a, 1.9); rimR.position.set(3, 1.6, -2);
    scene.add(rimL, rimR);
  }
  const pivot = new THREE.Group(); scene.add(pivot);
  let avatar: THREE.Group | null = null, yaw = 0.5, drag = -1, idle = 0, vel = 0;   // vel = quán tính khi thả chuột
  let live: Live | null = null, horse: HorseLive | null = null, paused = false, resumeTimer = 0;   // paused: người chơi đang click giữ nhân vật đứng yên
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 28), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false })); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.012; scene.add(shadow);

  /* ───── vệt đạn + tia lửa tóe ra từ nòng, cùng màu vệt đạn đang xem thử (giống trong ván: world/fx.ts) ───── */
  const fxGeo = new THREE.BoxGeometry(1, 1, 1);
  const trs = Array.from({ length: 8 }, () => { const m = new THREE.Mesh(fxGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending })); m.visible = false; m.frustumCulled = false; scene.add(m);
    const c = new THREE.Mesh(fxGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false })); m.add(c); return { m, c, t: 0, o: new THREE.Vector3(), d: new THREE.Vector3() }; });
  const sps = Array.from({ length: 48 }, () => { const m = new THREE.Mesh(fxGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending })); m.visible = false; m.frustumCulled = false; scene.add(m); return { m, v: new THREE.Vector3(), t: 0, t0: 1, s: 0.03 }; });
  let tri = 0, spi = 0;
  const TR_LIFE = 0.32, TR_LEN = 2.3, _o = new THREE.Vector3(), _d = new THREE.Vector3();
  const shotFx = (lv: Live) => {
    const gun = lv.rig.models[lv.gid]; if (!gun || lv.trail == null) return;
    scene.updateMatrixWorld(true);
    _o.copy(gun.userData.muzzle as THREE.Vector3).applyMatrix4(gun.matrixWorld); gun.getWorldDirection(_d);
    const o = trs[tri++ % trs.length]; o.t = TR_LIFE; o.o.copy(_o); o.d.copy(_d); (o.m.material as THREE.MeshBasicMaterial).color.setHex(lv.trail); o.m.visible = true;
    for (let k = 0; k < 9; k++) { const p = sps[spi++ % sps.length]; (p.m.material as THREE.MeshBasicMaterial).color.setHex(lv.trail); p.m.position.copy(_o);
      p.v.set((Math.random() - 0.5) * 1.6, Math.random() * 1.3 + 0.2, (Math.random() - 0.5) * 1.6).addScaledVector(_d, 1.2 + Math.random() * 2.2);
      p.t = p.t0 = 0.22 + Math.random() * 0.22; p.s = 0.022 + Math.random() * 0.03; p.m.scale.setScalar(p.s); p.m.visible = true; }
  };
  const stepFx = (dt: number) => {
    for (const o of trs) { if (o.t <= 0) continue; o.t -= dt; if (o.t <= 0) { o.m.visible = false; continue; }
      const u = 1 - o.t / TR_LIFE, head = TR_LEN * Math.min(1, u * 1.7), tail = Math.max(0, head - TR_LEN * 0.45), len = Math.max(0.01, head - tail);
      o.m.position.copy(o.o).addScaledVector(o.d, (head + tail) / 2); o.m.lookAt(_d.copy(o.m.position).add(o.d)); o.m.scale.set(0.06, 0.06, len); o.c.scale.set(0.34, 0.34, 1);
      (o.m.material as THREE.MeshBasicMaterial).opacity = 0.75 * (1 - u * u); }
    for (const p of sps) { if (p.t <= 0) continue; p.t -= dt; if (p.t <= 0) { p.m.visible = false; continue; }
      p.v.y -= 4.5 * dt; p.m.position.addScaledVector(p.v, dt); p.m.scale.setScalar(p.s * (0.4 + 0.6 * p.t / p.t0)); (p.m.material as THREE.MeshBasicMaterial).opacity = Math.min(1, p.t / p.t0 * 1.6); }
  };

  let backView = false;
  let mountedNow = false, seq = 0, closeUp = false, faceAnim: FaceAnim | null = null;   // closeUp: xem thử MẮT → camera cận mặt, nhân vật đứng yên
  /** Khung hình theo chế độ: đứng (chỉ người) hay cưỡi ngựa (ngựa + người → camera lùi xa hơn, sàn rộng hơn). Đổi chế độ thì đặt lại góc xoay cho thấy rõ cả ngựa lẫn người. */
  const frame = (mounted: boolean) => {
    floor.visible = shadow.visible = !closeUp;
    if (podium) podium.g.visible = !closeUp;
    if (closeUp) { cam.position.set(0, 1.6, 1.12); cam.lookAt(0, 1.51, 0); if (mounted !== mountedNow) { mountedNow = mounted; } return; }
    if (mounted) { cam.position.set(0, 1.9, 8.2); cam.lookAt(0, 1.5, 0); floor.scale.setScalar(1.9); }   // lùi xa hơn để thấy cả cú nhảy của ngựa + hào quang
    else { cam.position.set(0, 1.3, 5.3); cam.lookAt(0, 1.1, 0); floor.scale.setScalar(1); }   // lùi xa hơn một chút để thấy cả cú nhảy / lăn
    if (stage) fit(mounted);
    if (mounted !== mountedNow) { mountedNow = mounted; yaw = mounted ? 1.05 : stage ? FRONT : 0.5; }
  };
  /** Khung hình của thẻ trưng bày: lùi camera theo tỉ lệ khung để cả người (hoặc ngựa) lẫn bệ luôn lọt vào, chừa chỗ cho tiêu đề và hàng nút. */
  function fit(mounted: boolean) {
    const tan = Math.tan((cam.fov * Math.PI) / 360), w = mounted ? 3.3 : 1.95, hi = mounted ? 4.6 : 3.2;
    const dist = (Math.max(hi / (2 * tan), w / (2 * tan * cam.aspect))) * [1, 0.8, 0.66][zoomStep];
    const ty = (mounted ? 1.35 : 0.98) + zoomStep * (mounted ? 0.2 : 0.22);
    cam.position.set(0, ty + dist * 0.17, dist); cam.lookAt(0, ty, 0);
    podium?.g.scale.setScalar(mounted ? 1.75 : 1);
  }
  const show = (sel: Item | Item[] | null, slot: Slot) => {
    const my = ++seq; closeUp = slot === "eyes"; faceAnim = closeUp ? newFaceAnim() : null;
    const picks = sel ? (Array.isArray(sel) ? sel : [sel]) : [];
    const L = lookOf(profile().equipped, owns, picks.map((i) => ({ slot: i.slot, id: i.id })));   // món chưa sở hữu: chỉ XEM THỬ, không ghi vào hồ sơ
    if (slot === "hair") L.def.hat = { ...BARE_HAT };   // xem tóc: luôn bỏ mũ (chỉ trong khung xem)
    // ba lô chỉ để trang trí cảnh nhảy dù: chỉ hiện khi đang ở mục Ba lô (phòng thay đồ) hoặc đang xem thử một chiếc ba lô (chợ)
    const bare = slot === "back";
    if (!bare && !picks.some((i) => i.slot === "back")) L.def.pack = null;
    // súng cầm trên tay: mục súng đang xem; không thì khẩu súng chọn thử gần nhất (để skin súng đã chọn không biến mất khi sang mục khác)
    const heldGun: GunId = GUN_OF[slot] ?? ([...picks].reverse().map((i) => GUN_OF[i.slot]).find(Boolean) as GunId | undefined) ?? "rifle";
    const wantHorse = !closeUp && picks.some((i) => i.slot === "horse");   // đã chọn thử ngựa thì giữ nhân vật ngồi trên ngựa khi xem mục khác
    const put = (g: THREE.Group, mounted: boolean, lv: Live | null = null, hl: HorseLive | null = null) => { live = lv; horse?.dispose(); horse = hl; shadow.position.z = mounted ? 0.35 : 0; if (avatar) { pivot.remove(avatar); disposeGroup(avatar); } avatar = g; pivot.add(g); frame(mounted); };
    // đang ở mục vũ khí cận chiến: cầm món đang xem thử, không thì món đang trang bị (bỏ trang bị = mẫu mặc định)
    const mi = (MELEE_SLOTS as readonly string[]).indexOf(slot), tried = picks.find((i) => i.slot === slot)?.look;
    const withMelee = (lv: Live) => {
      lv.bare = bare;
      if (mi >= 0) { holdMelee(lv, mi, tried?.t === "melee" ? tried.k : L.melee?.[mi] ?? 0); wearMelee(lv.g, mi, L.melee); }
      return lv;
    };
    if (bare !== backView) { backView = bare; yaw = bare ? Math.PI + 0.5 : 0.5; vel = 0; idle = 0; }
    const standing = () => { const lv = withMelee(makeLive(L, heldGun)); put(lv.g, false, lv); };   // người đứng: dáng + hoạt ảnh góc thứ ba như trong ván
    if (slot !== "horse" && !wantHorse) { standing(); return; }
    // xem thử ngựa (nguyên con, kể cả bộ giáp): nhân vật NGỒI TRÊN NGỰA THẬT — ngựa phi, nhảy; người cầm súng đúng dáng góc thứ ba, vừa cưỡi vừa bắn
    const mount = (): boolean => {
      const hl = makeHorseLive(L.horse, L.saddle, L.horseSet); if (!hl) return false;
      const lv = withMelee(makeLive(L, heldGun, true)), root = new THREE.Group(); root.add(hl.root, lv.g);
      put(root, true, lv, hl); return true;
    };
    if (!mount()) { standing(); void horseRigReady().then((ok) => { if (ok && my === seq) mount(); }); }   // mô hình ngựa chưa nạp xong: hiện tạm người đứng, nạp xong thì lên ngựa
  };
  const size = () => { const r = view.getBoundingClientRect(); renderer.setSize(r.width, r.height, false); cam.aspect = r.width / Math.max(1, r.height); cam.updateProjectionMatrix(); if (stage && !closeUp) fit(mountedNow); };
  const marks: Anchors = { head: { x: 0, y: 0 }, gun: { x: 0, y: 0 }, armor: { x: 0, y: 0 }, back: { x: 0, y: 0 } };
  const mark = (name: AnchorName, obj: THREE.Object3D, x: number, y: number, z: number) => {
    _v.set(x, y, z).applyMatrix4(obj.matrixWorld).project(cam);
    marks[name].x = ((_v.x + 1) / 2) * view.clientWidth; marks[name].y = ((1 - _v.y) / 2) * view.clientHeight;
  };
  const anchors = (lv: Live) => {
    scene.updateMatrixWorld(); cam.updateMatrixWorld();
    mark("head", lv.g, 0.18, 1.88, 0.1); mark("armor", lv.g, -0.12, 1.02, 0.2); mark("back", lv.g, 0.3, 1.2, -0.25);
    const gun = lv.rig.models[lv.gid]; if (gun) mark("gun", gun, 0, 0.02, 0.2);
    opts.onAnchors!(marks);
  };
  const ro = new ResizeObserver(size); ro.observe(view); size();
  cv.addEventListener("pointerdown", (e) => { if (faceAnim) { faceAnim.idx = (faceAnim.idx + 1) % EMOTIONS.length; faceAnim.hold = EMOTIONS[faceAnim.idx].hold; faceAnim.blinkIn = Math.min(faceAnim.blinkIn, 0.15); } drag = e.clientX; cv.setPointerCapture(e.pointerId); idle = 0; vel = 0; paused = true; clearTimeout(resumeTimer); });   // click → nhân vật dừng lại
  cv.addEventListener("pointermove", (e) => { if (drag >= 0) { vel = (e.clientX - drag) * 0.012; yaw += vel; drag = e.clientX; idle = 0; } });
  const resume = () => { paused = false; idle = 0; };
  const outside = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; };
  const up = (e: PointerEvent) => { drag = -1; if (e.pointerType === "touch") { clearTimeout(resumeTimer); resumeTimer = window.setTimeout(resume, 2500); } else if (outside(e)) resume(); };   // chuột: thả ngoài khung → tiếp tục · cảm ứng (không có "rê ra"): tự tiếp tục sau 2,5 s
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
  cv.addEventListener("pointerleave", (e) => { if (e.pointerType !== "touch" && drag < 0) resume(); });   // rê chuột ra khỏi nhân vật → tiếp tục chạy / nhảy / bắn
  let raf = 0, last = performance.now();
  const loop = (now: number) => { raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (now - last) / 1e3); last = now; idle += dt; if (live) {
      const jy = stepLive(live, dt, now / 1e3, paused || closeUp || !acting || !!live.bare), k = 1 - Math.min(0.45, jy * 0.7); 
      if (stage && !live.melee && live.act.k === "idle") presentPose(live.rig, live.gid, live.s.armL, live.s.armR);
      if (horse && avatar) { live.g.position.y += horse.step(dt, now / 1e3, live.spd, live.jumping, live.vy); avatar.position.y = jy; shadow.scale.set(1.7 * k, 3.6 * k, 1); }   // ngựa theo nhịp phi / nhảy; người ngồi đúng yên
      else shadow.scale.setScalar(k);
      if (faceAnim && closeUp) stepFace(faceAnim, live.s, dt);   // xem mắt: chớp mắt + đảo mắt + đổi cảm xúc
    }
    if (drag < 0 && Math.abs(vel) > 0.0004) { yaw += vel * dt * 60; vel *= Math.pow(0.9, dt * 60); } else if (closeUp && drag < 0) yaw = 0.3 + 0.32 * Math.sin(now / 1700);   // cận mặt: lắc nhẹ trái phải để thấy mắt ôm mặt + lấp lánh
    else if (stage && drag < 0) {   // trưng bày: đứng nghiêng nhẹ qua lại quanh góc chính diện; bật 360° thì xoay trọn vòng
      if (spinning) yaw += dt * 0.7;
      else if (idle > 2 && !paused) { const tg = (mountedNow ? 1.05 : FRONT) + 0.22 * Math.sin(now / 2600); yaw += Math.atan2(Math.sin(tg - yaw), Math.cos(tg - yaw)) * Math.min(1, dt * 2.5); }
    }
    else if (drag < 0 && idle > 2 && !paused) yaw += dt * (live ? 0.3 : 0.5); pivot.rotation.y = yaw; podium?.step(dt); if (live?.shot) { live.shot = false; shotFx(live); } stepFx(dt); if (live && opts.onAnchors) anchors(live); renderer.render(scene, cam); };
  raf = requestAnimationFrame(loop);
  show(null, "outfit");
  return { show,
    setAction(on) { acting = on; paused = false; },
    setSpin(on) { spinning = on; paused = false; idle = 0; vel = 0; },
    zoom() { zoomStep = (zoomStep + 1) % 3; if (!closeUp) fit(mountedNow); },
    reset() { zoomStep = 0; vel = 0; idle = 0; yaw = mountedNow ? 1.05 : FRONT; if (!closeUp) fit(mountedNow); },
    dispose() { clearTimeout(resumeTimer); cancelAnimationFrame(raf); ro.disconnect(); podium?.dispose(); renderer.dispose(); renderer.forceContextLoss?.(); } };
}
