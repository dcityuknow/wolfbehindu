import { PX } from "../world/vxutil";
import * as THREE from "three";
import { W } from "../weaponState";
import { me } from "../world/characters";
import { firstNow, viewGuns, hideFpLeftHand } from "../world/camera";
import { scene } from "../world/scene";
import type { GunRig } from "../world/guns";
import { applyPose, moveOf, type Move } from "../world/meleePose";
import { crescent } from "../world/meleeVfx";
import { LOADOUT } from "./loadout";
import { updateCc } from "../world/meleeCc";
import { MEL, MELEE, COMBO, SKILL2, buildMelee } from "./melee";
import { entities } from "../world/characters";
import { lookOfEntity } from "../profile/apply";
import { G } from "../state";
import { sfx } from "../audio";
import { addAura, makeTrail, updateVfx } from "../world/meleeVfx";
import { normalFx, skillFx, skill2Fx } from "../world/meleeSkills";

let myMove: Move = "right", shown: THREE.Group | null = null, key = "", hud: HTMLDivElement | null = null;
const S = new THREE.Vector3();
let trail: ReturnType<typeof makeTrail> | null = null;

const free = (g: THREE.Object3D) => { g.removeFromParent(); g.traverse((o: any) => { o.geometry?.dispose(); o.material?.dispose?.(); }); };
function drop() { if (shown) free(shown); shown = null; key = ""; trail?.dispose(); trail = null; }

/** Hiệu ứng + âm thanh của một nhát chém / skill — dùng cho mình lẫn người chơi khác. */
export function meleeFx(i: number, k: number, x: number, y: number, z: number, yaw: number) {
  const w = MELEE[i], me0 = me(), vol = Math.max(0.1, 1 - Math.hypot(me0.x - x, me0.z - z) / 40);
  sfx.melee(i, k > 0, vol);
  const at = new THREE.Vector3(x, y, z);
  if (k === 1 || k === 3) { skillFx(i, at, yaw, w.color); if (k === 3) skill2Fx(i, at, yaw, 0xffffff); } else if (k === 2) skill2Fx(i, at, yaw, w.color); else {
    normalFx(i, at, yaw, w.reach, -k, w.color);
    const move = moveOf(i, k), roll = { right: 0.5, left: -0.5, chop: 1.5, thrust: 0, spin: 0.1 }[move];
    const o = { roll, speed: 17, life: 0.38, delay: 0.1, grow: 0.5, flip: move === "left" };
    crescent(at, yaw, 1.5, move === "thrust" ? 0.9 : 2.2, w.color, o); crescent(at, yaw, 1.1, move === "thrust" ? 0.6 : 1.8, 0xffffff, { ...o, delay: 0.13 });
  }
}

/* ── PvP: vũ khí trên tay người chơi khác ── */
const peers = new Map<number, { i: number; swing: number; move?: Move; g?: THREE.Group; key: string; tr?: ReturnType<typeof makeTrail> }>();
const holderOf = (slot: number) => (entities[slot]?.g.userData.gunRig as GunRig | undefined)?.holder;
function dropPeer(slot: number) {
  const p = peers.get(slot); if (!p) return;
  if (p.g) free(p.g);
  p.tr?.dispose();
  const h = holderOf(slot); if (h) h.visible = true;
  peers.delete(slot);
}
/** i = loại vũ khí đang cầm (âm = không cầm); swing = vừa chém. */
export function peerMelee(slot: number, i: number, swing = false, k = 0) {
  if (slot === G.slot || !entities[slot]) return;
  if (!MELEE[i]) return dropPeer(slot);
  const p = peers.get(slot) ?? { i, swing: 0, key: "" };
  p.i = i; if (swing) { p.swing = 1; p.move = moveOf(i, k); } peers.set(slot, p);
}
function updatePeers(dt: number, playing: boolean) {
  for (const [slot, p] of peers) {
    const e = entities[slot], u = e.g.userData, elbow = u.armR?.userData.elbow as THREE.Object3D | undefined;
    if (!playing || e.dead || e.out || !elbow) { dropPeer(slot); continue; }
    const skin = lookOfEntity(slot).melee, want = `${p.i}:${elbow.uuid}:${JSON.stringify(skin)}`;
    if (want !== p.key) { if (p.g) free(p.g); p.g = buildMelee(p.i, skin?.[p.i]); addAura(p.g, p.i, MELEE[p.i].color); p.tr?.dispose(); p.tr = makeTrail(p.i, MELEE[p.i].color); p.key = want; elbow.add(p.g); }
    p.swing = Math.max(0, p.swing - dt * 3);
    hold(p.g!, elbow); applyPose(e.g, p.g!, p.move ?? "right", p.swing);
    p.tr!.update(p.g!, p.swing, dt);
    const h = holderOf(slot); if (h) h.visible = false;
    for (const s of Object.values((u.gunRig as GunRig).slung)) s!.visible = false;
  }
}
function hold(g: THREE.Group, elbow: THREE.Object3D) {
  elbow.getWorldScale(S); g.scale.setScalar(1 / S.x); g.position.set(0, -5.5 * PX, 0);
}
/** Gọi SAU updateCamera: ẩn súng, gắn vũ khí cận chiến vào tay (ngôi 3) hoặc trước mặt (ngôi 1). */
export function updateMelee(dt: number, playing: boolean) {
  updateVfx(dt); updateCc(dt);
  updatePeers(dt, playing || G.ghost);
  const u = me().g.userData, gun = u.gunRig as GunRig | undefined, on = MEL.on && playing;
  if (hud) hud.hidden = !on;
  document.body.classList.toggle("melee", LOADOUT.melee);   // ẩn HUD súng, cất luôn súng đeo trên người
  if (on && gun) for (const s of Object.values(gun.slung)) s!.visible = false;
  if (!on) { if (shown) { drop(); if (gun) gun.holder.visible = true; } return; }
  const first = firstNow(), fp = viewGuns[W.cur], host: THREE.Object3D | null | undefined = first ? fp?.parent : u.armR?.userData.elbow;
  if (!host) return;
  if (fp) fp.visible = false;
  if (first) hideFpLeftHand();
  if (gun) gun.holder.visible = false;
  const want = `${MEL.i}:${first}:${host.uuid}:${JSON.stringify(lookOfEntity(G.slot).melee)}`, sw = Math.sin(MEL.swing * Math.PI);
  if (want !== key) {
    drop(); shown = buildMelee(MEL.i, lookOfEntity(G.slot).melee?.[MEL.i]); key = want; host.add(shown);
    addAura(shown!, MEL.i, MELEE[MEL.i].color); trail = makeTrail(MEL.i, MELEE[MEL.i].color);
    if (first) shown.traverse((o) => { o.layers.mask = fp.layers.mask; });
  }
  const g = shown!;
  const [tilt, dir] = COMBO[MEL.i][MEL.step] ?? [0, 1], thrust = MEL.i === 4 && tilt > 1;
  if (first) {
    g.position.set(0.24 - sw * 0.35 * (thrust ? 0.4 : dir), -0.32, -0.6 - (thrust ? sw * 0.6 : 0));
    g.rotation.set(-0.35 - sw * 1.1, 0, -0.25 + (thrust ? 0 : sw * dir * (1.4 - Math.abs(tilt) * 0.5))); g.scale.setScalar(0.6);
  } else { hold(g, host); applyPose(me().g, g, myMove, MEL.swing); }
  trail!.update(g, MEL.swing, dt, first ? fp.layers.mask : 1);
  if (!hud) { hud = document.createElement("div"); hud.style.cssText = "position:fixed;left:50%;bottom:110px;transform:translateX(-50%);color:#fff;font:600 14px sans-serif;text-shadow:0 1px 3px #000;pointer-events:none;z-index:20"; document.body.appendChild(hud); }
  const w = MELEE[MEL.i], c = MEL.skillCd[MEL.i], c2 = MEL.cd2[MEL.i];
  const text = `${MEL.charge > 0 ? `TỤ LỰC ${Math.round((MEL.charge / 1.2) * 100)}% · ` : ""}⚔ ${w.vi} · [Chuột phải] ${w.skill} ${c > 0 ? Math.ceil(c) + "s" : "✔"} · [T] ${SKILL2[MEL.i].vi} ${c2 > 0 ? Math.ceil(c2) + "s" : "✔"} · ${LOADOUT.slots.map((t, k) => `[${k + 1}] ${MELEE[t].vi}`).join(" ")} · [4] lựu đạn`;
  if (hud.textContent !== text) hud.textContent = text;
}
/** Đòn của chính mình: k như meleeFx. */
export const setMyMove = (i: number, k: number) => { myMove = moveOf(i, k); };
