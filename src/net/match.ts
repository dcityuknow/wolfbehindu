import * as THREE from "three";
import { $, toast, sleep, hide } from "../ui/dom";
import { G } from "../state";
import { ctx } from "../web3/context";
import { applyLooks } from "../profile/apply";
import { rebuildForMatch } from "../profile/start";
import { fetchMyRole, fetchStatuses, getRoom, callMeeting, proveDeath, blockNow, roomEventsSince, asBackupMaster, tallyAndFinalize, finalizeTallyOnly, reportExecution, checkpointOnChain } from "../web3/chain";
import { showHud, setRoleLabel, roleSplash } from "../ui/hud";
import { spawnAll, markDead, entities } from "../world/characters";
import { clearBlood } from "../world/fx";
import { LAND } from "../world/cinePath";
import { groundAt } from "../world/island";
import { scheduleDummyAct, checkpoint, finish } from "../gameplay/round";
import { warp } from "../gameplay/portal";
import { playCutscene } from "../ui/cutscene";
import { setRoleDealing, retryButton } from "../gameplay/session";
import { resetHorses } from "../world/horses";
import { seedSquad, NAMES } from "../config";
import { startNet, NETH, netSend } from "./net";
import { beginMatch, botDown, onFightNet, sync } from "../gameplay/awakening";
import { awakening } from "../gameplay/awakeState";
import { NET, isMaster, isHuman } from "./state";
import { openCall, pvpChatLine, remoteCallCancel, cancelCallByShot, onMeetMsg, verdictWait, meetingDriver, keptOut } from "../gameplay/meeting";
import { debateRemote } from "../gameplay/debate";
import { hurtPlayer, onPlayerShot, remoteSay, showWanted, brandHuman, resetBrands, clearSweep, resumeSweep } from "../gameplay/hostile";
import { netHurtBot, netExplode, netBotGrenade } from "../gameplay/combat";

/**
 * PvP 3D match: the SAME first-person island as solo (11 soldiers), but slots 0..humanCount-1 are real players (see net/state.ts).
 * The lobby (gameplay/pvp.ts) calls startPvpMatch() as soon as the room is Playing. Everything below only wires the network events
 * into the existing solo code (shooting, grenades, meetings…); the chain stays the authority for roles, secret kills and votes.
 */
export const PVPH = { reopen: () => {} };   // set by pvp.ts: opens the old table screen (settle / claim winnings)
let started = false;
export const pvpStarted = () => started;
const acted = new Set<number>();
let meetBlock = 0, pollTimer = 0;

NETH.onCall = (why, caller) => openCall(why, caller, true);
NETH.onChat = (slot, text) => pvpChatLine(slot, text);
NETH.onKillNotice = (v) => { if (!entities[v] || awakening()) return; if (!G.dead.has(v)) markDead(v, toast); botDown(v); };
NETH.onHit = (m) => {
  const v = Number(m.v), d = Number(m.d) || 0;
  if (v === G.slot) { if (!G.ghost) hurtPlayer(d, { x: Number(m.fx), z: Number(m.fz) }); }
  else if (isMaster() && !isHuman(v)) netHurtBot(v, d, !!m.hd, Number(m.s), Number(m.fx), Number(m.fz));
};
NETH.onShot = (by, o, e) => {   // a human on another machine fired: I run the bots, so they react to HIS shot
  const sh = entities[by]; if (!sh || isHuman(by) === false) return;
  const dx = e.x - o.x, dy = e.y - o.y, dz = e.z - o.z, len = Math.hypot(dx, dy, dz) || 1;
  onPlayerShot(o, new THREE.Vector3(dx / len, dy / len, dz / len), len, sh);
};
NETH.onSay = (m) => remoteSay(Number(m.i), String(m.x ?? ""), !!m.sh, typeof m.v === "string" ? m.v : Number(m.v) || 0);
NETH.onWanted = (on) => showWanted(on);
NETH.onMaster = () => resumeSweep();
NETH.onGrenade = (m) => netExplode(Number(m.x), Number(m.y), Number(m.z), !!m.w, !!m.b);
NETH.onBotNade = (m) => netBotGrenade(m);
NETH.onPeer = (slot, up) => { if (!up && slot < NET.humanCount && slot !== G.slot && G.phase !== "end") toast("⚠ Player " + (slot + 1) + " left — the AI takes over their soldier"); };
NETH.onExtra = (m) => { if (m.t === "bx") onFightNet(m); else if (m.t === "wp") { const e = entities[Number(m.s)]; if (e && e.i !== G.slot && G.phase === "play") warp(e); } else if (m.t === "mver" || m.t === "mend") onMeetMsg(m); else if (m.t === "acted" && typeof m.s === "number") acted.add(m.s); else if (m.t === "brand" && m.s === NET.master && Number(m.v) === G.slot) brandHuman(G.slot); else if (m.t === "cshot" && isMaster() && typeof m.s === "number" && entities[Number(m.v)] && entities[m.s]) cancelCallByShot(entities[Number(m.v)], entities[m.s]); else if (m.t === "ccancel" && m.s === NET.master && m.s !== G.slot) remoteCallCancel(Number(m.v), Number(m.by)); else if (m.t === "cend" && m.s === NET.master) clearSweep(); else if ((m.t === "ds" || m.t === "dsc") && m.s === NET.master) debateRemote(m); };   // the master directs the meeting argument; everybody else performs it

export interface MatchOpts { roomId: bigint; slot: number; humanCount: number; offline?: boolean; role?: 0 | 1; names?: string[] }
export async function startPvpMatch(o: MatchOpts) {
  if (started || G.phase !== "menu") return;
  started = true;
  seedSquad(Number(o.roomId % 4294967296n));
  hide("#pvp"); const menu = document.getElementById("menu"); if (menu) menu.style.display = "none";
  let cine: ReturnType<typeof playCutscene> | undefined;
  try {
    G.slot = 0; applyLooks();   // the intro film always stars soldier 0: during it I AM soldier 0 (my outfit), then I take my real slot
    // hết phim (hoặc bỏ qua) là vào đảo ngay; vai giải mã chạy ngầm, chưa xong thì chưa bắn / ném được
    let first: Promise<0 | 1> | undefined, early: unknown, entered = false;
    if (!o.offline) {
      G.role = null; cine = playCutscene(); first = fetchMyRole();
      first.catch((e) => { if (!entered) { early = e; cine?.stop(); } });
      await cine.done; if (early) throw early;
    } else G.role = o.role ?? (o.slot === 0 ? 1 : 0);
    entered = true;
    G.slot = o.slot; applyLooks();
    showHud(); if (o.offline) setRoleLabel(G.role!); else setRoleDealing();
    window.bootLoad?.(true);
    await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
    NET.named.clear(); (o.names ?? []).forEach((n, i) => { if (n && i < o.humanCount) { NAMES[i] = n; NET.named.add(i); } });   // the names chosen in the lobby: name tags, meeting, votes, chat
    rebuildForMatch(); clearBlood(); resetHorses(); spawnAll();
    entities.forEach((e, i) => { const l = LAND[i]; if (l) { e.x = l.x; e.z = l.z; e.y = groundAt(l.x, l.z); e.px = NaN; e.tx = e.x; e.tz = e.z; } });
    G.phase = "play"; if (o.offline) scheduleDummyAct();
    resetBrands(); startNet(String(o.roomId), o.humanCount, !!o.offline); G.callUsed = false; beginMatch();
    requestAnimationFrame(() => window.bootLoad?.(false));
    if (!o.offline) pollTimer = window.setInterval(poll, 6000);
    $("#bChk").onclick = () => checkpoint(true);
    const settle = async (p: Promise<0 | 1>) => {
      try {
        const role = await p;
        G.role = role; setRoleLabel(role); scheduleDummyAct();
        if (G.phase === "play") await roleSplash(role);
      } catch (e: any) { toast("✗ " + (e.message || e)); retryButton(() => void settle(fetchMyRole())); }
    };
    if (first) void settle(first);
  } catch (e: any) { window.bootLoad?.(false); cine?.stop(); toast("✗ " + (e.message || e)); started = false; G.slot = 0; G.phase = "menu"; if (menu) menu.style.display = "flex"; }
}

/** every 6 s: did somebody kill me in secret? did the game end on-chain? */
async function poll() {
  if (G.phase === "end") addTableButton();
  try {
    await endIfNoHumans();
    if (G.phase === "end") { if (Number((await getRoom()).phase) === 4) clearInterval(pollTimer); return; }
    if (!G.ghost && G.phase !== "meet" && !awakening()) { const [s] = await fetchStatuses([G.slot]); if (s === 0) markDead(G.slot, toast); }
    const r = await getRoom();
    if (Number(r.phase) === 4 && G.phase === "play") finish(Number(r.winner));
  } catch { /* ignore */ }
}
/** Every real player is dead on-chain but the room is still running: close it (any member may; a failed attempt is retried at the next poll). */
let ending = false;
async function endIfNoHumans() {
  if (ending || Number((await getRoom()).phase) !== 1) return;
  const ps = await ctx.game.getPlayers(ctx.roomId);
  for (let i = 0; i < NET.humanCount; i++) if (!ps.ejected[i]) return;
  ending = true;
  try { await asBackupMaster(() => checkpointOnChain()); } finally { ending = false; }
}
function addTableButton() {
  const ed = document.getElementById("ed"); if (!ed || document.getElementById("pvTable")) return;
  ed.insertAdjacentHTML("beforeend", `<br><button id="pvTable" class="g">💰 Open table — settle & claim</button>`);
  $("#pvTable").onclick = () => PVPH.reopen();
}
setInterval(() => { if (started && G.phase === "end" && NET.on) addTableButton(); }, 4000);

/** I was killed in secret: in PvP the game goes on (I become a ghost); the death is proven on-chain in the background. */
export function pvpSelfKilled() {
  netSend({ t: "kill", v: G.slot });
  const shot = NET.gunDeath; NET.gunDeath = false;
  toast(shot ? "☠ You were shot dead — you are a ghost now. You can still watch and vote." : "☠ You were assassinated — you are a ghost now. You can still watch and vote.");
  document.exitPointerLock?.();
  if (NET.offline) return;
  // Both kinds of death go on-chain, otherwise the contract never learns that no real player is left.
  void (async () => { for (let k = 0; k < 3; k++) { try { await (shot ? reportExecution() : proveDeath()); await checkpointOnChain().catch(() => {}); void sync(); return; } catch { await sleep(4000); } } })();
}

/** PvP: open the meeting on-chain. Only the master sends callMeeting, after every living human has made their act; the others wait for the Voting phase. */
export async function pvpOpenMeeting() {
  if (NET.offline) { await sleep(500); return; }
  acted.add(G.slot); if (!G.ghost) netSend({ t: "acted" });
  await verdictWait();   // who was kept outside this meeting (the master tells everybody)
  const drv = meetingDriver();   // "master", or "standin" when the master itself was kept outside
  if (drv) {
    const t0 = Date.now();
    const waiting = () => { for (let j = 0; j < NET.humanCount; j++) if (j !== G.slot && !NET.gone.has(j) && !G.dead.has(j) && !acted.has(j) && !keptOut(j)) return true; return false; };
    while (waiting() && Date.now() - t0 < 25000) await sleep(400);
    const open = async () => { if (Number((await getRoom()).phase) !== 2) await callMeeting(); };
    if (drv === "master") await open(); else await asBackupMaster(open);
  } else {
    const t0 = Date.now(); let lastTry = 0;
    for (;;) {
      if (Number((await getRoom()).phase) === 2) break;
      // the master is silent (wallet stuck, frozen tab, gone…): after a delay staggered by slot, ANY player opens the meeting (the contract allows every member to)
      if (Date.now() - t0 > backupDelay(30000) && Date.now() - lastTry > 30000) {
        lastTry = Date.now(); toast("⚠ The host is not answering — I open the meeting myself");
        try { await asBackupMaster(() => callMeeting()); } catch { /* somebody else opened it first */ }
        continue;
      }
      if (Date.now() - t0 > 150000) throw new Error("meeting was not opened");
      await sleep(1500);
    }
  }
  meetBlock = await blockNow().catch(() => 0);
  acted.clear();
}

/** PvP: the master tallies; everybody else waits for the room to leave Voting and reads PlayerEjected / GameEnded from the chain. */
export async function pvpMeetingResult(tally: (() => Promise<any>) | null): Promise<{ name: string; args: any }[]> {
  if (NET.offline) { await sleep(800); return []; }
  if (tally) { await tally(); return roomEventsSince(meetBlock - 2); }
  const t0 = Date.now(); let lastTry = 0;
  for (;;) {
    const ph = Number((await getRoom()).phase);
    if (ph !== 2 && ph !== 3) break;
    if (Date.now() - t0 > backupDelay(20000) && Date.now() - lastTry > 40000) { lastTry = Date.now(); try { await tallyFallback(); } catch { /* somebody else did it / the vote is still open */ } }
    if (Date.now() - t0 > 240000) throw new Error("the vote was not counted");
    await sleep(2000);
  }
  return roomEventsSince(meetBlock - 2);
}
/** Backup for a silent master: phase Voting -> bots vote + tally + finalize; phase Tallying (the master died after tallyVotes) -> only finalize. Later slots wait longer, so one player acts, not all at once. */
const backupDelay = (ms: number) => ms + Math.max(0, G.slot) * 4000;
async function tallyFallback() {
  const ph = Number((await getRoom()).phase);
  if (ph === 3) await asBackupMaster(() => finalizeTallyOnly());
  else if (ph === 2) await asBackupMaster(() => tallyAndFinalize());
}
