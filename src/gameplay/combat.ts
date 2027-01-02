import { myLook } from "../profile/apply";
import { playBark } from "../meetVoice";
import { emit } from "../events";
import { t } from "../i18n";
import * as THREE from "three";
import { locale } from "../i18n";
import { G } from "../state";
import { GUNS, GRENADE, COMBAT, SWAP, type GunId } from "../config";
import { W, M, MV, GEAR, baseMaxHp, refillAmmo, resetNade } from "../weaponState";
import { HORSE } from "../world/horses";
import { reduced, statsOf } from "../profile/stats";
import { lookOfEntity } from "../profile/apply";
import { entities, me, suitMat, layEntity, reviveEntity, markDead } from "../world/characters";
import { rig, muzzleWorld, magWorld, nadeWorld, firstNow, viewGuns } from "../world/camera";
import { camera, scene, canvasEl } from "../world/scene";
import { BOMB } from "../world/cineState";
import { wallMeshes, WALLS, intersectWalls } from "../world/map";
import { voxelRay } from "../world/voxhit";
import { bulletRay, type TreeRec, type TreeBox } from "../world/shootable";
import { shootTree, chips, woodHitSfx, blastTrees } from "../world/debris";
import { breakRay, breakHit, type BreakHit } from "../world/ndBreak";
import { walkable, groundAt, terrainRay, rayWater, surfaceAt } from "../world/island";
import { equipGun, setFlash, type GunRig } from "../world/guns";
import { trailActive, burst, tracer, impact, explosion, dropMag, flyPin, hole, splash, waterBlast, hideScorchNear } from "../world/fx";
import { digCrater } from "../world/terrain";
import { igniteBlast } from "../world/fire";
import { buildGrenade } from "../world/guns";
import { sfx } from "../audio";
import { applyCc, ccStunned, resetCc } from "../world/meleeCc";
import { LOADOUT, onLoadout } from "./loadout";
import { MEL, MELEE, COMBO, SKILL2 } from "./melee";
import { sparks } from "../world/meleeVfx";
import { hitFx } from "../world/meleeSkills";
import { playFlurry, type FlurryMsg } from "../world/flurryFx";
import { flurryProps } from "../world/flurryTargets";
import { meleeFx, setMyMove } from "./meleeView";
import { meleeHitTime } from "../world/meleePose";
import { toast } from "../ui/dom";
import { hitMark } from "../ui/weaponHud";
import { keys } from "../input";
import { onFriendlyHit, hostileReset, hurtPlayer, onPlayerShot } from "./hostile";
import { NET, netDriven, isHuman, aiHere, isMaster } from "../net/state";
import { netFire, netSend } from "../net/net";
import { AW, bossRadius } from "./awakeState";
import { classifyHit, classifyBlast, reactHit, type HitInfo } from "../world/hitreact";
import { horseRay, hitHorse, blastHorses, meleeHorses } from "../world/horses";
import type { Entity } from "../types";

/**
 * Chiến đấu: súng (bắn tia — hitscan), nạp đạn, lựu đạn.
 * Rules: a teammate who runs out of health is DEAD FOR GOOD (recorded on-chain via reportFriendlyKill) — no reviving.
 * Riêng GIÁN ĐIỆP: phát hạ gục đầu tiên mỗi lượt là ám sát thật (hooks.lethal → actions.ts → contract), dùng chung hạn mức 1 lần/lượt với phím Q.
 */
export const hooks = { botDown: (_i: number) => {}, lethal: (_e: Entity) => {}, friendlyKill: (_e: Entity) => {}, shake: (_v: number) => {}, callShot: (_victim: Entity, _by: Entity): boolean => false };   // main.ts gán (tránh import vòng với actions.ts)

const O = new THREE.Vector3(), D = new THREE.Vector3(), MZ = new THREE.Vector3(), P = new THREE.Vector3(), T = new THREE.Vector3(), U = new THREE.Vector3();
const rc = new THREE.Raycaster();
let relPrev = 0, wasBusy = false;
const playing = () => G.phase === "play" && !G.mini && !G.ghost && me().stun <= 0 && !ccStunned(G.slot) && me().seat < 0 && !(NET.on && NET.meetUntil > Date.now());   // ngồi họp quanh lửa: tay không, không bắn / nạp / đổi súng / ném lựu đạn
const canAim = () => rig.locked;
/** Hai tay bận: đang lăn hoặc đang bơi (di chuyển) thì không bắn / nạp / ném lựu đạn. Đứng yên trên nước vẫn bắn được. */
const busy = () => MV.roll > 0 || MV.swimming;
let swimHintT = 0;
function busyHint() { if (MV.swimming && performance.now() - swimHintT > 1500) { swimHintT = performance.now(); toast(t("toast.swim")); } }
const gunRig = () => me().g.userData.gunRig as GunRig;

/* ───────────── Nhắm: tia ngắm (O = gốc, D = hướng) ───────────── */
function aimRay(spread: number) {
  const m = me();
  { // thứ nhất / thứ ba: bắn theo hướng nhìn (tâm màn hình)
    camera.getWorldDirection(D); O.copy(camera.position);
    if (!firstNow()) O.addScaledVector(D, Math.hypot(camera.position.x - m.x, camera.position.y - (m.y + 1.5), camera.position.z - m.z));   // bắt đầu từ chỗ người chơi, không phải sau lưng
  }
  if (spread > 0) { D.x += (Math.random() - 0.5) * 2 * spread; D.y += (Math.random() - 0.5) * 2 * spread; D.z += (Math.random() - 0.5) * 2 * spread; D.normalize(); }
}

/** Giao tia với hình trụ (người): bán kính 0.42, cao 1.85. Trả về khoảng cách t hoặc null. */
function cyl(e: Entity): number | null {
  const ox = O.x - e.x, oz = O.z - e.z, a = D.x * D.x + D.z * D.z; if (a < 1e-8) return null;
  const b = 2 * (ox * D.x + oz * D.z), c = ox * ox + oz * oz - (bossRadius(e.i) || 0.42) ** 2, disc = b * b - 4 * a * c; if (disc < 0) return null;
  const sq = Math.sqrt(disc); let t = (-b - sq) / (2 * a); if (t < 0) t = (-b + sq) / (2 * a); if (t < 0) return null;
  const y = O.y + D.y * t; return y >= e.y && y <= e.y + (bossRadius(e.i) ? 8.5 : 1.85) ? t : null;
}
interface Hit { t: number; e: Entity | null; head: boolean; kind: "air" | "wall" | "ground" | "water" | "ent" | "horse"; horse?: import("../world/horses").HorseT; mat?: "stone" | "metal" | "wood" | "leaf"; tree?: TreeRec; tbox?: TreeBox; brk?: BreakHit }
const O0 = new THREE.Vector3();   // gốc tia ban đầu (đạn xuyên kính thì tạm dời O)
const HN = new THREE.Vector3();   // pháp tuyến bề mặt trúng đạn (cho lỗ đạn)
const VN = new THREE.Vector3();
function trace(range: number): Hit {
  const h: Hit = { t: range, e: null, head: false, kind: "air" };
  rc.set(O, D); rc.far = range;
  HN.copy(D).negate();
  const w = intersectWalls(rc)[0];
  if (w) { h.t = w.distance; h.kind = "wall"; h.mat = w.object.userData.mat; if (w.face) HN.copy(w.face.normal).transformDirection(w.object.matrixWorld); }
  { const tg = terrainRay(O.x, O.y, O.z, D.x, D.y, D.z, h.t); if (tg >= 0) { h.t = tg; h.kind = "ground"; h.mat = undefined; const x = O.x + D.x * tg, z = O.z + D.z * tg; HN.set(groundAt(x - 0.5, z) - groundAt(x + 0.5, z), 1, groundAt(x, z - 0.5) - groundAt(x, z + 0.5)).normalize(); } }   // đồi/vách/mặt đất
  { const tw = rayWater(O.x, O.y, O.z, D.x, D.y, D.z, h.t); if (tw > 0) { h.t = tw; h.kind = "water"; } }   // mặt nước (biển hoặc hồ): đạn trúng mặt phẳng nước trước khi chạm đáy
  { const vh = voxelRay(O, D, h.t, VN); if (vh) { h.t = vh.t; h.kind = "wall"; h.mat = vh.mat; HN.copy(VN); h.tree = undefined; h.tbox = undefined; } }   // nhà thờ + tượng hiệp sĩ (DDA trên lưới voxel): có vết đạn đúng mặt khối
  { const bh = bulletRay(O, D, h.t, VN); if (bh) { h.t = bh.t; h.kind = "wall"; h.mat = bh.mat; h.tree = bh.tree; h.tbox = bh.tbox; HN.copy(VN); } }   // mọi vật cản dựng từ khối (nhà, đá, cột…) + CÂY
  { const bk = breakRay(O, D, h.t, VN); if (bk) { h.t = bk.t; h.kind = "wall"; h.mat = bk.kind === "wood" ? "wood" : undefined; h.brk = bk; h.tree = undefined; h.tbox = undefined; HN.copy(VN); } }   // ghế gỗ + kính màu nhà thờ: trúng là gãy / vỡ (world/ndBreak.ts)
  for (const e of entities) {
    if (e.i === G.slot || e.dead || e.out || e.stun > 0 || !e.g.visible) continue;   // chỉ trúng người đang nhìn thấy
    const t = cyl(e);
    if (t !== null && t < h.t) { h.t = t; h.e = e; h.kind = "ent"; h.head = O.y + D.y * t - e.y > (bossRadius(e.i) ? 6.5 : 1.5); }
  }
  { const hh = horseRay(O, D, h.t); if (hh) { h.t = hh.t; h.e = null; h.kind = "horse"; h.horse = hh.h; h.head = hh.head; h.tree = undefined; h.tbox = undefined; } }   // ngựa (trúng đạn = chảy máu, mất máu)
  return h;
}

/* ───────────── Sát thương ───────────── */
/** PvP: hạ gục tạm thời (choáng) — chỉ gián điệp mới giết thật (on-chain). `remoteShooter`: sát thương do người khác bắn tới (máy chủ bot áp dụng) nên không bao giờ là ám sát. */
function pvpDamage(e: Entity, dmg: number, head: boolean, hit: HitInfo | null) {
  e.flash = 0.18; sfx.hit();
  if (isHuman(e.i) && G.call && G.phase === "play") { if (isMaster()) hooks.callShot(e, me()); else netSend({ t: "cshot", v: e.i }); }   // bắn trúng NGƯỜI CHƠI khác lúc đang chờ họp → master hủy họp + quy gián điệp (bot thì applyHit lo)
  if (netDriven(e.i)) {   // soldier simulated elsewhere: tell its owner (human victim, or the bot master)
    hitMark(head ? 2 : 1);
    e.g.userData.face?.(1); e.g.userData.painT = 0.8; if (hit) reactHit(e, hit);   // PvP: I see the soldier flinch right away (the owner machine runs the real reaction)
    if (G.role === 1 && !G.killUsed && !G.ghost && G.phase === "play" && e.hp - (isHuman(e.i) ? reduced(dmg, statsOf(lookOfEntity(e.i).outfit)) : dmg) <= 0) { hooks.lethal(e); return; }
    const m = me(); netSend({ t: "h", v: e.i, d: Math.round(dmg), hd: head ? 1 : 0, fx: Math.round(m.x * 10) / 10, fz: Math.round(m.z * 10) / 10 });
    return;
  }
  applyHit(e, dmg, head, hit, true);
}
/** bot do máy này điều khiển bị trúng (từ chính mình hoặc từ tin nhắn của máy khác) */
export function applyHit(e: Entity, dmg: number, head: boolean, hit: HitInfo | null, mine: boolean, shooter: Entity = me()) {
  if (e.stun > 0 || e.dead || e.out) return;
  if (AW.mode !== "none") return;   // alarm: cease fire · final fight: netHurtBot / damageEntity route it
  e.hp -= dmg; e.flash = 0.18; e.g.userData.painT = 0.8; if (hit) e.g.userData.lastHit = { info: hit, at: performance.now() };
  const callCut = hooks.callShot(e, shooter);   // PvP: bot bị bắn lúc đang chờ họp → hủy họp (master quyết định, báo cho các máy khác)
  if (e.hp > 0) { e.g.userData.face?.(1); if (hit) reactHit(e, hit); if (aiHere(e.i) && !callCut) onFriendlyHit(e, shooter); return; }   // PvP: same reaction as solo — flinch, "WHY YOU SHOT ME??", aim back / hunt the shooter
  hitMark(3);
  if (mine && G.role === 1 && !G.killUsed && !G.ghost && G.phase === "play") { hooks.lethal(e); return; }
  e.hp = 0;
  if (NET.on && COMBAT.pvpLethal) { markDead(e.i, toast); netSend({ t: "kill", v: e.i }); hooks.botDown(e.i); return; }   // PvP: a soldier run by the AI dies for real too; every machine hears "kill" and lays the body down
  e.stun = COMBAT.stunTime; layEntity(e);
}
export function netHurtBot(i: number, d: number, head: boolean, from = -1, fx = NaN, fz = NaN) {
  const e = entities[i]; if (!e || netDriven(i)) return;
  if (NET.on && NET.meetUntil > Date.now()) return;   // a meeting is running: the soldiers at the fire cannot be hurt
  const sh = from >= 0 && entities[from] ? entities[from] : me();
  if (AW.mode === "boss") return void AW.damage(i, d, sh.i);
  const hit = Number.isFinite(fx) && Number.isFinite(fz) ? classifyHit(e, { x: e.x, y: e.y + (head ? 1.6 : 1.1), z: e.z }, { x: e.x - fx, z: e.z - fz }, head, d) : null;   // bullet flew from the shooter to the victim
  applyHit(e, d, head, hit, false, sh);
}
function damageEntity(e: Entity, dmg: number, head: boolean, hit: HitInfo | null = null) {
  if ((G.role === null && !NET.on) || e.stun > 0 || e.dead || e.out) return;   // chưa chia vai: đạn không gây sát thương (chưa ghi được lên chuỗi)
  if (AW.mode === "alarm") return;
  if (AW.mode === "boss") { e.flash = 0.18; sfx.hit(); hitMark(head ? 2 : 1); return void AW.damage(e.i, AW.boss === G.slot ? dmg * 1.6 : dmg, G.slot); }
  if (NET.on) return pvpDamage(e, dmg, head, hit);
  e.hp -= dmg; e.flash = 0.18; sfx.hit();
  const callCut = hooks.callShot(e, me());   // đang chờ họp mà bắn bot → hủy họp, cả đội quét quanh tìm người bắn (xem meeting.ts)
  if (hit) e.g.userData.lastHit = { info: hit, at: performance.now() };   // markDead đọc để chọn kiểu gục ngã theo vùng trúng / hướng đạn
  if (e.hp > 0) { hitMark(head ? 2 : 1); e.g.userData.face?.(1); e.g.userData.painT = 0.8; if (hit) reactHit(e, hit); if (!callCut) onFriendlyHit(e); return; }   // trúng đạn: nhăn mặt + phản ứng theo vùng (tay / vai / chân / đầu…)   // trúng đạn: nhăn mặt nhắm mắt                  // trúng đạn: đồng đội hét lên, chất vấn, chĩa súng lại
  hitMark(3);
  if (G.role === 1 && !G.killUsed && !G.ghost && G.phase === "play") hooks.lethal(e);   // gián điệp: hạ gục thật (on-chain), 1 lần/lượt
  else { e.hp = 0; hooks.friendlyKill(e); }                                          // anyone else: the victim is dead for good (on-chain)
}

/* ───────────── Bắn ───────────── */
/** Chơi đơn: chưa chia vai xong thì cấm bắn và ném lựu đạn (vẫn đi lại, đổi súng, ngắm bình thường). */
let lockHintT = 0;
function disarmed() {
  if (AW.mode === "boss" && AW.boss === G.slot) return true;   // đang là quái thú: chỉ dùng chiêu Q / F / C / X
  if (G.role !== null) return false;
  if (performance.now() - lockHintT > 2000) { lockHintT = performance.now(); toast(locale.lang === "vi" ? "🔒 Đang chia vai: chưa được bắn / ném lựu đạn" : "🔒 Dealing roles: no shooting or grenades yet"); }
  return true;
}
function fire() {
  const g = GUNS[W.cur];
  W.ammo[W.cur]--; W.cd = 1 / g.rate; W.kick = 1; W.flashT = 0.05; W.aimT = 2.2;
  W.recoil += g.recoil; W.bloom = Math.min(g.bloom, W.bloom + g.bloom * 0.22);
  sfx.shot(g.id);
  const moving = keys.KeyW || keys.KeyA || keys.KeyS || keys.KeyD;
  const spread = W.scoped ? 0 : (g.spread + W.bloom) * (W.ads ? 0.45 : 1) * (moving ? 1.5 : 1);   // qua kính súng ngắm: bắn chính xác tuyệt đối
  muzzleWorld(MZ);
  for (let k = 0; k < g.pellets; k++) {
    aimRay(spread);
    const o0 = O0.copy(O), bpow = Math.max(0.5, g.dmg / 30), bevs: number[][] = []; let off = 0, r = trace(g.range);
    for (let n = 0; n < 3 && r.kind === "wall" && r.brk?.kind === "glass"; n++) {   // kính: vỡ rồi đạn bay TIẾP qua lỗ vỡ (tối đa 3 lớp)
      P.copy(O).addScaledVector(D, r.t); const ev = breakHit(r.brk, P, D, bpow); if (ev) bevs.push(ev);
      off += r.t + 0.05; if (off >= g.range) break;
      O.copy(o0).addScaledVector(D, off); r = trace(g.range - off);
    }
    O.copy(o0); r.t += off; P.copy(O).addScaledVector(D, r.t);
    if (r.kind === "wall" && r.brk) { const ev = breakHit(r.brk, P, D, bpow); if (ev) bevs.push(ev); }   // ghế gãy / lớp kính cuối
    tracer(MZ, P, myLook().trail); if (trailActive() && k === 0) burst(MZ, "zap", 7, 3.2, 0.035, 0.28, 0.6);   // tia lửa tóe ra ở nòng, cùng màu vệt đạn
    if (NET.on) netFire(W.cur, MZ, P, r.e || r.horse ? "b" : r.kind === "water" ? "w" : r.kind === "ground" ? "d" : r.kind === "wall" ? "s" : "", r.tree && r.tbox ? { t: r.tree, tb: r.tbox, dir: D, n: HN, power: Math.max(0.5, g.dmg / 30) } : undefined, bevs);
    onPlayerShot(O, D, r.t);   // bot bị trúng / thấy đường đạn thì nhìn quanh tìm người bắn
    if (r.e) {
      const fall = r.t < g.range * 0.4 ? 1 : 1 - 0.45 * ((r.t - g.range * 0.4) / (g.range * 0.6));   // xa thì yếu đi
      const dm = g.dmg * fall * (r.head ? COMBAT.headMul : 1);
      impact(P, "blood"); damageEntity(r.e, dm, r.head, classifyHit(r.e, P, D, r.head, dm));
      emit({ type: "hit", gun: g.id, head: !!r.head, dist: r.t, killed: r.e.hp <= 0 });   // thành tựu (profile/achievements.ts) — chỉ phát sự kiện
    } else if (r.horse) {                                                               // ngựa: máu bắn tung toé + mất máu (xem world/horses.ts)
      const fall = r.t < g.range * 0.4 ? 1 : 1 - 0.45 * ((r.t - g.range * 0.4) / (g.range * 0.6));
      hitHorse(r.horse, g.dmg * fall * (r.head ? COMBAT.headMul : 1), P); sfx.hit(); hitMark(r.head ? 2 : 1);
    } else if (r.kind === "water") { splash(P, g.id === "sniper" ? 1.5 : 1); sfx.waterShot(Math.hypot(me().x - P.x, me().z - P.z)); }   // đạn chạm nước: tóe nước + tiếng riêng
    else if (r.kind === "ground") { impact(P, "dust"); hole(P, HN); }
    else if (r.kind === "wall") {
      if (r.brk) { /* ghế / kính nhà thờ: đã phá ở trên (kèm bụi, mảnh vỡ, âm thanh) */ }
      else if (r.tree && r.tbox) {                                                           // CÂY: lá rụng · mảnh gỗ văng · bắn dồn 1 chỗ thì gãy thân
        shootTree(r.tree, r.tbox, P, D, HN, Math.max(0.5, g.dmg / 30));
        if (r.mat === "wood") { const hg = hole(P, HN, "wood"); (r.tree.decals ??= []).push([hg, P.y, hg.userData.s]); woodHitSfx(); }
      } else if (r.mat === "leaf") { impact(P, "dust"); }
      else {
        impact(P, r.mat === "stone" ? "dust" : trailActive() ? "zap" : "spark"); hole(P, HN, r.mat ?? "dirt");
        if (r.mat === "stone") chips(P, 3, [0.62, 0.6, 0.55], HN, 3); else if (r.mat === "wood") { chips(P, 4, [0.45, 0.3, 0.18], HN, 3.5); }
      }
    }   // đá nhà thờ: bụi đá · giáp tượng / tường khác: tia lửa
  }
}

export function startReload() {
  const g = GUNS[W.cur];
  if (!playing() || busy() || W.nade || W.lock > 0 || W.reload > 0 || W.ammo[W.cur] >= g.mag || W.reserve[W.cur] <= 0) return;
  W.reload = W.reloadDur = g.reload; sfx.reload(g.reload); relPrev = 0;
}
function finishReload() {
  const g = GUNS[W.cur], take = Math.min(g.mag - W.ammo[W.cur], W.reserve[W.cur]);
  W.ammo[W.cur] += take; W.reserve[W.cur] -= take;
}
/** Đổi súng (phím 1-3 / lăn chuột): thời gian rút súng từ lưng / hông = stow (cất súng cũ) + reach (tay vươn) + draw·0.55 — chưa xong thì chưa bắn / nạp được. Phím 4 = lựu đạn. */
let meleeMode = LOADOUT.melee;
function drawMelee(k: number) {
  MEL.i = LOADOUT.slots[k]; MEL.on = true; MEL.hit = MEL.skill = MEL.skill2 = false; MEL.charge = 0;
  resetNade(); W.reload = 0; W.ads = false; M.left = M.right = false; sfx.swap();
}
function applyLoadout() { meleeMode = LOADOUT.melee; if (meleeMode && W.nade) resetNade(); MEL.on = meleeMode; MEL.i = LOADOUT.slots[0]; MEL.charge = 0; }
onLoadout(applyLoadout); applyLoadout();
export function selectWeapon(i: number) {
  if (!playing()) return;
  if (i > GUNS.length) return;
  if (meleeMode) { if (i >= 0 && i < LOADOUT.slots.length) drawMelee(i); return; }   // bộ cận chiến: phím 1-4 đều là vũ khí, không có lựu đạn
  MEL.on = false;
  if (i === GUNS.length) return void equipNade(false);
  if (i < 0 || i >= GUNS.length) return;
  if (W.nade) {                                  // đang cầm lựu đạn: chưa giật chốt / đang ném thì không đổi
    if (W.gHold || W.gAuto || W.gThrowT > 0) return;
    resetNade(); W.cur = i; W.reload = 0; W.ads = false; W.lock = SWAP.reach + SWAP.draw * 0.55; W.swapT = 1; sfx.swap(); equipGun(gunRig(), GUNS[i].id as GunId); return;
  }
  if (i === W.cur) return;
  W.cur = i; W.reload = 0; W.swapT = 1; W.ads = false; W.lock = SWAP.stow + SWAP.reach + SWAP.draw * 0.55; sfx.swap();
  equipGun(gunRig(), GUNS[i].id as GunId);
}
export const cycleWeapon = (d: number) => { const n = meleeMode ? LOADOUT.slots.length : GUNS.length; selectWeapon(((meleeMode ? Math.max(0, LOADOUT.slots.indexOf(MEL.i)) : W.cur) + d + n) % n); };

/* ───────────── Lựu đạn ─────────────
 * Phím 4: tay phải móc túi hông trái lấy lựu đạn → GIỮ chuột trái: giật chốt (chốt bay ra), người ngả ra sau → THẢ chuột: vung tay ném (giữ lâu sau khi rút chốt = ném xa hơn).
 * Bấm nhanh (thả sớm) hoặc phím G: tự giật chốt rồi ném luôn, xong tự rút lại súng. */
interface Gren { m: THREE.Object3D; v: THREE.Vector3; t: number; w?: boolean; bot?: boolean; vis?: boolean }   // vis: chỉ để nhìn (PvP: lựu đạn bot do máy master ném) — KHÔNG tự nổ, tiếng nổ + sát thương đến từ tin "n" của master
const grens: Gren[] = [];

function equipNade(quick: boolean) {
  if (!playing() || disarmed() || W.grenades <= 0 || W.grenCd > 0) return;
  if (busy()) return void busyHint();
  if (W.nade) { if (quick && !W.gHold && !W.gAuto && W.gThrowT <= 0) W.gQuick = true; return; }
  W.nade = true; W.gQuick = quick; W.gHold = false; W.gAuto = false; W.gHoldT = 0; W.gThrowT = 0; W.gThrown = false; W.gPin = false; W.reload = 0; W.ads = false;
  W.gDrawT = -SWAP.stow;          // âm = còn đang cất súng cũ về dây đeo (gunpose.ts), xong mới móc túi
  sfx.swap();
}
/** Về lại súng (xong ném / hết lựu đạn / bị gián đoạn): rút súng từ dây đeo. */
function leaveNade() { resetNade(); W.lock = SWAP.reach + SWAP.draw * 0.55; W.swapT = 1; }
export function throwGrenade() {
  if (meleeMode) return;
  MEL.on = false; equipNade(true); }   // phím G (bộ cận chiến không ném được)

/** Câu thoại khi ném lựu đạn: hiện chữ + đọc thành tiếng (Web Speech API, giọng tiếng Anh) — cách làm của game tham khảo. */
const GREN_LINE = "Zama fire in the hole";
function sayGren() {
  toast('🗣️ "' + GREN_LINE + '"');
  try { playBark(G.slot, GREN_LINE, false, 0.9); } catch { /* không có âm thanh */ }   // giọng Kokoro của chính nhân vật người chơi
}
function launch() {
  sayGren(); sfx.nadeLaunch();
  W.grenades--; W.grenCd = GRENADE.cooldown; W.aimT = Math.max(W.aimT, 1);
  aimRay(0);
  const mesh = buildGrenade(); (mesh.userData.pin as THREE.Object3D).visible = false;   // chốt đã rút
  mesh.scale.setScalar(1.3); nadeWorld(mesh.position);
  if (firstNow()) mesh.position.copy(O).addScaledVector(D, 0.5).y -= 0.2;
  const v = new THREE.Vector3().copy(D).multiplyScalar(W.gPow); v.y += 3;
  scene.add(mesh); grens.push({ m: mesh, v, t: GRENADE.fuse });
  if (NET.on) { const r = (n: number) => Math.round(n * 100) / 100; netSend({ t: "pg", p: [r(mesh.position.x), r(mesh.position.y), r(mesh.position.z)], v: [r(v.x), r(v.y), r(v.z)], f: GRENADE.fuse }); }   // PvP: người chơi khác thấy quả lựu đạn của mình bay (vụ nổ vẫn do tin "n" báo)
}
/** Máy trạng thái ném: móc túi (gDrawT) → giữ chuột (gHold, gHoldT) / tự động (gAuto) → vung tay (gThrowT) → phóng khi tay đã giơ ra trước (gThrown). */
function updateNade(dt: number, ok: boolean) {
  if (!W.nade) return;
  if (!ok) { resetNade(); return; }
  if (busy()) { if (W.gHold || W.gAuto) toast(t("toast.hands")); leaveNade(); return; }
  if (W.grenades <= 0 && W.gThrowT <= 0) { leaveNade(); return; }
  W.gDrawT += dt; W.aimT = Math.max(W.aimT, 0.5);   // quay người theo hướng nhìn khi cầm lựu đạn
  const PT = GRENADE.pin, TH = GRENADE.throwT, ready = W.gDrawT >= GRENADE.draw * 0.7;
  const down = M.left, wasHold = W.gHold;
  if (W.gThrowT <= 0) {
    if (!W.gHold && !W.gAuto && M.pressed && ready && W.grenCd <= 0) { W.gHold = true; W.gHoldT = 0; W.gPin = false; sfx.swap(); }
    if (!W.gHold && !W.gAuto && W.gQuick && ready && W.grenCd <= 0) { W.gAuto = true; W.gHoldT = 0; W.gPin = false; }       // phím G: tự giật chốt
    if (W.gHold) {
      W.gHoldT += dt;
      if (!down && wasHold) {                     // thả chuột
        W.gHold = false;
        if (W.gHoldT < PT) W.gAuto = true;                                                    // bấm nhanh: tự làm nốt thao tác giật chốt rồi ném
        else { W.gPow = GRENADE.speed + (GRENADE.speedMax - GRENADE.speed) * Math.min(1, (W.gHoldT - PT) / 0.7); W.gThrowT = TH; W.gThrown = false; sfx.nadeThrow(); }
      }
    } else if (W.gAuto) {
      W.gHoldT += dt * 1.5;
      if (W.gHoldT >= PT) { W.gAuto = false; W.gHoldT = PT; W.gPow = GRENADE.speed; W.gThrowT = TH; W.gThrown = false; sfx.nadeThrow(); }
    }
    if ((W.gHold || W.gAuto) && !W.gPin && W.gHoldT >= PT * 0.7) {   // chốt bị giật ra: bay đi
      W.gPin = true; sfx.pin(); nadeWorld(P, true);
      U.set(-1.6, 1.4, firstNow() ? -0.8 : 0.8).applyQuaternion(firstNow() ? camera.quaternion : _id.setFromEuler(_eu.set(0, me().rot, 0)));   // bay sang bên tay trái, lên và ra trước
      flyPin(P, U);
    }
    return;
  }
  W.gThrowT -= dt;
  if (!W.gThrown && W.gThrowT <= TH * 0.55) { W.gThrown = true; launch(); }
  if (W.gThrowT <= 0) {
    W.gThrowT = 0;
    if (W.gQuick || W.grenades <= 0) leaveNade();
    else { W.gDrawT = 0; W.gThrown = false; W.gPin = false; W.gHold = false; W.gAuto = false; W.gHoldT = 0; }   // còn quả: lại móc túi
  }
}
const _id = new THREE.Quaternion(), _eu = new THREE.Euler();
export function netExplode(x: number, y: number, z: number, water: boolean, bot: boolean) { explode(new THREE.Vector3(x, y, z), water, bot, true); }
function explode(p: THREE.Vector3, water = false, bot = false, remote = false) {
  if (NET.on) p.set(Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10, Math.round(p.z * 10) / 10);   // PvP: người ném và người nhận dùng CÙNG toạ độ (bản gửi đi làm tròn 0,1 m) → cây nào cháy / gãy giống hệt nhau
  if (NET.on && !remote) netSend({ t: "n", x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10, z: Math.round(p.z * 10) / 10, w: water ? 1 : 0, b: bot ? 1 : 0 });
  { const m0 = me(), d0 = Math.hypot(m0.x - p.x, (m0.y + 1) - p.y, m0.z - p.z); if (water) sfx.waterBlast(d0); else sfx.explode(d0); }   // nổ dưới nước = tiếng tũm + cột nước, không phải tiếng nổ khô
  if (water) { p.y = surfaceAt(p.x, p.z); waterBlast(p, GRENADE.radius); } else {
    const dug = digCrater(p);                                                      // nổ sát đất liền → khoét hố lõm thật (bước vào được), không vẽ vệt cháy phẳng lơ lửng
    if (dug) { hideScorchNear(p.x, p.z, 4); chips(P.set(p.x, p.y + 0.3, p.z), 46, [0.32, 0.22, 0.13], U.set(0, 1, 0), 8); }
    explosion(p, GRENADE.radius, !dug); blastTrees(p, GRENADE.radius * 1.6);
    blastHorses(p, GRENADE.radius, GRENADE.dmg);                                   // ngựa gần chỗ nổ cũng mất máu / chết
    igniteBlast(p, 4);                                                             // cây trong ~4 m (tính từ mép tán) bắt lửa → cháy lan sang cây gần nhau → còn gốc đen
  }   // cây trong ~10 m: trụi lá · gãy thân
  const m = me(); hooks.shake(Math.max(0, 1.5 * (1 - Math.hypot(m.x - p.x, m.z - p.z) / (GRENADE.radius * 5))));
  if (!G.ghost && G.phase === "play") {   // người chơi đứng gần cũng mất máu (kể cả lựu đạn do chính mình ném)
    const d = T.set(m.x, m.y + 0.9, m.z).distanceTo(p);
    if (d < GRENADE.radius) {
      let dmg = GRENADE.dmg * Math.pow(1 - d / GRENADE.radius, 1.3) * (bot ? 0.6 : 1);   // lựu đạn của bot yếu hơn 40%: trúng chính giữa không chết ngay
      U.copy(T).sub(p).normalize(); rc.set(p, U); rc.far = d; if (intersectWalls(rc).length) dmg *= 0.25;
      hooks.shake(0.5); hurtPlayer(dmg, p, true);
    }
  }
  if (AW.mode === "alarm") return;
  if (NET.on && !bot && !remote && G.call && G.phase === "play") {   // PvP: lựu đạn của MÌNH nổ trúng người chơi khác lúc đang chờ họp → hủy họp (người đó tự tính sát thương trên máy họ)
    const hv = entities.find((e) => e.i !== G.slot && isHuman(e.i) && !e.dead && !e.out && T.set(e.x, e.y + 0.9, e.z).distanceTo(p) < GRENADE.radius);
    if (hv) { if (isMaster()) hooks.callShot(hv, me()); else netSend({ t: "cshot", v: hv.i }); }
  }
  if (!bot && !remote) for (const e of entities) {   // lựu đạn của bot không làm đồng đội bị thương
    if (e.i === G.slot || e.dead || e.out || e.stun > 0 || (NET.on && isHuman(e.i))) continue;   // PvP: người chơi khác tự tính sát thương lựu đạn trên máy họ
    const d = Math.max(0, T.set(e.x, e.y + 0.9, e.z).distanceTo(p) - bossRadius(e.i)); if (d > GRENADE.radius) continue;
    let dmg = GRENADE.dmg * Math.pow(1 - d / GRENADE.radius, 1.3);
    U.copy(T).sub(p).normalize(); rc.set(p, U); rc.far = d;
    if (intersectWalls(rc).length) dmg *= 0.25;             // có vật chắn: giảm mạnh
    const push = Math.min(1.5, 2.5 / (d + 1)); e.x += U.x * push; e.z += U.z * push;  // hất ra
    damageEntity(e, dmg, false, classifyBlast(e, p, dmg));
    if (e.hp <= 0) emit({ type: "grenade:kill" });
  }
}
/** Bot ném lựu đạn về phía (tx, ty, tz): tính đường bay parabol để rơi gần đích (bay ~0,7–2 s), nổ sau khi chạm đất ~0,9 s để người chơi kịp chạy. */
export function throwBotGrenade(e: Entity, tx: number, ty: number, tz: number) {
  const mesh = buildGrenade(); (mesh.userData.pin as THREE.Object3D).visible = false; mesh.scale.setScalar(1.3);
  mesh.position.set(e.x + Math.sin(e.rot) * 0.4, e.y + 1.5, e.z + Math.cos(e.rot) * 0.4);
  const dx = tx - mesh.position.x, dz = tz - mesh.position.z, D = Math.hypot(dx, dz) || 1, tt = Math.max(0.7, Math.min(2, D / 14));
  const v = new THREE.Vector3((dx / D) * (D / tt), (ty - mesh.position.y + 0.5 * GRENADE.gravity * tt * tt) / tt, (dz / D) * (D / tt));
  scene.add(mesh); grens.push({ m: mesh, v, t: tt + 0.9, bot: true });
  { const m = me(); sfx.nadeThrow(Math.hypot(m.x - e.x, m.y - e.y, m.z - e.z)); }   // bot ném ở xa: nghe nhỏ / không nghe
  if (NET.on) { const r = (n: number) => Math.round(n * 100) / 100; netSend({ t: "bg", i: e.i, p: [r(mesh.position.x), r(mesh.position.y), r(mesh.position.z)], v: [r(v.x), r(v.y), r(v.z)], f: r(tt + 0.9) }); }   // PvP: các máy khác cũng thấy quả lựu đạn bay + nghe tiếng ném (chỉ master chạy bot nên chỉ master gửi)
}
/** PvP (máy KHÔNG phải master): master báo bot i vừa ném lựu đạn → vẽ quả lựu đạn bay y như bên master (cùng vị trí đầu, vận tốc, vật lý) + tiếng vung tay theo khoảng cách. Quả này không tự nổ. */
export function netBotGrenade(m: Record<string, unknown>) {
  const p = m.p as number[], v = m.v as number[], f = Number(m.f);
  if (!Array.isArray(p) || !Array.isArray(v) || p.length < 3 || v.length < 3 || ![...p, ...v, f].every((n) => Number.isFinite(n))) return;
  const mesh = buildGrenade(); (mesh.userData.pin as THREE.Object3D).visible = false; mesh.scale.setScalar(1.3);
  mesh.position.set(p[0], p[1], p[2]); scene.add(mesh);
  grens.push({ m: mesh, v: new THREE.Vector3(v[0], v[1], v[2]), t: Math.min(4, Math.max(0.2, f)), bot: true, vis: true });
  const a = me(); sfx.nadeThrow(Math.hypot(a.x - p[0], a.y - p[1], a.z - p[2]));
}
function updateGrenades(dt: number) {
  for (let i = grens.length - 1; i >= 0; i--) {
    const g = grens[i], p = g.m.position; g.t -= dt;
    g.v.y -= GRENADE.gravity * dt; p.addScaledVector(g.v, dt); g.m.rotation.x += dt * 9; g.m.rotation.z += dt * 6;
    const gy = groundAt(p.x, p.z) + 0.12;
    if (!g.w && p.y < surfaceAt(p.x, p.z) && gy - 0.12 < surfaceAt(p.x, p.z)) { g.w = true; splash(p, 1.4); { const dm = Math.hypot(me().x - p.x, me().z - p.z); if (dm < 60) sfx.splash(false, (0.9 / (1 + dm / 25)) * (1 - dm / 60)); } g.v.multiplyScalar(0.12); }   // rơi xuống biển / ao: chìm dần, vẫn nổ khi hết ngòi
    if (g.w) { g.v.y += GRENADE.gravity * dt * 0.85; g.v.multiplyScalar(Math.exp(-dt * 2.5)); if (p.y < gy) p.y = gy; if (g.t <= 0) { if (!g.vis) explode(p.clone(), true, g.bot); scene.remove(g.m); grens.splice(i, 1); } continue; }
    if (p.y < gy) {
      if (gy - p.y > 0.6) { p.x -= g.v.x * dt; p.z -= g.v.z * dt; g.v.x *= -0.4; g.v.z *= -0.4; }            // đập vào sườn dốc: nảy ngược
      else { p.y = gy; g.v.y = Math.abs(g.v.y) < 1.2 ? 0 : -g.v.y * 0.4; g.v.x *= 0.72; g.v.z *= 0.72; }
    }
    for (const [cx, cz, w, d] of WALLS) { // nảy khỏi vật cản
      const dx = p.x - cx, dz = p.z - cz, px = w / 2 + 0.12 - Math.abs(dx), pz = d / 2 + 0.12 - Math.abs(dz);
      if (px > 0 && pz > 0 && p.y < groundAt(cx, cz) + 2.8) { if (px < pz) { p.x += Math.sign(dx || 1) * px; g.v.x *= -0.5; } else { p.z += Math.sign(dz || 1) * pz; g.v.z *= -0.5; } }
    }
    if (g.t <= 0) { if (!g.vis) explode(p.clone(), false, g.bot); scene.remove(g.m); grens.splice(i, 1); }
  }
}

/* ───────────── Cập nhật mỗi frame ───────────── */
/* ───────────── Cận chiến ───────────── */
/** Chém mọi mục tiêu trong tầm `reach`, góc `arc` quanh hướng nhìn (không xuyên tường). Trả về tổng sát thương đã gây. */
/** khống chế kèm theo đòn đang đánh: [giây choáng, hất tung 0/1] */
let ccOn = [0, 0];
function withCc(stun: number, air: number, fn: () => void) { ccOn = [stun, air]; fn(); ccOn = [0, 0]; }
function strike(yaw: number, reach: number, arc: number, dmg: number, pull = false, push = 0): number {
  const m = me(), fx = Math.sin(yaw), fz = Math.cos(yaw); let total = 0;
  dmg = Math.round(dmg * (1 + MEL.power * 0.6));   // tụ lực: tối đa +60%
  for (const e of entities) {
    if (e.i === G.slot || e.dead || e.out || e.stun > 0) continue;
    const dx = e.x - m.x, dz = e.z - m.z, d = Math.hypot(dx, dz);
    if (d - bossRadius(e.i) > reach || Math.abs(e.y - m.y) > 2.2 || (d > 0.5 && (dx * fx + dz * fz) / d < arc)) continue;
    T.set(m.x, m.y + 1.2, m.z); U.set(dx, e.y - m.y, dz).normalize(); rc.set(T, U); rc.far = d;
    if (intersectWalls(rc).length) continue;
    if (pull && d > 1.6) { const x = m.x + (dx / d) * 1.4, z = m.z + (dz / d) * 1.4; if (walkable(x, z)) { e.x = x; e.z = z; if (NET.on) netSend({ t: "mp", v: e.i, x, z }); } }
    if (push && d > 0.1) { const x = e.x + (dx / d) * push, z = e.z + (dz / d) * push; if (walkable(x, z) && walkable((x + e.x) / 2, (z + e.z) / 2)) { e.x = x; e.z = z; if (NET.on) netSend({ t: "mp", v: e.i, x, z }); } }
    if (ccOn[0]) { applyCc(e.i, ccOn[0], ccOn[1]); if (NET.on) netSend({ t: "cc", v: e.i, s: ccOn[0], u: ccOn[1] }); }
    total += Math.min(dmg, Math.max(0, e.hp));
    const heavy = dmg >= 55; hitFx(P.set(e.x, e.y + 1.2, e.z), MELEE[MEL.i].color);
    hooks.shake(heavy ? 0.3 : 0.1); MEL.stop = heavy ? 0.1 : 0.05; sfx.meleeHit(MEL.i, heavy, AW.mode === "boss" || (lookOfEntity(e.i).def.hat as { kind?: string } | undefined)?.kind === "item");
    impact(P.set(e.x, e.y + 1.2, e.z), "blood"); damageEntity(e, dmg, false, classifyHit(e, P, U, false, dmg));
  }
  for (const { h, p } of meleeHorses(m.x, m.y, m.z, yaw, reach, arc)) {   // chém trúng ngựa
    T.set(m.x, m.y + 1.2, m.z); U.copy(p).sub(T); rc.far = U.length(); rc.set(T, U.normalize());
    if (intersectWalls(rc).length) continue;
    total += Math.min(dmg, Math.max(0, h.hp));
    const heavy = dmg >= 55; hitFx(P.copy(p), MELEE[MEL.i].color);
    hooks.shake(heavy ? 0.3 : 0.1); MEL.stop = heavy ? 0.1 : 0.05; sfx.meleeHit(MEL.i, heavy, false); hitMark(1);
    impact(P.copy(p), "blood"); hitHorse(h, dmg, P.copy(p));
  }
  return total;
}
/* đòn nhiều nhịp + chảy máu: hàng đợi theo thời gian game */
const later: { t: number; fn: () => void }[] = [];
const after = (t: number, fn: () => void) => later.push({ t, fn });
function bleed(yaw: number, r: number, ticks: number, dmg: number) {
  const m = me(), hurt = entities.filter((e) => e.i !== G.slot && !e.dead && !e.out && e.stun <= 0 && Math.hypot(e.x - m.x, e.z - m.z) - bossRadius(e.i) <= r && Math.abs(e.y - m.y) <= 2.2);
  for (let k = 1; k <= ticks; k++) after(k * 0.6, () => { for (const e of hurt) if (!e.dead && !e.out && e.stun <= 0) { impact(P.set(e.x, e.y + 1.2, e.z), "blood"); damageEntity(e, dmg, false, null); } });
}
function meleeSkill2(yaw: number) {
  const id = MELEE[MEL.i].id;
  if (id === "sword") [0, 0.25, 0.5].forEach((t, k) => after(t, () => withCc(k === 2 ? 1 : 0, 0, () => strike(yaw, 5, -1, 22, false, k === 2 ? 1.5 : 0))));
  else if (id === "dao") withCc(1, 1, () => strike(yaw, 6, 0.7, 70, false, 2.5));
  else if (id === "great") withCc(1, 1, () => strike(yaw, 6.5, 0.6, 85, false, 2.5));
  else if (id === "scythe") { bleed(yaw, 4.5, 4, 8); strike(yaw, 4.5, -1, 35); }
  else if (id === "dagger") { bleed(yaw, 2.8, 3, 6); for (let k = 0; k < 6; k++) after(k * 0.1, () => strike(yaw, 2.8, -1, 14)); }
  else withCc(1, 1, () => strike(yaw, 4, -1, 40, false, 3));
}
function meleeSkill(yaw: number) {
  const w = MELEE[MEL.i], m = me(), y = m.y + 1.1, fx = Math.sin(yaw), fz = Math.cos(yaw);
  if (w.id === "sword") { strike(yaw, 13, 0.93, 60); }
  else if (w.id === "dao") { strike(yaw, 4.2, -1, 75); }
  else if (w.id === "great") { strike(yaw, 4.8, -1, 88, false, 1.5); }
  else if (w.id === "scythe") {
    const got = strike(yaw, 6, 0, 55, true);
    W.hp = Math.min(W.maxHp, W.hp + got * 0.35);   // hút máu
  } else {   // dao găm: áp sát mục tiêu gần nhất · thương: lao thẳng, đâm mọi thứ trên đường
    const dash = w.id === "spear" ? 6 : 9;
    let go = 0;
    if (w.id === "spear") strike(yaw, dash + 1.5, 0.95, 65);
    for (let s = 0.5; s <= dash && !MV.riding; s += 0.5) {
      const x = m.x + fx * s, z = m.z + fz * s;
      T.set(m.x, m.y + 1, m.z); U.set(fx, 0, fz); rc.set(T, U); rc.far = s;
      if (!walkable(x, z) || intersectWalls(rc).length) break;
      go = s;
      if (w.id === "dagger" && entities.some((e) => e.i !== G.slot && !e.dead && !e.out && Math.hypot(e.x - x, e.z - z) < 1.3)) break;
    }
    if (go) { m.x += fx * go; m.z += fz * go; m.y = Math.max(m.y, groundAt(m.x, m.z)); m.px = NaN; }
    if (w.id === "dagger") strike(yaw, 2.4, -0.2, 90);
   
  }
}
/** LIÊN HOÀN TRẢM (tụ đủ lực): lướt "xoẹt" tới từng mục tiêu, chém, rồi kết liễu. Người và bot được ưu tiên, còn lượt thì lướt tới cây / cọc gỗ. Không có gì gần thì chém theo hình zigzag phía trước. */
function flurry(yaw: number) {
  const w = MELEE[MEL.i], i = MEL.i, start = me(), color = w.color;
  const foes = entities.filter((e) => e.i !== G.slot && !e.dead && !e.out && e.stun <= 0 && Math.abs(e.y - start.y) <= 2.2 && Math.hypot(e.x - start.x, e.z - start.z) <= 14)
    .sort((a, b) => Math.hypot(a.x - start.x, a.z - start.z) - Math.hypot(b.x - start.x, b.z - start.z)).slice(0, 5);
  const targets = [...foes.map((e) => ({ e, x: e.x, y: e.y, z: e.z, r: 0, post: false })), ...flurryProps(start.x, start.y, start.z, 14, 5 - foes.length).map((p) => ({ e: null, ...p }))];
  const show = (msg: FlurryMsg) => { playFlurry(msg); if (NET.on) netSend(msg); };   // mình thấy + gửi cho người chơi khác
  const N = Math.max(5, targets.length), STEP = 0.3, x0 = start.x, z0 = start.z, fx = Math.sin(yaw), fz = Math.cos(yaw);
  const clear = (x: number, z: number) => {   // không lướt xuyên tường / xuống nước
    const m = me(), dx = x - m.x, dz = z - m.z, d = Math.hypot(dx, dz); if (d < 0.1 || !walkable(x, z)) return false;
    T.set(m.x, m.y + 1, m.z); U.set(dx / d, 0, dz / d); rc.set(T, U); rc.far = d; return !intersectWalls(rc).length;
  };
  const moveTo = (x: number, z: number) => { const m = me(); m.x = x; m.z = z; m.y = groundAt(x, z); m.px = NaN; };
  const hitWith = (a: number, reach: number, dmg: number) => { const keep = MEL.i; MEL.i = i; const got = strike(a, reach, -1, dmg); MEL.i = keep; if (w.id === "scythe") W.hp = Math.min(W.maxHp, W.hp + got * 0.35); };
  MEL.cd = N * STEP + 0.6;
  for (let n = 0; n < N; n++) after(n * STEP, () => {
    const m = me(), g = targets.length ? targets[n % targets.length] : null, e = g?.e ?? null, side = n % 2 ? 1 : -1;
    const tx = g ? (e ?? g).x : x0 + fx * (2 + n * 1.5) + fz * side * 2, tz = g ? (e ?? g).z : z0 + fz * (2 + n * 1.5) - fx * side * 2;
    const a = Math.atan2(tx - m.x, tz - m.z), reach = 1.3 + (g?.r ?? 0);
    let px = tx, pz = tz;
    for (const off of [side * 0.7, -side * 0.7, 0]) { px = tx - Math.sin(a + off) * reach; pz = tz - Math.cos(a + off) * reach; if (clear(px, pz)) break; }   // một bên bị chắn thì thử bên kia
    const from = new THREE.Vector3(m.x, m.y + 1, m.z), sx = m.x, sz = m.z;
    if (clear(px, pz)) {
      show({ t: "fl", p: "d", i, v: [from.x, from.y, from.z, px, groundAt(px, pz) + 1, pz] });
      for (let k = 1; k <= 5; k++) after(k * 0.016, () => moveTo(sx + ((px - sx) * k) / 5, sz + ((pz - sz) * k) / 5));
    }
    after(0.1, () => {
      const p = me(), face = Math.atan2(tx - p.x, tz - p.z);
      setMyMove(i, -(n % 2)); meleeFx(i, -(n % 2), p.x, p.y + 1.1, p.z, face);
      if (NET.on) netSend({ t: "ml", i, k: -(n % 2), x: p.x, y: p.y + 1.1, z: p.z, yw: face });
      show({ t: "fl", p: "s", i, n, w: g?.post ? 1 : 0, v: [tx, (e ? e.y : groundAt(tx, tz)) + 1.1, tz, face] });
      if (e && n < foes.length) hitWith(face, 2.4, Math.round(w.dmg * 0.8));
      hooks.shake(0.2);
    });
  });
  after(N * STEP + 0.15, () => { setMyMove(i, -2); });
  after(N * STEP + 0.45, () => {   // cú kết: bổ xuống, nổ cột sáng
    const m = me(); show({ t: "fl", p: "f", i, v: [m.x, groundAt(m.x, m.z), m.z] });
    sfx.melee(i, true, 1); withCc(1.2, 0, () => hitWith(yaw, 4.5, Math.round(w.dmg * 0.8))); hooks.shake(0.6);
  });
}
/** Gây sát thương đúng khung va chạm của hoạt ảnh (giữ đúng loại vũ khí lúc ra đòn, kể cả khi đã đổi). */
function atImpact(k: number, fn: () => void) {
  const i = MEL.i;
  after(meleeHitTime(i, k), () => { const keep = MEL.i; MEL.i = i; fn(); MEL.i = keep; });
}
function showMelee(k: number, yaw: number) {
  const m = me(), y = m.y + 1.1;
  setMyMove(MEL.i, k); meleeFx(MEL.i, k, m.x, y, m.z, yaw);
  if (NET.on) netSend({ t: "ml", i: MEL.i, k, x: m.x, y, z: m.z, yw: yaw });
}
function updateMeleeAttack(dt: number, ok: boolean) {
  MEL.cd = Math.max(0, MEL.cd - dt); MEL.chain = Math.max(0, MEL.chain - dt);
  if (MEL.stop > 0) MEL.stop -= dt; else MEL.swing = Math.max(0, MEL.swing - dt * 3);   // hitstop: khựng nhát vung
  MEL.cd2.forEach((c, i) => (MEL.cd2[i] = Math.max(0, c - dt)));
  if (meleeMode && !MEL.on && !W.nade) MEL.on = true;
  if (!ok) { later.length = 0; MEL.charge = 0; }
  if (MEL.charge > 0 && !MEL.skill) {
    const before = MEL.charge; MEL.charge = Math.min(1.2, before + dt);
    if (Math.floor(before * 5) !== Math.floor(MEL.charge * 5)) { const m = me(); sparks(P.set(m.x, m.y + 0.8, m.z), MELEE[MEL.i].color, 10, 2, 0.4, -4); }
  }
  for (let i = later.length - 1; i >= 0; i--) if ((later[i].t -= dt) <= 0) later.splice(i, 1)[0].fn();
  MEL.skillCd.forEach((c, i) => (MEL.skillCd[i] = Math.max(0, c - dt)));
  const hit = MEL.hit || (M.left && MEL.charge <= 0), { skill, skill2 } = MEL; MEL.hit = MEL.skill = MEL.skill2 = false;
  if (!MEL.on || !ok || busy() || (!hit && !skill && !skill2) || disarmed()) return;
  const w = MELEE[MEL.i], d = camera.getWorldDirection(U), yaw = Math.atan2(d.x, d.z), m = me();
  if (skill && MEL.skillCd[MEL.i] <= 0) { MEL.skillCd[MEL.i] = w.cd; MEL.swing = 1; W.aimT = 0.6; const power = Math.min(1, MEL.charge / 1.2); MEL.charge = 0; const full = power >= 1, k = full ? 3 : 1;
    atImpact(k, () => { MEL.power = power; withCc(full ? 1.2 : 0, 0, () => (full && !MV.riding ? flurry(yaw) : meleeSkill(yaw))); MEL.power = 0; hooks.shake(0.45); }); showMelee(k, yaw); }
  else if (skill2 && MEL.cd2[MEL.i] <= 0) { MEL.cd2[MEL.i] = SKILL2[MEL.i].cd; MEL.swing = 1; W.aimT = 0.6; showMelee(2, yaw); atImpact(2, () => { meleeSkill2(yaw); hooks.shake(0.45); }); }
  else if (hit && MEL.cd <= 0) {
    MEL.step = MEL.chain > 0 ? (MEL.step + 1) % COMBO[MEL.i].length : 0;
    const [, , , dm, rm, cm, push] = COMBO[MEL.i][MEL.step];
    MEL.cd = cm / w.rate; MEL.chain = MEL.cd + 0.5; MEL.swing = 1; showMelee(-MEL.step, yaw);
    atImpact(-MEL.step, () => strike(yaw, w.reach * rm, w.arc, Math.round(w.dmg * dm), false, push));
  }
}

export function updateCombat(dt: number) {
  const m = me(), ok = playing();
  W.cd = Math.max(0, W.cd - dt); W.grenCd = Math.max(0, W.grenCd - dt); W.swapT = Math.max(0, W.swapT - dt * 4); W.lock = Math.max(0, W.lock - dt);
  W.aimT = Math.max(0, W.aimT - dt); W.flashT -= dt;
  W.kick = Math.max(0, W.kick - dt * 7); W.recoil *= Math.exp(-dt * 9); W.bloom = Math.max(0, W.bloom - dt * 0.12);
  const b = busy(); if (wasBusy && !b) W.lock = Math.max(W.lock, SWAP.reach + SWAP.draw * 0.55); wasBusy = b;   // lăn / bơi xong: rút lại súng từ sau lưng
  W.ads = ok && M.right && canAim() && !busy() && W.reload <= 0 && !W.nade && W.lock <= 0;
  W.adsT += ((W.ads ? 1 : 0) - W.adsT) * Math.min(1, dt * 10);
  W.scoped = ok && !W.nade && GUNS[W.cur].id === "sniper" && W.adsT > 0.55;   // súng ngắm: nhìn qua kính (tự sang góc thứ nhất)
  if (W.ads) W.aimT = Math.max(W.aimT, 0.5);
  if (W.reload > 0) {
    const u = 1 - W.reload / W.reloadDur;
    if (relPrev < 0.3 && u >= 0.3) { magWorld(P); dropMag(P, GUNS[W.cur].id === "pistol"); }   // băng cũ rút ra, rơi xuống đất
    relPrev = u; W.reload -= dt; if (W.reload <= 0) { finishReload(); relPrev = 0; }
  }

  const g = GUNS[W.cur];
  if (BOMB.active) M.left = M.pressed = false;   // cảnh bom đang chiếu: không bắn súng / ném lựu đạn
  if (ok && canAim() && busy() && M.pressed) busyHint();
  if (ok && canAim() && !busy() && !W.nade && !MEL.on && W.lock <= 0 && W.reload <= 0 && W.cd <= 0 && (g.auto ? M.left : M.pressed) && !disarmed()) {
    if (W.ammo[W.cur] > 0) fire(); else { if (M.pressed) sfx.empty(); startReload(); }
  }
  updateMeleeAttack(dt, ok);
  updateNade(dt, ok);
  M.pressed = false;

  // tư thế nhân vật: giơ súng khi vừa bắn / đang ngắm, hạ súng khi đi lại
  m.aim += ((W.aimT > 0 ? 1 : 0) - m.aim) * Math.min(1, dt * 9);
  m.pitch = rig.pitch; m.kick = W.kick; m.rel = W.reload > 0 ? Math.sin(Math.PI * (1 - W.reload / W.reloadDur)) : 0;
  const fl = W.flashT > 0, gr = gunRig(), fp = firstNow();
  viewGuns.forEach((v, i) => setFlash(v, fl && i === W.cur && fp, myLook().trail ?? null));
  for (const k of Object.keys(gr.models) as GunId[]) setFlash(gr.models[k], fl && !fp && k === GUNS[W.cur].id, myLook().trail ?? null);

  updateEntities(dt); updateGrenades(dt);
}

/** Nháy đỏ khi trúng đạn; đồng đội ngất thì nằm xuống rồi dậy. */
function updateEntities(dt: number) {
  for (const e of entities) {
    if (e.dead || e.out) continue;
    const mat = suitMat(e.g), want = e.flash > 0 ? 0xff7a7a : 0xffffff;
    if (e.flash > 0) e.flash -= dt;
    if (mat.color.getHex() !== want) mat.color.setHex(want);
    if (e.stun > 0) {
      e.stun -= dt;
      if (e.stun <= 0) { e.stun = 0; e.hp = COMBAT.reviveHp; if (e.i === G.slot) W.hp = COMBAT.reviveHp; reviveEntity(e); }
      else layEntity(e);
    }
  }
}

/** Họp khẩn / sang lượt mới: gỡ ngất, xoá lựu đạn đang bay. */
export function clearCombat() {
  hostileReset();
  for (const g of grens) scene.remove(g.m);
  grens.length = 0;
  for (const e of entities) if (e.stun > 0) { e.stun = 0; e.hp = COMBAT.reviveHp; reviveEntity(e); }
}
/** Lượt mới: hồi máu, nạp đầy đạn + lựu đạn. */
export function resetRound() {
  clearCombat(); for (const e of entities) { e.hp = COMBAT.botHp; e.flash = 0; }
  Object.assign(GEAR, statsOf(lookOfEntity(G.slot).outfit));
  W.maxHp = baseMaxHp() * (MV.riding ? HORSE.hpMul : 1);
  refillAmmo();
  MEL.cd = 0; MEL.skillCd.fill(0); MEL.cd2.fill(0); MEL.chain = 0; later.length = 0; resetCc(); applyLoadout();
}

export function initCombat() {
  addEventListener("keydown", (e) => { if (e.code === "KeyT" && !e.repeat && MEL.on && !(e.target instanceof HTMLInputElement)) MEL.skill2 = true; });
  addEventListener("mouseup", (e) => { if (e.button === 2 && MEL.charge > 0) MEL.skill = true; });
  canvasEl.addEventListener("mousedown", (e) => { if (BOMB.active) return; if (MEL.on) { if (e.button === 0) { MEL.hit = true; M.left = true; } if (e.button === 2 && MEL.skillCd[MEL.i] <= 0) MEL.charge = 0.001; return; } if (e.button === 0) { M.left = true; M.pressed = true; } if (e.button === 2) M.right = true; });
  addEventListener("mouseup", (e) => { if (e.button === 0) M.left = false; if (e.button === 2) M.right = false; });
  canvasEl.addEventListener("contextmenu", (e) => e.preventDefault());
  addEventListener("mousemove", (e) => { M.x = e.clientX; M.y = e.clientY; });
  addEventListener("blur", () => { M.left = M.right = false; });
}
