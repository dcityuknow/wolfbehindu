import * as THREE from "three";
import { G } from "../state";
import { netSyncSky, netSkyNow } from "../world/daycycle";
import { horseApply, horseOwn, horseHurt, horseSnap, horseSkin, horseSkinsMine, horseBusy, HNET, HOWN } from "../world/horses";
import { entities, reviveEntity, markDead, rebuildOne } from "../world/characters";
import { applyCc } from "../world/meleeCc";
import { MEL, MELEE } from "../gameplay/melee";
import { meleeFx, peerMelee } from "../gameplay/meleeView";
import { walkable } from "../world/island";
import { myLookData, setPeerLook, lookOfEntity } from "../profile/apply";
import { seatOwner } from "../gameplay/seats";
import { W, MV } from "../weaponState";
import { GUNS, COMBAT, GRENADE } from "../config";
import { equipGun, type GunRig } from "../world/guns";
import { tracer, impact, splash } from "../world/fx";
import { shootTree } from "../world/debris";
import { replayBreak } from "../world/ndBreak";
import { playFlurry, type FlurryMsg } from "../world/flurryFx";
import { TREES, type TreeRec, type TreeBox } from "../world/shootable";
import { sfx } from "../audio";
import { openLink, type Msg } from "./relay";
import { NET, isHuman, isMaster, netDriven } from "./state";
import type { Entity } from "../types";

/**
 * PvP realtime layer: own pose out (15 Hz), other humans in, bot snapshots from the master (10 Hz), and the discrete events
 * (shots, hits, grenades, meeting calls, chat, "someone fell"). The CHAIN stays the authority for everything secret; this layer only
 * moves the visible world.  Handlers for events that touch gameplay are injected through NETH (set in net/match.ts) to avoid import cycles.
 */
export const NETH = {
  onCall: (_why: string, _caller: number) => {},
  onChat: (_slot: number, _text: string) => {},
  onFall: (_victim: number, _x: number, _z: number) => {},
  onKillNotice: (_victim: number) => {},
  onHit: (_m: Msg) => {},
  onGrenade: (_m: Msg) => {},
  onBotNade: (_m: Msg) => {},                                           // master: a bot threw a grenade (the others only draw it flying + hear the throw)
  onPeer: (_slot: number, _up: boolean) => {},
  onExtra: (_m: Msg) => {},
  onShot: (_by: number, _o: THREE.Vector3, _e: THREE.Vector3) => {},   // master: a human fired (bots nearby look for him)
  onSay: (_m: Msg) => {},                                               // master: a bot said something
  onWanted: (_on: boolean) => {},
  onMaster: () => {},                                                   // I just became the bot master (the old one left): resume what it was directing                                       // master: show / hide my WANTED sign
};

interface Tgt { at?: number; vx?: number; vz?: number; nq?: number; nu?: number; x: number; y: number; z: number; r: number; l: number; b: number; p: number; a: number; k: number; e: number; h: number; g: number; q: number; u: number; d: number }
const rx = new Map<number, Tgt>();
const r2 = (n: number) => Math.round(n * 100) / 100;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const V0 = new THREE.Vector3(), V1 = new THREE.Vector3();

export function startNet(room: string, humanCount: number, offline = false) {
  stopNet();
  NET.on = true; NET.offline = offline; NET.room = room; NET.humanCount = humanCount; NET.gone.clear(); NET.lastSeen.clear(); NET.t = 0; NET.sendAcc = NET.botAcc = NET.horseAcc = NET.skyAcc = 0; NET.master = 0; netSyncSky(null); NET.seed = [...room].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) >>> 0, 7) || 1; HNET.send = (m) => netSend(m as Msg); HOWN.clear(); rx.clear();
  const link = openLink(room, G.slot); NET.link = link;
  const sendLook = () => { netSend({ t: "look", l: myLookData() }); for (const m of horseSkinsMine()) netSend(m as Msg); };   // my outfit, so the others see me with MY skin
  link.onStatus = (s) => { NET.status = s; if (s === "open") sendLook(); };
  link.onPeer = (slot, up) => { if (up && slot !== G.slot) sendLook(); if (slot < humanCount && slot !== G.slot) { if (up) { NET.lastSeen.set(slot, NET.t); NET.gone.delete(slot); } else NET.lastSeen.set(slot, NET.t - 100); } NETH.onPeer(slot, up); };
  link.onMsg = onMsg;
  electMaster();
  // pose out at 20 Hz on a real timer: when the game renders at 25-30 fps the old per-frame accumulator sent only every 2nd-3rd frame (~10 Hz) = visible lag
  clearInterval(poseTimer); poseTimer = window.setInterval(() => { if (NET.on && NET.link && NET.link.status === "open" && entities[G.slot] && G.phase !== "menu") sendState(); }, 50);
}
let poseTimer = 0;
export function stopNet() { clearInterval(poseTimer); try { NET.link?.close(); } catch { /* ignore */ } NET.link = null; NET.on = false; NET.status = "closed"; netSyncSky(null); rx.clear(); }

/** send a discrete event (the slot of the sender is added) */
export function netSend(m: Msg) { if (NET.on && NET.link) { m.s = G.slot; NET.link.send(m); } }

function electMaster() {
  let best = G.slot;
  for (let j = 0; j < NET.humanCount; j++) { if (j === G.slot) continue; if (!NET.gone.has(j) && j < best) best = j; }
  if (best !== NET.master) {
    const was = NET.master; NET.master = best;
    if (best === G.slot && was !== G.slot) for (const e of entities) if (e.i !== G.slot && !isHuman(e.i)) { e.tx = e.x; e.tz = e.z; e.wait = 0; }
    if (best === G.slot && was !== G.slot) NETH.onMaster();   // I just became the bot master: continue from where each bot stands
  }
}

function sendState() {
  const m = entities[G.slot];
  netSend({ t: "s", ml: MEL.on ? MEL.i : -1, x: r2(m.x), y: r2(m.y), z: r2(m.z), r: r2(m.rot), l: r2(m.legRot ?? m.rot), b: m.legBack ? 1 : 0, p: r2(m.pitch), a: r2(m.aim), k: r2(m.kick), e: r2(m.rel), h: Math.round(W.hp), g: W.nade ? 3 : W.cur, nq: W.nade ? (W.gThrowT > 0 ? 3 : W.gHold || W.gAuto ? 2 : W.gDrawT < GRENADE.draw ? 1 : 2) : 0, nu: W.nade ? (W.gThrowT > 0 ? r2(W.gThrowT) : W.gHold || W.gAuto ? r2(W.gHoldT) : W.gDrawT < GRENADE.draw ? r2(Math.max(0, W.gDrawT)) : 0) : 0, q: m.seat, u: r2(m.stun), d: G.ghost ? 1 : 0, w: MV.swimming ? 1 : 0 });
}
function sendBots() {
  const n: number[][] = [];
  for (const e of entities) {
    if (e.i === G.slot || isHuman(e.i)) continue;
    n.push([e.i, r2(e.x), r2(e.y), r2(e.z), r2(e.rot), r2(e.aim), r2(e.pitch), Math.round(e.hp), r2(e.stun), e.seat, (e.dead ? 1 : 0) | (e.out ? 2 : 0), r2(e.kick), e.g.userData.gunId === "sniper" ? 2 : e.g.userData.gunId === "pistol" ? 0 : 1]);
  }
  netSend({ t: "b", n });
}

function onMsg(m: Msg) {
  const s = m.s as number;
  if (typeof s === "number") NET.lastSeen.set(s, NET.t);
  switch (m.t) {
    case "s": if (s !== G.slot && s < NET.humanCount) {
      NET.gone.delete(s);
      const t = m as unknown as Tgt, prev = rx.get(s);
      t.at = NET.t;   // arrival time → velocity from the last two packets → dead-reckoning between packets (see applyTgt)
      if (prev && prev.at !== undefined && NET.t - prev.at > 0.01 && NET.t - prev.at < 0.5) { const dtp = NET.t - prev.at; const vx = (t.x - prev.x) / dtp, vz = (t.z - prev.z) / dtp; t.vx = Math.abs(vx) < 14 ? vx : 0; t.vz = Math.abs(vz) < 14 ? vz : 0; } else { t.vx = 0; t.vz = 0; }
      rx.set(s, t); peerMelee(s, Number(m.ml ?? -1));
    } break;
    case "b": if (NET.master !== G.slot) for (const a of m.n as number[][]) { const i = a[0]; if (i === G.slot || isHuman(i)) continue; rx.set(i, { x: a[1], y: a[2], z: a[3], r: a[4], l: a[4], b: 0, a: a[5], p: a[6], h: a[7], u: a[8], q: a[9], d: a[10], k: a[11], e: 0, g: a[12] } as Tgt); } break;
    case "look": if (typeof s === "number" && s !== G.slot && s < NET.humanCount && setPeerLook(s, m.l)) { const e = entities[s]; if (e && !e.dead && !e.out) rebuildOne(e); } break;
    case "f": onFire(m); break;
    case "bf": if (s === NET.master && s !== G.slot) onBotFire(m); break;
    case "say": if (s === NET.master && s !== G.slot) NETH.onSay(m); break;
    case "wx": if (s === NET.master && Number(m.v) === G.slot) NETH.onWanted(!!m.on); break;
    case "h": NETH.onHit(m); break;
    case "ml": { const i = Number(m.i), x = Number(m.x), y = Number(m.y), z = Number(m.z), yw = Number(m.yw);
      if (s !== G.slot && s < NET.humanCount && MELEE[i] && [x, y, z, yw].every(Number.isFinite)) { peerMelee(s, i, true, Number(m.k) || 0); meleeFx(i, Number(m.k) || 0, x, y, z, yw, s); } break; }
    case "fl": if (typeof s === "number" && s !== G.slot && s < NET.humanCount) playFlurry(m as unknown as FlurryMsg); break;   // vệt lướt / sao chớp liên hoàn của người khác
    case "cc": { const v = Number(m.v), a = entities[s], e = entities[v];
      if (s !== G.slot && a && e && Math.hypot(a.x - e.x, a.z - e.z) < 16) applyCc(v, Number(m.s), Number(m.u)); break; }
    case "mp": {   // bị lưỡi hái kéo: máy của nạn nhân (hoặc máy chạy bot) tự dời
      const v = Number(m.v), e = entities[v], x = Number(m.x), z = Number(m.z);
      if (e && (v === G.slot || (v >= NET.humanCount && NET.master === G.slot)) && Math.hypot(x - e.x, z - e.z) < 8 && walkable(x, z)) { e.x = x; e.z = z; e.px = NaN; } break; }
    case "n": NETH.onGrenade(m); break;
    case "bg": if (s === NET.master && s !== G.slot) NETH.onBotNade(m); break;
    case "pg": if (typeof s === "number" && s !== G.slot && s < NET.humanCount) NETH.onBotNade(m); break;   // a human threw a grenade: draw it flying
    case "call": NETH.onCall(String(m.w ?? ""), Number(m.c)); break;
    case "chat": NETH.onChat(s, String(m.x ?? "").slice(0, 160)); break;
    case "fall": NETH.onFall(Number(m.v), Number(m.x), Number(m.z)); break;
    case "kill": NETH.onKillNotice(Number(m.v)); break;
    case "tm": if (s === NET.master && s !== G.slot) netSyncSky({ h: Number(m.h), sr: Number(m.sr), ss: Number(m.ss) }); break;
    case "hz": if (s !== G.slot) horseApply(s, m.n as number[][]); break;
    case "hs": if (typeof s === "number" && s !== G.slot && s < NET.humanCount) horseSkin(Number(m.i), m.l); break;
    case "hm": horseOwn(Number(m.i), s, !!m.on); break;
    case "hh": horseHurt(Number(m.i), Number(m.d) || 0); break;
    default: NETH.onExtra(m);
  }
}

const GUN_ID = ["pistol", "rifle", "sniper"] as const;
/** a bot (simulated on the master) fired at somebody: tracer + shot sound on every other machine */
function onBotFire(m: Msg) {
  const o = m.o as number[], p = m.e as number[]; if (!o || !p) return;
  V0.set(o[0], o[1], o[2]); V1.set(p[0], p[1], p[2]);
  const me = entities[G.slot], d = Math.hypot(me.x - V0.x, me.z - V0.z), id = GUN_ID[m.g as number] ?? "rifle";
  sfx.shot(id, id === "sniper" ? Math.max(0.3, 1 - d / 220) : Math.max(0.12, 0.8 - d / 70)); tracer(V0, V1);
}
/** somebody else fired: sound (by distance), tracer, muzzle kick and the impact where it landed */
function onFire(m: Msg) {
  const e = entities[m.s]; if (!e || m.s === G.slot) return;
  const o = m.o as number[], p = m.e as number[]; V0.set(o[0], o[1], o[2]); V1.set(p[0], p[1], p[2]);
  const me = entities[G.slot], d = Math.hypot(me.x - V0.x, me.z - V0.z), id = GUN_ID[m.g] ?? "rifle";
  sfx.shot(id, id === "sniper" ? Math.max(0.3, 1 - d / 220) : Math.max(0.12, 0.8 - d / 70));
  tracer(V0, V1, lookOfEntity(m.s).trail); e.kick = 1; e.aim = 1;
  if (isMaster()) NETH.onShot(m.s, V0, V1);   // I run the bots: they hear / see this shot
  const tr = m.tr as number[] | undefined;   // bullet hit a tree: replay the SAME damage (leaves fall / trunk breaks) so every machine sees the same forest
  if (tr) { const t = TREES[tr[0]], tb = t?.boxes[tr[1]]; if (tb) shootTree(t, tb, new THREE.Vector3(p[0], p[1], p[2]), new THREE.Vector3(tr[3], tr[4], tr[5]), new THREE.Vector3(tr[6], tr[7], tr[8]), tr[2]); }
  const bk = m.bk as number[][] | undefined;   // bullet smashed church chairs / stained glass: replay the same breakage here
  if (bk) for (const ev of bk) replayBreak(ev, Math.max(0.15, 1 - d / 90));
  const k = m.k as string;
  if (k === "b") impact(V1, "blood"); else if (k === "d") impact(V1, "dust"); else if (k === "s") impact(V1, "spark"); else if (k === "w") splash(V1, id === "sniper" ? 1.5 : 1);
}
/** my own shot (called from combat.ts) */
export interface TreeShot { t: TreeRec; tb: TreeBox; dir: THREE.Vector3; n: THREE.Vector3; power: number }
const treeIdx = new WeakMap<TreeRec, number>();
export function netFire(gun: number, from: THREE.Vector3, to: THREE.Vector3, kind: string, tree?: TreeShot, breaks?: number[][]) {
  if (!NET.on) return;
  const m: Msg = { t: "f", g: gun, o: [r2(from.x), r2(from.y), r2(from.z)], e: [r2(to.x), r2(to.y), r2(to.z)], k: kind };
  if (tree) {
    let i = treeIdx.get(tree.t); if (i === undefined) { i = TREES.indexOf(tree.t); treeIdx.set(tree.t, i); }
    const b = tree.t.boxes.indexOf(tree.tb);
    if (i >= 0 && b >= 0) m.tr = [i, b, r2(tree.power), r2(tree.dir.x), r2(tree.dir.y), r2(tree.dir.z), r2(tree.n.x), r2(tree.n.y), r2(tree.n.z)];
  }
  if (breaks && breaks.length) m.bk = breaks;
  netSend(m);
}

function setSeat(e: Entity, q: number) {
  if (e.seat === q) return;
  if (e.seat >= 0 && seatOwner[e.seat] === e.i) seatOwner[e.seat] = -1;
  e.seat = q; if (q >= 0) seatOwner[q] = e.i;
}
function applyTgt(e: Entity, t: Tgt, dt: number) {
  const u = e.g.userData;
  if (t.d === 1 && e.i < NET.humanCount) { if (!G.dead.has(e.i)) markDead(e.i, () => {}); return; }   // a dead human is a spectator now: their pose is not shown (their body stays where they fell)
  const k = 1 - Math.exp(-dt * 24), far = Math.hypot(t.x - e.x, t.z - e.z) > 8 || Math.abs(t.y - e.y) > 4;
  // dead-reckoning: keep moving along the last known velocity until the next packet (max 150 ms), so the other player does not "step" at 15-20 Hz or trail behind
  const age = t.at !== undefined ? Math.min(0.15, NET.t - t.at) : 0, tx = t.x + (t.vx ?? 0) * age, tz = t.z + (t.vz ?? 0) * age;
  if (far) { e.x = t.x; e.y = t.y; e.z = t.z; e.rot = t.r; e.px = NaN; }
  else { e.x += (tx - e.x) * k; e.z += (tz - e.z) * k; e.y += (t.y - e.y) * k; e.rot += wrap(t.r - e.rot) * k; }
  e.legRot = (e.legRot ?? e.rot); e.legRot += wrap(t.l - e.legRot) * k; e.legBack = !!t.b;
  e.pitch += (t.p - e.pitch) * k; e.aim += (t.a - e.aim) * Math.min(1, dt * 10); if (t.k > e.kick) e.kick = t.k; e.rel = t.e;
  e.hp = t.h; setSeat(e, t.q);
  if (t.u > 0) { if (e.stun <= 0) e.flash = 0.18; e.stun = t.u; } else if (e.stun > 0) { e.stun = 0; e.hp = Math.max(e.hp, COMBAT.reviveHp); reviveEntity(e); }
  if (e.nlast !== t) { e.nlast = t; e.nq = t.nq ?? 0; e.nu = t.nu ?? 0; } else if (e.nq) e.nu = Math.max(0, (e.nu ?? 0) + (e.nq === 3 ? -dt : dt));   // lựu đạn: bản tin mới → lấy số liệu của nó; giữa hai bản tin → tự chạy tiếp cho mượt
  const gid = GUN_ID[t.g]; if (gid && u.gunId !== gid && u.gunRig) { u.gunId = gid; equipGun(u.gunRig as GunRig, gid); }
}

/** every frame, while a PvP match runs */
export function netTick(dt: number) {
  if (!NET.on) return;
  NET.t += dt;
  // who is still here? (a human silent for 5 s, or never seen within 30 s, is taken over by the AI)
  for (let j = 0; j < NET.humanCount; j++) {
    if (j === G.slot) continue;
    const ls = NET.lastSeen.get(j), here = ls === undefined ? NET.t < 30 : NET.t - ls < 5;
    if (!here && !NET.gone.has(j)) { NET.gone.add(j); const e = entities[j]; e.tx = e.x; e.tz = e.z; e.wait = 0; }
    else if (here && NET.gone.has(j)) NET.gone.delete(j);
  }
  electMaster();
  NET.sendAcc = 0;   // pose is sent by a 20 Hz timer (startNet), independent of the render frame rate
  if (isMaster() && (NET.botAcc += dt) >= 0.1) { NET.botAcc = 0; sendBots(); }
  if (isMaster() && (NET.skyAcc += dt) >= 1) { NET.skyAcc = 0; const k = netSkyNow(); netSend({ t: "tm", h: k.h, sr: k.sr, ss: k.ss }); }
  if ((NET.horseAcc += dt) >= (horseBusy() ? 0.066 : 0.12)) {   // ngựa đang được cưỡi / đang nhảy: gửi dày như tư thế người (cú nhảy chỉ kéo dài ~0,6 s)
    NET.horseAcc = 0; const hs = horseSnap(); if (hs.length) netSend({ t: "hz", n: hs }); }
  for (const [i, t] of rx) if (netDriven(i)) applyTgt(entities[i], t, dt);
}
/** forget what we knew about a soldier (e.g. it died) */
export const netForget = (i: number) => { rx.delete(i); };
