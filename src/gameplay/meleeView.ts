import * as THREE from "three";
import { W, MV } from "../weaponState";
import { me } from "../world/characters";
import { firstNow, viewGuns, hideFpLeftHand } from "../world/camera";
import { scene } from "../world/scene";
import type { GunRig } from "../world/guns";
import { MeleeAnimator, meleeClip, resetMeleeBody } from "../world/meleePose";
import { FpHand } from "../world/meleeFp";
import { isRiding } from "../world/riders";
import { LOADOUT } from "./loadout";
import { updateCc } from "../world/meleeCc";
import { MEL, MELEE, COMBO, SKILL2, buildMelee } from "./melee";
import { entities } from "../world/characters";
import { lookOfEntity } from "../profile/apply";
import { G } from "../state";
import { sfx } from "../audio";
import { addAura, makeTrail, updateVfx, crescent, ring, sparks, phantom } from "../world/meleeVfx";
import { useShape } from "../world/meleeArray";
import { meleeSnd } from "../world/meleeSounds";
import { chopTrees } from "../world/chop";
import { normalFx, skillFx, skill2Fx, ARC } from "../world/meleeSkills";

let shown: THREE.Group | null = null, key = "", hud: HTMLDivElement | null = null;
let trail: ReturnType<typeof makeTrail> | null = null;
let myAnim: MeleeAnimator | null = null, fpRig: FpHand | null = null, fpRig2: FpHand | null = null;
const twinDummy = new THREE.Object3D(), twinInv = new THREE.Matrix4();
const lastPos = new Map<number, { x: number; z: number; v: number }>();

const free = (g: THREE.Object3D) => { g.removeFromParent(); g.traverse((o: any) => { o.geometry?.dispose(); o.material?.dispose?.(); }); };
function drop() {
  if (shown) free(shown); shown = null; key = ""; trail?.dispose(); trail = null; fpRig?.dispose(); fpRig = null; fpRig2?.dispose(); fpRig2 = null;
  const g = entities[G.slot]?.g; if (g) resetMeleeBody(g);
}
/** Tốc độ trên mặt đất (đã làm mượt) để chọn dáng đứng / đi / chạy. */
function speedOf(slot: number, dt: number) {
  const e = entities[slot], p = lastPos.get(slot) ?? { x: e.x, z: e.z, v: 0 };
  const raw = dt > 0 ? Math.min(14, Math.hypot(e.x - p.x, e.z - p.z) / dt) : p.v;
  p.v += (raw - p.v) * Math.min(1, dt * 10); p.x = e.x; p.z = e.z; lastPos.set(slot, p);
  return p.v;
}

/* Hiệu ứng nổ đúng khung va chạm, không phải lúc bấm. */
const pending: { t: number; fn: () => void }[] = [];
function updatePending(dt: number) {
  for (let i = pending.length - 1; i >= 0; i--) if ((pending[i].t -= dt) <= 0) pending.splice(i, 1)[0].fn();
}

/** Hiệu ứng + âm thanh của một nhát chém / skill — dùng cho mình lẫn người chơi khác. `slot` = người ra đòn. */
export function meleeFx(i: number, k: number, x: number, y: number, z: number, yaw: number, slot = G.slot) {
  const w = MELEE[i], clip = meleeClip(i, k), at = new THREE.Vector3(x, y, z);
  if (k > 0) {   // tín hiệu lấy đà: vòng khí tụ + hạt sáng hút vào
    ring(at.clone().setY(y - 1.05), 1.2, w.color, clip.hits[0]);
    sparks(at, w.color, 14, 2.5, clip.hits[0], -3);
  }
  pending.push({ t: Math.max(0, clip.hits[0] - 0.035), fn: () => {
    const e = entities[slot];
    if (k > 0 && (i === 3 || i === 4) && e) at.set(e.x, e.y + 1.1, e.z);   // chiêu lướt: lấy vị trí sau khi lao tới
    const me0 = me(), vol = Math.max(0.1, 1 - Math.hypot(me0.x - at.x, me0.z - at.z) / 40);
    sfx.melee(i, k > 0, vol);
    useShape(i, lookOfEntity(slot).melee?.[i]);
    chopTrees(i, k, at.x, at.y, at.z, yaw);   // cây trong đường chém: văng gỗ, rụng lá, gãy thân
    if (k === 1 || k === 3) { skillFx(i, at, yaw, w.color); if (k === 3) { meleeSnd.array(i, vol); skill2Fx(i, at, yaw, 0xffffff); } }
    else if (k === 2) { meleeSnd.array(i, vol); skill2Fx(i, at, yaw, w.color); }
    else {
      normalFx(i, at, yaw, w.reach, -k, w.color, clip.move);
      const o = { ...ARC[clip.move], speed: 17, life: 0.38, grow: 0.5 };
      const angle = clip.move === "thrust" ? 0.9 : clip.move === "spin" ? 5.5 : 2.2;
      crescent(at, yaw, 1.5, angle, w.color, o); crescent(at, yaw, 1.1, angle * 0.8, 0xffffff, { ...o, delay: 0.03 });
    }
  } });
}

/* Khí tụ quanh người: kiếm khí xoáy thu dần vào, vòng đất co lại; đủ lực thì bùng sáng. */
let chargeT = 0, chargedFull = false, charging = false;
function chargeFx(dt: number) {
  if (MEL.charge <= 0) { chargedFull = charging = false; return; }
  if (!charging) { charging = true; meleeSnd.charge(MEL.i, 1); }
  const m = me(), color = MELEE[MEL.i].color, at = new THREE.Vector3(m.x, m.y + 0.1, m.z), p = MEL.charge / 1.2;
  if ((chargeT -= dt) <= 0) {
    chargeT = 0.2 - p * 0.1;
    useShape(MEL.i, lookOfEntity(G.slot).melee?.[MEL.i]);
    const a0 = Math.random() * 6.28;
    phantom(color, 0.55, 0.5 + p * 0.5, (t, q, l) => {
      const a = a0 + t * 5, r = 2.6 * (1 - t) + 0.5;
      q.set(at.x + Math.sin(a) * r, at.y + 0.4 + t * 1.6, at.z + Math.cos(a) * r); l.set(q.x + Math.cos(a), q.y + 0.2, q.z - Math.sin(a));
    });
    ring(at, 2.4 - p, color, 0.35);
    sparks(at, color, 8, 3, 0.5, -4);
  }
  if (p >= 1 && !chargedFull) { chargedFull = true; meleeSnd.ready(MEL.i, 1); ring(at, 4, 0xffffff, 0.5); sparks(at, color, 50, 7); }
}

/* ── PvP: vũ khí trên tay người chơi khác ── */
const peers = new Map<number, { i: number; play?: number; anim?: MeleeAnimator; g?: THREE.Group; key: string; tr?: ReturnType<typeof makeTrail> }>();
const holderOf = (slot: number) => (entities[slot]?.g.userData.gunRig as GunRig | undefined)?.holder;
function dropPeer(slot: number) {
  const p = peers.get(slot); if (!p) return;
  if (p.g) free(p.g);
  p.tr?.dispose();
  const g = entities[slot]?.g; if (g) resetMeleeBody(g);
  const h = holderOf(slot); if (h) h.visible = true;
  peers.delete(slot);
}
/** i = loại vũ khí đang cầm (âm = không cầm); swing = vừa chém. */
export function peerMelee(slot: number, i: number, swing = false, k = 0) {
  if (slot === G.slot || !entities[slot]) return;
  if (!MELEE[i]) return dropPeer(slot);
  const p = peers.get(slot) ?? { i, key: "" };
  p.i = i; if (swing) p.play = k; peers.set(slot, p);
}
function updatePeers(dt: number, playing: boolean) {
  for (const [slot, p] of peers) {
    const e = entities[slot], u = e.g.userData;
    if (!playing || e.dead || e.out || u.dying) { dropPeer(slot); continue; }
    const skin = lookOfEntity(slot).melee, want = `${p.i}:${e.g.uuid}:${JSON.stringify(skin)}`;
    if (want !== p.key) { if (p.g) free(p.g); p.g = buildMelee(p.i, skin?.[p.i]); addAura(p.g, p.i, MELEE[p.i].color); const t2 = p.g.getObjectByName("twin"); if (t2) addAura(t2 as THREE.Group, p.i, MELEE[p.i].color); p.tr?.dispose(); p.tr = makeTrail(p.i, MELEE[p.i].color); p.anim = new MeleeAnimator(p.i); p.key = want; e.g.add(p.g); }
    if (p.play !== undefined) { p.anim!.play(p.play); p.play = undefined; }
    const h = holderOf(slot); if (h) h.visible = false;
    for (const s of Object.values((u.gunRig as GunRig).slung)) s!.visible = false;
    if (e.stun > 0 || e.seat >= 0) { p.g!.visible = false; p.tr!.update(p.g!, 0, dt); continue; }
    p.g!.visible = true;
    p.anim!.apply(e.g, p.g!, { dt, speed: speedOf(slot, dt), legs: !isRiding(slot) });
    p.tr!.update(p.g!, p.anim!.swinging ? 1 : 0, dt);
  }
}
/** Gọi SAU updateCamera: ẩn súng, cho nhân vật cầm vũ khí cận chiến (ngôi 3) hoặc dựng trước mặt (ngôi 1). */
export function updateMelee(dt: number, playing: boolean) {
  updatePending(dt); chargeFx(dt); updateVfx(dt); updateCc(dt);
  updatePeers(dt, playing || G.ghost);
  const m = me(), u = m.g.userData, gun = u.gunRig as GunRig | undefined, on = MEL.on && playing && !u.dying;
  if (hud) hud.hidden = !on;
  document.body.classList.toggle("melee", LOADOUT.melee);   // ẩn HUD súng, cất luôn súng đeo trên người
  if (on && gun) for (const s of Object.values(gun.slung)) s!.visible = false;
  if (!on) { if (shown) { drop(); myAnim = null; if (gun) gun.holder.visible = true; } return; }
  const first = firstNow(), fp = viewGuns[W.cur], host: THREE.Object3D | null | undefined = first ? fp?.parent : m.g;
  if (!host) return;
  if (fp) fp.visible = false;
  if (first) hideFpLeftHand();
  if (gun) gun.holder.visible = false;
  const want = `${MEL.i}:${first}:${host.uuid}:${JSON.stringify(lookOfEntity(G.slot).melee)}`;
  if (want !== key) {
    drop(); shown = buildMelee(MEL.i, lookOfEntity(G.slot).melee?.[MEL.i]); key = want; host.add(shown);
    addAura(shown!, MEL.i, MELEE[MEL.i].color); const t2 = shown!.getObjectByName("twin"); if (t2) addAura(t2 as THREE.Group, MEL.i, MELEE[MEL.i].color); trail = makeTrail(MEL.i, MELEE[MEL.i].color);
    if (first) { fpRig = new FpHand(host, MEL.i); shown.traverse((o) => { o.layers.mask = fp.layers.mask; }); fpRig.setLayers(fp.layers.mask); if (t2) { fpRig2 = new FpHand(host, MEL.i, -1); fpRig2.setLayers(fp.layers.mask); } }
  }
  if (!myAnim || myAnim.type !== MEL.i) myAnim = new MeleeAnimator(MEL.i);
  const g = shown!, input = { dt, speed: speedOf(G.slot, dt), charge: MEL.charge, frozen: MEL.stop > 0, legs: !MV.riding, stowed: MV.roll > 0 || MV.swimK > 0.5 };
  if (first) {
    resetMeleeBody(m.g);
    const pose = myAnim.step({ ...input, ready: true });
    fpRig!.update(g, myAnim.type, pose, input.speed);
    const twin = fpRig2 && g.getObjectByName("twin");
    if (twin) {   // song dao: tay trái đối xứng; "twin" là con của dao phải nên đổi về toạ độ cục bộ
      fpRig2!.update(twinDummy, myAnim.type, pose, input.speed);
      twinDummy.updateMatrix(); g.updateMatrix();
      twinInv.copy(g.matrix).invert().multiply(twinDummy.matrix).decompose(twin.position, twin.quaternion, twin.scale);
    }
    trail!.update(g, myAnim.attacking ? 1 : 0, dt, fp.layers.mask);
  } else {
    g.scale.setScalar(1);
    myAnim.apply(m.g, g, input);
    trail!.update(g, myAnim.swinging ? 1 : 0, dt, 1);
  }
  if (!hud) { hud = document.createElement("div"); hud.style.cssText = "position:fixed;left:50%;bottom:110px;transform:translateX(-50%);color:#fff;font:600 14px sans-serif;text-shadow:0 1px 3px #000;pointer-events:none;z-index:20"; document.body.appendChild(hud); }
  const w = MELEE[MEL.i], c = MEL.skillCd[MEL.i], c2 = MEL.cd2[MEL.i];
  const text = `${MEL.charge > 0 ? `TỤ LỰC ${Math.round((MEL.charge / 1.2) * 100)}% · ` : ""}⚔ ${w.vi} · [Chuột phải] ${w.skill} ${c > 0 ? Math.ceil(c) + "s" : "✔"} · [T] ${SKILL2[MEL.i].vi} ${c2 > 0 ? Math.ceil(c2) + "s" : "✔"} · ${LOADOUT.slots.map((t, k) => `[${k + 1}] ${MELEE[t].vi}`).join(" ")}`;
  if (hud.textContent !== text) hud.textContent = text;
}
/** Đòn của chính mình: k như meleeFx. */
export const setMyMove = (i: number, k: number) => { if (!myAnim || myAnim.type !== i) myAnim = new MeleeAnimator(i); myAnim.play(k); };
