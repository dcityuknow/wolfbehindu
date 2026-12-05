import { on, type GameEvent } from "../events";
import { BY_ID, itemName } from "./catalog";
import { bump, grant, markUnlocked, profile, setStat } from "./store";
import { locale } from "../i18n";
import { toast } from "../ui/dom";

/**
 * Thành tựu (giai đoạn 2): mỗi cái mở đúng 1 món ngoại hình. Mọi logic thưởng nằm Ở ĐÂY — các file gameplay chỉ phát sự kiện (events.ts).
 * Thêm thành tựu = thêm 1 dòng vào ACHIEVEMENTS + 1 nhánh trong `handle`; phần thưởng phải là id có trong catalog.ts.
 */
export interface Ach { id: string; reward: string; name: { vi: string; en: string }; desc: { vi: string; en: string } }
export const ACHIEVEMENTS: Ach[] = [
  { id: "ach.firstKill", reward: "gloves.tan", name: { vi: "Phát súng đầu tiên", en: "First blood" }, desc: { vi: "Hạ gục một người bằng súng.", en: "Take down someone with a gun." } },
  { id: "ach.headshot", reward: "face.glasses.black", name: { vi: "Một phát vào đầu", en: "Headshot" }, desc: { vi: "Bắn trúng đầu và hạ gục.", en: "Land a killing headshot." } },
  { id: "ach.sniper100", reward: "gun.sniper.forest", name: { vi: "Tay bắn tỉa", en: "Marksman" }, desc: { vi: "Hạ gục từ xa ≥ 100 m bằng súng ngắm.", en: "Make a 100 m+ sniper kill." } },
  { id: "ach.grenade", reward: "head.helmet.plain", name: { vi: "Lựu đạn đúng chỗ", en: "Frag out" }, desc: { vi: "Hạ gục một người bằng lựu đạn.", en: "Take someone down with a grenade." } },
  { id: "ach.firstWin", reward: "outfit.cn", name: { vi: "Chiến thắng đầu tay", en: "First victory" }, desc: { vi: "Thắng một ván với phe Biệt kích.", en: "Win a round on the Commando side." } },
  { id: "ach.spyWin", reward: "head.cap.gold", name: { vi: "Điệp viên hoàn hảo", en: "Perfect spy" }, desc: { vi: "Thắng một ván với vai gián điệp.", en: "Win a round as the spy." } },
  { id: "ach.spyWin3", reward: "face.shades", name: { vi: "Bóng ma ba lần", en: "Triple ghost" }, desc: { vi: "Thắng 3 ván với vai gián điệp.", en: "Win 3 rounds as the spy." } },
  { id: "ach.huntSurvive", reward: "outfit.ember", name: { vi: "Sống sót dưới họng súng", en: "Hunted and alive" }, desc: { vi: "Sống sót khi bị cả đội truy sát.", en: "Survive while the whole squad hunts you." } },
  { id: "ach.rounds10", reward: "outfit.kr", name: { vi: "Lính lão luyện", en: "Veteran" }, desc: { vi: "Chơi hết 10 ván.", en: "Finish 10 rounds." } },
  { id: "ach.rounds25", reward: "face.glasses.gold", name: { vi: "Cựu binh", en: "Old guard" }, desc: { vi: "Chơi hết 25 ván.", en: "Finish 25 rounds." } },
  { id: "ach.vote3", reward: "outfit.ua", name: { vi: "Con mắt tinh tường", en: "Sharp eye" }, desc: { vi: "Cả đội loại đúng gián điệp qua bỏ phiếu — 3 lần.", en: "The squad votes out the real spy — 3 times." } },
  { id: "ach.summit", reward: "outfit.desert", name: { vi: "Lên đỉnh không phủ băng", en: "Summit, no frost" }, desc: { vi: "Lên đỉnh núi mà quần áo chưa bị phủ băng.", en: "Reach the peak before frost sets in." } },
  { id: "ach.swim", reward: "head.ushanka.grey", name: { vi: "Cá lội", en: "Swimmer" }, desc: { vi: "Bơi tổng cộng 90 giây.", en: "Swim for 90 seconds in total." } },
  { id: "ach.horseFirst", reward: "head.beret.red", name: { vi: "Người thuần ngựa", en: "Horse whisperer" }, desc: { vi: "Thu phục một con ngựa hoang.", en: "Tame a wild horse." } },
  { id: "ach.horseAll", reward: "outfit.parade", name: { vi: "Đủ sắc ngựa", en: "Every colour" }, desc: { vi: "Thu phục đủ 11 màu ngựa.", en: "Tame all 11 horse coats." } },
  { id: "ach.campOnTime", reward: "head.boonie.tan", name: { vi: "Đúng giờ bên lửa trại", en: "Punctual" }, desc: { vi: "Về tới lửa trại đúng giờ 10 lần.", en: "Reach the campfire in time 10 times." } },
];
const BY_ACH = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]));
const lang = () => (locale.lang === "vi" ? "vi" : "en");

/** Những món vừa mở trong ván này — màn tổng kết sau ván liệt kê. */
export const fresh: { ach: Ach; item: string }[] = [];

export function unlock(id: string) {
  const a = BY_ACH[id]; if (!a || !BY_ID[a.reward]) return;
  if (!markUnlocked(id)) return;
  const isNew = grant(a.reward);
  fresh.push({ ach: a, item: a.reward });
  const L = lang(), nm = itemName(BY_ID[a.reward], L);
  try { toast(`🏆 ${a.name[L]} — ${isNew ? (L === "vi" ? "Nhận vật phẩm mới: " : "New item: ") : ""}${nm}`); } catch { /* chưa có DOM (kiểm thử) */ }
}
const done = (id: string) => profile().unlocked.includes(id);
const count = (stat: string, goal: number, id: string, by = 1) => { if (!done(id) && bump(stat, by) >= goal) unlock(id); };

let hunted = false;   // trong ván này đã bị cả đội truy sát (hunt:start)
export function handle(e: GameEvent) {
  switch (e.type) {
    case "hunt:start": hunted = true; break;
    case "hit": if (e.killed) { unlock("ach.firstKill"); if (e.head) unlock("ach.headshot"); if (e.gun === "sniper" && e.dist >= 100) unlock("ach.sniper100"); } break;
    case "grenade:kill": unlock("ach.grenade"); break;
    case "round:end": {
      const p = profile(); p.stats.rounds = (p.stats.rounds ?? 0) + 1; setStat("rounds", p.stats.rounds);
      if (p.stats.rounds >= 10) unlock("ach.rounds10"); if (p.stats.rounds >= 25) unlock("ach.rounds25");
      if (e.winner === 1 && e.role === 0) unlock("ach.firstWin");
      if (e.winner === 2 && e.role === 1) { unlock("ach.spyWin"); if (bump("spyWins") >= 3) unlock("ach.spyWin3"); }
      if ((e.hunted || hunted) && e.alive) unlock("ach.huntSurvive");
      hunted = false;
      break;
    }
    case "vote:spyEjected": count("votes", 3, "ach.vote3"); break;
    case "summit": if (e.frost < 0.25) unlock("ach.summit"); break;
    case "swim": count("swimSec", 90, "ach.swim", e.seconds); break;
    case "horse:tamed": {
      unlock("ach.horseFirst");
      const bit = 1 << Math.max(0, Math.min(10, e.coat)), mask = ((profile().stats.horseMask ?? 0) | bit) >>> 0; setStat("horseMask", mask);
      if (mask === 0x7ff) unlock("ach.horseAll");
      break;
    }
    case "camp:ontime": count("campOnTime", 10, "ach.campOnTime"); break;
  }
}
let started = false;
export function initAchievements() { if (started) return; started = true; on(handle); on(summaryHook); }

/** Sau ván: chờ màn kết quả (#ed) hiện ra rồi chèn danh sách thành tựu mới + vật phẩm mở khoá (dựng bằng textContent — không chèn HTML thô). */
function summaryHook(e: GameEvent) {
  if (e.type !== "round:end") return;
  let tries = 0;
  const iv = window.setInterval(() => {
    const host = document.getElementById("ed");
    if (!host || !(host.textContent ?? "").trim()) { if (++tries > 90) clearInterval(iv); return; }
    clearInterval(iv);
    if (!fresh.length) return;
    const L = lang(), box = document.createElement("div"); box.id = "achSum"; box.style.cssText = "margin-top:14px;padding:10px 12px;border-radius:8px;background:rgba(255,255,255,.08);text-align:left;font-size:14px";
    const h = document.createElement("b"); h.textContent = L === "vi" ? "🏆 Thành tựu mới" : "🏆 New achievements"; box.appendChild(h);
    for (const f of fresh.splice(0)) { const d = document.createElement("div"); d.textContent = `• ${f.ach.name[L]} → ${itemName(BY_ID[f.item], L)}`; box.appendChild(d); }
    host.appendChild(box);
  }, 700);
}
