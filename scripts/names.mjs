// Player-name registry: one UNIQUE name per game-wallet address, proven by a wallet signature.
//   GET  /names?addrs=0xabc,0xdef   -> { "0xabc": "Alice" }            (only addresses that have a name)
//   GET  /names?name=Alice          -> { available: boolean, owner?: "0x…" }   (?addr=0x… = "available for me")
//   POST /names {address,name,ts,sig} -> { ok: true, name } | { ok: false, error }
// The signature covers `msg(name, ts)`, so nobody can claim a name for a wallet they do not control.
// It is attached to the same server as the relay (vite.config.ts) or runs inside `node scripts/relay.mjs`.
// Data lives in data/names.json (override with NAMES_FILE). Nothing secret is stored: names are public by design.
import fs from "fs";
import path from "path";
import { verifyMessage, getAddress } from "ethers";

const FILE = process.env.NAMES_FILE || path.join(process.cwd(), "data", "names.json");
const TS_WINDOW = 10 * 60 * 1000;   // a signed claim is only valid for 10 minutes
const RESERVED = new Set(["admin", "host", "system", "zdelta", "zama", "guest", "player", "moderator"]);

export const NAME_RE = /^[\p{L}\p{N}][\p{L}\p{N}_.\- ]{1,14}[\p{L}\p{N}]$/u;   // 3-16 chars, letters/digits/_ . - and single spaces inside
export const claimMessage = (name, ts) => `Lost Island: set my player name to "${name}"\nts:${ts}`;
export const cleanName = (s) => String(s ?? "").normalize("NFC").trim().replace(/\s+/g, " ");
/** Key used for the uniqueness check: case, accents and spaces/punctuation do not make a name "different" (Bob == bob == B.o.b). */
export const nameKey = (s) => cleanName(s).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/[\s_.\-]+/g, "");

let byAddr = new Map(), byKey = new Map();   // addr(lowercase) -> name ; nameKey -> addr
try {
  const j = JSON.parse(fs.readFileSync(FILE, "utf8"));
  for (const [a, n] of Object.entries(j)) { byAddr.set(a.toLowerCase(), n); byKey.set(nameKey(n), a.toLowerCase()); }
} catch { /* first run: no file yet */ }

function save() {
  try {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    const tmp = FILE + ".tmp"; fs.writeFileSync(tmp, JSON.stringify(Object.fromEntries(byAddr), null, 1)); fs.renameSync(tmp, FILE);
  } catch (e) { console.error("names: could not save", e.message); }
}

const hits = new Map();   // ip -> { n, t } : crude rate limit for writes
const limited = (ip) => { const now = Date.now(), h = hits.get(ip); if (!h || now - h.t > 60_000) { hits.set(ip, { n: 1, t: now }); return false; } return ++h.n > 12; };

/** Validates and stores a claim. Pure (no http) so tests can call it. */
export function claim({ address, name, ts, sig }) {
  let addr; try { addr = getAddress(String(address)).toLowerCase(); } catch { return { ok: false, error: "Bad address" }; }
  name = cleanName(name);
  if (!NAME_RE.test(name)) return { ok: false, error: "Name must be 3-16 characters: letters, digits, space, _ . -" };
  if (/^0x[0-9a-f]{4,}/i.test(name)) return { ok: false, error: "A name cannot look like a wallet address" };
  const key = nameKey(name);
  if (key.length < 3 || RESERVED.has(key)) return { ok: false, error: "That name is reserved" };
  const t = Number(ts); if (!Number.isFinite(t) || Math.abs(Date.now() - t) > TS_WINDOW) return { ok: false, error: "Signature expired, try again" };
  let who; try { who = verifyMessage(claimMessage(name, t), String(sig)).toLowerCase(); } catch { return { ok: false, error: "Bad signature" }; }
  if (who !== addr) return { ok: false, error: "Signature does not match the wallet" };
  const owner = byKey.get(key);
  if (owner && owner !== addr) return { ok: false, error: "That name is already taken" };
  const old = byAddr.get(addr); if (old) byKey.delete(nameKey(old));   // renaming frees the previous name
  byAddr.set(addr, name); byKey.set(key, addr); save();
  return { ok: true, name };
}

const json = (res, code, o) => { res.writeHead(code, { "content-type": "application/json", "access-control-allow-origin": "*", "cache-control": "no-store" }); res.end(JSON.stringify(o)); };

/** (req,res,next?) handler for the path /names. Returns true when it handled the request. */
export function namesHandler(req, res) {
  let u; try { u = new URL(req.url, "http://x"); } catch { return false; }
  if (u.pathname !== "/names" && u.pathname !== "/names/") return false;
  if (req.method === "OPTIONS") { res.writeHead(204, { "access-control-allow-origin": "*", "access-control-allow-methods": "GET,POST,OPTIONS", "access-control-allow-headers": "content-type" }); res.end(); return true; }
  if (req.method === "GET") {
    const addrs = u.searchParams.get("addrs"), name = u.searchParams.get("name");
    if (addrs) {
      const out = {}; for (const a of addrs.split(",").slice(0, 100)) { const n = byAddr.get(a.trim().toLowerCase()); if (n) out[a.trim().toLowerCase()] = n; }
      json(res, 200, out); return true;
    }
    if (name !== null) {
      const n = cleanName(name), owner = byKey.get(nameKey(n)), me = (u.searchParams.get("addr") || "").toLowerCase();
      json(res, 200, { valid: NAME_RE.test(n) && nameKey(n).length >= 3 && !RESERVED.has(nameKey(n)), available: !owner || owner === me, owner: owner ?? null }); return true;
    }
    json(res, 400, { error: "addrs or name required" }); return true;
  }
  if (req.method === "POST") {
    const ip = req.socket?.remoteAddress || "?";
    if (limited(ip)) { json(res, 429, { ok: false, error: "Too many attempts, wait a minute" }); return true; }
    let body = "";
    req.on("data", (c) => { body += c; if (body.length > 2048) req.destroy(); });
    req.on("end", () => { let j; try { j = JSON.parse(body); } catch { return json(res, 400, { ok: false, error: "Bad JSON" }); } const r = claim(j); json(res, r.ok ? 200 : 400, r); });
    return true;
  }
  json(res, 405, { error: "Method not allowed" }); return true;
}
