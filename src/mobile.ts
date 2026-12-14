// Điện thoại / máy tính bảng: bắt xoay ngang khi vào ván + nút cảm ứng (giả lập phím & chuột nên không đụng logic game)
import { G } from "./state";
import { W } from "./weaponState";
import { rig } from "./world/camera";
import { canvasEl } from "./world/scene";

if (matchMedia("(pointer: coarse)").matches) init();

function init() {
  const root = document.documentElement; root.classList.add("touch");
  const css = document.createElement("style");
  css.textContent = `
#rot{position:fixed;inset:0;z-index:2147483000;background:#05070f;color:#fff;display:none;flex-direction:column;align-items:center;justify-content:center;gap:18px;font:600 18px system-ui;text-align:center;padding:24px}
#rot i{font-size:64px;font-style:normal;animation:rot 1.6s ease-in-out infinite}@keyframes rot{0%,30%{transform:rotate(0)}70%,100%{transform:rotate(-90deg)}}
#tc{position:fixed;inset:0;z-index:5;pointer-events:none;display:none;user-select:none;-webkit-user-select:none}
#tc b{position:absolute;pointer-events:auto;touch-action:none;display:flex;align-items:center;justify-content:center;width:52px;height:52px;border-radius:50%;background:#0008;border:1px solid #fff5;color:#fff;font:600 22px system-ui}
#tc b.on{background:#d9a52acc}
#stk{position:absolute;left:calc(22px + env(safe-area-inset-left));bottom:22px;width:120px;height:120px;border-radius:50%;background:#0005;border:1px solid #fff4;pointer-events:auto;touch-action:none}
#stk u{position:absolute;left:35px;top:35px;width:50px;height:50px;border-radius:50%;background:#fff8}
html.touch canvas#c{touch-action:none}
html.touch #lockhint{display:none!important}
#tc>*{zoom:1.6}`;
  document.head.append(css);

  const rot = document.createElement("div"); rot.id = "rot";
  const vi = (localStorage.getItem("si_lang") || navigator.language).startsWith("vi");
  rot.innerHTML = `<i>📱</i><span>${vi ? "Hãy xoay ngang điện thoại để chơi" : "Rotate your phone to landscape to play"}</span>`;
  const tc = document.createElement("div"); tc.id = "tc"; tc.innerHTML = `<div id="stk"><u></u></div>`;
  document.body.append(tc, rot);

  const key = (code: string, down: boolean) => dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { code }));
  const mouse = (button: number, down: boolean) => (down ? canvasEl : window).dispatchEvent(new MouseEvent(down ? "mousedown" : "mouseup", { button, bubbles: true }));
  const releases: (() => void)[] = [];

  // nút: giữ = nhấn giữ phím / chuột
  const btn = (label: string, right: number, bottom: number, on: (d: boolean) => void, size = 52) => {
    const b = document.createElement("b"); b.textContent = label;
    b.style.cssText = `right:calc(${right}px + env(safe-area-inset-right));bottom:${bottom}px;width:${size}px;height:${size}px`;
    let held = false;
    const set = (d: boolean) => { if (d !== held) { held = d; b.classList.toggle("on", d); on(d); } };
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); set(true); });
    for (const t of ["pointerup", "pointercancel"]) b.addEventListener(t, () => set(false));
    releases.push(() => set(false)); tc.append(b);
  };
  const hold = (code: string) => (d: boolean) => key(code, d);
  btn("🔥", 20, 150, (d) => mouse(0, d), 76);
  let aim = false;
  btn("🎯", 104, 136, (d) => { if (d) mouse(2, (aim = !aim)); });
  releases.push(() => { if (aim) mouse(2, (aim = false)); });
  btn("⤴", 24, 234, hold("Space"));
  btn("↻", 104, 200, hold("KeyR"));
  btn("💣", 90, 262, hold("KeyG"));
  btn("🔫", 166, 232, (d) => key(`Digit${(W.nade ? W.cur : (W.cur + 1) % 3) + 1}`, d));
  btn("E", 170, 172, hold("KeyE"));
  btn("🤸", 232, 136, hold("ShiftLeft"));

  // cần di chuyển → W A S D
  const stk = tc.querySelector<HTMLElement>("#stk")!, knob = stk.querySelector("u")!;
  let sid = -1;
  const move = (x: number, y: number) => {
    const l = Math.hypot(x, y), k = l > 40 ? 40 / l : 1; knob.style.transform = `translate(${x * k}px,${y * k}px)`;
    const want: Record<string, boolean> = { KeyW: y < -14, KeyS: y > 14, KeyA: x < -14, KeyD: x > 14 };
    for (const c in want) key(c, want[c]);
  };
  const stick = (e: PointerEvent) => { const r = stk.getBoundingClientRect(); move(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2); };
  stk.addEventListener("pointerdown", (e) => { sid = e.pointerId; stk.setPointerCapture(sid); stick(e); });
  stk.addEventListener("pointermove", (e) => { if (e.pointerId === sid) stick(e); });
  const stop = () => { sid = -1; move(0, 0); };
  stk.addEventListener("pointerup", stop); stk.addEventListener("pointercancel", stop); releases.push(stop);

  // vuốt màn hình để xoay góc nhìn
  const last = new Map<number, [number, number]>();
  canvasEl.addEventListener("touchstart", (e) => { if (G.phase !== "play" || G.mini) return; e.preventDefault(); for (const t of e.changedTouches) last.set(t.identifier, [t.clientX, t.clientY]); }, { passive: false });
  canvasEl.addEventListener("touchmove", (e) => {
    for (const t of e.changedTouches) {
      const p = last.get(t.identifier); if (!p || G.phase !== "play" || G.mini) continue;
      const k = 0.005 * (W.scoped ? 0.28 : 1), lim = rig.mode === "first" ? 1.35 : 1.45;
      rig.yaw -= (t.clientX - p[0]) * k; rig.pitch = Math.max(-lim, Math.min(lim, rig.pitch + (t.clientY - p[1]) * k));
      last.set(t.identifier, [t.clientX, t.clientY]);
    }
  }, { passive: true });
  for (const t of ["touchend", "touchcancel"]) canvasEl.addEventListener(t, (e) => { for (const c of (e as TouchEvent).changedTouches) last.delete(c.identifier); });

  // Android: chạm vào là xin toàn màn hình + khóa ngang (iPhone không cho khóa → đã có màn nhắc xoay)
  addEventListener("pointerup", () => {
    if (G.phase === "menu" || document.fullscreenElement || !root.requestFullscreen) return;
    root.requestFullscreen().then(() => (screen.orientation as any)?.lock?.("landscape")).catch(() => {});
  });

  // nằm ngang → dựng trang rộng như màn máy tính (cao ~640) rồi trình duyệt tự thu nhỏ: menu + HUD giống hệt bản PC
  const vp = document.querySelector<HTMLMetaElement>('meta[name="viewport"]')!;
  let vpW = 0;
  const fit = (portrait: boolean) => {
    const w = portrait ? 0 : Math.round((640 * innerWidth) / innerHeight);
    if (Math.abs(w - vpW) < 24) return;
    vpW = w; vp.content = `width=${w || "device-width"},${w ? "" : "initial-scale=1,"}maximum-scale=1,user-scalable=no,viewport-fit=cover`;
  };

  let shown = false;
  const tick = () => {
    const inGame = G.phase !== "menu", portrait = innerHeight > innerWidth;
    fit(portrait);
    rot.style.display = inGame && portrait ? "flex" : "none";
    const show = G.phase === "play" && !G.mini && !portrait;
    if (show !== shown) { shown = show; tc.style.display = show ? "block" : "none"; if (!show) releases.forEach((f) => f()); }
    if (show) rig.locked = true;   // game chỉ cho ngắm / bắn khi "khóa chuột" — điện thoại coi như luôn khóa
    requestAnimationFrame(tick);
  };
  tick();
}
