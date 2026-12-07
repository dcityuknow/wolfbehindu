// Khôi phục src/config/deployment.json + README khi deploy bị ngắt giữa chừng (Ctrl+C lúc đang nạp shop) — địa chỉ lấy từ log của lần deploy đó.
//   1) npm run compile                      (ghi lại ABI vào deployment.json)
//   2) node scripts/save-deploy.mjs game=0x… vault=0x… stats=0x… token=0x… will=0x… chat=0x… bounty=0x… bribe=0x… items=0x… market=0x…
//   3) node scripts/shop.mjs check          → xem kho / số phiên;  npm run keeper  → bật keeper đóng + settle từng phiên
import fs from "fs";
import { updateReadme } from "./readme.mjs";
const F = "src/config/deployment.json", D = JSON.parse(fs.readFileSync(F, "utf8")), a = Object.fromEntries(process.argv.slice(2).map((x) => x.split("=")));
const set = (k, v) => { if (v) { if (!/^0x[0-9a-fA-F]{40}$/.test(v)) { console.error("Địa chỉ không hợp lệ:", k, v); process.exit(1); } return true; } return false; };
if (set("game", a.game)) D.address = a.game; if (set("vault", a.vault)) D.vault = a.vault; if (set("stats", a.stats)) D.stats = a.stats; if (set("token", a.token)) D.token = a.token;
D.modules ||= {}; for (const k of ["will", "chat", "bounty", "bribe", "items", "market"]) if (set(k, a[k])) D.modules[k] = a[k];
fs.writeFileSync(F, JSON.stringify(D));
const r = updateReadme(D);
console.log(`✓ Đã lưu deployment.json (game ${D.address}) · README: ${r.changed} địa chỉ đổi, ${r.added} dòng mới.`);
