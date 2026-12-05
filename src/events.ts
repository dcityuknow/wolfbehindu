/**
 * Bus sự kiện nhỏ. Các file gameplay CHỈ phát sự kiện ở đây; logic thưởng (thành tựu) nằm hết trong profile/achievements.ts.
 * Không import file nào khác của game → không vòng phụ thuộc.
 */
export type GameEvent =
  | { type: "round:end"; winner: number; role: 0 | 1 | null; alive: boolean; hunted: boolean; rounds: number }
  | { type: "kill"; friendly: boolean }
  | { type: "hit"; gun: string; head: boolean; dist: number; killed: boolean }
  | { type: "grenade:kill" }
  | { type: "horse:tamed"; coat: number }
  | { type: "summit"; frost: number }
  | { type: "swim"; seconds: number }
  | { type: "camp:ontime" }
  | { type: "vote:spyEjected" }
  | { type: "hunt:start" };

type Fn = (e: GameEvent) => void;
const subs = new Set<Fn>();
export const on = (f: Fn) => { subs.add(f); return () => subs.delete(f); };
export function emit(e: GameEvent) { for (const f of subs) { try { f(e); } catch (err) { console.warn("[events]", err); } } }

/** Cộng dồn thời gian bơi, mỗi đủ 1 giây phát 1 sự kiện (main.ts chỉ gọi hàm này mỗi khung hình). */
let swimAcc = 0;
export function swimTick(dt: number, swimming: boolean) { if (!swimming) return; swimAcc += dt; while (swimAcc >= 1) { swimAcc -= 1; emit({ type: "swim", seconds: 1 }); } }
