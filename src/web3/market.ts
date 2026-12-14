import { ctx } from "./context";
import { lt } from "../i18n/logs";
import { tx, txSend } from "./chain";
import { kms, userDecryptAt } from "./fhe";
import { ensureOperatorFor, stakingEnabled } from "./pvp";
import { encryptFor, hasModule, modC, moduleAddress } from "./modules";
import { ITEMS } from "../profile/catalog";
import { reconcile } from "../profile/store";
import { UNIT } from "./ctoken";

/**
 * CHỢ ĐẤU GIÁ KÍN (contracts/market/): vật phẩm ERC-1155 (GameItems) + đấu giá bằng cUSDT (ItemAuction).
 *  · Bid được MÃ HOÁ FHE ngay trên máy bạn; chợ so sánh bid trong FHE nên không ai biết giá bid.
 *  · Mỗi phiên là một máy trạng thái riêng theo id: nhận bid đúng 5 phút → close(id) → settle(id). Keeper chạy nền (scripts/keeper.mjs) tự đóng + settle từng phiên;
 *    ai cũng đóng / settle được nên giao diện chỉ làm DỰ PHÒNG khi keeper không chạy. Người trả cao nhất nhận vật phẩm, người bán nhận cUSDT (trừ phí 2,5%).
 *  · Món của cửa hàng đứng yên (không tốn giao dịch) tới khi có BID ĐẦU TIÊN — lúc đó mới mở phiên và đồng hồ 5 phút mới chạy.
 *  · Người thua tự rút lại tiền (claimRefund).
 * Ví game là người chơi (xem wallet.ts) nên mọi giao dịch ở đây KHÔNG có popup.
 */
export const hasMarket = () => stakingEnabled() && hasModule("items") && hasModule("market");
export const AUCTION_SECS = 300;   // mỗi phiên nhận bid đúng 5 phút
export const CLOSE_BATCH = 20;     // closeMany tối đa 20 phiên / giao dịch (khớp contract)
/** Keeper chạy nền lo việc đóng + settle; nếu một phiên đã hết giờ quá chừng này giây mà vẫn chưa xong thì giao diện mới ra tay làm hộ (dự phòng). */
export const KEEPER_GRACE = 90;
export const nowSec = () => Math.floor(Date.now() / 1e3);
/** Giây còn lại của một phiên (0 = đã hết giờ nhận bid). */
export const secsLeft = (endsAt: number) => Math.max(0, endsAt - nowSec());

export enum St { None, Open, Closed, Settled, Cancelled }
export type Auction = { id: number; seller: string; tokenId: number; qty: number; reserve: bigint; endsAt: number; state: St; bids: number; winner: string; hasBid: boolean; refunded: boolean; shop: boolean };
/** Một món trong cửa hàng hệ thống: còn bao nhiêu bản trong kho, giá khởi điểm, phiên gần nhất (0 = chưa có) và `openable` = đang đứng yên (bid đầu tiên sẽ mở phiên). */
export type ShopRow = { tokenId: number; stock: number; reserve: bigint; live: number; openable: boolean };
/** Kho mặc định mỗi món khi deploy (xem scripts/shop.mjs) — chỉ dùng để hiển thị "còn x/100". */
export const SHOP_FULL = 100;

const GAS = { list: 6_000_000n, bid: 12_000_000n, bidShop: 15_000_000n, close: 2_000_000n, closeMany: 10_000_000n, settle: 12_000_000n, refund: 8_000_000n };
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
  if (!ctx.account) return {};   // khách chưa có ví: không có kho, và KHÔNG đụng tới hồ sơ (reconcile)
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
/** Phiên đã xong hẳn (Settled / Cancelled) không đổi nữa → nhớ lại để lần sau không phải đọc lại. Gắn với (chợ, ví). */
let cache = new Map<number, Auction>(), cacheKey = "", scanFrom = 1;
const terminal = (st: St) => st === St.Settled || st === St.Cancelled;
const PAGE = 200;

/** Mọi phiên (mới nhất trước). Chỉ đọc lại từ phiên chưa xong đầu tiên; "đã bid / đã rút tiền" lấy từ danh sách phiên của ví (involvedIds) thay vì hỏi từng phiên. */
export async function loadAuctions(): Promise<Auction[]> {
  const m = modC("market"), n = Number(await m.auctionCount()), me = lc(ctx.account || ""), mkt = lc(moduleAddress("market"));
  if (cacheKey !== mkt + me) { cache = new Map(); scanFrom = 1; cacheKey = mkt + me; }

  const mine = new Set<number>();
  const cnt = ctx.account ? Number(await m.involvedCount(ctx.account)) : 0;
  for (let from = 0; from < cnt; from += PAGE) for (const x of await m.involvedIds(ctx.account, from, PAGE)) mine.add(Number(x));

  const all = new Map(cache);
  for (let from = scanFrom; from <= n; from += PAGE) {
    const r = await m.getAuctions(from, PAGE);
    for (let i = 0; i < r.ids.length; i++) {
      const id = Number(r.ids[i]), seller = lc(r.sellers[i]);
      all.set(id, {
        id, seller, tokenId: Number(r.tokenIds[i]), qty: Number(r.qtys[i]), reserve: BigInt(r.reserves[i]),
        endsAt: Number(r.endsAts[i]), state: Number(r.states[i]) as St, bids: Number(r.bids[i]), winner: isZero(r.winners[i]) ? "" : lc(r.winners[i]),
        hasBid: mine.has(id) && seller !== me, refunded: all.get(id)?.refunded ?? false, shop: seller === mkt,
      });
    }
  }
  // chỉ phiên đã Settled mà bạn bid thua và chưa rút tiền mới cần hỏi lại chain
  await Promise.all([...all.values()].filter((a) => a.state === St.Settled && a.hasBid && a.winner !== me && !a.refunded).map(async (a) => { a.refunded = Boolean(await m.refunded(a.id, me)); }));
  for (const a of all.values()) if (terminal(a.state)) cache.set(a.id, a);
  while (cache.has(scanFrom)) scanFrom++;
  return [...all.values()].sort((x, y) => y.id - x.id);
}

/** Cửa hàng hệ thống: kho từng món (rỗng nếu contract chưa nạp shop). */
export async function loadShop(): Promise<ShopRow[]> {
  const r = await modC("market").shopList(), out: ShopRow[] = [];
  for (let i = 0; i < r.tokenIds.length; i++) out.push({ tokenId: Number(r.tokenIds[i]), stock: Number(r.stocks[i]), reserve: BigInt(r.reserves[i]), live: Number(r.lives[i]), openable: Boolean(r.openable[i]) });
  return out;
}
/** Thẻ "đứng yên" của cửa hàng: món còn hàng mà chưa có phiên nào (id ÂM = −tokenId, endsAt 0 = đồng hồ chưa chạy). Không có trên chain — chỉ để giao diện vẽ thẻ. */
export const isIdle = (a: Auction) => a.id < 0;
export function withIdleShop(real: Auction[], shop: ShopRow[], shopAddr: string): Auction[] {
  const idle: Auction[] = shop.filter((r) => r.openable).map((r) => ({
    id: -r.tokenId, seller: lc(shopAddr), tokenId: r.tokenId, qty: 1, reserve: r.reserve, endsAt: 0, state: St.Open, bids: 0, winner: "", hasBid: false, refunded: false, shop: true,
  }));
  return [...real, ...idle];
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
export async function listItem(tokenId: number, qty: number, reserve: bigint) {
  const it = modC("items"), ma = moduleAddress("market");
  if (!(await it.isApprovedForAll(ctx.account, ma))) await tx("Allow the market to hold your item", () => it.setApprovalForAll(ma, true));
  return tx("List item for sealed auction", () => modC("market").list(tokenId, qty, reserve, { gasLimit: GAS.list }));
}
export const cancelAuction = (id: number) => tx("Cancel listing", () => modC("market").cancel(id, { gasLimit: 400_000n }));

/** Bid MÃ HOÁ: `amount` được mã hoá trên máy bạn; số tiền không bao giờ xuất hiện dạng rõ trên chuỗi. Bid thêm = cộng dồn. */
export async function placeBid(id: number, amount: bigint) {
  const ma = moduleAddress("market");
  await ensureOperatorFor(ma, "Allow the market to hold your cUSDT bid");
  const e = await encryptFor(ma, (b) => b.add64(amount));
  return tx("Place sealed bid (FHE)", () => modC("market").bid(id, e.handles[0], e.inputProof, { gasLimit: GAS.bid }));
}
/** BID ĐẦU TIÊN cho món shop đang đứng yên: contract mở phiên rồi đặt bid trong cùng một giao dịch (đồng hồ 5 phút bắt đầu từ đây). Nếu có người nhanh tay hơn thì bid vào phiên của họ. */
export async function placeShopBid(tokenId: number, amount: bigint) {
  const ma = moduleAddress("market");
  await ensureOperatorFor(ma, "Allow the market to hold your cUSDT bid");
  const e = await encryptFor(ma, (b) => b.add64(amount));
  return tx("Place first sealed bid (starts the 5-minute clock)", () => modC("market").bidShop(tokenId, e.handles[0], e.inputProof, { gasLimit: GAS.bidShop }));
}
/** Bản KHÔNG CHẶN của placeBid / placeShopBid: mã hoá + gửi (xếp hàng, ~vài giây) rồi trả về confirm() để chờ đóng khối ở nền. */
export async function sendBid(id: number, amount: bigint, detail = "") {
  const ma = moduleAddress("market");
  await ensureOperatorFor(ma, "Allow the market to hold your cUSDT bid");
  const e = await encryptFor(ma, (b) => b.add64(amount));
  return txSend("Place sealed bid (FHE)", () => modC("market").bid(id, e.handles[0], e.inputProof, { gasLimit: GAS.bid }), detail);
}
export async function sendShopBid(tokenId: number, amount: bigint, detail = "") {
  const ma = moduleAddress("market");
  await ensureOperatorFor(ma, "Allow the market to hold your cUSDT bid");
  const e = await encryptFor(ma, (b) => b.add64(amount));
  return txSend("Place first sealed bid (starts the 5-minute clock)", () => modC("market").bidShop(tokenId, e.handles[0], e.inputProof, { gasLimit: GAS.bidShop }), detail);
}
export const claimRefund = (id: number) => tx("Claim back your bid (encrypted)", () => modC("market").claimRefund(id, { gasLimit: GAS.refund }));

// ───────────────────────────── đóng + settle từng phiên ─────────────────────────────
/** Phiên (có thật trên chain) đã hết giờ nhận bid mà chưa được đóng. */
export const dueClose = (as: Auction[]) => as.filter((a) => a.id > 0 && a.state === St.Open && a.endsAt > 0 && nowSec() >= a.endsAt);
export const needSettle = (as: Auction[]) => as.filter((a) => a.state === St.Closed);
export const hasWork = (as: Auction[]) => dueClose(as).length > 0 || needSettle(as).length > 0;
/** Còn việc tồn đọng LÂU hơn `grace` giây (keeper chắc chắn đang không chạy) → giao diện làm hộ. Phiên Closed không có mốc giờ nên tính theo endsAt của nó. */
export const overdue = (as: Auction[], grace = KEEPER_GRACE) => [...dueClose(as), ...needSettle(as)].some((a) => a.endsAt > 0 && nowSec() >= a.endsAt + grace);

/** Đóng các phiên đã hết giờ: 1 phiên → close(id), nhiều phiên → closeMany theo lô tối đa CLOSE_BATCH. Ai cũng gọi được. */
export async function closeDue(ids: number[], onStep: (m: string) => void = () => {}) {
  const m = modC("market");
  for (let i = 0; i < ids.length; i += CLOSE_BATCH) {
    const chunk = ids.slice(i, i + CLOSE_BATCH);
    onStep(`⏱ close ×${chunk.length}`);
    if (chunk.length === 1) await tx(lt("Close auction #{0}", chunk[0]), () => m.close(chunk[0], { gasLimit: GAS.close }));
    else await tx(lt("Close {0} auctions", chunk.length), () => m.closeMany(chunk, { gasLimit: GAS.closeMany }));
  }
}
/** Settle một phiên đã Closed: KMS giải mã CÔNG KHAI chỉ ví thắng (giá vẫn mã hoá) → nộp lên chợ. */
export async function settleAuction(id: number) {
  const h: string = await modC("market").winnerHandle(id);
  const r = await kms([h], "market");
  return tx("Settle auction (NFT + payment)", () => modC("market").settle(id, r.abiEncodedClearValues, r.decryptionProof, { gasLimit: GAS.settle }));
}
/** DỰ PHÒNG khi keeper không chạy: đóng các phiên hết giờ rồi settle các phiên đã đóng. Trả số phiên đã settle. */
export async function finalizeAll(as: Auction[], onStep: (m: string) => void = () => {}): Promise<number> {
  const due = dueClose(as).map((a) => a.id);
  if (due.length) await closeDue(due, onStep);
  const fresh = await loadAuctions();
  const todo = needSettle(fresh);
  let done = 0, firstErr: unknown = null;
  for (const a of todo) { onStep(`🔑 settle #${a.id}`); try { await settleAuction(a.id); done++; } catch (e) { console.warn("[market] settle", a.id, e); firstErr ??= e; } }
  if (firstErr && !done) throw firstErr;   // settle thất bại thì báo lý do cho người chơi
  return done;
}
