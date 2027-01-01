/** Bộ vũ khí mang vào trận: súng (1-3 = lục, trường, ngắm) hoặc cận chiến (1-3 = ba loại tự chọn). Lưu trên trình duyệt. */
export const LOADOUT = { melee: false, slots: [0, 1, 4, 5] };   // bộ cận chiến: phím 1-4 (không có lựu đạn)
try {
  const s = JSON.parse(localStorage.getItem("loadout") ?? "null");
  if (s && Array.isArray(s.slots) && (s.slots.length === 3 || s.slots.length === 4) && new Set(s.slots).size === s.slots.length && s.slots.every((n: unknown) => [0, 1, 2, 3, 4, 5].includes(n as number))) {
    const slots: number[] = [...s.slots];
    if (slots.length === 3) {   // bản lưu cũ chỉ có 3 ô: thêm Đại kiếm vào phím 4 (nếu đang ở ô khác thì bù loại còn thiếu vào ô đó)
      const at = slots.indexOf(5); if (at >= 0) slots[at] = [0, 1, 2, 3, 4].find((n) => !slots.includes(n))!;
      slots.push(5);
    }
    Object.assign(LOADOUT, { melee: !!s.melee, slots });
  }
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
