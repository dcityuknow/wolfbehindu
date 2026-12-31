import * as THREE from "three";
import { G } from "../state";
import { NET, isHuman, isMaster, aiHere } from "../net/state";
import { netSend } from "../net/net";
import { AW } from "./awakeState";
import { entities, bodies, me, markDead, reviveEntity, restoreAvatar, ownCorpse, deathHooks, suitMat } from "../world/characters";
import { getRoom, getMatch, revealSpy, awaken, expireAwakening, reportBoss, expireMatch, reportBotDeath, checkpointOnChain } from "../web3/chain";
import { clearCombat } from "./combat";
import { hurtPlayer } from "./hostile";
import { finish } from "./round";
import { interruptMeeting } from "./meeting";
import { walkTo } from "./walk";
import { standAll } from "./seats";
import { botHorseLost } from "./botHorse";
import { tracer, splash } from "../world/fx";
import { sfx, cineSfx } from "../audio";
import { W } from "../weaponState";
import { NAMES, BOT_SPEED } from "../config";
import { toast } from "../ui/dom";
import { locale } from "../i18n";
import type { Entity } from "../types";

/**
 * The 10-minute clock, the red alert, and the fight against the awakened spy.
 * The CHAIN decides the phase (Alarm / Boss / Finished); the fight itself is simulated here: the boss's health lives on the
 * spy's machine (bot spy: the PvP master / the solo player), bot soldiers are run by the master, players own their health.
 */
const MATCH_SECONDS = 600, PRESS_SECONDS = 10, BOSS_SCALE = 2.2;
const L = (vi: string, en: string) => (locale.lang === "vi" ? vi : en);

let live = false, deadline = 0, spyShown = -1, pressLeft = 0, pressed = false, busy = false, pollT = 0, alarmAt = 0, expiredAt = 0;
let hp = 0, maxHp = 1, hpSend = 0, over: boolean | null = null, reported = false;
const cd = { punch: 0, wave: 0, bolt: 0, dash: 0 }, botCd: number[] = [];

/* ───────── HUD ───────── */
const ui = document.createElement("div"); ui.id = "awk"; document.body.appendChild(ui);
ui.innerHTML = `<style>
#awk{position:fixed;inset:0;pointer-events:none;z-index:12;font-family:system-ui,sans-serif;text-align:center;color:#fff;text-shadow:0 2px 6px #000}
#awk .clk{position:absolute;top:8px;left:50%;transform:translateX(-50%);font:800 22px/1 ui-monospace,monospace;background:#000a;padding:6px 14px;border-radius:10px}
#awk .clk.low{color:#ff5b5b}
#awk .al{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;background:radial-gradient(circle,#7000 30%,#b00c);animation:awkp 1s infinite alternate}
@keyframes awkp{from{box-shadow:inset 0 0 60px #f00}to{box-shadow:inset 0 0 220px #f00}}
#awk h2{margin:0;font-size:clamp(22px,5vw,44px)} #awk .n{font:900 clamp(48px,12vw,110px)/1 system-ui}
#awk button{pointer-events:auto;font:800 18px system-ui;padding:12px 26px;border-radius:12px;border:2px solid #fff;background:#5b137d;color:#fff;cursor:pointer}
#awk .hp{position:absolute;top:44px;left:50%;transform:translateX(-50%);width:min(520px,80vw)}
#awk .hp i{display:block;height:14px;background:#000a;border:2px solid #c9a0ff;border-radius:8px;overflow:hidden}
#awk .hp b{display:block;height:100%;background:linear-gradient(90deg,#7b1fa2,#ff3d6e)}
#awk .sk{position:absolute;bottom:110px;left:50%;transform:translateX(-50%);display:flex;gap:8px}
#awk .sk button{font-size:13px;padding:8px 10px;min-width:84px} #awk .sk button:disabled{opacity:.45}
#awk [hidden]{display:none!important}
</style><div class="clk" hidden></div><div class="hp" hidden><span></span><i><b></b></i></div><div class="al" hidden></div><div class="sk" hidden></div>`;
const $q = <T extends HTMLElement = HTMLElement>(s: string) => ui.querySelector(s) as T;
const SKILLS = [["punch", "KeyQ", "Q", () => L("Đấm", "Punch"), 1.2], ["wave", "KeyF", "F", () => L("Chấn động", "Shockwave"), 7], ["bolt", "KeyC", "C", () => L("Cầu bóng tối", "Dark bolts"), 3], ["dash", "KeyX", "X", () => L("Lao tới", "Dash"), 6]] as const;

/* ───────── match life cycle ───────── */
export function beginMatch() {
  live = true; deadline = Date.now() / 1e3 + MATCH_SECONDS; spyShown = -1; pressed = false; busy = false; pollT = 0; expiredAt = 0; over = null; reported = false; alarmAt = 0;
  AW.mode = "none"; AW.boss = -1;
}
function stop() {
  live = false; AW.mode = "none";
  for (const s of [".clk", ".hp", ".al", ".sk"]) $q(s).hidden = true;
  if (AW.boss >= 0) unmorph(entities[AW.boss]);
}

export function updateAwakening(dt: number) {
  if (!live) return;
  if (G.phase === "end" || G.phase === "menu") return void stop();
  const left = Math.max(0, deadline - Date.now() / 1e3), clk = $q(".clk");
  clk.hidden = false; clk.textContent = `⏱ ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, "0")}`; clk.classList.toggle("low", left < 60);
  if (!NET.offline && (pollT -= dt) <= 0) { pollT = 2.5; void sync(); }
  if (AW.mode === "alarm") updateAlarm(dt);
  if (AW.mode === "boss") updateBoss(dt);
}

/** Who submits the "anyone may do it" transactions first; the others step in later if he is silent. */
const driver = () => !NET.on || isMaster();
const myTurn = (since: number) => driver() || Date.now() - since > 12000 + G.slot * 4000;

export async function sync() {
  // Solo: the new room exists only once the role is dealt. Before that ctx.roomId is 0 or the PREVIOUS match (deadline already passed).
  if (busy || !live || NET.offline || (!NET.on && G.role === null)) return;
  busy = true;
  try {
    const r = await getRoom(), phase = Number(r.phase), m: any = await getMatch();
    const now = Date.now() / 1e3;
    if (Number(m.deadline) > 0) deadline = Math.min(deadline, Number(m.deadline));
    if (phase === 4 || phase === 5) {
      if (G.phase === "meet" && AW.mode === "none" && now < deadline) return;   // the meeting flow shows its own result
      interruptMeeting(); const w = phase === 5 ? 0 : Number(r.winner); stop();
      if (phase === 5) toast(L("Trận đấu bị huỷ (kết quả tranh chấp). Tiền cược được hoàn.", "The match was cancelled (disputed result). Stakes are refunded."));
      finish(w); return;
    }
    if (phase === 6) {
      if (!alarmAt) alarmAt = Date.now();
      if (Number(r.pendingKind) === 4) { if (myTurn(alarmAt)) await revealSpy(); }
      else {
        if (G.phase !== "meet") showAlarm(Number(m.spySlot));
        if (now > Number(m.awakenBy) + 2 && myTurn(alarmAt)) await expireAwakening();
      }
    } else if (phase === 7) startBoss(Number(m.spySlot));
    if (now > deadline + 4 && phase >= 1 && phase !== 4 && phase !== 5) { expiredAt ||= Date.now(); if (myTurn(expiredAt)) await expireMatch(); }
  } catch { /* somebody else sent it first / RPC hiccup: the next poll retries */ }
  finally { busy = false; }
}

/* ───────── red alert ───────── */
export function showAlarm(spy: number) {
  if (AW.mode !== "none" || !entities[spy]) return;
  interruptMeeting();
  AW.mode = "alarm"; AW.boss = spy; spyShown = spy; pressLeft = PRESS_SECONDS; pressed = false; sfx.siren();
  const al = $q(".al"), mine = spy === G.slot;
  al.hidden = false;
  al.innerHTML = `<h2>🚨 ${L("BÁO ĐỘNG ĐỎ — ĐÃ TÓM TRÚNG SPY", "RED ALERT — THE SPY IS FOUND")}</h2><div>${mine ? L("Bạn đã bại lộ. Bấm E để thức tỉnh, không bấm là thua!", "You are exposed. Press E to awaken, or you lose!") : L(`${NAMES[spy]} là gián điệp. Chuẩn bị chiến đấu!`, `${NAMES[spy]} is the spy. Get ready to fight!`)}</div><div class="n">${PRESS_SECONDS}</div>${mine ? `<button id="awkGo">[E] ${L("THỨC TỈNH", "AWAKEN")}</button>` : ""}`;
  al.querySelector<HTMLButtonElement>("#awkGo")?.addEventListener("click", () => void pressE());
  if (mine) document.exitPointerLock?.();
}
async function pressE() {
  if (AW.mode !== "alarm" || AW.boss !== G.slot || pressed || pressLeft <= 0) return;
  pressed = true; const b = $q<HTMLButtonElement>("#awkGo"); if (b) { b.disabled = true; b.textContent = L("Đang thức tỉnh…", "Awakening…"); }
  if (NET.offline) return void startBoss(G.slot);
  try { await awaken(); startBoss(G.slot); } catch (e: any) { pressed = false; if (b) b.disabled = false; toast("✗ " + (e.shortMessage || e.message || e)); }
}
let botAwaking = false;
function updateAlarm(dt: number) {
  const before = Math.ceil(pressLeft); pressLeft = Math.max(0, pressLeft - dt);
  const n = $q(".al .n"); if (n) n.textContent = String(Math.ceil(pressLeft));
  if (Math.ceil(pressLeft) !== before && pressLeft > 0) cineSfx.heart();
  if (pressLeft <= 0 && !pressed && AW.boss === G.slot) { const b = $q("#awkGo"); if (b) { b.remove(); toast(L("Bạn đã không thức tỉnh.", "You did not awaken.")); } }
  if (!isHuman(AW.boss) && pressLeft < PRESS_SECONDS - 3 && driver() && !botAwaking) {   // a bot spy awakens on its own
    if (NET.offline) return void startBoss(AW.boss);
    botAwaking = true; void awaken().then(() => startBoss(AW.boss)).catch(() => {}).finally(() => { botAwaking = false; });
  }
}

/* ───────── the awakened spy ───────── */
const aura = new THREE.PointLight(0x9b30ff, 40, 22);
const ring = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.09, 8, 32), new THREE.MeshBasicMaterial({ color: 0xc04bff }));
ring.rotation.x = Math.PI / 2;
function morph(e: Entity) { e.g.scale.setScalar(BOSS_SCALE); aura.position.set(0, 1.4, 0); ring.position.set(0, 0.1, 0); e.g.add(aura, ring); }
function unmorph(e: Entity) { e.g.scale.setScalar(1); e.g.remove(aura, ring); }
const commandos = () => entities.filter((e) => e.i !== AW.boss);
const fallen = (e: Entity) => e.dead || e.out || G.dead.has(e.i) || (isHuman(e.i) && NET.gone.has(e.i));
/** Boss health lives on exactly one machine. */
const bossHere = () => !NET.on || (isHuman(AW.boss) ? AW.boss === G.slot : isMaster());

export function startBoss(spy: number) {
  if (AW.mode === "boss" || !entities[spy]) return;
  interruptMeeting(); clearCombat(); standAll();
  AW.mode = "boss"; AW.boss = spy; over = null; reported = false;
  $q(".al").hidden = true; G.phase = "play"; G.call = null; G.reporting = false; G.reporter = -1; NET.meetUntil = 0;
  const e = entities[spy];
  for (let k = bodies.length - 1; k >= 0; k--) if (bodies[k].g === e.g || (bodies[k].own && spy === G.slot)) { if (bodies[k].own) bodies[k].g.visible = false; bodies.splice(k, 1); }
  G.dead.delete(spy); e.dead = false; e.out = false; e.stun = 0; e.seat = -1; e.g.visible = true; e.g.userData.tag.visible = true;
  if (spy === G.slot) { G.ghost = false; restoreAvatar(); W.hp = 100; } else reviveEntity(e);
  suitMat(e.g).color.setHex(0xffffff); suitMat(e.g).opacity = 1;   // a body had been greyed out
  for (const c of entities) { botHorseLost(c); if (c.i !== spy) c.hp = Math.max(c.hp, 100); }
  maxHp = hp = 1800 + 120 * commandos().filter((c) => !fallen(c)).length;
  morph(e); sfx.siren();
  for (const k in cd) cd[k as keyof typeof cd] = 4;   // both sides get a moment to spread out
  botCd.length = 0;
  const sk = $q(".sk"); sk.hidden = spy !== G.slot;
  if (spy === G.slot) {
    sk.innerHTML = SKILLS.map(([id, , k, name]) => `<button data-s="${id}">[${k}] ${name()}</button>`).join("");
    sk.querySelectorAll<HTMLButtonElement>("button").forEach((b) => b.addEventListener("click", () => cast(b.dataset.s as keyof typeof cd)));
  }
  toast(spy === G.slot ? L("🔥 BẠN ĐÃ THỨC TỈNH! Hạ cả đội để thắng. Q đấm · F chấn động · C cầu bóng tối · X lao tới", "🔥 YOU HAVE AWAKENED! Kill the squad. Q punch · F shockwave · C dark bolts · X dash") : L(`🔥 ${NAMES[spy]} ĐÃ THỨC TỈNH! Hạ hắn để thắng.`, `🔥 ${NAMES[spy]} HAS AWAKENED! Take him down to win.`));
}

/** Every hit of the fight. Only boss ↔ squad hurts. */
AW.damage = (slot, dmg, from) => {
  if (AW.mode !== "boss" || over !== null) return;
  const e = entities[slot]; if (!e || fallen(e) || (slot !== AW.boss && from !== AW.boss)) return;
  if (slot === AW.boss) {
    e.flash = 0.18;
    if (bossHere()) hp = Math.max(0, hp - dmg); else netSend({ t: "bx", k: "hit", d: dmg });
    return;
  }
  if (slot === G.slot) return void hurtPlayer(dmg * 0.6, entities[from]);
  if (NET.on && isHuman(slot)) return void netSend({ t: "h", v: slot, d: Math.round(dmg * 0.6), hd: 0, fx: entities[from].x, fz: entities[from].z });
  if (aiHere(slot)) hitBot(e, dmg); else netSend({ t: "bx", k: "bot", v: slot, d: dmg });
};
function hitBot(e: Entity, dmg: number) {
  e.hp -= dmg; e.flash = 0.18;
  if (e.hp <= 0) { markDead(e.i, toast); netSend({ t: "bx", k: "dead", v: e.i }); }
}
AW.selfDown = () => {
  if (AW.mode !== "boss" || G.ghost) return;
  if (AW.boss === G.slot) return void end(false);
  silentDeath(); netSend({ t: "bx", k: "dead", v: G.slot });
  toast(L("☠ Bạn đã ngã xuống trong trận quyết chiến.", "☠ You fell in the final fight."));
};
/** Become a ghost without the normal death flow (no proof, no end screen). */
export function silentDeath() {
  if (G.ghost) return;
  const keep = deathHooks.selfKilled; deathHooks.selfKilled = () => {}; markDead(G.slot, () => {}); deathHooks.selfKilled = keep; ownCorpse();
}

/** The fight is decided (seen by the machine that owns the boss, or told by it). */
function end(spyWon: boolean, relay = true) {
  if (over !== null) return;
  over = spyWon; if (relay) netSend({ t: "bx", k: "end", w: spyWon ? 1 : 0 });
  const mine = AW.boss === G.slot;
  $q(".sk").hidden = true;
  if (!spyWon) { const e = entities[AW.boss]; unmorph(e); if (mine) silentDeath(); else markDead(AW.boss, () => {}); }
  toast(spyWon ? L("Cả đội đã gục. Đang ghi kết quả lên chuỗi…", "The squad is down. Writing the result on-chain…") : L("Spy thức tỉnh đã bị hạ! Đang ghi kết quả lên chuỗi…", "The awakened spy is dead! Writing the result on-chain…"));
  if (NET.offline) return void setTimeout(() => { stop(); finish(spyWon ? 2 : 1); }, 2500);
  void report(spyWon);
}
async function report(spyWon: boolean) {
  if (reported) return;
  const mine = AW.boss === G.slot, soloSquadless = mine && spyWon && (!NET.on || NET.humanCount === 1);
  if (mine && spyWon && !soloSquadless) return;   // the squad has to admit it
  reported = true;
  for (let k = 0; k < 3; k++) {
    try { await reportBoss(spyWon); return void sync(); }
    catch { if (Number((await getRoom()).phase) !== 7) return; await new Promise((r) => setTimeout(r, 3000)); }
  }
  reported = false; toast(L("✗ Không ghi được kết quả trận đánh.", "✗ Could not record the fight result."));
}

export function onFightNet(m: any) {
  if (AW.mode !== "boss") return;
  if (m.k === "hit" && bossHere()) hp = Math.max(0, hp - Math.min(200, Number(m.d) || 0));
  else if (m.k === "hp" && !bossHere()) { hp = Number(m.h); maxHp = Number(m.x) || maxHp; }
  else if (m.k === "bot" && isMaster()) { const e = entities[Number(m.v)]; if (e && !isHuman(e.i) && !fallen(e)) hitBot(e, Number(m.d) || 0); }
  else if (m.k === "dead") { const v = Number(m.v); if (entities[v] && v !== G.slot) markDead(v, toast); }
  else if (m.k === "end") end(!!m.w, false);
  else if (m.k === "fx") drawBolt(Number(m.a), Number(m.b));
}

/* ───────── skills ───────── */
const V0 = new THREE.Vector3(), V1 = new THREE.Vector3();
const dist = (a: Entity, b: Entity) => Math.hypot(a.x - b.x, a.z - b.z);
const targets = (range: number) => commandos().filter((c) => !fallen(c) && dist(c, entities[AW.boss]) <= range).sort((a, b) => dist(a, entities[AW.boss]) - dist(b, entities[AW.boss]));
function drawBolt(a: number, b: number) {
  const s = entities[a], t = entities[b]; if (!s || !t) return;
  tracer(V0.set(s.x, s.y + (a === AW.boss ? 2.8 : 1.3), s.z), V1.set(t.x, t.y + 1.1, t.z));
}
const bolt = (a: number, b: number) => { drawBolt(a, b); netSend({ t: "bx", k: "fx", a, b }); };
/** One boss skill (used by the human spy's keys and by the bot spy's AI). Returns false if nothing was in reach. */
function use(id: keyof typeof cd): boolean {
  const boss = entities[AW.boss];
  if (id === "dash") {
    const far = targets(60).pop(); if (!far && AW.boss !== G.slot) return false;
    const yaw = AW.boss === G.slot ? boss.rot : Math.atan2(far!.x - boss.x, far!.z - boss.z);
    boss.x += Math.sin(yaw) * 9; boss.z += Math.cos(yaw) * 9; sfx.roll(); return true;
  }
  const [range, dmg, max] = id === "punch" ? [5, 70, 3] : id === "wave" ? [11, 55, 10] : [32, 32, 3];
  const hit = targets(range).slice(0, max); if (!hit.length && AW.boss !== G.slot) return false;
  if (id === "wave") splash(V0.set(boss.x, boss.y + 0.4, boss.z), 3.5);
  for (const t of hit) { if (id === "bolt") bolt(AW.boss, t.i); AW.damage(t.i, dmg, AW.boss); }
  sfx.shot(id === "bolt" ? "sniper" : "rifle", 0.8); return true;
}
function cast(id: keyof typeof cd) {
  if (AW.mode !== "boss" || AW.boss !== G.slot || G.ghost || over !== null || cd[id] > 0) return;
  cd[id] = SKILLS.find((s) => s[0] === id)![4]; use(id);
}
addEventListener("keydown", (e) => {
  if (!live || (e.target as HTMLElement).tagName === "INPUT" || e.repeat) return;
  if (e.code === "KeyE" && AW.mode === "alarm") return void pressE();
  const s = SKILLS.find((x) => x[1] === e.code); if (s) cast(s[0]);
});

function updateBoss(dt: number) {
  const boss = entities[AW.boss];
  if (over !== null) return;
  boss.g.scale.setScalar(BOSS_SCALE); boss.g.visible = true; ring.rotation.z += dt * 3;
  for (const e of entities) if (!fallen(e)) e.g.visible = true;
  for (const k in cd) cd[k as keyof typeof cd] = Math.max(0, cd[k as keyof typeof cd] - dt);
  if (AW.boss === G.slot) ui.querySelectorAll<HTMLButtonElement>(".sk button").forEach((b) => (b.disabled = cd[b.dataset.s as keyof typeof cd] > 0));
  // bot spy: chase the nearest soldier and use whatever is off cooldown
  if (!isHuman(AW.boss) && driver()) {
    const t = targets(500)[0];
    if (t) {
      if (dist(boss, t) > 3.5) walkTo(boss, t.x, t.z, dt, BOT_SPEED * 1.5, 3);
      boss.rot = Math.atan2(t.x - boss.x, t.z - boss.z); boss.aim = 1;
      for (const [id, , , , wait] of SKILLS) if (cd[id] <= 0 && (id !== "dash" || dist(boss, t) > 14) && use(id)) cd[id] = wait + 0.8;
    }
  }
  // soldiers run by this machine: keep their distance and shoot the boss
  for (const c of commandos()) {
    if (fallen(c) || !aiHere(c.i)) continue;
    const d = dist(c, boss);
    if (d > 16) walkTo(c, boss.x, boss.z, dt, BOT_SPEED * 1.4, 14);
    else if (d < 7) walkTo(c, c.x * 2 - boss.x, c.z * 2 - boss.z, dt, BOT_SPEED, 1);
    c.rot = Math.atan2(boss.x - c.x, boss.z - c.z); c.aim = 1; c.pitch = 0;
    botCd[c.i] = (botCd[c.i] ?? Math.random()) - dt;
    if (botCd[c.i] <= 0 && d < 40) { botCd[c.i] = 0.8 + Math.random() * 0.6; bolt(c.i, AW.boss); sfx.shot("rifle", 0.25); if (Math.random() < 0.65) AW.damage(AW.boss, 9, c.i); }
  }
  if (bossHere()) {
    if ((hpSend += dt) > 0.3) { hpSend = 0; netSend({ t: "bx", k: "hp", h: Math.round(hp), x: maxHp }); }
    if (hp <= 0) end(false); else if (commandos().every(fallen)) end(true);
  }
  const bar = $q(".hp"); bar.hidden = false;
  bar.querySelector("span")!.textContent = `${L("SPY THỨC TỈNH", "AWAKENED SPY")} · ${NAMES[AW.boss]} · ${Math.ceil(hp)}/${maxHp}`;
  bar.querySelector("b")!.style.width = `${(100 * hp) / maxHp}%`;
}

/* ───────── deaths that the chain must hear about ───────── */
/** PvP: a bot was gunned down on the island. Every player's machine confirms it; then the win check runs. */
export function botDown(i: number) {
  if (!NET.on || NET.offline || isHuman(i) || AW.mode !== "none") return;
  setTimeout(() => void reportBotDeath(i).then(() => { if (isMaster()) return checkpointOnChain(); }).then(() => sync()).catch(() => {}), G.slot * 1500);
}
