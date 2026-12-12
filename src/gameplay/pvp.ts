import { $, toast, toastHook, logKind } from "../ui/dom";
import { G } from "../state";
import { lt } from "../i18n/logs";
import { connect } from "../web3/wallet";
import { ctx } from "../web3/context";
import * as chain from "../web3/chain";
import * as P from "../web3/pvp";
import { publicDecryptPending } from "../web3/fhe";
import { NO_TARGET, TASKS_PER_PLAYER, seedSquad, restoreSquad } from "../config";
import { peerLooks, myLookData } from "../profile/apply";
import { emptyLook } from "../profile/look";
import { startLobbyLink, stopLobbyLink, slotHere, sendLobbyChat, setChatHandler } from "../net/lobbyLink";
import * as E from "./pvpExtras";
import { sfx } from "../audio";
import { ensurePvpSession } from "../web3/operator";
import * as U from "../ui/pvpUi";
import { mountCabin, resetCabin, cabinSay } from "../ui/lobbyCabin";
import { startPvpMatch, pvpStarted, PVPH } from "../net/match";
import * as N from "../net/names";
import { serverChoiceEnabled, currentServer, setServer } from "../net/relay";

/**
 * PvP "encrypted table": 2-11 real players in the SAME 3D first-person match as solo (the rest of the 11 soldiers are bots); the CHAIN stays the authority for secrets.
 * Roles, kills, votes, task progress (and the cUSDT pot) are FHE ciphertexts; only the right wallet can decrypt its own values.
 * Positions are not shared (there is no netcode): every secret action is an on-chain action, which is exactly what must stay hidden.
 */
const PH = { Lobby: 0, Playing: 1, Voting: 2, Tallying: 3, Finished: 4, Cancelled: 5 };
const PK = { None: 0, Checkpoint: 1, Tally: 2, Death: 3 };
const UNIT = 1_000_000n;   // cUSDT has 6 decimals
const fmt = (v: bigint) => (Number(v) / Number(UNIT)).toLocaleString(undefined, { maximumFractionDigits: 6 });
const short = (a: string) => a.slice(0, 6) + "…" + a.slice(-4);
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

/** Display name of the player in slot i: their registered name, or "Player N" while they have none. */
const dname = (w: string, i: number) => { const n = S.names[w.toLowerCase()]; return `<span class="pl-nm" title="${esc(n || "Player " + (i + 1))}">${esc(n || "Player " + (i + 1))}</span>`; };
const pname = (w: string, i: number) => S.names[w.toLowerCase()] || "Player " + (i + 1);
/** Waiting-room chat: instant over the relay, shown above the soldier's head. */
function sayInRoom(text: string) {
  if (S.slot < 0) return;
  if (!sendLobbyChat(text)) { toast("Chat is not connected yet, try again"); return; }
  cabinSay(S.slot, text);
}
setChatHandler((slot, text) => { if (!cabinSay(slot, text)) toast(`Player ${slot + 1}: ${esc(text)}`); });
/** outfit of the player sitting in slot i (mine, or the one they sent over the relay; plain nation skin until it arrives) */
const lk = (i: number) => (i === S.slot ? myLookData() : peerLooks.get(i) ?? emptyLook());
type View = Awaited<ReturnType<typeof P.roomView>>;
const S = {
  inRoom: false, v: null as View | null, slot: -1, role: null as 0 | 1 | null, myStatus: null as number | null, statuses: [] as (number | null)[],
  roles: null as number[] | null, balance: null as bigint | null, winner: false, claimed: false, busy: false, timer: 0 as any, tick: 0,
  prevPhase: -1, prevDead: null as boolean | null, deathTries: 0, names: {} as Record<string, string>,
};
const key = (k: string) => `li_${k}_${ctx.roomId}_${ctx.account}`;
const getN = (k: string) => { try { return Number(localStorage.getItem(key(k)) ?? 0); } catch { return 0; } };
const setN = (k: string, n: number) => { try { localStorage.setItem(key(k), String(n)); } catch { /* ignore */ } };

const body = () => $("#pvpBody");
const pvLines: { t: string; m: string }[] = [];   // giữ log để vẽ lại khi màn hình PvP dựng lại
const logRow = (r: { t: string; m: string }) => `<div class="lg-row ${logKind(r.m)}" title="${esc(r.m)}"><span class="lg-time">${r.t}</span>${esc(r.m)}</div>`;
const log = (m: string) => {   // mỗi log một dòng có giờ HH:MM:SS, log mới ở cuối; lỗi đỏ, thành công xanh
  const r = { t: new Date().toLocaleTimeString("en-GB"), m }; pvLines.push(r); if (pvLines.length > 40) pvLines.shift();
  const l = document.getElementById("pvlog"); if (!l) return;
  l.insertAdjacentHTML("beforeend", logRow(r)); while (l.children.length > 40) l.firstElementChild!.remove(); l.scrollTop = l.scrollHeight;
};

export function initPvp() {
  const root = $("#pvp");
  root.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]");
    if (b && !b.hasAttribute("disabled")) void run(b.dataset.act!, b);
  });
  root.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.target as HTMLElement).id === "pvJoinId") root.querySelector<HTMLElement>('[data-act="join"]')?.click();
  });
  root.addEventListener("pointerdown", (e) => {   // ripple under the finger / cursor on lobby buttons
    const b = (e.target as HTMLElement).closest<HTMLElement>(".pl-main button, .pl-dlg button.big");
    if (!b || b.hasAttribute("disabled")) return;
    const r = b.getBoundingClientRect(), d = document.createElement("i");
    d.className = "pl-rip"; d.style.left = `${e.clientX - r.left}px`; d.style.top = `${e.clientY - r.top}px`;
    b.appendChild(d); setTimeout(() => d.remove(), 600);
  });
  root.addEventListener("change", (e) => {   // Server 1 / Server 2: the lobby list (who is present) comes from the chosen server
    const t = e.target as HTMLSelectElement;
    if (t.id !== "pvServer") return;
    setServer(t.value === "2" ? "2" : "1");
    L.rooms = []; L.next = 0n; L.pages = 1; L.failed = false; L.seen.clear(); renderLobby(true);
    toast(`Server ${currentServer()} selected`); void loadRooms();
  });
  root.addEventListener("input", (e) => {   // keep the "Entry X cUSDT" label on the staked Quick Match tile in sync
    const t = e.target as HTMLInputElement;
    if (t.id === "pvSearch") { L.q = t.value; renderLobby(true); return; }
    if (t.id === "pvName") { nameHint(t.value); return; }
    if (t.id !== "pvStake") return;
    document.querySelectorAll("[data-stakelbl]").forEach((el) => (el.textContent = t.value || "0"));
    document.querySelectorAll<HTMLElement>(".pl-chip").forEach((el) => el.classList.toggle("on", el.dataset.act === `stake:${t.value}`));
  });
  const m = /[?&]room=(\d+)/.exec(location.search);
  if (m) { void open(); setTimeout(() => { const i = document.getElementById("pvJoinId") as HTMLInputElement | null; if (i) i.value = m[1]; }, 50); }
}
export async function open() {
  $("#pvp").style.display = "flex"; $("#menu").style.display = "none";
  toastHook.fn = log;
  body().innerHTML = `<section class="card">${U.cardHead(U.ico("lock", "#5666f0", "lg"), "Encrypted table (PvP)", "Connecting your wallet…")}</section>${logBox()}`;
  try { await connect(); await home(); } catch (e: any) { body().innerHTML = `<section class="card">${U.cardHead(U.ico("skull", "#ff6b6b", "lg"), "Couldn't connect", "")}<p class="bad">✗ ${esc(String(e.message || e))}</p><div class="pv-btnrow"><button data-act="close" class="g">← Back to menu</button></div></section>${logBox()}`; }
}

/* ───────────────────────────── screens ───────────────────────────── */
const logBox = (keep = "") => `<div class="pv-log"><span>📡 Activity</span><div id="pvlog" class="pvlog">${keep ? pvLines.map(logRow).join("") : ""}</div></div>`;
const MAXP = 11;

/** Quick Match list state: every public lobby found so far (page by page), the wallet names of their hosts, and the search text. */
const L = { seen: new Set<string>(), rooms: [] as P.OpenRoom[], next: 0n, pages: 0, names: {} as Record<string, string>, q: "", loading: false, failed: false };
const roomRow = (r: P.OpenRoom, i: number) => {
  const nm = L.names[r.host], mine = r.host === ctx.account.toLowerCase();
  const fresh = !L.seen.has(String(r.id));   // slide in only rows not shown before: the 10 s auto-refresh must not re-animate the list
  // one line per room:  zdelta-room12 | 0x1234…abcd | player name | ▮▮▯ 3/11 | Free | [Join]
  return `<div class="pv-room lr${mine ? " mine" : ""}${r.stake > 0n ? " staked" : ""}${r.players >= MAXP ? " full" : ""}${fresh ? " new" : ""}" style="--d:${Math.min(i, 10) * 60}ms"><span class="rname" title="zdelta-room${r.id}">zdelta-room${r.id}</span>`
    + `<span class="rwal"><code title="${r.host}">${short(r.host)}</code></span>`
    + `<span class="rpl">${nm ? `<b title="${esc(nm)}">${esc(nm)}</b>` : `<i class="dim">no name</i>`}${mine ? `<em>(you)</em>` : ""}</span>`
    + `<span class="rseat">${U.dots(r.players, MAXP)} <small class="dim pv-cnt">${r.players}/${MAXP}</small></span>`
    + `<span class="fee${r.stake > 0n ? " paid" : ""}">${r.stake > 0n ? fmt(r.stake) + " cUSDT" : "Free"}</span>`
    + `<button data-act="joinopen:${r.id}:${r.stake}">${mine ? "Open" : "Join"}</button></div>`;
};
/** Redraw only the list (the search box keeps focus and text); `top` = scroll back to the first row. */
function renderLobby(top = false) {
  const el = document.getElementById("pvOpen"); if (!el) return;
  const q = L.q.trim().toLowerCase().replace(/^zdelta-?/, "");
  const rows = q ? L.rooms.filter((r) => `room${r.id} ${r.id} ${r.host} ${L.names[r.host] ?? ""}`.toLowerCase().includes(q)) : L.rooms;
  const keep = el.scrollTop;
  el.innerHTML = L.failed && !L.rooms.length ? `<div class="pv-empty">Couldn't load lobbies. Quick Match still works.</div>`
    : rows.length ? rows.map(roomRow).join("")
    : `<div class="pv-empty${L.rooms.length ? "" : " pl-radar"}">${L.rooms.length ? "No room matches your search." : L.loading ? "Scanning…" : "No lobby yet. Be the first!"}</div>`;
  for (const r of rows) L.seen.add(String(r.id));
  el.scrollTop = top ? 0 : keep;
  const c = document.getElementById("pvCount"); if (c) c.textContent = L.rooms.length ? (q ? `${rows.length} / ${L.rooms.length} rooms` : `${L.rooms.length} room${L.rooms.length > 1 ? "s" : ""}`) : "";
  const m = document.getElementById("pvMore") as HTMLButtonElement | null; if (m) m.hidden = L.next <= 0n;
}
/** more = append the next older page; otherwise re-read the pages already shown (used by the auto-refresh and after saving a name). */
async function loadRooms(more = false) {
  if (L.loading) return; L.loading = true;
  try {
    let rooms = more ? [...L.rooms] : [], next = 0n, from = more ? L.next : 0n;
    for (let i = 0, n = more ? 1 : Math.max(1, L.pages); i < n; i++) {
      const pg = await P.openRooms(from); next = pg.next; from = pg.next;
      for (const r of pg.rooms) if (!rooms.some((x) => x.id === r.id)) rooms.push(r);
      if (next <= 0n) break;
    }
    Object.assign(L.names, await N.namesOf(rooms.map((r) => r.host)));
    L.rooms = rooms; L.next = next; L.failed = false; if (more) L.pages++; else L.pages = Math.max(1, L.pages);
  } catch { L.failed = true; }
  L.loading = false; renderLobby();
}
let nameTimer = 0 as any;
const nameMsg = (m: string, cls = "") => { const el = document.getElementById("pvNameMsg"); if (el) { el.textContent = m; el.className = `dim pl-hint ${cls}`; } };
function nameHint(v: string) {   // live "is it free?" check while typing
  clearTimeout(nameTimer); if (!v.trim()) { nameMsg("Your name is tied to your game wallet and shown next to your rooms in Quick Match."); return; }
  nameTimer = setTimeout(() => void N.checkName(v).then((r) => { if ((document.getElementById("pvName") as HTMLInputElement | null)?.value === v) nameMsg(r.ok ? "✓ " + r.msg : "✗ " + r.msg, r.ok ? "okc" : "badc"); }), 350);
}

async function home() {
  S.inRoom = false; clearInterval(S.timer); stopLobbyLink();
  if (!pvpStarted()) { restoreSquad(); peerLooks.clear(); }
  const staking = P.stakingEnabled();
  L.rooms = []; L.next = 0n; L.pages = 1; L.q = ""; L.failed = false; L.seen.clear();
  body().innerHTML = U.lobbyHtml(staking) + logBox();
  void loadRooms();
  S.timer = setInterval(() => { if (!S.busy && document.getElementById("pvOpen") && !document.hidden) void loadRooms(); }, 10000);   // new lobbies appear without a manual refresh
  void N.myName().then((n) => { const i = document.getElementById("pvName") as HTMLInputElement | null; if (i && n && !i.value) { i.value = n; nameMsg(`✓ You play as “${n}”`, "okc"); } }).catch(() => {});
}

async function showBoard() {
  S.inRoom = false; clearInterval(S.timer);
  const head = (inner: string) => `<div class="pv-top"><button class="g" data-act="leave">← Back</button></div>
    <div class="pv-ch" style="margin-bottom:18px">${U.ico("trophy", "#ffd24d", "lg")}<div class="pv-ct"><h3 style="font-size:26px">Leaderboard</h3><p>Results verified on-chain with KMS signatures</p></div></div>${inner}${logBox()}`;
  body().innerHTML = head(`<p class="dim">Loading…</p>`);
  let html = ""; try { html = await E.boardHtml(); } catch (e: any) { html = `<p class="bad">✗ ${esc(String(e.shortMessage || e.message || e))}</p>`; }
  body().innerHTML = head(html);
}

async function enter(id: bigint) {
  if (!pvpStarted()) { seedSquad(Number(id % 4294967296n)); peerLooks.clear(); }   // every machine draws the same soldier in each seat (same seed the match uses)
  ctx.roomId = id; S.inRoom = true; S.role = null; S.myStatus = null; S.roles = null; S.statuses = []; S.prevPhase = -1; S.prevDead = null; S.deathTries = 0; E.resetExtras(); resetCabin();
  try { const rv = await P.roomView(id); if (rv.wallets.includes(ctx.account.toLowerCase()) && (rv.phase === PH.Lobby || rv.phase === PH.Playing || rv.phase === PH.Voting)) await ensurePvpSession(id); } catch { /* keep the player's wallet */ }
  await refresh(); clearInterval(S.timer); S.timer = setInterval(() => void refresh(), 6000);
}

async function refresh() {
  if (S.busy || !S.inRoom) return;
  try {
    S.v = await P.roomView(ctx.roomId);
    Object.assign(S.names, await N.namesOf(S.v.wallets));   // names of everyone at the table (cached 60 s; offline registry = just no names)
    S.slot = S.v.wallets.indexOf(ctx.account.toLowerCase());
    if (S.slot < 0 && S.v.phase !== PH.Lobby) throw new Error("You are not a player of this room");
    const v = S.v;
    if (v.phase === PH.Lobby && S.slot >= 0) startLobbyLink(String(ctx.roomId), S.slot, () => { if (S.inRoom && S.v?.phase === PH.Lobby && !S.busy) render(); });
    else stopLobbyLink();
    if (S.slot >= 0 && (v.phase === PH.Playing || v.phase === PH.Voting) && !pvpStarted() && G.phase === "menu") { await launchMatch(v); return; }   // the room is running: jump into the 3D match
    if (v.phase === PH.Playing || v.phase === PH.Voting || v.phase === PH.Tallying) {
      if (S.role === null && S.slot >= 0) S.role = await chain.fetchMyRole();
      if (S.slot >= 0 && (S.tick++ % 2 === 0 || v.phase === PH.Voting)) await loadStatuses();
    }
    if (v.phase === PH.Finished && v.settled && S.slot >= 0) { S.winner = await P.isWinner(S.slot); S.claimed = await P.hasClaimed(S.slot); }
    if (v.phase === PH.Cancelled && S.slot >= 0) S.claimed = await P.hasClaimed(S.slot);
    await E.loadExtras(v, S.slot);
    if (S.prevPhase >= 0 && v.phase === PH.Voting && S.prevPhase !== PH.Voting) sfx.siren();   // a meeting was called
    const dead = S.myStatus === 0; if (S.prevDead === false && dead) sfx.kill(); if (S.myStatus !== null) S.prevDead = dead; S.prevPhase = v.phase;
    // You were killed: prove it on-chain right away (KMS-verified), signed by the session wallet, announced on the radio. No popup.
    if (dead && ctx.pvpKey && S.deathTries < 3 && (v.phase === PH.Playing || v.phase === PH.Voting) && v.pendingKind === PK.None) { S.deathTries++; void autoDeath(); }
  } catch (e: any) { toast("✗ " + String(e.shortMessage || e.message || e).slice(0, 90)); }
  render();
}
async function loadStatuses() {
  const v = S.v!;
  try {
    if (v.phase === PH.Voting || v.phase === PH.Tallying) {
      const s = await chain.fetchStatuses(Array.from({ length: v.humanCount }, (_, i) => i));
      S.statuses = s; S.myStatus = s[S.slot];
    } else { S.myStatus = (await chain.fetchStatuses([S.slot]))[0]; }
  } catch { /* not allowed yet / relayer busy: try again next poll */ }
}

/** Radio-style avatar tiles for choosing a player (secret action target / vote). Same input names as before: tgt, vote. */
const picker = (v: View, o: { name: string; selfToo?: boolean; aliveOnly?: boolean }) =>
  `<div class="pv-pick">${v.wallets.map((w, i) => {
    const me = i === S.slot, out = v.ejected[i], dead = S.statuses[i] === 0;
    const dis = (me && !o.selfToo) || (o.aliveOnly && (out || dead));
    const tags = [me ? `<em>you</em>` : "", out ? `<em class="bad">out</em>` : dead ? `<em class="bad">dead</em>` : ""].join("");
    return `<label class="pv-pk${dis ? " off" : ""}"><input type="radio" name="${o.name}" value="${i}" ${dis ? "disabled" : ""}>${U.avatar(i, out || dead, "pv-av sm", lk(i))}<span class="t"><b>${dname(w, i)}${tags}</b><code>${short(w)}</code></span></label>`;
  }).join("")}</div>`;
const picked = (name: string): number | null => { const r = document.querySelector<HTMLInputElement>(`input[name=${name}]:checked`); return r ? Number(r.value) : null; };

const roster = (v: View) => `<div class="pv-roster">${v.wallets.map((w, i) => {
  const me = i === S.slot, out = v.ejected[i], dead = S.statuses[i] === 0;
  const tags = [me ? `<em class="you">YOU</em>` : "", out ? `<em class="bad">OUT</em>` : dead ? `<em class="bad">DEAD</em>` : ""].join(" ");
  return `<div class="pv-seat${out || dead ? " off" : ""}">${U.avatar(i, out || dead, "pv-av sm", lk(i))}<span class="t"><b>${dname(w, i)}</b><code>${short(w)}</code></span>${tags}</div>`;
}).join("")}</div>`;

function render() {
  const v = S.v; if (!v) return;
  const stakeChip = v.stake > 0n ? U.chip(`${U.iconSvg("coins")} ${fmt(v.stake)} cUSDT / player`, "gold") : U.chip("Free room", "green");
  const top = `<div class="pv-top"><button class="g" data-act="leave">← Leave table</button>${v.phase === PH.Cancelled ? "" : U.stepper(v.phase)}<span class="sp"></span>${U.chip("Room #" + ctx.roomId)}${stakeChip}</div>`;
  let main = "", cabinSlots = "";
  const pending = v.pendingKind !== PK.None
    ? `<div class="card warn">${U.cardHead(U.ico("scroll", "#ffd24d"), "A decryption proof is waiting", "The KMS has to sign a public value before the game can go on. Anyone can submit it.")}<button class="big" data-act="finishPending">Fetch KMS proof &amp; submit</button></div>` : "";

  if (v.phase === PH.Lobby) {
    const here = v.wallets.map((_, i) => slotHere(i)), nHere = here.filter(Boolean).length;   // the chain keeps leavers in the list: show only who is connected now
    const isHost = v.wallets[0] === ctx.account.toLowerCase(), can = nHere >= 2;
    const mayStart = isHost || (v.isPublic && Date.now() / 1e3 >= v.createdAt + 120 && S.slot >= 0);
    const slots = Array.from({ length: MAXP }, (_, i) => i < v.wallets.length && !here[i]
      ? `<div class="pv-slot empty gone"><span class="plus">+</span><small>Left the room</small></div>`
      : i < v.wallets.length
      ? `<div class="pv-slot${i === S.slot ? " me" : ""}">${U.avatar(i, false, "pv-av", lk(i))}<div class="nm">${dname(v.wallets[i], i)}${i === 0 ? `<em class="host">HOST</em>` : ""}${i === S.slot ? `<em class="you">YOU</em>` : ""}</div><code>${short(v.wallets[i])}</code></div>`
      : `<div class="pv-slot empty${i < 2 ? " need" : ""}"><span class="plus">+</span><small>${i < 2 ? "Needed to start" : "Waiting for friends…"}</small></div>`).join("");
    const crew = v.wallets.map((w, i) => here[i] ? `<span class="pl-crewman${i === S.slot ? " me" : ""}" style="--c:${U.hex(i)}"><i></i><b>${esc(pname(w, i))}</b>${i === 0 ? `<em>HOST</em>` : ""}<code>${short(w)}</code></span>` : "").join("");
    cabinSlots = `<div class="pv-slots">${slots}</div>`;
    main = `<section class="pv-card pl-cabin">
        <div class="pl-cabin-top"><h3>✈ Boarding · Room #${ctx.roomId}</h3><span>2 to ${MAXP} players, empty seats become bots</span>${U.chip(`${nHere} / ${MAXP}`, can ? "green" : "gold")}</div>
        <div id="pvCabin" class="pl-cabin-view"></div>
        <div class="pl-cabin-foot"><div class="pl-crew">${crew}</div>
          ${mayStart ? `<button class="big go" data-act="start" ${can ? "" : "disabled"}>${can ? "▶ Start the game" : "Need at least 2 players"}</button>` : `<div class="pv-note">${U.iconSvg("users")}<span>Waiting for the host to start…${v.isPublic ? " Anyone in a public lobby can start it 2 minutes after it opened." : ""}</span></div>`}
        </div></section>
      <section class="pv-card pl-roombar">
        <span class="pl-codechip">Room code <b>${ctx.roomId}</b></span>
        <button class="g" data-act="copycode">📋 Copy ID</button><button class="g" data-act="copylink">🔗 Copy invite link</button>
        <span class="pl-kv">Players<b>${nHere} / ${MAXP}</b></span><span class="pl-kv">Entry<b${v.stake > 0n ? ` class="gold"` : ""}>${v.stake > 0n ? fmt(v.stake) + " cUSDT" : "Free"}</b></span><span class="pl-kv">Visibility<b>${v.isPublic ? "⚡ Public" : "🔒 Private"}</b></span>
        ${v.stake > 0n ? `<button class="g pl-cancel" data-act="cancel">${isHost ? "Cancel room (refunds)" : "Cancel (only after 24h)"}</button>` : ""}
      </section>`;
  } else if (v.phase === PH.Playing) {
    const dead = S.myStatus === 0, tasks = getN("tasks"), acted = getN("acted") >= v.round;
    const roleTxt = S.role === null ? `<span class="dim">Decrypting your role…</span>` : S.role === 1 ? `<p>You are the <b class="bad">SPY</b>.<br><span class="dim">Nobody else can see this.</span></p>` : `<p>You are a <b class="ok">Commando</b>.<br><span class="dim">Nobody else can see this.</span></p>`;
    const stat = S.myStatus === null ? `<span class="pv-stat wait">Checking status…</span>` : dead ? `<span class="pv-stat dead">Dead — only you know until a meeting</span>` : `<span class="pv-stat alive">Alive</span>`;
    main = `<div class="pv-grid pv-g-3">
      <div class="pv-stack">
        <section class="card">${U.cardHead(U.ico("lock", "#5666f0"), "Your secret role", `Round ${v.round}`)}<div class="pv-role">${U.roleCard(S.role)}${roleTxt}${stat}</div></section>
        <section class="card">${U.cardHead(U.ico("wrench", "#6be39a"), "Tasks", "Same 3 tasks for everyone")}
          <div class="pv-big"><span>Your progress</span><b>${tasks}/${TASKS_PER_PLAYER}</b></div>${U.pips(tasks, TASKS_PER_PLAYER)}
          <button class="big go" data-act="task" ${tasks >= TASKS_PER_PLAYER ? "disabled" : ""}>🔧 Do a task</button>
          <p class="dim" style="margin-top:10px">Spy included, everyone does the same 3. Only commandos advance the encrypted progress.</p></section>
      </div>
      <section class="card">${U.cardHead(U.ico("dagger", "#ff6b6b"), "Secret action", "Once per round")}
        <div class="pv-note vio">${U.iconSvg("lock")}<span><b>EVERY</b> player sends this. If you are the spy it kills the target; if not, it does nothing. The chain cannot tell which — so sending it never exposes you.</span></div>
        ${picker(v, { name: "tgt", aliveOnly: false })}
        <button class="big r" style="margin-top:14px" data-act="act" ${acted ? "disabled" : ""}>${acted ? "✓ Already sent this round" : "🔐 Send encrypted action"}</button></section>
      <div class="pv-stack">
        <section class="card">${U.cardHead(U.ico("users", "#9fb0ff"), "Table", `${v.humanCount} players`)}${roster(v)}
          <div class="pv-btnrow col"><button class="r" data-act="meeting">🚨 Call a meeting</button><button class="g" data-act="check">🏁 Check mission</button>
            ${dead ? `<button class="r" data-act="death">☠ Prove my death (KMS)</button>` : ""}</div></section>
        ${E.bountyCard(v, S.slot)}
      </div></div>
      <div class="pv-stack">${pending}${E.willCard(v, S.slot)}${E.bribeCard(v, S.slot)}${E.chatCard(v, S.slot)}</div>`;
  } else if (v.phase === PH.Voting) {
    const over = Date.now() / 1e3 >= v.voteDeadline, voted = getN("voted") >= v.round, ready = over || v.votesCast >= v.humanCount;
    const left = Math.max(0, v.voteDeadline - Math.floor(Date.now() / 1e3)), canVote = !voted && S.myStatus !== 0;
    main = `<div class="pv-grid pv-g-lobby">
      <section class="card">${U.cardHead(U.ico("ballot", "#c77dff"), "Secret vote", `Round ${v.round} · who is the spy?`, `<span class="pv-timer">${over ? "time is up" : "⏱ " + left + "s"}</span>`)}
        <div class="pv-note vio">${U.iconSvg("lock")}<span>Alive/dead is now readable by the room. Your ballot is encrypted: nobody — not even validators — sees who you vote for. Dead players' ballots weigh 0.</span></div>
        ${picker(v, { name: "vote", selfToo: true, aliveOnly: true })}
        <div class="pv-btnrow"><button class="big" data-act="vote" ${canVote ? "" : "disabled"}>${voted ? "✓ Vote sent" : S.myStatus === 0 ? "Dead players cannot vote" : "🔐 Cast encrypted vote"}</button>
          <button class="g" data-act="skip" ${canVote ? "" : "disabled"}>Skip (nobody ejected)</button></div></section>
      <div class="pv-stack">
        <section class="card">${U.cardHead(U.ico("scroll", "#ffd24d"), "Counting", "Tallied under FHE, then proven by the KMS")}
          <div class="pv-meter" style="margin-top:0"><div class="lbl"><span>Ballots in</span><span>${v.votesCast} / ${v.humanCount}</span></div><div class="pv-bar"><i style="width:${Math.round((v.votesCast / Math.max(1, v.humanCount)) * 100)}%"></i></div></div>
          <button class="big go" style="margin-top:14px" data-act="tally" ${ready ? "" : "disabled"}>Close vote &amp; count</button>
          <p class="dim" style="margin-top:8px">${ready ? "Everyone has voted or time is up." : "Opens when everyone has voted or time is up."}</p></section>
        <section class="card">${U.cardHead(U.ico("users", "#9fb0ff"), "Table")}${roster(v)}</section>
      </div></div>
      <div class="pv-stack">${pending}${E.willCard(v, S.slot)}${E.bribeCard(v, S.slot)}${E.chatCard(v, S.slot)}</div>`;
  } else if (v.phase === PH.Tallying) {
    main = `<div class="pv-stack"><section class="card">${U.cardHead(U.ico("scroll", "#ffd24d", "lg"), "Counting…", "The encrypted tally is waiting for its KMS-signed result.")}<button class="big" data-act="finishPending">Fetch KMS proof &amp; submit</button></section>${E.bribeCard(v, S.slot)}${E.chatCard(v, S.slot)}</div>`;
  } else if (v.phase === PH.Finished) {
    const crewWon = v.winner === 1, stakeOn = v.stake > 0n;
    const done = (b: boolean) => (b ? "done" : "now");
    const claimStep = !v.settled ? `<p class="dim">Available after the game is settled.</p>`
      : S.winner ? (S.claimed ? `<p class="ok">✓ You claimed your share (encrypted transfer).</p>` : `<p class="ok">You are on the winning side (${v.winnersCount} winners).</p><button class="big go" data-act="payout" style="margin-top:8px">Claim my share</button>`)
        : `<p class="dim">Settled: ${v.winnersCount} winner(s). You were not one of them.</p>`;
    main = `<section class="pv-win ${crewWon ? "crew" : v.winner === 2 ? "spy" : ""}">${U.ico(crewWon ? "trophy" : v.winner === 2 ? "skull" : "flag", crewWon ? "#6be39a" : v.winner === 2 ? "#ff6b6b" : "#9fb0ff", "lg")}
        <div><h2>${crewWon ? "🪖 Commandos win" : v.winner === 2 ? "🕵️ The spy wins" : "Game over"}</h2><p>The winner was decided by <b>KMS-signed</b> decryptions checked by the contract.</p></div></section>
      <div class="pv-grid pv-g-lobby">
        <section class="card">${U.cardHead(U.ico("lock", "#5666f0"), "Audit the deal", "Unlock every role to check nobody cheated.")}
          ${S.roles ? "" : `<button class="big" data-act="reveal">🔓 Unlock all roles</button>`}
          ${S.roles ? `<div class="pv-rolegrid">${v.wallets.map((w, i) => `<div class="pv-rg${S.roles![i] === 1 ? " spy" : ""}">${U.avatar(i, false, "pv-av", lk(i))}<b style="font-size:13px">${dname(w, i)}</b><div class="tag ${S.roles![i] === 1 ? "bad" : "ok"}">${S.roles![i] === 1 ? "🕵️ SPY" : "🪖 COMMANDO"}</div><code>${short(w)}</code></div>`).join("")}</div>` : ""}</section>
        <section class="card">${U.cardHead(U.ico(stakeOn ? "coin" : "trophy", "#ffd24d"), stakeOn ? "Pot & leaderboard" : "Leaderboard", stakeOn ? "Settle, then claim your share" : "Settle to add the game to the board")}
          <ul class="pv-flow">
            <li class="${done(v.settled)}"><i>${v.settled ? "✓" : "1"}</i><div><h4>Settle the game</h4>${v.settled ? `<p class="ok">✓ Settled: ${v.winnersCount} winner(s).</p>` : `<p class="dim">Verify the roles on-chain. This fixes the winners${stakeOn ? ", unlocks the payouts" : ""} and adds the game to the leaderboard.</p><button class="big" style="margin-top:8px" data-act="settle">Settle the game</button>`}</div></li>
            ${stakeOn ? `<li class="${done(S.claimed)}"><i>${S.claimed ? "✓" : "2"}</i><div><h4>Claim your share</h4>${claimStep}</div></li>` : ""}
          </ul>
          ${stakeOn ? `<div class="pv-bal"><button class="g" data-act="bal">Show my cUSDT balance</button><span id="pvBal" class="dim"></span></div>${E.potCard(v)}` : ""}
          <div class="pv-btnrow"><button class="g" data-act="board">🏆 Open the leaderboard</button></div></section>
      </div>
      <div class="pv-stack">${E.willCard(v, S.slot)}</div>`;
  } else if (v.phase === PH.Cancelled) {
    main = `<section class="card">${U.cardHead(U.ico("flag", "#ff6b6b", "lg"), "Room cancelled", "Nothing is lost: stakes are returned in full.")}
      ${S.claimed ? `<p class="ok">✓ Refund claimed.</p>` : `<button class="big" data-act="refund">Claim my refund (exactly what I paid)</button>`}
      <div class="pv-bal"><button class="g" data-act="bal">Show my cUSDT balance</button><span id="pvBal" class="dim"></span></div></section>`;
  }
  const stalled = v.stake > 0n && [PH.Playing, PH.Voting, PH.Tallying].includes(v.phase);
  const keepLog = pvLines.length ? "1" : "";
  const keepVote = picked("vote"), keepTgt = picked("tgt");
  const keepIn: Record<string, string> = {}; document.querySelectorAll<HTMLInputElement>("#pvp input[id^=pv],#pvp select[id^=pv]").forEach((i) => { if (i.type !== "checkbox") keepIn[i.id] = i.value; });
  const focusId = (document.activeElement as HTMLElement | null)?.id ?? "";
  body().innerHTML = `${top}${main}
    ${stalled ? `<div class="pv-btnrow end" style="margin-top:16px"><button class="g" data-act="abort">Abort stalled game (after 2 days) &amp; refund</button></div>` : ""}${logBox(keepLog)}`;
  const cabin = document.getElementById("pvCabin");
  if (cabin) {
    const seats = v.wallets.flatMap((w, i) => (slotHere(i) ? [{ slot: i, name: pname(w, i), host: i === 0, me: i === S.slot, look: lk(i) }] : []));
    if (!mountCabin(cabin, String(ctx.roomId), seats, sayInRoom)) { cabin.innerHTML = cabinSlots; cabin.classList.add("plain"); }
  }
  for (const [n, val] of [["vote", keepVote], ["tgt", keepTgt]] as const) if (val !== null) { const r = document.querySelector<HTMLInputElement>(`input[name=${n}][value="${val}"]`); if (r) r.checked = true; }
  for (const [id, val] of Object.entries(keepIn)) { const el = document.getElementById(id) as HTMLInputElement | null; if (el && val !== "") el.value = val; }
  if (focusId) { const f = document.getElementById(focusId) as HTMLInputElement | null; if (f && "value" in f) { f.focus(); try { f.setSelectionRange(f.value.length, f.value.length); } catch { /* select / number inputs */ } } }
}

const copy = async (txt: string, what: string) => {
  try { await navigator.clipboard.writeText(txt); }
  catch { const t = document.createElement("textarea"); t.value = txt; document.body.appendChild(t); t.select(); try { document.execCommand("copy"); } catch { /* ignore */ } t.remove(); }
  toast(lt("📋 {0} copied", what));
};

/* ───────────────────────────── actions ───────────────────────────── */
async function run(act: string, btn: HTMLElement) {
  if (act === "close") { $("#pvp").style.display = "none"; if (G.phase === "menu") $("#menu").style.display = "flex"; clearInterval(S.timer); return; }
  if (act === "leave") { await home(); return; }
  if (act === "board") { await showBoard(); return; }
  if (act === "copycode") { await copy(String(ctx.roomId), "Room ID"); return; }
  if (act === "copylink") { await copy(`${location.origin}${location.pathname}?room=${ctx.roomId}${serverChoiceEnabled() ? `&srv=${currentServer()}` : ""}`, "Invite link"); return; }
  if (act.startsWith("stake:")) { const i = document.getElementById("pvStake") as HTMLInputElement | null; if (i) { i.value = act.slice(6); i.dispatchEvent(new Event("input", { bubbles: true })); } return; }
  if (act === "dlgclose") { btn.closest("dialog")?.close(); return; }
  if (act.startsWith("dlg:")) { openDialog(act.slice(4)); return; }
  if (act === "moreRooms") { btn.setAttribute("disabled", ""); await loadRooms(true); btn.removeAttribute("disabled"); return; }
  if (act === "savename") {
    const i = document.getElementById("pvName") as HTMLInputElement | null; if (!i) return;
    btn.setAttribute("disabled", ""); nameMsg("Saving…");
    try { const n = await N.saveName(i.value); i.value = n; nameMsg(`✓ Saved: you play as “${n}”`, "okc"); toast(`Name saved: ${n}`); L.pages = Math.max(1, L.pages); await loadRooms(); }
    catch (e: any) { nameMsg("✗ " + String(e.shortMessage || e.message || e).slice(0, 120), "badc"); }
    btn.removeAttribute("disabled"); return;
  }
  if (act === "mine") { const el = document.getElementById("pvMine"); try { if (el) el.textContent = await E.myWinnings(); } catch (e: any) { toast("✗ " + String(e.shortMessage || e.message || e).slice(0, 90)); } return; }
  if (S.busy) return;
  S.busy = true; btn.setAttribute("disabled", "");
  const lobby = document.getElementById("pvLobby");
  if (act !== "bal") { btn.closest("dialog")?.close(); lobby?.classList.add("busy"); }   // close first: radio messages would be hidden behind a modal
  try {
    const v = S.v;
    const readStake = () => { const i = document.getElementById("pvStake") as HTMLInputElement | null; return i ? BigInt(Math.round(Number(i.value || "0") * Number(UNIT))) : 0n; };
    if (act.startsWith("joinopen:")) {
      const [, ids, sts] = act.split(":"); const id = BigInt(ids), st = BigInt(sts);
      const rv = await P.roomView(id);
      if (!rv.wallets.includes(ctx.account.toLowerCase())) await P.joinRoom(id, st); else ctx.roomId = id;
      S.busy = false; await enter(id); S.busy = true;
    } else if (!(await E.extraAct(act, v ?? null, S.slot))) switch (act) {
      case "create0:pub": case "create0:priv": S.busy = false; await enter(await makeRoom(0n, act.endsWith(":pub"))); S.busy = true; break;
      case "create1:pub": case "create1:priv": {
        const st = readStake(); if (st <= 0n) throw new Error("Enter a stake above 0");
        S.busy = false; await enter(await makeRoom(st, act.endsWith(":pub"))); S.busy = true; break;
      }
      case "quick0": case "quick1": {
        const st = act === "quick1" ? readStake() : 0n; if (act === "quick1" && st <= 0n) throw new Error("Enter a stake above 0");
        const r = await P.quickMatch(st); toast(lt(r.created ? "Opened a new public lobby" : "Joined a public lobby"));
        S.busy = false; await enter(r.id); S.busy = true; break;
      }
      case "join": {
        const id = BigInt((document.getElementById("pvJoinId") as HTMLInputElement).value || "0"); if (id <= 0n) throw new Error("Enter a room ID");
        const rv = await P.roomView(id); if (!rv.host || /^0x0+$/.test(rv.host)) throw new Error("No such room");
        if (!rv.wallets.includes(ctx.account.toLowerCase())) await P.joinRoom(id, rv.stake); else ctx.roomId = id;
        S.busy = false; await enter(id); S.busy = true; break;
      }
      case "bal": { const b = await P.myTokenBalance(); const el = document.getElementById("pvBal"); if (el) el.textContent = b === null ? "n/a" : `${fmt(b)} cUSDT`; S.balance = b; break; }
      case "start": await P.startRoom(); break;
      case "cancel": await P.cancelRoom(); break;
      case "abort": await P.abortStalled(); break;
      case "refund": await P.claimRefund(); S.claimed = true; break;
      case "task": await chain.completeTask(); setN("tasks", getN("tasks") + 1); break;
      case "act": {
        const t = picked("tgt"); if (t === null) throw new Error("Pick a target (it only matters if you are the spy)");
        await chain.secretAct(t); setN("acted", v!.round); break;
      }
      case "meeting": await chain.callMeeting(); break;
      case "check": await chain.checkpointOnChain(); break;
      case "death": await chain.proveDeath(); break;
      case "vote": { const t = picked("vote"); if (t === null) throw new Error("Pick who to vote for, or Skip"); await chain.castVote(t); setN("voted", v!.round); break; }
      case "skip": await chain.castVote(NO_TARGET); setN("voted", v!.round); break;
      case "tally": await chain.tallyAndFinalize(); break;
      case "finishPending": await finishPending(v!); break;
      case "reveal": S.roles = await P.revealRoles(v!.totalSlots); break;
      case "settle": await P.settleRoom(v!.totalSlots); break;
      case "payout": await P.claimPayout(); S.claimed = true; break;
    }
  } catch (e: any) { toast("✗ " + String(e.shortMessage || e.reason || e.message || e).slice(0, 110)); }
  S.busy = false; lobby?.classList.remove("busy");
  if (!S.inRoom) btn.removeAttribute("disabled");   // still in the lobby (e.g. the transaction was rejected): the button must work again
  await refresh();
}

/** The lobby I already host with this entry fee, if it is still waiting for players. */
async function myRoom(stake: bigint, pub: boolean): Promise<bigint | null> {
  const me = ctx.account.toLowerCase();
  if (pub) {
    const mine = (await P.openRooms()).rooms.filter((r) => r.host === me && r.stake === stake);
    return mine.sort((a, b) => b.players - a.players || Number(b.id - a.id))[0]?.id ?? null;
  }
  let id = 0n; try { id = BigInt(localStorage.getItem(privKey(stake)) ?? "0"); } catch { /* storage blocked */ }   // private rooms are not listed: remember the last one
  if (id <= 0n) return null;
  try { const rv = await P.roomView(id); return rv.phase === PH.Lobby && !rv.isPublic && rv.stake === stake && rv.host.toLowerCase() === me ? id : null; } catch { return null; }
}
const privKey = (stake: bigint) => `li_priv_${ctx.account}_${stake}`;
/** Create a room, or reopen the one I already have, so going back and creating again does not pile up rooms. */
async function makeRoom(stake: bigint, pub: boolean): Promise<bigint> {
  const old = await myRoom(stake, pub);
  if (old !== null) { toast(`You already have room #${old}: reopening it`); ctx.roomId = old; return old; }
  const id = await P.createRoom(stake, pub);
  if (!pub) try { localStorage.setItem(privKey(stake), String(id)); } catch { /* storage blocked */ }
  return id;
}

const DLG_TITLE: Record<string, string> = { stake: "Stake room", quick: "Quick Match · stake", private: "Private room" };
function openDialog(mode: string) {
  const d = document.getElementById(mode === "how" ? "pvHowDlg" : "pvStakeDlg") as HTMLDialogElement | null; if (!d) return;
  if (mode !== "how") { d.dataset.mode = mode; $("#pvDlgTitle").textContent = DLG_TITLE[mode]; }
  d.onclick = (e) => { if (e.target === d) d.close(); };   // click on the dimmed backdrop
  d.showModal();
}

async function autoDeath() {
  S.busy = true;
  try { toast(lt("☠ You were killed — proving your death on-chain (auto-signed)…")); await chain.proveDeath(); }
  catch (e: any) { toast("✗ " + String(e.shortMessage || e.reason || e.message || e).slice(0, 90)); }
  S.busy = false; void refresh();
}

/** Someone started a decryption (checkpoint / tally / death proof): fetch the KMS signatures and submit them. */
async function finishPending(v: View) {
  const d = await publicDecryptPending();
  const a = d.abiEncodedClearValues, p = d.decryptionProof;
  if (v.pendingKind === PK.Checkpoint) await chain.tx("Submit proof", () => chain.actGame().submitCheckpoint(ctx.roomId, a, p));
  else if (v.pendingKind === PK.Tally) await chain.tx("Submit decryption proof", () => chain.actGame().finalizeTally(ctx.roomId, a, p));
  else if (v.pendingKind === PK.Death) await chain.tx("Submit death proof", () => chain.actGame().submitDeathProof(ctx.roomId, a, p));
}

/** Test/preview hook (tools/preview): lets a harness drive the screens with mock data, no wallet or chain. */
export const __preview = { S, render, home, showBoard, setRoom: (id: bigint) => { ctx.roomId = id; S.inRoom = true; } };

/** Room is Playing: leave the table screen and start the real-time 3D match (same island, same soldiers as solo). */
async function launchMatch(v: View) {
  clearInterval(S.timer); S.inRoom = false; stopLobbyLink();
  try { Object.assign(S.names, await N.namesOf(v.wallets)); } catch { /* no registry: callsigns */ }
  const names = v.wallets.slice(0, v.humanCount).map((w) => S.names[w.toLowerCase()] ?? "");
  await startPvpMatch({ roomId: ctx.roomId, slot: S.slot, humanCount: v.humanCount, names });
}
PVPH.reopen = () => { $("#pvp").style.display = "flex"; void enter(ctx.roomId); };
