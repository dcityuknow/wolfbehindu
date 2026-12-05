import * as THREE from "three";
import { t, locale } from "../i18n";
import { BY_ID, itemName, itemsOf } from "../profile/catalog";
import { ACHIEVEMENTS } from "../profile/achievements";
import { lookOf } from "../profile/look";
import { equip, onProfile, owns, profile } from "../profile/store";
import { SLOTS, type Item, type Slot } from "../profile/types";
import { buildSoldier, mergeDef, nativeDef } from "../world/soldier";
import { attachGun, equipGun } from "../world/guns";
import { curlArm } from "../world/gunpose";
import { COLORS, SQUAD } from "../config";

/**
 * PHÒNG THAY ĐỒ: nhân vật 3D xoay bằng chuột, tab theo slot, lưới vật phẩm (có / chưa có), Trang bị / Gỡ, xem thử cả món chưa sở hữu (nhãn "Xem thử"), lưu tự động (store.ts).
 * Dùng một renderer riêng (không đụng tới cảnh game). Mọi chữ lấy từ danh mục tĩnh được dựng bằng textContent — không chèn HTML thô.
 */
const lang = () => (locale.lang === "vi" ? "vi" : "en");
const GUN_OF: Partial<Record<Slot, "pistol" | "rifle" | "sniper">> = { gunPistol: "pistol", gunRifle: "rifle", gunSniper: "sniper" };
const SLOT_ICON: Record<Slot, string> = { outfit: "🪖", head: "🎩", face: "🕶", gloves: "🧤", back: "🎒", gunPistol: "🔫", gunRifle: "🔫", gunSniper: "🎯", horseCoat: "🐎", saddle: "🏇", trail: "✨", emote: "😀" };

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }

let root: HTMLElement | null = null, stop: (() => void) | null = null;

export function openWardrobe() {
  if (root) return;
  let slot: Slot = "outfit", sel: Item | null = null;
  const slots = SLOTS.filter((s) => itemsOf(s).length > 0);
  root = el("div"); root.id = "wd";
  const top = el("div", "wd-top"), title = el("b", "", "👕 " + t("wd.title")), who = el("span", "wd-who"), x = el("button", "g", "✕ " + t("wd.close"));
  top.append(title, who, x);
  const body = el("div", "wd-body"), view = el("div", "wd-view"), cv = el("canvas"), hint = el("div", "wd-hint", t("wd.drag"));
  view.append(cv, hint);
  const side = el("div", "wd-side"), tabs = el("div", "wd-tabs"), grid = el("div", "wd-grid"), info = el("div", "wd-info");
  side.append(tabs, grid, info); body.append(view, side); root.append(top, body); document.body.appendChild(root);

  /* ───── 3D ───── */
  const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, 0.1, 50); cam.position.set(0, 1.15, 4.6); cam.lookAt(0, 0.95, 0);
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x303848, 1.7)); const sun = new THREE.DirectionalLight(0xffffff, 2.6); sun.position.set(2.5, 4, 3.5); scene.add(sun);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1.1, 40), new THREE.MeshBasicMaterial({ color: 0x1a2252, transparent: true, opacity: 0.8 })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
  const pivot = new THREE.Group(); scene.add(pivot);
  let avatar: THREE.Group | null = null, yaw = 0.5, drag = -1, idle = 0;

  const rebuild = () => {
    if (avatar) { pivot.remove(avatar); avatar.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); }); avatar = null; }
    const p = profile(), tryOn = sel && !owns(sel.id) ? { slot: sel.slot, id: sel.id } : null;   // món chưa sở hữu: chỉ XEM THỬ, không ghi vào hồ sơ
    const L = lookOf(p.equipped, owns, sel ? { slot: sel.slot, id: sel.id } : tryOn);
    // chọn một món đã sở hữu cũng hiện ngay (kể cả đang gỡ): `sel` luôn được thử lên người
    const def = mergeDef(nativeDef(SQUAD[0]), L);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
    const s = buildSoldier(def, mat, COLORS[0]), g = s.g;
    const gid = GUN_OF[slot] ?? "rifle";
    const rig = attachGun(g, gid, false, def.pack ? -0.27 : -0.16, L.guns); equipGun(rig, gid);
    const th = -0.75; s.armL.rotation.set(th, 0, 0.3); s.armR.rotation.set(th, 0, -0.3);   // dáng cầm súng hạ thấp như Bot đi tuần (characters.ts)
    for (const a of [s.armL, s.armR]) { a.userData.elbow.rotation.x = -1.0; curlArm(a, 1.4, 0.8); }
    rig.pivot.rotation.x = 0.1; rig.pivot.position.y = 1.204;
    avatar = g; pivot.add(g);
  };
  const size = () => { const r = view.getBoundingClientRect(); renderer.setSize(r.width, r.height, false); cam.aspect = r.width / Math.max(1, r.height); cam.updateProjectionMatrix(); };
  const ro = new ResizeObserver(size); ro.observe(view); size();
  cv.addEventListener("pointerdown", (e) => { drag = e.clientX; cv.setPointerCapture(e.pointerId); idle = 0; });
  cv.addEventListener("pointermove", (e) => { if (drag >= 0) { yaw += (e.clientX - drag) * 0.012; drag = e.clientX; idle = 0; } });
  const up = () => { drag = -1; }; cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
  let raf = 0, last = performance.now();
  const loop = (now: number) => { raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (now - last) / 1e3); last = now; idle += dt; if (drag < 0 && idle > 2) yaw += dt * 0.5; pivot.rotation.y = yaw; renderer.render(scene, cam); };
  raf = requestAnimationFrame(loop);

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
      b.append(sw, el("span", "", itemName(it, lang())), el("small", "", has ? (cur === it.id ? t("wd.equipped") : "") : "🔒 " + t("wd.tryon")));
      b.onclick = () => { sel = it; draw(); rebuild(); }; return b;
    }));
    info.replaceChildren();
    if (sel && sel.slot === slot) {
      const it = sel, has = owns(it.id);
      info.append(el("b", "", itemName(it, lang())), el("span", `wd-rar r-${it.rarity}`, t("wd.r." + it.rarity)));
      if (has) { const b = el("button", "", cur === it.id ? t("wd.unequip") : t("wd.equip")); b.onclick = () => { equip(slot, cur === it.id ? null : it.id); sel = null; draw(); rebuild(); }; info.append(b); }
      else { info.append(el("div", "wd-lock", "🔒 " + t("wd.unlockBy", lockText(it) || t("wd.shop"))), el("div", "wd-try", t("wd.tryNote"))); }
    }
    if (slot === "horseCoat" || slot === "saddle" || slot === "trail") info.append(el("div", "wd-note", t(slot === "trail" ? "wd.trailNote" : "wd.horseNote")));
  };
  const off = onProfile(() => { draw(); });
  draw(); rebuild();

  const close = () => {
    cancelAnimationFrame(raf); ro.disconnect(); off(); renderer.dispose(); renderer.forceContextLoss?.(); root?.remove(); root = null; stop = null;
    document.removeEventListener("keydown", onKey, true);
  };
  const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
  document.addEventListener("keydown", onKey, true); x.onclick = close; stop = close;
}
export const closeWardrobe = () => stop?.();
