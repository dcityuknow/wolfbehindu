import { ITEMS } from "./catalog";
import { profile, grant, setStat } from "./store";
import { on } from "../events";
import type { Item, Rarity, Slot } from "./types";

/** Máy quay: mỗi lượt cho 11 món (mỗi ô 1 món). 3 ô vũ khí quay chung súng + cận chiến. Trọng số THEO TỪNG MÓN: càng hiếm càng khó ra. */
export const SPIN_SLOTS: Slot[] = ["outfit", "head", "face", "eyes", "gloves", "back", "gunPistol", "gunRifle", "gunSniper", "horse", "trail"]; 
/** Đồ cận chiến không có ô riêng: chia vào 3 ô vũ khí, mỗi loại chỉ nằm ở một ô. */
const MIXED: Partial<Record<Slot, Slot[]>> = { gunPistol: ["mSword", "mDagger"], gunRifle: ["mDao", "mScythe"], gunSniper: ["mSpear", "mGreat"] };
export const WEIGHT: Record<Rarity, number> = { common: 100, uncommon: 55, rare: 22, epic: 7, legendary: 2 };
export const NEW_SPINS = 5, WIN_SPINS = 5;
export const poolOf = (slot: Slot) => ITEMS.filter((i) => (i.slot === slot || MIXED[slot]?.includes(i.slot)) && !i.free);
export function roll(pool: Item[]): Item {
  let r = Math.random() * pool.reduce((s, i) => s + WEIGHT[i.rarity], 0);
  for (const i of pool) if ((r -= WEIGHT[i.rarity]) < 0) return i;
  return pool[pool.length - 1];
}
/** Số lượt còn lại; hồ sơ (ví) mới được tặng NEW_SPINS lượt. */
export function spinsLeft(): number {
  if (!profile().stats.spinInit) { setStat("spins", NEW_SPINS); setStat("spinInit", 1); }
  return profile().stats.spins ?? 0;
}
/** Trừ 1 lượt và cấp đồ NGAY (đóng cửa sổ giữa lúc quay cũng không mất). null = hết lượt. */
export function spin(): { item: Item; isNew: boolean }[] | null {
  const n = spinsLeft(); if (n < 1) return null;
  setStat("spins", n - 1);
  return SPIN_SLOTS.map((s) => roll(poolOf(s))).map((item) => ({ item, isNew: grant(item.id) }));
}
let lastAward = 0;
on((e) => {   // thắng ván → +WIN_SPINS lượt (chặn cộng đôi nếu sự kiện kết thúc ván phát 2 lần)
  if (e.type !== "round:end" || e.role === null || e.winner === 3 || e.winner === 0) return;
  if ((e.winner === 2) !== (e.role === 1) || Date.now() - lastAward < 60_000) return;
  lastAward = Date.now(); setStat("spins", spinsLeft() + WIN_SPINS);
});
