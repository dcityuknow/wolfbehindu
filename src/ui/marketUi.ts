import { locale } from "../i18n";
import { itemName, SLOT_ICON } from "../profile/catalog";
import { equip, owns } from "../profile/store";
import { SPIN_SLOTS, WEIGHT, WIN_SPINS, poolOf, spin, spinsLeft } from "../profile/spin";
import type { Item, Rarity } from "../profile/types";
import { createPreviewCard, type PreviewCard } from "./marketPreview";
import { thumb, hasThumb, peekThumb, disposeThumbs } from "./itemThumb";
import { pauseWorld } from "./bgPause";
import { confetti } from "./confetti";

/** CHỢ = MÁY QUAY SỐ: mọi ô nằm trên một hàng (màn hình hẹp ≤ 900px thì xuống hàng). Miễn phí: chỉ tốn lượt quay (tặng khi mới vào + thắng ván). */
const L = (vi: string, en: string) => (locale.lang === "vi" ? vi : en);
const RC: Record<Rarity, string> = { common: "#8b98b8", uncommon: "#3fd18b", rare: "#4d9bff", epic: "#b86bff", legendary: "#ffb52e" };
const RN: Record<Rarity, [string, string]> = { common: ["Thường", "Common"], uncommon: ["Khá", "Uncommon"], rare: ["Hiếm", "Rare"], epic: ["Sử thi", "Epic"], legendary: ["Huyền thoại", "Legendary"] };

/* Nhịp quay (giây): cột đầu dừng ở FIRST, mỗi cột sau trễ thêm STEP, cột cuối "nín thở" thêm LAST. */
const FIRST = 4.2, STEP = 0.55, LAST = 1.4, UP = 0.6, DOWN = 2.6, SPEED = 15, BOUNCE = 0.4;

const CSS = `#mk{position:fixed;inset:0;z-index:100000;overflow:auto;box-sizing:border-box;padding:12px;display:grid;grid-template-columns:minmax(300px,30%) minmax(0,1fr);grid-template-rows:minmax(0,1fr);gap:12px;color:#f6dfb4;font-family:"Roboto Condensed","Arial Narrow",system-ui,sans-serif;background:radial-gradient(ellipse at 65% 40%,#1b2038,#0a0c17 70%)}
#mk *{box-sizing:border-box}
#mk button{cursor:pointer;margin:0;font-family:inherit;font-weight:800}
#mk button:disabled{cursor:default}
#mk .x{position:fixed;top:12px;right:14px;z-index:5;width:40px;height:36px;border-radius:8px;border:1px solid #8a7656;background:#22222a;color:#f6dfb4}
#mk .av{position:relative;min-height:0;height:100%}
#mk .main{display:flex;flex-direction:column;align-items:center;justify-content:safe center;min-width:0;min-height:0}
#mk .machine{position:relative;width:calc(100% - 46px);margin-right:46px;max-width:1520px;flex:none}
/* bảng hiệu */
#mk .top{position:relative;z-index:1;margin:0 auto;width:74%;padding:14px 8px 0}
#mk .top:before{content:"";position:absolute;inset:34px -4% 0;border-radius:30px 30px 0 0;border:5px solid;border-bottom:0;border-color:#9fe8f5 #ffc978 #ffc978 #9fe8f5;box-shadow:0 0 14px #5fc8e866,inset 0 0 14px #ffb45a55;background:linear-gradient(#4a4a50,#2a2a30)}
#mk .marquee{position:relative;margin:0 auto;width:82%;text-align:center;padding:14px 10px 12px;border-radius:16px;border:3px solid #a98a5c;box-shadow:0 0 0 3px #3a3128,0 0 22px #ffb85a55;background:radial-gradient(circle,#fff1c9 0 2.5px,#ffb84d88 4px,#0000 6px) top/18px 11px repeat-x,radial-gradient(circle,#fff1c9 0 2.5px,#ffb84d88 4px,#0000 6px) bottom/18px 11px repeat-x,radial-gradient(circle,#fff1c9 0 2.5px,#ffb84d88 4px,#0000 6px) left/11px 18px repeat-y,radial-gradient(circle,#fff1c9 0 2.5px,#ffb84d88 4px,#0000 6px) right/11px 18px repeat-y,linear-gradient(#2e2822,#17130f)}
#mk .marquee h1{margin:0;font-size:clamp(22px,2.4vw,38px);line-height:1.1;font-weight:900;color:#ffe9bd;text-shadow:0 0 12px #ffb14a99}
#mk .left{margin-top:2px;font-size:clamp(13px,1.1vw,17px);font-weight:700;color:#e9c98f}
/* thân máy */
#mk .body{position:relative;margin-top:-4px;padding:14px 26px 12px;border-radius:26px 26px 12px 12px;border:2px solid #9a938a;background:linear-gradient(90deg,#fff3 0,#0000 4%,#0000 96%,#fff2),linear-gradient(#6d6a6a,#3c3b40 14%,#2b2a30 70%,#4c4a4d);box-shadow:0 0 0 4px #24232a,0 26px 50px #000c,inset 0 2px 0 #fff5}
#mk .body:before,#mk .body:after{content:"";position:absolute;top:22px;bottom:22px;width:5px;border-radius:5px;background:#ffd9a0;box-shadow:0 0 12px 3px #ff9d3a99}
#mk .body:before{left:10px}
#mk .body:after{right:10px}
#mk .screen{position:relative;padding:8px 18px 10px;border-radius:12px;background:linear-gradient(#232228,#121116);box-shadow:inset 0 0 0 2px #77716a,inset 0 6px 16px #000,0 2px 0 #fff3}
#mk .screen:before,#mk .screen:after{content:"";position:absolute;top:calc(50px + var(--h) * 1.5);border:13px solid transparent;transform:translateY(-50%);z-index:3}
#mk .screen:before{left:5px;border-left:18px solid #7fe6f2;filter:drop-shadow(0 0 6px #4fd8ee)}
#mk .screen:after{right:5px;border-right:18px solid #ff9c9c;filter:drop-shadow(0 0 6px #ff6b7a)}
#mk .reels{display:grid;grid-template-columns:repeat(${SPIN_SLOTS.length},minmax(0,1fr));gap:5px}
#mk .col{position:relative;min-width:0}
#mk .no{height:34px;margin:0 auto 8px;max-width:52px;display:flex;align-items:center;justify-content:center;border-radius:9px;border:2px solid #d3a766;background:linear-gradient(#3b3128,#1c1713);color:#ffe4b0;font-size:24px;font-weight:900;box-shadow:0 0 9px #ffab4466,inset 0 0 8px #ffab4433}
#mk .win{position:relative;height:calc(var(--h) * 3);overflow:hidden;background:#f3ead7;clip-path:polygon(11% 0,89% 0,94% 7%,98% 18%,100% 34%,100% 66%,98% 82%,94% 93%,89% 100%,11% 100%,6% 93%,2% 82%,0 66%,0 34%,2% 18%,6% 7%)}
#mk .win:after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(#000e,#0009 7%,#0004 18%,#0000 32%,#fff5 50%,#0000 68%,#0004 82%,#0009 93%,#000e),linear-gradient(90deg,#3a2c1899,#0000 20%,#0000 80%,#3a2c1899)}
#mk .col:not(:last-child):after{content:"";position:absolute;z-index:2;right:-7px;width:9px;height:4px;top:calc(42px + var(--h) * 1.5);border-radius:3px;background:#ffc36b;box-shadow:0 0 8px #ff9d3a}
#mk .col:nth-child(n+5):nth-child(-n+8):after{background:#9fe8f5;box-shadow:0 0 8px #4fd8ee}
#mk .c{position:absolute;left:0;top:0;width:100%;height:calc(var(--h) * 1.24);padding:5px 4px;display:flex;flex-direction:column;align-items:center;justify-content:center;will-change:transform}
#mk .c:before{content:"";position:absolute;left:12%;right:12%;bottom:0;height:1px;background:#8c7f6a55}
#mk .c i{flex:1;min-height:0;width:100%;display:flex;align-items:center;justify-content:center;font-style:normal;font-size:28px;filter:none}
#mk .c img{width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 2px 2px #0007)}
#mk .c i.wait:after{content:"";width:18px;height:18px;border-radius:50%;border:2px solid #b3a58c55;border-top-color:#8c7b5c;animation:mkspin .8s linear infinite}
@keyframes mkspin{to{transform:rotate(1turn)}}
#mk .c em{display:none;overflow-wrap:anywhere;max-width:100%;overflow:hidden;text-align:center;font-style:normal;text-transform:uppercase;font-size:clamp(8px,.62vw,11px);line-height:1.18;font-weight:800;color:#2a2620;border-bottom:3px solid var(--r);padding-bottom:1px}
#mk .c.mid em{display:block}
#mk .fast .c i{filter:blur(2.5px)}
#mk .fast .c em{visibility:hidden}
#mk .col.done .win{animation:mkflash .6s ease-out}
#mk .col.hot{animation:mkhot .5s ease-in-out infinite alternate}
@keyframes mkflash{0%{filter:brightness(1.6)}100%{filter:none}}
@keyframes mkhot{to{filter:drop-shadow(0 0 9px #ff9d3a) drop-shadow(0 0 3px #ffe0a8)}}
/* bệ máy */
#mk .leds{display:flex;gap:26px;margin:10px 8px}
#mk .leds s{flex:1;height:6px;border-radius:6px;background:#ffdba6;box-shadow:0 0 10px 2px #ff9d3a88}
#mk .run .leds s,#mk .run .no{animation:mkled .5s ease-in-out infinite alternate}
@keyframes mkled{to{filter:brightness(.55)}}
#mk .deck{display:grid;grid-template-columns:1fr minmax(190px,260px) 1fr;gap:18px;align-items:center}
#mk .vent{height:30px;border-radius:6px;border:2px solid #78716a;background:repeating-linear-gradient(#17161b 0 4px,#6b6765 4px 6px,#3a393e 6px 9px)}
#mk .go{height:58px;border-radius:10px;border:3px solid #7b6d55;background:linear-gradient(#fff4d8,#e9cf9c 55%,#c9a66b);color:#2c2115;font-size:clamp(19px,1.7vw,26px);box-shadow:0 6px 0 #5a4a32,0 0 22px #ffbd6066}
#mk .go:disabled{filter:grayscale(.5) brightness(.7)}
#mk .go:not(:disabled):active{transform:translateY(4px);box-shadow:0 2px 0 #5a4a32}
#mk .low{display:grid;grid-template-columns:1fr auto 1fr;gap:14px;align-items:stretch;margin-top:14px}
#mk .plate{min-width:0;border-radius:9px;border:2px solid #77716a;background:#121116;padding:6px 12px;font-size:12px;line-height:16px;box-shadow:inset 0 0 14px #000}
#mk .plate b{display:block;font-size:13px;color:#ffd99a}
#mk .hist{height:74px;overflow:auto}
#mk .coll{text-align:center}
#mk .coll strong{display:block;font-size:27px;line-height:32px;color:#ffe4b0;text-shadow:0 0 10px #ffab4466}
#mk .wear{align-self:center;padding:11px 18px;border-radius:9px;border:2px solid #7b6d55;background:linear-gradient(#f3e3c0,#c9a66b);color:#2c2115;font-size:15px}
#mk .wear:disabled{filter:grayscale(.6) brightness(.6)}
/* cần gạt */
#mk .lever{position:absolute;z-index:2;right:-46px;top:30%;width:52px;height:230px;padding:0;border:0;background:none}
#mk .lever u{position:absolute;left:24px;top:28px;height:150px;width:11px;border-radius:6px;background:linear-gradient(90deg,#4a4845,#e8e2d8 45%,#55524d);transform-origin:bottom;transform:rotate(7deg);transition:transform .3s}
#mk .lever b{position:absolute;left:19px;top:0;width:40px;height:40px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#ffb0a0,#c8231c 50%,#5c0704);box-shadow:0 4px 8px #0008;transition:transform .3s}
#mk .lever:after{content:"";position:absolute;left:0;top:152px;width:40px;height:62px;border-radius:0 16px 16px 0;border:2px solid #8d867d;background:linear-gradient(90deg,#333238,#77736f,#38373d)}
#mk .lever.pull u{transform:rotate(7deg) scaleY(.3)}
#mk .lever.pull b{transform:translate(-13px,112px)}
#mk .odds{font-size:12px;display:flex;gap:4px 14px;flex-wrap:wrap;justify-content:center;margin-top:12px;color:#a9a397}
@media (prefers-reduced-motion:reduce){#mk .run .leds s,#mk .run .no,#mk .col,#mk .col .win{animation:none!important}}
@media (max-width:900px){#mk{display:block}#mk .av{height:max(560px,80vh);margin-bottom:12px}#mk .reels{grid-template-columns:repeat(6,minmax(0,1fr));row-gap:12px}#mk .screen:before,#mk .screen:after,#mk .col:after,#mk .vent{display:none}#mk .deck{grid-template-columns:1fr}#mk .low{grid-template-columns:1fr}#mk .top{width:100%}#mk .marquee{width:100%}}`;

interface Reel { col: HTMLElement; win: HTMLElement; cells: HTMLElement[]; pool: Item[]; filler: Item[]; at: Map<number, Item>; pos: number }

let root: HTMLElement | null = null;

const sample = (pool: Item[], n: number) => [...pool].sort(() => Math.random() - 0.5).slice(0, n);
function picture(i: HTMLElement, it: Item, url: string) { i.classList.remove("wait"); const im = new Image(); im.src = url; im.alt = itemName(it, locale.lang); i.replaceChildren(im); }
/** Chụp trước ảnh các món sẽ lướt qua; chụp xong thì gắn vào mọi ô đang hiện món đó. */
function preload(items: Item[], urgent = false) {
  for (const it of items) if (hasThumb(it.slot) && !peekThumb(it.id)) thumb(it, (u) => root?.querySelectorAll<HTMLElement>(`.c[data-id="${it.id}"] i`).forEach((i) => picture(i, it, u)), urgent);
}
/* Trống quay: ARC = góc (rad) giữa hai ô liền nhau, TALL = chiều cao ô giữa so với một phần ba cửa sổ. */
const ARC = 0.76, TALL = 1.24;
/** Vẽ cột ở vị trí pos (tính bằng ô): ô số pos nằm giữa, chỉ dùng lại 5 phần tử. */
function draw(r: Reel, h: number) {
  const base = Math.floor(r.pos);
  for (let n = base - 2; n <= base + 2; n++) {
    const c = r.cells[((n % 5) + 5) % 5];
    let it = r.at.get(n);
    if (!it) { it = r.filler[((n % r.filler.length) + r.filler.length) % r.filler.length]; r.at.set(n, it); }
    if (c.dataset.id !== it.id) {
      c.dataset.id = it.id; c.style.setProperty("--r", RC[it.rarity]);
      const i = c.firstElementChild as HTMLElement, url = peekThumb(it.id);
      c.lastElementChild!.textContent = itemName(it, locale.lang);
      if (url) picture(i, it, url); else { i.classList.toggle("wait", hasThumb(it.slot)); i.textContent = hasThumb(it.slot) ? "" : SLOT_ICON[it.slot]; }
    }
    c.classList.toggle("mid", n === Math.round(r.pos));
    // chiếu ô lên mặt trụ: góc a càng lớn thì càng sát mép và càng bị ép dẹt
    const a = Math.max(-1.55, Math.min(1.55, (r.pos - n) * ARC)), radius = (1.5 * h) / Math.sin(1.5 * ARC), cos = Math.cos(a);
    c.style.transform = `translateY(${1.5 * h + radius * Math.sin(a) - (TALL * h) / 2}px) scale(${0.8 + 0.2 * cos}, ${cos})`;
  }
}
/** Quãng đường (0 → dist ô) tại thời điểm t: tăng tốc → quay đều → chậm dần. */
function travel(t: number, dur: number, dist: number) {
  const cruise = dur - UP - DOWN, v = dist / (UP / 2 + cruise + DOWN / 3);
  if (t < UP) return { x: (v * t * t) / (2 * UP), v: (v * t) / UP };
  if (t < UP + cruise) return { x: v * (UP / 2 + t - UP), v };
  const u = Math.min(1, (t - UP - cruise) / DOWN);
  return { x: v * (UP / 2 + cruise + (DOWN / 3) * (1 - (1 - u) ** 3)), v: v * (1 - u) ** 2 };
}

export async function openMarket() {
  if (root) return;
  const resume = pauseWorld();
  root = document.createElement("div"); root.id = "mk";
  root.innerHTML = `<style>${CSS}</style><button class="x">✕</button><div class="av"></div>
  <div class="main"><div class="machine">
  <div class="top"><div class="marquee"><h1>${L("MÁY QUAY SỐ", "LUCKY SPIN MACHINE")}</h1><div class="left"></div></div></div>
  <div class="body"><div class="screen"><div class="reels"></div></div>
  <div class="leds"><s></s><s></s><s></s></div>
  <div class="deck"><div class="vent"></div><button class="go">${L("KÉO / QUAY", "PULL / SPIN")}</button><div class="vent"></div></div>
  <div class="low"><div class="plate hist"></div><button class="wear" disabled>${L("MẶC BỘ VỪA TRÚNG", "EQUIP THIS SET")}</button><div class="plate coll"></div></div></div>
  <button class="lever" aria-label="${L("Kéo cần quay", "Pull to spin")}"><u></u><b></b></button></div>
  <div class="odds"></div></div>`;
  document.body.append(root);
  const q = <T extends HTMLElement = HTMLElement>(s: string) => root!.querySelector(s) as T;
  const go = q<HTMLButtonElement>(".go"), wear = q<HTMLButtonElement>(".wear"), lever = q<HTMLButtonElement>(".lever"), cab = q(".machine"), view = q(".av");
  let av: PreviewCard | null = null, last: Item[] = [], busy = false, raf = 0, h = 100;
  try { av = createPreviewCard(view); } catch (err) { console.error("[chợ] không dựng được thẻ xem trước:", err); view.style.display = "none"; }

  const reels: Reel[] = SPIN_SLOTS.map((slot) => {
    const col = document.createElement("div"); col.className = "col";
    col.innerHTML = `<div class="no">${SPIN_SLOTS.indexOf(slot) + 1}</div><div class="win">${'<div class="c"><i></i><em></em></div>'.repeat(5)}</div>`; q(".reels").append(col);
    const pool = poolOf(slot);
    return { col, win: col.querySelector<HTMLElement>(".win")!, cells: [...col.querySelectorAll<HTMLElement>(".c")], pool, filler: sample(pool, 8), at: new Map<number, Item>(), pos: 0 };
  });
  /** Chiều cao một ô theo cỡ cửa sổ, để cả máy vừa màn hình. */
  const resize = () => { h = Math.round(Math.max(62, Math.min(120, (innerHeight - 470) / 3))); cab.style.setProperty("--h", h + "px"); reels.forEach((r) => draw(r, h)); };
  resize(); reels.forEach((r) => preload(r.filler)); addEventListener("resize", resize);

  const history: string[] = [];
  const paint = () => {
    const n = spinsLeft(); go.disabled = lever.disabled = busy || n < 1;
    q(".left").textContent = n > 0 ? L(`Quay ${SPIN_SLOTS.length} ô. Còn ${n} lượt`, `${SPIN_SLOTS.length}-reel lucky draw. ${n} spins left`) : L(`Thắng 1 ván để nhận ${WIN_SPINS} lượt`, `Win a match for ${WIN_SPINS} spins`);
    const all = SPIN_SLOTS.flatMap(poolOf), mine = all.filter((i) => owns(i.id)).length;
    q(".coll").innerHTML = `<b>${L("BỘ SƯU TẬP", "COLLECTION")}</b><strong>${mine} / ${all.length}</strong>`;
    q(".hist").innerHTML = `<b>${L("LƯỢT QUAY GẦN ĐÂY", "RECENT SPINS")}</b>` + (history.length ? history.join("<br>") : L("Chưa có lượt nào", "No spins yet"));
  };
  // tỉ lệ mỗi Ô ra một độ hiếm (trung bình 11 ô)
  q(".odds").innerHTML = `<span>${L("Tỉ lệ mỗi ô:", "Odds per reel:")}</span>` + (Object.keys(WEIGHT) as Rarity[]).map((r) => {
    const p = SPIN_SLOTS.reduce((s, slot) => { const pool = poolOf(slot), tot = pool.reduce((a, i) => a + WEIGHT[i.rarity], 0); return s + pool.filter((i) => i.rarity === r).length * WEIGHT[r] / tot; }, 0) / SPIN_SLOTS.length;
    return `<span style="color:${RC[r]}">${L(...RN[r])} ${(p * 100).toFixed(1)}%</span>`;
  }).join("");

  const start = () => {
    if (busy) return;
    const res = spin(); if (!res) return paint();
    busy = true; wear.disabled = true; last = res.map((r) => r.item); paint();
    preload(last, true);   // ảnh món trúng được chụp trước
    cab.classList.add("run"); lever.classList.add("pull"); setTimeout(() => lever.classList.remove("pull"), 450);
    const runs = reels.map((r, k) => {
      const dur = FIRST + k * STEP + (k === reels.length - 1 ? LAST : 0), from = Math.round(r.pos);
      const dist = Math.round(SPEED * (UP / 2 + (dur - UP - DOWN) + DOWN / 3));
      // giữ 3 ô đang thấy, bốc lại phần còn lại và đặt món trúng vào đúng vị trí dừng
      for (const n of [...r.at.keys()]) if (Math.abs(n - from) > 1) r.at.delete(n);
      r.filler = sample(r.pool, 8); preload([...r.filler, last[k]]);
      r.at.set(from + dist, last[k]);
      r.col.classList.remove("done", "hot");
      return { r, dur, from, dist, done: false };
    });
    const t0 = performance.now();
    const frame = (now: number) => {
      const t = (now - t0) / 1000;
      runs.forEach((x, k) => {
        if (x.done) return;
        const m = travel(Math.min(t, x.dur), x.dur, x.dist), after = t - x.dur;
        const u = Math.min(1, Math.max(0, after / BOUNCE));
        x.r.pos = x.from + m.x + 0.22 * Math.sin(Math.PI * u) * (1 - u);   // nảy nhẹ khi chốt
        x.r.win.classList.toggle("fast", m.v > 7);
        if (u >= 1) {
          x.done = true; x.r.pos = x.from + x.dist;
          const it = last[k];
          x.r.col.classList.remove("hot"); x.r.col.classList.add("done"); x.r.col.title = itemName(it, locale.lang) + (res[k].isNew ? L(" (mới)", " (new)") : "");
          const next = runs[k + 1]; if (next && k === runs.length - 2) next.r.col.classList.add("hot");   // cột cuối: hồi hộp
        }
        draw(x.r, h);
      });
      if (runs.some((x) => !x.done)) { raf = requestAnimationFrame(frame); return; }
      busy = false; wear.disabled = false; cab.classList.remove("run");
      const fresh = res.filter((r) => r.isNew).length, top = last.filter((i) => i.rarity === "legendary").length;
      history.unshift(L(`Trúng ${fresh} món mới, ${top} huyền thoại`, `${fresh} new items, ${top} legendary`)); history.length = Math.min(history.length, 10);
      if (top) confetti();
      av?.show(last); paint();
    };
    raf = requestAnimationFrame(frame);
  };
  go.onclick = lever.onclick = start;
  wear.onclick = () => { for (const it of last) equip(it.slot, it.id); av?.show(last); wear.disabled = true; };
  const key = (e: KeyboardEvent) => { if (e.key === "Escape" && !av?.exitFull()) close(); };
  const close = () => { cancelAnimationFrame(raf); removeEventListener("keydown", key); removeEventListener("resize", resize); av?.dispose(); disposeThumbs(); resume(); root?.remove(); root = null; };
  q(".x").onclick = close; addEventListener("keydown", key);
  paint();
}
