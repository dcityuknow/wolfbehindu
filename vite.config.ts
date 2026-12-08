import { defineConfig } from "vite";
/** COOP + COEP bật "cross-origin isolation" -> trình duyệt cho SharedArrayBuffer -> bộ mã hoá FHE (WASM) chạy ĐA LUỒNG.
 *  Thiếu hai header này SDK tự rơi về 1 luồng trên luồng chính -> mỗi lần mã hoá (giết / bỏ phiếu) game đơ vài giây.
 *  "credentialless" (thay vì require-corp) để script SDK từ cdn.zama.org vẫn nạp được mà không cần CDN gắn thêm header. */
const isolation = { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "credentialless" };
export default defineConfig({ optimizeDeps: { exclude: ["@zama-fhe/sdk"] }, server: { port: 3000, headers: isolation }, preview: { headers: isolation }, build: { target: "es2022" } });
