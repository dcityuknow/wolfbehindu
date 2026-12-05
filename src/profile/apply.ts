import { clearLooks, setLook } from "../world/soldier";
import { SQUAD } from "../config";
import { FREE_ITEMS } from "./catalog";
import { botLook, emptyLook, lookOf, type LookData } from "./look";
import { owns, profile } from "./store";
import type { GunKind, GunSkin } from "./types";

/**
 * Cầu nối hồ sơ → thế giới game. Ngoại hình lưu theo MÃ QUỐC GIA (mỗi ván mỗi nước đúng một người): [0] = bạn (đồ đang mặc trong hồ sơ),
 * 10 Bot còn lại = skin ngẫu nhiên từ danh mục MIỄN PHÍ (không cần sở hữu). Hàm này chỉ ghi dữ liệu; dựng lại mô hình là việc của rebuildCrew() (world/characters.ts).
 */
export const looks: Record<string, LookData> = {};
export function applyLooks(rnd: () => number = Math.random) {
  clearLooks(); for (const k of Object.keys(looks)) delete looks[k];
  const mine = lookOf(profile().equipped, owns);   // món không sở hữu bị bỏ qua (lookOf kiểm tra owns)
  looks[SQUAD[0]] = mine; setLook(SQUAD[0], mine);
  const free = FREE_ITEMS.map((i) => i.id);
  for (const n of SQUAD.slice(1)) { const b = botLook(free, rnd); looks[n] = b; setLook(n, b); }
}
export const lookOfEntity = (i: number): LookData => looks[SQUAD[i]] ?? emptyLook();
export const skinsFor = (i: number): Partial<Record<GunKind, GunSkin>> => lookOfEntity(i).guns;
/** Ngoại hình của chính người chơi (ngựa, yên, vệt đạn, skin súng góc thứ nhất). */
export const myLook = (): LookData => lookOfEntity(0);
