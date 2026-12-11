import { t } from "../i18n";
import { $ } from "../ui/dom";
import { G } from "../state";
import type { TaskType } from "../types";
import { QUIZ, ql, type QuizQ, type QuizTag } from "../data/quizBank";

/**
 * "FHE Console": task hỏi–đáp về Zama / FHEVM, thay cho 5 puzzle cũ. Thuần client — luật on-chain không đổi
 * (thắng panel → minigames.ts gọi onWin() như cũ → completeTask()).
 *
 * QUAN TRỌNG: file này KHÔNG được đọc G.role / G.ghost. Spy và commando phải thấy panel y hệt nhau (cùng pool, cùng luật, cùng nhịp).
 * Luật: tối đa 3 câu, đúng 2 là qua (đúng–đúng thì qua ngay ở câu 2); sai 2 câu thì trượt → "Hiệu chỉnh lại" bốc bộ mới.
 */

export const QUIZ_PASS = 2, QUIZ_MAX = 3;

/** Slot theo station: [slot 1, slot 2, slot 3 (tag lân cận để pool không cạn)] + tag dự phòng. */
const SLOTS: Record<TaskType, { tags: [QuizTag, QuizTag, QuizTag]; fallback: QuizTag }> = {
  radio: { tags: ["basics", "basics", "types"], fallback: "types" },
  decode: { tags: ["types", "types", "basics"], fallback: "ops" },
  fire: { tags: ["kms", "kms", "acl"], fallback: "basics" },
  water: { tags: ["ops", "ops", "types"], fallback: "basics" },
  supply: { tags: ["acl", "game", "game"], fallback: "kms" },
};
/** Độ khó mục tiêu theo số task đã làm trong ván (G.tasks = 0, 1, 2). */
const DIFF: [number, number, number][] = [[1, 1, 2], [1, 2, 2], [2, 2, 3]];

const seenMatch = new Set<string>();          // câu đã hiện trong cả ván (reset khi bắt đầu task đầu tiên)
const rnd = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const shuffle = <T,>(a: T[]) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** `code` → <code>; luôn escape trước để không chèn HTML. */
const md = (s: string) => esc(s).replace(/`([^`]+)`/g, "<code>$1</code>");

/** Chọn 1 câu cho slot: đúng tag + chưa hiện + độ khó gần mục tiêu nhất; cạn thì tag dự phòng; vẫn cạn thì xoá seen của tag đó. */
export function pickQuestion(type: TaskType, slot: number, taskIdx: number, seenPanel: Set<string>): QuizQ {
  const want = DIFF[Math.max(0, Math.min(2, taskIdx))][slot], { tags, fallback } = SLOTS[type];
  const fresh = (tag: QuizTag) => QUIZ.filter((x) => x.tag === tag && !seenPanel.has(x.id) && !seenMatch.has(x.id));
  for (const tag of [tags[slot], fallback]) {
    const pool = fresh(tag);
    if (!pool.length) continue;
    const best = Math.min(...pool.map((x) => Math.abs(x.diff - want)));
    return rnd(pool.filter((x) => Math.abs(x.diff - want) === best));
  }
  for (const x of QUIZ) if (x.tag === tags[slot]) seenMatch.delete(x.id);
  const pool = QUIZ.filter((x) => x.tag === tags[slot] && !seenPanel.has(x.id));
  return rnd(pool.length ? pool : QUIZ.filter((x) => x.tag === tags[slot]));
}

/** Vẽ panel quiz vào `b`. `head` = tiêu đề + dòng hint của task; `close(true)` = qua. */
export function openQuiz(type: TaskType, b: HTMLElement, close: (win: boolean) => void, head: string) {
  const taskIdx = G.tasks;
  if (taskIdx === 0) seenMatch.clear();
  const sid = Symbol(), cur = { sid }; (b as any).__qz = cur;            // phiên hiện tại; render lại / đóng panel thì phiên cũ vô hiệu
  const alive = () => (b as any).__qz === cur && $("#mini").style.display !== "none" && G.mini;
  let seenPanel = new Set<string>(), right = 0, wrong = 0, slot = 0, locked = false, onKey: ((e: KeyboardEvent) => void) | null = null;
  const later = (fn: () => void, ms: number) => setTimeout(() => { if (alive()) fn(); }, ms);
  const detach = () => { if (onKey) { removeEventListener("keydown", onKey, true); onKey = null; } };

  let slotRes: boolean[] = [];
  const pips = () => Array.from({ length: QUIZ_MAX }, (_, i) => `<i class="${i < slotRes.length ? (slotRes[i] ? "ok" : "no") : i === slot ? "cur" : ""}"></i>`).join("");
  const frame = (inner: string) => {
    b.innerHTML = `<div class="qz">${head}<div class="qz-sub">${esc(t("qz.sub"))}</div><div class="qz-pips">${pips()}</div>${inner}</div>`;
  };

  const brief = () => esc(t(`qz.brief.${type}`));
  const stage = () => {
    detach();
    const qn = pickQuestion(type, slot, taskIdx, seenPanel); seenPanel.add(qn.id); seenMatch.add(qn.id);
    const order = shuffle([0, 1, 2, 3]);                                  // xáo đáp án mỗi lần hiện
    locked = false;
    frame(`<p class="qz-brief">${brief()}</p><div class="qz-qn">${esc(t("qz.q", slot + 1, QUIZ_MAX))} · ${"★".repeat(qn.diff)}${"☆".repeat(3 - qn.diff)}</div>
      <div class="qz-q">${md(ql(qn.q))}</div>
      <div class="qz-a">${order.map((o, i) => `<button class="qz-opt" data-o="${o}"><b>${i + 1}</b><span>${md(ql(qn.a[o]))}</span></button>`).join("")}</div>
      <div class="qz-fb" id="qzfb"></div>`);
    const opts = [...b.querySelectorAll<HTMLButtonElement>(".qz-opt")];
    const choose = (btn: HTMLButtonElement) => {
      if (locked || !alive()) return; locked = true;
      const ok = +btn.dataset.o! === qn.correct;
      opts.forEach((x) => { x.disabled = true; if (+x.dataset.o! === qn.correct) x.classList.add("ok"); });
      if (!ok) btn.classList.add("no");
      ok ? right++ : wrong++; slotRes.push(ok);
      b.querySelector(".qz-pips")!.innerHTML = pips();
      const fb = $("#qzfb");
      fb.className = "qz-fb " + (ok ? "ok" : "no");
      fb.innerHTML = `<b>${esc(t(ok ? "qz.right" : "qz.wrong"))}</b> ${md(ql(qn.why))}`;
      const done = right >= QUIZ_PASS || wrong >= QUIZ_MAX - QUIZ_PASS + 1;
      const next = () => { detach(); if (right >= QUIZ_PASS) return pass(); if (wrong >= QUIZ_MAX - QUIZ_PASS + 1) return fail(); slot++; stage(); };
      if (ok) later(next, done ? 1300 : 1100);
      else {
        const nb = document.createElement("button"); nb.className = "qz-next"; nb.textContent = t("qz.next"); nb.onclick = () => { if (alive()) next(); }; fb.appendChild(nb);
        const k = (e: KeyboardEvent) => { if (e.code === "Enter" && alive()) { e.preventDefault(); next(); } };
        detach(); onKey = k; addEventListener("keydown", k, true);
      }
    };
    opts.forEach((x) => (x.onclick = () => choose(x)));
    onKey = (e: KeyboardEvent) => {
      if (!alive()) return detach();
      const n = /^Digit([1-4])$/.exec(e.code); if (!n) return;
      e.stopPropagation(); const btn = opts[+n[1] - 1]; if (btn) choose(btn);
    };
    addEventListener("keydown", onKey, true);
  };

  const pass = () => {
    detach();
    frame(`<div class="qz-end ok"><h2>${esc(t("qz.pass"))}</h2><p>${esc(t(`qz.win.${type}`))}</p></div>`);
    later(() => close(true), 1200);
  };
  const fail = () => {
    detach();
    frame(`<div class="qz-end no"><h2>${esc(t("qz.fail"))}</h2><p>${esc(t(`qz.lose.${type}`))}</p><button class="qz-next" id="qzre">${esc(t("qz.retry"))}</button></div>`);
    $("#qzre").onclick = () => { if (!alive()) return; right = wrong = slot = 0; slotRes = []; stage(); };
  };
  stage();
  return detach;
}
