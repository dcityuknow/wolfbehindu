import * as THREE from "three";
import { lookOf } from "../profile/look";
import { owns, profile } from "../profile/store";
import type { Item, Slot } from "../profile/types";
import { buildSoldier, mergeDef, nativeDef } from "../world/soldier";
import { attachGun, equipGun } from "../world/guns";
import { curlArm } from "../world/gunpose";
import { COLORS, SQUAD, GUNS, type GunId } from "../config";
import { W, MV, ROLL_T } from "../weaponState";
import { poseFull, e3, cl } from "../world/gunpose";
import { setFlash, type GunRig } from "../world/guns";
import type { Entity } from "../types";
import { makeHorseLive, horseRigReady, type HorseLive } from "../world/horses";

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
type K = "idle" | "run" | "shoot" | "runshoot" | "reload" | "roll" | "jump" | "runjump";
interface Act { k: K; t: number; dur: number }
interface Live { g: THREE.Group; s: ReturnType<typeof buildSoldier>; rig: GunRig; gid: GunId; act: Act; last: K; ph: number; spd: number; aim: number; kick: number; cd: number; flash: number; e: Entity; mounted: boolean; vy: number; jumping: boolean }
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
  return { g, s, rig, gid, act: { k: "idle", t: 0, dur: 0.6 }, last: "idle", ph: 0, spd: 0, aim: 0, kick: 0, cd: 0, flash: 0, e: { aim: 0, pitch: 0 } as Entity, mounted, vy: 0, jumping: false };
}
function pickAct(v: Live): Act {
  const after = v.last === "shoot" || v.last === "runshoot";
  let k: K;
  if (after && Math.random() < 0.45) k = "reload";
  else { const pool: K[] = ["run", "run", "runshoot", "shoot", "shoot", "jump", "runjump", ...(v.mounted ? [] : ["roll" as K]), "idle"]; do k = pool[Math.floor(Math.random() * pool.length)]; while (k === v.last); }
  v.last = k;
  const rl = Math.min(2.2, GUNS.find((q) => q.id === v.gid)!.reload);
  const dur = k === "idle" ? rnd(0.8, 1.5) : k === "run" ? rnd(2, 3.2) : k === "shoot" ? rnd(1.8, 2.6) : k === "runshoot" ? rnd(2, 3) : k === "reload" ? rl : k === "roll" ? ROLL_T : v.mounted ? 0.615 : 0.8;   // nhảy: 2·5.6/14 = 0,8 s như trong ván
  return { k, t: 0, dur };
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
    if (gid !== "rifle" || a.t % 0.9 < 0.55) { v.kick = 1; v.flash = 0.05; v.cd = gid === "rifle" ? 0.11 : gid === "pistol" ? 0.24 : 1.15; } else v.cd = 0.05;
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
  return jy;
}
export function disposeGroup(g: THREE.Object3D) { g.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); }); }

export interface AvatarView { /** mặc thử `sel` (null = chỉ đồ đang trang bị); `slot` quyết định loại súng cầm trên tay */ show(sel: Item | null, slot: Slot): void; dispose(): void }

/** `view` = khung chứa (đo kích thước), `cv` = canvas nằm trong đó. */
export function createAvatarView(view: HTMLElement, cv: HTMLCanvasElement): AvatarView {
  const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, 0.1, 50); cam.position.set(0, 1.15, 4.6); cam.lookAt(0, 0.95, 0);
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x303848, 1.7)); const sun = new THREE.DirectionalLight(0xffffff, 2.6); sun.position.set(2.5, 4, 3.5); scene.add(sun);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1.1, 40), new THREE.MeshBasicMaterial({ color: 0x1a2252, transparent: true, opacity: 0.8 })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
  const pivot = new THREE.Group(); scene.add(pivot);
  let avatar: THREE.Group | null = null, yaw = 0.5, drag = -1, idle = 0, vel = 0;   // vel = quán tính khi thả chuột
  let live: Live | null = null, horse: HorseLive | null = null, paused = false, resumeTimer = 0;   // paused: người chơi đang click giữ nhân vật đứng yên
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 28), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false })); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.012; scene.add(shadow);

  let mountedNow = false, seq = 0, closeUp = false;   // closeUp: xem thử MẮT → camera cận mặt, nhân vật đứng yên
  /** Khung hình theo chế độ: đứng (chỉ người) hay cưỡi ngựa (ngựa + người → camera lùi xa hơn, sàn rộng hơn). Đổi chế độ thì đặt lại góc xoay cho thấy rõ cả ngựa lẫn người. */
  const frame = (mounted: boolean) => {
    floor.visible = shadow.visible = !closeUp;
    if (closeUp) { cam.position.set(0, 1.6, 1.12); cam.lookAt(0, 1.51, 0); if (mounted !== mountedNow) { mountedNow = mounted; } return; }
    if (mounted) { cam.position.set(0, 1.9, 8.2); cam.lookAt(0, 1.5, 0); floor.scale.setScalar(1.9); }   // lùi xa hơn để thấy cả cú nhảy của ngựa + hào quang
    else { cam.position.set(0, 1.3, 5.3); cam.lookAt(0, 1.1, 0); floor.scale.setScalar(1); }   // lùi xa hơn một chút để thấy cả cú nhảy / lăn
    if (mounted !== mountedNow) { mountedNow = mounted; yaw = mounted ? 1.05 : 0.5; }
  };
  const show = (sel: Item | null, slot: Slot) => {
    const my = ++seq; closeUp = slot === "eyes";
    const L = lookOf(profile().equipped, owns, sel ? { slot: sel.slot, id: sel.id } : null);   // món chưa sở hữu: chỉ XEM THỬ, không ghi vào hồ sơ
    const put = (g: THREE.Group, mounted: boolean, lv: Live | null = null, hl: HorseLive | null = null) => { live = lv; horse?.dispose(); horse = hl; shadow.position.z = mounted ? 0.35 : 0; if (avatar) { pivot.remove(avatar); disposeGroup(avatar); } avatar = g; pivot.add(g); frame(mounted); };
    const standing = () => { const lv = makeLive(L, GUN_OF[slot] ?? "rifle"); put(lv.g, false, lv); };   // người đứng: dáng + hoạt ảnh góc thứ ba như trong ván
    if (slot !== "horse") { standing(); return; }
    // xem thử ngựa (nguyên con, kể cả bộ giáp): nhân vật NGỒI TRÊN NGỰA THẬT — ngựa phi, nhảy; người cầm súng đúng dáng góc thứ ba, vừa cưỡi vừa bắn
    const mount = (): boolean => {
      const hl = makeHorseLive(L.horse, L.saddle, L.horseSet); if (!hl) return false;
      const lv = makeLive(L, "rifle", true), root = new THREE.Group(); root.add(hl.root, lv.g);
      put(root, true, lv, hl); return true;
    };
    if (!mount()) { standing(); void horseRigReady().then((ok) => { if (ok && my === seq) mount(); }); }   // mô hình ngựa chưa nạp xong: hiện tạm người đứng, nạp xong thì lên ngựa
  };
  const size = () => { const r = view.getBoundingClientRect(); renderer.setSize(r.width, r.height, false); cam.aspect = r.width / Math.max(1, r.height); cam.updateProjectionMatrix(); };
  const ro = new ResizeObserver(size); ro.observe(view); size();
  cv.addEventListener("pointerdown", (e) => { drag = e.clientX; cv.setPointerCapture(e.pointerId); idle = 0; vel = 0; paused = true; clearTimeout(resumeTimer); });   // click → nhân vật dừng lại
  cv.addEventListener("pointermove", (e) => { if (drag >= 0) { vel = (e.clientX - drag) * 0.012; yaw += vel; drag = e.clientX; idle = 0; } });
  const resume = () => { paused = false; idle = 0; };
  const outside = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; };
  const up = (e: PointerEvent) => { drag = -1; if (e.pointerType === "touch") { clearTimeout(resumeTimer); resumeTimer = window.setTimeout(resume, 2500); } else if (outside(e)) resume(); };   // chuột: thả ngoài khung → tiếp tục · cảm ứng (không có "rê ra"): tự tiếp tục sau 2,5 s
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
  cv.addEventListener("pointerleave", (e) => { if (e.pointerType !== "touch" && drag < 0) resume(); });   // rê chuột ra khỏi nhân vật → tiếp tục chạy / nhảy / bắn
  let raf = 0, last = performance.now();
  const loop = (now: number) => { raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (now - last) / 1e3); last = now; idle += dt; if (live) {
      const jy = stepLive(live, dt, now / 1e3, paused || closeUp), k = 1 - Math.min(0.45, jy * 0.7);
      if (horse && avatar) { live.g.position.y += horse.step(dt, now / 1e3, live.spd, live.jumping, live.vy); avatar.position.y = jy; shadow.scale.set(1.7 * k, 3.6 * k, 1); }   // ngựa theo nhịp phi / nhảy; người ngồi đúng yên
      else shadow.scale.setScalar(k);
    }
    if (drag < 0 && Math.abs(vel) > 0.0004) { yaw += vel * dt * 60; vel *= Math.pow(0.9, dt * 60); } else if (closeUp && drag < 0) yaw = 0.3 + 0.32 * Math.sin(now / 1700);   // cận mặt: lắc nhẹ trái phải để thấy mắt ôm mặt + lấp lánh
    else if (drag < 0 && idle > 2 && !paused) yaw += dt * (live ? 0.3 : 0.5); pivot.rotation.y = yaw; renderer.render(scene, cam); };
  raf = requestAnimationFrame(loop);
  show(null, "outfit");
  return { show, dispose() { clearTimeout(resumeTimer); cancelAnimationFrame(raf); ro.disconnect(); renderer.dispose(); renderer.forceContextLoss?.(); } };
}
