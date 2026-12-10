import { relayBase } from "./relay";
import { ctx } from "../web3/context";
import { rename } from "../profile/store";
import { hasModule, modC } from "../web3/modules";
import { tx } from "../web3/chain";

/**
 * Player names: ONE unique name per game-wallet address (the same address that shows up as a room's host / a player's wallet).
 *
 *  • ON-CHAIN (default): the PlayerNames contract (contracts/modules/PlayerNames.sol). The game wallet signs `setName` itself (no popup), so
 *    nobody can take a name for a wallet they do not control, and every browser reads the SAME names straight from the chain: no server needed.
 *    Deploy it with `npm run deploy:names` (or a normal `npm run deploy`).
 *  • Fallback while the contract is not deployed yet: the old relay-server registry (scripts/names.mjs), or this browser's localStorage with `?relay=local`.
 */
export const NAME_RE = /^[\p{L}\p{N}][\p{L}\p{N}_.\- ]{1,14}[\p{L}\p{N}]$/u;
export const cleanName = (s: string) => s.normalize("NFC").trim().replace(/\s+/g, " ");
export const claimMessage = (name: string, ts: number) => `Lost Island: set my player name to "${name}"\nts:${ts}`;
/** accents / case / separators do not make a name "different" (Bob == bob == B.o.b, Đạt == Dat) */
const key = (s: string) => cleanName(s).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/[\s_.\-]+/g, "");
const BAD_FORMAT = "3-16 characters: letters, digits, space, _ . -";

export const onChain = () => hasModule("names");
const reg = () => modC("names");
const reason = (e: any) => String(e?.reason || e?.shortMessage || e?.revert?.args?.[0] || e?.message || e).replace(/^execution reverted:?\s*/i, "").slice(0, 140);

/* ── legacy server registry (only used while the contract is missing) ── */
function base(): string | null {
  const r = relayBase(); if (r === "local") return null;
  try { const u = new URL(r, location.href); u.protocol = u.protocol === "wss:" ? "https:" : u.protocol === "ws:" ? "http:" : u.protocol; u.pathname = u.pathname.replace(/\/relay\/?$/, "") + "/names"; u.search = ""; return u.toString(); } catch { return null; }
}
const LS = "li_names_local";
const localAll = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(LS) || "{}"); } catch { return {}; } };

const cache = new Map<string, { n: string | null; t: number }>();   // addr(lowercase) -> name | null (known to have none); re-read after 60 s so renames show up
const TTL = 60_000;
export const forgetNames = () => cache.clear();

/** Names of these addresses (addresses without a name are simply missing from the result). Cached; unknown ones are fetched in ONE call. */
export async function namesOf(addrs: string[]): Promise<Record<string, string>> {
  const want = [...new Set(addrs.map((a) => a.toLowerCase()))], need = want.filter((a) => !cache.has(a) || Date.now() - cache.get(a)!.t > TTL);
  if (need.length) {
    const got: Record<string, string> = {};
    try {
      if (onChain()) {
        for (let i = 0; i < need.length; i += 100) {
          const part = need.slice(i, i + 100), res: string[] = await reg().namesOf(part);
          part.forEach((a, k) => { if (res[k]) got[a] = res[k]; });
        }
      } else {
        const b = base();
        if (!b) Object.assign(got, localAll());
        else for (let i = 0; i < need.length; i += 50) { const r = await fetch(`${b}?addrs=${need.slice(i, i + 50).join(",")}`); if (r.ok) Object.assign(got, await r.json()); }
      }
      for (const a of need) cache.set(a, { n: got[a] ?? null, t: Date.now() });
    } catch { /* registry unreachable: show addresses only, try again at the next refresh */ }
  }
  const out: Record<string, string> = {}; for (const a of want) { const n = cache.get(a)?.n; if (n) out[a] = n; }
  return out;
}
export const myName = async (): Promise<string> => (await namesOf([ctx.account]))[ctx.account.toLowerCase()] ?? "";

/** Is `name` valid and free (or already mine)? */
export async function checkName(name: string): Promise<{ ok: boolean; msg: string }> {
  const n = cleanName(name);
  if (!NAME_RE.test(n) || key(n).length < 3) return { ok: false, msg: BAD_FORMAT };
  const me = ctx.account.toLowerCase();
  if (onChain()) {
    try { const [valid, free] = await reg().check(n, ctx.account); return !valid ? { ok: false, msg: "That name is reserved or not allowed" } : free ? { ok: true, msg: "Available" } : { ok: false, msg: "Already taken" }; }
    catch { return { ok: false, msg: "Could not read the name registry" }; }
  }
  const b = base();
  if (!b) { const t = Object.entries(localAll()).find(([a, v]) => key(v) === key(n) && a !== me); return t ? { ok: false, msg: "Already taken" } : { ok: true, msg: "Available" }; }
  try {
    const j = await (await fetch(`${b}?name=${encodeURIComponent(n)}&addr=${me}`)).json();
    return !j.valid ? { ok: false, msg: "That name is reserved" } : j.available ? { ok: true, msg: "Available" } : { ok: false, msg: "Already taken" };
  } catch { return { ok: false, msg: "Name server unreachable" }; }
}

/** Claims `name` for the current game wallet. On-chain: one transaction signed by the game wallet (no popup). Throws with a readable message on failure. */
export async function saveName(name: string): Promise<string> {
  const n = cleanName(name), me = ctx.account.toLowerCase();
  const c = await checkName(n); if (!c.ok) throw new Error(c.msg);
  if (onChain()) {
    try { await tx("Save player name (on-chain)", () => reg().setName(n)); }
    catch (e: any) { throw new Error(reason(e)); }
  } else {
    const b = base();
    if (!b) { const all = localAll(); all[me] = n; localStorage.setItem(LS, JSON.stringify(all)); }
    else {
      const ts = Date.now(), sig = await ctx.signer.signMessage(claimMessage(n, ts));
      const r = await fetch(b, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address: me, name: n, ts, sig }) });
      const j = await r.json().catch(() => ({ ok: false, error: "Bad server reply" })); if (!j.ok) throw new Error(j.error || "Could not save the name");
    }
  }
  cache.set(me, { n, t: Date.now() }); rename(n);   // also becomes the profile name shown elsewhere in the game
  return n;
}
