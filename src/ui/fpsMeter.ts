/**
 * Bộ đo FPS góc dưới bên trái (luôn hiện, không chặn chuột).
 * Màu theo hiệu năng: xanh lá = tốt (≥ FPS_GOOD) · vàng = trung bình (≥ FPS_OK) · đỏ = thấp.
 * Hiển thị FPS trung bình mỗi 0,5 s + "thấp nhất" (khung hình chậm nhất trong 2 s gần đây) để thấy cả những cú giật ngắn.
 * Dùng: gọi fpsTick(now) mỗi khung hình (main.ts, trong vòng lặp). Tắt/bật bằng phím F3.
 */
export const FPS_GOOD = 50;   // ≥ 50 FPS: xanh
export const FPS_OK = 30;     // 30–49 FPS: vàng; dưới 30: đỏ
const COL_GOOD = "#37e06b", COL_OK = "#ffd23f", COL_BAD = "#ff4d4d";

import "./hudScale";
const el = document.createElement("div");
el.id = "fpsMeter";
el.style.cssText = "position:fixed;left:8px;bottom:6px;z-index:99999;pointer-events:none;user-select:none;font:700 13px/1.2 ui-monospace,Menlo,Consolas,monospace;padding:3px 8px;border-radius:5px;background:rgba(0,0,0,.55);border:1px solid rgba(255,255,255,.18);text-shadow:0 1px 2px #000;letter-spacing:.3px";
el.textContent = "-- FPS";
document.body.appendChild(el);
addEventListener("keydown", (e) => { if (e.code === "F3") { e.preventDefault(); el.style.display = el.style.display === "none" ? "" : "none"; } });

const colorOf = (f: number) => (f >= FPS_GOOD ? COL_GOOD : f >= FPS_OK ? COL_OK : COL_BAD);
let frames = 0, t0 = 0, last = 0;
const worst: number[] = [];   // khung chậm nhất của mỗi nửa giây, giữ 4 mốc (≈ 2 s)

export function fpsTick(now: number, info?: { calls: number; triangles: number }) {
  if (!t0) { t0 = last = now; return; }
  const ft = now - last; last = now; frames++;
  if (ft > (worst[worst.length - 1] ?? 0) && worst.length) worst[worst.length - 1] = ft;
  if (now - t0 >= 500) {
    const fps = Math.round((frames * 1000) / (now - t0)); frames = 0; t0 = now;
    worst.push(0); if (worst.length > 4) worst.shift();
    const low = Math.round(1000 / Math.max(16.7, ...worst));
    el.style.color = colorOf(fps);
    el.textContent = `${fps} FPS · min ${low}` + (info ? ` · ${info.calls} lệnh vẽ · ${Math.round(info.triangles / 1000)}k tam giác` : "");
  }
}
