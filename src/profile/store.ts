import { BY_ID, FREE_ITEMS } from "./catalog";
import { SLOTS, type Profile, type Slot } from "./types";

/** Hồ sơ theo địa chỉ ví (localStorage `si_profile_<addr>`); chưa nối ví → hồ sơ khách `si_profile_guest`. Chạy được khi KHÔNG có ví. */
export const PROFILE_VERSION = 1;
const mem = new Map<string, string>();   // dự phòng khi localStorage không dùng được (chế độ riêng tư / chạy kiểm thử trong Node)
const ls = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return mem.get(k) ?? null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { mem.set(k, v); } },
};
export const keyOf = (addr: string | null) => "si_profile_" + (addr ? addr.toLowerCase() : "guest");
const FREE = new Set(FREE_ITEMS.map((i) => i.id));

/** Đưa dữ liệu đọc được (có thể cũ / hỏng / bị sửa tay) về đúng dạng hiện tại. */
export function migrate(raw: unknown, address: string | null): Profile {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>;
  const short = address ? address.slice(0, 6) + "…" + address.slice(-4) : "";
  const p: Profile = {
    address: address ?? "", name: typeof r.name === "string" && r.name ? r.name.slice(0, 24) : short || "Guest", version: PROFILE_VERSION,
    owned: Array.isArray(r.owned) ? [...new Set<string>(r.owned.filter((x: unknown) => typeof x === "string" && BY_ID[x as string]))] : [],
    equipped: {}, unlocked: Array.isArray(r.unlocked) ? r.unlocked.filter((x: unknown) => typeof x === "string").slice(0, 200) : [],
    stats: {},
  };
  if (r.stats && typeof r.stats === "object") for (const [k, v] of Object.entries(r.stats)) if (typeof v === "number" && Number.isFinite(v)) p.stats[k.slice(0, 40)] = v;
  if (r.equipped && typeof r.equipped === "object") for (const s of SLOTS) {
    // hồ sơ cũ có 3 mục ngựa riêng (horseSet / horseCoat / saddle) → nay gộp thành một mục "horse": lấy món ưu tiên theo thứ tự cũ
    const id = s === "horse" ? (r.equipped.horse ?? r.equipped.horseSet ?? r.equipped.horseCoat ?? r.equipped.saddle) : r.equipped[s]; const it = typeof id === "string" ? BY_ID[id] : undefined;
    if (it && it.slot === s && (it.free || p.owned.includes(it.id))) p.equipped[s] = it.id;   // món không sở hữu không được trang bị
  }
  return p;
}

let active: string | null = null, cur: Profile | null = null;
const subs = new Set<(p: Profile) => void>();
export const onProfile = (f: (p: Profile) => void) => { subs.add(f); return () => subs.delete(f); };

export function profile(): Profile {
  if (!cur) { let raw: unknown = null; try { const s = ls.get(keyOf(active)); raw = s ? JSON.parse(s) : null; } catch { /* hồ sơ hỏng → làm lại */ } cur = migrate(raw, active); }
  return cur;
}
function commit() { const p = profile(); try { ls.set(keyOf(active), JSON.stringify(p)); } catch { /* đầy bộ nhớ: bỏ qua */ } for (const f of subs) f(p); }
/** Gọi khi đăng nhập / đổi ví (null = về khách). */
export function setActiveAddress(addr: string | null) { const a = addr ? addr.toLowerCase() : null; if (a === active && cur) return; active = a; cur = null; commit(); }
export const activeAddress = () => active;

export const owns = (id: string) => !!BY_ID[id] && (FREE.has(id) || profile().owned.includes(id));
/** Cấp 1 món (thành tựu / mua / nhận). Trả true nếu món MỚI. */
export function grant(id: string): boolean { if (!BY_ID[id] || owns(id)) return false; profile().owned.push(id); commit(); return true; }
export function equip(slot: Slot, id: string | null): boolean {
  const p = profile();
  if (id === null) { delete p.equipped[slot]; commit(); return true; }
  const it = BY_ID[id]; if (!it || it.slot !== slot || !owns(id)) return false;
  p.equipped[slot] = id; commit(); return true;
}
/** Giai đoạn 3: đồng bộ với số dư on-chain — món không còn sở hữu thì tự gỡ khỏi trang bị. `chainOwned` = tập id đang có trên chuỗi. */
export function reconcile(chainOwned: Set<string>, chainKnown: Set<string>) {
  const p = profile();
  p.owned = [...new Set([...p.owned.filter((id) => !chainKnown.has(id) || chainOwned.has(id)), ...chainOwned])].filter((id) => BY_ID[id]);
  for (const s of SLOTS) { const id = p.equipped[s]; if (id && !owns(id)) delete p.equipped[s]; }
  commit();
}
export function bump(stat: string, by = 1): number { const p = profile(); p.stats[stat] = (p.stats[stat] ?? 0) + by; commit(); return p.stats[stat]; }
export function setStat(stat: string, v: number) { profile().stats[stat] = v; commit(); }
export function markUnlocked(ach: string): boolean { const p = profile(); if (p.unlocked.includes(ach)) return false; p.unlocked.push(ach); commit(); return true; }
export function rename(name: string) { profile().name = name.replace(/[<>]/g, "").slice(0, 24) || "Guest"; commit(); }
