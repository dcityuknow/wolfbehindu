import { bossRadius } from "../gameplay/awakeState";
import { t } from "../i18n";
import { silenceHatFx } from "./hatFx";
import * as THREE from "three";
import { scene } from "./scene";
import { wallsNear } from "./map";
import { pushFromLogs } from "./debris";
import { walkable, canStep, groundAt, swimmable, pushFromTerrainWalls } from "./island";
import { randomNavPoint } from "./nav";
import { buildSoldier, defOf } from "./soldier";
import { attachGun, type GunRig } from "./guns";
import { poseFull, curlArm, reach, SH } from "./gunpose";
import { layDown, standUp, pickPose } from "./corpse";
import { beginDying, beginPlayerDying, tickDying, tickHit, cancelHit, defaultHit, type HitInfo } from "./hitreact";
import { bloodPool } from "./fx";
import { COLORS, NAMES, SQUAD, PLAYERS, GUNS, COMBAT, GRENADE, type GunId } from "../config";
import { W, MV, ROLL_T } from "../weaponState";
import { G } from "../state";
import { netDriven, NET } from "../net/state";
import { isRiding } from "./riders";
import type { Entity, Body } from "../types";
import { applyLooks, skinsFor } from "../profile/apply";
import { tickGhost } from "./ghostFx";

/** Người lính voxel (soldier.ts): quân phục rằn ri riêng cho từng người, băng tay màu nhận diện, nhãn tên phía trên đầu. */
/** Trong trận không đeo ba lô — ba lô chỉ là trang trí cho cảnh nhảy dù / sảnh. */
const matchDef = (i: number) => ({ ...defOf(SQUAD[i]), pack: undefined });
export function makeCrew(i: number) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  const { g, armL, armR, legL, legR, hip, head, face } = buildSoldier(matchDef(i), mat, COLORS[i]);
  const c = document.createElement("canvas"); c.width = 128; c.height = 32; const x = c.getContext("2d")!;
  x.font = "bold 22px system-ui"; x.textAlign = "center"; x.fillStyle = "rgba(0,0,0,.55)"; x.fillRect(4, 3, 120, 26); x.fillStyle = "#fff"; const label = NET.named.has(i) ? NAMES[i] : i === G.slot ? NAMES[0] : i === 0 ? "Alpha" : NAMES[i]; let fs = 22; for (; fs > 11; fs--) { x.font = "bold " + fs + "px system-ui"; if (x.measureText(label).width <= 112) break; } x.fillText(label, 64, 24);   // nhãn: "Bạn" luôn là lính của CHÍNH MÌNH (PvP: slot của tôi có thể ≠ 0)
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true })); tag.scale.set(0.95, 0.24, 1); tag.position.y = 2.25; tag.renderOrder = 5; g.add(tag);
  // Dấu chấm than đỏ to trên đầu người đang gọi họp (ẩn mặc định)
  const ac = document.createElement("canvas"); ac.width = ac.height = 128; const ax = ac.getContext("2d")!;
  ax.font = "900 120px system-ui"; ax.textAlign = "center"; ax.textBaseline = "middle"; ax.lineWidth = 14; ax.strokeStyle = "#fff"; ax.strokeText("!", 64, 70); ax.fillStyle = "#ff1e1e"; ax.fillText("!", 64, 70);
  const alert = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(ac), depthTest: false, transparent: true })); alert.scale.set(1.5, 1.5, 1); alert.position.y = 3.3; alert.renderOrder = 6; alert.visible = false; g.add(alert);
  Object.assign(g.userData, { alert, m: mat, mats: [mat], legL, legR, hip, head, armL, armR, tag, face, painT: 0, ph: 0, lx: 0, lz: 0 });
  scene.add(g);
  return g;
}
/** Súng đồng đội cầm (chỉ để trang trí — Bot đi tuần, không bắn). Người chơi [0] cầm súng đang chọn trong weaponState. */
/** Súng chính của từng bot: AK (rifle) hoặc súng ngắm (sniper). Bot nào cầm sniper còn đeo AK để đổi súng khi địch lại gần; ai cũng có lựu đạn (hostile.ts). */
export const BOT_GUNS: GunId[] = ["rifle", "sniper", "rifle", "rifle", "sniper", "rifle"];
applyLooks();   // ngoại hình từ hồ sơ (khách / ví) + skin Bot ngẫu nhiên — phải có TRƯỚC khi dựng 11 người lính
export const entities: Entity[] = Array.from({ length: PLAYERS }, (_, i) => {
  const g = makeCrew(i); g.visible = false;
  const gid = i === G.slot ? GUNS[W.cur].id : BOT_GUNS[(i - 1 + (i < G.slot ? 1 : 0)) % BOT_GUNS.length]; g.userData.gunId = gid;
  attachGun(g, gid, true, matchDef(i).pack ? -0.30 : -0.16, skinsFor(i));   // CẢ 11 người dùng giá súng đầy đủ + poseFull (tay phải ôm báng, tay trái đỡ ốp tay) — cùng tư thế như cảnh intro
  return { i, g, x: 0, z: 0, rot: 0, vy: 0, y: 0, dead: false, out: false, wait: 0, tx: 0, tz: 0, seat: -1, px: NaN, pz: NaN, hp: COMBAT.botHp, stun: 0, aim: 0, pitch: 0, kick: 0, rel: 0, flash: 0 };
});
export const bodies: Body[] = [];
/** Dựng lại cả 11 người lính theo ngoại hình hiện hành (applyLooks() xong mới gọi). Dùng khi bắt đầu ván — đổi ví / đổi đồ ở phòng thay đồ. Giữ nguyên vị trí, hướng, hiển thị, khẩu súng đang cầm. */
export function rebuildOne(e: Entity) {
  const old = e.g, vis = old.visible, gid = (old.userData.gunId ?? (e.i === G.slot ? GUNS[W.cur].id : BOT_GUNS[Math.max(0, e.i - 1) % BOT_GUNS.length])) as GunId;
  scene.remove(old);
  const g = makeCrew(e.i); g.visible = vis; g.position.copy(old.position); g.rotation.y = old.rotation.y; g.userData.gunId = gid;
  attachGun(g, gid, true, matchDef(e.i).pack ? -0.30 : -0.16, skinsFor(e.i));
  e.g = g;
}
export function rebuildCrew() { for (const e of entities) rebuildOne(e); }
export const me = () => entities[G.slot];
export const suitMat = (g: THREE.Group) => g.userData.m as THREE.MeshStandardMaterial;

export function spawnAll() {
  for (const e of entities) {
    if (e.dead || e.out) continue;
    const [x, z] = randomNavPoint(); e.x = x; e.z = z; e.y = groundAt(x, z); e.px = NaN;
    e.tx = e.x; e.tz = e.z; e.g.visible = true;
  }
}
/** Đẩy thực thể ra khỏi tường/đồ vật (vòng tròn bán kính .5 vs hộp AABB), rồi giữ trong địa hình: không lội xuống biển/ao, không trèo vách cao hơn 1 khối (trừ khi đang nhảy). */
export function collide(e: Entity) {
  for (const [cx, cz, w, d] of wallsNear(e.x, e.z)) {
    const nx = Math.max(cx - w / 2, Math.min(e.x, cx + w / 2)), nz = Math.max(cz - d / 2, Math.min(e.z, cz + d / 2));
    let dx = e.x - nx, dz = e.z - nz, l = Math.hypot(dx, dz);
    if (l < 0.5) { if (l < 1e-4) { dx = 1; dz = 0; l = 1; } e.x += (dx / l) * (0.5 - l); e.z += (dz / l) * (0.5 - l); }
  }
  pushFromLogs(e, e.y, 0.35);
  constrain(e);
}
function constrain(e: Entity) {
  const swim = e.i === G.slot && !G.ghost;                                  // chỉ người chơi bơi được (Bot ở trên đất liền)
  if (Number.isNaN(e.px) || Math.hypot(e.x - e.px, e.z - e.pz) > 3) {      // dịch chuyển / lần đầu: chỉ cần đứng trên đất liền (hoặc trong vùng bơi)
    if (!walkable(e.x, e.z) && !(swim && swimmable(e.x, e.z))) {
      for (let r = 1; r < 40; r++) for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2, x = e.x + Math.cos(a) * r, z = e.z + Math.sin(a) * r; if (walkable(x, z)) { e.x = x; e.z = z; r = 99; break; } }
    }
    e.px = e.x; e.pz = e.z; return;
  }
  const ey = e.i !== G.slot && e.y > groundAt(e.px, e.pz) + 0.05 ? e.y + 0.6 : e.y;   // Bot đang nhảy leo được bậc 2 khối (người chơi dùng đúng độ cao thật)
  if (!canStep(e.px, e.pz, ey, e.x, e.z, swim)) {
    if (canStep(e.px, e.pz, ey, e.x, e.pz, swim)) e.z = e.pz;              // trượt dọc vách / mép vùng bơi
    else if (canStep(e.px, e.pz, ey, e.px, e.z, swim)) e.x = e.px;
    else { e.x = e.px; e.z = e.pz; }
  }
  // NGƯỜI CHƠI: giữ khoảng cách ~0,34 m với vách địa hình (canStep chỉ xét 1 điểm) → mắt không dí sát vách, không bị nhìn xuyên (Bot giữ nguyên để A* không kẹt).
  if (swim) {
    const ref = Math.max(groundAt(e.x, e.z), e.y), P: [number, number] = [e.x, e.z];
    if (pushFromTerrainWalls(P, ref, 0.34) && walkable(P[0], P[1]) && canStep(e.px, e.pz, ey, P[0], P[1], swim)) { e.x = P[0]; e.z = P[1]; }
  }
  e.px = e.x; e.pz = e.z;
}
const gray = (g: THREE.Group) => { suitMat(g).color.setHex(0x8a8a8a); g.userData.tag.visible = false; silenceHatFx(g.userData.head); };   // xác không còn bốc lửa / giật điện từ nón hiệu ứng
/** Đánh dấu người chơi `i` đã chết: Bot thành xác tại chỗ; người chơi thật thành hồn ma + để lại xác. */
/** main.ts gán: người chơi bị giết -> kết thúc ván (tránh import vòng với gameplay). */
export const deathHooks = { selfKilled: () => {} };
/** Xác của CHÍNH người chơi (nằm ngang, xám, tâm xác ngay chỗ ngã — cùng kiểu với xác Bot). Tạo nếu chưa có; luôn đặt lại đúng chỗ người chơi đang đứng. */
export function ownCorpse(): Body {
  const e = entities[G.slot];
  let b = bodies.find((x) => x.own);
  if (!b) { const g = makeCrew(e.i); gray(g); b = { x: e.x, z: e.z, g, own: true }; bodies.push(b); }
  b.x = e.x; b.z = e.z;
  if (b.pose === undefined) { const u = e.g.userData; b.pose = (u.downPose ?? pickPose()) as number; b.yaw = (u.downYaw ?? (Math.random() - 0.5) * 1.2) as number;   // cùng tư thế với lúc avatar gục xuống
    bloodPool(e.x, e.z, e.rot, 1.1); }
  layDown(b.g, e.x, e.z, e.rot, b.pose, b.yaw!, !!matchDef(e.i).pack);
  b.g.userData.face?.(2 + (b.pose % 3));   // mặt người chết: nhắm mắt há miệng / mắt chữ X lè lưỡi / trợn mắt kinh hoàng
  return b;
}
/** Cảnh chết của CHÍNH người chơi: avatar quỳ → đổ theo hướng đạn (góc thứ ba nhìn thấy; góc thứ nhất camera đi theo, xem camera.ts). Gọi từ deathSeq.beginDeath. */
export function startOwnDeath() {
  const e = entities[G.slot], u = e.g.userData;
  for (const m of u.mats as THREE.Material[]) { m.transparent = false; m.opacity = 1; }   // (markDead đã làm mờ thành hồn ma — đang diễn cảnh chết thì phải đặc)
  const r = beginPlayerDying(e, !!matchDef(e.i).pack);
  const b = bodies.find((x) => x.own); if (b) { b.pose = u.downPose; b.yaw = u.downYaw; }
  return r;
}
/** Hết cảnh chết: đưa avatar về trạng thái bình thường (đứng thẳng, màu gốc). */
export function restoreAvatar() {
  const e = entities[G.slot], u = e.g.userData; if (!u.dying && u.downPose === undefined) return;
  reviveEntity(e); u.finalSnap = undefined; u.layered = false; suitMat(e.g).color.setHex(0xffffff);
}
/** Ngã xuống (ngất / chết): chọn tư thế ngẫu nhiên, bỏ súng. Gọi mỗi khung hình khi còn ngất để giữ đúng chỗ. */
export function layEntity(e: Entity) {
  const u = e.g.userData; if (u.downPose === undefined) { u.downPose = pickPose(); u.downYaw = (Math.random() - 0.5) * 1.2; }
  layDown(e.g, e.x, e.z, e.rot, u.downPose, u.downYaw, !!matchDef(e.i).pack);
  u.face?.(e.dead ? 2 + (u.downPose % 3) : 5);   // chết: biểu cảm chết · ngất: nhắm mắt
}
/** Hết ngất: đứng dậy. */
export function reviveEntity(e: Entity) { cancelHit(e.g); e.g.userData.dying = undefined; e.g.userData.downPose = undefined; e.g.userData.face?.(0); standUp(e.g, e.rot); }
export function markDead(i: number, toast: (m: string) => void) {
  if (G.dead.has(i)) return;
  G.dead.add(i);
  const e = entities[i];
  if (i === G.slot) {
    G.ghost = true;
    ownCorpse();
    toast(t("toast.killed"));
    deathHooks.selfKilled();
  } else {
    e.dead = true; const u = e.g.userData, lh = u.lastHit as { info: HitInfo; at: number } | undefined; u.lastHit = undefined;
    if (G.phase === "play" && e.g.visible && e.seat < 0) {   // đang giao tranh và có người nhìn thấy: giật theo vùng trúng → khuỵu quỳ → gục (ngửa / sấp / nghiêng), súng rời tay, rồi máu loang
      const info = lh && performance.now() - lh.at < 600 ? lh.info : defaultHit(e, me());
      u.tag.visible = false;
      beginDying(e.g, { x: e.x, y: e.y, z: e.z, rot: e.rot, pack: !!matchDef(e.i).pack, info, land: () => bloodPool(e.x, e.z, e.rot, 1), done: () => gray(e.g) });
    } else { layEntity(e); gray(e.g); bloodPool(e.x, e.z, e.rot, 1); }   // chết khi không ai thấy (họp, tải ván…): nằm ngay, không cần diễn
    bodies.push({ x: e.x, z: e.z, g: e.g });
  }
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Hoạt ảnh: đi bộ vung chân; hai tay luôn cầm súng (hạ súng khi đi tuần, giơ ngắm khi bắn/ngắm, cúi xuống khi nạp đạn). */
/** Gập khớp gối theo góc đùi: chân đạp ra sau thì gối gập (gót hất lên), đùi co lên ngực (lăn) thì gối gập sâu. */
function setElbows(u: any, x: number, c: number) { for (const a of [u.armL, u.armR]) { a.userData.elbow.rotation.x = x; curlArm(a, c, 0.8); } }
function bendKnees(u: any) { for (const l of [u.legL, u.legR]) { const a = l.rotation.x, k = l.userData.knee; if (k) k.rotation.x = Math.max(0, a) * 1.1 + (a < -0.9 ? -(a + 0.9) * 1.3 : 0) + 0.04; } }
/** TƯ THẾ NGỒI (họp quanh lửa): hông đã được seats.ts hạ xuống mặt ghế → đùi nằm ngang về phía trước (hơi dạng), gối gập 90° cho cẳng chân buông xuống,
 *  hai tay (KHÔNG cầm gì — súng / đồ đeo lưng ẩn hết) đặt nhẹ lên đùi, mỗi người một chút khác nhau (độ dạng chân, vị trí tay, nhịp thở) cho đỡ như tượng. */
const _st = new THREE.Vector3();
function sitPose(e: Entity, u: any, t: number) {
  const v = (e.i * 0.61803) % 1, spread = 0.07 + v * 0.1, br = Math.sin(t * 1.7 + e.i * 1.9) * 0.006;
  u.legL.rotation.set(-1.5, spread * 0.5, -spread); u.legR.rotation.set(-1.5, -spread * 0.5, spread);
  for (const l of [u.legL, u.legR]) { const kn = l.userData.knee; if (kn) kn.rotation.x = 1.5 + 0.06; }
  if (u.hip) { u.hip.rotation.y = 0; u.hip.rotation.z = 0; }
  // Ngồi họp: KHÔNG đeo ba lô; thay vào đó hai súng (AK + súng ngắm) vắt chéo sau lưng như lúc đi tuần, hai bàn tay không đặt trên đùi.
  const gr = u.gunRig as GunRig | undefined;
  if (gr) {
    gr.pivot.visible = gr.extra.visible = true; gr.holder.visible = false;   // súng đang cầm trên tay thì ẩn, súng đeo lưng thì hiện
    for (const k of Object.keys(gr.models) as GunId[]) gr.models[k]!.visible = false;
    if (gr.nade) gr.nade.visible = false;
    if (!u.sitFix) {   // vào tư thế ngồi: bỏ ba lô → kéo hai súng áp sát lưng (lúc đứng chúng được dời ra sau để tránh ba lô)
      u.sitFix = true;
      const pk = (e.g as THREE.Object3D).getObjectByName("pack"); if (pk) pk.visible = false;
      u.sitPack = !!pk;
      if (pk) for (const k of ["rifle", "sniper"] as GunId[]) { const sl = gr.slung[k]; if (sl) sl.position.z += 0.14; }
    }
    for (const k of ["rifle", "sniper", "pistol"] as GunId[]) { const sl = gr.slung[k]; if (sl) sl.visible = true; }
  }
  const hz = 0.1 + ((v * 3) % 1) * 0.16, hx = 0.17 + ((v * 5) % 1) * 0.07;                           // tay đặt gần gối hay gần bụng tuỳ người
  for (const [arm, sx] of [[u.armL, -1], [u.armR, 1]] as [THREE.Object3D, number][]) {
    reach(arm, sx < 0 ? SH.l : SH.r, _st.set(sx * hx, 0.885 + br, hz));
    const h = arm.userData.hand as THREE.Object3D | undefined; if (h) h.quaternion.identity(); arm.userData.gk = 0;
    curlArm(arm, 0.55, 0.3);
  }
}
export function animateCrew(dt: number, t: number) {
  for (const e of entities) {
    const u = e.g.userData;
    if (u.dying) { tickDying(e.g, dt); continue; }   // đang gục: hoạt ảnh quỳ → đổ do hitreact.ts điều khiển hoàn toàn
    if (u.painT > 0 && !e.dead && e.stun <= 0) { u.painT -= dt; if (u.painT <= 0) u.face?.(0); }   // nét mặt đau sau khi trúng đạn rồi trở lại bình thường
    if (e.dead || e.stun > 0) continue;
    const sp = dt > 0 ? Math.hypot(e.x - u.lx, e.z - u.lz) / dt : 0; u.lx = e.x; u.lz = e.z;
    const rid = e.i === G.slot ? MV.riding : isRiding(e.i), k = rid ? 0 : Math.min(1, sp / 3) * (e.i === G.slot && e.y - groundAt(e.x, e.z) > 0.3 ? 0.3 : 1); u.ph += Math.min(sp, 8) * dt * 2.3;
    const isMe = e.i === G.slot && G.phase === "play" && !G.ghost && e.seat < 0, back = isMe && e.legBack ? -1 : 1;   // đi lùi: chân đạp ngược chiều
    const sw = Math.sin(u.ph) * 0.8 * k * back, br = Math.sin(t * 2 + e.i) * 0.03;
    u.legL.rotation.x = sw; u.legR.rotation.x = -sw; u.legL.rotation.y = u.legR.rotation.y = u.legL.rotation.z = u.legR.rotation.z = 0; bendKnees(u);   // trả chân về thẳng hàng (tư thế cưỡi ngựa bên dưới dạng chân bằng rotation.z — không reset thì xuống ngựa chân vẫn dạng)
    if (rid) {   // cưỡi ngựa: hông ngồi trên yên, đùi đưa ra trước + dạng rộng vắt qua hai bên thân ngựa (thân ngựa rộng ~0,7 m), gối gập, bàn chân đặt ở bàn đạp ngoài thân — không xuyên vào ngựa
      u.legL.rotation.set(-1.1, 0, -0.9); u.legR.rotation.set(-1.1, 0, 0.9);
      for (const l of [u.legL, u.legR]) { const kn = l.userData.knee; if (kn) kn.rotation.x = 1.1; }
    }
    const sat = e.seat >= 0;
    if (!sat && u.sitFix) {   // đứng dậy: trả ba lô, trả vị trí súng đeo, cho súng cầm tay hiện lại
      u.sitFix = false;
      const pk = (e.g as THREE.Object3D).getObjectByName("pack"); if (pk) pk.visible = true;
      const rg = u.gunRig as GunRig | undefined;
      if (rg) { rg.holder.visible = true; if (u.sitPack) for (const k of ["rifle", "sniper"] as GunId[]) { const sl = rg.slung[k]; if (sl) sl.position.z -= 0.14; } }
    }
    if (sat) sitPose(e, u, t);
    // thân (e.rot) xoay theo chuột, CHÂN (hông trở xuống) giữ hướng legRot — chỉ quay theo khi di chuyển
    const tw = isMe && e.legRot !== undefined ? Math.atan2(Math.sin(e.legRot - e.rot), Math.cos(e.legRot - e.rot)) : 0;
    if (u.hip) {
      if (!(e.i === G.slot && (MV.roll > 0 || MV.swimK > 0.02))) { u.hip.rotation.y = tw - sw * 0.2; u.hip.rotation.z = Math.sin(u.ph) * 0.035 * k; }
      else u.hip.rotation.y = 0;
    }
    if (u.head && u.headOff) { u.head.rotation.x -= u.headOff.x; u.head.rotation.y -= u.headOff.y; u.head.rotation.z -= u.headOff.z; u.headOff.x = u.headOff.y = u.headOff.z = 0; }   // bỏ phần đầu bị giật của khung trước (hitreact.ts) trước khi làm mượt
    if (u.head) { const hp = isMe && MV.swimK < 0.3 && MV.roll <= 0 ? Math.max(-1.0, Math.min(0.9, e.pitch)) * 0.75 : 0; u.head.rotation.x += (hp - u.head.rotation.x) * Math.min(1, dt * 14); }   // đầu gật / ngẩng theo góc chuột   // khớp hông: chậu xoay ngược với vai khi bước, nghiêng nhẹ theo nhịp chân
    const gr = u.gunRig as GunRig | undefined;
    let gl = 0;
    const gm = e.i === G.slot && G.ghost;   // linh hồn của chính mình: không cầm súng, hai tay buông tự nhiên đung đưa theo bước chân
    if (gm && gr) gr.pivot.visible = gr.extra.visible = false;
    if (sat) { /* đang ngồi: tay do sitPose đặt, không cầm súng */ }
    else if (gr && gr.full && e.stun <= 0 && !gm) {   // người chơi: rút súng từ lưng / nạp đạn / lựu đạn — gunpose.ts
      gr.pivot.visible = gr.extra.visible = !(G.ghost && e.i === G.slot);
      if (e.i === G.slot) gl = poseFull(e, gr, u.armL, u.armR, dt, sw);
      else {   // Bot: ép đúng khẩu súng của nó và cách ly khỏi trạng thái của người chơi (nạp đạn / lăn / bơi)
        const rl = W.reload, ro = MV.roll, sk = MV.swimK; W.reload = 0; MV.roll = 0; MV.swimK = 0;
        const nq = e.nq ?? 0, sv = [W.gDrawT, W.gHold, W.gAuto, W.gHoldT, W.gThrowT, W.gThrown, W.gPin] as const;
        if (nq) {   // PvP: người chơi ở máy khác đang móc / giật chốt / ném lựu đạn → mượn các biến của máy này để dựng đúng tư thế (xong trả lại)
          const nu = e.nu ?? 0;
          W.gDrawT = nq === 1 ? nu : 9; W.gHold = nq === 2; W.gAuto = false; W.gHoldT = nq === 2 ? nu : 0;
          W.gThrowT = nq === 3 ? Math.max(0.001, nu) : 0; W.gThrown = nq === 3 && nu <= GRENADE.throwT * 0.55; W.gPin = nq === 2 && nu >= GRENADE.pin * 0.7;
        }
        poseFull(e, gr, u.armL, u.armR, dt, sw, u.gunId as GunId, nq > 0);
        if (nq) { W.gDrawT = sv[0]; W.gHold = sv[1]; W.gAuto = sv[2]; W.gHoldT = sv[3]; W.gThrowT = sv[4]; W.gThrown = sv[5]; W.gPin = sv[6]; }
        W.reload = rl; MV.roll = ro; MV.swimK = sk;
      }
    } else if (gr && e.stun <= 0 && !gm) {
      gr.pivot.visible = gr.extra.visible = !(G.ghost && e.i === G.slot);
      // góc tay: -0.95 = hạ súng chếch xuống · -π/2 + pitch = giơ ngang tầm mắt, theo góc nhìn
      const th = lerp(-0.75, -Math.PI / 2 + e.pitch * e.aim, e.aim) + Math.sin(u.ph) * 0.06 * k * (1 - e.aim) + br + e.rel * 0.55 - e.kick * 0.1;
      u.armL.rotation.set(th, 0, 0.3); u.armR.rotation.set(th, 0, -0.3); setElbows(u, -1.0 + 0.55 * e.aim, 1.4);
      gr.pivot.rotation.x = lerp(0.1, th + Math.PI / 2, e.aim); gr.pivot.position.y = 1.344 - 0.14 * (1 - e.aim);   // hạ súng nhưng vẫn cầm NGANG, hai tay gập trước ngực
    } else { u.armL.rotation.set(-sw * 0.9 + br, 0, 0); u.armR.rotation.set(sw * 0.9 - br, 0, 0); u.armL.userData.elbow.rotation.x = -0.2 - 0.6 * Math.max(0, sw); u.armR.userData.elbow.rotation.x = -0.2 - 0.6 * Math.max(0, -sw); curlArm(u.armL, 0.9, 0.5); curlArm(u.armR, 0.9, 0.5); }
    if (e.i === G.slot) poseMe(e, t, gr, gl);
    tickHit(e, dt, e.i === G.slot && !!u.posed);
    if (e.i === G.slot) tickGhost(e, gm && G.phase !== "end", t);   // bóng ma xanh trong suốt + cột sáng (world/ghostFx.ts); hết ma thì trả vật liệu cũ   // phản ứng trúng đạn (giật đầu / vai / tay / ngực / bụng / quỵ gối) cộng lên tư thế vừa đặt (người chơi: sau poseMe để cộng lên tư thế lăn / bơi)
  }
}

/* ───── Lăn (Shift) + bơi: tư thế riêng của người chơi (giống game tham khảo) ───── */
const e3 = (x: number) => x * x * (3 - 2 * x), cl = (u: number, a: number, b: number) => Math.min(1, Math.max(0, (u - a) / (b - a)));
const _v = new THREE.Vector3(), _qa = new THREE.Quaternion(), _qe = new THREE.Euler();
const HIP = 0.75;                                                   // độ cao hông (m): tâm xoay khi lộn / nằm sấp
const LOWPTS: [number, number, number][] = [[0, 1.7, 0.1], [0, 0.75, -0.25], [0, 1.3, -0.25]];   // đầu · mông · lưng (điểm thấp nhất khi lộn)
/** Lộn nhào về phía trước (chồm → co người thành khối tròn → lộn một vòng → bật dậy) · bơi sải nằm sấp ngang mặt nước, hai tay quạt luân phiên, chân đập · đứng yên trên nước: đứng thẳng đạp nước. */
function poseMe(e: Entity, t: number, gr: GunRig | undefined, gl: number) {
  const g = e.g, u = g.userData, rolling = MV.roll > 0, sk = MV.swimK;
  const on = G.phase === "play" && !G.ghost && e.seat < 0 && (rolling || sk > 0.02 || MV.inWater || Math.abs(gl) > 0.003);
  if (!on) { if (u.posed) { g.rotation.x = 0; g.rotation.z = 0; g.scale.y = 1; u.posed = false; } return; }
  u.posed = true; g.rotation.order = "YXZ";
  const ru = rolling ? 1 - MV.roll / ROLL_T : 1, tuck = rolling ? e3(cl(ru, 0.08, 0.3)) * (1 - e3(cl(ru, 0.85, 1))) : 0;
  let lean = 0;
  if (rolling) lean = 2 * Math.PI * e3(cl(ru, 0.08, 0.92)) + 0.45 * Math.sin(Math.PI * cl(ru, 0, 0.2));   // chồm tới rồi quay trọn 360° về phía trước quanh hông
  else lean = 1.3 * sk + (1 - sk) * gl;                                                                    // bơi: nằm sấp ~75° · đứng: ngả / chồm theo thao tác súng (rút súng, nạp đạn, ném lựu đạn)
  const hdg = e.rot, dz = -HIP * Math.sin(lean), dy = HIP * (1 - Math.cos(lean));                           // giữ nguyên chỗ hông khi nghiêng
  g.rotation.x = lean; g.rotation.z = Math.sin(MV.stk) * 0.2 * sk;                                           // thân lắc theo nhịp tay
  g.scale.y = 1 - 0.22 * tuck;
  g.position.set(e.x + dz * Math.sin(hdg), e.y + dy + 0.22 * sk + (MV.inWater && sk < 0.5 ? Math.sin(t * 2.1) * 0.035 : 0), e.z + dz * Math.cos(hdg));
  // chân + tay
  const legL = u.legL as THREE.Object3D, legR = u.legR as THREE.Object3D, armL = u.armL as THREE.Object3D, armR = u.armR as THREE.Object3D;
  if (rolling) {
    const tg = -1.55 * tuck, w = Math.min(1, 6 * (rolling ? 1 : 0));                                         // hai chân gập lên ngực lúc lăn
    legL.rotation.x += (tg - legL.rotation.x) * w; legR.rotation.x += (tg - legR.rotation.x) * w;
    const ax = -1.3 - 1.5 * (1 - tuck);                                                                      // tay vươn thẳng lên trước lúc lao ra → ôm gối lúc lăn
    armL.rotation.set(ax, 0, -0.12); armR.rotation.set(ax, 0, 0.12);
  } else if (MV.inWater) {
    const kk = sk > 0.5 ? Math.sin(MV.stk * 3) * 0.5 : Math.sin(t * 5) * 0.55;                                // bơi: đập chân · đứng nước: đạp nước
    const w = Math.max(sk, 0.6); legL.rotation.x += (kk - legL.rotation.x) * w; legR.rotation.x += (-kk - legR.rotation.x) * w;
    const w2 = Math.min(1, sk * 1.5);
    if (w2 > 0) for (const [arm, o, z] of [[armR, 0, 0.2], [armL, Math.PI, -0.2]] as [THREE.Object3D, number, number][]) { _qa.setFromEuler(_qe.set(MV.stk + o, 0, z)); arm.quaternion.slerp(_qa, w2); }
  }
  bendKnees(u);
  if (gr && (rolling || sk > 0.5)) gr.pivot.visible = false;                                                 // hai tay bận: cất súng
  if (rolling) {   // lăn trên đất: đặt thân sao cho điểm thấp nhất (đầu / lưng / chân) vừa chạm đất
    g.updateMatrixWorld(true);
    const a = legL.rotation.x, fy = HIP - HIP * Math.cos(a), fz = -HIP * Math.sin(a); let mn = 1e9;
    for (const [x, y, z] of [...LOWPTS, [0.14, fy, fz], [-0.14, fy, fz]] as [number, number, number][]) { _v.set(x, y, z).applyMatrix4(g.matrixWorld); if (_v.y < mn) mn = _v.y; }
    g.position.y += (groundAt(e.x, e.z) + 0.04 - mn);
  }
}

/** Bật/tắt dấu chấm than (nhún nhẹ) trên đầu mỗi người. */
export function setAlerts(on: (i: number) => boolean, t: number) {
  for (const e of entities) { const a = e.g.userData.alert as THREE.Sprite, v = on(e.i) && !e.dead && !e.out; a.visible = v; if (v) a.position.y = 3.3 + Math.sin(t * 7) * 0.12; }
}
/**
 * Các nhân vật không được đi xuyên qua nhau: đẩy nhau ra (người đang ngồi đứng yên).
 * PvP: lính do MÁY KHÁC điều khiển (người chơi khác, hoặc bot khi tôi không phải master) vị trí lấy từ mạng → ở máy này coi như "đứng im":
 * chỉ mình / bot do máy này chạy AI bị đẩy ra, nếu không vị trí mạng và lực đẩy đánh nhau gây giật. Đang cưỡi ngựa thì ngựa quyết định chỗ đứng.
 */
const BODY_R = 0.9;
const pinned = (e: Entity) => e.seat >= 0 || netDriven(e.i) || (e.i === G.slot && MV.riding) || isRiding(e.i);
export function separate() {
  const live = entities.filter((e) => !e.dead && !e.out && !(e.i === G.slot && G.ghost));
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
      const a = live[i], b = live[j], pa = pinned(a), pb = pinned(b);
      if ((pa && pb) || Math.abs(a.y - b.y) > 1) continue;
      let dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
      const ra = bossRadius(a.i), rb = bossRadius(b.i), R = BODY_R + ra + rb;   // spy thức tỉnh khổng lồ: đẩy người khác ra, bản thân không bị đẩy
      if (d >= R) continue;
      if (d < 1e-4) { dx = 1; dz = 0; d = 1; }
      const p = R - d, nx = dx / d, nz = dz / d, wa = pa ? 0 : pb ? 1 : ra ? 0 : rb ? 1 : 0.5;
      a.x -= nx * p * wa; a.z -= nz * p * wa; b.x += nx * p * (1 - wa); b.z += nz * p * (1 - wa);
    }
    for (const e of live) if (e.seat < 0 && !netDriven(e.i) && !(e.i === G.slot && MV.riding) && !isRiding(e.i)) collide(e);
  }
}
