// Deploy ONLY the PlayerNames contract (on-chain unique player names) and add it to src/config/deployment.json.
// The game / vault / stats / market contracts are NOT touched, so nothing is redeployed and nobody loses a room or an item.
//   npm run deploy:names        (needs PRIVATE_KEY + a little Sepolia ETH in .env, same as `npm run deploy`)
// Old names of data/names.json (the previous off-chain registry) are imported once, then the import is sealed.
import solc from "solc";
import fs from "fs";
import { ethers } from "ethers";
import "dotenv/config";
import { srcHash } from "./srchash.mjs";

const FILE = "contracts/modules/PlayerNames.sol", DEP = "src/config/deployment.json";
const findImport = (p) => { for (const f of [p, "node_modules/" + p]) { try { return { contents: fs.readFileSync(f, "utf8") }; } catch { /* next */ } } return { error: "Not found: " + p }; };
const out = JSON.parse(solc.compile(JSON.stringify({
  language: "Solidity", sources: { [FILE]: { content: fs.readFileSync(FILE, "utf8") } },
  settings: { evmVersion: "cancun", viaIR: true, optimizer: { enabled: true, runs: 100 }, outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } } },
}), { import: findImport }));
const errs = (out.errors || []).filter((e) => e.severity === "error");
if (errs.length) { errs.forEach((e) => console.error(e.formattedMessage)); process.exit(1); }
const c = out.contracts[FILE].PlayerNames;
console.log("✓ PlayerNames compiled");

let pk = (process.env.PRIVATE_KEY || "").trim().replace(/^["']|["']$/g, "");
if (!pk) { console.error("Missing PRIVATE_KEY in .env"); process.exit(1); }
if (!pk.startsWith("0x")) pk = "0x" + pk;
const provider = new ethers.JsonRpcProvider(process.env.RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com");
const wallet = new ethers.Wallet(pk, provider);
console.log("Deploying from", wallet.address, "- balance", ethers.formatEther(await provider.getBalance(wallet.address)), "ETH");

const f = new ethers.ContractFactory(c.abi, "0x" + c.evm.bytecode.object, wallet);
const names = await f.deploy();
console.log("⏳ tx", names.deploymentTransaction().hash);
await names.waitForDeployment();
const addr = await names.getAddress();
console.log("✓ PlayerNames at", addr);

let legacy = {}; try { legacy = JSON.parse(fs.readFileSync("data/names.json", "utf8")); } catch { /* none */ }
const who = Object.keys(legacy).filter((a) => ethers.isAddress(a));
if (who.length) {
  try { await (await names.importNames(who, who.map((a) => legacy[a]))).wait(); console.log(`✓ imported ${who.length} old name(s)`); }
  catch (e) { console.warn("⚠ could not import the old names (players can claim them again):", String(e?.shortMessage || e?.message || e).slice(0, 160)); }
}
await (await names.seal()).wait(); console.log("✓ import sealed");

const dep = JSON.parse(fs.readFileSync(DEP, "utf8"));
dep.modules = { ...(dep.modules || {}), names: addr };
dep.abis = { ...(dep.abis || {}), names: c.abi };
dep.srcHash = srcHash();   // the other contracts are unchanged: `npm start` must not redeploy everything just because a new .sol file exists
fs.writeFileSync(DEP, JSON.stringify(dep));
console.log("✓ src/config/deployment.json updated. Restart the game (npm start) and hard-refresh the browser (Ctrl+F5).");
