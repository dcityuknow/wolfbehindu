import "./styles.css";
import { initAchievements } from "./profile/achievements";
import { swimTick } from "./events";
import * as THREE from "three";
import { G } from "./state";
import { torch, scene, render, renderer } from "./world/scene";
import "./world/map";
import { updateSanctuary } from "./world/sanctuary";
import { updateDoors } from "./world/nddoors";
const DW: [number, number, number, boolean][] = Array.from({ length: 64 }, () => [0, 0, 0, false]);
import { updateDebris } from "./world/debris";
import { updateNdBreak } from "./world/ndBreak";
import { updateFire } from "./world/fire";
import { navPump } from "./world/nav";
import { warmFx } from "./world/fx";
import { fpsTick } from "./ui/fpsMeter";
import { worldPaused } from "./ui/bgPause";
import { nextMenuView } from "./world/menuViews";
import { entities, bodies, me, collide, separate, deathHooks } from "./world/characters";
import { endBecauseKilled } from "./gameplay/gameover";
import { groundAt, CAMP_Y, swimmable, swimYAt, waterBed } from "./world/island";
import { updateWater } from "./world/water";
import { updateBlizzard } from "./world/blizzard";
import { onLanding, swimEdgeHint } from "./gameplay/fall";
import { canSee } from "./world/visibility";
import { bindInput, keys } from "./input";
import { updateBots } from "./gameplay/bots";
import { interact, doKill, refreshPrompt, shake } from "./gameplay/actions";
import { ejecting, updateCall, cancelCallByShot } from "./gameplay/meeting";
import { updatePortals, inPortal } from "./gameplay/portal";
import { startSolo } from "./gameplay/session";
import { initPvp, open as openPvp } from "./gameplay/pvp";
import { PLAYER_SPEED, LIGHT, NAMES, WATER } from "./config";
import { PV } from "./world/hitreact";
import { sfx } from "./audio";
import { initMusic } from "./music";
import { updateFootsteps } from "./world/footsteps";
import { UI } from "./story";
import { locale } from "./i18n";
import { updateAwakening, botDown } from "./gameplay/awakening";
import { AW, awakening } from "./gameplay/awakeState";
import { $, toast } from "./ui/dom";
import { rig, cycleView, bindMouse, updateCamera, MENU_CAM } from "./world/camera";
import { updateMap } from "./world/map";
import { updateTerrain } from "./world/terrain";
import { followSun } from "./world/scene";
import { ccStunned } from "./world/meleeCc";
import { updateMelee } from "./gameplay/meleeView";
import { animateCrew } from "./world/characters";
import { initIntro, initHowTo } from "./ui/intro";
import { hooks, initCombat, updateCombat, selectWeapon, cycleWeapon, startReload, throwGrenade } from "./gameplay/combat";
import { updateFx, swimFx } from "./world/fx";
import { updateWeaponHud } from "./ui/weaponHud";
import { updateMinimap } from "./ui/minimap";
import { W, MV, ROLL_T, ROLL_CD } from "./weaponState";
import { canvasEl } from "./world/scene";
import { lethal, friendlyKill } from "./gameplay/actions";
import { cineUpdate } from "./world/cine3d";
import { updateHostile } from "./gameplay/hostile";
import { CINE, BOMB } from "./world/cineState";
import { tribunalUpdate } from "./gameplay/tribunal";
import { preloadVoices } from "./meetVoice";
import { tickDeath } from "./ui/deathSeq";
import { updateAltitude } from "./world/altitude";
import { isBranded, sweeping } from "./gameplay/hostile";
import { netTick } from "./net/net";
import { pvpSelfKilled, startPvpMatch } from "./net/match";
import { NET, netDriven, isMaster } from "./net/state";
import { updateDayCycle } from "./world/daycycle";
import { updateBomb, playBombCollapse, playSealHold } from "./world/knightbomb";
import { updateHorses, rideStep, horseJump } from "./world/horses";
import { isRiding } from "./world/riders";
import "./mobile";

bindInput({ onWeapon: selectWeapon, onReload: startReload, onGrenade: throwGrenade, onInteract: interact, onKill: doKill, onView: cycleView, onJump: () => { const m = me(); if (G.phase === "play" && MV.riding) { horseJump(); return; } if (G.phase === "play" && !MV.riding && m.y <= groundAt(m.x, m.z) + 0.05 && m.seat < 0 && !ccStunned(G.slot) && !swimmable(m.x, m.z)) m.vy = 5.6; } });
initAchievements(); initIntro(startSolo, openPvp); initPvp(); initHowTo();
$("#bKill").onclick = doKill; $("#bView").onclick = cycleView; bindMouse(); initCombat(); warmFx();
deathHooks.selfKilled = () => (AW.mode !== "none" ? undefined : NET.on ? pvpSelfKilled() : endBecauseKilled()); hooks.botDown = botDown; hooks.lethal = lethal; hooks.friendlyKill = friendlyKill; hooks.callShot = cancelCallByShot; hooks.shake = (v) => { shake.v = Math.max(shake.v, v); };
canvasEl.addEventListener("wheel", (e) => { if (G.phase === "play" && rig.mode === "first") cycleWeapon(Math.sign(e.deltaY)); }, { passive: true });   // lăn chuột đổi súng (góc 1 / từ trên)

const TWIST_MAX = 1.35, TWIST_WALK = 1.0;   // rad: thân vặn tối đa so với chân khi đứng yên (~77°) · khi đi ngang/lùi (~57°)
function update(dt: number) {
  const m = me();
  if (G.phase !== "menu") { const mn = $("#menu"); if (mn.style.display !== "none") mn.style.display = "none"; }   // chốt chặn: đang trong ván thì màn chờ luôn ẩn
  { const dc = $("#disc"), want = G.phase === "menu" ? "" : "none"; if (dc.style.display !== want) dc.style.display = want; }   // dòng "not audited by Zama" chỉ hiện ở dashboard, vào ván thì ẩn
  if (G.phase !== "play") { MV.roll = 0; MV.swimming = false; MV.swimK = 0; MV.inWater = false; MV.depth = 0; MV.under = false; MV.air = 1; }
  if (G.phase === "play") {
    MV.rollCd = Math.max(0, MV.rollCd - dt);
    MV.inWater = swimmable(m.x, m.z) && m.y <= swimYAt(m.x, m.z) + 0.6;
    if (MV.inWater && !G.ghost && !G.mini && m.seat < 0) {   // LẶN: giữ Shift = chìm xuống · Space = trồi nhanh · thả ra = tự nổi lên (không sâu hơn đáy hồ/biển)
      const dive = keys.ShiftLeft || keys.ShiftRight, maxD = Math.max(0, swimYAt(m.x, m.z) - waterBed(m.x, m.z));
      MV.depth = Math.max(0, Math.min(maxD, MV.depth + (dive ? WATER.diveSpeed : keys.Space ? -WATER.upSpeed : -WATER.riseSpeed) * dt));
    } else MV.depth = 0;
    if (!G.mini && m.seat < 0 && m.stun <= 0 && !ccStunned(G.slot) && !inPortal(G.slot)) {
      const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0), r = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
      // di chuyển theo hướng camera: W = tiến về phía đang nhìn
      const vx = Math.sin(rig.yaw) * f - Math.cos(rig.yaw) * r, vz = Math.cos(rig.yaw) * f + Math.sin(rig.yaw) * r, l = Math.hypot(vx, vz);
      // LĂN (Shift): chỉ trên đất liền, đang chạm đất, không ở dưới nước; hồi ROLL_CD giây
      if ((keys.ShiftLeft || keys.ShiftRight) && !MV.riding && MV.roll <= 0 && MV.rollCd <= 0 && !G.ghost && !MV.inWater && m.y <= groundAt(m.x, m.z) + 0.05) {
        MV.dx = l ? vx / l : Math.sin(rig.yaw); MV.dz = l ? vz / l : Math.cos(rig.yaw);   // không bấm hướng nào thì lăn về phía đang nhìn
        MV.roll = ROLL_T; MV.rollCd = ROLL_CD; sfx.roll();
      }
      if (MV.roll > 0 && MV.inWater) MV.roll = 0;   // lăn xuống nước thì dừng
      if (MV.riding) rideStep(dt, vx, vz, l, rig.yaw);   // đang cưỡi ngựa: ngựa chạy nhanh dần tới x3 (world/horses.ts)
      else if (MV.roll > 0) {
        MV.roll = Math.max(0, MV.roll - dt);
        const sp = PLAYER_SPEED * (0.5 + 1.5 * (MV.roll / ROLL_T));   // lao ra nhanh, chậm dần
        m.x += MV.dx * sp * dt; m.z += MV.dz * sp * dt; m.rot = m.legRot = Math.atan2(MV.dx, MV.dz); m.legBack = false;
      } else {
        const sp = PLAYER_SPEED * PV.slow * (MV.inWater ? (MV.under ? WATER.diveMove : WATER.swimMove) : 1);   // bơi chậm hơn đi bộ, lặn còn chậm hơn
        if (l) { m.x += (vx / l) * sp * dt; m.z += (vz / l) * sp * dt; }
        // Thân (từ hông lên) luôn xoay theo chuột; khi bơi thì cả người hướng theo hướng bơi
        m.rot = MV.swimming && l ? Math.atan2(vx, vz) : rig.yaw;
        // CHÂN: đứng yên thì giữ nguyên hướng; chỉ khi di chuyển mới xoay về hướng đi (đi lùi thì giữ hướng thân, chân đạp ngược)
        const wr = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
        m.legRot ??= m.rot;
        if (l) {
          const mv = Math.atan2(vx, vz); let d = wr(mv - m.rot); m.legBack = Math.abs(d) > Math.PI / 2; if (m.legBack) d = wr(d + Math.PI);
          m.legRot += wr(m.rot + Math.max(-TWIST_WALK, Math.min(TWIST_WALK, d)) - m.legRot) * Math.min(1, dt * 12);
        } else {
          m.legBack = false;
          const over = wr(m.legRot - m.rot);   // thân vặn quá giới hạn → chân bước xoay theo cho tự nhiên
          if (Math.abs(over) > TWIST_MAX) m.legRot = m.rot + Math.sign(over) * TWIST_MAX;
        }
      }
    } else { MV.roll = 0; m.legRot = m.rot; m.legBack = false; }
    if (m.seat < 0 && !MV.riding && !inPortal(G.slot)) collide(m);
    {   // tốc độ ngang (đã làm mượt) → trạng thái BƠI: đang xuống nước VÀ đang di chuyển; đứng yên thì chỉ đạp nước (vẫn bắn được)
      const spd = dt > 0 ? Math.hypot(m.x - MV.lx, m.z - MV.lz) / dt : 0; MV.lx = m.x; MV.lz = m.z;
      MV.speed += ((spd > 40 ? 0 : spd) - MV.speed) * Math.min(1, dt * 12);
      if (!MV.inWater || G.ghost) MV.swimming = false; else if (MV.under) MV.swimming = true; else if (!MV.swimming) { if (MV.speed > 0.5) MV.swimming = true; } else if (MV.speed < 0.2) MV.swimming = false;
      MV.swimK += ((MV.swimming ? 1 : 0) - MV.swimK) * Math.min(1, dt * 6);
      if (MV.swimK > 0.02) MV.stk += dt * (4.2 + Math.min(MV.speed, 6) * 0.6);
    }
    swimTick(dt, MV.swimming && !G.ghost);
    swimFx(dt, m.x, m.z, m.rot, MV.inWater && !G.ghost, MV.swimming, MV.speed, MV.under);
    // PvP: updateHostile itself runs only on the master (it drives the bots)
    netTick(dt); if (!awakening()) updateBots(dt); updateCombat(dt); if (!awakening()) updateHostile(dt); navPump(2.5); separate(); updateFootsteps(dt);
    // Độ cao: người chơi có trọng lực + nhảy, tự bước lên bậc 1 khối; Bot bám theo mặt đất (trượt mượt qua từng bậc)
    for (const e of entities) {
      if (e.seat >= 0 || e.dead || e.out || netDriven(e.i) || (MV.riding && e.i === G.slot) || isRiding(e.i) || inPortal(e.i)) continue;   // người cưỡi ngựa: độ cao do horses.ts đặt
      const gy = groundAt(e.x, e.z);
      if (e.i === G.slot) {
        const wet = !G.ghost && swimmable(e.x, e.z) && m.y <= gy + 0.6;   // đang ở trong nước (hồ hoặc biển)
        if (wet) {   // chìm/nổi theo độ lặn, không rơi theo trọng lực; vừa lao xuống nước thì tính sát thương rơi + tiếng/bọt tóe (onLanding)
          if (m.vy < -1) onLanding(m.vy, e.x, e.z);
          m.vy = 0; m.y += (Math.max(gy - MV.depth, Math.min(gy, waterBed(e.x, e.z))) - m.y) * Math.min(1, dt * 14);
        } else if (m.y > gy + 0.001 || m.vy > 0) { m.vy -= 14 * dt; m.y += m.vy * dt; if (m.y <= gy) { onLanding(m.vy, m.x, m.z); m.y = gy; m.vy = 0; } }
        else { m.vy = 0; m.y += (gy - m.y) * Math.min(1, dt * 22); if (Math.abs(gy - m.y) < 0.01) m.y = gy; }
      } else if (e.y > gy + 0.001 || e.vy > 0) { e.vy -= 14 * dt; e.y += e.vy * dt; if (e.y <= gy) { e.y = gy; e.vy = 0; } }   // Bot đang nhảy / rơi: trọng lực như người chơi
      else { e.vy = 0; e.y += (gy - e.y) * Math.min(1, dt * 14); if (Math.abs(gy - e.y) < 0.01) e.y = gy; }
    }

    swimEdgeHint(m.x, m.z, tNow);
    updateAltitude(dt);   // gió rít theo độ cao + băng giá phủ lên quần áo khi đứng lâu trên cao

    // Fog of war: chỉ hiện thực thể/xác trong tầm nhìn
    for (const e of entities) if (e.i !== G.slot && !e.out) e.g.visible = G.ghost || canSee(e) || G.call?.caller === e.i || G.reporter === e.i;
    for (const b of bodies) if (b.own) b.g.visible = true;
    // Bot thấy xác -> tự báo cáo
    if (!G.reporting && !G.call && !sweeping() && (NET.on ? isMaster() : !isBranded())) for (const b of bodies) {
      if (b.own || !b.g.visible) continue;
      const bot = entities.find((e) => e.i !== G.slot && !e.dead && !e.out && Math.hypot(e.x - b.x, e.z - b.z) < 3);
      if (bot) { G.reporting = true; G.bodyKnown = true; sfx.siren(); toast(locale.lang === "vi" ? `💀 ${NAMES[bot.i]} phát hiện xác! Chỉ người chơi mới gọi được họp (mỗi người 1 lần).` : `💀 ${NAMES[bot.i]} found a body! Only a player can call a meeting (once each).`); break; }   // the bot runs to the campfire and sits down to call the meeting
    }
    updateCall(dt); refreshPrompt();
  }
  for (const e of entities) { // đồng bộ mesh theo dữ liệu
    if ((e.dead && e.i !== G.slot) || G.phase === "meet" || ejecting.cur?.e === e || e.stun > 0) continue;
    e.g.position.set(e.x, e.y, e.z); e.g.rotation.y = e.rot;
  }
  updateAwakening(dt);
  updatePortals(dt);
  const ej = ejecting.cur;
  if (ej) {
    ej.t += dt; const e = ej.e;
    e.g.position.set(e.x + ej.dx * ej.t * 5, e.y + ej.t * 2, e.z + ej.dz * ej.t * 5); e.g.rotation.y += dt * 12; e.g.scale.setScalar(Math.max(0.01, 1 - ej.t / 3));
    if (ej.t > 3) { e.g.scale.setScalar(1); ejecting.cur = null; ej.done(); }
  }
  shake.v = Math.max(0, shake.v - dt);
  tNow += dt; updateFx(dt); updateDebris(dt); updateNdBreak(dt); updateFire(dt); updateWeaponHud(); updateMinimap(dt); animateCrew(dt, tNow); tribunalUpdate(dt); updateMap(tNow, dt); updateSanctuary(tNow); { let n = 0; for (const e of entities) { if (e.dead || e.out) continue; const t = DW[n++]; t[0] = e.x; t[1] = e.z; t[2] = e.y; t[3] = e.i !== G.slot; } updateDoors(dt, DW, n); } updateTerrain(tNow, dt);
  cineUpdate(dt); tickDeath(dt);
  updateHorses(dt, tNow);   // 11 con ngựa hoang rải khắp đảo (world/horses.ts)
  updateCamera(dt, tNow, shake.v); updateMelee(dt, G.phase === "play" && !G.ghost); updateBomb(dt);   // updateBomb: cảnh vỡ vỏ tượng → lộ bom → nổ (tự đặt camera khi chạy)
  updateDayCycle(dt);   // giờ thật của người chơi (IP → múi giờ + vị trí): nắng/trăng/sao/màu trời/sương; nhường cho cảnh phim khi CINE.active
  if (!CINE.hero) followSun(m.x, m.y, m.z);   // cú máy bung dù tự đặt đèn mặt trời (backlight)
  torch.position.set(m.x, m.y + 3, m.z);
  if (BOMB.active) (scene.fog as THREE.FogExp2).density = BOMB.fog; else if (!CINE.active) (scene.fog as THREE.FogExp2).density = G.ghost ? LIGHT.fogGhost : LIGHT.fogPlay;
  updateWater(dt, tNow);      // lặn + nín thở + màn nước + âm thanh nước (sau camera và sau khi đặt sương)
  updateBlizzard(dt, tNow);   // gió thổi + tuyết bay trên đỉnh núi
}

/** TEST (Solo): mở console → testBomb() xem cảnh Commando THUA (vỡ vỏ → lộ bom → nổ) · testSeal() xem cảnh Commando THẮNG (phong ấn giữ vững). */
(window as any).testBomb = () => playBombCollapse(true); (window as any).testSeal = () => playSealHold();
initMusic(sweeping);   // nhạc nền theo cảnh (music.ts)
preloadVoices();   // giọng 11 lính (audio sprite) nạp nền ngay khi vào game
let tNow = 0;
let last = performance.now();
const BG_MIN = 6000, BG_MAX = 10000, BG_FADE = 1600, BG_ZOOM = 1.07;   // phông nền màn chờ = ẢNH TĨNH: cứ 6–10 giây (ngẫu nhiên) chụp lại thế giới 3D từ một góc khác (world/menuViews.ts)
// chuyển cảnh: ảnh cũ nằm đè lên (ovl) rồi MỜ DẦN trong BG_FADE ms để lộ ảnh mới bên dưới; ảnh mới đồng thời zoom-out chậm từ BG_ZOOM về 1 suốt thời gian hiển thị
let bgDue = 0, bgShown = false;   // bgDue: lúc đổi ảnh kế · bgShown: đã có ảnh
const cvMain = renderer.domElement, snap = document.createElement("canvas"), ovl = document.createElement("canvas");
ovl.style.cssText = "position:fixed;inset:0;width:calc(100 * var(--vw,1vw));height:calc(100 * var(--vh,1vh));pointer-events:none;display:none;opacity:0";
cvMain.after(ovl);
const copyTo = (dst: HTMLCanvasElement) => { dst.width = cvMain.width; dst.height = cvMain.height; dst.getContext("2d")!.drawImage(cvMain, 0, 0); };   // PHẢI gọi ngay sau render() trong cùng một tác vụ (WebGL không giữ bộ đệm)
function bgReset() { ovl.style.display = "none"; ovl.style.transition = "none"; ovl.style.opacity = "0"; cvMain.style.transition = "none"; cvMain.style.transform = ""; }
function bgShot(force?: number, fade = true) {
  const v = nextMenuView(force); MENU_CAM.v = v;
  if (fade && bgShown && snap.width) {   // đặt ảnh cũ đè lên ngay (chưa thấy gì thay đổi), rồi vẽ ảnh mới bên dưới
    ovl.width = snap.width; ovl.height = snap.height; ovl.getContext("2d")!.drawImage(snap, 0, 0);
    ovl.style.transition = "none"; ovl.style.opacity = "1"; ovl.style.display = "block";
  } else bgReset();
  update(0.05); render(); copyTo(snap); bgShown = true;
  if (ovl.style.display === "block") { void ovl.offsetWidth; ovl.style.transition = `opacity ${BG_FADE}ms ease-in-out`; ovl.style.opacity = "0"; }   // ảnh cũ mờ dần
  const hold = BG_MIN + Math.random() * (BG_MAX - BG_MIN);
  cvMain.style.transition = "none"; cvMain.style.transform = `scale(${BG_ZOOM})`; void cvMain.offsetWidth;   // ảnh mới: zoom-out chậm
  cvMain.style.transition = `transform ${hold + BG_FADE}ms cubic-bezier(.2,.6,.3,1)`; cvMain.style.transform = "scale(1)";
  bgDue = performance.now() + hold;
}
(window as any).__bgShot = (k: number) => { bgShot(k); bgDue = performance.now() + 3600e3; };   // THỬ góc ảnh nền: mở console → __bgShot(0..9)
addEventListener("resize", () => { bgShown = false; });   // đổi cỡ cửa sổ làm trống canvas → chụp lại ngay
let idle = false;   // đang ở màn chờ (không phải cảnh phim): phông nền là ảnh tĩnh, không vẽ liên tục
(function loop(now: number) {
  if (worldPaused()) { last = now; bgShown = false; bgReset(); fpsTick(now); requestAnimationFrame(loop); return; }   // chợ / tủ đồ phủ kín màn hình: bỏ hẳn update + vẽ thế giới 3D phía sau
  const wait = G.phase === "menu" && !CINE.active;
  if (wait !== idle) { idle = wait; bgShown = false; bgReset(); if (!wait) MENU_CAM.v = null; }
  if (idle) {   // màn chờ: không vẽ liên tục — chỉ chụp một ảnh tĩnh mỗi 6–10 giây
    if (!bgShown) bgShot(undefined, false); else if (now >= bgDue) bgShot();
    last = now; fpsTick(now); requestAnimationFrame(loop); return;
  }
  fpsTick(now, renderer.info.render);
  update(Math.min(0.05, (now - last) / 1e3)); last = now;
  render(); requestAnimationFrame(loop);
})(last);
// khung hình đầu đã vẽ + CSS đã nạp → mờ dần màn Loading
requestAnimationFrame(() => requestAnimationFrame(() => (window as any).bootLoad?.(false)));

/** TEST (offline, no wallet / chain): open two tabs with ?pvptest&relay=local&slot=0 and ?pvptest&relay=local&slot=1, then call __pvp() in each. */
if (/[?&]pvptest/.test(location.search)) {
  const q = new URLSearchParams(location.search);
  (window as any).__pvp = () => startPvpMatch({ roomId: 1n, slot: +(q.get("slot") ?? 0), humanCount: +(q.get("humans") ?? 2), offline: true, role: (q.get("role") === "1" ? 1 : 0) });
  (window as any).__G = G; (window as any).__ents = entities; (window as any).__NET = NET;
  void import("./gameplay/awakening").then((a) => { (window as any).__alarm = a.showAlarm; (window as any).__boss = a.startBoss; (window as any).__aw = AW; });
}
