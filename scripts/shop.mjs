// Cửa hàng hệ thống của chợ đấu giá: nạp kho mặc định (mỗi món bán được 100 bản) vào ItemAuction.
//  · deploy.mjs gọi stockShop() ngay sau khi triển khai.
//  · node scripts/shop.mjs check  → chẩn đoán (kho, số món đang đứng yên, số phiên). KHÔNG còn bước "mở phiên": món shop đứng yên tới bid đầu tiên (xem ItemAuction.bidShop).
//  · Nạp thêm / đổi giá sau này:  node scripts/shop.mjs [số bản mỗi món]   (đọc src/config/deployment.json + .env)
//    ví trong PRIVATE_KEY phải là chủ chợ (ví đã deploy); mỗi lần chạy đúc thêm đúng số bản đó rồi nạp vào kho.
// Món miễn phí (free: true) ai cũng có sẵn nên KHÔNG bán. Giá khởi điểm theo độ hiếm (cUSDT, 6 chữ số thập phân) — chỉnh ở PRICE.
import fs from "fs";
import path from "path";
import { ethers } from "ethers";

const UNIT = 1_000_000n;
export const PRICE = { common: 1n, uncommon: 5n, rare: 15n, epic: 50n, legendary: 150n };   // × UNIT

/** Đọc src/profile/catalog.ts + src/items (mọi thư mục con) (mỗi món một dòng `I("id", "slot", tokenId, "rarity", …, { free: true … })`) → các món có thể bán. */
export function shopCatalog(file = "src/profile/catalog.ts", only = null) {
  const out = [];
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = /^\s*I\("([^"]+)",\s*"(\w+)",\s*(\d+),\s*"(\w+)"/.exec(line);
    if (!m) continue;
    if (/free:\s*true/.test(line)) continue;
    if (only && !only(Number(m[3]))) continue;   // chỉ nạp một phần danh mục (vd. món mới)
    if (!(m[4] in PRICE)) throw new Error(`Độ hiếm lạ "${m[4]}" ở món ${m[1]}`);
    out.push({ id: m[1], slot: m[2], tokenId: Number(m[3]), rarity: m[4] });
  }
  // Món riêng từng tệp: src/items/**/*.ts — mỗi tệp có 1 dòng `export const meta … = { id: "…", slot: "…", tokenId: N, rarity: "…", … }`
  const walk = (d) => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith(".ts") ? [path.join(d, e.name)] : []) : [];
  for (const f of walk(path.join(path.dirname(file), "..", "items")).sort()) {
    for (const line of fs.readFileSync(f, "utf8").split(/\r?\n/)) {
      const m = /export const meta\b.*?\bid:\s*"([^"]+)",\s*slot:\s*"(\w+)",\s*tokenId:\s*(\d+),\s*rarity:\s*"(\w+)"/.exec(line);
      if (!m) continue;
      if (only && !only(Number(m[3]))) continue;
      if (!(m[4] in PRICE)) throw new Error(`Độ hiếm lạ "${m[4]}" ở món ${m[1]}`);
      out.push({ id: m[1], slot: m[2], tokenId: Number(m[3]), rarity: m[4] });
    }
  }
  const seen = new Set();   // thư mục src/items/item là bản sao cũ → cùng tokenId xuất hiện 2 lần: chỉ giữ một
  return out.filter((c) => !seen.has(c.tokenId) && seen.add(c.tokenId));
}

/** Gửi nhiều giao dịch liên tục từ một ví bằng CỬA SỔ TRƯỢT: đánh số nonce liên tiếp (base, base+1, …) rồi gửi ngay, không chờ xác nhận từng cái;
 *  chỉ khi đang có `win` giao dịch chưa xác nhận mới chờ cái cũ nhất xong rồi gửi tiếp. Cuối cùng chờ nốt phần còn lại.
 *  (Bản cũ gửi từng nhóm 3 → chờ cả nhóm xong mới gửi nhóm sau → mỗi nhóm tốn ≥ 1 khối Sepolia ~12s nối đuôi nhau.)
 *  Ví chỉ có một dãy nonce nên giao dịch vẫn được thực thi đúng thứ tự, nhưng nhiều giao dịch nằm chung một khối.
 *  SHOP_PARALLEL = cỡ cửa sổ khi nạp kho (mặc định 10; đặt 1 để chạy tuần tự như cũ). Nếu node báo "insufficient funds" thì giảm số này (mỗi giao dịch chờ cần đủ ETH cho gasLimit × giá gas).
 *  Mỗi giao dịch chờ tối đa 4 phút — kẹt hơn thế thì báo lỗi rõ ràng (chạy lại bằng `node scripts/shop.mjs 0` để chỉ cập nhật, hoặc `node scripts/shop.mjs new`) thay vì treo mãi. */
const PAR = Math.max(1, Number(process.env.SHOP_PARALLEL || 10)), TMO = 240_000;
export async function sendAll(signer, jobs, log, win = PAR) {
  if (!jobs.length) return;
  const base = await signer.getNonce("pending"), inflight = [];
  const settle = async ({ tx, label }) => {
    try { await tx.wait(1, TMO); }
    catch (e) {
      const why = e?.code === "TIMEOUT" ? "chưa được xác nhận sau 4 phút — có thể kẹt vì phí gas thấp" : "bị từ chối / revert";
      throw new Error(`giao dịch "${label}" (${tx.hash}) ${why}. Xem trên sepolia.etherscan.io rồi chạy lại: node scripts/shop.mjs check. Gốc: ${e?.shortMessage || e?.message || e}`);
    }
    log("  ✓ " + label);
  };
  for (let i = 0; i < jobs.length; i++) {
    if (inflight.length >= win) await settle(inflight.shift());   // cửa sổ đầy → chờ cái cũ nhất
    inflight.push({ tx: await jobs[i].fn(base + i), label: jobs[i].label });
  }
  while (inflight.length) await settle(inflight.shift());
}

/** Đúc `qty` bản mỗi món cho chủ chợ rồi nạp vào kho shop + đặt giá khởi điểm. Chợ có hàng NGAY (món đứng yên "đang bán"); phiên 5 phút chỉ mở khi có bid đầu tiên,
 *  nên không tốn thêm giao dịch nào. `qty = 0`: chỉ cập nhật giá. `owner` là ethers.Wallet đã nối provider. */
export async function stockShop(owner, itemsAddr, marketAddr, abis, qty = 100, log = console.log, catalogFile, only = null) {
  const cat = shopCatalog(catalogFile, only), ids = cat.map((c) => c.tokenId), prices = cat.map((c) => PRICE[c.rarity] * UNIT);
  const items = new ethers.Contract(itemsAddr, abis.items, owner), market = new ethers.Contract(marketAddr, abis.market, owner);
  const send = async (label, p) => { const tx = await p; await tx.wait(); log("  ✓ " + label); };
  if (qty > 0) {
    // chỉ đúc phần còn thiếu (chạy lại sau lỗi không đúc trùng): ví chủ chợ cần có sẵn `qty` bản mỗi món trước khi nạp
    const bal = await items.balanceOfBatch(ids.map(() => owner.address), ids), need = new Map();
    ids.forEach((id, i) => { const n = qty - Number(bal[i]); if (n > 0) need.set(n, [...(need.get(n) ?? []), id]); });
    for (const [n, list] of need) await send(`đúc ${n} bản × ${list.length} món`, items.mintBatch(owner.address, list, n));
    if (!(await items.isApprovedForAll(owner.address, marketAddr))) await send("cho chợ nhận vật phẩm", items.setApprovalForAll(marketAddr, true));
  }
  // nạp theo lô nhỏ: trên Sepolia mỗi món tốn nhiều gas hơn nhiều so với máy thử, một giao dịch 40 món sẽ hết gas
  const BATCH = 5, jobs = [];
  for (let i = 0; i < ids.length; i += BATCH) {
    const end = Math.min(ids.length, i + BATCH);
    jobs.push({ label: `nạp kho + giá khởi điểm (${end}/${ids.length} món)`, fn: (nonce) => market.stockShop(ids.slice(i, end), qty, prices.slice(i, end), { gasLimit: 6_000_000n, nonce }) });
  }
  await sendAll(owner, jobs, log);   // các lô nạp kho gửi song song (xem sendAll)
  log(`  ✓ shop: ${ids.length} món đang bán (đứng yên tới bid đầu tiên)`);
  return cat;
}

// chạy trực tiếp:  node scripts/shop.mjs [qty]
if (process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("scripts/shop.mjs")) {
  await import("dotenv/config");
  const D = JSON.parse(fs.readFileSync("src/config/deployment.json", "utf8"));
  if (!D.modules?.items || !D.modules?.market) { console.error("Chưa deploy chợ (deployment.json không có items/market)."); process.exit(1); }
  const pk = (process.env.PRIVATE_KEY || "").trim().replace(/^["']|["']$/g, "").replace(/^(?!0x)/, "0x");
  if (pk.length < 10) { console.error("Thiếu PRIVATE_KEY trong .env"); process.exit(1); }
  const owner = new ethers.Wallet(pk, new ethers.JsonRpcProvider(process.env.RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com"));
  const arg = process.argv[2] || "";
  const market = new ethers.Contract(D.modules.market, D.abis.market, owner);
  if (arg === "check") {   // chẩn đoán: kho + số phiên trên chain
    console.log("Chợ:", D.modules.market, "· ví:", owner.address);
    try {
      const l = await market.shopList();
      console.log(`Kho shop: ${l.tokenIds.length} món · tổng ${l.stocks.reduce((a, b) => a + Number(b), 0)} bản · đang đứng yên (chờ bid đầu tiên): ${l.openable.filter(Boolean).length}`);
    } catch (e) { console.log("✗ shopList lỗi — contract chợ này là BẢN CŨ (chưa có shop). Deploy lại bằng CHAY.bat fresh.", String(e?.shortMessage || e?.message || e).slice(0, 120)); }
    console.log("Tổng số phiên đấu giá:", String(await market.auctionCount()));
    process.exit(0);
  }
  if (arg === "open") { console.log("✓ Không còn bước mở phiên: món shop tự mở phiên khi có bid đầu tiên. Việc đóng + settle do keeper lo:  npm run keeper"); process.exit(0); }
  if (arg === "new") {   // chỉ nạp các món MỚI trong catalog (chưa có trong kho chợ) — dùng sau khi thêm vật phẩm mới, không nạp trùng món cũ
    const have = new Set((await market.shopList()).tokenIds.map(Number)), qn = Number(process.argv[3] || process.env.SHOP_QTY || 100);
    const fresh = shopCatalog().filter((c) => !have.has(c.tokenId));
    if (!fresh.length) { console.log("✓ Không có món mới — chợ đã đủ."); process.exit(0); }
    console.log(`Món mới: ${fresh.length} (${fresh.map((c) => c.id).join(", ")}) × ${qn} bản`);
    await stockShop(owner, D.modules.items, D.modules.market, D.abis, qn, console.log, undefined, (id) => !have.has(id));
    console.log("✓ Đã nạp món mới vào chợ."); process.exit(0);
  }
  const qty = Number(arg || process.env.SHOP_QTY || 100);
  if (!Number.isInteger(qty) || qty < 0) { console.error("Dùng: node scripts/shop.mjs [số bản | new [số bản] | check]"); process.exit(1); }
  const cat = await stockShop(owner, D.modules.items, D.modules.market, D.abis, qty);
  console.log(`✓ Shop có ${cat.length} món, mỗi món +${qty} bản.`);
}
