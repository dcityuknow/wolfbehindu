/** Bộ vũ khí mang vào trận: súng (1-3 = lục, trường, ngắm) hoặc cận chiến (1-3 = ba loại tự chọn). Lưu trên trình duyệt. */
export const LOADOUT = { melee: false, slots: [0, 1, 4] };
try {
  const s = JSON.parse(localStorage.getItem("loadout") ?? "null");
  if (s && Array.isArray(s.slots) && s.slots.length === 3 && s.slots.every((n: unknown) => [0, 1, 2, 3, 4].includes(n as number))) Object.assign(LOADOUT, { melee: !!s.melee, slots: s.slots });
} catch { /* chưa lưu / bị chặn: dùng mặc định */ }
const subs: (() => void)[] = [];
export const onLoadout = (fn: () => void) => { subs.push(fn); };
export function saveLoadout() {
  try { localStorage.setItem("loadout", JSON.stringify(LOADOUT)); } catch { /* bị chặn: chỉ giữ trong phiên */ }
  subs.forEach((f) => f());
}
/** Trang bị một món cận chiến: chuyển sang bộ cận chiến, loại đó chưa có ô thì đưa vào ô 1. */
export function useMelee(type: number) {
  LOADOUT.melee = true;
  if (!LOADOUT.slots.includes(type)) LOADOUT.slots[0] = type;
  saveLoadout();
}
export function useGuns() { LOADOUT.melee = false; saveLoadout(); }
