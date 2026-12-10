import solc from "solc";
import fs from "fs";
import path from "path";
import { ethers } from "ethers";
import "dotenv/config";
import { srcHash } from "./srchash.mjs";
import { stockShop } from "./shop.mjs";
import { updateReadme } from "./readme.mjs";

/** Confidential USDT (ERC-7984) on Sepolia, from the official Zama protocol registry (CONFIDENTIAL_USDT_MOCK).
 *  Override with STAKE_TOKEN in .env. Use 0x000...000 to disable staking (no vault, bounties or bribes). Always re-check it against
 *  https://github.com/zama-ai/protocol-registry/blob/main/testnet.md before deploying. */
const DEFAULT_CUSDT = "0x4E7B06D78965594eB5EF5414c357ca21E1554491";
const hash = srcHash();

// ── what gets compiled ──
// CORE must compile: the game, its StakeVault escrow and the leaderboard. Compiled together; any error stops the deploy.
const CORE = [
  ["contracts/SpaceImpostorFHE.sol", "SpaceImpostorFHE"],
  ["contracts/stake/StakeVault.sol", "StakeVault"],
  ["contracts/stats/LostIslandStats.sol", "LostIslandStats"],
];
// OPTIONAL modules are compiled one by one: if one fails the game still deploys (without that feature) and says so.
const OPTIONAL = [
  ["contracts/modules/LastWill.sol", "LastWill", "will"],
  ["contracts/modules/BountyBoard.sol", "BountyBoard", "bounty"],
  ["contracts/modules/BribeEscrow.sol", "BribeEscrow", "bribe"],
  ["contracts/modules/RoomChat.sol", "RoomChat", "chat"],
  // Tên người chơi DUY NHẤT, lưu on-chain (1 tên / ví game). Contract riêng vì contract game đã sát giới hạn 24.576 byte.
  ["contracts/modules/PlayerNames.sol", "PlayerNames", "names"],
  // Chợ đấu giá kín: vật phẩm ERC-1155 + đấu giá bằng cUSDT (chỉ deploy khi có cUSDT)
  ["contracts/market/GameItems.sol", "GameItems", "items"],
  ["contracts/market/ItemAuction.sol", "ItemAuction", "market"],
];
const NEEDS_TOKEN = new Set(["bounty", "bribe", "market"]);

const findImport = (p) => {
  for (const f of [p, path.join("node_modules", p)]) { try { return { contents: fs.readFileSync(f, "utf8") }; } catch { /* next */ } }
  return { error: "Not found: " + p };
};
function compile(entries) {
  const sources = {};
  for (const [file] of entries) sources[file] = { content: fs.readFileSync(file, "utf8") };
  const input = {
    language: "Solidity", sources,
    settings: { evmVersion: "cancun", viaIR: true, optimizer: { enabled: true, runs: 100 }, outputSelection: { "*": { "*": ["abi", "evm.bytecode.object", "evm.deployedBytecode.object"] } } },
  };
  const out = JSON.parse(solc.compile(JSON.stringify(input), { import: findImport }));
  const errs = (out.errors || []).filter((e) => e.severity === "error");
  if (errs.length) return { errs };
  const res = {};
  for (const [file, name] of entries) { const c = out.contracts[file][name]; res[name] = { abi: c.abi, bytecode: "0x" + c.evm.bytecode.object, runtime: c.evm.deployedBytecode.object.length / 2 }; }
  return { res };
}

console.log("⚙ Compiling core contracts (game, StakeVault, leaderboard)…");
const core = compile(CORE);
if (core.errs) { core.errs.forEach((e) => console.error(e.formattedMessage)); process.exit(1); }
// Giới hạn 24.576 byte (EIP-170) áp cho MÃ CHẠY (runtime) sau deploy, không phải mã khởi tạo (đã gồm constructor) → đo runtime.
for (const [, name] of CORE) { const r = core.res[name].runtime, left = 24576 - r; console.log(`  ✓ ${name}: runtime ${r} bytes (init ${(core.res[name].bytecode.length - 2) / 2})${left < 0 ? "  ✗ OVER the 24,576-byte limit — deploy will fail!" : left < 400 ? `  ⚠ only ${left} bytes left under the 24,576 limit` : ""}`); if (left < 0) process.exit(1); }
const mods = {};   // key -> { name, abi, bytecode }
for (const [file, name, key] of OPTIONAL) {
  const r = compile([[file, name]]);
  if (r.errs) { console.warn(`  ⚠ ${name} did not compile: that feature is disabled.\n${r.errs.map((e) => "    " + e.formattedMessage.split("\n")[0]).join("\n")}`); continue; }
  const rt = r.res[name].runtime;   // giới hạn EIP-170 (24.576 B) áp cho mã CHẠY: vượt thì giao dịch deploy sẽ revert → tắt module này ngay từ bước biên dịch
  if (rt > 24576) { console.warn(`  ⚠ ${name}: runtime ${rt} bytes is OVER the 24,576-byte limit — that feature is disabled.`); continue; }
  mods[key] = { name, ...r.res[name] };
  console.log(`  ✓ ${name}: ${(r.res[name].bytecode.length - 2) / 2} bytes (runtime ${rt}${24576 - rt < 400 ? `, only ${24576 - rt} left under the limit` : ""})`);
}

const abis = { vault: core.res.StakeVault.abi, stats: core.res.LostIslandStats.abi };
for (const [k, m] of Object.entries(mods)) abis[k] = m.abi;
const empty = { address: "", token: "", vault: "", stats: "", modules: {}, abi: core.res.SpaceImpostorFHE.abi, abis, chainId: 11155111, srcHash: hash };

if (process.argv.includes("--compile-only")) {
  fs.writeFileSync("src/config/deployment.json", JSON.stringify(empty));
  console.log("✓ Compiled (nothing deployed).");
  process.exit(0);
}
if (process.env.PRIVATE_KEY) process.env.PRIVATE_KEY = process.env.PRIVATE_KEY.trim().replace(/^["']|["']$/g, "").replace(/^(?!0x)/, "0x");
if (!process.env.PRIVATE_KEY) { console.error("Missing PRIVATE_KEY in .env"); process.exit(1); }
const provider = new ethers.JsonRpcProvider(process.env.RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com");
const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
console.log("Deploying from", wallet.address);
{ const bal = await provider.getBalance(wallet.address); console.log("Wallet balance:", ethers.formatEther(bal), "Sepolia ETH (a full redeploy costs a few hundredths of an ETH)");
  if (bal === 0n) { console.error("✗ This wallet has 0 Sepolia ETH — fund it from a Sepolia faucet, then run again."); process.exit(1); } }
const token = (process.env.STAKE_TOKEN || DEFAULT_CUSDT).trim();
if (!ethers.isAddress(token)) { console.error("STAKE_TOKEN is not a valid address"); process.exit(1); }
const staking = token.toLowerCase() !== ethers.ZeroAddress;
console.log("Stake token (cUSDT):", staking ? token : "none (staking disabled)");

const deployable = Object.keys(mods).filter((k) => staking || !NEEDS_TOKEN.has(k)).length;
const SHOP = process.env.SHOP !== "0";   // SHOP=0: không nạp cửa hàng hệ thống (chợ chỉ có phiên do người chơi đăng)
const STEPS = 2 + (staking ? 1 : 0) + deployable + 2 + (staking ? 1 : 0) + (SHOP && staking && mods.items && mods.market ? 1 : 0) + (mods.names ? 2 : 0);
let step = 0;
const bar = (label) => { step++; const w = 24, f = Math.round((step / STEPS) * w); console.log(`[${"█".repeat(f)}${"░".repeat(w - f)}] ${String(Math.round((step / STEPS) * 100)).padStart(3)}%  ${label}`); };
const WAIT_MS = Number(process.env.TX_TIMEOUT_MS || 90000);   // quá thời gian này mà chưa xác nhận → coi là kẹt, tự xử lý
const gw = (n) => ethers.parseUnits(String(n), "gwei");

/** Tự hủy mọi giao dịch đang kẹt (pending) của ví bằng cách gửi 0 ETH cho chính ví, cùng nonce, gas cao hơn nhiều. */
async function clearStuck(why) {
  for (let round = 1; round <= 4; round++) {
    const latest = await provider.getTransactionCount(wallet.address, "latest");
    const pending = await provider.getTransactionCount(wallet.address, "pending");
    if (pending <= latest) return;
    console.log(`  🔧 ${why}: ${pending - latest} stuck transaction(s) (nonce ${latest}…${pending - 1}) — auto-replacing with higher gas (round ${round})…`);
    const fee = await provider.getFeeData();
    const mult = 3n * 2n ** BigInt(round - 1);
    const base = (fee.maxPriorityFeePerGas ?? gw(1)) > gw(2) ? fee.maxPriorityFeePerGas : gw(2);
    const prio = base * mult, max = (fee.maxFeePerGas ?? gw(20)) * mult + prio;
    const sent = [];
    for (let n = latest; n < pending; n++) {
      try { sent.push(await wallet.sendTransaction({ to: wallet.address, value: 0n, nonce: n, gasLimit: 21000, maxPriorityFeePerGas: prio, maxFeePerGas: max })); }
      catch (e) { console.log(`     nonce ${n}: ${String(e?.shortMessage || e?.message || e).slice(0, 110)}`); }
    }
    await Promise.race([Promise.allSettled(sent.map((t) => t.wait())), new Promise((r) => setTimeout(r, 90000))]);
  }
  const l = await provider.getTransactionCount(wallet.address, "latest"), pe = await provider.getTransactionCount(wallet.address, "pending");
  if (pe > l) throw new Error("Could not clear stuck transactions automatically. Set a different RPC_URL in .env (e.g. https://sepolia.drpc.org) and run again.");
  console.log("  ✓ Stuck transactions cleared — continuing.");
}

/** Chạy một thao tác gửi tx; in tx hash + đếm giây; nếu quá WAIT_MS thì tự gỡ kẹt rồi gửi lại (tối đa 3 lần). */
async function sendAndWait(label, start) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    console.log(`  → ${attempt === 1 ? "" : `(retry ${attempt}) `}${label}…`);
    const { tx, wait, result } = await start(attempt);
    console.log(`  ⏳ ${label}: tx ${tx.hash} — waiting for confirmation…`);
    const t0 = Date.now();
    const iv = setInterval(() => console.log(`  … waiting for ${label} (${Math.round((Date.now() - t0) / 1000)}s)`), 10000);
    try {
      await Promise.race([wait(), new Promise((_, rej) => setTimeout(() => rej(new Error("TIMEOUT")), WAIT_MS))]);
      return result();
    } catch (e) {
      if (e.message !== "TIMEOUT") throw e;
      console.log(`  ⚠ ${label} not confirmed after ${Math.round(WAIT_MS / 1000)}s — treating as stuck.`);
      await clearStuck("auto-fix");
    } finally { clearInterval(iv); }
  }
  throw new Error(`${label}: still not confirmed after 3 attempts. Try another RPC_URL in .env.`);
}

async function deploy(label, abi, bytecode, ...args) {
  const c = await sendAndWait(label, async (attempt) => {
    const fee = await provider.getFeeData();
    const k = BigInt(130 + 100 * (attempt - 1));   // +30% gas, mỗi lần thử lại cộng thêm
    const bump = (v) => (v ? (v * k) / 100n : v);
    const c = await new ethers.ContractFactory(abi, bytecode, wallet).deploy(...args, { maxFeePerGas: bump(fee.maxFeePerGas), maxPriorityFeePerGas: bump(fee.maxPriorityFeePerGas) });
    return { tx: c.deploymentTransaction(), wait: () => c.waitForDeployment(), result: () => c };
  });
  const a = await c.getAddress(); bar(`${label} → ${a}`);
  return { c, a };
}
const send = (label, fn) => sendAndWait(label, async () => { const tx = await fn(); return { tx, wait: () => tx.wait(), result: () => null }; }).then(() => bar(label));

console.log("Checking wallet for stuck transactions…");
await clearStuck("pre-flight");
console.log("RPC OK, wallet nonce clean.");

const stats = await deploy("LostIslandStats", core.res.LostIslandStats.abi, core.res.LostIslandStats.bytecode);
const vault = staking ? await deploy("StakeVault", core.res.StakeVault.abi, core.res.StakeVault.bytecode, token) : null;
const game = await deploy("SpaceImpostorFHE", core.res.SpaceImpostorFHE.abi, core.res.SpaceImpostorFHE.bytecode);

const addr = {};
const inst = {};
const dep = async (key, ...args) => { if (!mods[key]) return; const r = await deploy(mods[key].name, mods[key].abi, mods[key].bytecode, ...args); addr[key] = r.a; inst[key] = r.c; };
await dep("will", game.a);
await dep("chat", game.a);
await dep("names");
if (staking) { await dep("bounty", game.a, vault.a); await dep("bribe", game.a, token); }
// Chợ: ITEMS_FAUCET=0 tắt vòi nhận thử vật phẩm (mặc định BẬT vì đang chạy testnet); ITEMS_URI = metadata ERC-1155 (có {id})
await dep("items", process.env.ITEMS_URI || "", process.env.ITEMS_FAUCET !== "0");
if (staking && addr.items) await dep("market", addr.items, token);

// ── wiring (each contract only accepts one wiring call, from this deployer) ──
const hookModules = ["bounty", "bribe"].map((k) => addr[k]).filter(Boolean);       // may call the game's FHE hooks
await send("game.configure(vault, stats, modules)", () => game.c.configure(vault ? vault.a : ethers.ZeroAddress, stats.a, hookModules));
await send("stats.wire(game, vault)", () => stats.c.wire(game.a, vault ? vault.a : ethers.ZeroAddress));
if (vault) await send("vault.wire(game, stats, modules)", () => vault.c.wire(game.a, stats.a, [addr.bounty].filter(Boolean)));

// Tên người chơi cũ (data/names.json, từng lưu ở server relay) -> nhập sang contract PlayerNames một lần rồi KHOÁ nhập. Tên là dữ liệu công khai nên không mất gì.
if (inst.names) {
  let legacy = {}; try { legacy = JSON.parse(fs.readFileSync("data/names.json", "utf8")); } catch { /* chưa có */ }
  const who = Object.keys(legacy).filter((a) => ethers.isAddress(a)), names = who.map((a) => legacy[a]);
  try {
    if (who.length) await send(`names.importNames(${who.length} old name${who.length > 1 ? "s" : ""})`, () => inst.names.importNames(who, names)); else bar("names: no old names to import");
    await send("names.seal() — closes the import for good", () => inst.names.seal());
  } catch (e) { console.warn("  ⚠ Could not import the old names (they can simply be claimed again):", String(e?.shortMessage || e?.message || e).slice(0, 160)); }
}

// Ghi địa chỉ + cập nhật README TRƯỚC khi nạp shop: lỡ nạp shop bị kẹt / bấm Ctrl+C thì các contract mới vẫn được lưu (kiểm tra bằng: node scripts/shop.mjs check).
fs.writeFileSync("src/config/deployment.json", JSON.stringify({
  ...empty, address: game.a, token: staking ? token : "", vault: vault ? vault.a : "", stats: stats.a, modules: addr,
}));
console.log("✓ Deployed. Game:", game.a, "→ src/config/deployment.json");
// Contract MỚI vừa deploy → tự ghi địa chỉ mới vào bảng contract trong README.md
try { const r = updateReadme({ address: game.a, vault: vault ? vault.a : "", stats: stats.a, modules: addr }); console.log(`✓ README.md đã cập nhật: ${r.changed} địa chỉ đổi, ${r.added} dòng mới.`); }
catch (e) { console.warn("⚠ Không cập nhật được README.md:", e?.message || e); }

// ── cửa hàng hệ thống: kho mặc định (SHOP_QTY bản / món, mặc định 100). Món đứng yên tới bid đầu tiên — không mở phiên nào lúc deploy. ──
if (SHOP && addr.items && addr.market) {
  try { const cat = await stockShop(wallet, addr.items, addr.market, abis, Number(process.env.SHOP_QTY || 100)); bar(`shop stocked: ${cat.length} items`); }
  catch (e) { console.warn("\n  ⚠⚠ COULD NOT STOCK THE SHOP — the market will be EMPTY. Reason:", String(e?.shortMessage || e?.message || e).slice(0, 300), "\n  → contracts are already saved. Check:  node scripts/shop.mjs check   · (re-running plain `node scripts/shop.mjs` adds MORE stock; to stock only what is missing use `node scripts/shop.mjs new`)\n"); }
}


