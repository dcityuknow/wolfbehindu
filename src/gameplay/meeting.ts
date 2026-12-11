import { mountStage, unmountStage, setDead, setSelected } from "../ui/meetStage";
import { emit } from "../events";
import { startDebate, stopDebate, playerSays, lockBallots } from "./debate";
import { t } from "../i18n";
import { $, show, hide, toast, sleep } from "../ui/dom";
import { G } from "../state";
import { entities, bodies, markDead, me, setAlerts } from "../world/characters";
import type { Entity } from "../types";
import { nearestFreeSeat, sit, standAll } from "./seats";
import { brandSpy, brandHuman, isBranded, beginSweep, armSweep } from "./hostile";
import { NAMES, NO_TARGET, CALL_SECONDS, CAMP_REACH, MEET_SECONDS } from "../config";
import { beginTribunal } from "./tribunal";
import { locale } from "../i18n";
import { clearCombat } from "./combat";
import { ctx } from "../web3/context";
import { callMeeting, castVote, fetchStatuses, getRoom, parseEvents, tallyAndFinalize, reportFriendlyKill, setBotPlan, botsCatchUp } from "../web3/chain";
import { ensureActed, finish, nextRound, checkpoint, scheduleDummyAct } from "./round";
import { endBecauseVotedOut } from "./gameover";
import { splash, hideSplash } from "../ui/hud";
import { UI } from "../story";
import { sfx, cineSfx } from "../audio";
import { NET, isMaster, isHuman } from "../net/state";
import { netSend } from "../net/net";
import { pvpOpenMeeting, pvpMeetingResult } from "../net/match";
const PVP_BRANDED = (n: string) => `🚫 ${n} did not reach the campfire in time — branded the SPY, the squad is hunting them down!`;

const SEALED: Record<string, string> = {
  en: "🔒 Ballot sealed — waiting for the clock…", vi: "🔒 Phiếu đã niêm — chờ hết giờ họp…", zh: "🔒 选票已加密封存——等待倒计时结束…", ru: "🔒 Бюллетень запечатан — ждём конца таймера…", uk: "🔒 Бюлетень запечатано — чекаємо кінця таймера…",
  ko: "🔒 투표가 봉인되었습니다 — 타이머 종료 대기 중…", id: "🔒 Suara tersegel — menunggu waktu habis…", fil: "🔒 Selyado na ang boto — hinihintay ang oras…", hi: "🔒 वोट सील हो गया — टाइमर ख़त्म होने का इंतज़ार…", bn: "🔒 ব্যালট সিল করা হয়েছে — টাইমার শেষ হওয়ার অপেক্ষা…",
  fr: "🔒 Bulletin scellé — on attend la fin du chrono…", ar: "🔒 تم ختم ورقة التصويت — منستنى لينتهي الوقت…",
};
let beat = -1;   // last second at which the countdown heartbeat played
export const ejecting = { cur: null as null | { e: (typeof entities)[number]; t: number; dx: number; dz: number; done: () => void } };
const chat = (n: string, t: string) => { const c = $("#chat"); c.innerHTML += `<div><b>${n}:</b> ${t}</div>`; c.scrollTop = 1e9; };

/** Ai đó ngồi vào ghế quanh lửa trại -> cuộc họp được gọi, mọi người có CALL_SECONDS giây để chạy tới lửa trại và ngồi. Camera + điều khiển của người chơi giữ nguyên. */
export function openCall(why: string, caller: number, remote = false) {
  if (G.phase !== "play" || G.call) return;
  if (NET.on && !remote) netSend({ t: "call", w: why, c: caller });
  G.call = { why, caller, t: CALL_SECONDS }; G.reporting = true; G.reporter = -1; beat = -1; sfx.siren();
  clearCombat(); clearTimeout(G.scheduleTimer); hide("#mini"); G.mini = false;
  toast("🚨 " + why); toast(UI.callBy(NAMES[caller]));
  // Giấu độ trễ on-chain: trong 30 s đếm ngược, gửi sẵn phần không phụ thuộc ai ngồi. Crew: gửi luôn "act" (giống act giả vẫn gửi ngẫu nhiên). Gián điệp: chỉ chạy lượt Bot
  // (act của gián điệp để đến lúc họp, vì còn có thể giết trong lúc đếm ngược). Khi họp bắt đầu, các bước này đã xong -> chỉ còn 1 giao dịch callMeeting.
  void botsCatchUp().catch(() => {});
  if (G.role === 0) void ensureActed();
}
/** Dọn trạng thái "đang chờ họp" khi cuộc họp bị hủy: tắt thanh đếm ngược, mọi người đứng dậy khỏi ghế, quay lại tự do. */
function dropCall(victim: number) {
  G.call = null; $("#callbar").style.display = "none"; setAlerts(() => false, 0);
  G.reporting = false; G.reporter = -1; standAll(); scheduleDummyAct();
  toast(UI.callShotCancel(NAMES[victim]));
}
/** Có người bắn trúng một bot khi đang chờ họp (đếm ngược 30 s): chỉ GIÁN ĐIỆP mới giết người → cuộc họp HỦY ngay. Cả đội đứng dậy, quét mắt nhìn quanh tìm người bắn
 *  (hostile.ts › beginSweep), rồi quy phát súng cho người đó: bị coi là gián điệp, cả đội truy sát. Trả về true nếu đã hủy họp (để combat.ts bỏ qua phản ứng "bị bắn" thường).
 *  PvP: bot chỉ bị trúng đạn trên máy master → master quyết định và báo "ccancel" cho các máy còn lại. */
export function cancelCallByShot(victim: Entity, by: Entity): boolean {
  if (!G.call || G.phase !== "play") return false;
  if (NET.on && !isMaster()) return false;
  dropCall(victim.i);
  if (NET.on) netSend({ t: "ccancel", v: victim.i, by: by.i });
  beginSweep(by.i);
  return true;
}
/** PvP: master báo cuộc họp đã bị hủy vì có người bắn bot — máy này chỉ dọn trạng thái chờ họp (việc quy kết do master lo). */
export function remoteCallCancel(victim: number, by: number) { armSweep(by); if (G.call && G.phase === "play") dropCall(victim); }
/** Người chơi (E) gần lửa trại: ngồi vào ghế trống gần nhất; nếu chưa có cuộc họp thì chính việc ngồi này gọi họp. */
export function trySit() {
  const m = me(); if (G.ghost || m.seat >= 0 || G.phase !== "play") return false;
  if (Math.hypot(m.x, m.z) > CAMP_REACH) return false;
  if (isBranded()) { toast(UI.brandedNoSit); return true; }   // đã bị coi là gián điệp: đồng đội không cho ngồi, chỉ có bắn
  const k = nearestFreeSeat(m.x, m.z); if (k < 0) return false;
  sit(m, k);
  if (!G.call) openCall(G.bodyKnown ? UI.bodyFound : UI.callMeeting, G.slot);
  return true;
}
const alive = () => entities.filter((e) => !e.dead && !e.out && !(e.i === G.slot && G.ghost));
/** Mỗi frame (khi đang chơi): đếm ngược cuộc họp; đủ người ngồi hoặc hết giờ thì bắt đầu họp. */
/** PvP: a line of the meeting chat (sent by another player, or my own) */
export function pvpChatLine(slot: number, text: string) { if (G.phase === "meet") chat(NAMES[slot], text.replace(/[<>&]/g, "")); }
export function updateCall(dt: number) {
  const bar = $("#callbar"), c = G.call;
  if (!c) { if (bar.style.display !== "none") bar.style.display = "none"; setAlerts((i) => G.reporter === i, performance.now() / 1e3); return; }
  c.t = Math.max(0, c.t - dt);
  const absent = alive().filter((e) => e.seat < 0), s = Math.ceil(c.t), seated = me().seat >= 0 || G.ghost;
  setAlerts((i) => c.caller === i, performance.now() / 1e3);
  bar.style.display = "block"; bar.className = seated ? "sm" : s <= 10 ? "hurry" : "";
  if (!seated && s <= 10 && s !== beat) { beat = s; cineSfx.heart(); if (s <= 5) cineSfx.breath(); }   // racing heart: run to the fire!
  bar.innerHTML = seated ? UI.callWait(absent.length, s) : UI.callBar(c.why, NAMES[c.caller], s);
  if (!absent.length || c.t <= 0) void beginMeeting(absent);
}
async function beginMeeting(absent: Entity[]) {
  const c = G.call; if (!c) return; G.call = null;
  $("#callbar").innerHTML = UI.callChain;
  if (NET.on) {   // PvP: the meeting still happens for everybody (the chain needs every vote), but a HUMAN who did not reach the fire in time is branded the spy: after the meeting the squad hunts him down, like in solo
    $("#callbar").style.display = "none"; setAlerts(() => false, 0);
    if (isMaster()) for (const e of absent) if (e.i < NET.humanCount && isHuman(e.i) && !G.dead.has(e.i)) {   // the master decides (one authority → every machine agrees)
      brandHuman(e.i); if (e.i !== G.slot) { netSend({ t: "brand", v: e.i }); toast(PVP_BRANDED(NAMES[e.i])); }
    }
    await startMeeting(c.why); return;
  }
  if (absent.some((e) => e.i === G.slot)) {   // you did not come in time: branded the spy — the meeting is cancelled and the WHOLE squad hunts you down (not an instant death: you die only if they actually kill you)
    $("#callbar").style.display = "none"; setAlerts(() => false, 0);
    G.reporting = false; G.reporter = -1; standAll(); scheduleDummyAct();
    toast(UI.brandedYou); brandSpy(); return;
  }
  if (!G.ghost) emit({ type: "camp:ontime" });   // bạn đã ngồi vào lửa trại kịp giờ
  for (const e of absent) { // bots that did not come are branded spies and expelled (recorded on-chain as a death)
    toast(UI.branded(NAMES[e.i])); G.dead.add(e.i); e.out = true; e.g.visible = false;
    try { await reportFriendlyKill(e.i); } catch { /* ghi on-chain thất bại: vẫn loại khỏi cuộc họp phía client */ }
  }
  if (absent.length) { await checkpoint(); if (G.phase !== "play") return; }
  await startMeeting(c.why);
}

/** Kết quả mở họp trên chuỗi (true = xong; false = lỗi đã được xử lý / ván đã đổi trạng thái). Chỉ việc BỎ PHIẾU và KIỂM PHIẾU phải chờ nó. */
let meetReady: Promise<boolean> = Promise.resolve(true);
const syncRoster = () => {
  entities.forEach((e) => { e.g.visible = !e.dead && !e.out; });   // everyone is already seated around the fire
  bodies.forEach((b) => { if (!entities.some((e) => e.g === b.g)) b.g.visible = false; });
};
/** Rút lui khi mở họp on-chain thất bại sau khi màn họp đã hiện: về lại ván chơi như trước đây. */
function abortMeeting() {
  if (G.phase !== "meet") return;
  stopDebate(); unmountStage(); hide("#meet"); G.phase = "play"; G.reporting = false; G.voted = false; standAll(); toast(t("toast.meetFail"));
}
/** Chạy NỀN trong lúc cuộc họp đã diễn ra: act (nếu chưa) -> callMeeting -> đọc trạng thái + hạn bỏ phiếu SONG SONG. Ai bị giết bí mật sẽ lộ ra khi trạng thái về tới nơi. */
async function openOnChain(): Promise<boolean> {
  try {
    if (!(NET.on && G.ghost)) await ensureActed();
    if (NET.on) await pvpOpenMeeting(); else await callMeeting();
    const [st, room] = await Promise.all([fetchStatuses(entities.map((e) => e.i)), getRoom()]);   // sau callMeeting, contract cấp quyền xem status cả phòng
    if (G.phase !== "meet") return false;   // bị giết ngay trước / trong lúc mở họp -> ván đã kết thúc hoặc đổi trạng thái
    meetEnd = Math.min(meetEnd, Number(room.voteDeadline));   // đồng hồ không bao giờ vượt hạn on-chain
    const wasGhost = G.ghost;
    st.forEach((s, i) => { if (s === 0) { markDead(i, toast); setDead(i, true); } });   // người đã chết (bị giết bí mật) hiện ra: ô xám đi
    syncRoster();
    if (G.ghost && !wasGhost) { $("#skip").style.display = "none"; $("#mstat").textContent = UI.spectating; void vote(abstain()); }   // chính bạn bị giết bí mật: chuyển sang khán giả
    else { const ms = $("#mstat"); if (ms.textContent === UI.callChain) ms.textContent = G.ghost ? UI.spectating : ""; }
    return true;
  } catch { abortMeeting(); return false; }
}

export async function startMeeting(why: string) {
  if (G.phase !== "play") return;
  G.phase = "meet"; G.voted = false; G.reporting = true; clearCombat(); clearTimeout(G.scheduleTimer); hide("#mini"); G.mini = false;
  // Cuộc họp mở NGAY (không chờ chuỗi): giao dịch callMeeting chạy nền, chỉ khâu bỏ phiếu / kiểm phiếu đợi nó.
  meetEnd = Date.now() / 1e3 + MEET_SECONDS;   // đồng hồ họp: 100 s (khi chuỗi báo hạn thì mới kẹp lại)
  meetReady = openOnChain();
  $("#callbar").style.display = "none"; setAlerts(() => false, 0);
  syncRoster();
  $("#mwhy").textContent = why; $("#chat").innerHTML = ""; $("#mstat").textContent = G.ghost ? UI.spectating : UI.callChain; $("#skip").style.display = G.ghost ? "none" : ""; show("#meet");

  let sel: number | null = null;
  const gone = (e: Entity) => e.dead || e.out || (e.i === G.slot && G.ghost);
  mountStage($("#meet"), $("#mrow"), $<HTMLCanvasElement>("#mcv"), (i) => gone(entities[i]));
  setSelected(null);
  $("#mrow").onclick = (ev) => {
    const d = (ev.target as HTMLElement).closest<HTMLElement>(".mt"); if (!d || G.voted || G.ghost) return;
    const i = +d.dataset.i!; if (entities[i].dead || entities[i].out) return;
    sel = i; setSelected(i); $("#mstat").innerHTML = `${UI.picked(NAMES[i])} <button id="ok">${UI.confirm}</button>`; $("#ok").onclick = () => vote(i);
  };
  $("#skip").onclick = () => vote(NO_TARGET);
  const send = () => { const i = $<HTMLInputElement>("#ci"), v = i.value.trim(); if (v) { if (NET.on) { chat(NAMES[G.slot], v.replace(/[<>&]/g, "")); netSend({ t: "chat", x: v.slice(0, 160) }); } else playerSays(v); i.value = ""; } };
  $("#cs").onclick = send; $("#ci").onkeydown = (ev) => { ev.stopPropagation(); if ((ev as KeyboardEvent).key === "Enter") send(); };
  $("#ci").onkeyup = (ev) => ev.stopPropagation();
  setBotPlan(null);
  // PvP: chỉ máy master "đạo diễn" cuộc cãi, các máy còn lại diễn đúng thứ master gửi (cùng câu, cùng người nói, cùng log chat) — xem gameplay/debate.ts.
  // Tranh cãi chạy cả ở PvP (trước đây `if (!NET.on)` nên phòng PvP họp xong im phăng phắc). PvP: chỉ để DIỄN — phiếu bot vẫn do chain quyết định (setBotPlan(null)); người thật không bị nói hộ.
  startDebate({ me: G.slot, alive: () => entities.filter((e) => !gone(e)).map((e) => e.i), left: () => meetEnd - Date.now() / 1e3, log: (w, tx) => chat(NAMES[w], tx), human: (i) => isHuman(i), net: NET.on ? { master: () => isMaster(), send: (m) => netSend(m as any), round: () => G.round } : undefined });   // tranh cãi: giọng thật, nói chồng lên nhau, biểu cảm theo lời
  const tm = setInterval(() => {
    if (G.phase !== "meet") { stopDebate(); unmountStage(); return clearInterval(tm); }
    const l = Math.ceil(meetEnd - Date.now() / 1e3); $("#mt").textContent = "⏱ " + Math.max(0, l) + "s";
    if (l <= 0 && !G.voted && autoVote) vote(abstain());
  }, 1000);
  autoVote = true;
  if (G.ghost) vote(abstain()); // a dead player has nothing to vote: with the session wallet we just close the vote, otherwise a zero-weight vote is sent
}

let autoVote = true, lastChoice: number | null = null, meetEnd = 0;
/** Abstain: with the session wallet nothing is signed (the operator just closes the vote); without it a "skip" vote is cast. */
const abstain = () => (ctx.opGame ? null : NO_TARGET);

/** tallyVotes is refused until everyone voted or the deadline passed (block time can lag our clock a little): wait and retry. */
async function tallyRetry() {
  for (let k = 0; k < 30; k++) {
    try { return await tallyAndFinalize(); }
    catch (e: any) { if (!/still open/i.test(String(e.reason || e.shortMessage || e.message))) throw e; await sleep(4000); }
  }
  throw new Error("The vote is still open on-chain — try again in a moment.");
}

/** t = a player index / NO_TARGET to cast a (sealed) vote, or null to abstain without signing anything.
 *  Phiếu được niêm (mã hoá) ngay khi chọn, nhưng cuộc họp VẪN chạy đủ 100 s. Đồng hồ về 0 -> chốt phiếu bot -> phiên tòa (tribunal.ts) chiếu trong lúc giao dịch kiểm phiếu
 *  chờ xác nhận on-chain; đúng lúc giao dịch trả ai bị loại thì người cầm phiếu công bố, cả nhóm lột đồ, trói vào gốc cây và xử bắn. */
async function vote(t: number | null) {
  if (G.voted) return; G.voted = true; lastChoice = t;
  let trib: ReturnType<typeof beginTribunal> | null = null;
  try {
    if (!G.ghost) $("#mstat").textContent = UI.callChain;
    if (!(await meetReady)) return;   // chuỗi chưa mở họp xong: phiếu / kiểm phiếu phải đợi; lỗi -> abortMeeting đã đưa ván về trạng thái chơi
    if (t !== null) {
      try { await castVote(t); chat(UI.sysName, UI.sysVote); }
      catch (e: any) { if (!/Voting closed/i.test(String(e.reason || e.shortMessage || e.message))) throw e; chat(UI.sysName, UI.timesUp); }   // the deadline passed while signing: not an error, just abstain
    }
    if (!G.ghost) $("#mstat").textContent = SEALED[locale.lang] ?? SEALED.en;
    while (G.phase === "meet" && meetEnd - Date.now() / 1e3 > 0) await sleep(250);   // họp đủ 100 s
    if (G.phase !== "meet") return;
    setBotPlan(NET.on ? null : lockBallots());   // các bot bỏ phiếu đúng như đã nói ở đống lửa (phiên tòa sau tiếng súng ảnh hưởng phiếu THẬT)
    $("#mstat").textContent = UI.tally;
    stopDebate(); hide("#meet"); unmountStage();
    trib = beginTribunal();   // clip chờ kết quả: chạy song song với giao dịch kiểm phiếu
    const ev = NET.on ? await pvpMeetingResult(isMaster() ? () => tallyRetry() : null) : parseEvents(await tallyRetry());
    const ej = ev.find((x: any) => x.name === "PlayerEjected"), end = ev.find((x: any) => x.name === "GameEnded");
    const slot = ej ? Number(ej.args.slotId) : null;
    if (ej && ej.args.wasImpostor) emit({ type: "vote:spyEjected" });
    await trib.resolve(slot, !!(ej && ej.args.wasImpostor)); trib = null;   // công bố + xử bắn (hoặc "hòa")
    if (slot === G.slot) { endBecauseVotedOut(!!(ej && ej.args.wasImpostor), end ? Number(end.args.winner) : null); return; }   // chính bạn bị xử bắn → GAME OVER, về màn chờ (không chơi tiếp dạng hồn ma)
    if (slot !== null) { const e = entities[slot]; G.dead.add(slot); e.out = true; e.g.visible = false; }
    if (end) finish(Number(end.args.winner)); else nextRound();
  } catch (e: any) {
    // Never loop: stop auto-voting and offer a manual retry button. Giao dịch lỗi -> dừng phiên tòa, mở lại màn họp.
    if (trib) { trib.abort(); mountStage($("#meet"), $("#mrow"), $<HTMLCanvasElement>("#mcv"), (i) => entities[i].dead || entities[i].out || (entities[i].i === G.slot && G.ghost)); show("#meet"); }
    autoVote = false; G.voted = false; toast("✗ " + String(e.reason || e.shortMessage || e.message || e).slice(0, 120));
    $("#mstat").innerHTML = `${UI.voteFail} <button id="rt">${UI.retryVote}</button>`;
    $("#rt").onclick = () => { $("#mstat").textContent = ""; void vote(lastChoice); };
  }
}

function ejectAnimation(slot: number | null, imp: boolean) {
  return new Promise<void>((res) => {
    if (slot === null) { splash(UI.tieSplash, "", "#fff", 34, "rgba(0,0,0,.35)"); return void sleep(2500).then(() => { hideSplash(); res(); }); }
    const e = entities[slot]; if (slot === G.slot) G.ghost = true; G.dead.add(slot);
    splash(UI.ejected(NAMES[slot], imp), "", imp ? "#5f9" : "#f55", 34, "rgba(0,0,0,.35)");
    const a = Math.atan2(e.z, e.x);
    ejecting.cur = { e, t: 0, dx: Math.cos(a), dz: Math.sin(a), done: () => { e.out = true; e.g.visible = false; hideSplash(); res(); } };
  });
}
