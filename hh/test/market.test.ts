import { ethers, fhevm } from "hardhat";
import { expect } from "chai";
import { FhevmType } from "@fhevm/hardhat-plugin";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import { GAS } from "./helpers";
import fs from "fs";
import path from "path";

const FUTURE = 2n ** 47n;
const ITEM = 29; // gun.pistol.gold (tokenId trong catalog.ts)
const ZERO = ethers.ZeroAddress;
const State = { None: 0, Open: 1, Closed: 2, Settled: 3, Cancelled: 4 };

async function setup() {
  const signers = await ethers.getSigners();
  const [owner, seller, alice, bob, carol] = signers;
  const F = async (n: string, ...a: any[]) => { const c: any = await (await ethers.getContractFactory(n)).deploy(...a); await c.waitForDeployment(); return c; };
  const token = await F("MockCUSDT");
  const items = await F("GameItems", "https://items.example/{id}.json", true);
  const market = await F("ItemAuction", await items.getAddress(), await token.getAddress());
  const ma = await market.getAddress();
  for (const p of [alice, bob, carol]) {
    await token.mint(p.address, 1000n);
    await token.connect(p).setOperator(ma, FUTURE);
  }
  await items.connect(seller).claimTestItem(ITEM);
  await items.connect(seller).setApprovalForAll(ma, true);
  return { token, items, market, ma, owner, seller, alice, bob, carol, signers };
}
type S = Awaited<ReturnType<typeof setup>>;

const balance = async (s: S, who: any) => {
  const h = await s.token.confidentialBalanceOf(who.address);
  if (h === ethers.ZeroHash) return 0n;
  return fhevm.userDecryptEuint(FhevmType.euint64, h, await s.token.getAddress(), who);
};
async function bid(s: S, id: bigint | number, who: any, amount: bigint) {
  const e = await fhevm.createEncryptedInput(s.ma, who.address).add64(amount).encrypt();
  return s.market.connect(who).bid(id, e.handles[0], e.inputProof, GAS);
}
async function list(s: S, reserve = 50n, _unused = 0) {
  await s.market.connect(s.seller).list(ITEM, 1, reserve);
  return s.market.auctionCount() as Promise<bigint>;
}
/** Tua tới đúng lúc phiên `id` hết giờ nhận bid (không lùi giờ nếu đã qua). */
async function toEnd(s: S, id: bigint) { const e = Number((await s.market.auctionInfo(id)).endsAt); await time.increaseTo(Math.max(e, (await time.latest()) + 1)); }
/** Hết giờ → AI CŨNG đóng được đúng phiên đó (close) → KMS giải mã công khai ví thắng → settle. */
async function closeAndSettle(s: S, id: bigint, by: any) {
  await toEnd(s, id);
  await s.market.connect(by).close(id, GAS);
  const d = await fhevm.publicDecrypt([await s.market.winnerHandle(id)]);
  return s.market.connect(by).settle(id, d.abiEncodedClearValues, d.decryptionProof, GAS);
}
/** BID ĐẦU TIÊN vào món shop đang đứng yên (hoặc bid vào phiên đang chạy của món đó) → trả id phiên. */
async function bidShop(s: S, tokenId: number, who: any, amount: bigint) {
  const e = await fhevm.createEncryptedInput(s.ma, who.address).add64(amount).encrypt();
  await s.market.connect(who).bidShop(tokenId, e.handles[0], e.inputProof, { gasLimit: 15_000_000n });
  return (await s.market.shopLive(tokenId)) as bigint;
}

describe("Chợ đấu giá kín (FHE, cUSDT, ERC-1155)", function () {
  before(function () { if (!fhevm.isMock) this.skip(); });

  it("niêm yết khoá vật phẩm vào chợ; phiên nhận bid đúng 5 phút", async () => {
    const s = await setup();
    const id = await list(s, 50n, 3);
    expect(await s.items.balanceOf(s.ma, ITEM)).to.eq(1n);
    expect(await s.items.balanceOf(s.seller.address, ITEM)).to.eq(0n);
    const a = await s.market.auctionInfo(id);
    expect(a.endsAt - BigInt(await time.latest())).to.eq(300n);   // 5 phút kể từ lúc niêm yết
    expect(a.state).to.eq(State.Open);
    await expect(s.market.connect(s.seller).list(ITEM, 1, 0)).to.be.revertedWith("Reserve must be >= 1");
  });

  it("BID KÍN: số tiền bị khoá bằng chuyển mã hoá, sự kiện không có giá, người ngoài không giải mã được", async () => {
    const s = await setup(); const id = await list(s);
    const tx = await bid(s, id, s.alice, 300n);
    const rc = await tx.wait();
    const ev = rc.logs.map((l: any) => { try { return s.market.interface.parseLog(l); } catch { return null; } }).find((e: any) => e?.name === "BidPlaced");
    expect(ev.args.length).to.eq(2);                       // chỉ (id, bidder): không có số tiền
    expect(await balance(s, s.alice)).to.eq(700n);          // tiền đã vào chợ
    // alice xem được bid của mình
    expect(await fhevm.userDecryptEuint(FhevmType.euint64, await s.market.myBidHandle(id, s.alice.address), s.ma, s.alice)).to.eq(300n);
    // bob, người bán, chủ chợ: KHÔNG đọc được bid của alice, giá cao nhất, hay ví dẫn đầu
    for (const who of [s.bob, s.seller, s.owner]) {
      await expect(fhevm.userDecryptEuint(FhevmType.euint64, await s.market.myBidHandle(id, s.alice.address), s.ma, who)).to.be.rejected;
      await expect(fhevm.userDecryptEuint(FhevmType.euint64, await s.market.finalPriceHandle(id), s.ma, who)).to.be.rejected;
    }
    // ví dẫn đầu chưa thể giải mã công khai trước close
    await expect(fhevm.publicDecrypt([await s.market.winnerHandle(id)])).to.be.rejected;
  });

  it("CLOSE từng phiên: chưa hết giờ thì không đóng được; ai cũng đóng được khi hết giờ; người cao nhất (300) thắng, NFT + tiền (trừ phí 2,5%) chuyển đúng", async () => {
    const s = await setup(); const id = await list(s);
    await bid(s, id, s.alice, 100n); await bid(s, id, s.bob, 300n); await bid(s, id, s.carol, 200n);
    await expect(s.market.close(id, GAS)).to.be.revertedWith("Still bidding");
    await expect(bid(s, id, s.carol, 1n)).to.not.be.reverted;   // còn trong giờ nhận bid (carol bid thêm: tổng 201)

    await toEnd(s, id);
    await expect(bid(s, id, s.alice, 5n)).to.be.revertedWith("Bidding closed");
    await expect(s.market.connect(s.alice).settle(id, "0x", "0x")).to.be.revertedWith("Not closed");
    await s.market.connect(s.carol).close(id, GAS);    // BẤT KỲ AI cũng đóng được
    expect((await s.market.auctionInfo(id)).state).to.eq(State.Closed);
    await expect(bid(s, id, s.alice, 5n)).to.be.reverted;

    const d = await fhevm.publicDecrypt([await s.market.winnerHandle(id)]);
    await s.market.connect(s.alice).settle(id, d.abiEncodedClearValues, d.decryptionProof, GAS);
    const a = await s.market.auctionInfo(id);
    expect(a.state).to.eq(State.Settled); expect(a.winner).to.eq(s.bob.address);
    expect(await s.items.balanceOf(s.bob.address, ITEM)).to.eq(1n);
    expect(await s.items.balanceOf(s.ma, ITEM)).to.eq(0n);
    expect(await balance(s, s.seller)).to.eq(293n);         // 300 - 7 (2,5%)
    expect(await balance(s, s.bob)).to.eq(700n);

    // giá thắng vẫn mã hoá: người bán + người thắng đọc được, người khác thì không
    const fp = await s.market.finalPriceHandle(id);
    expect(await fhevm.userDecryptEuint(FhevmType.euint64, fp, s.ma, s.bob)).to.eq(300n);
    expect(await fhevm.userDecryptEuint(FhevmType.euint64, fp, s.ma, s.seller)).to.eq(300n);
    await expect(fhevm.userDecryptEuint(FhevmType.euint64, fp, s.ma, s.alice)).to.be.rejected;

    // người thua rút lại đủ tiền; người thắng không rút được; không rút 2 lần
    await s.market.connect(s.alice).claimRefund(id, GAS); expect(await balance(s, s.alice)).to.eq(1000n);
    await s.market.connect(s.carol).claimRefund(id, GAS); expect(await balance(s, s.carol)).to.eq(1000n);
    await expect(s.market.connect(s.bob).claimRefund(id, GAS)).to.be.revertedWith("Winner");
    await expect(s.market.connect(s.alice).claimRefund(id, GAS)).to.be.revertedWith("Already refunded");
    await expect(s.market.connect(s.seller).claimRefund(id, GAS)).to.be.revertedWith("No bid");

    // phí chợ: chủ chợ rút được 7
    await s.market.connect(s.owner).withdrawFees(GAS);
    expect(await balance(s, s.owner)).to.eq(7n);
    await expect(s.market.connect(s.alice).withdrawFees(GAS)).to.be.revertedWith("Only owner");
  });

  it("bid thêm = cộng dồn (alice 100 + 250 = 350 vượt bob 300); hoà giá thì người bid TRƯỚC thắng", async () => {
    const s = await setup(); let id = await list(s);
    await bid(s, id, s.alice, 100n); await bid(s, id, s.bob, 300n); await bid(s, id, s.alice, 250n);
    expect(await fhevm.userDecryptEuint(FhevmType.euint64, await s.market.myBidHandle(id, s.alice.address), s.ma, s.alice)).to.eq(350n);
    await closeAndSettle(s, id, s.carol);
    expect((await s.market.auctionInfo(id)).winner).to.eq(s.alice.address);
    expect((await s.market.auctionInfo(id)).bids).to.eq(2);   // alice + bob (bid lại không tăng số ví)

    // hoà: bob bid 200 trước, carol 200 sau → bob thắng
    await s.items.connect(s.alice).setApprovalForAll(s.ma, true);
    await s.market.connect(s.alice).list(ITEM, 1, 10); id = await s.market.auctionCount();
    await bid(s, id, s.bob, 200n); await bid(s, id, s.carol, 200n);
    await closeAndSettle(s, id, s.seller);
    expect((await s.market.auctionInfo(id)).winner).to.eq(s.bob.address);
  });

  it("không ai đạt giá khởi điểm → không bán, NFT về người bán, mọi người rút lại tiền", async () => {
    const s = await setup(); const id = await list(s, 500n);
    await bid(s, id, s.alice, 100n); await bid(s, id, s.bob, 499n);
    await closeAndSettle(s, id, s.carol);
    const a = await s.market.auctionInfo(id);
    expect(a.state).to.eq(State.Settled); expect(a.winner).to.eq(ZERO);
    expect(await s.items.balanceOf(s.seller.address, ITEM)).to.eq(1n);
    expect(await balance(s, s.seller)).to.eq(0n);
    await s.market.connect(s.alice).claimRefund(id, GAS); await s.market.connect(s.bob).claimRefund(id, GAS);
    expect(await balance(s, s.alice)).to.eq(1000n); expect(await balance(s, s.bob)).to.eq(1000n);
  });

  it("bid vượt số dư: chuyển 0, KHÔNG revert (không lộ số dư) và không thể thắng", async () => {
    const s = await setup(); const id = await list(s);
    await bid(s, id, s.alice, 5000n);                        // alice chỉ có 1000
    expect(await balance(s, s.alice)).to.eq(1000n);
    expect(await fhevm.userDecryptEuint(FhevmType.euint64, await s.market.myBidHandle(id, s.alice.address), s.ma, s.alice)).to.eq(0n);
    await bid(s, id, s.bob, 60n);
    await closeAndSettle(s, id, s.carol);
    expect((await s.market.auctionInfo(id)).winner).to.eq(s.bob.address);
  });

  it("quy tắc: người bán không tự bid; chỉ huỷ được khi chưa có bid; phiên huỷ trả NFT", async () => {
    const s = await setup(); const id = await list(s);
    await s.items.connect(s.seller).setApprovalForAll(s.ma, true);
    await expect(bid(s, id, s.seller, 10n)).to.be.revertedWith("Seller cannot bid");
    await bid(s, id, s.alice, 60n);
    await expect(s.market.connect(s.seller).cancel(id)).to.be.revertedWith("Has bids");
    const id2 = await (async () => { await s.items.connect(s.seller).claimTestItem(ITEM + 1); await s.market.connect(s.seller).list(ITEM + 1, 1, 5); return s.market.auctionCount(); })();
    await expect(s.market.connect(s.bob).cancel(id2)).to.be.revertedWith("Only seller");
    await s.market.connect(s.seller).cancel(id2);
    expect(await s.items.balanceOf(s.seller.address, ITEM + 1)).to.eq(1n);
    await expect(bid(s, id2, s.bob, 10n)).to.be.revertedWith("Not open");
  });

  it("mỗi phiên là một máy trạng thái riêng: đóng đúng phiên đã hết giờ, phiên chưa tới giờ vẫn Open; closeMany gom lô, bỏ qua phiên chưa tới giờ, tối đa 20", async () => {
    const s = await setup();
    const a = await list(s, 50n);
    await time.increase(180);   // phiên b mở muộn hơn 3 phút → hết giờ muộn hơn a 3 phút
    await s.items.connect(s.seller).claimTestItem(ITEM + 1);
    await s.market.connect(s.seller).list(ITEM + 1, 1, 50); const b = await s.market.auctionCount();
    await bid(s, a, s.alice, 100n); await bid(s, b, s.bob, 100n);
    await toEnd(s, a);
    await expect(s.market.close(b, GAS)).to.be.revertedWith("Still bidding");           // b còn ~3 phút
    expect(await s.market.closeMany.staticCall([a, b, 999], GAS)).to.eq(1n);            // chỉ a; b chưa tới giờ, 999 không tồn tại → bỏ qua, không revert
    await s.market.connect(s.carol).closeMany([a, b, 999], GAS);
    expect((await s.market.auctionInfo(a)).state).to.eq(State.Closed);
    expect((await s.market.auctionInfo(b)).state).to.eq(State.Open);                     // chưa tới giờ nên không bị đụng
    await expect(s.market.close(a, GAS)).to.be.revertedWith("Not open");                 // đóng rồi
    await expect(s.market.closeMany(Array(21).fill(a), GAS)).to.be.revertedWith("Too many");
    await toEnd(s, b); await s.market.close(b, GAS);
    expect((await s.market.auctionInfo(b)).state).to.eq(State.Closed);
  });

  it("không ai bid: phiên của người bán đóng xong là NFT về người bán ngay (Settled, không cần KMS / settle)", async () => {
    const s = await setup();
    const id = await list(s);
    await toEnd(s, id);
    await s.market.connect(s.carol).close(id, GAS);
    const a = await s.market.auctionInfo(id);
    expect(a.state).to.eq(State.Settled); expect(a.winner).to.eq(ZERO);
    expect(await s.items.balanceOf(s.seller.address, ITEM)).to.eq(1n);
    expect(await s.items.balanceOf(s.ma, ITEM)).to.eq(0n);
  });

  it("danh sách phân trang cho UI", async () => {
    const s = await setup(); await list(s); await list(s).catch(() => {});
    const r = await s.market.getAuctions(1, 10);
    expect(r.ids.length).to.be.greaterThan(0);
    expect(r.tokenIds[0]).to.eq(BigInt(ITEM));
  });
});

describe("Cửa hàng hệ thống (kho mặc định, món đứng yên tới bid đầu tiên)", function () {
  before(function () { if (!fhevm.isMock) this.skip(); });
  const IDS = [27, 28, 29];

  async function shopSetup() {
    const s = await setup();
    for (const id of IDS) await s.items.mint(s.owner.address, id, 100);
    await s.items.setApprovalForAll(s.ma, true);
    await s.market.stockShop(IDS, 100, [10n, 20n, 30n]);
    return s;
  }

  it("chỉ chủ chợ nạp kho; kho nhận đúng 100 bản / món và giá khởi điểm", async () => {
    const s = await shopSetup();
    for (const id of IDS) { expect(await s.market.shopStock(id)).to.eq(100n); expect(await s.items.balanceOf(s.ma, id)).to.eq(100n); }
    expect(await s.market.shopReserve(29)).to.eq(30n);
    await expect(s.market.connect(s.alice).stockShop(IDS, 1, [1n, 1n, 1n])).to.be.revertedWith("Only owner");
    await expect(s.market.stockShop(IDS, 1, [1n])).to.be.revertedWith("Bad input");
    const l = await s.market.shopList(); expect(l.tokenIds.length).to.eq(3);
    expect(l.openable.every(Boolean)).to.eq(true);          // cả 3 món đang đứng yên (đang bán)
    expect(await s.market.auctionCount()).to.eq(0n);         // nạp kho KHÔNG mở phiên nào
  });

  it("bidShop: món đứng yên không tốn giao dịch; bid ĐẦU TIÊN mở phiên (1 bản) + bắt đầu đồng hồ 5 phút; người bid sau vào cùng phiên", async () => {
    const s = await shopSetup();
    await time.increase(3600);                                // đứng yên bao lâu cũng không có phiên / đồng hồ nào
    expect(await s.market.auctionCount()).to.eq(0n);
    await expect(bidShop(s, 999, s.alice, 5n)).to.be.revertedWith("Not in shop");
    const id = await bidShop(s, 27, s.alice, 40n);            // món 27, giá khởi điểm 10
    expect(id).to.eq(1n); expect(await s.market.auctionCount()).to.eq(1n);
    const a = await s.market.auctionInfo(1);
    expect(a.seller).to.eq(s.ma); expect(a.qty).to.eq(1n); expect(a.reserve).to.eq(10n); expect(a.state).to.eq(State.Open); expect(a.bids).to.eq(1n);
    expect(a.endsAt - BigInt(await time.latest())).to.eq(300n);   // 5 phút kể từ bid ĐẦU TIÊN
    expect(await s.market.shopStock(27)).to.eq(99n);
    expect(await s.market.shopLive(28)).to.eq(0n);            // món khác vẫn đứng yên
    const id2 = await bidShop(s, 27, s.bob, 25n);             // người thứ hai vào CÙNG phiên, không mở phiên mới
    expect(id2).to.eq(1n); expect(await s.market.auctionCount()).to.eq(1n);
    expect((await s.market.auctionInfo(1)).bids).to.eq(2n);
    expect(await s.market.shopStock(27)).to.eq(99n);
    const l = await s.market.shopList(); const i27 = l.tokenIds.findIndex((x: bigint) => x === 27n);
    expect(l.openable[i27]).to.eq(false);                     // đang có phiên chạy → không còn "đứng yên"
    await toEnd(s, 1n);
    await expect(bidShop(s, 27, s.carol, 5n)).to.be.revertedWith("Bidding closed");   // hết giờ mà chưa đóng: chờ close + settle, không mở phiên chồng
  });

  it("bán được: người thắng nhận 1 bản, toàn bộ giá thắng vào quỹ chủ chợ; xong thì món đứng yên lại, bid kế tiếp mở phiên mới (kho 98)", async () => {
    const s = await shopSetup();
    const id = await bidShop(s, 27, s.alice, 40n);             // món 27, giá khởi điểm 10
    await bid(s, id, s.bob, 25n);
    await expect(bid(s, id, s.carol, 1n)).to.not.be.reverted;
    await closeAndSettle(s, id, s.carol);
    const a = await s.market.auctionInfo(id);
    expect(a.winner).to.eq(s.alice.address);
    expect(await s.items.balanceOf(s.alice.address, 27)).to.eq(1n);
    expect(await s.items.balanceOf(s.ma, 27)).to.eq(99n);          // kho còn 99 bản trong contract
    expect(await s.market.shopStock(27)).to.eq(99n);
    expect(await fhevm.userDecryptEuint(FhevmType.euint64, await s.market.finalPriceHandle(id), s.ma, s.alice)).to.eq(40n);
    await s.market.connect(s.bob).claimRefund(id, GAS); expect(await balance(s, s.bob)).to.eq(1000n);
    await s.market.withdrawFees(GAS); expect(await balance(s, s.owner)).to.eq(40n);    // 100% (không trừ phí)
    const l = await s.market.shopList(); const i27 = l.tokenIds.findIndex((x: bigint) => x === 27n);
    expect(l.openable[i27]).to.eq(true);                           // 27 đứng yên trở lại
    const id2 = await bidShop(s, 27, s.bob, 11n);
    expect(id2).to.eq(2n); expect(await s.market.shopStock(27)).to.eq(98n);
  });

  it("không ai đạt giá khởi điểm: bản đó quay về kho (không mất hàng), món đứng yên lại", async () => {
    const s = await shopSetup();
    const id = await bidShop(s, 27, s.alice, 9n);                   // < reserve 10
    await closeAndSettle(s, id, s.carol);
    expect((await s.market.auctionInfo(id)).winner).to.eq(ZERO);
    expect(await s.market.shopStock(27)).to.eq(100n);
    expect(await s.items.balanceOf(s.ma, 27)).to.eq(100n);
    await s.market.connect(s.alice).claimRefund(id, GAS); expect(await balance(s, s.alice)).to.eq(1000n);
    const l = await s.market.shopList(); expect(l.openable[l.tokenIds.findIndex((x: bigint) => x === 27n)]).to.eq(true);
  });

  it("phiên chưa settle (Closed) thì món chưa bid mới được; kho cạn thì dừng", async () => {
    const s = await shopSetup();
    const id = await bidShop(s, 27, s.alice, 50n);
    await toEnd(s, id); await s.market.close(id, GAS);
    expect((await s.market.auctionInfo(id)).state).to.eq(State.Closed);
    await expect(bidShop(s, 27, s.bob, 5n)).to.be.revertedWith("Not open");   // phiên cũ đang Closed → chờ settle
    const l0 = await s.market.shopList(); expect(l0.openable[l0.tokenIds.findIndex((x: bigint) => x === 27n)]).to.eq(false);
    // kho 1 bản: bán xong thì hết
    await s.items.mint(s.owner.address, 40, 1);
    await s.market.stockShop([40], 1, [5n]);
    const id40 = await bidShop(s, 40, s.bob, 6n);
    expect(await s.market.shopStock(40)).to.eq(0n);
    await closeAndSettle(s, id40, s.carol);
    await expect(bidShop(s, 40, s.alice, 6n)).to.be.revertedWith("Sold out");
    const l = await s.market.shopList(); const i = l.tokenIds.findIndex((x: bigint) => x === 40n);
    expect(l.openable[i]).to.eq(false);
  });

  it("danh sách phiên liên quan tới ví (đăng bán + đã bid) cho UI; người bán thường vẫn trả phí 2,5%", async () => {
    const s = await shopSetup();
    const id = await list(s, 50n, 2);                               // người chơi đăng (id 1)
    await bid(s, id, s.alice, 100n);
    const sid = await bidShop(s, 27, s.alice, 20n);                 // phiên shop (id 2) do bid đầu tiên mở
    expect(sid).to.eq(2n); await bid(s, sid, s.alice, 5n);
    expect(await s.market.involvedCount(s.seller.address)).to.eq(1n);
    expect(await s.market.involvedCount(s.alice.address)).to.eq(2n);   // bid lại không thêm
    const ids = await s.market.involvedIds(s.alice.address, 0, 10);
    expect(ids.map((x: bigint) => Number(x))).to.deep.eq([1, 2]);
    expect((await s.market.involvedIds(s.alice.address, 5, 10)).length).to.eq(0);
    await closeAndSettle(s, id, s.carol);
    expect(await balance(s, s.seller)).to.eq(98n);                  // 100 − floor(2,5) = 98
  });

  it("kho mặc định đầy đủ như deploy: mintBatch + stockShop cho MỌI món bán được trong catalog (100 bản / món); không mở phiên nào; bid đầu tiên của một món nằm trong giới hạn gas", async () => {
    const s = await setup();
    // cùng cách scripts/shop.mjs đọc catalog: bỏ món miễn phí
    const src = fs.readFileSync(path.resolve(__dirname, "../../src/profile/catalog.ts"), "utf8").split(/\r?\n/);
    const ids: number[] = [];
    for (const l of src) { const m = /^\s*I\("([^"]+)",\s*"(\w+)",\s*(\d+),\s*"(\w+)"/.exec(l); if (m && !/free:\s*true/.test(l)) ids.push(Number(m[3])); }
    expect(ids.length).to.be.greaterThan(30);
    await expect(s.items.connect(s.alice).mintBatch(s.owner.address, ids, 100)).to.be.revertedWith("Not a minter");
    await s.items.mintBatch(s.owner.address, ids, 100);
    await s.items.setApprovalForAll(s.ma, true);
    await s.market.stockShop(ids, 100, ids.map(() => 1_000_000n), { gasLimit: 400_000n + 120_000n * BigInt(ids.length) });
    for (const id of [ids[0], ids[ids.length - 1]]) { expect(await s.market.shopStock(id)).to.eq(100n); expect(await s.items.balanceOf(s.ma, id)).to.eq(100n); }
    expect(await s.market.auctionCount()).to.eq(0n);              // chưa tốn giao dịch mở phiên nào, dù có bao nhiêu món
    const l = await s.market.shopList(); expect(l.openable.every(Boolean)).to.eq(true); expect(l.tokenIds.length).to.eq(ids.length);
    const e = await fhevm.createEncryptedInput(s.ma, s.alice.address).add64(1_000_000n).encrypt();
    const rc = await (await s.market.connect(s.alice).bidShop(ids[0], e.handles[0], e.inputProof, { gasLimit: 15_000_000n })).wait();
    expect(rc.gasUsed).to.be.lessThan(15_000_000n);
    expect(await s.market.auctionCount()).to.eq(1n);              // chỉ món vừa có bid mới có phiên
    console.log(`      (${ids.length} món đứng yên; bid đầu tiên mở phiên + bid tốn ${rc.gasUsed} gas)`);
  });

  it("scripts/shop.mjs stockShop (đúng code deploy dùng): đúc + nạp kho cho mọi món, KHÔNG mở phiên nào (món đứng yên)", async () => {
    const s = await setup();
    const imp = new Function("p", "return import(p)") as (p: string) => Promise<any>;
    const mod = await imp("file://" + path.resolve(__dirname, "../../scripts/shop.mjs"));
    const cat = await mod.stockShop(s.owner, await s.items.getAddress(), s.ma, { items: s.items.interface.fragments, market: s.market.interface.fragments }, 100, () => {}, path.resolve(__dirname, "../../src/profile/catalog.ts"));
    expect(await s.market.auctionCount()).to.eq(0n);
    expect(await s.market.shopStock(cat[0].tokenId)).to.eq(100n);
    const l = await s.market.shopList(); expect(l.tokenIds.length).to.eq(cat.length); expect(l.openable.every(Boolean)).to.eq(true);
    // chạy lại với qty = 0 chỉ cập nhật giá, không đổi kho
    await mod.stockShop(s.owner, await s.items.getAddress(), s.ma, { items: s.items.interface.fragments, market: s.market.interface.fragments }, 0, () => {}, path.resolve(__dirname, "../../src/profile/catalog.ts"));
    expect(await s.market.shopStock(cat[0].tokenId)).to.eq(100n);
    expect(await s.market.auctionCount()).to.eq(0n);
  });
});
