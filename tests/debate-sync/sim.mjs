// Two "machines" (separate module instances) share one virtual clock. Master decides, follower receives over a fake 80 ms network.
let vnow = 0, nid = 1, q = [];
const addT = (fn, ms, every) => { const id = nid++; q.push({ id, at: vnow + Math.max(0, ms || 0), fn, every }); return id; };
globalThis.window = globalThis; globalThis.innerWidth = 1000;
globalThis.setTimeout = (fn, ms) => addT(fn, ms); globalThis.setInterval = (fn, ms) => addT(fn, ms, ms);
globalThis.clearTimeout = globalThis.clearInterval = (id) => { q = q.filter((x) => x.id !== id); };
Object.defineProperty(globalThis, "performance", { value: { now: () => vnow }, configurable: true });
const flush = () => new Promise((r) => setImmediate(r));
async function advance(ms) {
  const end = vnow + ms;
  for (;;) {
    q.sort((a, b) => a.at - b.at || a.id - b.id);
    const nx = q[0]; if (!nx || nx.at > end) break;
    vnow = nx.at; if (nx.every) nx.at += nx.every; else q.shift();
    nx.fn(); await flush();
  }
  vnow = end; await flush();
}
const seeded = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

let fails = 0, scenes = 0, totalLines = 0;
for (let run = 1; run <= 24; run++) {
  q = []; vnow = 0; Math.random = seeded(1000 + run * 7919);
  const M = await import("./debate.bundle.mjs?m" + run), F = await import("./debate.bundle.mjs?f" + run);
  const logM = [], logF = [], wire = []; let sceneSeen = 0;
  const alive = () => [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], humans = new Set([0, 1]);
  const mk = (me, master, log, send) => ({ me, alive, left: () => 100 - vnow / 1000, log: (w, tx) => { if (vnow < 98_500) log.push(w + ":" + tx); }, human: (i) => humans.has(i),
    net: { master: () => master, send, round: () => 3 } });
  M.startDebate(mk(0, true, logM, (m) => { if (m.t === "dsc") sceneSeen++; wire.push(m); setTimeout(() => F.debateRemote({ ...m, s: 0 }), 80); }));
  setTimeout(() => F.startDebate(mk(1, false, logF, () => {})), 1500);   // the follower opens its meeting screen 1.5 s later
  await advance(99_000);
  M.stopDebate(); await advance(500); F.stopDebate();   // the master stops first; the last packets still in flight are delivered before the follower stops
  const same = logM.length === logF.length && logM.every((l, i) => l === logF[i]);
  scenes += sceneSeen; totalLines += logM.length;
  console.log(`run ${run}: master ${logM.length} lines, follower ${logF.length} lines, scene=${sceneSeen}, identical=${same}`);
  if (!same) { fails++; for (let i = 0; i < Math.max(logM.length, logF.length); i++) if (logM[i] !== logF[i]) { console.log("  first diff @", i, "\n   M:", logM[i], "\n   F:", logF[i]); break; } }
}
// negative control: a follower that decides for itself (no network) must DIFFER, proving the test can fail
{
  q = []; vnow = 0; const r = seeded(5);
  const A = await import("./debate.bundle.mjs?na"), B = await import("./debate.bundle.mjs?nb");
  const la = [], lb = []; const mk = (me, log) => ({ me, alive: () => [0,1,2,3,4,5,6,7,8,9,10], left: () => 100 - vnow / 1000, log: (w, t) => log.push(w + ":" + t), human: (i) => i === me });
  Math.random = seeded(11); A.startDebate(mk(0, la)); Math.random = seeded(12); B.startDebate(mk(1, lb));
  await advance(30_000); A.stopDebate(); B.stopDebate();
  console.log("negative control (old behaviour: both decide alone) identical =", la.length === lb.length && la.every((l, i) => l === lb[i]), `(${la.length} vs ${lb.length} lines)`);
}
console.log(fails ? `FAILED ${fails}` : `ALL OK — ${totalLines} lines compared, ${scenes} SHUT-UP scenes replayed`);
process.exit(fails ? 1 : 0);
