import { $, show, hide } from "../ui/dom";
import { G } from "../state";
import { clearKeys } from "../input";
import type { TaskType } from "../types";
import { TASKS } from "../story";
import { openQuiz } from "./quiz";

/**
 * Mở task tại station; gọi onWin() khi hoàn thành (→ actions.ts: station xanh, completeTask() on-chain như cũ).
 * v5.2: 5 puzzle cũ (nối dây / nhớ mã / giữ nút / van / timing) được thay bằng "FHE Console" — hỏi–đáp Zama/FHEVM (xem quiz.ts).
 * Mọi role dùng chung một panel; không đọc G.role ở đây hay trong quiz.ts.
 */
export function openMiniGame(type: TaskType, onWin: () => void) {
  const body = $("#mbody");
  show("#mini"); G.mini = true; clearKeys();
  const close = (win: boolean) => { hide("#mini"); G.mini = false; if (win) onWin(); };
  $("#mx").onclick = () => close(false);
  openQuiz(type, body, close, head(type));
}

const head = (t: TaskType) => `<h3>${TASKS[t].icon} ${TASKS[t].name}</h3>`;
