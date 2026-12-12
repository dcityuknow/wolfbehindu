import { roomsWithPeople } from "../net/presence";
import { Contract, ZeroHash } from "ethers";
import deployment from "../config/deployment.json";
import { ctx } from "./context";
import { tx, parseEvents } from "./chain";
import { ensureReady } from "./gamewallet";
import { toast } from "../ui/dom";
import { kms, userDecryptAt } from "./fhe";
import { hasVault, vaultAddress, vaultC } from "./modules";
import { UNIT } from "./ctoken";
import { lt } from "../i18n/logs";

/** PvP + stake helpers. Everything goes through the player's own wallet (no session operator, no bots). */
const FHE_GAS = 12_000_000n;
const TOKEN_ABI = [
  "function isOperator(address holder, address spender) view returns (bool)",
  "function setOperator(address operator, uint48 until)",
  "function confidentialBalanceOf(address) view returns (bytes32)",
  "function symbol() view returns (string)",
];
export const tokenAddress = (): string => (deployment as any).token || "";
const token = () => new Contract(tokenAddress(), TOKEN_ABI, ctx.signer);
export const stakingEnabled = () => /^0x[0-9a-fA-F]{40}$/.test(tokenAddress()) && !/^0x0+$/.test(tokenAddress()) && hasVault();

/** Stakes (and bribes) are pulled by a contract, so the player first approves it as ERC-7984 operator (time-limited, 30 days). */
export async function ensureOperatorFor(spender: string, what = "Approve the vault to move your cUSDT stake") {
  const t = token();
  if (await t.isOperator(ctx.account, spender)) return;
  await tx(what, () => t.setOperator(spender, Math.floor(Date.now() / 1e3) + 30 * 86400));
}
export const ensureOperator = () => ensureOperatorFor(vaultAddress());
/** Your own encrypted cUSDT balance, decrypted locally (only you can). null if staking is off / nothing to read. */
export async function myTokenBalance(): Promise<bigint | null> {
  if (!stakingEnabled()) return null;
  const h: string = await token().confidentialBalanceOf(ctx.account);
  if (h === ZeroHash) return 0n;
  return (await userDecryptAt(tokenAddress(), [h]))[h];
}

/** Vào bàn cược mà ví game không đủ cUSDT thì giao dịch có thể "thành công" nhưng cược bằng 0 — nên kiểm tra TRƯỚC và báo rõ lên màn hình. Không đọc được số dư thì để hợp đồng quyết định. */
async function requireFunds(stake: bigint) {
  if (stake <= 0n) return;
  toast(lt("Checking your cUSDT balance…"));
  let bal: bigint | null = null;
  try { bal = await myTokenBalance(); } catch (e) { console.warn("[stake] balance check failed", e); }
  if (bal === null || bal >= stake) return;
  const f = (v: bigint) => (Number(v) / Number(UNIT)).toLocaleString(undefined, { maximumFractionDigits: 6 });
  const msg = lt("Not enough cUSDT: this room needs {0}, you have {1}. Open Wallet → Get 100 test cUSDT.", f(stake), f(bal));
  throw new Error(msg);   // nơi gọi bắt lỗi và hiện toast "✗ …" lên màn hình
}

/** stake = 0 -> free room. isPublic -> listed in Quick Match. */
export async function createRoom(stake: bigint, isPublic = false): Promise<bigint> {
  await ensureReady((m) => toast(m));   // ví game sạch (không kẹt nonce) mới được mở phòng
  await requireFunds(stake);
  if (stake > 0n) await ensureOperator();
  let r: any;
  if (isPublic) r = await tx(stake > 0n ? "Create public staked room (encrypted stake)" : "Create public room", () => ctx.game.createOpenRoom(stake, { gasLimit: FHE_GAS }));
  else if (stake > 0n) r = await tx("Create staked room (encrypted stake)", () => ctx.game.createStakedRoom(stake, { gasLimit: FHE_GAS }));
  else r = await tx("Create room", () => ctx.game.createRoom(false));
  const id = parseEvents(r).find((e: any) => e.name === "RoomCreated").args.roomId as bigint;
  ctx.roomId = id; return id;
}
/** A lobby with nobody in it, this many seconds or more after being created, is hidden from every list (it stays on-chain: Join ID still works,
 *  and it shows up again as soon as someone is back inside). */
export const EMPTY_ROOM_TTL = 60;
/** "Now" in seconds: the device clock, unless it is far off the chain's clock (then trust the chain). */
async function chainNow(): Promise<number> {
  const local = Date.now() / 1000;
  try { const t = Number((await ctx.game.runner.provider.getBlock("latest")).timestamp); return Math.abs(local - t) < 30 ? local : t; } catch { return local; }
}
/** Ids (as strings) of the lobbies to hide. Nothing is hidden when presence is unknown. */
async function emptyRooms(ids: bigint[]): Promise<Set<string>> {
  const out = new Set<string>(), present = ids.length ? await roomsWithPeople(ids) : null;
  if (!present) return out;
  const now = await chainNow(), empty = ids.filter((id) => !present.has(String(id)));
  for (let i = 0; i < empty.length; i += 20) await Promise.all(empty.slice(i, i + 20).map(async (id) => {
    if (now - Number((await ctx.game.getRoomExtra(id)).createdAt) >= EMPTY_ROOM_TTL) out.add(String(id));
  }));
  return out;
}

/** Quick Match: join the fullest public lobby with this exact entry fee (0 = free), or open a new public one. */
export async function quickMatch(stake: bigint): Promise<{ id: bigint; created: boolean }> {
  const o = await ctx.game.getOpenRooms(0, 80);
  const hidden = await emptyRooms((o.ids as bigint[]).filter((_, i) => BigInt(o.stakes[i]) === stake).map((id) => BigInt(id)));
  let best = -1;
  for (let i = 0; i < o.ids.length; i++) {
    if (BigInt(o.stakes[i]) !== stake || hidden.has(String(o.ids[i]))) continue;
    const rv = await ctx.game.getPlayers(o.ids[i]);
    if ((rv.wallets as string[]).some((w) => w.toLowerCase() === ctx.account.toLowerCase())) { ctx.roomId = BigInt(o.ids[i]); return { id: ctx.roomId, created: false }; }
    if (best < 0 || Number(o.counts[i]) > Number(o.counts[best])) best = i;
  }
  if (best >= 0) { const id = BigInt(o.ids[best]); await joinRoom(id, stake); return { id, created: false }; }
  return { id: await createRoom(stake, true), created: true };
}
export interface OpenRoom { id: bigint; stake: bigint; players: number; host: string }
/** One page of public lobbies (newest first) WITH each room's host wallet. Scans `scan` room ids downwards from `from` (0 = newest);
 *  `next` = where the following page starts (0 = nothing older left), so any number of lobbies can be listed page by page. */
export async function openRooms(from = 0n, scan = 120): Promise<{ rooms: OpenRoom[]; next: bigint }> {
  const count = BigInt(await ctx.game.roomCount());
  const top = from === 0n || from > count ? count : from;
  const o = await ctx.game.getOpenRooms(top, scan);
  const ids: bigint[] = o.ids.map((id: bigint) => BigInt(id)), hosts: string[] = [];
  for (let i = 0; i < ids.length; i += 20) hosts.push(...(await Promise.all(ids.slice(i, i + 20).map(async (id) => String((await ctx.game.getRoom(id)).host).toLowerCase()))));
  const all = ids.map((id, i) => ({ id, stake: BigInt(o.stakes[i]), players: Number(o.counts[i]), host: hosts[i] }));
  const hidden = await emptyRooms(ids);
  const rooms = all.filter((r) => !hidden.has(String(r.id)));
  const low = top > BigInt(scan) ? top - BigInt(scan) : 0n;
  return { rooms, next: low };
}
export async function joinRoom(id: bigint, stake: bigint) {
  await ensureReady((m) => toast(m));   // ví game sạch mới được vào phòng: ví kẹt sẽ làm cả phòng phải chờ
  await requireFunds(stake);
  if (stake > 0n) await ensureOperator();
  await tx(stake > 0n ? "Join room (encrypted stake)" : "Join room", () => ctx.game.joinRoom(id, { gasLimit: FHE_GAS }));
  ctx.roomId = id;
}
export const startRoom = async () => { await ensureReady((m) => toast(m)); return tx("Deal encrypted roles (FHE)", () => ctx.game.startGame(ctx.roomId, { gasLimit: FHE_GAS })); };
export const cancelRoom = () => tx("Cancel room", () => ctx.game.cancelRoom(ctx.roomId));
export const abortStalled = () => tx("Abort stalled game", () => ctx.game.abortStalled(ctx.roomId));
export const claimRefund = () => tx("Claim refund (encrypted)", () => vaultC().claimRefund(ctx.roomId, { gasLimit: FHE_GAS }));

export async function roomView(id: bigint) {
  const [r, p, s, x] = await Promise.all([ctx.game.getRoom(id), ctx.game.getPlayers(id), ctx.game.getStakeInfo(id), ctx.game.getRoomExtra(id)]);
  return {
    host: String(r.host).toLowerCase(), isSolo: Boolean(r.isSolo), phase: Number(r.phase), winner: Number(r.winner), pendingKind: Number(r.pendingKind),
    humanCount: Number(r.humanCount), totalSlots: Number(r.totalSlots), round: Number(r.round), voteDeadline: Number(r.voteDeadline), votesCast: Number(r.votesCast),
    wallets: (p.wallets as string[]).map((w) => w.toLowerCase()), ejected: p.ejected as boolean[],
    stake: BigInt(s.stake), settled: Boolean(s.settled), winnersCount: Number(s.winnersCount), isPublic: Boolean(x.isPublic), createdAt: Number(x.createdAt),
  };
}
export const isWinner = (slot: number): Promise<boolean> => ctx.game.isWinner(ctx.roomId, slot);
export const hasClaimed = (_slot?: number): Promise<boolean> => vaultC().claimed(ctx.roomId, ctx.account);

/** Game over: unlock all roles (KMS public decryption) so anybody can audit the deal. Returns roles per slot (1 = spy). */
export async function revealRoles(n: number): Promise<number[]> {
  await tx("Unlock roles (FHE public decrypt)", () => ctx.game.revealRoles(ctx.roomId));
  return (await decryptRoles(n)).roles;
}
async function decryptRoles(n: number) {
  const hs: string[] = await Promise.all(Array.from({ length: n }, (_, i) => ctx.game.getRoleHandleOf(ctx.roomId, i)));
  const r = await kms(hs, "roles");
  const roles = (r.abiEncodedClearValues.slice(2).match(/.{64}/g) ?? []).map((w: string) => Number(BigInt("0x" + w)));
  return { roles, abi: r.abiEncodedClearValues as string, proof: r.decryptionProof as string };
}
/** Finished PvP room (free or staked): send the KMS-signed roles to the contract, which verifies them, fixes the winning side
 *  and reports the game to the leaderboard. */
export async function settleRoom(n: number) {
  const d = await decryptRoles(n);
  return tx("Settle game (verified on-chain)", () => ctx.game.settleRoom(ctx.roomId, d.abi, d.proof, { gasLimit: FHE_GAS }));
}
export const claimPayout = () => tx("Claim your share of the pot (encrypted)", () => vaultC().claimPayout(ctx.roomId, { gasLimit: FHE_GAS }));
/** Anyone, after the game: make the final prize pool public and read it (it stays secret during the game). Returns base units. */
export async function revealPot(): Promise<bigint> {
  await tx("Reveal the prize pool (FHE public decrypt)", () => vaultC().revealPot(ctx.roomId));
  const h: string = await vaultC().getPotHandle(ctx.roomId);
  const r = await kms([h], "pot");
  return BigInt("0x" + String(r.abiEncodedClearValues).slice(2, 66));
}
