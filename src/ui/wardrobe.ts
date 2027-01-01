import { pauseWorld } from "./bgPause";
import { t, locale } from "../i18n";
import { BY_ID, HAIR_COLORS, itemName, itemsOf, SLOT_ICON } from "../profile/catalog";
import { equip, onProfile, owns, profile } from "../profile/store";
import { statsOf, statsText } from "../profile/stats";
import { meleeImage } from "./meleeThumb";
import { SLOTS, type Item, type Slot } from "../profile/types";
import { LOADOUT, saveLoadout } from "../gameplay/loadout";
import { MELEE } from "../gameplay/melee";
import { MELEE_SLOTS } from "../profile/meleeShapes";
import { createAvatarView } from "./avatarView";
import { disposeThumbs, hasThumb, thumb } from "./itemThumb";

/**
 * PHÒNG THAY ĐỒ: nhân vật 3D xoay bằng chuột, tab theo slot, lưới vật phẩm ĐANG SỞ HỮU, Trang bị / Gỡ, lưu tự động (store.ts).
 * Dùng một renderer riêng (không đụng tới cảnh game). Mọi chữ lấy từ danh mục tĩnh được dựng bằng textContent — không chèn HTML thô.
 */
import "./wardrobe.css";
import { cardFrame } from "./wardrobeFrame";
const lang = () => (locale.lang === "vi" ? "vi" : "en");

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }

let root: HTMLElement | null = null, stop: (() => void) | null = null;


export function openWardrobe() {
  if (root) return;
  const resumeWorld = pauseWorld();
  
  let slot: Slot = "outfit", sel: Item | null = null;
  const colorOf = (id?: string) => id?.split(".")[2] ?? "";   // "hair.<kiểu>.<màu>"; rỗng = màu tự nhiên
  let hairColor = colorOf(profile().equipped.hair);
  const isMelee = (s: Slot) => (MELEE_SLOTS as readonly string[]).includes(s), isGun = (s: Slot) => s.startsWith("gun");
  const slots = SLOTS.filter((s) => itemsOf(s).length > 0 && !isMelee(s) && !isGun(s));
  const GUN_SLOTS = SLOTS.filter(isGun);
  const firstWeapon = (): Slot => (LOADOUT.melee ? MELEE_SLOTS[LOADOUT.slots[0]] : "gunRifle");

  root = el("div"); root.id = "wd";
  const top = el("div", "wd-top"), title = el("b", "", "👕 " + t("wd.title")), who = el("span", "wd-who"), x = el("button", "g", "✕ " + t("wd.close"));
  top.append(title, who, x);
  const body = el("div", "wd-body"), view = el("div", "wd-view"), cv = el("canvas"), hint = el("div", "wd-hint", t("wd.drag"));
  view.append(cv, hint);
  const side = el("div", "wd-side"), tabs = el("div", "wd-tabs"), grid = el("div", "wd-grid"), info = el("div", "wd-info"), colors = el("div", "wd-colors"), bar = el("div", "wd-arms");
  side.append(bar, grid, info, colors);   // bảng màu tóc: hàng ngang ở dưới cùng
  body.append(view, side); root.append(top, tabs, body); document.body.appendChild(root);

  /* ───── 3D (dùng chung với chợ: avatarView.ts) ───── */
  const av = createAvatarView(view, cv);
  const rebuild = () => av.show(sel, slot);   // chọn một món là mặc thử ngay

  /* ───── danh sách ───── */
  const draw = () => {
    const p = profile(); who.textContent = p.address ? `${p.name} · ${p.address.slice(0, 6)}…${p.address.slice(-4)}` : t("wd.guest");
    const weapon = isMelee(slot) || isGun(slot), vi = lang() === "vi";
    const btn = (text: string, on: boolean, fn: () => void) => { const b = el("button", "wd-tab" + (on ? " on" : ""), text); b.onclick = fn; return b; };
    const go = (s: Slot) => { slot = s; sel = null; draw(); rebuild(); };
    const list = slots.map((s) => btn(`${SLOT_ICON[s]} ${t("wd.s." + s)}`, s === slot, () => go(s)));
    list.push(btn(vi ? "⚔ Vũ khí" : "⚔ Weapons", weapon, () => go(firstWeapon())));
    tabs.replaceChildren(...list);
    const cur = p.equipped[slot];
    bar.classList.toggle("solo", !weapon);
    const card = (melee: boolean) => {
      const on = LOADOUT.melee === melee, viewing = weapon && isMelee(slot) === melee, c = el("div", `wd-arm ${melee ? "melee" : "ranged"}${on ? " on" : ""}${viewing ? " view" : ""}`);
      const head = el("header"), subs = el("div", "row"), keys = el("div", "row");
      head.append(el("h4", "", melee ? (vi ? "⚔ CẬN CHIẾN" : "⚔ MELEE") : (vi ? "⌖ TẦM XA" : "⌖ RANGED")),
        btn(on ? (vi ? "✓ ĐANG CHỌN" : "✓ SELECTED") : (vi ? "Chọn bộ này" : "Use this set"), false, () => { LOADOUT.melee = melee; saveLoadout(); go(firstWeapon()); }));
      subs.append(...(melee ? MELEE_SLOTS.map((s, i) => btn(MELEE[i].vi, slot === s, () => go(s))) : GUN_SLOTS.map((s) => btn(t("wd.s." + s), slot === s, () => go(s)))));
      if (melee) keys.append(...LOADOUT.slots.map((type, k) => btn(`${k + 1} - ${MELEE[type].vi} ⟳`, false, () => {   // đổi loại ở ô phím này
        let n = type; do n = (n + 1) % MELEE.length; while (LOADOUT.slots.includes(n));
        LOADOUT.slots[k] = n; saveLoadout(); go(MELEE_SLOTS[n]);
      })));
      else keys.append(...GUN_SLOTS.map((s, k) => el("span", "", `${k + 1} - ${t("wd.s." + s)}`)));
      if (!melee) keys.append(el("span", "", vi ? "4 - Lựu đạn" : "4 - Grenade"));
      c.append(head, el("small", "", vi ? "Phím trong trận" : "Match keys"), keys, el("small", "", vi ? "Ngoại hình vũ khí" : "Weapon skins"), subs);
      if (viewing) c.append(grid, info);
      return c;
    };
    if (weapon) bar.replaceChildren(card(true), card(false));
    else {   // mục khác: một bảng cùng kiểu, đủ rộng
      const c = el("div", "wd-arm melee on view"), head = el("header");
      head.append(el("h4", "", `${SLOT_ICON[slot]} ${t("wd.s." + slot)}`.toUpperCase()));
      c.append(head, grid, info); bar.replaceChildren(c);
    }
    colors.style.cssText = `display:${slot === "hair" ? "flex" : "none"};flex-direction:row;flex-wrap:wrap;justify-content:center;gap:10px;flex:none;position:sticky;bottom:0;margin-top:auto;padding:10px 4px;background:#070a1c;z-index:6`;
    colors.replaceChildren(...[{ key: "", vi: "Tự nhiên", en: "Natural", c: -1, accent: undefined as number | undefined }, ...HAIR_COLORS].map((k) => {
      const b = el("button"), css = (n: number) => "#" + n.toString(16).padStart(6, "0");   // chỉ chấm màu, không chữ
      b.setAttribute("aria-label", k[lang()]); b.setAttribute("aria-pressed", String(k.key === hairColor));
      b.style.cssText = `width:32px;height:32px;min-width:0;padding:0;margin:0;border-radius:50%;cursor:pointer;border:2px solid #fff5;outline:${k.key === hairColor ? "3px solid #fff" : "none"};outline-offset:2px`;
      b.style.background = k.c < 0 ? "linear-gradient(135deg,#15110d,#b98f58)" : k.accent != null ? `linear-gradient(135deg,${css(k.c)} 50%,${css(k.accent)} 50%)` : css(k.c);
      b.onclick = () => {   // đổi màu: giữ nguyên kiểu đang xem / đang mặc, mặc thử ngay màu mới
        hairColor = k.key; const at = (sel?.slot === "hair" ? sel.id : p.equipped.hair)?.split(".")[1];
        sel = at ? BY_ID[`hair.${at}${k.key ? "." + k.key : ""}`] ?? null : null; draw(); rebuild();
      };
      return b;
    }));
    const def = el("button", "wd-tile" + (!cur ? " eq" : ""), ""); def.append(el("i", "sw"), el("span", "", t("wd.default"))); (def.firstChild as HTMLElement).style.background = "#3b4160";
    def.style.setProperty("--frame", cardFrame(!cur ? "equipped" : "default"));
    def.onclick = () => { equip(slot, null); sel = null; draw(); rebuild(); };
    grid.replaceChildren(def, ...itemsOf(slot).filter((it) => owns(it.id) && (slot !== "hair" || colorOf(it.id) === hairColor)).map((it) => {   // chỉ hiện món đang sở hữu (gồm đồ miễn phí)
      const b = el("button", `wd-tile r-${it.rarity}` + (cur === it.id ? " eq" : "") + (sel?.id === it.id ? " sel" : ""));
      const sw = el("i", "sw"); sw.style.background = it.preview;
      const pic = el("div", "pic"); pic.append(sw);   // ô màu tạm → thay bằng ảnh 3D thật của item khi chụp xong (cùng ảnh với chợ)
      if (hasThumb(it.slot)) thumb(it, (u) => { const im = el("img"); im.src = u; im.alt = ""; pic.replaceChildren(im); }); else { sw.classList.add("big"); sw.textContent = SLOT_ICON[it.slot]; }
      const art = it.look.t === "melee" ? meleeImage(it.look.type, it.look.k) : "";
      if (art) { const im = el("img"); im.src = art; im.alt = ""; pic.replaceChildren(im); }
      b.append(pic, el("span", "", itemName(it, lang())), el("em", "wd-tier", it.rarity === "legendary" ? `(${t("wd.r.legendary")})` : ""), el("i", "wd-stars", isMelee(it.slot) || isGun(it.slot) ? "★".repeat(["common", "uncommon", "rare", "epic", "legendary"].indexOf(it.rarity) + 1) : ""), el("small", "", cur === it.id ? t("wd.equipped") : ""));
      if (slot === "outfit") { const s = statsOf(it.id); b.append(el("small", "", `🛡${Math.round(s.def * 100)}% ❤+${s.hp}`)); }
      b.style.setProperty("--frame", cardFrame(cur === it.id && it.rarity !== "legendary" && it.rarity !== "epic" ? "equipped" : it.rarity));
      b.onclick = () => { sel = it; draw(); rebuild(); }; return b;
    }));
    info.replaceChildren();
    if (sel && sel.slot === slot && owns(sel.id)) {
      const it = sel;
      info.append(el("b", "", itemName(it, lang())), el("span", `wd-rar r-${it.rarity}`, t("wd.r." + it.rarity)));
      if (it.look.t === "melee" && !isMelee(slot)) { const im = el("img"); im.src = meleeImage(it.look.type, it.look.k); im.alt = ""; im.style.cssText = "height:180px;width:100%;object-fit:contain"; info.append(im); }
      if (slot === "outfit") info.append(el("div", "wd-note", statsText(statsOf(it.id), lang() === "vi")));
      { const b = el("button", "", cur === it.id ? t("wd.unequip") : t("wd.equip")); b.onclick = () => { equip(slot, cur === it.id ? null : it.id); sel = null; draw(); rebuild(); }; info.append(b); }
    }
    if (slot === "hair" && p.equipped.head) info.append(el("div", "wd-note", t("wd.hairNote")));
    if (slot === "horse" || slot === "trail") info.append(el("div", "wd-note", t(slot === "trail" ? "wd.trailNote" : "wd.horseNote")));
  };
  const off = onProfile(() => { if (sel && !owns(sel.id)) { sel = null; rebuild(); } draw(); });   // món vừa bán / chuyển đi thì bỏ khỏi người
  draw(); rebuild();

  const close = () => {
    resumeWorld();
    av.dispose(); disposeThumbs(); off(); root?.remove(); root = null; stop = null;
    document.removeEventListener("keydown", onKey, true);
  };
  const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
  document.addEventListener("keydown", onKey, true); x.onclick = close; stop = close;
}
export const closeWardrobe = () => stop?.();
