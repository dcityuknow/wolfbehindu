import { $ } from "./dom";
import { getEthProvider, hasWallet } from "../web3/provider";
import { openWardrobe } from "./wardrobe";
import { openMarket } from "./marketUi";
import { clipHtml, mountClips } from "./ruleStage";
import { mountTech, TK_BTN } from "./techKnowledge";
import { loadThumbs, peekThumbs } from "./modeThumbs";
import { walletPanelHtml, mountWalletPanel } from "./walletPanel";
import { t, LANGS, locale, chooseLang, type Lang } from "../i18n";
import "../i18n/packs";

/**
 * Intro screen for new players, 2 steps + ví xổ xuống:  1) Intro & rules (one page: every rule card has a short clip made with the game's real 3D characters)  2) Connect wallet & play.
 * Nothing touches the blockchain until the player presses the button in step 3.
 * Mọi chữ lấy từ i18n (src/i18n/packs/*); thanh chọn ngôn ngữ ở góc trên (như game tham khảo).
 */

const SEEN_KEY = "si_intro_seen";
const store = {
  get: () => { try { return localStorage.getItem(SEEN_KEY) === "1"; } catch { return false; } },
  set: () => { try { localStorage.setItem(SEEN_KEY, "1"); } catch { /* private mode */ } },
};

/* ───────────── Rules (used both in the menu and in game) ───────────── */

export const rulesHtml = () => `
<div class="rg one">
 ${[1, 2, 3, 4, 5, 6, 7].map((n) => `<div class="card">${clipHtml(n)}<div class="txt"><h3>${t(`rules.${n}.h`)}</h3>${t(`rules.${n}.b`)}</div></div>`).join("\n ")}
</div>`;


/* ───────────── Step 3: wallet explanation + environment check ───────────── */

/** Tên 2 chế độ theo ngôn ngữ: [Solo, chơi cùng bạn]. */
const MODE: Record<Lang, [string, string]> = {
  vi: ["Chơi đơn", "Chơi với bạn (PvP)"], en: ["Start game: Solo", "Start game: With friends (PvP)"], ru: ["Играть одному", "Играть с друзьями (PvP)"],
  ng: ["Play alone", "Play with friends (PvP)"], bn: ["একা খেলুন", "বন্ধুদের সাথে খেলুন (PvP)"], id: ["Main sendiri", "Main bareng teman (PvP)"],
  hi: ["अकेले खेलें", "दोस्तों के साथ खेलें (PvP)"], zh: ["单人游戏", "好友对战 (PvP)"], fil: ["Maglaro mag-isa", "Maglaro kasama ang kaibigan (PvP)"],
  uk: ["Грати самому", "Грати з друзями (PvP)"], ko: ["혼자 플레이", "친구와 플레이 (PvP)"],
  fr: ["Jouer en solo", "Jouer entre amis (PvP)"], ar: ["العب لوحدك", "العب مع رفقاتك (PvP)"],
};
/* Ảnh bìa = ảnh THẬT từ engine game (modeThumbs.ts). Trong lúc chờ chỉ hiện nền gradient điện ảnh (không còn hình vẽ phỏng). */
const CACHED = peekThumbs();
const modeCard = (id: string, mode: "solo" | "pvp", title: string, sub: string) =>
  `<button id="${id}" class="hm ${mode}${CACHED ? " hasimg instant" : ""}"><div class="ph"></div><img alt="" decoding="async"${CACHED?.[mode] ? ` class="on" src="${CACHED[mode]}"` : ""}><span class="sheen"></span><span class="tag">${t(mode === "solo" ? "play.tagSolo" : "play.tagPvp")}</span><span class="live">${t("play.live")}</span>` +
  `<span class="cap"><span><b>${title}</b><small>${sub}</small></span><span class="go">${t("play.go")} <i>▶</i></span></span></button>`;

const PLAY_T: Record<Lang, string> = {
  vi: "Chọn nhiệm vụ của bạn", en: "Choose your mission", ru: "Выбери миссию", ng: "Choose your mission", bn: "আপনার মিশন বেছে নিন", id: "Pilih misimu",
  hi: "अपना मिशन चुनें", zh: "选择你的任务", fil: "Piliin ang misyon mo", uk: "Обери місію", ko: "임무를 선택하세요", fr: "Choisis ta mission", ar: "اختار مهمتك",
};
const connectHtml = () => `
<div class="hero">
 <div class="hero-head"><div class="hero-eyebrow">Z DELTA · SEPOLIA TESTNET</div><h2 class="hero-title">${PLAY_T[locale.lang]}</h2><p class="hero-sub">${t("play.sub")}</p></div>
 <div class="hero-modes">${modeCard("bPlay", "solo", MODE[locale.lang][0], t("conn.play"))}${modeCard("bPvp", "pvp", MODE[locale.lang][1], t("conn.pvp"))}</div>
 <div class="hero-foot"><span class="chip" id="chk1">…</span><span class="chip" id="chk2">…</span><p class="hero-tip">${t("conn.tip")}</p></div>
 <div id="mlog"></div>
</div>`;


async function checkEnv() {
  const eth = await getEthProvider(), c1 = $("#chk1"), c2 = $("#chk2");
  if (!eth) {   // chưa chọn ví trong tab này: chỉ báo có/không có ví, KHÔNG gửi request nào tới ví (tránh Keplr/ví chưa nhập tự bật tab)
    if (await hasWallet()) { c1.textContent = t("chk.ok"); c2.textContent = t("chk.later"); } else { c1.innerHTML = t("chk.none"); c2.textContent = ""; }
    return;
  }
  c1.textContent = t("chk.ok");
  try {
    const id = await eth.request({ method: "eth_chainId" });
    c2.textContent = id === "0xaa36a7" ? t("chk.sep") : t("chk.notsep");
  } catch { c2.textContent = t("chk.later"); }
}

/* ───────────── Thanh chọn ngôn ngữ (bấm → lưu → tải lại; lính đại diện đổi theo quốc gia) ───────────── */

const PICK: Record<Lang, string> = { vi: "Chọn ngôn ngữ của bạn", en: "Choose your language", ru: "Выберите язык", ng: "Choose your language", bn: "আপনার ভাষা বেছে নিন", id: "Pilih bahasamu", hi: "अपनी भाषा चुनें", zh: "选择你的语言", fil: "Piliin ang wika mo", uk: "Оберіть мову", ko: "언어를 선택하세요", fr: "Choisis ta langue", ar: "اختر لغتك" };
/* Cờ vẽ bằng SVG: Windows không hiển thị emoji cờ (chỉ ra 2 chữ cái "VN", "CN"). */
const R = (c: string, x = 0, y = 0, w = 30, h = 20) => `<path fill="${c}" d="M${x} ${y}h${w}v${h}h${-w}z"/>`;
const C = (c: string, x: number, y: number, r: number) => `<circle fill="${c}" cx="${x}" cy="${y}" r="${r}"/>`;
const P = (c: string, d: string) => `<path fill="${c}" d="${d}"/>`;
const star = (c: string, x: number, y: number, r: number) => P(c, "M" + Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5, k = i % 2 ? r * 0.4 : r; return `${(x + k * Math.sin(a)).toFixed(1)} ${(y - k * Math.cos(a)).toFixed(1)}`; }).join("L") + "z");
const FLAG: Record<Lang, string> = {
  vi: R("#da251d") + star("#ff0", 15, 10, 6),
  en: R("#fff") + [0, 1, 2, 3, 4, 5, 6].map((i) => R("#b22234", 0, i * 3.08, 30, 1.54)).join("") + R("#3c3b6e", 0, 0, 13, 10.8) + [3, 6.5, 10].map((x) => star("#fff", x, 3, 1.3) + star("#fff", x, 7.5, 1.3)).join(""),
  ru: R("#fff") + R("#0039a6", 0, 6.7, 30, 13.3) + R("#d52b1e", 0, 13.3, 30, 6.7),
  ng: R("#fff") + R("#008751", 0, 0, 10) + R("#008751", 20, 0, 10),
  bn: R("#006a4e") + C("#f42a41", 13.5, 10, 6),
  id: R("#fff") + R("#ce1126", 0, 0, 30, 10),
  hi: R("#fff") + R("#f93", 0, 0, 30, 6.7) + R("#138808", 0, 13.3, 30, 6.7) + `<circle fill="none" stroke="#008" cx="15" cy="10" r="2.6"/>` + C("#008", 15, 10, 0.8),
  zh: R("#de2910") + star("#ffde00", 6, 6, 4) + [[12, 2], [14, 5], [14, 8.5], [12, 11]].map(([x, y]) => star("#ffde00", x, y, 1.4)).join(""),
  fil: R("#0038a8", 0, 0, 30, 10) + R("#ce1126", 0, 10, 30, 10) + P("#fff", "M0 0L17 10L0 20z") + C("#fcd116", 5.5, 10, 2.4) + star("#fcd116", 1.8, 3, 1.4) + star("#fcd116", 1.8, 17, 1.4) + star("#fcd116", 13.5, 10, 1.4),
  uk: R("#0057b7") + R("#ffd700", 0, 10, 30, 10),
  fr: R("#fff") + R("#0055a4", 0, 0, 10, 20) + R("#ef4135", 20, 0, 10, 20),
  ar: R("#fff") + R("#ed1c24", 0, 0, 30, 5) + R("#ed1c24", 0, 15, 30, 5) + P("#00a651", "M15 4.6L19 9.2h-2l3 3.6H10L13 9.2h-2z") + R("#6b4a2a", 14.4, 12.6, 1.2, 2),
  ko: R("#fff") + P("#cd2e3a", "M10 10a5 5 0 0 1 10 0z") + P("#0047a0", "M10 10a5 5 0 0 0 10 0z") + P("#000", "M3 5l4-3 1 1-4 3zM22 3l1-1 4 3-1 1zM3 15l1-1 4 3-1 1zM22 17l4-3 1 1-4 3z"),
};
const flagSvg = (l: Lang) => `<svg class="flag" viewBox="0 0 30 20" aria-hidden="true">${FLAG[l]}</svg>`;
const langBar = () => `<div id="lg"><button id="lgBtn" aria-expanded="false">🌐 ${PICK[locale.lang]} ▾</button><div id="lgList" hidden>${LANGS.map(([c, n]) => `<button class="lb${c === locale.lang ? " on" : ""}" data-l="${c}"><span>${n}</span>${flagSvg(c)}</button>`).join("")}</div></div>`;

/* ───────────── Navigation frame ───────────── */

const stripNum = (s: string) => s.replace(/^\s*\d+\s*[·.\-:]\s*/, "");

export function initIntro(onPlay: () => void, onPvp?: () => void) {
  const ob = $("#ob");
  ob.innerHTML = `
  <div id="obTop"><div class="brand"><span class="logo">🪂 Z Delta</span>${langBar()}<button id="tkBtn" aria-expanded="false">🧬 ${TK_BTN[locale.lang]}</button></div>
   <div class="obR"><nav id="obSteps"><b data-s="0">1 · ${stripNum(t("intro.step0"))} &amp; ${stripNum(t("intro.step1"))}</b><b data-s="1">2 · ${stripNum(t("intro.step2"))}</b></nav><button id="obWardrobe" class="wbtn">3 · 👕 ${t("wd.btn")}</button><button id="obMarket" class="wbtn">4 · 🏪 ${t("mk.btn")}</button><button id="obWallet" class="wbtn" aria-expanded="false">👛 ${t("gw.tab")} ▾</button></div></div>
  <div id="gwDrop" style="display:none">${walletPanelHtml()}</div>
  <section data-s="0"><h2>${t("intro.rulesH")}</h2>${rulesHtml()}</section>
  <section data-s="1">${connectHtml()}</section>
  <div id="obNav"><button id="obBack" class="g">${t("intro.back")}</button><button id="obNext">${t("intro.next1")}</button></div>`;

  ob.querySelector("#lg")!.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>(".lb"); if (b) chooseLang(b.dataset.l as Lang); });

  const lgBtn = $("#lgBtn"), lgList = $("#lgList");
  const lgOpen = (o: boolean) => { lgList.hidden = !o; lgBtn.setAttribute("aria-expanded", String(o)); };
  lgBtn.onclick = () => lgOpen(!!lgList.hidden);
  document.addEventListener("click", (e) => { if (!(e.target as HTMLElement).closest("#lg")) lgOpen(false); }, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") lgOpen(false); });

  let thumbsDone = false;
  const paintThumbs = async () => {   // dựng ảnh bìa ngay khi game khởi động (lúc rảnh), không đợi tới màn Play
    if (thumbsDone) return; thumbsDone = true;
    const th = await loadThumbs();
    for (const [id, src] of [["bPlay", th.solo], ["bPvp", th.pvp]] as const) {
      const btn = ob.querySelector<HTMLElement>("#" + id), img = btn?.querySelector("img"); if (!btn || !img || !src || img.getAttribute("src") === src) continue;
      img.onload = () => { img.classList.add("on"); btn.classList.add("hasimg"); }; img.src = src;
    }
  };
  setTimeout(() => void paintThumbs(), CACHED ? 1500 : 150);   // có cache: chỉ kiểm tra ảnh shots/ ở nền; chưa có: dựng ngay sau khung hình đầu
  let step = 0;
  const set = (n: number) => {
    step = Math.max(0, Math.min(1, n));
    try { sessionStorage.setItem("si_stepnow", String(step)); } catch { /* bỏ qua */ }
    ob.querySelectorAll<HTMLElement>("section").forEach((s) => (s.style.display = +s.dataset.s! === step ? "block" : "none"));
    ob.querySelectorAll<HTMLElement>("#obSteps b").forEach((b) => b.classList.toggle("a", +b.dataset.s! === step));
    $("#obBack").style.visibility = step === 0 ? "hidden" : "visible";
    $("#obNext").style.display = step === 1 ? "none" : "";
    if (step === 1) { store.set(); void checkEnv(); }
    ob.scrollTop = 0;
  };
  ob.querySelector("#obSteps")!.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest("b"); if (b) set(+b.dataset.s!); });
  $("#obBack").onclick = () => set(step - 1); $("#obNext").onclick = () => set(step + 1);
  $("#bPlay").onclick = onPlay;
  $("#bPvp").onclick = () => onPvp?.();
  mountClips(ob); mountWalletPanel(); mountTech($("#tkBtn"));
  // Ví: bấm nút ở góc trên phải → bảng ví xổ xuống đè lên trang (không phải một bước riêng); bấm ra ngoài / Esc để đóng
  const drop = $("#gwDrop"), wbtn = $("#obWallet");
  const place = () => { const r = wbtn.getBoundingClientRect(); drop.style.top = r.bottom + 6 + "px"; drop.style.maxHeight = `calc(100vh - ${r.bottom + 18}px)`; };
  const toggle = (open: boolean) => { drop.style.display = open ? "block" : "none"; wbtn.setAttribute("aria-expanded", String(open)); wbtn.classList.toggle("a", open); if (open) place(); };
  $("#obWardrobe").onclick = (e) => { e.stopPropagation(); openWardrobe(); };
  $("#obMarket").onclick = (e) => { e.stopPropagation(); void openMarket(); };
  wbtn.onclick = (e) => { e.stopPropagation(); toggle(drop.style.display === "none"); };
  drop.addEventListener("click", (e) => e.stopPropagation());
  document.addEventListener("click", () => toggle(false));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") toggle(false); });
  window.addEventListener("resize", () => { if (drop.style.display !== "none") place(); });
  // sau khi đổi ngôn ngữ (tải lại trang) thì quay lại đúng bước đang xem; lần sau: nhảy thẳng tới bước chơi (bấm “1 · …” để xem lại luật)
  let back = -1; try { back = Number(sessionStorage.getItem("si_step") ?? -1); sessionStorage.removeItem("si_step"); } catch { /* bỏ qua */ }
  set(back >= 0 && back <= 1 ? back : store.get() ? 1 : 0);
}

/** The ❓ button in game: shows the rules again (the game does not pause). */
export function initHowTo() {
  $("#howto").innerHTML = `<div class="pn wide"><h2>${t("howto.h")}</h2>${rulesHtml()}<button id="hx" class="g">${t("howto.close")}</button></div>`;
  mountClips($("#howto"));
  $("#bHelp").onclick = () => ($("#howto").style.display = "flex");
  $("#hx").onclick = () => ($("#howto").style.display = "none");
}
