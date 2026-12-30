/**
 * Lỗ đen mini khi gọi họp: người ở xa lửa trại (> CALL_PORTAL_DIST) bị hút vào lỗ đen rồi hiện ra ngay ghế quanh lửa. Người ở gần vẫn chạy về như thường.
 * PvP: mỗi máy chỉ DỊCH CHUYỂN người mình điều khiển (bản thân + bot nếu là master), vị trí đồng bộ qua mạng; người máy khác chỉ vẽ hiệu ứng.
 */
import * as THREE from "three";
import { entities, me, collide } from "../world/characters";
import { camera } from "../world/scene";
import { groundAt, walkable } from "../world/island";
import { isHuman, NET } from "../net/state";
import { netSend } from "../net/net";
import { isBranded } from "./hostile";
import { toast } from "../ui/dom";
import { locale } from "../i18n";
import { makeVortex, type Vortex } from "../world/warpFx";
import { nearestFreeSeat, sit } from "./seats";
import { netDriven } from "../net/state";
import { leaveHorse } from "../world/horses";
import { botHorseLost } from "./botHorse";
import { botBombCancel } from "./botBomb";
import { sfx } from "../audio";
import { G } from "../state";
import type { Entity } from "../types";

const OPEN = 0.5, SUCK = 1.4, OUT = 2.2, END = 2.7;   // mốc thời gian (s)
const PULL = 5;          // còn từng này giây đếm ngược mà chưa ngồi → cổng tự hút, đứng đâu cũng vậy
const ENTER = 1.1;       // bước vào cách tâm cổng chừng này (m) là chui qua
interface Warp { e: Entity; t: number; from: THREE.Vector3; hole: THREE.Vector3; fx: Vortex; moved: boolean }
const warps = new Map<number, Warp>();
export const inPortal = (i: number) => warps.has(i);
/** Còn ai chưa hiện ra xong không (cuộc họp đợi hiệu ứng chạy hết). */
export const portalBusy = () => [...warps.values()].some((w) => w.t < OUT);

/* ───── cổng của người chơi: mở trước mặt khi có lệnh họp, tự bước vào thì mới dịch chuyển ───── */
let gate: { fx: Vortex; t: number } | null = null;
function closeGate() { gate?.fx.dispose(); gate = null; }
/** Chỗ trống trước mặt (theo hướng camera), ngang tầm người chơi, không kẹt tường / nước. */
function gateSpot(e: Entity) {
  const d = camera.getWorldDirection(new THREE.Vector3()), yaw = Math.atan2(d.x, d.z);
  for (const turn of [0, 0.6, -0.6, 1.2, -1.2, 2.2, -2.2, Math.PI]) for (const r of [5, 4, 3]) {
    const x = e.x + Math.sin(yaw + turn) * r, z = e.z + Math.cos(yaw + turn) * r, y = groundAt(x, z);
    if (!walkable(x, z) || Math.abs(y - e.y) > 1.5) continue;
    const probe = { ...e, x, z, y, px: NaN, pz: NaN }; collide(probe);
    if (Math.hypot(probe.x - x, probe.z - z) < 0.1) return { at: new THREE.Vector3(x, y + 1.5, z), yaw: yaw + turn };
  }
  return null;
}
function openGate() {
  const e = me(), s = gateSpot(e); if (!s) return;   // không có chỗ đặt: hết giờ cổng vẫn hút
  closeGate();
  const fx = makeVortex(s.at); fx.g.rotation.y = s.yaw; fx.set(0, 0);
  gate = { fx, t: 0 };
  sfx.warp(1);
  toast(locale.lang === "vi" ? "🌀 Cổng đã mở: chui vào để về lửa trại" : "🌀 Portal open: walk in to reach the campfire");
}
function updateGate(dt: number) {
  const c = G.call, e = me();
  if (!c || e.seat >= 0 || e.dead || e.out || G.ghost || isBranded()) return closeGate();
  if (warps.has(e.i)) return;
  if (c.t <= PULL) { closeGate(); warp(e); return; }   // sắp hết giờ: hút, bất kể đang ở đâu
  if (!gate) return;
  gate.t += dt; gate.fx.set(Math.min(1, gate.t / OPEN), gate.t);
  const p = gate.fx.g.position;
  if (gate.t > OPEN && Math.hypot(e.x - p.x, e.z - p.z) < ENTER && Math.abs(e.y + 1.5 - p.y) < 2) {
    const fx = gate.fx; gate = null; warp(e, 0, fx);   // tự chui vào chính cổng này
  }
}

export function warp(e: Entity, delay = 0, entry?: Vortex) {
  if (warps.has(e.i) || e.seat >= 0 || e.dead || e.out) { entry?.dispose(); return; }
  const from = new THREE.Vector3(e.x, e.y, e.z);
  const hole = entry ? entry.g.position.clone() : from.clone().add(new THREE.Vector3(-Math.sin(e.rot) * 1.3, 1.5, -Math.cos(e.rot) * 1.3));   // mở ra sau lưng
  const fx = entry ?? makeVortex(hole);
  if (!entry) { fx.g.visible = false; fx.g.rotation.y = e.rot; }
  if (!netDriven(e.i)) {
    if (e.i === G.slot) leaveHorse(); else { botHorseLost(e); botBombCancel(e.i); }
    from.set(e.x, e.y, e.z);
  }
  warps.set(e.i, { e, t: entry ? OPEN : -delay, from, hole, fx, moved: false });   // cổng mở sẵn thì hút luôn
}

/** Cổng ra đứng ngay sau lưng người vừa tới (đáy sát đất). */
const behind = (e: Entity) => new THREE.Vector3(e.x - Math.sin(e.rot) * 0.9, e.y + 1.5, e.z - Math.cos(e.rot) * 0.9);

function end(w: Warp) { w.e.g.scale.setScalar(1); w.fx.dispose(); warps.delete(w.e.i); }
export function cancelPortals() { closeGate(); for (const w of [...warps.values()]) end(w); }

export function updatePortals(dt: number) {
  if (G.phase !== "play") return cancelPortals();
  updateGate(dt);
  for (const w of [...warps.values()]) {
    const e = w.e, mine = !netDriven(e.i);
    if (e.dead || e.out) { end(w); continue; }
    const before = w.t; w.t += dt;
    if (w.t < 0) continue;
    if (before <= 0) { w.fx.g.visible = true; sfx.warp(e.i === G.slot ? 1 : 0.35); }
    let k = 1;   // cỡ người
    if (w.t < SUCK) {
      const u = Math.max(0, (w.t - OPEN) / (SUCK - OPEN)), pull = u * u;
      k = 1 - 0.95 * pull;
      if (mine) {   // bị kéo xoắn ốc vào tâm lỗ đen
        const swirl = Math.sin(u * Math.PI) * 0.6;
        e.x = w.from.x + (w.hole.x - w.from.x) * pull + Math.cos(u * 14) * swirl;
        e.z = w.from.z + (w.hole.z - w.from.z) * pull + Math.sin(u * 14) * swirl;
        e.y = w.from.y + (w.hole.y - 0.9 - w.from.y) * pull; e.rot += dt * 14 * u; e.vy = 0; e.px = NaN;
      }
      w.fx.set(Math.min(1, w.t / OPEN), w.t);
    } else {
      if (!w.moved) {
        w.moved = true; w.fx.dispose();
        if (mine) { const s = nearestFreeSeat(w.from.x, w.from.z); if (s >= 0) sit(e, s); }
        w.fx = makeVortex(behind(e)); w.fx.g.rotation.y = e.rot;
        sfx.warp(e.i === G.slot ? 1 : 0.35);
      }
      if (!mine) { w.fx.g.position.copy(behind(e)); w.fx.g.rotation.y = e.rot; }
      k = Math.min(1, (w.t - SUCK) / (OUT - SUCK));
      w.fx.set(w.t < OUT ? 1 : Math.max(0, (END - w.t) / (END - OUT)), w.t);
    }
    e.g.position.set(e.x, e.y, e.z); e.g.rotation.y = e.rot; e.g.scale.setScalar(Math.max(0.05, k));
    if (w.t >= END) end(w);
  }
}

/** Gọi khi có người triệu tập họp: người chơi được mở một cổng để tự chui vào; Bot ở xa hơn `dist` mét thì bị hút về.
 *  PvP: người chơi khác tự lo cổng trên máy của họ. */
export function warpFar(dist: number, skip: (e: Entity) => boolean) {
  let n = 0;
  for (const e of entities) {
    if (skip(e)) continue;
    if (e.i === G.slot) openGate();
    else if (!(NET.on && isHuman(e.i)) && Math.hypot(e.x, e.z) > dist) warp(e, 0.5 + (n++ % 4) * 0.12);
  }
}
