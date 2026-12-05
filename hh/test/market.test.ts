import { ethers, fhevm } from "hardhat";
import { expect } from "chai";
import { FhevmType } from "@fhevm/hardhat-plugin";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import { GAS } from "./helpers";

const FUTURE = 2n ** 47n;
const HOUR = 3600;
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
async function list(s: S, reserve = 50n, hours = 2) {
  await s.market.connect(s.seller).list(ITEM, 1, reserve, hours);
  return s.market.auctionCount() as Promise<bigint>;
}
/** Mốc giờ (epoch) mà phiên `id` kết thúc. */
const epochOf = async (s: S, id: bigint) => (await s.market.auctionInfo(id)).endsAt / BigInt(HOUR);
async function toEnd(s: S, id: bigint) { await time.increaseTo(Number((await s.market.auctionInfo(id)).endsAt)); }
async function closeAndSettle(s: S, id: bigint, by: any) {
  await toEnd(s, id);
  await s.market.connect(by).snapshot(await epochOf(s, id), 50, GAS);
  const d = await fhevm.publicDecrypt([await s.market.winnerHandle(id)]);
  return s.market.connect(by).settle(id, d.abiEncodedClearValues, d.decryptionProof, GAS);
}

describe("Chợ đấu giá kín (FHE, cUSDT, ERC-1155)", function () {
  before(function () { if (!fhevm.isMock) this.skip(); });

  it("niêm yết khoá vật phẩm vào chợ; phiên kết thúc đúng mốc giờ tròn", async () => {
    const s = await setup();
    const id = await list(s, 50n, 3);
    expect(await s.items.balanceOf(s.ma, ITEM)).to.eq(1n);
    expect(await s.items.balanceOf(s.seller.address, ITEM)).to.eq(0n);
    const a = await s.market.auctionInfo(id);
    expect(a.endsAt % BigInt(HOUR)).to.eq(0n);
    expect(a.state).to.eq(State.Open);
    await expect(s.market.connect(s.seller).list(ITEM, 1, 0, 3)).to.be.revertedWith("Reserve must be >= 1");
    await expect(s.market.connect(s.seller).list(ITEM, 1, 5, 1)).to.be.revertedWith("Bad duration");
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
    // ví dẫn đầu chưa thể giải mã công khai trước snapshot
    await expect(fhevm.publicDecrypt([await s.market.winnerHandle(id)])).to.be.rejected;
  });

  it("SNAPSHOT theo giờ: chưa tới mốc thì không chốt được; người cao nhất (300) thắng, NFT + tiền (trừ phí 2,5%) chuyển đúng", async () => {
    const s = await setup(); const id = await list(s);
    await bid(s, id, s.alice, 100n); await bid(s, id, s.bob, 300n); await bid(s, id, s.carol, 200n);
    await expect(s.market.snapshot(await epochOf(s, id), 50, GAS)).to.be.revertedWith("Epoch not over");
    await expect(bid(s, id, s.carol, 1n)).to.not.be.reverted;   // còn trong giờ nhận bid (carol bid thêm: tổng 201)

    await toEnd(s, id);
    await expect(bid(s, id, s.alice, 5n)).to.be.revertedWith("Bidding closed");
    await expect(s.market.connect(s.alice).settle(id, "0x", "0x")).to.be.revertedWith("Not closed");
    await s.market.connect(s.carol).snapshot(await epochOf(s, id), 50, GAS);    // BẤT KỲ AI cũng chốt được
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
    await s.market.connect(s.alice).list(ITEM, 1, 10, 2); id = await s.market.auctionCount();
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
    const id2 = await (async () => { await s.items.connect(s.seller).claimTestItem(ITEM + 1); await s.market.connect(s.seller).list(ITEM + 1, 1, 5, 2); return s.market.auctionCount(); })();
    await expect(s.market.connect(s.bob).cancel(id2)).to.be.revertedWith("Only seller");
    await s.market.connect(s.seller).cancel(id2);
    expect(await s.items.balanceOf(s.seller.address, ITEM + 1)).to.eq(1n);
    await expect(bid(s, id2, s.bob, 10n)).to.be.revertedWith("Not open");
  });

  it("chốt theo GIỜ: mỗi mốc giờ chốt đúng các phiên của mốc đó (theo lô), phiên sau chưa bị đụng", async () => {
    const s = await setup();
    const a = await list(s, 50n, 2);
    await s.items.connect(s.seller).claimTestItem(ITEM + 1);
    await s.market.connect(s.seller).list(ITEM + 1, 1, 50, 4); const b = await s.market.auctionCount();
    await bid(s, a, s.alice, 100n); await bid(s, b, s.bob, 100n);
    const ea = await epochOf(s, a), eb = await epochOf(s, b);
    expect(eb - ea).to.eq(2n);
    await toEnd(s, a);
    await s.market.snapshot(ea, 50, GAS);
    expect((await s.market.auctionInfo(a)).state).to.eq(State.Closed);
    expect((await s.market.auctionInfo(b)).state).to.eq(State.Open);        // chưa tới giờ
    await expect(s.market.snapshot(eb, 50, GAS)).to.be.revertedWith("Epoch not over");
    const ei = await s.market.epochInfo(ea); expect(ei.total).to.eq(1n); expect(ei.cursor).to.eq(1n);
  });

  it("danh sách phân trang cho UI", async () => {
    const s = await setup(); await list(s); await list(s).catch(() => {});
    const r = await s.market.getAuctions(1, 10);
    expect(r.ids.length).to.be.greaterThan(0);
    expect(r.tokenIds[0]).to.eq(BigInt(ITEM));
  });
});
