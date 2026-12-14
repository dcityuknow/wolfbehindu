import { defineConfig, type Plugin } from "vite";
// @ts-ignore — plain ESM script shared with `node scripts/relay.mjs`
import { attachRelay, lobbiesHandler } from "./scripts/relay.mjs";
// @ts-ignore — player-name registry (unique name per wallet), same server as the relay
import { namesHandler } from "./scripts/names.mjs";
// @ts-ignore — faucet for the no-wallet guest mode (needs FAUCET_KEY in .env, otherwise it stays off)
import { faucetHandler } from "./scripts/faucet.mjs";
/** COOP + COEP bật "cross-origin isolation" -> trình duyệt cho SharedArrayBuffer -> bộ mã hoá FHE (WASM) chạy ĐA LUỒNG.
 *  Thiếu hai header này SDK tự rơi về 1 luồng trên luồng chính -> mỗi lần mã hoá (giết / bỏ phiếu) game đơ vài giây.
 *  "credentialless" (thay vì require-corp) để script SDK từ cdn.zama.org vẫn nạp được mà không cần CDN gắn thêm header. */
const isolation = { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "credentialless" };
/** PvP realtime relay (scripts/relay.mjs) chạy ngay trong server Vite: ws://<host>:3000/relay — bạn bè vào cùng địa chỉ là chơi được, không cần bật thêm gì. */
const relay = (): Plugin => ({
  name: "lost-island-relay",
  configureServer(s) { if (s.httpServer) attachRelay(s.httpServer); s.middlewares.use((req, res, next) => { if (!namesHandler(req, res) && !faucetHandler(req, res) && !lobbiesHandler(req, res)) next(); }); },
  configurePreviewServer(s) { attachRelay(s.httpServer); s.middlewares.use((req, res, next) => { if (!namesHandler(req, res) && !faucetHandler(req, res) && !lobbiesHandler(req, res)) next(); }); },
});
export default defineConfig({
  plugins: [relay()],
  optimizeDeps: { exclude: ["@zama-fhe/sdk"] },
  // host: true -> bạn bè trong cùng mạng LAN mở http://<IP máy bạn>:3000 (hoặc qua tunnel ngrok / cloudflared); allowedHosts: true cho tên miền tunnel
  server: { port: 3000, host: true, allowedHosts: true, headers: isolation },
  preview: { headers: isolation, host: true, allowedHosts: true },
  build: { target: "es2022" },
});
