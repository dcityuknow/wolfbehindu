import * as THREE from "three";
import { buildSoldier, mergeDef, nativeDef } from "../world/soldier";
import { attachGun } from "../world/guns";
import { buildParaPack } from "../world/parapack";
import { curlArm } from "../world/gunpose";
import { buildCabinInterior, type CabinInterior } from "../world/cabinInterior";
import { SEAT } from "../world/cinePath";
import { COLORS, SQUAD } from "../config";
import type { LookData } from "../profile/look";
import { BOT_GUNS, textSprite, stride, type Actor } from "./introStage";

/**
 * PvP waiting room as a transport cabin: one soldier per player who is really in the room (11 seats, two benches).
 * A newcomer walks down the aisle from the far door, turns and sits down. One renderer + canvas is kept and moved into whatever
 * placeholder the screen was just redrawn with, so the 6 s refresh never restarts the animation.
 */
export interface CabinSeat { slot: number; name: string; host: boolean; me: boolean; look: LookData }
const TAG_Y = 1.88, SEATS = 11, DOOR_Z = 6.2, PLANE_Y = 0;   // seats are exactly the cutscene's: SEAT[slot]
const seatX = (i: number) => SEAT[i].x, seatZ = (i: number) => SEAT[i].z;
const seatYaw = (i: number) => SEAT[i].yaw - Math.sign(SEAT[i].yaw) * 0.45;   // facing the aisle, turned a little to the camera so faces show

interface Rider { actor: Actor; mat: THREE.Material; lookKey: string; labelKey: string; label: THREE.Sprite | null; t: number; say?: { el: HTMLElement; until: number } }
const SAY_MS = 7000;
interface Cabin { cv: HTMLCanvasElement; r: THREE.WebGLRenderer; scene: THREE.Scene; cam: THREE.PerspectiveCamera; riders: Map<number, Rider>; pads: THREE.Group[]; inter: CabinInterior; raf: number; last: number; clock: number; room: string; w: number; h: number; bubbles: HTMLElement; hint: HTMLButtonElement }
let cab: Cabin | null = null, failed = false;

function build(): Cabin | null {
  const cv = document.createElement("canvas");
  let r: THREE.WebGLRenderer;
  try { r = new THREE.WebGLRenderer({ canvas: cv, antialias: true }); } catch { return null; }
  r.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 2.3, 0.1, 80);
  scene.background = new THREE.Color(0x6aa6e0);
  const inter = buildCabinInterior(); scene.add(inter.group);
  scene.add(new THREE.HemisphereLight(0xdfeeff, 0x3a3a2a, 1.35));
  const key = new THREE.DirectionalLight(0xfff0dd, 1.3); key.position.set(0.5, 3, 5); scene.add(key);
  for (const z of [3, -0.6, -4.2]) { const p = new THREE.PointLight(0xffe6bc, 6, 8, 1.8); p.position.set(0, 2.7, z); scene.add(p); }
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material, p: THREE.Object3D) => { const k = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); k.position.set(x, y, z); p.add(k); return k; };
  // free seats: a pulsing plate + "+"
  const pads = Array.from({ length: SEATS }, (_, i) => {
    const g = new THREE.Group();
    box(0.46, 0.03, 0.62, 0, 0.52, 0, new THREE.MeshBasicMaterial({ color: 0x8fa0ff, transparent: true, opacity: 0.35 }), g);
    const plus = textSprite((x, w, h) => { x.font = "700 52px system-ui"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "#b9c4ff"; x.fillText("+", w / 2, h / 2); }, 64, 64, 0.3, 0.3);
    plus.position.y = 0.95; plus.material.depthTest = true; g.add(plus);
    g.position.set(seatX(i), 0, seatZ(i)); scene.add(g); return g;
  });
  const bubbles = document.createElement("div"); bubbles.className = "pl-bubbles"; bubbles.setAttribute("aria-live", "polite");
  const hint = document.createElement("button"); hint.type = "button"; hint.className = "pl-chathint"; hint.textContent = "💬 Press Enter to chat";
  hint.onclick = (e) => { e.stopPropagation(); openChat(); };
  return { cv, r, scene, cam, riders: new Map(), pads, inter, raf: 0, last: 0, clock: 0, room: "", w: 0, h: 0, bubbles, hint };
}

/** Deep-orange name (plain, no shine) over a dark plate; HOST / YOU underneath. */
function nameTag(s: CabinSeat): THREE.Sprite {
  const sub = [s.host ? "HOST" : "", s.me ? "YOU" : ""].filter(Boolean).join(" · ");
  const sp = textSprite((x, w, h) => {
    let n = s.name; x.font = "900 32px system-ui"; while (n.length > 1 && x.measureText(n).width > w - 24) n = n.slice(0, -2) + "…";
    const nw = x.measureText(n).width, tw = Math.min(w, Math.max(nw, 90) + 28);
    x.textAlign = "center"; x.fillStyle = "rgba(5,8,28,.72)"; x.fillRect((w - tw) / 2, 2, tw, sub ? 68 : 42);
    x.lineWidth = 4; x.strokeStyle = "rgba(60,15,0,.9)"; x.strokeText(n, w / 2, 34);
    x.fillStyle = "#e85d04"; x.fillText(n, w / 2, 34);
    if (sub) { x.font = "800 20px system-ui"; x.fillStyle = "#ffd24d"; x.fillText(sub, w / 2, 61); }
  }, 256, 72, 0.96, 0.27);
  sp.position.y = TAG_Y + ((s.slot >> 1) % 2) * 0.14;
  return sp;
}

function makeRider(s: CabinSeat, lookKey: string, delay: number): Rider {
  const def = mergeDef(nativeDef(SQUAD[s.slot]), s.look), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  const sol = buildSoldier(def, mat, COLORS[s.slot]), gr = attachGun(sol.g, BOT_GUNS[s.slot], false, def.pack ? -0.30 : -0.16, s.look.guns);
  // as in the cutscene: guns slung on the hips (never in the hands) and a parachute pack on the back
  const HIP: Record<string, { p: [number, number, number]; s: number }> = { rifle: { p: [-0.4, 0.8, -0.1], s: 0.85 }, sniper: { p: [0.4, 0.78, -0.1], s: 0.72 } };
  for (const t of ["rifle", "sniper"] as const) { const sl = gr.slung[t]; if (!sl) continue; const h = HIP[t]; sl.position.set(...h.p); sl.scale.setScalar(h.s); sl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0.04).normalize()); }
  for (const t of Object.keys(gr.slung) as (keyof typeof gr.slung)[]) gr.slung[t]!.visible = true;
  gr.pivot.visible = false; gr.extra.visible = true;
  buildParaPack(sol.g);
  const root = new THREE.Group(); root.add(sol.g);
  return { actor: { i: s.slot, root, s: sol, gr, ph: 0 } as unknown as Actor, mat, lookKey, labelKey: "", label: null, t: -delay };
}
function drop(c: Cabin, i: number) {
  const r = c.riders.get(i); if (!r) return;
  r.say?.el.remove(); c.scene.remove(r.actor.root); r.mat.dispose(); (r.label?.material as THREE.SpriteMaterial | undefined)?.map?.dispose(); r.label?.material.dispose(); c.riders.delete(i);
}

const WALK = 3.0;   // m/s down the aisle
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Hands flat on the knees, palms down (the cutscene's resting pose, fingers straightened). */
function hands(a: Actor, th: number) {
  const s = a.s; s.armL.rotation.set(th, 0, 0.3); s.armR.rotation.set(th, 0, -0.3);
  s.armL.userData.elbow.rotation.x = s.armR.userData.elbow.rotation.x = -0.25 + 0.4 * th;
  curlArm(s.armL, 0.15, 0.1); curlArm(s.armR, 0.15, 0.1);
}
function legs(a: Actor, sitK: number, sw = 0) {
  const s = a.s; s.legL.rotation.x = -Math.PI / 2 * sitK + sw; s.legR.rotation.x = -Math.PI / 2 * sitK - sw;
  (s.legL.userData.knee as THREE.Object3D).rotation.x = (Math.PI / 2) * sitK + Math.max(0, sw) * 1.2; (s.legR.userData.knee as THREE.Object3D).rotation.x = (Math.PI / 2) * sitK + Math.max(0, -sw) * 1.2;
}
function pose(r: Rider, dt: number, clock: number) {
  const a = r.actor, i = a.i, z = seatZ(i), walkT = Math.max(0, DOOR_Z - 0.4 - z) / WALK;
  r.t += dt; a.root.visible = r.t >= 0; if (r.t < 0) return;
  const g = a.s.g;
  if (r.t < walkT) {   // walk up the aisle from the tail end
    const sw = Math.sin(r.t * 7 + i) * 0.6; legs(a, 0, sw); hands(a, -0.2 + sw * 0.5); g.position.y = 0;
    a.root.position.set(0, PLANE_Y, DOOR_Z - r.t * WALK); a.root.rotation.y = Math.PI; return;
  }
  const k = Math.min(1, (r.t - walkT) / 0.6), e = k * k * (3 - 2 * k), x0 = 0, yaw = seatYaw(i);
  legs(a, e); hands(a, -0.2 + -0.3 * e); g.position.y = -0.17 * e + (k < 1 ? 0 : Math.sin(clock * 2.1 + i * 1.7) * 0.006);
  a.root.position.set(x0 + (seatX(i) - x0) * e, PLANE_Y, z);
  a.root.rotation.y = Math.PI + wrap(yaw - Math.PI) * e + (k < 1 ? 0 : Math.sin(clock * 0.7 + i * 2.3) * 0.05);
}

function frame(now: number) {
  const c = cab!; c.raf = 0;
  if (!c.cv.isConnected || !c.cv.offsetParent) { closeChat(); return; }   // screen left: sleep until the next mount
  c.raf = requestAnimationFrame(frame);
  if (!document.hidden && now - c.last >= 31) draw(c, now);   // 30 fps is plenty for a waiting room
}
function draw(c: Cabin, now: number) {
  const dt = Math.min(0.1, Math.max(0, (now - c.last) / 1000)); c.last = now; c.clock += dt;
  const w = c.cv.clientWidth, h = c.cv.clientHeight; if (!w || !h) return;
  if (w !== c.w || h !== c.h) {
    c.w = w; c.h = h; c.r.setSize(w, h, false); c.cam.aspect = w / h;
    c.cam.fov = Math.max(60, (2 * Math.atan(0.9 / c.cam.aspect) * 180) / Math.PI);   // narrow screens: widen so both benches stay in view
    c.cam.updateProjectionMatrix();
  }
  for (const r of c.riders.values()) pose(r, dt, c.clock);
  c.pads.forEach((p, i) => { p.visible = !c.riders.has(i); const m = (p.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial; m.opacity = 0.22 + 0.2 * Math.sin(c.clock * 3 - i * 0.6); });
  const t = c.clock, I = c.inter;   // engine shake + the cutscene's master-shot framing (from the tail end, looking to the cockpit)
  I.spin.forEach((o, n) => { o.rotation[n ? "x" : "y"] += dt * (n ? 45 : 24); });
  c.cam.position.set(Math.sin(t * 0.55) * 0.12 + Math.sin(t * 31) * 0.003, 1.95 + Math.sin(t * 1.3) * 0.02 + Math.sin(t * 43) * 0.003, 6.5);
  c.cam.lookAt(0, 0.95, -6.5); c.cam.rotateZ(Math.sin(t * 0.8) * 0.008);
  const fl = 1 - 0.2 * Math.max(0, Math.sin(t * 23) * Math.sin(t * 7.3));   // flickering cabin lamps, as in the cutscene
  I.ceil.color.setHex(fl > 0.9 ? 0xfff4d8 : 0xb0a080); I.pool.opacity = 0.4 * fl; I.lamp.color.setHex(Math.sin(t * 5) > 0 ? 0xff2a2a : 0x401010);
  c.r.render(c.scene, c.cam);
  // nearest soldiers first; a bubble that would cover an already placed one is lifted above it, so 11 people can talk at once
  const placed: { l: number; r: number; t: number; b: number }[] = [];
  for (const r of [...c.riders.values()].sort((a, b) => b.actor.root.position.z - a.actor.root.position.z)) placeBubble(c, r, now, placed);
}
const _at = new THREE.Vector3();
/** Speech bubble = plain HTML over the canvas (sharp, same size near or far), pinned above the soldier's name tag. */
function placeBubble(c: Cabin, r: Rider, now: number, placed: { l: number; r: number; t: number; b: number }[]) {
  const say = r.say; if (!say) return;
  if (now > say.until) { say.el.remove(); r.say = undefined; return; }
  const p = r.actor.root.position; _at.set(p.x, TAG_Y + 0.2 + ((r.actor.i >> 1) % 2) * 0.14, p.z).project(c.cam);
  const half = say.el.offsetWidth / 2 + 6;
  say.el.style.visibility = r.actor.root.visible ? "" : "hidden";
  const x = Math.min(c.w - half, Math.max(half, ((_at.x + 1) / 2) * c.w)), hh = say.el.offsetHeight, ww = say.el.offsetWidth;
  let y = Math.max(hh + 4, ((1 - _at.y) / 2) * c.h);
  for (let again = true, n = 0; again && n < 14; n++) {
    again = false;
    for (const q of placed) if (x - ww / 2 < q.r && x + ww / 2 > q.l && y - hh < q.b && y > q.t) { y = q.t - 4; again = true; }
  }
  y = Math.max(hh + 2, y);
  placed.push({ l: x - ww / 2, r: x + ww / 2, t: y - hh, b: y });
  say.el.style.zIndex = String(1000 + Math.round(r.actor.root.position.z * 10));
  say.el.style.left = `${x}px`; say.el.style.top = `${y}px`;
}
/** Show `text` over the soldier in `slot`. false = no such soldier on screen. */
export function cabinSay(slot: number, text: string): boolean {
  const c = cab, r = c?.riders.get(slot); if (!c || !r) return false;
  r.say?.el.remove();
  const el = document.createElement("div"); el.className = "pl-bubble"; el.textContent = text;   // textContent: chat is untrusted
  c.bubbles.appendChild(el); r.say = { el, until: performance.now() + SAY_MS }; placeBubble(c, r, performance.now(), []);
  return true;
}

/* ── chat box: Enter opens it, Enter sends, Esc closes. Lives on <body> so that screen redraws do not steal the focus. ── */
let box: HTMLInputElement | null = null, send: (text: string) => void = () => {};
export function openChat() {
  if (box) { box.focus(); return; }
  box = document.createElement("input"); box.className = "pl-chatbox"; box.type = "text"; box.maxLength = 120; box.autocomplete = "off";
  box.placeholder = "Type a message, Enter to send, Esc to close"; box.setAttribute("aria-label", "Chat message");
  box.addEventListener("keydown", (e) => {
    e.stopPropagation();   // keep the game's own key handlers out while typing
    if (e.isComposing) return;   // Vietnamese / CJK input method still composing
    if (e.key === "Enter") { e.preventDefault(); const t = box!.value.trim(); closeChat(); if (t) send(t); }
    else if (e.key === "Escape") closeChat();
  });
  box.addEventListener("blur", () => { if (box && !box.value.trim()) closeChat(); });
  document.body.appendChild(box); box.focus();
}
export function closeChat() { const b = box; box = null; b?.remove(); }
addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || e.repeat || e.isComposing || !cab?.cv.isConnected || !cab.cv.offsetParent || document.querySelector("dialog[open]")) return;
  const t = e.target as HTMLElement;
  if (/^(INPUT|TEXTAREA|SELECT|A)$/.test(t.tagName) && !(t as HTMLInputElement).readOnly) return;
  e.preventDefault(); openChat();   // also stops Enter from "clicking" whatever button still has the focus
});

/** Put the cabin into `host` and bring it in line with who is in the room. false = no WebGL (caller shows the plain list). */
export function mountCabin(host: HTMLElement, room: string, seats: CabinSeat[], onSend: (text: string) => void): boolean {
  send = onSend;
  if (failed) return false;
  if (!cab) { cab = build(); if (!cab) { failed = true; return false; } }
  const c = cab;
  if (c.room !== room) { for (const i of [...c.riders.keys()]) drop(c, i); c.room = room; closeChat(); }
  host.append(c.cv, c.bubbles, c.hint);
  for (const i of [...c.riders.keys()]) if (!seats.some((s) => s.slot === i)) drop(c, i);
  let n = 0;
  for (const s of seats) {
    const lookKey = JSON.stringify(s.look); let r = c.riders.get(s.slot);
    if (!r || r.lookKey !== lookKey) {   // new player, or their outfit just arrived (then no second walk-in)
      const t = r?.t, say = r?.say; if (r) r.say = undefined; drop(c, s.slot); r = makeRider(s, lookKey, n++ * 0.35); if (t !== undefined) r.t = t;
      if (say) { r.say = say; c.bubbles.appendChild(say.el); }
      c.riders.set(s.slot, r); c.scene.add(r.actor.root);
    }
    const labelKey = `${s.name}|${s.host}|${s.me}`;
    if (r.labelKey !== labelKey) { if (r.label) r.actor.root.remove(r.label); const nt = nameTag(s); r.label = nt; r.actor.root.add(r.label); r.labelKey = labelKey; }
  }
  if (!c.raf) { c.last = performance.now(); c.raf = requestAnimationFrame(frame); }
  draw(c, performance.now());   // paint at once: no blank flash when the screen is redrawn
  return true;
}
/** Called when (re)entering a room: everybody walks in again. */
export function resetCabin() { if (cab) cab.room = ""; }
