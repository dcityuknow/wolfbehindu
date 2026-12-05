import { ctx } from "./context";
import { tx } from "./chain";
import { kms, userDecryptAt } from "./fhe";
import { ensureOperatorFor, stakingEnabled } from "./pvp";
import { encryptFor, hasModule, modC, moduleAddress } from "./modules";
import { ITEMS } from "../profile/catalog";
import { reconcile } from "../profile/store";
import { UNIT } from "./ctoken";

/**
 * CHỢ ĐẤU GIÁ KÍN (contracts/market/): vật phẩm ERC-1155 (GameItems) + đấu giá bằng cUSDT (ItemAuction).
 *  · Bid được MÃ HOÁ FHE ngay trên máy bạn; chợ so sánh bid trong FHE nên không ai biết giá bid.
 *  · Mỗi giờ tròn có một đợt chốt (snapshot): ai cũng chốt được; người trả cao nhất nhận vật phẩm, người bán nhận cUSDT (trừ phí 2,5%).
 *  · Người thua tự rút lại tiền (claimRefund).
 * Ví game là người chơi (xem wallet.ts) nên mọi giao dịch ở đây KHÔNG có popup.
 */
export const hasMarket = () => stakingEnabled() && hasModule("items") && hasModule("market");
export const EPOCH = 3600;
export const nowSec = () => Math.floor(Date.now() / 1e3);
/** Giây còn lại tới mốc giờ tròn kế tiếp (đợt chốt tiếp theo). */
export const secsToNextSnapshot = () => EPOCH - (nowSec() % EPOCH);

export enum St { None, Open, Closed, Settled, Cancelled }
export type Auction = { id: number; seller: string; tokenId: number; qty: number; reserve: bigint; endsAt: number; state: St; bids: number; winner: string; hasBid: boolean; refunded: boolean };

const GAS = { list: 6_000_000n, bid: 12_000_000n, snap: 8_000_000n, settle: 12_000_000n, refund: 8_000_000n };
const lc = (a: string) => a.toLowerCase();
const isZero = (a: string) => /^0x0+$/.test(a);

/** "12.5" → 12_500_000n (cUSDT có 6 chữ số thập phân). null nếu không hợp lệ hoặc ≤ 0. */
export function parseC(s: string): bigint | null {
  const m = /^\s*(\d{1,12})(?:[.,](\d{1,6}))?\s*$/.exec(s);
  if (!m) return null;
  const v = BigInt(m[1]) * UNIT + BigInt((m[2] ?? "").padEnd(6, "0") || "0");
  return v > 0n ? v : null;
}

// ───────────────────────────── vật phẩm ─────────────────────────────
const TOKEN_IDS = ITEMS.map((i) => i.tokenId);
/** Đọc số dư ERC-1155 của ví game cho cả danh mục → { tokenId: số lượng } rồi đồng bộ hồ sơ (món không còn thì tự gỡ). */
export async function myItems(): Promise<Record<number, number>> {
  const bal: bigint[] = await modC("items").balanceOfBatch(TOKEN_IDS.map(() => ctx.account), TOKEN_IDS);
  const out: Record<number, number> = {}, have = new Set<string>(), known = new Set<string>();
  ITEMS.forEach((it, i) => { const n = Number(bal[i]); known.add(it.id); if (n > 0) { out[it.tokenId] = n; have.add(it.id); } });
  reconcile(have, known);
  return out;
}
/** Chỉ testnet: nhận thử 1 bản (mỗi ví / món một lần) để thử bán. */
export const claimTestItem = (tokenId: number) => tx("Claim a test item", () => modC("items").claimTestItem(tokenId, { gasLimit: 300_000n }));
export const faucetOn = async (): Promise<boolean> => { try { return Boolean(await modC("items").faucet()); } catch { return false; } };

// ───────────────────────────── đọc chợ ─────────────────────────────
export async function loadAuctions(): Promise<Auction[]> {
  const m = modC("market"), n = Number(await m.auctionCount()), me = lc(ctx.account), out: Auction[] = [];
  for (let from = 1; from <= n; from += 50) {
    const r = await m.getAuctions(from, 50);
    for (let i = 0; i < r.ids.length; i++) out.push({
      id: Number(r.ids[i]), seller: lc(r.sellers[i]), tokenId: Number(r.tokenIds[i]), qty: Number(r.qtys[i]), reserve: BigInt(r.reserves[i]),
      endsAt: Number(r.endsAts[i]), state: Number(r.states[i]) as St, bids: Number(r.bids[i]), winner: isZero(r.winners[i]) ? "" : lc(r.winners[i]), hasBid: false, refunded: false,
    });
  }
  await Promise.all(out.filter((a) => a.state !== St.Cancelled).map(async (a) => { [a.hasBid, a.refunded] = await Promise.all([m.hasBid(a.id, me), m.refunded(a.id, me)]); }));
  return out.reverse(); // mới nhất trước
}
/** Tổng bid CỦA BẠN cho phiên (chỉ bạn giải mã được). */
export async function myBid(id: number): Promise<bigint> {
  const h: string = await modC("market").myBidHandle(id, ctx.account);
  return BigInt((await userDecryptAt(moduleAddress("market"), [h]))[h]);
}
/** Giá thắng (chỉ người bán + người thắng đọc được, sau khi settle). */
export async function finalPrice(id: number): Promise<bigint> {
  const h: string = await modC("market").finalPriceHandle(id);
  return BigInt((await userDecryptAt(moduleAddress("market"), [h]))[h]);
}

// ───────────────────────────── hành động ─────────────────────────────
/** Niêm yết: tự xin phép (setApprovalForAll) lần đầu. reserve = đơn vị gốc cUSDT (≥ 1). */
export async function listItem(tokenId: number, qty: number, reserve: bigint, hours: number) {
  const it = modC("items"), ma = moduleAddress("market");
  if (!(await it.isApprovedForAll(ctx.account, ma))) await tx("Allow the market to hold your item", () => it.setApprovalForAll(ma, true));
  return tx("List item for sealed auction", () => modC("market").list(tokenId, qty, reserve, hours, { gasLimit: GAS.list }));
}
export const cancelAuction = (id: number) => tx("Cancel listing", () => modC("market").cancel(id, { gasLimit: 400_000n }));

/** Bid MÃ HOÁ: `amount` được mã hoá trên máy bạn; số tiền không bao giờ xuất hiện dạng rõ trên chuỗi. Bid thêm = cộng dồn. */
export async function placeBid(id: number, amount: bigint) {
  const ma = moduleAddress("market");
  await ensureOperatorFor(ma, "Allow the market to hold your cUSDT bid");
  const e = await encryptFor(ma, (b) => b.add64(amount));
  return tx("Place sealed bid (FHE)", () => modC("market").bid(id, e.handles[0], e.inputProof, { gasLimit: GAS.bid }));
}
export const claimRefund = (id: number) => tx("Claim back your bid (encrypted)", () => modC("market").claimRefund(id, { gasLimit: GAS.refund }));

// ───────────────────────────── chốt mỗi giờ ─────────────────────────────
/** Các mốc giờ đã qua mà vẫn còn phiên Open chưa chốt. */
export const dueEpochs = (as: Auction[]) => [...new Set(as.filter((a) => a.state === St.Open && a.endsAt <= nowSec()).map((a) => a.endsAt / EPOCH))].sort((x, y) => x - y);
export const needSettle = (as: Auction[]) => as.filter((a) => a.state === St.Closed);
export const hasWork = (as: Auction[]) => dueEpochs(as).length > 0 || needSettle(as).length > 0;

/** SNAPSHOT của một mốc giờ (theo lô tới khi xong). Ai cũng gọi được. */
async function snapshotEpoch(epoch: number) {
  const m = modC("market");
  for (let guard = 0; guard < 20; guard++) {
    const [total, cursor] = await m.epochInfo(epoch);
    if (cursor >= total) return;
    await tx(`Hourly snapshot #${epoch}`, () => m.snapshot(epoch, 8, { gasLimit: GAS.snap }));
  }
}
/** Settle một phiên đã Closed: KMS giải mã CÔNG KHAI chỉ ví thắng (giá vẫn mã hoá) → nộp lên chợ. */
export async function settleAuction(id: number) {
  const h: string = await modC("market").winnerHandle(id);
  const r = await kms([h], "market");
  return tx("Settle auction (NFT + payment)", () => modC("market").settle(id, r.abiEncodedClearValues, r.decryptionProof, { gasLimit: GAS.settle }));
}
/** Làm hết việc tới hạn: snapshot các mốc giờ đã qua, rồi settle các phiên đã đóng. Trả số phiên đã settle. */
export async function finalizeAll(as: Auction[], onStep: (m: string) => void = () => {}): Promise<number> {
  for (const e of dueEpochs(as)) { onStep(`⏱ snapshot ${new Date(e * EPOCH * 1e3).toLocaleTimeString()}`); await snapshotEpoch(e); }
  const fresh = await loadAuctions();
  const todo = needSettle(fresh);
  for (const a of todo) { onStep(`🔑 settle #${a.id}`); try { await settleAuction(a.id); } catch (e) { console.warn("[market] settle", a.id, e); } }
  return todo.length;
}
