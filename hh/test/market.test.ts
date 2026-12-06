import { ethers, fhevm } from "hardhat";
import { expect } from "chai";
import { FhevmType } from "@fhevm/hardhat-plugin";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import { GAS } from "./helpers";
import fs from "fs";
import path from "path";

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

describe("Cửa hàng hệ thống (kho mặc định, phiên tự mở)", function () {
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
    expect(await s.market.shopPending()).to.eq(3n);
  });

  it("openShop: AI CŨNG gọi được; mở 1 phiên (1 bản) cho mỗi món, không mở trùng khi phiên đang chạy", async () => {
    const s = await shopSetup();
    expect(await s.market.connect(s.alice).openShop.staticCall(2)).to.eq(2n);
    await s.market.connect(s.alice).openShop(2, GAS);
    expect(await s.market.auctionCount()).to.eq(2n);
    const a = await s.market.auctionInfo(1);
    expect(a.seller).to.eq(s.ma); expect(a.qty).to.eq(1n); expect(a.reserve).to.eq(10n); expect(a.state).to.eq(State.Open);
    expect(a.endsAt % BigInt(HOUR)).to.eq(0n);
    expect(await s.market.shopStock(27)).to.eq(99n);
    expect(await s.market.shopPending()).to.eq(1n);
    await s.market.connect(s.bob).openShop(10, GAS);              // chỉ còn món thứ 3
    expect(await s.market.auctionCount()).to.eq(3n);
    expect(await s.market.connect(s.bob).openShop.staticCall(10)).to.eq(0n);
    expect(await s.market.shopPending()).to.eq(0n);
  });

  it("bán được: người thắng nhận 1 bản, toàn bộ giá thắng vào quỹ chủ chợ; xong thì mở phiên kế tiếp (kho 98)", async () => {
    const s = await shopSetup();
    await s.market.openShop(1, GAS);                               // món 27, giá khởi điểm 10
    await bid(s, 1, s.alice, 40n); await bid(s, 1, s.bob, 25n);
    await expect(bid(s, 1, s.carol, 1n)).to.not.be.reverted;
    await closeAndSettle(s, 1n, s.carol);
    const a = await s.market.auctionInfo(1);
    expect(a.winner).to.eq(s.alice.address);
    expect(await s.items.balanceOf(s.alice.address, 27)).to.eq(1n);
    expect(await s.items.balanceOf(s.ma, 27)).to.eq(99n);          // kho còn 99 bản trong contract
    expect(await s.market.shopStock(27)).to.eq(99n);
    expect(await fhevm.userDecryptEuint(FhevmType.euint64, await s.market.finalPriceHandle(1), s.ma, s.alice)).to.eq(40n);
    await s.market.connect(s.bob).claimRefund(1, GAS); expect(await balance(s, s.bob)).to.eq(1000n);
    await s.market.withdrawFees(GAS); expect(await balance(s, s.owner)).to.eq(40n);    // 100% (không trừ phí)
    expect(await s.market.shopPending()).to.eq(3n);                // 27 mở lại được; 28 và 29 chưa từng mở
    await s.market.openShop(1, GAS);
    expect(await s.market.shopLive(27)).to.eq(await s.market.auctionCount());
  });

  it("không ai đạt giá khởi điểm: bản đó quay về kho (không mất hàng), phiên mới mở lại được", async () => {
    const s = await shopSetup();
    await s.market.openShop(1, GAS);
    await bid(s, 1, s.alice, 9n);                                   // < reserve 10
    await closeAndSettle(s, 1n, s.carol);
    expect((await s.market.auctionInfo(1)).winner).to.eq(ZERO);
    expect(await s.market.shopStock(27)).to.eq(100n);
    expect(await s.items.balanceOf(s.ma, 27)).to.eq(100n);
    await s.market.connect(s.alice).claimRefund(1, GAS); expect(await balance(s, s.alice)).to.eq(1000n);
    expect(await s.market.connect(s.bob).openShop.staticCall(1)).to.eq(1n);
  });

  it("phiên chưa settle (Closed) thì chưa mở phiên mới cho món đó; kho cạn thì dừng", async () => {
    const s = await shopSetup();
    await s.market.openShop(1, GAS);
    await bid(s, 1, s.alice, 50n);
    await toEnd(s, 1n); await s.market.snapshot(await epochOf(s, 1n), 50, GAS);
    expect((await s.market.auctionInfo(1)).state).to.eq(State.Closed);
    expect(await s.market.shopPending()).to.eq(2n);                 // 27 đang Closed → chưa mở lại
    // kho 1 bản: bán xong thì hết
    await s.items.mint(s.owner.address, 40, 1);
    await s.market.stockShop([40], 1, [5n]);
    await s.market.openShop(10, GAS);
    expect(await s.market.shopStock(40)).to.eq(0n);
    const id40 = await s.market.shopLive(40);
    await bid(s, id40, s.bob, 6n); await closeAndSettle(s, id40, s.carol);
    expect(await s.market.connect(s.alice).openShop.staticCall(10)).to.be.lessThan(3n);
    const l = await s.market.shopList(); const i = l.tokenIds.findIndex((x: bigint) => x === 40n);
    expect(l.openable[i]).to.eq(false);
  });

  it("danh sách phiên liên quan tới ví (đăng bán + đã bid) cho UI; người bán thường vẫn trả phí 2,5%", async () => {
    const s = await shopSetup();
    const id = await list(s, 50n, 2);                               // người chơi đăng (id 1)
    await s.market.openShop(1, GAS);                                // phiên shop (id 2)
    await bid(s, id, s.alice, 100n); await bid(s, 2, s.alice, 20n); await bid(s, 2, s.alice, 5n);
    expect(await s.market.involvedCount(s.seller.address)).to.eq(1n);
    expect(await s.market.involvedCount(s.alice.address)).to.eq(2n);   // bid lại không thêm
    const ids = await s.market.involvedIds(s.alice.address, 0, 10);
    expect(ids.map((x: bigint) => Number(x))).to.deep.eq([1, 2]);
    expect((await s.market.involvedIds(s.alice.address, 5, 10)).length).to.eq(0);
    await closeAndSettle(s, id, s.carol);
    expect(await balance(s, s.seller)).to.eq(98n);                  // 100 − floor(2,5) = 98
  });

  it("kho mặc định đầy đủ như deploy: mintBatch + stockShop cho MỌI món bán được trong catalog (100 bản / món), mở phiên theo lô 5 trong giới hạn gas", async () => {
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
    expect(await s.market.shopPending()).to.eq(BigInt(ids.length));
    let batches = 0, maxGas = 0n;
    while ((await s.market.shopPending()) > 0n) {
      const rc = await (await s.market.connect(s.alice).openShop(5, { gasLimit: 14_000_000n })).wait();
      maxGas = rc.gasUsed > maxGas ? rc.gasUsed : maxGas; batches++;
    }
    expect(batches).to.eq(Math.ceil(ids.length / 5));
    expect(await s.market.auctionCount()).to.eq(BigInt(ids.length));
    expect(maxGas).to.be.lessThan(14_000_000n);
    console.log(`      (${ids.length} món → ${batches} giao dịch mở phiên, tối đa ${maxGas} gas / giao dịch)`);
  });

  it("scripts/shop.mjs stockShop (đúng code deploy dùng): đúc + nạp + MỞ LUÔN phiên đầu tiên cho mọi món", async () => {
    const s = await setup();
    const imp = new Function("p", "return import(p)") as (p: string) => Promise<any>;
    const mod = await imp("file://" + path.resolve(__dirname, "../../scripts/shop.mjs"));
    const cat = await mod.stockShop(s.owner, await s.items.getAddress(), s.ma, { items: s.items.interface.fragments, market: s.market.interface.fragments }, 100, () => {}, path.resolve(__dirname, "../../src/profile/catalog.ts"));
    expect(await s.market.shopPending()).to.eq(0n);
    expect(await s.market.auctionCount()).to.eq(BigInt(cat.length));
    expect(await s.market.shopStock(cat[0].tokenId)).to.eq(99n);
    const a = await s.market.auctionInfo(1); expect(a.seller).to.eq(s.ma); expect(a.state).to.eq(State.Open);
    // chạy lại với qty = 0 không mở thêm gì (đã đủ phiên)
    await mod.stockShop(s.owner, await s.items.getAddress(), s.ma, { items: s.items.interface.fragments, market: s.market.interface.fragments }, 0, () => {}, path.resolve(__dirname, "../../src/profile/catalog.ts"));
    expect(await s.market.auctionCount()).to.eq(BigInt(cat.length));
  });
});

