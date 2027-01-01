// Điện thoại / máy tính bảng: bắt xoay ngang khi vào ván + nút cảm ứng (giả lập phím & chuột nên không đụng logic game)
import { G } from "./state";
import { locale, type Lang } from "./i18n";
import { W } from "./weaponState";
import { LOADOUT } from "./gameplay/loadout";
import { MEL } from "./gameplay/melee";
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
#tc b{position:absolute;pointer-events:auto;touch-action:none;display:flex;align-items:center;justify-content:center;width:52px;height:52px;border-radius:50%;background:#ffffff2e;border:2px solid #ffffffb0;color:#fff;font:700 22px system-ui;text-shadow:0 1px 3px #000a;letter-spacing:.3px}
#tc b.on{background:#ffffff70}
#jz{position:absolute;left:0;bottom:0;width:38%;height:64%;pointer-events:auto;touch-action:none;zoom:1!important}
#stk{position:absolute;left:calc(30px + env(safe-area-inset-left));bottom:24px;width:190px;height:190px;border-radius:50%;background:#ffffff26;border:2px solid #fff8;pointer-events:none;opacity:0;zoom:1!important}
#stk.on{opacity:1}
#stk u{position:absolute;left:55px;top:55px;width:80px;height:80px;border-radius:50%;background:#fffc}
html.touch canvas#c{touch-action:none}
/* HUD điện thoại: Role / Seal tasks / Round nằm 1 dòng; log radio lên góc trái trên (cạnh bản đồ); bảng súng + Check mission dời sang trái cụm nút để không bị nút đè */
html.touch #hudR #top{display:flex;flex-wrap:nowrap;align-items:center;gap:6px 14px;white-space:nowrap}
html.touch #toast{left:calc(212px / var(--hud,1.4));top:calc(12px / var(--hud,1.4));bottom:auto;width:min(340px,calc(calc(50 * var(--vw,1vw)) / var(--hud,1.4)))}
html.touch #hudBR{right:calc(435px / var(--hud,1.4))}
html.touch #lockhint{display:none!important}
/* điện thoại: nút "Hướng dẫn" + nút "Góc nhìn" nằm chung HÀNG THỨ 2 (dưới dòng Role/Tasks/Round) để không đè lên nút C */
/* Chrome Android KHÔNG áp <meta viewport> khi toàn màn hình → trang dựng ~900px thay vì ~1600px, HUD + nút to gấp ~1.7 lần. Bù lại bằng zoom --fz (= độ rộng thật / độ rộng mong muốn) lên HUD và cụm nút. */
html.fz #hud,html.fz #tc,html.fz .ov,html.fz #cine,html.fz #cryptfx,html.fz #wd,html.fz #mk{inset:auto;left:0;top:0;right:auto;bottom:auto;width:var(--fw);height:var(--fh);zoom:var(--fz)}
/* mọi phần tử nổi khác nằm trực tiếp trong <body> (menu, ví, chợ, nhạc, thẻ lật, bảng chết, toast...) cũng thu theo cùng tỷ lệ — trừ canvas game, lớp loading và hiệu ứng viền đỏ */
html.fz body>*:not(canvas):not(script):not(style):not(link):not(#boot):not(#fx):not(#hud):not(#tc):not(.ov):not(#cine):not(#cryptfx):not(#wd):not(#mk):not(#fpsMeter):not(#disc):not(#rot){zoom:var(--fz)}
html.fz #fpsMeter,html.fz #disc{zoom:calc(var(--hud,1.4) * var(--fz))}
#hudRow{display:contents}
html.touch #hudRow{display:flex;flex-direction:row;align-items:center;justify-content:flex-end;gap:5px}
#tc>*{zoom:1.6}
/* MENU trên điện thoại: chữ thanh trên cùng to hơn, xếp 2 hàng gọn (hàng 1: logo + ngôn ngữ + FHE · hàng 2: các bước + Thay đồ / Chợ / Ví) */
html.touch #obTop{gap:10px 16px;margin-bottom:16px}
html.touch #obTop .brand{gap:12px}
html.touch #obTop .brand .logo img{height:56px!important}
html.touch #lgBtn,html.touch #tkBtn{font-size:18px;padding:10px 20px;border-width:2px}
html.touch #obTop .obR{gap:10px;width:100%;justify-content:flex-start}
html.touch #obSteps{gap:10px}
html.touch #obSteps b,html.touch #obTop .wbtn{font-size:18px;padding:10px 20px;margin-left:0}
html.touch #obTop .obR .wbtn:first-of-type{margin-left:auto}
html.touch #ob #lgList .lb{font-size:17px;padding:10px 16px}
/* GIỚI THIỆU & LUẬT CHƠI trên điện thoại: mỗi lần CHỈ 1 mục, vuốt ngang để sang mục mới (mục không nằm trong khung thì không dựng video 3D → nhẹ máy) */
html.touch #ob section[data-s="0"] .rg.one{display:flex;grid-template-columns:none;grid-auto-rows:unset;gap:14px;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;overscroll-behavior-x:contain;-webkit-overflow-scrolling:touch;scrollbar-width:none;touch-action:pan-x pan-y}
html.touch #ob section[data-s="0"] .rg.one::-webkit-scrollbar{display:none}
html.touch #ob section[data-s="0"] .rg.one .card{flex:0 0 100%;width:auto!important;scroll-snap-align:center;scroll-snap-stop:always;flex-direction:row;align-items:center;gap:22px;box-sizing:border-box;height:calc(calc(100 * var(--vh,1vh)) - 300px);min-height:290px;padding:16px 20px;font-size:21px}
html.touch #ob section[data-s="0"] .rg.one .card .clipw{flex:0 0 46%;margin:0}
html.touch #ob section[data-s="0"] .rg.one .card .txt{flex:1;align-self:stretch;overflow-y:auto;padding-right:6px}
html.touch #ob section[data-s="0"] .rg.one .card h3{font-size:1.3em}
.rpg{display:none;align-items:center;justify-content:center;gap:16px;margin:14px 0 6px}
html.touch .rpg{display:flex}
.rpg button{width:56px;height:56px;border-radius:50%;border:2px solid #3b4aa0;background:#1d2552;color:#fff;font:700 28px system-ui;line-height:1;padding:0;cursor:pointer}
.rpg .rdots{display:flex;gap:12px;align-items:center}
.rpg .rdots i{width:14px;height:14px;border-radius:50%;background:#3b4aa0;cursor:pointer}
.rpg .rdots i.on{background:#ffd23f;transform:scale(1.35)}
.rpg .rnum{font:600 20px system-ui;color:#9fb0ff;min-width:64px;text-align:center}`;
  document.head.append(css);

  const rot = document.createElement("div"); rot.id = "rot";
  // đa ngôn ngữ: theo locale.lang của game (đoán từ IP quốc gia lần đầu vào, hoặc ngôn ngữ người chơi đã chọn ở menu)
  const RT: Record<Lang, string> = {
    vi: "Hãy xoay ngang điện thoại để chơi", en: "Rotate your phone to landscape to play", ru: "Поверните телефон горизонтально, чтобы играть",
    ng: "Turn your phone sideways make you fit play", bn: "খেলতে ফোনটি আড়াআড়ি (ল্যান্ডস্কেপ) করে ঘোরান", id: "Putar ponsel ke mode lanskap untuk bermain",
    hi: "खेलने के लिए फ़ोन को लैंडस्केप में घुमाएँ", zh: "请将手机横屏后再游玩", fil: "I-rotate ang phone nang pahalang para maglaro",
    uk: "Поверніть телефон горизонтально, щоб грати", ko: "플레이하려면 휴대폰을 가로로 돌려 주세요", fr: "Tournez votre téléphone en mode paysage pour jouer",
    ar: "قم بتدوير هاتفك إلى الوضع الأفقي للعب",
  };
  rot.innerHTML = `<i>📱</i><span></span>`;
  const rotTxt = rot.querySelector("span")!;
  const setRotText = () => { rotTxt.textContent = RT[locale.lang] ?? RT.en; rot.dir = locale.lang === "ar" ? "rtl" : "ltr"; };
  setRotText();
  const tc = document.createElement("div"); tc.id = "tc"; tc.innerHTML = `<div id="jz"></div><div id="stk"><u></u></div>`;
  document.body.append(tc, rot);

  const key = (code: string, down: boolean) => dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { code }));
  const mouse = (button: number, down: boolean) => (down ? canvasEl : window).dispatchEvent(new MouseEvent(down ? "mousedown" : "mouseup", { button, bubbles: true }));
  const releases: (() => void)[] = [];

  // nút: giữ = nhấn giữ phím / chuột
  const look = (dx: number, dy: number) => { const k = 0.005 * (W.scoped ? 0.28 : 1), lim = rig.mode === "first" ? 1.35 : 1.45; rig.yaw -= dx * k; rig.pitch = Math.max(-lim, Math.min(lim, rig.pitch + dy * k)); };
  const btn = (label: string, right: number, bottom: number, on: (d: boolean) => void, size = 52, aimDrag = false) => {
    const b = document.createElement("b"); b.textContent = label; if (label.length > 2) b.style.fontSize = "15px";
    b.style.cssText = `right:calc(${right}px + env(safe-area-inset-right));bottom:${bottom}px;width:${size}px;height:${size}px`;
    let held = false;
    const set = (d: boolean) => { if (d !== held) { held = d; b.classList.toggle("on", d); on(d); } };
    let lx = 0, ly = 0, pid = -1;
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); set(true); if (aimDrag && pid < 0) { pid = e.pointerId; lx = e.clientX; ly = e.clientY; } });
    if (aimDrag) b.addEventListener("pointermove", (e) => { if (e.pointerId !== pid) return; look(e.clientX - lx, e.clientY - ly); lx = e.clientX; ly = e.clientY; });   // vừa giữ bắn vừa kéo ngón để ngắm
    if (aimDrag) for (const t of ["pointerup", "pointercancel"]) b.addEventListener(t, () => { pid = -1; });
    for (const t of ["pointerup", "pointercancel"]) b.addEventListener(t, () => set(false));
    releases.push(() => set(false)); tc.append(b);
  };
  const hold = (code: string) => (d: boolean) => key(code, d);
  // Cụm nút bên phải xếp như game mẫu (đơn vị = px × zoom 1.6): FIRE to ở góc · JUMP bên trái · R · E · SLIDE · ⇄ · C xếp cung lên trên.
  // Ngắm (chuột phải) KHÔNG còn nút riêng: chạm 2 lần vào vùng cần di chuyển (bên dưới).
  let aim = false;
  const toggleAim = () => mouse(2, (aim = !aim));
  releases.push(() => { if (aim) mouse(2, (aim = false)); });
  btn("FIRE", 25, 35, (d) => mouse(0, d), 96, true);
  btn("SKILL", 216, 100, (d) => mouse(2, d), 58);          // skill cận chiến
                    // rút / đổi vũ khí cận chiến
  btn("JUMP", 142, 36, hold("Space"), 66);
  btn("R", 132, 116, hold("KeyR"), 53);
  btn("E", 97, 179, hold("KeyE"), 53);
  btn("SLIDE", 19, 142, hold("ShiftLeft"), 61);
  // ⇄ đổi vũ khí theo vòng: súng 1 → 2 → 3 → lựu đạn (phím 4) → súng 1 …  (chọn lựu đạn rồi giữ FIRE = giật chốt, thả = ném)
  btn("⇄", 19, 213, (d) => { if (d) key(`Digit${((LOADOUT.melee ? LOADOUT.slots.indexOf(MEL.i) : W.nade ? 3 : W.cur) + 1) % 4 + 1}`, true); }, 53);   // cận chiến: xoay vòng 4 vũ khí
  btn("C", 19, 273, hold("KeyV"), 46);                  // đổi góc nhìn: ngôi thứ ba ↔ thứ nhất
  btn("🗡", 216, 40, hold("KeyQ"), 46);                 // ám sát (chỉ gián điệp mới có tác dụng — nút hiện cho mọi người để không lộ vai)

  // cần di chuyển → W A S D
  // JOYSTICK NỔI (như game tham khảo): chạm bất kỳ đâu ở nửa dưới bên trái → cần hiện đúng chỗ ngón tay, kéo để chạy, thả thì cần về vị trí cũ
  let dT = 0, dX = 0, dY = 0, moved = 0, tapT = 0, tapX = 0, tapY = 0;   // nhận biết chạm 2 lần (double-tap) để bật / tắt ngắm
  const jz = tc.querySelector<HTMLElement>("#jz")!, stk = tc.querySelector<HTMLElement>("#stk")!, knob = stk.querySelector("u")!;
  let sid = -1, ox = 0, oy = 0;
  const fzv = () => (rootEl.classList.contains("fz") ? parseFloat(rootEl.style.getPropertyValue("--fz")) || 1 : 1);   // #tc đang bị zoom → đổi px màn hình ↔ px layout
  const move = (x: number, y: number) => {
    const l = Math.hypot(x, y), k = l > 70 ? 70 / l : 1, z = fzv(); knob.style.transform = `translate(${(x * k) / z}px,${(y * k) / z}px)`;
    const want: Record<string, boolean> = { KeyW: y < -20, KeyS: y > 20, KeyA: x < -20, KeyD: x > 20 };
    for (const c in want) key(c, want[c]);
  };
  const place = (cx: number, cy: number) => { const z = fzv(); stk.style.left = cx / z - 95 + "px"; stk.style.top = cy / z - 95 + "px"; stk.style.bottom = "auto"; };
  const home = () => { stk.style.left = stk.style.top = stk.style.bottom = ""; };
  jz.addEventListener("pointerdown", (e) => { if (sid >= 0) return; e.preventDefault(); sid = e.pointerId; jz.setPointerCapture(sid); ox = e.clientX; oy = e.clientY; dT = performance.now(); dX = ox; dY = oy; moved = 0; place(ox, oy); stk.classList.add("on"); move(0, 0); });
  jz.addEventListener("pointermove", (e) => { if (e.pointerId === sid) { moved = Math.max(moved, Math.hypot(e.clientX - ox, e.clientY - oy)); move(e.clientX - ox, e.clientY - oy); } });
  const stop = () => { sid = -1; move(0, 0); stk.classList.remove("on"); home(); };
  const tapEnd = (e: PointerEvent) => {
    if (e.pointerId !== sid) return;
    const now = performance.now();
    if (now - dT < 260 && moved < 18) {                                            // một cú chạm nhanh, không kéo
      if (now - tapT < 380 && Math.hypot(dX - tapX, dY - tapY) < 70) { tapT = 0; toggleAim(); }   // chạm lần 2 ngay tại chỗ → ngắm
      else { tapT = now; tapX = dX; tapY = dY; }
    } else tapT = 0;
  };
  jz.addEventListener("pointerup", (e) => { tapEnd(e); stop(); });
  jz.addEventListener("pointercancel", stop); releases.push(stop);

  // vuốt màn hình để xoay góc nhìn
  const last = new Map<number, [number, number]>();
  canvasEl.addEventListener("touchstart", (e) => { if (G.phase !== "play" || G.mini) return; e.preventDefault(); for (const t of e.changedTouches) last.set(t.identifier, [t.clientX, t.clientY]); }, { passive: false });
  canvasEl.addEventListener("touchmove", (e) => {
    for (const t of e.changedTouches) {
      const p = last.get(t.identifier); if (!p || G.phase !== "play" || G.mini) continue;
      look(t.clientX - p[0], t.clientY - p[1]);
      last.set(t.identifier, [t.clientX, t.clientY]);
    }
  }, { passive: true });
  for (const t of ["touchend", "touchcancel"]) canvasEl.addEventListener(t, (e) => { for (const c of (e as TouchEvent).changedTouches) last.delete(c.identifier); });

  // Android: chạm vào là xin toàn màn hình + khóa ngang (iPhone không cho khóa → đã có màn nhắc xoay)
  const lockLand = () => {
    const go = () => { try { (screen.orientation as any)?.lock?.("landscape")?.catch?.(() => {}); } catch { /* iPhone không hỗ trợ */ } };
    const rf = root.requestFullscreen || (root as any).webkitRequestFullscreen;
    if (rf && !document.fullscreenElement) { try { const r = rf.call(root); if (r?.then) r.then(go, go); else go(); } catch { go(); } } else go();
  };
  addEventListener("pointerup", lockLand);   // chạm lần đầu ở BẤT KỲ màn nào (kể cả menu) → toàn màn hình + khoá ngang (Android). iPhone không khoá được → màn nhắc xoay.

  // nằm ngang → dựng trang rộng như màn máy tính (cao ~640) rồi trình duyệt tự thu nhỏ: menu + HUD giống hệt bản PC
  const vp = document.querySelector<HTMLMetaElement>('meta[name="viewport"]')!;
  let vpW = 0;
  // Toàn màn hình làm đổi tỉ lệ khung (thanh trình duyệt biến mất) → nếu cứ tính theo tỉ lệ thì layout bị co hẹp, chữ to lên và nút xuống dòng.
  // Nên: ghi nhớ độ rộng layout đo được khi CHƯA toàn màn hình, rồi toàn màn hình dùng lại đúng độ rộng đó (chữ giữ nguyên như chế độ thường).
  const BASE_KEY = "si_vpw";
  let baseW = 0;
  try { baseW = +(localStorage.getItem(BASE_KEY) || 0); } catch { /* bỏ qua */ }
  if (!(baseW >= 900 && baseW <= 2600)) baseW = 1600;   // chưa đo được (vào thẳng toàn màn hình) → dùng cỡ mặc định gần với chế độ thường
  const isFull = () => !!(document.fullscreenElement || (document as any).webkitFullscreenElement);
  const fit = (portrait: boolean) => {
    let w = 0;
    if (!portrait) {
      const natural = Math.round((640 * innerWidth) / innerHeight);
      if (isFull()) w = Math.max(baseW, natural);
      else {
        w = natural;
        if (Math.abs(natural - baseW) >= 24) { baseW = natural; try { localStorage.setItem(BASE_KEY, String(natural)); } catch { /* bỏ qua */ } }
      }
    }
    if (Math.abs(w - vpW) < 24) return;
    vpW = w; apply(w);
  };
  const apply = (w: number) => { vp.content = `width=${w || "device-width"},${w ? "" : "initial-scale=1,"}maximum-scale=1,user-scalable=no,viewport-fit=cover`; };
  // Chrome Android hay BỎ QUA <meta viewport> khi vừa vào / thoát toàn màn hình (hoặc vừa xoay) → trang dựng lại bằng device-width (~900px) nên HUD + nút bị phóng to ~1.7 lần, tràn khỏi màn hình.
  // Cách sửa: đo độ rộng layout thật; nếu lệch so với độ rộng mong muốn thì ép trình duyệt áp lại meta (đổi sang giá trị khác rồi trả về đúng giá trị).
  const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  let lastFix = 0, fixTry = 0;
  let fsState = false;
  const verify = () => {
    if (!vpW || innerHeight > innerWidth || IOS) return;   // iPhone/iPad: không có API toàn màn hình cho trang web, meta viewport luôn được áp → bỏ qua bước ép
    const now = performance.now();
    if (now - lastFix < 400) return;
    if (Math.abs(document.documentElement.clientWidth - vpW) <= Math.max(40, vpW * 0.03)) return;
    if (fixTry >= 2) return;
    fixTry++; lastFix = now; apply(vpW + 8); requestAnimationFrame(() => setTimeout(() => apply(vpW), 60));
  };
  const rootEl = document.documentElement;
  let fzOn = false;
  const updateFz = (portrait: boolean) => {
    const cw = rootEl.clientWidth;
    const bad = !portrait && vpW > 0 && cw > 0 && cw < vpW * 0.92 && cw > 300;   // meta bị bỏ qua: layout hẹp hơn mong muốn
    if (bad) {
      const z = cw / vpW;
      const fw = Math.round(innerWidth / z), fh = Math.round(innerHeight / z), st = rootEl.style;
      st.setProperty("--fz", z.toFixed(4)); st.setProperty("--fw", fw + "px"); st.setProperty("--fh", fh + "px");
      // đơn vị vw / vh trong CSS đã được đổi thành var(--vw,1vw)… → khi bị zoom thì 1vw = 1% độ rộng LAYOUT (đã chia zoom), nếu không khung menu bị co lại còn ~57%
      st.setProperty("--vw", fw / 100 + "px"); st.setProperty("--vh", fh / 100 + "px"); st.setProperty("--dvh", fh / 100 + "px");
      st.setProperty("--vmin", Math.min(fw, fh) / 100 + "px"); st.setProperty("--vmax", Math.max(fw, fh) / 100 + "px");
    }
    if (bad !== fzOn) {
      fzOn = bad; rootEl.classList.toggle("fz", bad);
      if (!bad) for (const v of ["--vw", "--vh", "--dvh", "--vmin", "--vmax"]) rootEl.style.removeProperty(v);
    }
  };
  const refit = () => { vpW = 0; lastFix = 0; setTimeout(() => { vpW = 0; }, 350); setTimeout(() => { vpW = 0; }, 900); };   // sau khi đổi toàn màn hình / xoay: tính lại và áp meta lại vài lần
  for (const ev of ["fullscreenchange", "webkitfullscreenchange", "orientationchange", "resize"]) addEventListener(ev, refit);
  document.addEventListener("fullscreenchange", refit);

  rot.addEventListener("click", lockLand);
  let shown = false;
  const tick = () => {
    const portrait = innerHeight > innerWidth;
    fit(portrait);
    verify(); updateFz(portrait);
    if (isFull() !== fsState) { fsState = isFull(); fixTry = 0; }
    if (portrait && rotTxt.textContent !== (RT[locale.lang] ?? RT.en)) setRotText();   // IP đoán xong / đổi ngôn ngữ sau khi nạp trang → cập nhật chữ
    rot.style.display = portrait ? "flex" : "none";   // vào trang là bắt xoay ngang ngay (không chỉ khi vào ván)
    const show = G.phase === "play" && !G.mini && !portrait;
    if (show !== shown) { shown = show; tc.style.display = show ? "block" : "none"; if (!show) releases.forEach((f) => f()); }
    if (show) rig.locked = true;   // game chỉ cho ngắm / bắn khi "khóa chuột" — điện thoại coi như luôn khóa
    requestAnimationFrame(tick);
  };
  tick();
}
