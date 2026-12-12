// Realtime relay for PvP matches (positions, shots, chat — NOTHING secret: roles, kills and votes stay on-chain / encrypted).
// It is a dumb broadcaster: every message a player sends to a room is forwarded to the OTHER players of that room.
//   • Embedded: `npm start` / `npm run dev` attach it to the Vite server at  ws://<host>:3000/relay  (see vite.config.ts) — nothing to run.
//   • Standalone (host it for friends who are not on your network):  node scripts/relay.mjs   (PORT=8787) and build the game with
//     VITE_RELAY_URL=wss://your-host/relay  (or open the game with ?relay=wss://your-host/relay).
import { WebSocketServer } from "ws";
import http from "http";
import { fileURLToPath } from "url";
import { namesHandler } from "./names.mjs";

const MAX_ROOM = 16;          // sockets per room (11 soldiers max + spare for reconnects)
const MAX_BYTES = 16 * 1024;  // one message
const RATE = 120;             // messages per second per socket (state ~15/s + bots ~10/s + events), excess is dropped
const rooms = new Map();      // roomKey -> Set<ws>

const started = Date.now(), emptied = new Map();   // lobby room key -> when its last player disconnected
const GONE_AFTER = 15_000;   // a reload / short network drop does not count as leaving

/** GET …/lobbies?ids=1,2,3 -> {"present":[…]}: which of these waiting rooms have somebody connected. Returns false if the request is for something else. */
export function lobbiesHandler(req, res) {
  let u; try { u = new URL(req.url, "http://x"); } catch { return false; }
  if (!u.pathname.endsWith("/lobbies")) return false;
  const now = Date.now(), here = (id) => rooms.has("lobby-" + id) || now - (emptied.get("lobby-" + id) ?? 0) < GONE_AFTER;
  // right after a restart nobody has reconnected yet: answer "unknown" so that no room gets hidden by mistake
  const present = now - started < GONE_AFTER ? null : (u.searchParams.get("ids") || "").split(",").filter((id) => /^\d{1,20}$/.test(id)).slice(0, 100).filter(here);
  res.writeHead(200, { "content-type": "application/json", "access-control-allow-origin": "*", "cache-control": "no-store" });
  res.end(JSON.stringify({ present }));
  return true;
}

/** Attach the relay to an existing http(s) server (Vite dev / preview, or the standalone server below). */
export function attachRelay(server, path = "/relay") {
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_BYTES, perMessageDeflate: false });   // no compression: it adds CPU + latency to ~200-byte packets
  server.on("upgrade", (req, socket, head) => {
    let u; try { u = new URL(req.url, "http://x"); } catch { return; }
    if (u.pathname !== path) return;   // not ours (Vite's own HMR socket keeps working)
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req, u));
  });
  wss.on("connection", (ws, _req, u) => {
    const room = (u.searchParams.get("room") || "").slice(0, 64), slot = Number(u.searchParams.get("slot"));
    if (!room || !Number.isInteger(slot) || slot < 0 || slot > 15) return ws.close(1008, "bad room/slot");
    let set = rooms.get(room); if (!set) rooms.set(room, (set = new Set()));
    if (set.size >= MAX_ROOM) return ws.close(1013, "room full");
    for (const o of set) if (o.slot === slot) { try { o.close(4000, "replaced"); } catch {} set.delete(o); }   // reconnect of the same slot replaces the old socket
    try { _req.socket.setNoDelay(true); } catch {}   // no Nagle: small packets leave immediately
    ws.slot = slot; ws.alive = true; ws.tokens = RATE; ws.stamp = Date.now();
    const peers = [...set].map((o) => o.slot);
    set.add(ws);
    const send = (s, m) => { if (s.readyState === 1) s.send(m); };
    // "latest wins" packets (pose / bot snapshot / horses / clock): a slow receiver must not queue stale ones — queued packets are what makes lag GROW over time
    const isStream = (t) => t.startsWith('{"t":"s"') || t.startsWith('{"t":"b"') || t.startsWith('{"t":"hz"') || t.startsWith('{"t":"tm"');
    send(ws, JSON.stringify({ t: "welcome", peers }));
    for (const o of set) if (o !== ws) send(o, JSON.stringify({ t: "+", s: slot }));
    ws.on("pong", () => { ws.alive = true; });
    ws.on("message", (data, isBinary) => {
      if (isBinary) return;
      const now = Date.now(); ws.tokens = Math.min(RATE, ws.tokens + ((now - ws.stamp) / 1000) * RATE); ws.stamp = now;
      if (ws.tokens < 1) return; ws.tokens--;
      const txt = data.toString();
      const stream = isStream(txt);
      for (const o of set) {
        if (o === ws || o.readyState !== 1) continue;
        if (stream && o.bufferedAmount > 32 * 1024) continue;                       // receiver is behind: skip this stale update, the next one replaces it
        if (o.bufferedAmount > 1024 * 1024) { try { o.terminate(); } catch {} continue; }   // hopeless connection: drop it, the client reconnects
        o.send(txt);
      }
    });
    ws.on("close", () => {
      if (!set.delete(ws)) return;   // already replaced by a reconnect
      for (const o of set) send(o, JSON.stringify({ t: "-", s: slot }));
      if (!set.size) { rooms.delete(room); if (room.startsWith("lobby-")) emptied.set(room, Date.now()); }
    });
    ws.on("error", () => {});
  });
  const iv = setInterval(() => { for (const set of rooms.values()) for (const ws of set) { if (!ws.alive) { try { ws.terminate(); } catch {} continue; } ws.alive = false; try { ws.ping(); } catch {} } }, 20000);
  iv.unref?.();
  return wss;
}
export const relayStats = () => ({ rooms: rooms.size, sockets: [...rooms.values()].reduce((n, s) => n + s.size, 0) });

// Standalone:  node scripts/relay.mjs
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.env.PORT || 8787);
  const server = http.createServer((req, res) => { if (namesHandler(req, res) || lobbiesHandler(req, res)) return; res.writeHead(200, { "content-type": "text/plain" }); res.end("Z Delta-Wolfbehindu relay OK " + JSON.stringify(relayStats()) + "\n"); });
  attachRelay(server);
  server.listen(port, () => console.log(`✓ Z Delta-Wolfbehindu relay listening on ws://0.0.0.0:${port}/relay`));
}
