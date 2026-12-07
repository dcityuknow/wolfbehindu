import { t, locale } from "../i18n";
import { BY_ID, itemName, itemsOf, SLOT_ICON } from "../profile/catalog";
import { ACHIEVEMENTS } from "../profile/achievements";
import { equip, onProfile, owns, profile } from "../profile/store";
import { SLOTS, type Item, type Slot } from "../profile/types";
import { createAvatarView } from "./avatarView";
import { disposeThumbs, hasThumb, thumb } from "./itemThumb";

/**
 * PHÒNG THAY ĐỒ: nhân vật 3D xoay bằng chuột, tab theo slot, lưới vật phẩm (có / chưa có), Trang bị / Gỡ, xem thử cả món chưa sở hữu (nhãn "Xem thử"), lưu tự động (store.ts).
 * Dùng một renderer riêng (không đụng tới cảnh game). Mọi chữ lấy từ danh mục tĩnh được dựng bằng textContent — không chèn HTML thô.
 */
const lang = () => (locale.lang === "vi" ? "vi" : "en");

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }

let root: HTMLElement | null = null, stop: (() => void) | null = null;

/** Đọc số dư ERC-1155 trên chuỗi (vật phẩm thắng đấu giá / mua ở chợ) → ghi vào hồ sơ; hồ sơ đổi thì kho tự vẽ lại (onProfile). Trước đây chỉ làm khi mở CHỢ nên thắng xong mở kho vẫn không thấy. */
async function syncChainItems() {
  try { const m = await import("../web3/market"), { ctx } = await import("../web3/context"); if (ctx.account && m.hasMarket()) await m.myItems(); } catch (e) { console.warn("[wardrobe] chain sync", e); }
}

export function openWardrobe() {
  if (root) return;
  void syncChainItems();
  let slot: Slot = "outfit", sel: Item | null = null;
  const slots = SLOTS.filter((s) => itemsOf(s).length > 0);
  root = el("div"); root.id = "wd";
  const top = el("div", "wd-top"), title = el("b", "", "👕 " + t("wd.title")), who = el("span", "wd-who"), x = el("button", "g", "✕ " + t("wd.close"));
  top.append(title, who, x);
  const body = el("div", "wd-body"), view = el("div", "wd-view"), cv = el("canvas"), hint = el("div", "wd-hint", t("wd.drag"));
  view.append(cv, hint);
  const side = el("div", "wd-side"), tabs = el("div", "wd-tabs"), grid = el("div", "wd-grid"), info = el("div", "wd-info");
  side.append(tabs, grid, info); body.append(view, side); root.append(top, body); document.body.appendChild(root);

  /* ───── 3D (dùng chung với chợ: avatarView.ts) ───── */
  const av = createAvatarView(view, cv);
  const rebuild = () => av.show(sel, slot);   // chọn một món (đã có hay chưa) là mặc thử ngay

  /* ───── danh sách ───── */
  const lockText = (it: Item) => { const a = ACHIEVEMENTS.find((q) => q.id === it.unlock); return a ? `${a.name[lang()]} — ${a.desc[lang()]}` : ""; };
  const draw = () => {
    const p = profile(); who.textContent = p.address ? `${p.name} · ${p.address.slice(0, 6)}…${p.address.slice(-4)}` : t("wd.guest");
    tabs.replaceChildren(...slots.map((s) => { const b = el("button", "wd-tab" + (s === slot ? " on" : ""), `${SLOT_ICON[s]} ${t("wd.s." + s)}`); b.onclick = () => { slot = s; sel = null; draw(); rebuild(); }; return b; }));
    const cur = p.equipped[slot];
    const def = el("button", "wd-tile" + (!cur ? " eq" : ""), ""); def.append(el("i", "sw"), el("span", "", t("wd.default"))); (def.firstChild as HTMLElement).style.background = "#3b4160";
    def.onclick = () => { equip(slot, null); sel = null; draw(); rebuild(); };
    grid.replaceChildren(def, ...itemsOf(slot).map((it) => {
      const has = owns(it.id), b = el("button", `wd-tile r-${it.rarity}` + (cur === it.id ? " eq" : "") + (!has ? " lock" : "") + (sel?.id === it.id ? " sel" : ""));
      const sw = el("i", "sw"); sw.style.background = it.preview;
      const pic = el("div", "pic"); pic.append(sw);   // ô màu tạm → thay bằng ảnh 3D thật của item khi chụp xong (cùng ảnh với chợ)
      if (hasThumb(it.slot)) thumb(it, (u) => { const im = el("img"); im.src = u; im.alt = ""; pic.replaceChildren(im); }); else { sw.classList.add("big"); sw.textContent = SLOT_ICON[it.slot]; }
      b.append(pic, el("span", "", itemName(it, lang())), el("small", "", has ? (cur === it.id ? t("wd.equipped") : "") : "🔒 " + t("wd.tryon")));
      b.onclick = () => { sel = it; draw(); rebuild(); }; return b;
    }));
    info.replaceChildren();
    if (sel && sel.slot === slot) {
      const it = sel, has = owns(it.id);
      info.append(el("b", "", itemName(it, lang())), el("span", `wd-rar r-${it.rarity}`, t("wd.r." + it.rarity)));
      if (has) { const b = el("button", "", cur === it.id ? t("wd.unequip") : t("wd.equip")); b.onclick = () => { equip(slot, cur === it.id ? null : it.id); sel = null; draw(); rebuild(); }; info.append(b); }
      else { info.append(el("div", "wd-lock", "🔒 " + t("wd.unlockBy", lockText(it) || t("wd.shop"))), el("div", "wd-try", t("wd.tryNote"))); }
    }
    if (slot === "horseCoat" || slot === "saddle" || slot === "horseSet" || slot === "trail") info.append(el("div", "wd-note", t(slot === "trail" ? "wd.trailNote" : "wd.horseNote")));
  };
  const off = onProfile(() => { draw(); });
  draw(); rebuild();

  const close = () => {
    av.dispose(); disposeThumbs(); off(); root?.remove(); root = null; stop = null;
    document.removeEventListener("keydown", onKey, true);
  };
  const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
  document.addEventListener("keydown", onKey, true); x.onclick = close; stop = close;
}
export const closeWardrobe = () => stop?.();
