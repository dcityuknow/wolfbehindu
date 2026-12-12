import { openLink, type Link } from "./relay";
import { myLookData, setPeerLook } from "../profile/apply";

/**
 * Presence + outfits in the PvP WAITING ROOM.
 * The room's player list lives on-chain and the contract has no "leave" call, so a player who closes the tab (or presses
 * "Leave table") would stay in the list forever. Everybody in the waiting room therefore also keeps a tiny relay connection
 * (key `lobby-<roomId>`, separate from the match key) and we only show as "here" the slots that are connected right now.
 * Over the same link every player sends their equipped outfit, so each machine draws the OTHER players with THEIR skin.
 * Nothing secret travels here.
 */
let link: Link | null = null, key = "", mySlot = -1, onChange: () => void = () => {};
const here = new Set<number>();               // slots connected right now (not including me)
const firstSeen = new Map<number, number>();  // slot -> when the chain list first showed that wallet (grace period for "connecting…")
const GRACE = 15_000;

const sendLook = () => { try { link?.send({ t: "look", s: mySlot, l: myLookData() }); } catch { /* ignore */ } };

export function startLobbyLink(roomId: string, slot: number, change: () => void) {
  const k = "lobby-" + roomId;
  onChange = change;
  if (link && key === k && mySlot === slot) return;
  stopLobbyLink(); key = k; mySlot = slot;
  link = openLink(k, slot);
  link.onStatus = (s) => { if (s === "open") sendLook(); onChange(); };
  link.onPeer = (s, up) => { if (s === mySlot) return; if (up) { here.add(s); sendLook(); } else here.delete(s); onChange(); };
  link.onMsg = (m) => {
    if (m.t === "chat") { if (Number.isInteger(m.s) && m.s >= 0 && m.s <= 15 && m.s !== mySlot && typeof m.text === "string") onChat(m.s, m.text.slice(0, CHAT_MAX)); return; }
    if (m.t === "look" && typeof m.s === "number" && m.s !== mySlot) { const fresh = !here.has(m.s); here.add(m.s); const changed = setPeerLook(m.s, m.l); if (fresh || changed) onChange(); }
  };
}
export function stopLobbyLink() {
  try { link?.close(); } catch { /* ignore */ }
  link = null; key = ""; mySlot = -1; here.clear(); firstSeen.clear();
}
export const lobbyLinkOn = () => !!link;

/** Waiting-room chat: goes over the relay only (instant, nothing signed, not stored). */
export const CHAT_MAX = 120;
let onChat: (slot: number, text: string) => void = () => {};
export const setChatHandler = (f: (slot: number, text: string) => void) => { onChat = f; };
/** false = not connected, nothing was sent */
export function sendLobbyChat(text: string): boolean {
  if (!link || link.status !== "open") return false;
  link.send({ t: "chat", s: mySlot, text: text.slice(0, CHAT_MAX) }); return true;
}

/** Is this slot still in the waiting room?  true while we cannot know (no relay yet, or still inside the grace period). */
export function slotHere(slot: number): boolean {
  if (slot === mySlot || !link || link.status !== "open") return true;
  if (here.has(slot)) return true;
  const t0 = firstSeen.get(slot) ?? (firstSeen.set(slot, Date.now()), Date.now());
  return Date.now() - t0 < GRACE;
}
/** slots that were here but are not any more (for tests / logs) */
export const slotsHere = () => [...here];
