import { BY_ID } from "./catalog";
import type { Rarity } from "./types";

/** CHỈ SỐ ÁO QUẦN (slot outfit): độ hiếm càng cao thì càng mạnh. Muốn chỉnh cân bằng chỉ sửa bảng này.
 *  def = tỉ lệ giảm sát thương đạn / lựu đạn (0.1 = giảm 10%) · hp = máu cộng thêm. */
export interface GearStats { def: number; hp: number }
export const OUTFIT_STATS: Record<Rarity, GearStats> = {
  common:    { def: 0.05, hp: 10 },
  uncommon:  { def: 0.10, hp: 20 },
  rare:      { def: 0.15, hp: 35 },
  epic:      { def: 0.20, hp: 50 },
  legendary: { def: 0.28, hp: 70 },
};
const NONE: GearStats = { def: 0, hp: 0 };

/** Chỉ số của một món; không phải áo quần (hoặc id lạ) thì bằng 0. */
export function statsOf(id: string | undefined): GearStats {
  const it = id ? BY_ID[id] : undefined;
  return it && it.slot === "outfit" ? OUTFIT_STATS[it.rarity] : NONE;
}
/** Sát thương còn lại sau khi trừ phòng thủ. */
export const reduced = (dmg: number, s: GearStats) => dmg * (1 - s.def);
export const statsText = (s: GearStats, vi: boolean) =>
  `🛡 ${vi ? "Phòng thủ" : "Defense"} +${Math.round(s.def * 100)}% · ❤ ${vi ? "Máu" : "HP"} +${s.hp}`;
