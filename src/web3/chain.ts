import { passkeyMode } from "../sponsored/wallet";
import { NET, isMaster } from "../net/state";
import { ctx } from "./context";
import { lt } from "../i18n/logs";
import { Contract } from "ethers";
import { emit, txUrl, shortHash } from "./events";
import { encrypt8, encryptMany, userDecrypt, publicDecryptPending, publicDecryptValues, errDetail } from "./fhe";
import { toast, sleep } from "../ui/dom";
import { ownLogs } from "../sponsored/wallet";
import { fillNonce, gasLog, provider as rpc } from "./gamewallet";
import { NAMES } from "../config";
import { showCrypt, wantsFx } from "../ui/cryptFx";
import { NO_TARGET } from "../config";

gasLog.fn = (m) => toast(m);
let queue: Promise<unknown> = Promise.resolve();
/** Nhãn giao dịch → bước (để màn cuối game giải thích từng giao dịch bằng ngôn ngữ người chơi). */
const STEP: Record<string, string> = { "Prove your death (FHE)": "req", "Submit death proof": "submit", "Unlock roles (FHE public decrypt)": "reveal", "Record your death on-chain": "exec" };
/* ── Solo bị giết: bỏ mọi lệnh gameplay CHƯA GỬI của ván này, giao dịch chứng minh cái chết / mở vai được chen hàng. ── */
let deadRoom: unknown = null;
export const haltForDeath = () => { deadRoom = ctx.roomId; };
const halted = () => deadRoom !== null && ctx.roomId === deadRoom;
class Halted extends Error { constructor() { super("halted: player is dead"); } }
/** Gọi ngay trước khi gửi một lệnh gameplay. */
const live = <T,>(send: () => T): T => { if (halted()) throw new Halted(); return send(); };
/** Lần gửi (chưa tính chờ đóng khối) gần nhất: lệnh chen hàng chỉ đợi nó để khỏi đụng nonce. */
let sending: Promise<unknown> = Promise.resolve();
/** Every transaction goes through a sequential queue (avoids nonce clashes) + toast. */
/** ownWallet: lệnh ký bằng ví KHÁC ví đang xếp hàng (nonce riêng) → gửi ngay, không đợi. */
export function tx(label: string, fn: () => Promise<any>, ownWallet = false): Promise<any> {
  const urgent = ownWallet || (halted() && !!(STEP[label.replace(" (retry)", "")] || label === "Submit proof"));
  const turn = ownWallet ? Promise.resolve() : urgent ? Promise.race([sending, sleep(4000)]) : queue;   // chen hàng: không chờ các giao dịch trước được đóng khối
  const p = turn.then(async () => {
    const retry = label.endsWith(" (retry)"), base = retry ? label.slice(0, -8) : label;   // nhãn gốc (tiếng Anh) dùng làm khoá; L = nhãn hiển thị theo ngôn ngữ đang chọn
    const L = retry ? lt("{0} (retry)", lt(base)) : lt(label);
    toast(L + "…"); const step = STEP[base]; if (step) emit({ kind: "tx", step, phase: "go" });
    const fx = wantsFx(base) ? showCrypt(L) : null;   // cyberpunk "FHE at work" overlay for the heavy steps
    try { const sent = Promise.resolve(fn()); if (!ownWallet) sending = sent.catch(() => {}); const r = await Promise.race([(await sent).wait(), new Promise<never>((_, rej) => setTimeout(() => rej(new Error(lt("Transaction is stuck (not mined after 3 min). Reload the page: the game wallet will clear it automatically."))), 180_000))]); toast("✓ " + L, r?.hash ? { text: shortHash(String(r.hash)), href: txUrl(String(r.hash)) } : undefined); if (step) emit({ kind: "tx", step, phase: "ok", hash: String(r?.hash ?? "") }); return r; }
    catch (e: any) { if (e instanceof Halted) throw e;   // bỏ có chủ ý: không báo lỗi
      const d = errDetail(e) || String(e?.shortMessage || e?.reason || e?.message || e); toast("✗ " + L + ": " + d); emit({ kind: "tx", step: step ?? "", phase: "fail", msg: "✗ " + L + ": " + d }); console.error("[tx] " + label, e); throw e; }
    finally { fx?.(); }
  });
  queue = urgent ? Promise.allSettled([queue, p]) : p.catch(() => {});
  return p;
}
/** Như tx() nhưng KHÔNG chờ giao dịch được đóng khối: chỉ xếp hàng bước GỬI (tuần tự → nonce không đụng nhau, mất ~1–2 giây),
 *  rồi trả về hàm confirm() để chờ xác nhận ở nền. Nhờ vậy bid nhiều món liên tiếp không phải đợi nhau ~12 giây mỗi lần. */
export function txSend(label: string, fn: () => Promise<any>, detail = ""): Promise<() => Promise<any>> {
  const L = lt(label) + (detail ? " · " + detail : "");   // detail: tên món + số tiền, để dòng log biết đang nói món nào
  const p = queue.then(async () => {
    toast(L + "…");
    const resp = await fn();
    try { for (let i = 0; i < 8; i++) { if (Number(await rpc.getTransactionCount(String(resp.from), "pending")) > Number(resp.nonce)) break; await new Promise((r) => setTimeout(r, 400)); } } catch { /* bỏ qua */ }   // đợi nút RPC thấy giao dịch rồi mới nhả hàng → giao dịch kế dùng đúng nonce
    return resp;
  });
  queue = p.catch(() => {});
  return p.then((resp) => async () => {
    try {
      const r = await Promise.race([resp.wait(), new Promise<never>((_, rej) => setTimeout(() => rej(new Error(lt("Transaction is stuck (not mined after 3 min). Reload the page: the game wallet will clear it automatically."))), 180_000))]);
      toast("✓ " + L, r?.hash ? { text: shortHash(String(r.hash)), href: txUrl(String(r.hash)) } : undefined); return r;
    } catch (e: any) { const d = errDetail(e) || String(e?.shortMessage || e?.reason || e?.message || e); toast("✗ " + L + ": " + d); throw e; }
  }, (e: any) => { const d = errDetail(e) || String(e?.shortMessage || e?.reason || e?.message || e); toast("✗ " + L + ": " + d); throw e; });
}
export const parseEvents = (r: any) => (ownLogs.get(r.hash) ?? r.logs).map((l: any) => { try { return ctx.game.interface.parseLog(l); } catch { return null; } }).filter(Boolean);

/** Contract used for the technical, role-free calls: the session wallet if set up (no popups), otherwise the player wallet. */
const op = () => ctx.opGame ?? ctx.game;
/** Contract used for the player's OWN gameplay actions (secret kill, task, vote). PvP with a registered session wallet: it plays for the player,
 *  so nothing pops up mid-game. Otherwise (solo, or no session wallet) the player's wallet signs, as before. */
export const actGame = () => (ctx.pvpKey && ctx.opGame ? ctx.opGame : ctx.game);
const actAddr = () => (ctx.pvpKey && ctx.opGame ? String(ctx.opGame.runner.address) : ctx.account);

/** Whole solo setup in ONE transaction: room + operator + bots + encrypted roles + start. */
/** FHE gas is not constant (random role shuffle): the wallet's estimate is sometimes too low and the tx reverts with no reason (out of gas).
 *  So we send an explicit, generous gas limit (only the gas actually used is charged) and retry once on a silent revert. */
const FHE_GAS = 15_000_000n;
async function withRetry<T>(label: string, fn: () => Promise<any>): Promise<any> {
  try { return await tx(label, fn); }
  catch (e: any) {
    if (e?.code !== "CALL_EXCEPTION") throw e;   // user rejected / network error: do not retry
    toast(lt("↻ {0} reverted (likely gas) — retrying once…", lt(label)));
    return tx(label + " (retry)", fn);
  }
}
export async function createSoloGame(operator: string) {
  const r = await withRetry("Create game & deal roles (FHE)", () => ctx.game.createSoloGame(operator, { gasLimit: FHE_GAS }));
  ctx.roomId = parseEvents(r).find((e: any) => e.name === "RoomCreated").args.roomId;
}
export const startGame = () => withRetry("Assign roles (FHE)", () => ctx.game.startGame(ctx.roomId, { gasLimit: FHE_GAS }));
export async function fetchMyRole(): Promise<0 | 1> {
  const h = await ctx.game.getRoleHandle(ctx.roomId, ctx.account);
  return Number((await userDecrypt([h]))[h]) as 0 | 1;
}
export async function fetchStatuses(slots: number[]): Promise<number[]> {
  const hs: string[] = await Promise.all(slots.map((i) => ctx.game.getStatusHandle(ctx.roomId, i)));
  const r = await userDecrypt(hs);
  return hs.map((h) => Number(r[h]));
}
/** Chạy lượt Bot theo lô (contract giới hạn BOTS_PER_TX Bot/tx để không vượt ngân sách FHE). Tuần tự hoá để không gọi trùng. */
let botLock: Promise<unknown> = Promise.resolve();
/** PvP: người chơi KHÔNG phải master tạm thời đóng vai master (mở họp / kiểm phiếu / chạy bot) khi master im lặng (ví kẹt, treo máy…). Hợp đồng cho phép bất kỳ thành viên nào gọi các hàm này. */
let backup = false;
export async function asBackupMaster<T>(fn: () => Promise<T>): Promise<T> { backup = true; try { return await fn(); } finally { backup = false; } }
const drives = () => !NET.on || isMaster() || backup;
const serial = <T,>(f: () => Promise<T>): Promise<T> => (botLock = botLock.then(f, f)) as Promise<T>;
/** The soldiers are NOT wallets: they are slots the contract plays itself (BOTS_PER_TX per tx, to stay inside the FHE budget), so there is nothing
 *  to "sign per bot". What made it slow was waiting for each batch to be mined (~1 block each). Now ALL the batches needed are sent back-to-back
 *  from the session wallet (consecutive nonces, mined in order, often the same block) and awaited together. */
async function sendBatches(n: number, label: (left: number) => string, send: () => Promise<any>) {
  const per = Math.max(1, Number(await ctx.game.BOTS_PER_TX().catch(() => 3)));
  const batches = Math.min(8, Math.ceil(n / per));
  await tx(label(n), async () => {
    const sent: any[] = [];
    for (let b = 0; b < batches; b++) sent.push(await live(send));          // broadcast only; the nonce goes up by one each time
    return { wait: async () => { const rs = await Promise.all(sent.map((t) => t.wait())); return rs[rs.length - 1]; } };
  });
}
export const botsCatchUp = () => serial(async () => {
  if (!drives()) return;   // PvP: only the bot master drives the on-chain bot turns
  for (let k = 0; k < 3 && !halted(); k++) {   // normally one round is enough; the loop re-checks in case a batch was skipped
    const n = Number(await ctx.game.pendingBotTurns(ctx.roomId)); if (!n) return;
    await sendBatches(n, (left) => lt("🪖 AI soldiers take their turn on-chain (tasks / hidden moves) — {0} to move", left), () => op().runBotTurns(ctx.roomId));
  }
});
/** Phiếu của Bot theo diễn biến cuộc họp (debate.ts → lockBallots): plan[slot] = ô Bot đó bỏ cho (NO_TARGET = bỏ phiếu trắng). null = để contract tự random như cũ. */
let botPlan: number[] | null = null;
export const setBotPlan = (p: number[] | null) => { botPlan = p; };
/** Contract đang chạy có hàm castBotVote không? (hợp đồng cũ chưa deploy lại thì không có -> Bot vote random như trước.) */
let biasedOk: boolean | null = null, biasedFor = "";
async function canBiasedVotes() {
  if (biasedFor === ctx.address && biasedOk !== null) return biasedOk;
  biasedFor = ctx.address; biasedOk = false;
  try {
    const f = ctx.game.interface.getFunction("castBotVote"); if (!f) return false;
    const code = await ctx.game.runner.provider.getCode(ctx.address);
    biasedOk = code.toLowerCase().includes(f.selector.slice(2).toLowerCase());
  } catch { biasedOk = false; }
  return biasedOk;
}
/** Bot bỏ phiếu đúng như đã cãi nhau ở đống lửa: mỗi Bot một phiếu MÃ HOÁ (mã hoá cả 10 phiếu trong MỘT input proof, gửi mỗi Bot một tx), vẫn không ai thấy ai bỏ cho ai. */
async function botsVoteAsDebated(plan: number[]) {
  const total = Number(await ctx.game.pendingBotVotes(ctx.roomId)); if (!total) return;
  const room = await getRoom(), humans = Number(room.humanCount), slots = Number(room.totalSlots);
  if (!room.isSolo || total !== slots - humans) return;   // PvP: the contract rejects castBotVote, bots are filled by runBotVotes   // some bots already voted (an earlier attempt was cut short): the random fill below finishes the job
  const bots: number[] = []; for (let b = humans; b < slots; b++) bots.push(b);
  const me = ctx.opGame ? String(ctx.opGame.runner.address) : ctx.account;   // the input proof is bound to the address that SENDS the tx
  const e = await encryptMany(bots.map((b) => plan[b] ?? NO_TARGET), me);
  const w = ctx.opGame!.runner, base = await w.provider!.getTransactionCount(me, "pending");
  await tx(lt("🪖 AI soldiers vote the way they argued — {0} ballots", total), async () => {
    // all 10 are simulated + signed + broadcast IN PARALLEL with fixed consecutive nonces (sequential awaits cost ~2-3 s of FHE gas estimation each)
    // allSettled + lấp lỗ nonce: nếu một phiếu lỗi (mô phỏng revert…) mà các phiếu sau đã gửi với nonce cao hơn thì chúng kẹt vô hạn chờ nonce bị bỏ trống
    const res = await Promise.allSettled(bots.map((b, k) => op().castBotVote(ctx.roomId, b, e.handles[k], e.inputProof, { nonce: base + k })));
    const sent: any[] = [];
    for (let k = 0; k < res.length; k++) {
      const r = res[k];
      if (r.status === "fulfilled") sent.push(r.value);
      else if (res.slice(k + 1).some((x) => x.status === "fulfilled")) { const f = await fillNonce(op().runner as any, base + k); if (f) sent.push(f); }
    }
    if (!sent.length) throw (res.find((x) => x.status === "rejected") as PromiseRejectedResult).reason;
    return { wait: async () => { const rs = await Promise.all(sent.map((t: any) => t.wait())); return rs[rs.length - 1]; } };
  });
}
export const botsVote = () => serial(async () => {
  if (!drives()) return;
  await pipedVotes;   // phiếu đã gửi theo chuỗi liền mạch còn đang chờ khối thì đợi, khỏi gửi trùng
  if (botPlan && ctx.opGame && (await canBiasedVotes())) {   // only with the session wallet: otherwise it would be 10 wallet popups
    try { await botsVoteAsDebated(botPlan); } catch (e: any) { toast(lt("↻ Bot ballots: falling back to random ({0})", String(e.shortMessage || e.reason || e.message || "").slice(0, 60))); }
  }
  for (let k = 0; k < 3; k++) {   // anything still unvoted (no plan / old contract / a failed batch) is filled by the contract's encrypted randomness, as before
    const n = Number(await ctx.game.pendingBotVotes(ctx.roomId)); if (!n) return;
    await sendBatches(n, (left) => `🪖 AI soldiers cast their secret votes — ${left} to vote`, () => op().runBotVotes(ctx.roomId));
  }
});
/** The contract refuses act / callMeeting / completeTask while a public decryption is pending ("Decryption pending": victory check or death proof,
 *  a 2-step flow: request -> KMS -> submit, ~5-10 s). Opening the campfire meeting right after a task / kill used to collide with it -> "rejected this move" -> meeting cancelled.
 *  So: remember the in-flight flows, wait for them (and, if nobody is finishing a pending one, finish it ourselves), and retry once. */
const flights = new Set<Promise<unknown>>();
const flight = <T,>(p: Promise<T>): Promise<T> => { flights.add(p); const done = () => { flights.delete(p); }; p.then(done, done); return p; };
async function finishStalePending(kind: number) {
  const d = await publicDecryptPending();
  if (kind === 1) await tx("Submit proof", () => op().submitCheckpoint(ctx.roomId, d.abiEncodedClearValues, d.decryptionProof));
  else if (kind === 3) await tx("Submit death proof", () => op().submitDeathProof(ctx.roomId, d.abiEncodedClearValues, d.decryptionProof));
}
async function clearPending(maxMs = 30000) {
  await Promise.allSettled([...flights]);   // our own victory check / death proof first
  const t0 = Date.now();
  for (;;) {
    if (halted()) return;
    const kind = Number((await getRoom()).pendingKind); if (!kind) return;
    if (Date.now() - t0 > 8000) { try { await finishStalePending(kind); } catch { /* someone else submitted it first */ } }   // PvP: another player started it and went silent
    if (Date.now() - t0 > maxMs) return;
    await sleep(1200);
  }
}
/** tx() that first waits out any pending decryption, and retries ONCE if the contract still bounced it because one started in between. */
async function txAfterPending(label: string, fn: () => Promise<any>) {
  await clearPending();
  try { return await tx(label, fn); }
  catch (e: any) {
    if (e?.code !== "CALL_EXCEPTION") throw e;
    if (!Number((await getRoom().catch(() => ({ pendingKind: 0 }))).pendingKind)) throw e;   // a different revert: do not retry
    await clearPending();
    return tx(label + " (retry)", fn);
  }
}
export async function secretAct(target: number = NO_TARGET) {
  await botsCatchUp();
  const e = await encrypt8(target, actAddr());
  return txAfterPending("Action (encrypted)", () => live(() => actGame().executeSecretKill(ctx.roomId, e.handles[0], e.inputProof)));
}
export const completeTask = () => txAfterPending("Complete task (on-chain)", () => live(() => actGame().completeTask(ctx.roomId)));
/** One meeting per player per match: claim mine (the contract refuses a second one). */
export const declareMeeting = () => tx("Call a meeting (once per match)", () => live(() => actGame().declareMeeting(ctx.roomId)));
/** callMeeting needs the caller's declaration to be mined first. */
async function meetingDeclared() {
  for (let k = 0; k < 40; k++) {
    if ((await ctx.game.getMatch(ctx.roomId)).callPending) return;
    if (Number((await getRoom()).phase) !== 1) return;
    await sleep(1000);
  }
  throw new Error("The meeting call was not recorded");
}
export const getMatch = () => ctx.game.getMatch(ctx.roomId);
export async function revealSpy() {
  const d = await publicDecryptPending();
  return tx("Identify the spy (FHE)", () => live(() => op().revealSpy(ctx.roomId, d.abiEncodedClearValues, d.decryptionProof)));
}
export const awaken = () => tx("Awaken", () => live(() => actGame().awaken(ctx.roomId)));
export const expireAwakening = () => tx("The spy did not awaken", () => live(() => op().expireAwakening(ctx.roomId)));
export const reportBoss = (spyWon: boolean) => tx("Report the final fight", () => live(() => actGame().reportBoss(ctx.roomId, spyWon)));
export const expireMatch = () => tx("Time is up", () => live(() => op().expireMatch(ctx.roomId)));
export const reportBotDeath = (bot: number) => tx("Record a fallen soldier", () => live(() => actGame().reportBotDeath(ctx.roomId, bot)));
export const callMeeting = async () => { await botsCatchUp(); await meetingDeclared(); return txAfterPending("Open meeting (on-chain)", () => live(() => op().callMeeting(ctx.roomId))); };
export const getRoom = () => ctx.game.getRoom(ctx.roomId);
let pipedVotes: Promise<unknown> = Promise.resolve();
/** SOLO: lượt Bot + mở họp + 10 phiếu Bot được ký bằng ví phiên với nonce nối tiếp và GỬI LIỀN, không chờ nhau → thường nằm chung 1–2 khối.
 *  gasLimit đặt cứng vì giao dịch sau không ước lượng được khi giao dịch trước chưa vào khối (đo trên mạng giả lập: lượt Bot ~3,3tr · mở họp ~0,6tr · phiếu ~1,25tr).
 *  Trả về khi callMeeting đã vào khối. Lỗi → rơi về cách tuần tự cũ. */
export async function openMeetingFast(plan: number[] | null) {
  if (NET.on || passkeyMode() || !ctx.opGame || !plan || !(await canBiasedVotes())) { await callMeeting(); return; }
  await meetingDeclared();
  try {
    await serial(async () => {
      await clearPending();
      const w = ctx.opGame!.runner, me = String(w.address);
      const room = await getRoom(), humans = Number(room.humanCount), slots = Number(room.totalSlots);
      const turns = Math.ceil(Number(await ctx.game.pendingBotTurns(ctx.roomId)) / 3);
      const bots: number[] = []; for (let b = humans; b < slots; b++) bots.push(b);
      const e = await encryptMany(bots.map((b) => plan[b] ?? NO_TARGET), me);
      let done!: () => void; pipedVotes = new Promise<void>((r) => (done = r));
      try {
        await tx("Open meeting (on-chain)", async () => {
          let nonce = await w.provider!.getTransactionCount(me, "pending");
          const sent: any[] = [];
          const send = async (gasLimit: bigint, f: (o: object) => Promise<any>) => { const t = await live(() => f({ nonce, gasLimit })); nonce++; sent.push(t); return t; };
          for (let k = 0; k < turns; k++) await send(5_500_000n, (o) => op().runBotTurns(ctx.roomId, o));
          const meet = await send(1_500_000n, (o) => op().callMeeting(ctx.roomId, o));
          try { for (let k = 0; k < bots.length; k++) await send(2_000_000n, (o) => op().castBotVote(ctx.roomId, bots[k], e.handles[k], e.inputProof, o)); }
          catch (err) { console.warn("[pipeline] gửi phiếu Bot dở dang, sẽ bù lúc kiểm phiếu:", err); }
          void Promise.allSettled(sent.map((t) => t.wait())).then(done);
          return { wait: () => meet.wait() };
        });
      } catch (err) { done(); throw err; }
    });
  } catch (err) {
    console.warn("[pipeline] lỗi, quay về gửi tuần tự:", err);
    if (Number((await getRoom()).phase) === 1) await callMeeting();   // 1 = Playing: họp chưa mở
  }
}
export async function castVote(target: number) {
  const e = await encrypt8(target, actAddr());
  const own = !passkeyMode() && !!ctx.opGame && actGame() !== ctx.opGame;   // solo: phiếu của mình ký bằng ví người chơi, không xếp hàng sau phiếu Bot
  return tx("Secret vote", () => actGame().castShieldedVote(ctx.roomId, e.handles[0], e.inputProof), own);
}
/** tallyVotes -> public decrypt -> finalizeTally. Trả về receipt của finalize. */
export async function tallyAndFinalize() {
  await botsVote();
  await tx("Tally votes", () => op().tallyVotes(ctx.roomId));
  const d = await publicDecryptPending();
  return tx("Submit decryption proof", () => op().finalizeTally(ctx.roomId, d.abiEncodedClearValues, d.decryptionProof));
}
/** Tally đã được yêu cầu (phase Tallying) nhưng người gọi mất tích: chỉ cần giải mã công khai + nộp bằng chứng. */
export async function finalizeTallyOnly() {
  const d = await publicDecryptPending();
  return tx("Submit decryption proof", () => op().finalizeTally(ctx.roomId, d.abiEncodedClearValues, d.decryptionProof));
}
export const checkpointOnChain = () => flight(checkpointFlow());
async function checkpointFlow() {
  await botsCatchUp();
  await tx("Check victory (FHE)", () => live(() => op().requestCheckpoint(ctx.roomId)));
  if (halted()) return;   // luồng chứng minh cái chết sẽ tự đóng checkpoint này
  const d = await publicDecryptPending();
  await tx("Submit proof", () => op().submitCheckpoint(ctx.roomId, d.abiEncodedClearValues, d.decryptionProof));
}
/** Friendly-fire ending: the squad executed you. Writes your death to the contract and finishes the game on-chain. Returns the receipt. */
export const reportExecution = async () => {
  const r = await tx("Record your death on-chain", () => actGame().reportExecution(ctx.roomId));   // session wallet: no popup
  // Solo: the contract asks at once whether that was the spy -> answer it.
  if (!NET.on && Number((await getRoom()).pendingKind) === 1) await finishStalePending(1);
  return r;
};
/** Friendly fire: you shot a squadmate dead. Records it on-chain so the victim stays dead until the game ends. */
export async function reportFriendlyKill(victim: number) {
  // Anyone who dies is written to the chain AT ONCE, signed by the session wallet (no wallet popup); the radio shows the tx link.
  const who = NAMES[victim] ?? "#" + victim;
  toast(lt("☠ {0} died — writing it on-chain (auto-signed)…", who));
  return tx(lt("☠ {0}: death recorded on-chain", who), () => live(() => op().reportFriendlyKill(ctx.roomId, victim)));
}

/** Game over -> UNLOCK every role (bots included): contract makes them publicly decryptable, then the KMS decrypts them. Returns role per slot (1 = spy, 0 = commando).
 *  Needs the contract with `revealRoles` (npm start redeploys automatically when the .sol changed). */
const REVEAL_ABI = ["function revealRoles(uint256) returns (bytes32[])", "function getRoleHandleOf(uint256,uint8) view returns (bytes32)", "function requestDeathProof(uint256)", "function submitDeathProof(uint256,bytes,bytes)"];
export async function revealAllRoles(n: number): Promise<number[]> {
  const c = new Contract(ctx.address, REVEAL_ABI, (halted() && ctx.opGame?.runner) || ctx.signer);
  const handles = Promise.all(Array.from({ length: n }, (_, i) => c.getRoleHandleOf(ctx.roomId, i)));   // đọc handle song song với tx (handle có sẵn từ trước, chỉ chưa giải mã được)
  await tx("Unlock roles (FHE public decrypt)", () => c.revealRoles(ctx.roomId));
  return publicDecryptValues((await handles) as string[]);
}

/** VERIFIABLE assassination: the contract makes YOUR encrypted status public, the KMS decrypts + signs it, the contract checks the signatures
 *  and only then ends the game. Nothing here is taken on the client's word. */
export const proveDeath = () => flight(proveDeathRetry());
/** Solo vừa chết: một giao dịch đang bay có thể làm proof bị từ chối một lần → tự thử lại, không bắt người chơi bấm. */
async function proveDeathRetry() {
  for (let k = 0; ; k++) {
    try { return await proveDeathFlow(); }
    catch (e) { if (!halted() || k >= 2) throw e; await sleep(4000); }
  }
}
async function proveDeathFlow() {
  if (halted()) {   // còn một lần giải mã dở dang trên chuỗi (kiểm tra thắng thua) thì contract chặn: đóng nó trước
    const r = await getRoom();
    if (Number(r.phase) === 4) return;
    if (Number(r.pendingKind) === 1) await finishStalePending(1).catch(() => {});
    const now = await getRoom();
    if (Number(now.phase) === 4) return;
  }
  if (!halted() || Number((await getRoom()).pendingKind) !== 3) await tx("Prove your death (FHE)", () => new Contract(ctx.address, REVEAL_ABI, ctx.opGame?.runner ?? ctx.signer).requestDeathProof(ctx.roomId));   // session wallet when available: no popup
  const d = await publicDecryptPending();
  const c = new Contract(ctx.address, REVEAL_ABI, ctx.opGame?.runner ?? ctx.signer);
  return tx("Submit death proof", () => c.submitDeathProof(ctx.roomId, d.abiEncodedClearValues, d.decryptionProof));
}

/** PvP: block number now + the meeting events (ejection / game end) that happened since `from` — lets every client read the result the master submitted. */
export const blockNow = async (): Promise<number> => Number(await ctx.game.runner.provider.getBlockNumber());
export async function roomEventsSince(from: number): Promise<{ name: string; args: any }[]> {
  const out: { name: string; args: any }[] = [];
  for (const n of ["PlayerEjected", "GameEnded"]) {
    try { for (const l of await ctx.game.queryFilter(ctx.game.filters[n](ctx.roomId), Math.max(0, from))) out.push({ name: n, args: (l as any).args }); } catch { /* ignore */ }
  }
  return out;
}
