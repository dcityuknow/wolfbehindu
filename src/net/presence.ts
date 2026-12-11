import { relayBase } from "./relay";

/**
 * Which waiting rooms have somebody in them right now? Asks the relay, which sees every `lobby-<roomId>` socket (see lobbyLink.ts):
 * the chain cannot know this, its player list never forgets someone who left.
 * null = unknown (no relay, old relay, relay just restarted): callers must then hide nothing.
 */
export async function roomsWithPeople(ids: bigint[]): Promise<Set<string> | null> {
  const r = relayBase(); if (r === "local") return null;
  try {
    const u = new URL(r, location.href); u.protocol = u.protocol === "wss:" ? "https:" : u.protocol === "ws:" ? "http:" : u.protocol;
    u.pathname = u.pathname.replace(/\/relay\/?$/, "") + "/lobbies";
    const out = new Set<string>();
    for (let i = 0; i < ids.length; i += 100) {
      u.search = "?ids=" + ids.slice(i, i + 100).join(",");
      const res = await fetch(u, { signal: AbortSignal.timeout(4000) }); if (!res.ok) return null;
      const { present } = await res.json(); if (!Array.isArray(present)) return null;
      for (const id of present) out.add(String(id));
    }
    return out;
  } catch { return null; }
}
