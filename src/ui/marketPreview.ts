import { locale } from "../i18n";
import { GUNS } from "../config";
import { BY_ID, itemName } from "../profile/catalog";
import { owns, profile } from "../profile/store";
import type { Item, Rarity, Slot } from "../profile/types";
import { createAvatarView, GUN_OF, type AnchorName, type Anchors } from "./avatarView";

/**
 * THẺ MÔ PHỎNG NHÂN VẬT của Chợ (máy quay số): khung HUD, tên bộ đồ + độ hiếm, đường chú thích bám theo mô hình 3D,
 * thống kê độ hiếm của bộ đang xem và hàng nút (cưỡi ngựa · góc đầu · phóng to · toàn khung).
 */
const L = (vi: string, en: string) => (locale.lang === "vi" ? vi : en);
const RARITIES: Rarity[] = ["legendary", "epic", "rare", "uncommon", "common"];
const RN: Record<Rarity, [string, string]> = { common: ["Thường", "Common"], uncommon: ["Khá", "Uncommon"], rare: ["Hiếm", "Rare"], epic: ["Sử thi", "Epic"], legendary: ["Huyền thoại", "Legendary"] };
const RC: Record<Rarity, string> = { common: "#9aa8c8", uncommon: "#3fd18b", rare: "#4d9bff", epic: "#b86bff", legendary: "#ffb52e" };

/* Chỗ đặt từng nhãn (top tính theo % chiều cao thẻ) — điểm cuối đường kẻ thì bám theo mô hình. */
const CALLOUTS: { key: AnchorName; side: "l" | "r"; top: number; title: [string, string] }[] = [
  { key: "head", side: "r", top: 19, title: ["ĐẦU", "HEAD"] },
  { key: "gun", side: "r", top: 55, title: ["VŨ KHÍ", "WEAPON"] },
  { key: "armor", side: "l", top: 50, title: ["QUÂN PHỤC", "ARMOR"] },
  { key: "back", side: "r", top: 66, title: ["SAU LƯNG", "BACK"] },
];

const svg = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const I_PLAY = svg('<path d="M12 3 4 7.5v9L12 21l8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9"/>');
const I_SPIN = svg('<path d="M20 12c0 2.200-3.600 4-8 4s-8-1.800-8-4 3.600-4 8-4c2 0 3.900.4 5.3 1M14 13l-3 3 3 3"/>');
const I_RESET = svg('<path d="M5 12a7 7 0 1 0 2.100-5M5 4v4h4"/>');
const I_ZOOM = svg('<circle cx="10.500" cy="10.500" r="6"/><path d="m15 15 5 5M8 10.500h5M10.500 8v5"/>');
const I_FULL = svg('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>');
const I_HORSE = svg('<path d="M6 21c0-5 4-6 5-8l-4 1-2-2 6-7V3l3 3c3 1 5 5 5 9v6z"/>');

const CSS = `#mk .pv{position:absolute;inset:0;overflow:hidden;container-type:size;border:1px solid #2c5573;border-radius:18px;color:#dff3ff;background:radial-gradient(ellipse 80% 45% at 50% 62%,#1d5568cc,#0000 70%),linear-gradient(#12283b,#0b1826 55%,#070e18);box-shadow:inset 0 0 40px #000a,0 0 0 1px #000,0 0 24px #2fa8d833}
#mk .pv.full{position:fixed;inset:10px;z-index:6}
#mk .pv:before{content:"";position:absolute;inset:0;background:linear-gradient(#6fd6ff12 1px,#0000 1px) 0 0/100% 34px,linear-gradient(90deg,#6fd6ff12 1px,#0000 1px) 0 0/34px 100%;-webkit-mask-image:radial-gradient(ellipse at 50% 45%,#000,#0000 75%);mask-image:radial-gradient(ellipse at 50% 45%,#000,#0000 75%)}
#mk .pv:after{content:"";position:absolute;inset:9px;pointer-events:none;border:1px solid #5fcdf0;border-radius:12px;opacity:.7;-webkit-mask:linear-gradient(#000 0 0) top left,linear-gradient(#000 0 0) top right,linear-gradient(#000 0 0) bottom left,linear-gradient(#000 0 0) bottom right;-webkit-mask-size:46px 46px;-webkit-mask-repeat:no-repeat;mask:linear-gradient(#000 0 0) top left/46px 46px no-repeat,linear-gradient(#000 0 0) top right/46px 46px no-repeat,linear-gradient(#000 0 0) bottom left/46px 46px no-repeat,linear-gradient(#000 0 0) bottom right/46px 46px no-repeat}
#mk .pv canvas{position:absolute;inset:0;width:100%;height:100%;display:block;cursor:grab;touch-action:pan-y}
#mk .pv svg{fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
#mk .pv .lines{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;stroke:#bfeaffaa;stroke-width:1}
#mk .pv .lines circle{fill:#eafaff;stroke:#5fcdf0;stroke-width:2}
#mk .pv .head{position:absolute;left:66px;right:66px;top:18px;text-align:center;pointer-events:none}
#mk .pv .head small{display:block;font-size:12px;letter-spacing:.16em;color:#8fb6cc}
#mk .pv .head h2{margin:2px 0 7px;font-size:clamp(17px,6.4cqw,28px);line-height:1.12;font-weight:900;letter-spacing:.02em;text-transform:uppercase;color:#fff;text-shadow:0 0 14px #5fcdf088}
#mk .pv .head span{display:inline-block;margin:0 3px;padding:2px 10px;border-radius:5px;border:1px solid var(--c);background:color-mix(in srgb,var(--c) 24%,#0b1826);color:#fff;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.05em}
#mk .pv button{display:flex;align-items:center;justify-content:center;gap:7px;border:1px solid #3d7390;border-radius:9px;background:#0f2536d9;color:#dff3ff}
#mk .pv button:hover:not(:disabled){border-color:#8fe0ff}
#mk .pv button:focus-visible{outline:2px solid #fff;outline-offset:2px}
#mk .pv button[aria-pressed=true]{background:#1d6286;border-color:#8fe0ff;box-shadow:0 0 12px #5fcdf088}
#mk .pv .round{position:absolute;top:18px;width:52px;padding:2px 0;flex-direction:column;gap:0;border-color:#0000;background:none;font-size:9px;letter-spacing:.05em}
#mk .pv .round svg{width:30px;height:30px}
#mk .pv .round[aria-pressed=true]{background:#1d628699}
#mk .pv .act{left:14px}
#mk .pv .spin{right:14px}
#mk .pv .tag{position:absolute;width:max-content;max-width:36%;padding:4px 9px;border:1px solid #6fc4e666;border-radius:7px;background:#0d2031d9;pointer-events:none;line-height:1.25}
#mk .pv .tag.l{left:14px}
#mk .pv .tag.r{right:14px}
#mk .pv .tag small{display:block;font-size:9px;letter-spacing:.08em;color:#8fb6cc}
#mk .pv .tag b{display:block;font-size:11px;text-transform:uppercase;color:#fff;border-bottom:2px solid var(--c,#0000)}
#mk .pv .stats{position:absolute;left:14px;bottom:72px;width:146px;padding:7px 9px;border:1px solid #6fc4e644;border-radius:8px;background:#0d2031d9;font-size:10px;pointer-events:none}
#mk .pv .stats div{display:grid;grid-template-columns:76px 1fr 12px;gap:5px;align-items:center;line-height:15px;text-transform:uppercase;white-space:nowrap}
#mk .pv .stats u{height:4px;border-radius:4px;background:#ffffff1c;text-decoration:none}
#mk .pv .stats u:before{content:"";display:block;height:100%;width:var(--w);border-radius:4px;background:var(--c)}
#mk .pv .stats em{font-style:normal;text-align:right}
#mk .pv .pvb{position:absolute;z-index:1;left:18px;right:18px;bottom:20px;display:flex;align-items:center;gap:6px}
#mk .pv .pvb button{height:38px;min-width:36px;padding:0}
#mk .pv .pvb .horse{margin-right:auto;padding:0 14px;font-size:13px;text-transform:uppercase;white-space:nowrap}
#mk .pv .pvb .horse:disabled{opacity:.45}
#mk .pv .pvb svg{width:19px;height:19px;flex:none}
@media (max-width:900px){#mk .pv:not(.big) .spin{top:62px}}
@container (max-height:640px){#mk .pv .stats{display:none}#mk .pv .head small{display:none}}
@container (max-width:350px){#mk .pv .pvb .horse{padding:0 9px;font-size:11px}#mk .pv .stats{display:none}}`;

export interface PreviewCard {
  /** hiện đồ đang trang bị, đè thêm các món vừa quay trúng */
  show(picks: Item[]): void;
  /** đang toàn khung thì thu lại và trả true (để phím Esc không đóng luôn Chợ) */
  exitFull(): boolean;
  dispose(): void;
}

export function createPreviewCard(host: HTMLElement): PreviewCard {
  const el = document.createElement("div"); el.className = "pv";
  el.innerHTML = `<style>${CSS}</style><canvas></canvas><svg class="lines" aria-hidden="true">${CALLOUTS.map(() => "<g><path/><circle r='3'/></g>").join("")}</svg>
  <div class="head"><small>${L("XEM TRƯỚC NHÂN VẬT", "CHARACTER PREVIEW")}</small><h2></h2><p style="margin:0"></p></div>
  <button class="round act" aria-pressed="true" title="${L("Diễn động tác: chạy, bắn, nạp đạn, lăn", "Play actions: run, shoot, reload, roll")}">${I_PLAY}<span>${L("ĐỘNG TÁC", "ACTION")}</span></button>
  <button class="round spin" aria-pressed="false" title="${L("Xoay 360°", "Rotate 360°")}">${I_SPIN}<span>360°</span></button>
  ${CALLOUTS.map((c) => `<div class="tag ${c.side}" data-k="${c.key}" style="top:${c.top}%"><small>${L(...c.title)}</small><b></b></div>`).join("")}
  <div class="stats"></div>
  <div class="pvb"><button class="horse">${I_HORSE}<span></span></button>
  <button class="home" title="${L("Về góc nhìn đầu", "Reset view")}" aria-label="${L("Về góc nhìn đầu", "Reset view")}">${I_RESET}</button>
  <button class="zm" title="${L("Phóng to", "Zoom")}" aria-label="${L("Phóng to", "Zoom")}">${I_ZOOM}</button>
  <button class="fs" title="${L("Toàn màn hình", "Full screen")}" aria-label="${L("Toàn màn hình", "Full screen")}" aria-pressed="false">${I_FULL}</button></div>`;
  host.append(el);
  const q = <T extends Element = HTMLElement>(s: string) => el.querySelector(s) as unknown as T;
  const tags = CALLOUTS.map((c) => q(`.tag[data-k="${c.key}"]`)), lines = [...el.querySelectorAll(".lines g")];

  /* Kẻ đường từ mép trong của nhãn tới điểm neo trên mô hình (chạy mỗi khung hình). */
  const draw = (a: Anchors) => CALLOUTS.forEach((c, i) => {
    const t = tags[i], p = a[c.key], x = c.side === "l" ? t.offsetLeft + t.offsetWidth : t.offsetLeft, y = t.offsetTop + t.offsetHeight / 2;
    const elbow = x + (c.side === "l" ? 14 : -14), [path, dot] = lines[i].children;
    path.setAttribute("d", `M${x} ${y}H${elbow}L${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
    dot.setAttribute("cx", p.x.toFixed(1)); dot.setAttribute("cy", p.y.toFixed(1));
  });

  let av;
  try { av = createAvatarView(el, q<HTMLCanvasElement>("canvas"), { stage: true, onAnchors: draw }); } catch (e) { el.remove(); throw e; }
  const view = av;
  let picks: Item[] = [], riding = false;

  const render = () => {
    // bộ đang hiển thị = đồ đang mặc, món vừa trúng đè lên
    const worn: Partial<Record<Slot, Item>> = {};
    for (const [slot, id] of Object.entries(profile().equipped) as [Slot, string][]) if (BY_ID[id] && owns(id)) worn[slot] = BY_ID[id];
    for (const it of picks) worn[it.slot] = it;
    const horse = worn.horse;
    if (!horse) riding = false;
    const hb = q<HTMLButtonElement>(".horse");
    hb.disabled = !horse; hb.setAttribute("aria-pressed", String(riding));
    q(".horse span").textContent = !horse ? L("Chưa có ngựa", "No horse yet") : riding ? L("Xem nhân vật", "View character") : L("Xem cưỡi ngựa", "View on horse");

    // súng cầm trên tay: khẩu cuối trong bộ vừa trúng (cùng quy tắc với avatarView), không có thì súng trường
    const gunPick = [...picks].reverse().find((i) => GUN_OF[i.slot]);
    const gid = (gunPick && GUN_OF[gunPick.slot]) || "rifle";
    const gunItem = gunPick ?? worn.gunRifle;
    const tagItem: Record<AnchorName, Item | undefined> = { head: worn.head, gun: gunItem, armor: worn.outfit, back: worn.back };
    CALLOUTS.forEach((c, i) => {
      const it = tagItem[c.key];
      tags[i].querySelector("b")!.textContent = it ? itemName(it, locale.lang) : c.key === "gun" ? GUNS.find((g) => g.id === gid)!.name : L("Mặc định", "Standard");
      tags[i].style.setProperty("--c", it ? RC[it.rarity] : "#0000");
    });

    const set = Object.values(worn) as Item[], count = (r: Rarity) => set.filter((i) => i.rarity === r).length;
    q(".head h2").textContent = worn.outfit ? itemName(worn.outfit, locale.lang) : L("Lính tinh nhuệ", "Elite operator");
    const top = RARITIES.filter(count).slice(0, 2);
    q(".head p").innerHTML = top.map((r) => `<span style="--c:${RC[r]}">${L(...RN[r])}</span>`).join("");
    q(".stats").style.visibility = set.length ? "" : "hidden";   // chưa mặc món nào: khỏi bày bảng toàn số 0
    q(".stats").innerHTML = RARITIES.map((r) => `<div style="--c:${RC[r]};--w:${set.length ? (count(r) / set.length) * 100 : 0}%"><span>${L(...RN[r])}</span><u></u><em>${count(r)}</em></div>`).join("");

    view.show(riding ? [...picks.filter((i) => i.slot !== "horse"), horse!] : picks.filter((i) => i.slot !== "horse"), "outfit");
  };

  const toggle = (sel: string, f: (on: boolean) => void) => { const b = q<HTMLButtonElement>(sel); b.onclick = () => { const on = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", String(on)); f(on); }; };
  const setFull = (on: boolean) => { el.classList.toggle("full", on); q(".fs").setAttribute("aria-pressed", String(on)); };
  toggle(".act", (on) => view.setAction(on));
  toggle(".spin", (on) => view.setSpin(on));
  toggle(".fs", setFull);
  q<HTMLButtonElement>(".zm").onclick = () => view.zoom();
  q<HTMLButtonElement>(".home").onclick = () => { view.reset(); view.setSpin(false); q(".spin").setAttribute("aria-pressed", "false"); };
  q<HTMLButtonElement>(".horse").onclick = () => { riding = !riding; render(); };
  render();

  return {
    show(next) { picks = next; riding = false; render(); },
    exitFull() { if (!el.classList.contains("full")) return false; setFull(false); return true; },
    dispose() { view.dispose(); el.remove(); },
  };
}
