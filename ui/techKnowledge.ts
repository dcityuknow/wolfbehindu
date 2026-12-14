import { pauseWorld } from "./bgPause";
import { t, locale, type Lang } from "../i18n";
import "../tech.css";
import { createTechStage } from "./techScenes";

/**
 * "Technology knowledge": màn toàn màn hình, điện ảnh, giải thích công nghệ (ví game + Zama FHE) qua 6 chương:
 *  intro (đường ống mã hoá) · ví · vai trò · bỏ phiếu · chợ đấu giá kín · tổng kết công khai / mã hoá.
 * Mở từ nút cạnh bộ chọn ngôn ngữ; đóng bằng ✕ / Esc / nút cuối trang. Mọi chữ từ i18n "tk.*" (đủ 13 ngôn ngữ).
 */

/** Tên mục (nút 🧬 ở màn intro + tiêu đề màn) theo từng ngôn ngữ; thuật ngữ "FHE" và tên game "Z Delta" giữ nguyên. */
export const TK_BTN: Record<Lang, string> = {
  vi: "FHE vận hành Z Delta như thế nào", en: "How FHE Powers Z Delta", ru: "Как FHE приводит в действие Z Delta", ng: "How FHE Dey Power Z Delta",
  bn: "FHE কীভাবে Z Delta চালায়", id: "Cara FHE Menggerakkan Z Delta", hi: "FHE Z Delta को कैसे चलाता है", zh: "FHE 如何驱动 Z Delta",
  fil: "Paano Pinapagana ng FHE ang Z Delta", uk: "Як FHE забезпечує роботу Z Delta", ko: "FHE는 Z Delta를 어떻게 움직일까",
  fr: "Comment le FHE fait tourner Z Delta", ar: "كيف بيشغّل الـ FHE لعبة Z Delta",
};

const hx = (n: number, seed: number) => { let s = seed * 9301 + 49297, o = "0x"; for (let i = 0; i < n; i++) { s = (s * 9301 + 49297) % 233280; o += "0123456789abcdef"[s % 16]; } return o; };
const step = (p: string, n: number, ico: string) => `<li class="tk-step" style="--d:${n * 0.12}s"><i>${ico}</i><div><b>${t(`${p}.s${n}`)}</b><span>${t(`${p}.s${n}b`)}</span></div></li>`;
const head = (p: string, n: number) => `<header class="tk-head"><div class="tk-eyebrow">${t(`tk.${p}.eyebrow`)}</div><h2>${t(`tk.${p}.title`)}</h2>${t(`tk.${p}.sub`) !== `tk.${p}.sub` ? `<p>${t(`tk.${p}.sub`)}</p>` : ""}</header>`;

/* ── 0 · intro: đường ống mã hoá ── */
const pipe = () => {
  const nodes: [string, string][] = [["🎮", "1"], ["🔒", "2"], ["🧩", "3"], ["⚙️", "4"], ["🔓", "5"]];
  return `<div class="tk-pipe">${nodes.map(([ico, k], i) => `${i ? `<div class="tk-wire"><u></u><u></u><u></u></div>` : ""}<div class="tk-node n${k}" style="--d:${i * 0.15}s"><div class="ic">${ico}</div><b>${t(`tk.p.${k}`)}</b><small>${t(`tk.p.${k}s`)}</small>${k === "1" ? `<code class="plain">vote = 4</code>` : k === "3" ? `<code class="ct">${hx(10, 7)}…</code>` : k === "4" ? `<code class="ct">select(gt(a,b), a, b)</code>` : k === "5" ? `<code class="plain">Bot 4</code>` : ""}</div>`).join("")}</div>`;
};
const intro = () => `<section class="tk-ch tk-hero" data-ch="0"><div class="tk-wrap"><div class="tk-eyebrow">${t("tk.h.eyebrow")}</div><h1>${t("tk.h.title")}</h1><p class="lead">${t("tk.h.sub")}</p><div class="tk-3d tall" data-scene="0"></div><div class="tk-scrollhint">${t("tk.scroll")} ↓</div></div></section>`;

/* ── 1 · ví ── */
const wnode = (c: string, ico: string, a: string, b: string) => `<div class="tk-wn ${c}"><span>${ico}</span><b>${t(a)}</b><small>${t(b)}</small></div>`;
const wlink = (c: string, l: string) => `<div class="tk-wl ${c}"><em>${t(l)}</em><div class="line"><u></u></div></div>`;
const wallets = () => `<section class="tk-ch" data-ch="1"><div class="tk-wrap">${head("w", 1)}
 <div class="tk-3d" data-scene="1"></div>
 <div class="tk-trio">${[["💸", 1], ["🚫", 2], ["⛽", 3]].map(([i, n]) => `<div class="tk-pill"><span>${i}</span><div><b>${t(`tk.w.t${n}`)}</b><small>${t(`tk.w.t${n}b`)}</small></div></div>`).join("")}</div></div></section>`;

/* ── 2 · vai trò ── */
const roles = () => `<section class="tk-ch" data-ch="2"><div class="tk-wrap">${head("r", 2)}
 <div class="tk-split"><ol class="tk-steps">${step("tk.r", 1, "🎲")}${step("tk.r", 2, "📦")}${step("tk.r", 3, "🗝️")}${step("tk.r", 4, "🔓")}</ol>
 <div class="tk-vis"><div class="tk-3d" data-scene="2"></div>
 <div class="tk-vs"><div><small>${t("tk.r.obs")}</small><code>${hx(18, 11)}…</code></div><div class="ok"><small>${t("tk.r.me")}</small><b>${t("tk.r.spy")}</b></div></div></div></div></div></section>`;

/* ── 3 · bỏ phiếu ── */
const voting = () => `<section class="tk-ch" data-ch="3"><div class="tk-wrap">${head("v", 3)}
 <div class="tk-split"><ol class="tk-steps">${step("tk.v", 1, "✉️")}${step("tk.v", 2, "🧮")}${step("tk.v", 3, "📈")}${step("tk.v", 4, "⚖️")}</ol>
 <div class="tk-vis"><div class="tk-3d" data-scene="3"></div>
 <div class="tk-vs two"><div class="ok"><small>${t("tk.v.pub")}</small><b>${t("tk.v.pubb")}</b></div><div><small>${t("tk.v.hid")}</small><code>${t("tk.v.hidb")}</code></div></div></div></div></div></section>`;

/* ── 4 · chợ ── */
const market = () => `<section class="tk-ch" data-ch="4"><div class="tk-wrap">${head("m", 4)}
 <div class="tk-split"><ol class="tk-steps">${step("tk.m", 1, "🔒")}${step("tk.m", 2, "🪙")}${step("tk.m", 3, "🏁")}${step("tk.m", 4, "🏆")}</ol>
 <div class="tk-vis"><div class="tk-3d" data-scene="4"></div>
 </div></div></section>`;

/* ── 5 · tổng kết ── */
const summary = () => `<section class="tk-ch" data-ch="5"><div class="tk-wrap">${head("s", 5)}
 <div class="tk-3d sm" data-scene="5"></div>
 <div class="tk-cmp"><div class="pub"><h3>${t("tk.s.vis")}</h3><ul>${[1, 2, 3, 4].map((i) => `<li>${t(`tk.s.v${i}`)}</li>`).join("")}</ul></div><div class="enc"><h3>${t("tk.s.enc")}</h3><ul>${[1, 2, 3, 4].map((i) => `<li>${t(`tk.s.e${i}`)}</li>`).join("")}</ul></div></div>
 <p class="tk-note">${t("tk.s.note")}</p><button class="tk-cta" data-close>${t("tk.back")}</button></div></section>`;

/** Mưa ký tự hex mờ làm nền (chỉ chạy khi màn đang mở). */
function rain(cv: HTMLCanvasElement, alive: () => boolean) {
  const x = cv.getContext("2d")!; let cols: number[] = [], w = 0, h = 0; const fs = 16;
  const size = () => { w = cv.width = innerWidth; h = cv.height = innerHeight; cols = Array.from({ length: Math.ceil(w / fs) }, () => Math.random() * -50); };
  size(); addEventListener("resize", size);
  const tick = () => {
    if (!alive()) return;
    x.fillStyle = "rgba(4,6,16,.12)"; x.fillRect(0, 0, w, h); x.font = `${fs}px ui-monospace,Consolas,monospace`;
    cols.forEach((y, i) => { x.fillStyle = Math.random() < 0.04 ? "#bfe9ff" : "rgba(80,140,255,.55)"; x.fillText("0123456789abcdef"[(Math.random() * 16) | 0], i * fs, y * fs); cols[i] = y * fs > h && Math.random() > 0.975 ? 0 : y + 0.5; });
    requestAnimationFrame(tick);
  };
  return () => { x.clearRect(0, 0, w, h); requestAnimationFrame(tick); };
}

export function mountTech(openBtn: HTMLElement) {
  let resumeWorld: (() => void) | null = null;   // đang mở: tạm dừng thế giới 3D phía sau (bgPause.ts)
  const el = document.createElement("div"); el.id = "tkv"; el.hidden = true; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true");
  const chs = [0, 1, 2, 3, 4, 5];
  el.innerHTML = `<canvas class="tk-rain"></canvas><div class="tk-glow"></div>
   <div class="tk-top"><div class="tk-title">🧬 ${TK_BTN[locale.lang]}</div><nav class="tk-dots">${chs.map((i) => `<button data-go="${i}" title="${t(`tk.ch.${i}`)}"><i></i><span>${t(`tk.ch.${i}`)}</span></button>`).join("")}</nav><button class="tk-x" data-close aria-label="${t("tk.close")}">✕</button></div>
   <div class="tk-scroll">${intro()}${wallets()}${roles()}${voting()}${market()}${summary()}</div>`;
  document.body.appendChild(el);
  const sc = el.querySelector<HTMLElement>(".tk-scroll")!, dots = [...el.querySelectorAll<HTMLElement>(".tk-dots button")], secs = [...el.querySelectorAll<HTMLElement>(".tk-ch")];
  const stage = createTechStage(el); let open = false; const startRain = rain(el.querySelector(".tk-rain")!, () => open);
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    e.target.classList.toggle("in", e.isIntersecting);
    if (e.isIntersecting) { const n = +(e.target as HTMLElement).dataset.ch!; dots.forEach((d, i) => d.classList.toggle("on", i === n)); }
  }), { root: sc, threshold: 0.45 });
  secs.forEach((s) => io.observe(s));
  const show = (o: boolean) => {
    open = o; resumeWorld?.(); resumeWorld = o ? pauseWorld() : null; el.hidden = !o; document.documentElement.classList.toggle("tk-lock", o); openBtn.setAttribute("aria-expanded", String(o));
    if (o) { sc.scrollTop = 0; startRain(); try { stage.start(); } catch { /* không có WebGL */ } el.querySelector<HTMLElement>(".tk-x")!.focus(); } else { stage.stop(); openBtn.focus(); }
  };
  openBtn.onclick = (e) => { e.stopPropagation(); show(true); };
  el.addEventListener("click", (e) => {
    const tg = e.target as HTMLElement;
    if (tg.closest("[data-close]")) show(false);
    const g = tg.closest<HTMLElement>("[data-go]"); if (g) secs[+g.dataset.go!].scrollIntoView({ behavior: "smooth" });
  });
  addEventListener("keydown", (e) => { if (open && e.key === "Escape") { e.stopPropagation(); show(false); } }, true);
}
