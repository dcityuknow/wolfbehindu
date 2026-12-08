import * as THREE from "three";
import type { EyeLook } from "../profile/types";

/**
 * MẮT ANIME vẽ bằng canvas (chỉ ngoại hình): mỗi món mắt là DỮ LIỆU (EyeLook: màu tròng, đồng tử, mi, phấn mắt, hào quang, lấp lánh…),
 * file này vẽ ra 4 lớp ảnh dùng chung cho cả hai mắt (mắt phải lật gương):
 *   base   — lòng trắng (hoặc màu khác) + phấn mắt + má hồng
 *   iris   — tròng + đồng tử + điểm sáng (cắt theo hình hạt hạnh nhân nên dịch ngang khi liếc vẫn gọn)
 *   lid    — viền mi trên đậm có đuôi cánh + lông mi + mi dưới
 *   closed — mắt nhắm (nét cong + lông mi)
 * cộng thêm ảnh hào quang (glow) và ngôi sao lấp lánh (star). Mọi ảnh cache theo nội dung món → dùng lại, không vẽ lại.
 * Hệ toạ độ canvas: 256×256 = khung 3.0 × 3.0 đơn vị đầu (RECT); tâm mắt ở giữa; khoé NGOÀI ở bên PHẢI ảnh.
 */
export const EYE_RECT = 3.0;
const S = 256, CX = S / 2, CY = S / 2;
const AW = 100, AH = 74;                 // nửa rộng / nửa cao tối đa của hạt hạnh nhân (px) — nhân với `big`
const hex = (n: number) => "#" + (n & 0xffffff).toString(16).padStart(6, "0");
const mix = (a: number, b: number, t: number) => { const r = ((a >> 16) & 255) * (1 - t) + ((b >> 16) & 255) * t, g = ((a >> 8) & 255) * (1 - t) + ((b >> 8) & 255) * t, bl = (a & 255) * (1 - t) + (b & 255) * t; return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl); };
const rgba = (n: number, a: number) => `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
const cv = (w = S, h = S) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
const tex = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; return t; };

/** Hạt hạnh nhân: mi trên cong cao về phía khoé ngoài (phải), mi dưới phẳng hơn, đuôi nhọn. s = hệ số phóng. */
function almond(g: CanvasRenderingContext2D, s: number, grow = 0) {
  const w = (AW + grow) * s, h = (AH + grow) * s, L = CX - w, R = CX + w * 0.98;
  g.beginPath();
  g.moveTo(L, CY + h * 0.08);
  g.bezierCurveTo(L + w * 0.18, CY - h * 0.95, CX + w * 0.45, CY - h * 1.12, R, CY - h * 0.12);   // mi trên
  g.bezierCurveTo(CX + w * 0.5, CY + h * 0.82, L + w * 0.35, CY + h * 0.86, L, CY + h * 0.08);     // mi dưới
  g.closePath();
}
/** Điểm trên mép mi trên (u 0 = khoé trong → 1 = khoé ngoài) — để đặt lông mi / đuôi cánh. */
function upper(s: number, u: number) {
  const w = AW * s, h = AH * s, L = CX - w, R = CX + w * 0.98;
  const p0 = [L, CY + h * 0.08], p1 = [L + w * 0.18, CY - h * 0.95], p2 = [CX + w * 0.45, CY - h * 1.12], p3 = [R, CY - h * 0.12], t = u, m = 1 - t;
  return [m * m * m * p0[0] + 3 * m * m * t * p1[0] + 3 * m * t * t * p2[0] + t * t * t * p3[0], m * m * m * p0[1] + 3 * m * m * t * p1[1] + 3 * m * t * t * p2[1] + t * t * t * p3[1]];
}
function star4(g: CanvasRenderingContext2D, x: number, y: number, r: number, k = 0.22) {
  g.beginPath();
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4 - Math.PI / 2, q = i % 2 ? r * k : r; const px = x + Math.cos(a) * q, py = y + Math.sin(a) * q; if (i) g.lineTo(px, py); else g.moveTo(px, py); }
  g.closePath();
}
function heart(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.beginPath(); g.moveTo(x, y + r * 0.9);
  g.bezierCurveTo(x - r * 1.5, y - r * 0.1, x - r * 0.9, y - r * 1.2, x, y - r * 0.4);
  g.bezierCurveTo(x + r * 0.9, y - r * 1.2, x + r * 1.5, y - r * 0.1, x, y + r * 0.9); g.closePath();
}

function drawBase(e: EyeLook): HTMLCanvasElement {
  const c = cv(), g = c.getContext("2d")!, s = e.big ?? 1;
  if (e.shadow !== undefined) {   // phấn mắt: quầng màu mờ phía trên mi, đậm dần về khoé ngoài
    const gr = g.createRadialGradient(CX + 30 * s, CY - 52 * s, 6, CX + 22 * s, CY - 46 * s, 98 * s);
    gr.addColorStop(0, rgba(e.shadow, 0.62)); gr.addColorStop(0.55, rgba(e.shadow, 0.28)); gr.addColorStop(1, rgba(e.shadow, 0));
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
  }
  if (e.blush !== undefined) {   // má hồng dưới mắt
    const gr = g.createRadialGradient(CX + 6, CY + 84 * s, 2, CX + 6, CY + 84 * s, 52);
    gr.addColorStop(0, rgba(e.blush, 0.5)); gr.addColorStop(1, rgba(e.blush, 0)); g.fillStyle = gr; g.fillRect(0, 0, S, S);
  }
  // lòng trắng: trắng ngà, tối nhẹ phía trên (bóng mi) để mắt có chiều sâu
  const wh = e.sclera ?? 0xffffff, gr = g.createLinearGradient(0, CY - AH * s, 0, CY + AH * s);
  gr.addColorStop(0, hex(mix(wh, 0x8a8aa0, e.sclera === undefined ? 0.32 : 0.0))); gr.addColorStop(0.45, hex(wh)); gr.addColorStop(1, hex(mix(wh, 0xffffff, 0.2)));
  almond(g, s); g.fillStyle = gr; g.fill();
  return c;
}

function drawIris(e: EyeLook): HTMLCanvasElement {
  const c = cv(), g = c.getContext("2d")!, s = e.big ?? 1, R = 66 * s, cx = CX + 2, cy = CY + 3;
  g.save(); almond(g, s, -1); g.clip();
  // vòng ngoài tối (limbal ring) → tròng chuyển màu: tối ở trên, sáng rực ở dưới (kiểu anime)
  let gr = g.createRadialGradient(cx, cy, R * 0.15, cx, cy, R);
  gr.addColorStop(0, hex(e.iris2)); gr.addColorStop(0.62, hex(mix(e.iris2, e.iris, 0.55))); gr.addColorStop(0.9, hex(e.iris)); gr.addColorStop(1, hex(mix(e.iris, 0x000000, 0.55)));
  g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fillStyle = gr; g.fill();
  if (e.rainbow) {   // tròng cầu vồng: nan hoa màu quanh đồng tử
    const cols = [0xff4a4a, 0xffa03a, 0xfff04a, 0x4aff7a, 0x4ac8ff, 0x7a5aff, 0xff5ad0];
    for (let i = 0; i < 7; i++) { const a0 = (i / 7) * Math.PI * 2 - Math.PI / 2, a1 = ((i + 1) / 7) * Math.PI * 2 - Math.PI / 2, rg = g.createRadialGradient(cx, cy, R * 0.12, cx, cy, R * 0.97);
      rg.addColorStop(0, rgba(0xffffff, 0.9)); rg.addColorStop(0.5, rgba(cols[i], 0.85)); rg.addColorStop(1, rgba(mix(cols[i], 0x000000, 0.4), 0.95));
      g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, R * 0.97, a0, a1); g.closePath(); g.fillStyle = rg; g.fill(); }
  }
  // nửa dưới sáng hơn (ánh phản xạ trong tròng)
  gr = g.createLinearGradient(0, cy - R, 0, cy + R); gr.addColorStop(0, "rgba(0,0,0,0.38)"); gr.addColorStop(0.5, "rgba(0,0,0,0)"); gr.addColorStop(1, rgba(mix(e.iris2, 0xffffff, 0.45), 0.5));
  g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fillStyle = gr; g.fill();
  // nan hoa mảnh
  g.save(); g.translate(cx, cy); g.globalAlpha = 0.16; g.strokeStyle = hex(mix(e.iris, 0x000000, 0.5)); g.lineWidth = 1.4;
  for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; g.beginPath(); g.moveTo(Math.cos(a) * R * 0.34, Math.sin(a) * R * 0.34); g.lineTo(Math.cos(a) * R * 0.92, Math.sin(a) * R * 0.92); g.stroke(); }
  g.restore();
  // đồng tử
  const pc = e.pupilC ?? 0x0a0a12, pk = e.pupil ?? "round", pr = R * 0.4;
  g.fillStyle = hex(pc); g.strokeStyle = hex(pc);
  if (pk === "round") { g.beginPath(); g.ellipse(cx, cy, pr * 0.92, pr * 1.04, 0, 0, Math.PI * 2); g.fill(); }
  else if (pk === "slit") { g.beginPath(); g.moveTo(cx, cy - R * 0.92); g.quadraticCurveTo(cx + pr * 0.62, cy, cx, cy + R * 0.92); g.quadraticCurveTo(cx - pr * 0.62, cy, cx, cy - R * 0.92); g.fill(); }
  else if (pk === "star") { star4(g, cx, cy, R * 0.74, 0.3); g.fill(); }
  else if (pk === "heart") { heart(g, cx, cy - 2, pr * 1.18); g.fill(); }
  else if (pk === "cross") { g.beginPath(); g.ellipse(cx, cy, pr * 0.55, pr * 0.55, 0, 0, Math.PI * 2); g.fill(); star4(g, cx, cy, R * 0.86, 0.14); g.fill(); }
  else if (pk === "ring") { g.lineWidth = 5; for (const k of [0.36, 0.62, 0.86]) { g.beginPath(); g.arc(cx, cy, R * k, 0, Math.PI * 2); g.stroke(); } g.beginPath(); g.arc(cx, cy, R * 0.12, 0, Math.PI * 2); g.fill(); }
  else if (pk === "swirl") {   // xoáy ốc đen trên nền sáng như mắt "xoáy" trong ảnh mẫu
    g.beginPath(); g.arc(cx, cy, R * 0.9, 0, Math.PI * 2); g.fillStyle = hex(e.iris2); g.fill();
    g.lineWidth = 7; g.lineCap = "round"; g.strokeStyle = hex(pc); g.beginPath();
    for (let i = 0; i <= 150; i++) { const t = i / 150, a = t * Math.PI * 5.2, r = R * 0.08 + R * 0.78 * t; const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r; if (i) g.lineTo(px, py); else g.moveTo(px, py); }
    g.stroke();
  }
  // quầng sáng quanh đồng tử (tròng có chiều sâu)
  if (pk !== "swirl" && pk !== "none") { gr = g.createRadialGradient(cx, cy, pr * 0.9, cx, cy, R * 0.82); gr.addColorStop(0, rgba(mix(e.iris2, 0xffffff, 0.3), 0.0)); gr.addColorStop(1, rgba(e.iris2, 0)); }
  g.restore();
  // điểm sáng: một đốm lớn trên trái + một đốm nhỏ dưới phải (+ ngôi sao nếu long lanh)
  g.save(); almond(g, s, -1); g.clip();
  const hl = e.hl ?? 1;
  if (hl > 0) {
    g.fillStyle = "rgba(255,255,255,0.97)"; g.beginPath(); g.ellipse(cx - R * 0.34, cy - R * 0.4, R * 0.24 * hl, R * 0.3 * hl, -0.35, 0, Math.PI * 2); g.fill();
    g.fillStyle = "rgba(255,255,255,0.88)"; g.beginPath(); g.ellipse(cx + R * 0.38, cy + R * 0.42, R * 0.11 * hl, R * 0.11 * hl, 0, 0, Math.PI * 2); g.fill();
    if (e.sparkle && e.sparkle !== "none") { g.fillStyle = "rgba(255,255,255,0.95)"; star4(g, cx + R * 0.44, cy - R * 0.22, R * 0.2, 0.2); g.fill(); star4(g, cx - R * 0.46, cy + R * 0.32, R * 0.13, 0.2); g.fill(); }
    if (e.gloss) { g.fillStyle = "rgba(255,255,255,0.35)"; g.beginPath(); g.ellipse(cx, cy + R * 0.58, R * 0.62, R * 0.2, 0, 0, Math.PI); g.fill(); }   // ánh nước (long lanh)
  }
  g.restore();
  return c;
}

function drawLid(e: EyeLook): HTMLCanvasElement {
  const c = cv(), g = c.getContext("2d")!, s = e.big ?? 1, lc = hex(e.lash ?? 0x16121a);
  g.lineCap = "round"; g.lineJoin = "round";
  // viền mi trên: nét dày ở giữa, mảnh dần về hai đầu + đuôi cánh vểnh ở khoé ngoài
  const N = 40; g.fillStyle = lc;
  const top: number[][] = [], bot: number[][] = [];
  for (let i = 0; i <= N; i++) { const u = i / N, [x, y] = upper(s, u), th = 5 + 12 * Math.sin(Math.PI * Math.min(1, u * 1.05)) * (0.75 + 0.25 * u); top.push([x, y - th * 0.8]); bot.push([x, y + 1.5]); }
  const [wx, wy] = upper(s, 1), tail = [[wx + 26 * s, wy - 22 * s], [wx + 8, wy - 3]];
  g.beginPath(); g.moveTo(top[0][0], top[0][1]); for (const p of top) g.lineTo(p[0], p[1]); g.lineTo(tail[0][0], tail[0][1]); g.lineTo(tail[1][0], tail[1][1]);
  for (let i = N; i >= 0; i--) g.lineTo(bot[i][0], bot[i][1]); g.closePath(); g.fill();
  // lông mi trên: vài nét vút ra phía khoé ngoài
  g.strokeStyle = lc; for (const [u, len, ang, w] of [[0.5, 20, -0.9, 4.4], [0.68, 24, -0.78, 4.6], [0.84, 26, -0.62, 4.2], [0.26, 14, -1.15, 3.2]] as number[][]) {
    const [x, y] = upper(s, u); g.lineWidth = w; g.beginPath(); g.moveTo(x, y - 3); g.quadraticCurveTo(x + Math.cos(ang) * len * 0.5 + 4, y + Math.sin(ang) * len * 0.5 - 6, x + Math.cos(ang) * len + 6, y + Math.sin(ang) * len); g.stroke();
  }
  // nếp mi đôi (mảnh) phía trên viền
  g.globalAlpha = 0.55; g.lineWidth = 2.2; g.beginPath(); for (let i = 4; i <= 34; i++) { const [x, y] = upper(s, i / N); const yy = y - 16 - 6 * Math.sin(Math.PI * i / N); if (i === 4) g.moveTo(x, yy); else g.lineTo(x, yy); } g.stroke(); g.globalAlpha = 1;
  // mi dưới mảnh + vài sợi lông nhỏ
  g.lineWidth = 2.6; g.beginPath(); for (let i = 0; i <= 30; i++) { const t = i / 30, w = AW * s, h = AH * s, x = CX - w + t * w * 1.98, y = CY + h * 0.08 + Math.sin(Math.PI * t) * h * 0.78 - (t > 0.8 ? (t - 0.8) * h * 0.5 : 0); if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.globalAlpha = 0.7; g.stroke(); g.globalAlpha = 1;
  g.lineWidth = 2; for (const t of [0.3, 0.5, 0.7]) { const w = AW * s, h = AH * s, x = CX - w + t * w * 1.98, y = CY + h * 0.08 + Math.sin(Math.PI * t) * h * 0.78; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 3, y + 11); g.stroke(); }
  return c;
}

function drawClosed(e: EyeLook): HTMLCanvasElement {
  const c = cv(), g = c.getContext("2d")!, s = e.big ?? 1; g.lineCap = "round"; g.strokeStyle = hex(e.lash ?? 0x16121a);
  g.lineWidth = 9; g.beginPath(); g.moveTo(CX - AW * s, CY + 4); g.quadraticCurveTo(CX + 8, CY + 52 * s, CX + AW * s * 0.98, CY - 6); g.stroke();
  g.lineWidth = 4.2; for (const [t, l] of [[0.5, 16], [0.68, 20], [0.84, 22]]) { const x = CX - AW * s + t * AW * s * 1.98, y = CY + 4 + (1 - Math.pow(2 * t - 1, 2)) * 26 * s - t * 8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l * 0.55, y + l * 0.8); g.stroke(); }
  return c;
}

function drawGlow(col: number): HTMLCanvasElement {
  const c = cv(128, 128), g = c.getContext("2d")!, gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, rgba(0xffffff, 0.75)); gr.addColorStop(0.25, rgba(col, 0.62)); gr.addColorStop(0.6, rgba(col, 0.2)); gr.addColorStop(1, rgba(col, 0));
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return c;
}
function drawStar(col: number, kind: string): HTMLCanvasElement {
  const c = cv(64, 64), g = c.getContext("2d")!, gr = g.createRadialGradient(32, 32, 0, 32, 32, 30);
  gr.addColorStop(0, rgba(0xffffff, 1)); gr.addColorStop(0.35, rgba(col, 0.55)); gr.addColorStop(1, rgba(col, 0)); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  g.fillStyle = "#ffffff";
  if (kind === "hearts") { heart(g, 32, 31, 14); g.fillStyle = hex(mix(col, 0xffffff, 0.35)); g.fill(); }
  else if (kind === "snow") { g.strokeStyle = "#ffffff"; g.lineWidth = 3; g.lineCap = "round"; for (let i = 0; i < 3; i++) { const a = (i * Math.PI) / 3; g.beginPath(); g.moveTo(32 + Math.cos(a) * 26, 32 + Math.sin(a) * 26); g.lineTo(32 - Math.cos(a) * 26, 32 - Math.sin(a) * 26); g.stroke(); } }
  else if (kind === "gems") { g.beginPath(); g.moveTo(32, 14); g.lineTo(46, 32); g.lineTo(32, 50); g.lineTo(18, 32); g.closePath(); g.fillStyle = hex(mix(col, 0xffffff, 0.55)); g.fill(); g.strokeStyle = "#fff"; g.lineWidth = 2; g.stroke(); }
  else { star4(g, 32, 32, 29, 0.16); g.fill(); }
  return c;
}

export interface EyeTextures { base: THREE.Texture; iris: THREE.Texture; lid: THREE.Texture; closed: THREE.Texture; glow: THREE.Texture | null; star: THREE.Texture | null }
const cache = new Map<string, EyeTextures>();
/** Ảnh mắt của một món (cache theo nội dung). Chỉ gọi trong trình duyệt (cần canvas). */
export function eyeTextures(e: EyeLook): EyeTextures {
  const key = JSON.stringify(e), hit = cache.get(key); if (hit) return hit;
  const gl = e.glow, sp = e.sparkle && e.sparkle !== "none" ? e.sparkle : null;
  const t: EyeTextures = { base: tex(drawBase(e)), iris: tex(drawIris(e)), lid: tex(drawLid(e)), closed: tex(drawClosed(e)), glow: gl !== undefined ? tex(drawGlow(gl)) : null, star: sp ? tex(drawStar(e.sparkC ?? e.iris2, sp)) : null };
  cache.set(key, t); return t;
}
