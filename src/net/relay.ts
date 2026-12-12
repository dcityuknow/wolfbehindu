/**
 * Realtime transport for PvP matches. The relay (scripts/relay.mjs) is a dumb broadcaster: whatever one player sends to a room is forwarded to the others.
 * It only ever carries NON-secret things (positions, shots, chat). Roles, secret kills, votes and the pot stay on-chain / encrypted.
 *
 * Address of the relay, in order:  ?relay=<ws(s)://host/path | local>  →  VITE_RELAY_URL  →  same host as the page, path /relay (embedded in `npm start`).
 * `?relay=local` uses a BroadcastChannel: two tabs of the SAME browser see each other (handy for testing without a server).
 */
export type Msg = Record<string, any> & { t: string };
export interface Link {
  send(m: Msg): void;
  close(): void;
  /** set by the caller */
  onMsg: (m: Msg) => void;
  /** a peer (player slot) joined / left the room */
  onPeer: (slot: number, up: boolean) => void;
  onStatus: (s: "connecting" | "open" | "closed") => void;
  status: "connecting" | "open" | "closed";
}

/** Realtime servers the player can pick in the PvP lobby. Set VITE_RELAY_URL_1 (or the older VITE_RELAY_URL) and VITE_RELAY_URL_2 at build time.
 *  The selector only appears when server 2 is configured; otherwise everything behaves as before. */
export type Srv = "1" | "2";
const envUrl = (k: string): string | undefined => ((import.meta as any).env?.[k] as string | undefined) || undefined;
const SERVER_URL: Record<Srv, string | undefined> = { "1": envUrl("VITE_RELAY_URL_1") || envUrl("VITE_RELAY_URL"), "2": envUrl("VITE_RELAY_URL_2") };
const SRV_KEY = "zdw.server";
let chosen: Srv | null = null;
export const serverChoiceEnabled = (): boolean => !!SERVER_URL["2"];
/** Order: ?srv=1|2 in the link (invites carry it) > last choice saved in this browser > server 1. */
export function currentServer(): Srv {
  if (!serverChoiceEnabled()) return "1";
  if (chosen) return chosen;
  let q: string | null = null;
  try { q = new URLSearchParams(location.search).get("srv"); } catch { /* ignore */ }
  if (q === "1" || q === "2") { setServer(q); return q; }
  try { chosen = localStorage.getItem(SRV_KEY) === "2" ? "2" : "1"; } catch { chosen = "1"; }
  return chosen;
}
export function setServer(s: Srv) { chosen = s; try { localStorage.setItem(SRV_KEY, s); } catch { /* storage blocked */ } }

export function relayBase(): string {
  try { const q = new URLSearchParams(location.search).get("relay"); if (q) return q; } catch { /* ignore */ }
  const env = SERVER_URL[currentServer()];
  if (env) return env;
  return (location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/relay";
}

export function openLink(room: string, slot: number): Link {
  const base = relayBase();
  return base === "local" ? localLink(room, slot) : wsLink(base, room, slot);
}

function wsLink(base: string, room: string, slot: number): Link {
  const link: Link = { send: () => {}, close: () => {}, onMsg: () => {}, onPeer: () => {}, onStatus: () => {}, status: "connecting" };
  let ws: WebSocket | null = null, closed = false, tries = 0, timer = 0;
  const set = (s: Link["status"]) => { link.status = s; link.onStatus(s); };
  const connect = () => {
    if (closed) return;
    set("connecting");
    const url = `${base}${base.includes("?") ? "&" : "?"}room=${encodeURIComponent(room)}&slot=${slot}`;
    try { ws = new WebSocket(url); } catch { retry(); return; }
    ws.onopen = () => { tries = 0; set("open"); };
    ws.onmessage = (ev) => {
      let m: Msg; try { m = JSON.parse(String(ev.data)); } catch { return; }
      if (m.t === "welcome") { for (const s of m.peers as number[]) link.onPeer(s, true); return; }
      if (m.t === "+") { link.onPeer(m.s, true); return; }
      if (m.t === "-") { link.onPeer(m.s, false); return; }
      link.onMsg(m);
    };
    ws.onclose = () => { ws = null; if (!closed) { set("closed"); retry(); } };
    ws.onerror = () => { try { ws?.close(); } catch { /* ignore */ } };
  };
  const retry = () => { if (closed) return; clearTimeout(timer); timer = window.setTimeout(connect, Math.min(5000, 800 * ++tries)); };
  link.send = (m) => { if (ws && ws.readyState === 1) { try { ws.send(JSON.stringify(m)); } catch { /* ignore */ } } };
  link.close = () => { closed = true; clearTimeout(timer); try { ws?.close(); } catch { /* ignore */ } set("closed"); };
  connect();
  return link;
}

function localLink(room: string, slot: number): Link {
  const bc = new BroadcastChannel("li-relay-" + room);
  const link: Link = { send: () => {}, close: () => {}, onMsg: () => {}, onPeer: () => {}, onStatus: () => {}, status: "open" };
  const known = new Set<number>();
  bc.onmessage = (ev) => {
    const d = ev.data as { f: number; m: Msg };
    if (!d || d.f === slot) return;
    if (d.m.t === "hi") { if (!known.has(d.f)) { known.add(d.f); link.onPeer(d.f, true); bc.postMessage({ f: slot, m: { t: "hi" } }); } return; }
    if (d.m.t === "bye") { known.delete(d.f); link.onPeer(d.f, false); return; }
    link.onMsg(d.m);
  };
  link.send = (m) => { try { bc.postMessage({ f: slot, m }); } catch { /* ignore */ } };
  link.close = () => { try { bc.postMessage({ f: slot, m: { t: "bye" } }); bc.close(); } catch { /* ignore */ } };
  setTimeout(() => { link.onStatus("open"); bc.postMessage({ f: slot, m: { t: "hi" } }); }, 0);
  addEventListener("pagehide", () => link.close());
  return link;
}
