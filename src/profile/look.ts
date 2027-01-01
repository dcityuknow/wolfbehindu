import { BY_ID, DEF_KEYS } from "./catalog";
import { lightSet } from "./horseLight";
import type { GunKind, GunSkin, HorseCoatLook, HorseSetLook, SaddleLook, Slot } from "./types";

/** Kết quả gộp từ bộ đồ đang mặc — dữ liệu thuần (không import three) để dùng chung cho soldier / súng / ngựa / phòng thay đồ và để kiểm thử. */
export interface LookData {
  /** ghi đè lên định nghĩa lính (chỉ các khoá trong DEF_KEYS) */
  def: Record<string, unknown>;
  outfitNation?: string;
  /** id bộ áo quần đang mặc — để tính chỉ số (profile/stats.ts) */
  outfit?: string;
  guns: Partial<Record<GunKind, GunSkin>>;
  horse?: HorseCoatLook; saddle?: SaddleLook; horseSet?: HorseSetLook; trail?: number; /** mẫu đang trang bị cho từng loại cận chiến: { loại: mẫu } */
  melee?: Record<number, number>;
}
/** "Không đội mũ" (`bare`): đầu dựng đủ kiểu tóc. */
export const BARE_HAT = { kind: "none", c: 0, bare: true };
export const emptyLook = (): LookData => ({ def: {}, guns: {} });

/** `owns` = hàm kiểm tra sở hữu (món không sở hữu bị bỏ qua — chống khai gian ở hồ sơ cục bộ). `tryOn` = món xem thử (phòng thay đồ), bỏ qua kiểm tra sở hữu. */
export function lookOf(equipped: Partial<Record<Slot, string>>, owns: (id: string) => boolean, tryOn?: { slot: Slot; id: string } | { slot: Slot; id: string }[] | null): LookData {
  const out = emptyLook();
  const eq: Partial<Record<Slot, string>> = { ...equipped };
  const tries = tryOn ? (Array.isArray(tryOn) ? tryOn : [tryOn]) : [], tried = new Set(tries.map((x) => x.id));   // nhiều món xem thử cùng lúc (mỗi slot một món)
  for (const x of tries) if (BY_ID[x.id]?.slot === x.slot) eq[x.slot] = x.id;
  for (const [slot, id] of Object.entries(eq) as [Slot, string][]) {
    const it = BY_ID[id]; if (!it || it.slot !== slot) continue;
    if (!tried.has(id) && !owns(id)) continue;
    if (slot === "outfit") out.outfit = id;
    const l = it.look;
    switch (l.t) {
      case "def": {
        if (l.outfitNation) out.outfitNation = l.outfitNation;
        for (const k of DEF_KEYS) if (k in l.def) out.def[k] = l.def[k];
        break;
      }
      case "gun": out.guns[l.gun] = { ...l.skin }; break;
      case "horse": out.horse = { ...l.coat }; if (l.saddle) out.saddle = { ...l.saddle }; break;
      case "horseSet": out.horseSet = { ...l.set }; break;
      case "eyes": out.def.eyes = { ...l.eyes }; break;
      case "trail": out.trail = l.color; break;
      case "melee": (out.melee ??= {})[l.type] = l.k; break;
    }
  }
  if (out.def.hairStyle && !out.def.hat) out.def.hat = { ...BARE_HAT };   // đã chọn tóc mà không chọn mũ → để đầu trần (mũ mặc định của nước sẽ che mất tóc)
  if (out.horse && !out.horseSet) out.horseSet = lightSet(out.horse, out.saddle);   // ngựa đổi màu: giáp thường cùng khung với bộ Hắc Kim (xem horseLight.ts)
  if (out.horseSet) { out.horse ??= { ...out.horseSet.coat }; out.saddle ??= { ...out.horseSet.saddle }; }   // ngựa trọn bộ kèm màu lông + yên
  return out;
}

/** Bot dùng skin ngẫu nhiên từ danh mục MIỄN PHÍ (không cần sở hữu). `rnd` truyền vào để kiểm thử được. */
export function botLook(freeIds: string[], rnd: () => number = Math.random): LookData {
  const bySlot = new Map<Slot, string[]>();
  for (const id of freeIds) { const it = BY_ID[id]; if (it && it.slot !== "hair" && it.slot !== "beard") { const a = bySlot.get(it.slot) ?? []; a.push(id); bySlot.set(it.slot, a); } }
  const eq: Partial<Record<Slot, string>> = {};
  for (const [slot, ids] of bySlot) if (rnd() < 0.6) eq[slot] = ids[Math.floor(rnd() * ids.length)];   // 40% giữ đồ mặc định của quốc gia
  const beards = freeIds.filter((id) => BY_ID[id]?.slot === "beard");
  if (beards.length && rnd() < 0.3) eq.beard = beards[Math.floor(rnd() * beards.length)];   // khoảng 30% bot để râu
  return lookOf(eq, () => true);
}
