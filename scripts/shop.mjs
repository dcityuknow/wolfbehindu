// Cửa hàng hệ thống của chợ đấu giá: nạp kho mặc định (mỗi món bán được 100 bản) vào ItemAuction.
//  · deploy.mjs gọi stockShop() ngay sau khi triển khai.
//  · node scripts/shop.mjs check  → chẩn đoán (kho, số phiên); node scripts/shop.mjs open → chỉ mở các phiên còn thiếu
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

/** Gửi nhiều giao dịch CÙNG LÚC từ một ví: đánh số nonce liên tiếp rồi gửi hết, sau đó mới chờ xác nhận (thay vì gửi 1 → chờ 1 → gửi 1…).
 *  Ví chỉ có một dãy nonce nên giao dịch vẫn được thực thi theo thứ tự, nhưng nhiều giao dịch nằm chung một khối → nhanh gấp ~SHOP_PARALLEL lần. Mặc định 3; SHOP_PARALLEL=1 để tắt.
 *  Mỗi giao dịch chờ tối đa 4 phút — kẹt hơn thế thì báo lỗi rõ ràng (chạy lại bằng `node scripts/shop.mjs open`) thay vì treo mãi. */
const PAR = Math.max(1, Number(process.env.SHOP_PARALLEL || 3)), TMO = 240_000;
async function sendAll(signer, jobs, log) {
  for (let i = 0; i < jobs.length; i += PAR) {
    const chunk = jobs.slice(i, i + PAR), base = await signer.getNonce("pending");
    const txs = await Promise.all(chunk.map((j, k) => j.fn(base + k)));
    for (let k = 0; k < txs.length; k++) {
      try { await txs[k].wait(1, TMO); } catch (e) { throw new Error(`giao dịch "${chunk[k].label}" (${txs[k].hash}) chưa được xác nhận sau 4 phút — có thể kẹt vì phí gas thấp. Xem trên sepolia.etherscan.io, rồi chạy tiếp: node scripts/shop.mjs open. Gốc: ${e?.shortMessage || e?.message || e}`); }
      log("  ✓ " + chunk[k].label);
    }
  }
}

/** Mở phiên đấu giá kín cho mọi món shop còn hàng mà chưa có phiên (mỗi giao dịch 5 món). Ví gọi chỉ cần ít ETH Sepolia trả gas. Trả số phiên đã mở. */
export async function openShopAuctions(signer, marketAddr, marketAbi, log = console.log) {
  const market = new ethers.Contract(marketAddr, marketAbi, signer);
  let opened = 0;
  for (let guard = 0; guard < 40; guard++) {
    const left = Number(await market.shopPending());
    if (!left) break;
    const k = Math.min(PAR, Math.ceil(left / 5));   // k giao dịch mở phiên cùng lúc (mỗi giao dịch mở tối đa 5 món còn chờ)
    await sendAll(signer, Array.from({ length: k }, () => ({ label: "mở tối đa 5 phiên", fn: (nonce) => market.openShop(5, { gasLimit: 14_000_000n, nonce }) })), () => {});
    const after = Number(await market.shopPending());
    opened += left - after; log(`  ✓ mở ${left - after} phiên (còn chờ ${after})`);
    if (after >= left) throw new Error("mở phiên không tiến triển (còn chờ " + after + ") — kiểm tra ví / gas rồi chạy: node scripts/shop.mjs open");
  }
  return opened;
}

/** Đúc `qty` bản mỗi món cho chủ chợ rồi nạp vào kho shop + đặt giá khởi điểm, rồi MỞ LUÔN các phiên đấu giá đầu tiên (nên chợ có hàng ngay khi deploy,
 *  không phụ thuộc ví trong game có đủ ETH để mở). `qty = 0`: chỉ cập nhật giá + mở phiên còn thiếu. `owner` là ethers.Wallet đã nối provider. */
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
  const opened = await openShopAuctions(owner, marketAddr, abis.market, log);
  log(`  ✓ shop: ${ids.length} món, ${opened} phiên đang mở`);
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
      const l = await market.shopList(), pend = await market.shopPending();
      console.log(`Kho shop: ${l.tokenIds.length} món · tổng ${l.stocks.reduce((a, b) => a + Number(b), 0)} bản · chờ mở phiên: ${pend}`);
    } catch (e) { console.log("✗ shopList lỗi — contract chợ này là BẢN CŨ (chưa có shop). Deploy lại bằng CHAY.bat fresh.", String(e?.shortMessage || e?.message || e).slice(0, 120)); }
    console.log("Tổng số phiên đấu giá:", String(await market.auctionCount()));
    process.exit(0);
  }
  if (arg === "open") { const n = await openShopAuctions(owner, D.modules.market, D.abis.market); console.log(`✓ Đã mở ${n} phiên.`); process.exit(0); }
  if (arg === "new") {   // chỉ nạp các món MỚI trong catalog (chưa có trong kho chợ) — dùng sau khi thêm vật phẩm mới, không nạp trùng món cũ
    const have = new Set((await market.shopList()).tokenIds.map(Number)), qn = Number(process.argv[3] || process.env.SHOP_QTY || 100);
    const fresh = shopCatalog().filter((c) => !have.has(c.tokenId));
    if (!fresh.length) { console.log("✓ Không có món mới — chợ đã đủ."); process.exit(0); }
    console.log(`Món mới: ${fresh.length} (${fresh.map((c) => c.id).join(", ")}) × ${qn} bản`);
    await stockShop(owner, D.modules.items, D.modules.market, D.abis, qn, console.log, undefined, (id) => !have.has(id));
    console.log("✓ Đã nạp món mới vào chợ."); process.exit(0);
  }
  const qty = Number(arg || process.env.SHOP_QTY || 100);
  if (!Number.isInteger(qty) || qty < 0) { console.error("Dùng: node scripts/shop.mjs [số bản | new [số bản] | open | check]"); process.exit(1); }
  const cat = await stockShop(owner, D.modules.items, D.modules.market, D.abis, qty);
  console.log(`✓ Shop có ${cat.length} món, mỗi món +${qty} bản.`);
}
