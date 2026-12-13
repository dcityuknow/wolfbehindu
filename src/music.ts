/** Nhạc nền theo cảnh. File nằm trong public/music/ (xem public/music/README.txt). Thiếu file thì game vẫn chạy, chỉ im nhạc. */
import { G } from "./state";
import { CINE, BOMB, VO } from "./world/cineState";

type Id = "legionnaire" | "battle-theme-a" | "battle-rpg" | "epic-boss";
const IDS: Id[] = ["legionnaire", "battle-theme-a", "battle-rpg", "epic-boss"];
const EXT = ["mp3", "ogg", "wav"];
const MASTER = 1;          // chỉnh to/nhỏ toàn bộ nhạc (0..1)
const COMBAT_MS = 8000;    // giữ nhạc giao chiến thêm 8 s sau phát súng cuối
const FADE = 0.035;        // bước âm lượng mỗi 100 ms

const tracks = {} as Record<Id, HTMLAudioElement>;
let unlocked = false, combatUntil = 0, muted = false;
try { muted = localStorage.getItem("si_music_off") === "1"; } catch { /* private mode */ }

/** Gọi khi người chơi nổ súng hoặc trúng đạn. */
export function musicCombat() { combatUntil = performance.now() + COMBAT_MS; }

function load(id: Id) {
  let n = 0;
  const a = new Audio();
  a.loop = true; a.volume = 0; a.preload = "auto";
  a.addEventListener("error", () => { if (++n < EXT.length) a.src = `music/${id}.${EXT[n]}`; });
  a.src = `music/${id}.${EXT[0]}`;
  return a;
}

/** Chọn bài + âm lượng theo trạng thái game. */
function pick(sweeping: boolean): [Id, number] | null {
  if (BOMB.active) return ["epic-boss", 0.45];
  if (CINE.active) return ["legionnaire", 0.25];             // cảnh mở đầu: có giọng + trực thăng
  if (G.phase === "menu") return ["legionnaire", 0.45];
  if (G.phase === "meet") return ["battle-theme-a", 0.06];   // họp / bỏ phiếu: nhường cho giọng nói
  if (G.phase === "end") return G.dead.has(G.slot) ? ["battle-theme-a", 0.12] : ["legionnaire", 0.35];
  if (sweeping) return ["epic-boss", 0.45];                  // cả đội truy quét
  if (performance.now() < combatUntil) return ["battle-rpg", 0.35];
  return ["battle-theme-a", 0.18];                           // đi nhiệm vụ: nhỏ để nghe tiếng chân
}

export function initMusic(isSweeping: () => boolean) {
  for (const id of IDS) tracks[id] = load(id);

  const btn = document.createElement("button");
  const FLOAT = "position:fixed;left:8px;top:50%;z-index:99999;padding:6px 10px;border-radius:8px;border:1px solid #34407a;background:rgba(8,10,30,.78);color:#cfd6ff;cursor:pointer";
  /** Màn chờ: nút nằm ngay trước mục "1 · Intro & rules"; trong ván: nổi ở mép trái. */
  const place = () => {
    const nav = G.phase === "menu" ? document.getElementById("obSteps") : null;
    if (nav) {
      if (btn.nextElementSibling !== nav) { btn.className = "wbtn"; btn.style.cssText = ""; nav.before(btn); }
    } else if (btn.parentElement !== document.body) { btn.className = ""; btn.style.cssText = FLOAT; document.body.append(btn); }
  };
  btn.style.cssText = FLOAT;
  const label = () => { btn.textContent = muted ? "🔇 N" : "🎵 N"; btn.title = "Music on/off (N)"; };
  const toggle = () => { muted = !muted; try { localStorage.setItem("si_music_off", muted ? "1" : "0"); } catch { /* */ } label(); };
  label(); btn.onclick = () => { toggle(); btn.blur(); };

  // Dòng ghi công (CC BY 4.0 bắt buộc) — chỉ hiện ở màn chờ
  const credit = document.createElement("div");
  credit.textContent = "Music: 'Legionnaire' by Scott Buckley (CC-BY 4.0, scottbuckley.com.au) · 'Battle Theme A' by cynicmusic · 'Epic Boss Battle' by Juhani Junkala · 'Battle RPG Theme' by Cleyton Kauffman (CC0)";
  credit.style.cssText = "position:fixed;left:6px;bottom:4px;z-index:99999;max-width:48vw;font-size:11px;color:#cfd6ff;background:rgba(8,10,30,.78);padding:3px 8px;border-radius:8px;pointer-events:none";
  document.body.append(btn, credit);

  // Trình duyệt chỉ cho phát nhạc sau khi người chơi bấm chuột / phím
  const unlock = () => { unlocked = true; };
  addEventListener("pointerdown", unlock, true);
  addEventListener("keydown", (e) => {
    unlock();
    if (e.code === "KeyN" && !e.repeat && !/INPUT|TEXTAREA/.test((e.target as HTMLElement).tagName)) toggle();
  }, true);

  place();
  setInterval(() => {
    place();
    const show = G.phase === "menu" ? "" : "none";
    if (credit.style.display !== show) credit.style.display = show;
    const want = muted || document.hidden ? null : pick(isSweeping());
    const duck = VO.speaker >= 0 ? 0.4 : 1;   // có người đang nói → giảm nhạc
    for (const id of IDS) {
      const a = tracks[id], target = want && want[0] === id ? want[1] * duck * MASTER : 0;
      a.volume = Math.max(0, Math.min(1, a.volume + Math.max(-FADE, Math.min(FADE, target - a.volume))));
      if (target > 0 && a.paused && unlocked && !a.error) void a.play().catch(() => {});
      else if (target === 0 && a.volume === 0 && !a.paused) a.pause();
    }
  }, 100);
}
