// FAUCET cho "Chơi không cần ví" (ví khách): gửi một ít test-ETH từ VÍ QUỸ của bạn vào VÍ GAME của khách.
// Gắn vào cùng server với game (vite.config.ts → giống names.mjs / relay.mjs) nên  npm start / CHAY.bat  là chạy luôn, không cần bật thêm gì.
//   GET  /faucet                          -> { on, amount, waitHours, captcha }
//   POST /faucet {to, guest, ts, sig, captcha} -> { hash } | { error, retryAfter? }
// Cấu hình trong .env (cùng thư mục với package.json):
//   FAUCET_KEY=0x…            (BẮT BUỘC để bật faucet — ví quỹ RIÊNG, chỉ để vài ETH test, KHÔNG dùng khoá deploy/keeper)
//   FAUCET_ETH=0.005          (mỗi lần xin)           FAUCET_WAIT_H=48   (giờ chờ giữa 2 lần, mỗi IP và mỗi địa chỉ)
//   FAUCET_DAY_ETH=1.5        (trần tổng mỗi ngày)    FAUCET_MIN_BAL=0.001 (ví game đã có ≥ mức này thì không cấp)
//   FAUCET_LOW_ETH=0.05       (ví quỹ dưới mức này thì in cảnh báo)   FAUCET_ON=0 (tắt khẩn cấp)
//   TURNSTILE_SECRET=…        (tuỳ chọn: bật captcha Cloudflare; site key đặt ở src/config/faucet.json)
//   RPC_URL=…                 (tuỳ chọn)
// Dữ liệu "IP/địa chỉ nào đã xin lúc nào" nằm ở data/faucet.json (thư mục data/ đã nằm trong .gitignore).
import fs from "fs";
import path from "path";
import "dotenv/config";
import { ethers } from "ethers";

const env = process.env;
const AMOUNT = ethers.parseEther(env.FAUCET_ETH || "0.002");
const WAIT = Number(env.FAUCET_WAIT_H || 48) * 3600e3;
const DAY_CAP = ethers.parseEther(env.FAUCET_DAY_ETH || "1.5");
const HAS_GAS = ethers.parseEther(env.FAUCET_MIN_BAL || "0.001");
const LOW = ethers.parseEther(env.FAUCET_LOW_ETH || "0.05");
const FILE = env.FAUCET_FILE || path.join(process.cwd(), "data", "faucet.json");
const provider = new ethers.JsonRpcProvider(env.RPC_URL || env.RPC || "https://ethereum-sepolia-rpc.publicnode.com", 11155111, { staticNetwork: true });

let hot = null;
try { if (env.FAUCET_KEY) hot = new ethers.Wallet(env.FAUCET_KEY.trim().replace(/^["']|["']$/g, ""), provider); }
catch { console.error("[faucet] FAUCET_KEY in .env is invalid (64 hex characters needed) — faucet is OFF."); }
const enabled = () => !!hot && env.FAUCET_ON !== "0";

let db = { ip: {}, addr: {}, day: { d: "", wei: "0" } };
try { db = { ...db, ...JSON.parse(fs.readFileSync(FILE, "utf8")) }; } catch { /* lần chạy đầu */ }
function save() {
  try { fs.mkdirSync(path.dirname(FILE), { recursive: true }); const tmp = FILE + ".tmp"; fs.writeFileSync(tmp, JSON.stringify(db)); fs.renameSync(tmp, FILE); }
  catch (e) { console.error("[faucet] cannot save:", e.message); }
}
function prune() { const now = Date.now(); for (const k of ["ip", "addr"]) for (const [a, t] of Object.entries(db[k])) if (now - t > WAIT) delete db[k][a]; }
setInterval(() => { prune(); save(); }, 3600e3).unref?.();

export const faucetMessage = (to, ts) => `Lost Island faucet\nto:${to.toLowerCase()}\nts:${ts}`;

/** IPv6 gộp theo /64 (một người thuê được cả dải /64, nên tính theo dải chứ không theo từng địa chỉ). */
function v6prefix(ip) {
  const [a, b = ""] = ip.split("::"), h = a ? a.split(":") : [], t = b ? b.split(":") : [];
  return [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill("0"), ...t].slice(0, 4).map((x) => x.toLowerCase()).join(":");
}
/** IP thật của khách. Header của tunnel (Cloudflare Tunnel / ngrok) CHỈ được tin khi kết nối tới từ chính máy này (127.0.0.1) — đó chính là tunnel;
 *  ai gọi thẳng vào cổng game từ mạng ngoài thì không giả được IP bằng header. */
function clientIp(req) {
  const raw = (req.socket?.remoteAddress || "").replace(/^::ffff:/, "");
  const local = raw === "127.0.0.1" || raw === "::1";
  let ip = raw;
  if (local) {
    const cf = String(req.headers["cf-connecting-ip"] || "").trim();
    const xf = String(req.headers["x-forwarded-for"] || "").split(",").map((s) => s.trim()).filter(Boolean);
    ip = (cf || xf[xf.length - 1] || raw).replace(/^::ffff:/, "");
  }
  return ip.includes(":") ? v6prefix(ip) : ip;
}

let queue = Promise.resolve();   // gửi tuần tự → không trùng nonce
const send = (to) => { const run = queue.then(() => hot.sendTransaction({ to, value: AMOUNT })); queue = run.catch(() => {}); return run; };

const json = (res, code, o) => { res.writeHead(code, { "content-type": "application/json", "access-control-allow-origin": "*", "cache-control": "no-store" }); res.end(JSON.stringify(o)); };
const readBody = (req) => new Promise((ok, no) => { let s = ""; req.on("data", (c) => { s += c; if (s.length > 3000) { no(new Error("too big")); req.destroy(); } }); req.on("end", () => ok(s)); req.on("error", no); });

async function claim(req, body) {
  const { to, guest, ts, sig, captcha } = body;
  if (!ethers.isAddress(to) || !ethers.isAddress(guest)) return [400, { error: "Bad address" }];
  if (!Number.isFinite(Number(ts)) || Math.abs(Date.now() - Number(ts)) > 5 * 60e3) return [400, { error: "Request expired, try again" }];
  let who; try { who = ethers.verifyMessage(faucetMessage(to, Number(ts)), String(sig)); } catch { return [403, { error: "Bad signature" }]; }
  if (who.toLowerCase() !== guest.toLowerCase()) return [403, { error: "Signature does not match the guest wallet" }];

  const ip = clientIp(req), a = to.toLowerCase(), g = guest.toLowerCase();
  const cool = () => {   // còn trong thời gian chờ? (mỗi IP, mỗi ví game, mỗi ví khách)
    const now = Date.now();
    for (const [m, k] of [[db.ip, ip], [db.addr, a], [db.addr, g]]) { const last = m[k] || 0; if (now - last < WAIT) return Math.ceil((last + WAIT - now) / 1000); }
    return 0;
  };
  let w = cool(); if (w) return [429, { error: "wait", retryAfter: w }];

  if (env.TURNSTILE_SECRET) {   // captcha kiểm sau các bước rẻ để khỏi đốt token vô ích
    try {
      const v = await (await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: String(captcha || ""), remoteip: ip }) })).json();
      if (!v.success) return [403, { error: "Captcha failed" }];
    } catch { return [503, { error: "Captcha service unreachable" }]; }
  }
  let bal; try { bal = await provider.getBalance(to); } catch { return [503, { error: "RPC busy, try again" }]; }
  if (bal >= HAS_GAS) return [409, { error: "Game wallet already has gas" }];

  // TỪ ĐÂY KHÔNG CÒN await cho tới khi ghi nhận xong → hai yêu cầu song song không lách được
  w = cool(); if (w) return [429, { error: "wait", retryAfter: w }];
  const today = new Date().toISOString().slice(0, 10); if (db.day.d !== today) db.day = { d: today, wei: "0" };
  if (BigInt(db.day.wei) + AMOUNT > DAY_CAP) return [503, { error: "Faucet reached today's limit, come back tomorrow" }];
  const now = Date.now(); db.ip[ip] = now; db.addr[a] = now; db.addr[g] = now; db.day.wei = String(BigInt(db.day.wei) + AMOUNT); save();
  try {
    const tx = await send(to);
    console.log(`[faucet] ${ethers.formatEther(AMOUNT)} ETH -> ${to} (ip ${ip}) ${tx.hash}`);
    hot.provider.getBalance(hot.address).then((b) => { if (b < LOW) console.warn(`[faucet] ⚠ faucet wallet ${hot.address} is low: ${ethers.formatEther(b)} ETH — top it up`); }).catch(() => {});
    return [200, { hash: tx.hash }];
  } catch (e) {
    delete db.ip[ip]; delete db.addr[a]; delete db.addr[g]; db.day.wei = String(BigInt(db.day.wei) - AMOUNT); save();   // gửi lỗi → hoàn lại lượt cho khách
    console.error("[faucet] send failed:", String(e?.shortMessage || e?.message || e).slice(0, 160));
    return [500, { error: "Could not send ETH right now, try again later" }];
  }
}

/** (req,res) handler cho đường /faucet. Trả true nếu đã xử lý yêu cầu. */
export function faucetHandler(req, res) {
  let u; try { u = new URL(req.url, "http://x"); } catch { return false; }
  if (u.pathname !== "/faucet" && u.pathname !== "/faucet/") return false;
  if (req.method === "OPTIONS") { res.writeHead(204, { "access-control-allow-origin": "*", "access-control-allow-methods": "GET,POST,OPTIONS", "access-control-allow-headers": "content-type" }); res.end(); return true; }
  if (req.method === "GET") { json(res, 200, { on: enabled(), amount: ethers.formatEther(AMOUNT), waitHours: WAIT / 3600e3, captcha: !!env.TURNSTILE_SECRET }); return true; }
  if (req.method !== "POST") { json(res, 405, { error: "Method not allowed" }); return true; }
  if (!enabled()) { json(res, 503, { error: "Faucet is off" }); return true; }
  readBody(req)
    .then((s) => claim(req, JSON.parse(s)))
    .then(([code, o]) => json(res, code, o))
    .catch(() => json(res, 400, { error: "Bad request" }));
  return true;
}

export const faucetStatus = () => (hot ? `faucet ON · ${hot.address} · ${ethers.formatEther(AMOUNT)} ETH / ${WAIT / 3600e3}h per IP${env.TURNSTILE_SECRET ? " · captcha" : ""}` : "faucet OFF (add FAUCET_KEY=0x… to .env to enable the no-wallet mode)");
if (hot && env.FAUCET_ON !== "0") console.log("[faucet] " + faucetStatus());
