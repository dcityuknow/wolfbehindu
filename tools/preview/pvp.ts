// Visual harness for the PvP screens: renders each screen with mock data (no wallet, no chain). Open /tools/preview/pvp.html?s=lobby
import "../../src/styles.css";
import { __preview as pv } from "../../src/gameplay/pvp";
import { XS } from "../../src/gameplay/pvpExtras";
import { ctx } from "../../src/web3/context";

const q = new URLSearchParams(location.search);
const scene = q.get("s") ?? "home", n = Number(q.get("n") ?? 4), me = Number(q.get("me") ?? 1), role = q.get("role") === "spy" ? 1 : 0, stake = BigInt(q.get("stake") ?? "1000000");
const addr = (i: number) => "0x" + (i + 1).toString(16).repeat(40).slice(0, 40);
ctx.account = addr(me); ctx.roomId = 5n;
(ctx as any).game = { getOpenRooms: async () => ({ ids: [5n, 6n, 9n], stakes: [0n, 1000000n, 5000000n], counts: [1n, 4n, 6n] }) };
const now = Math.floor(Date.now() / 1e3);
const base = { host: addr(0), isSolo: false, phase: 0, winner: 0, pendingKind: 0, humanCount: n, totalSlots: n, round: 1, voteDeadline: now + 75, votesCast: 2,
  wallets: Array.from({ length: n }, (_, i) => addr(i)), ejected: Array.from({ length: n }, (_, i) => i === 3 && n > 3), stake, settled: false, winnersCount: 0, isPublic: q.get("pub") === "1", createdAt: now - 30 };
const S = pv.S as any; S.slot = me; S.role = role; S.myStatus = q.get("dead") ? 0 : 1; S.statuses = Array.from({ length: n }, (_, i) => (i === 2 ? 0 : 1));
pv.setRoom(5n); XS.bounty = { assigned: false, claimed: false };
const phase = { lobby: 0, play: 1, vote: 2, tally: 3, done: 4, cancel: 5 } as Record<string, number>;
S.v = { ...base, phase: phase[scene] ?? 0, winner: scene === "done" ? (q.get("w") === "spy" ? 2 : 1) : 0, settled: scene === "done" };
if (scene === "done") { S.winner = true; S.claimed = false; S.roles = q.get("roles") ? Array.from({ length: n }, (_, i) => (i === 2 ? 1 : 0)) : null; }
if (scene === "home") void pv.home(); else if (scene === "board") void pv.showBoard(); else pv.render();
(window as any).__ready = true;
