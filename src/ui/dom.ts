import { lt } from "../i18n/logs";
export const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T;
export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** Thông báo kiểu "radio chat": nền đen, chữ trắng, góc dưới bên trái; mỗi dòng tự mờ dần rồi biến mất. */
/** Cảnh giải mã cuối game gán vào đây để các dòng tiến trình (tx / KMS) cũng chạy trên khung radio. */
export const toastHook: { fn: ((m: string) => void) | null } = { fn: null };
/** Phân loại dòng log theo nội dung: lỗi (✗ ⚠ …) = đỏ, thành công (✓) = xanh lá, còn lại = bình thường. */
export const logKind = (m: string): "err" | "ok" | "" => (/^\s*(✗|⚠|❌)|\b(lỗi|error|failed|thất bại|revert)/i.test(m) ? "err" : /^\s*(✓|✔|✅)/.test(m) ? "ok" : "");
/** Lỗi kỹ thuật (JSON của RPC, mã hex…) → một câu người chơi hiểu được; chi tiết đầy đủ vẫn nằm ở console (F12). */
export function friendly(m: string): string {
  if (!/could not coalesce|payload=|jsonrpc|code=[A-Z_]{4,}|0x[0-9a-fA-F]{80,}/.test(m)) return m;
  console.warn("[log]", m);
  const why = /already known|nonce too low|underpriced|NONCE_EXPIRED/i.test(m) ? "the previous transaction is still processing"
    : /insufficient funds/i.test(m) ? "not enough gas fee"
    : /CALL_EXCEPTION|revert/i.test(m) ? "the game contract rejected this move"
    : /timeout|network|fetch|SERVER_ERROR|rate limit|\b429\b|\b50[234]\b/i.test(m) ? "network is busy, try again in a moment"
    : "something went wrong, try again";
  const at = m.search(/:\s*(Error\b|could not|\w+Error\b)|\s*\((error|action)=|\s*could not coalesce/);
  return (at > 0 ? m.slice(0, at) + ": " : "✗ ") + lt(why);
}
export function toast(m: string, link?: { text: string; href: string }) {
  m = friendly(m);
  toastHook.fn?.(m);
  const kind = logKind(m);
  const box = $("#toast"), d = document.createElement("div");
  const stamp = () => { const t = document.createElement("span"); t.className = "lg-time"; t.textContent = new Date().toLocaleTimeString("en-GB"); return t; };   // HH:MM:SS
  d.className = "rl" + (kind ? " " + kind : ""); d.append(stamp(), document.createTextNode(m + (link ? " " : "")));
  if (link) { const a = document.createElement("a"); a.href = link.href; a.target = "_blank"; a.rel = "noopener noreferrer"; a.textContent = link.text; a.style.cssText = "color:#7cf;pointer-events:auto"; d.appendChild(a); }   // tx link on the radio line
  box.appendChild(d);
  while (box.children.length > 6) box.firstElementChild!.remove();
  setTimeout(() => d.classList.add("out"), kind === "err" ? 15000 : 9000); setTimeout(() => d.remove(), kind === "err" ? 15800 : 9800);
  const log = document.getElementById("mlog");
  if (log) {   // mỗi log = MỘT dòng riêng (div), log mới nằm dòng cuối; dài thì cắt "…" (bấm vào dòng để xem đủ)
    const row = document.createElement("div");
    row.className = "lg-row" + (kind ? " " + kind : ""); row.title = m;
    row.append(stamp(), document.createTextNode(m));
    row.onclick = () => row.classList.toggle("open");
    log.appendChild(row);
    while (log.children.length > 80) log.firstElementChild!.remove();
    log.scrollTop = log.scrollHeight;
  }
}
export const show = (sel: string, flex = true) => ($(sel).style.display = flex ? "flex" : "block");
export const hide = (sel: string) => ($(sel).style.display = "none");
