import "../pvp.css";
import "../pvpLobby.css";
import { avatarOf } from "./avatars";
import { COLORS } from "../config";
import type { LookData } from "../profile/look";
import { serverChoiceEnabled, currentServer } from "../net/relay";

/**
 * Building blocks + inline-SVG illustrations for the PvP "encrypted table" screens (gameplay/pvp.ts).
 * Everything here is a pure string builder: no state, no chain access. Styling lives in src/pvp.css (scoped to #pvp).
 */
export const hex = (i: number) => "#" + COLORS[i % COLORS.length].toString(16).padStart(6, "0");

/* ───────────────────────────── characters ───────────────────────────── */
/** Blocky commando drawn in SVG (fallback when the 3D portrait can't be rendered, and used in the illustrations). */
export const soldierSvg = (c: string, dead = false): string => {
  const uni = dead ? "#6a6d78" : "#3f5a2e", helm = dead ? "#7c7f8a" : "#56703a", skin = dead ? "#b9b9c0" : "#f0c9a2";
  return `<svg viewBox="0 0 48 56" aria-hidden="true"><rect x="7" y="38" width="34" height="18" rx="3" fill="${uni}"/><rect x="7" y="38" width="6" height="18" rx="2" fill="${c}"/><rect x="35" y="38" width="6" height="18" rx="2" fill="${c}"/>
  <rect x="14" y="14" width="20" height="25" rx="2" fill="${skin}"/><rect x="11" y="5" width="26" height="13" rx="3" fill="${helm}"/><rect x="9" y="15" width="30" height="4" rx="1" fill="#445c2d"/><rect x="11" y="5" width="26" height="3" rx="1.5" fill="${c}"/>
  ${dead ? `<path d="M17 23l5 5m0-5l-5 5M26 23l5 5m0-5l-5 5" stroke="#222" stroke-width="2" stroke-linecap="round"/>` : `<rect x="18" y="24" width="4" height="4" fill="#1d1d1d"/><rect x="26" y="24" width="4" height="4" fill="#1d1d1d"/><rect x="20" y="32" width="8" height="2" fill="#a4663f"/>`}</svg>`;
};
export const spySvg = (): string =>
  `<svg viewBox="0 0 48 56" aria-hidden="true"><rect x="7" y="38" width="34" height="18" rx="3" fill="#1a1d2e"/><path d="M17 38l7 8 7-8z" fill="#eee"/><rect x="14" y="14" width="20" height="25" rx="2" fill="#e8bd96"/>
  <rect x="6" y="14" width="36" height="4" rx="1" fill="#101322"/><rect x="12" y="4" width="24" height="12" rx="3" fill="#161a2c"/><rect x="12" y="11" width="24" height="3" fill="#a3202a"/>
  <rect x="15" y="22" width="18" height="6" rx="1" fill="#080a12"/><rect x="21" y="22" width="2" height="6" fill="#e8bd96"/><rect x="21" y="32" width="8" height="2" fill="#8a4a30"/></svg>`;

/** Portrait of player i: the real voxel render when WebGL gives one, otherwise the SVG soldier. */
export function avatar(i: number, dead = false, cls = "pv-av", look?: LookData | null): string {
  const c = hex(i);
  let u = ""; try { u = avatarOf(i % 11, dead, look); } catch { /* no renderer (preview / headless) */ }
  return `<span class="${cls}${dead ? " dead" : ""}" style="--c:${c}">${u ? `<img src="${u}" alt="">` : soldierSvg(c, dead)}</span>`;
}

/* ───────────────────────────── icons (64×64, flat) ───────────────────────────── */
const I = {
  bolt: `<path d="M36 6L14 36h14l-4 22 24-32H34z" fill="#ffd24d" stroke="#ff9f1a" stroke-width="3" stroke-linejoin="round"/>`,
  coins: `<ellipse cx="24" cy="46" rx="16" ry="6" fill="#c98f1c"/><path d="M8 40v6c0 3 7 6 16 6s16-3 16-6v-6z" fill="#e8ae2c"/><ellipse cx="24" cy="40" rx="16" ry="6" fill="#ffd24d"/>
    <ellipse cx="40" cy="28" rx="14" ry="5" fill="#c98f1c"/><path d="M26 22v6c0 3 6 5 14 5s14-2 14-5v-6z" fill="#e8ae2c"/><ellipse cx="40" cy="22" rx="14" ry="5" fill="#ffd24d"/><path d="M40 18v8M37 20h5M36 24h5" stroke="#9a6200" stroke-width="2" stroke-linecap="round" fill="none"/>`,
  key: `<circle cx="22" cy="26" r="13" fill="none" stroke="#9fb0ff" stroke-width="7"/><circle cx="22" cy="26" r="4" fill="#9fb0ff"/><path d="M33 33l22 22M45 45l-6 6M52 52l-6 6" stroke="#9fb0ff" stroke-width="7" stroke-linecap="round"/>`,
  ticket: `<path d="M6 18h52v10a5 5 0 000 10v10H6V38a5 5 0 000-10z" fill="#6be39a"/><path d="M42 18v28" stroke="#0e2a1a" stroke-width="3" stroke-dasharray="4 4"/><path d="M16 32h16m-6-7l7 7-7 7" stroke="#0e2a1a" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  trophy: `<path d="M18 8h28v16a14 14 0 01-28 0z" fill="#ffd24d"/><path d="M18 14H8c0 10 4 16 12 17M46 14h10c0 10-4 16-12 17" fill="none" stroke="#ffd24d" stroke-width="5"/><rect x="28" y="38" width="8" height="10" fill="#e8ae2c"/><rect x="18" y="48" width="28" height="8" rx="2" fill="#c98f1c"/><path d="M26 14v10" stroke="#fff6" stroke-width="3" stroke-linecap="round"/>`,
  lock: `<rect x="12" y="28" width="40" height="30" rx="6" fill="#5666f0"/><path d="M20 28v-7a12 12 0 0124 0v7" fill="none" stroke="#9fb0ff" stroke-width="6"/><circle cx="32" cy="42" r="5" fill="#fff"/><rect x="30" y="44" width="4" height="8" rx="2" fill="#fff"/>`,
  wrench: `<path d="M44 6a14 14 0 00-12 19L8 49a6 6 0 009 9l24-24A14 14 0 0058 20l-9 9-9-4-4-9z" fill="#6be39a"/>`,
  dagger: `<path d="M52 6L28 30l6 6L58 12z" fill="#e8ecff"/><path d="M26 28l10 10-6 6-10-10z" fill="#ff6b6b"/><path d="M22 36L8 50l6 6 14-14z" fill="#8a4a30"/>`,
  ballot: `<rect x="8" y="26" width="48" height="30" rx="5" fill="#c77dff"/><rect x="18" y="26" width="28" height="6" fill="#7a3fb0"/><path d="M20 6h24v26H20z" fill="#fff"/><path d="M26 14h12M26 20h12" stroke="#c77dff" stroke-width="3" stroke-linecap="round"/><path d="M26 44l4 4 8-9" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  users: `<circle cx="22" cy="22" r="9" fill="#9fb0ff"/><path d="M6 54c0-12 7-18 16-18s16 6 16 18z" fill="#9fb0ff"/><circle cx="44" cy="26" r="7" fill="#5666f0"/><path d="M34 54c0-9 4-14 10-14s14 5 14 14z" fill="#5666f0"/>`,
  siren: `<path d="M14 50V32a18 18 0 0136 0v18z" fill="#ff6b6b"/><rect x="8" y="50" width="48" height="8" rx="3" fill="#8a1f1f"/><path d="M24 34a8 8 0 018-8" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M32 4v6M8 14l5 4M56 14l-5 4" stroke="#ff9f9f" stroke-width="4" stroke-linecap="round"/>`,
  flag: `<path d="M14 6v52" stroke="#e8ecff" stroke-width="5" stroke-linecap="round"/><path d="M18 8h34l-8 12 8 12H18z" fill="#5666f0"/>`,
  skull: `<path d="M32 6c-13 0-22 8-22 20 0 7 3 11 8 14v10h8v-5h12v5h8V40c5-3 8-7 8-14C54 14 45 6 32 6z" fill="#e8ecff"/><circle cx="23" cy="28" r="6" fill="#161a2c"/><circle cx="41" cy="28" r="6" fill="#161a2c"/><path d="M32 34l-3 6h6z" fill="#161a2c"/>`,
  scroll: `<path d="M14 8h32a6 6 0 016 6v36a6 6 0 01-6 6H18a6 6 0 01-6-6V14" fill="#f3e3b5"/><path d="M22 20h22M22 29h22M22 38h14" stroke="#9a7a3a" stroke-width="3" stroke-linecap="round"/><path d="M14 8a6 6 0 00-6 6v4h10v-4a6 6 0 00-4-6z" fill="#c9a85a"/>`,
  coin: `<circle cx="32" cy="32" r="24" fill="#ffd24d" stroke="#c98f1c" stroke-width="4"/><path d="M32 18v28M26 24h9a4 4 0 010 8h-8a4 4 0 000 8h10" stroke="#9a6200" stroke-width="4" fill="none" stroke-linecap="round"/>`,
  chat: `<path d="M8 12h48a4 4 0 014 4v26a4 4 0 01-4 4H30l-12 10V46H8a4 4 0 01-4-4V16a4 4 0 014-4z" fill="#6ab0ff"/><circle cx="20" cy="29" r="3.5" fill="#fff"/><circle cx="32" cy="29" r="3.5" fill="#fff"/><circle cx="44" cy="29" r="3.5" fill="#fff"/>`,
};
export type IconName = keyof typeof I;
/** Rounded tile with an icon, tinted by `tone` (a CSS colour). */
export const ico = (n: IconName, tone = "#5666f0", cls = ""): string =>
  `<span class="pv-ico ${cls}" style="--t:${tone}"><svg viewBox="0 0 64 64" aria-hidden="true">${I[n]}</svg></span>`;
export const iconSvg = (n: IconName): string => `<svg class="pv-i" viewBox="0 0 64 64" aria-hidden="true">${I[n]}</svg>`;

/* ───────────────────────────── big illustrations ───────────────────────────── */
const card = (x: number, y: number, r: number, gold = false) =>
  `<g transform="rotate(${r} ${x + 14} ${y + 19})"><rect x="${x}" y="${y}" width="28" height="38" rx="5" fill="${gold ? "#3a2f10" : "#1d2670"}" stroke="${gold ? "#ffd24d" : "#8fa0ff"}" stroke-width="2"/>
  <rect x="${x + 9}" y="${y + 17}" width="10" height="9" rx="2" fill="${gold ? "#ffd24d" : "#9fb0ff"}"/><path d="M${x + 11} ${y + 17}v-3a3 3 0 016 0v3" fill="none" stroke="${gold ? "#ffd24d" : "#9fb0ff"}" stroke-width="2"/></g>`;
const sold = (x: number, y: number, s: number, c: string) => `<svg x="${x}" y="${y}" width="${s}" height="${Math.round((s * 56) / 48)}" viewBox="0 0 48 56">${soldierSvg(c).replace(/^<svg[^>]*>|<\/svg>$/g, "")}</svg>`;

/** "Server 1 / Server 2" choice. Rooms live on the server they were opened on, so players must pick the same one (invite links carry it). */
const serverPicker = (): string => {
  if (!serverChoiceEnabled()) return "";
  const cur = currentServer();
  return `<div class="pl-srvrow"><label class="pl-lbl" for="pvServer">Server</label>
      <select id="pvServer" class="pl-srv" aria-label="Realtime server"><option value="1"${cur === "1" ? " selected" : ""}>Server 1</option><option value="2"${cur === "2" ? " selected" : ""}>Server 2</option></select>
      <span class="dim pl-hint">Friends must pick the same server to see each other.</span></div>`;
};

/** Whole PvP lobby screen: the room list is the main view; creating a room happens through small toolbar buttons.
 *  IDs and data-act values are what gameplay/pvp.ts listens for. */
export function lobbyHtml(staking: boolean): string {
  const tool = (act: string, cls: string, icon: IconName, label: string, tip: string) =>
    `<button class="pl-tb ${cls}" data-act="${act}" title="${tip}">${iconSvg(icon)}<span>${label}</span></button>`;
  return `<div class="pl-aurora" aria-hidden="true"><i></i><i></i><i></i></div>
  <div class="pv-top pl-bar"><button class="g" data-act="close">← Menu</button><h2 class="pl-title">PvP · Open rooms</h2><span class="sp"></span>
    <button class="g" data-act="dlg:how" title="How to play">❓</button><button class="g pl-board" data-act="board">🏆 Leaderboard</button></div>
  <section id="pvLobby" class="pv-card pl-main">
    ${serverPicker()}
    <div class="pl-tools"><span class="pl-lbl">Create</span>
      ${tool("create0:pub", "free", "users", "Free room", "Open a public room with no entry fee")}
      ${staking ? tool("dlg:stake", "stk", "coins", "Stake room (cUSDT)", "Open a public room with an entry stake") : ""}
      ${tool(staking ? "dlg:private" : "create0:priv", "prv", "lock", "Private room", "Not listed: friends join with the room ID")}
      <span class="pl-lbl">Quick</span>
      ${tool("quick0", "qk", "bolt", "Quick Match", "Join the fullest free lobby, or open a new one")}
      ${staking ? tool("dlg:quick", "qk", "bolt", "Quick Match · stake", "Join a lobby with your stake, or open a new one") : ""}
      <div class="pl-joinid"><input id="pvJoinId" type="number" min="1" placeholder="Room ID" aria-label="Room ID"><button class="g" data-act="join">Join ID ▶</button></div></div>
    <div class="pl-head">${ico("users", "#6be39a")}<div class="pv-ct"><h3><i class="pl-live"></i>Open lobbies <span id="pvCount" class="pv-count"></span></h3><p>Pick a room and press <b>Join</b></p></div></div>
    <input id="pvSearch" class="pv-search" type="search" placeholder="Search room number, wallet or player name…" aria-label="Search lobbies" autocomplete="off">
    <div class="pv-lhead" aria-hidden="true"><span>Room</span><span>Host wallet</span><span>Player</span><span>Seats</span><span>Entry</span><span></span></div>
    <div id="pvOpen" class="pv-rooms pv-scroll pv-long"><div class="pv-empty pl-radar">Scanning…</div></div>
    <button id="pvMore" class="g pv-more" data-act="moreRooms" hidden>Load older rooms</button>
    <div class="pl-name"><label for="pvName">${iconSvg("users")} Name</label>
      <input id="pvName" type="text" maxlength="16" placeholder="Unique name (3-16 characters)" autocomplete="off" spellcheck="false">
      <button class="g" data-act="savename">Save</button>
      <p id="pvNameMsg" class="dim pl-hint">Saved on-chain, tied to your game wallet and shown next to your rooms.</p></div></section>
  ${staking ? stakeDialog() : ""}
  <dialog id="pvHowDlg" class="pl-dlg wide"><button class="g pl-x" data-act="dlgclose" aria-label="Close">✕</button>${howItWorks()}</dialog>`;
}

/** One dialog for the three actions that need a stake; data-mode (stake | quick | private) picks which buttons show. */
const stakeDialog = (): string =>
  `<dialog id="pvStakeDlg" class="pl-dlg" data-mode="stake" aria-labelledby="pvDlgTitle"><button class="g pl-x" data-act="dlgclose" aria-label="Close">✕</button>
    <h3 id="pvDlgTitle"></h3>
    <button class="big pl-only private" data-act="create0:priv">${iconSvg("lock")} Free private room</button>
    <p class="pl-or pl-only private">or with a stake</p>
    <div class="pv-stakein"><input id="pvStake" type="number" min="0" step="any" value="1" aria-label="Entry stake in cUSDT"><span>cUSDT</span></div>
    <div class="pl-chips">${[1, 5, 10, 50, 100].map((n) => `<button class="pl-chip c${n}${n === 1 ? " on" : ""}" data-act="stake:${n}">${n}</button>`).join("")}</div>
    <div class="pl-vault" title="ERC-7984 encrypted transfers: nobody sees balances or the pot">${iconSvg("lock")}<b>Hidden pot</b><span>••••••</span></div>
    <div class="pv-bal"><button class="g" data-act="bal">👁 My balance</button><span id="pvBal" class="dim"></span></div>
    <button class="big go pl-only stake" data-act="create1:pub">Create room · <b data-stakelbl>1</b> cUSDT</button>
    <button class="big go pl-only quick" data-act="quick1">⚡ Quick Match · <b data-stakelbl>1</b> cUSDT</button>
    <button class="big go pl-only private" data-act="create1:priv">Private room · <b data-stakelbl>1</b> cUSDT</button>
    <p class="dim pl-hint">🔐 Staked rooms need a wallet approval</p></dialog>`;

/** Face-down / revealed role card. */
export const roleCard = (role: 0 | 1 | null): string => {
  if (role === null) return `<svg class="pv-rc" viewBox="0 0 160 212" role="img" aria-label="Encrypted role"><rect x="3" y="3" width="154" height="206" rx="16" fill="#141c52" stroke="#8fa0ff" stroke-width="3"/>
    <rect x="14" y="14" width="132" height="184" rx="10" fill="none" stroke="#5666f0" stroke-dasharray="6 6"/><g transform="translate(48 66) scale(1.0)"><svg width="64" height="64" viewBox="0 0 64 64">${I.lock}</svg></g>
    <text x="80" y="160" text-anchor="middle" font-size="14" font-weight="800" fill="#9fb0ff" font-family="system-ui" letter-spacing="2">ENCRYPTED</text><text x="80" y="180" text-anchor="middle" font-size="11" fill="#7c89d6" font-family="system-ui">decrypting…</text></svg>`;
  const spy = role === 1, c = spy ? "#ff6b6b" : "#6be39a", bg = spy ? "#2a1017" : "#10281c";
  return `<svg class="pv-rc" viewBox="0 0 160 212" role="img" aria-label="${spy ? "Spy" : "Commando"}"><rect x="3" y="3" width="154" height="206" rx="16" fill="${bg}" stroke="${c}" stroke-width="3"/>
    <rect x="14" y="14" width="132" height="130" rx="10" fill="${spy ? "#3a1620" : "#173a28"}"/><circle cx="80" cy="82" r="48" fill="${c}" fill-opacity=".12"/>
    <svg x="36" y="26" width="88" height="102" viewBox="0 0 48 56">${(spy ? spySvg() : soldierSvg("#6be39a")).replace(/^<svg[^>]*>|<\/svg>$/g, "")}</svg>
    <text x="80" y="170" text-anchor="middle" font-size="19" font-weight="900" fill="${c}" font-family="system-ui" letter-spacing="2">${spy ? "SPY" : "COMMANDO"}</text>
    <text x="80" y="191" text-anchor="middle" font-size="10.5" fill="${c}" fill-opacity=".75" font-family="system-ui">${spy ? "kill · deceive · survive" : "finish tasks · find the spy"}</text></svg>`;
};

/** "How it works" step art (120×80). */
export const stepArt = (n: 1 | 2 | 3 | 4): string => {
  const s = (inner: string) => `<svg class="pv-step-art" viewBox="0 0 120 80" aria-hidden="true">${inner}</svg>`;
  if (n === 1) return s(`${sold(8, 22, 34, "#ff4d4d")}${sold(43, 12, 34, "#4da6ff")}${sold(78, 22, 34, "#4dff88")}<circle cx="60" cy="68" r="9" fill="#5666f0"/><path d="M60 63v10M55 68h10" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`);
  if (n === 2) return s(`${card(10, 14, -10)}${card(46, 10, 0, true)}${card(82, 14, 10)}<text x="60" y="73" text-anchor="middle" font-size="9" fill="#9fb0ff" font-family="ui-monospace,monospace">FHE · hidden</text>`);
  if (n === 3) return s(`<rect x="12" y="52" width="96" height="10" rx="5" fill="#1a2252"/><rect x="12" y="52" width="58" height="10" rx="5" fill="#6be39a"/><svg x="10" y="6" width="40" height="40" viewBox="0 0 64 64">${I.wrench}</svg><svg x="70" y="6" width="40" height="40" viewBox="0 0 64 64">${I.dagger}</svg>`);
  return s(`<svg x="8" y="8" width="52" height="52" viewBox="0 0 64 64">${I.ballot}</svg><svg x="64" y="14" width="46" height="46" viewBox="0 0 64 64">${I.trophy}</svg>`);
};

/* ───────────────────────────── layout pieces ───────────────────────────── */
export const chip = (txt: string, tone = "") => `<span class="pv-chip ${tone}">${txt}</span>`;
export const cardHead = (icon: string, title: string, sub = "", right = "") =>
  `<div class="pv-ch">${icon}<div class="pv-ct"><h3>${title}</h3>${sub ? `<p>${sub}</p>` : ""}</div>${right ? `<div class="pv-cr">${right}</div>` : ""}</div>`;
export const stepBadge = (n: number) => `<span class="pv-n">${n}</span>`;

/** Lobby → Playing → Vote → Result progress strip. phase = contract phase (0 lobby … 4 finished, 5 cancelled). */
export function stepper(phase: number): string {
  const cur = phase === 0 ? 0 : phase === 1 ? 1 : phase === 2 || phase === 3 ? 2 : 3;
  const st = [["Lobby", "users"], ["Mission", "wrench"], ["Vote", "ballot"], ["Result", "trophy"]] as const;
  return `<ol class="pv-steps">${st.map(([l, ic], i) => `<li class="${i < cur ? "done" : i === cur ? "now" : ""}"><span><svg viewBox="0 0 64 64" aria-hidden="true">${I[ic as IconName]}</svg></span><b>${l}</b></li>`).join("")}</ol>`;
}

/** Task progress pips (n of total). */
export const pips = (n: number, total: number) => `<div class="pv-pips" aria-label="${n} of ${total} tasks">${Array.from({ length: total }, (_, i) => `<i class="${i < n ? "on" : ""}"></i>`).join("")}</div>`;

/** Slots-filled dots for a lobby row (max 7). */
export const dots = (n: number, max = 7) => `<span class="pv-dots" title="${n}/${max} players">${Array.from({ length: max }, (_, i) => `<i class="${i < n ? "on" : ""}"></i>`).join("")}</span>`;

export const HOW: { n: 1 | 2 | 3 | 4; t: string; d: string }[] = [
  { n: 1, t: "Gather", d: "2 to 11 real players join a room by Quick Match, link or ID." },
  { n: 2, t: "Secret roles", d: "The Zama coprocessor deals one spy. Only its owner can decrypt it." },
  { n: 3, t: "Tasks & kills", d: "Everyone sends the same encrypted actions, so a kill never exposes the killer." },
  { n: 4, t: "Vote & payout", d: "Votes are counted under FHE. The winning side shares the encrypted pot." },
];
export const howItWorks = (): string =>
  `<section class="pv-card pv-how"><h3 class="pv-sec">How to play</h3><div class="pv-howg">${HOW.map((h) => `<div class="pv-hs" title="${h.d}">${h.n === 1 ? `<span class="pl-trio">${[5, 6, 7].map((i) => avatar(i, false, "pl-av")).join("")}</span>` : stepArt(h.n)}<b><i>${h.n}</i>${h.t}</b></div>`).join("")}</div></section>`;
