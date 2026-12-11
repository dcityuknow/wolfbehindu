import * as THREE from "three";
import { t } from "../i18n";
import {
  C, seg, sm, lerp, clamp01, glowTex, M, mesh, rbox, upd, stage, blob, pool, beam, halo, flare, label, badge, cardTex, setOp,
  lock3d, packet, envelope, crown, coin, link, gear, keyProp, chainBlock, monitor, dice, vault, machine, glassBox, fox, pen, eyeball,
  actor, handPos, makeOverlay, prewarmActors, type Actor,
} from "./techKit";

/**
 * "Technology knowledge" — 6 cảnh 3D điện ảnh (một renderer duy nhất, vẽ vào từng khung .tk-3d bằng scissor).
 * Nhân vật = LÍNH THẬT của game (buildSoldier + súng + đồng phục đúng quốc gia; "bạn" mặc đúng bộ đang trang bị) — xem techKit.ts.
 * Gói dữ liệu xanh = dữ liệu thường · khối tím nhấp nháy = ciphertext. Mọi chữ lấy từ i18n "tk.*".
 */
interface S { scene: THREE.Scene; update(T: number): void; halfW: number; halfH: number; look: [number, number, number]; elev?: number; sway?: number }
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Đặt lính vào cảnh: vị trí + hướng nhìn (yaw) + bóng tiếp đất. */
function place(scene: THREE.Scene, a: Actor, x: number, z = 0, yaw = 0, shadow = 1.3) {
  a.root.position.set(x, 0, z); a.root.rotation.y = yaw; scene.add(a.root);
  const b = blob(shadow); b.position.set(x, 0.012, z); scene.add(b); return a;
}
/** Bệ tròn phát sáng dưới một vật. */
function plinth(color: number, r = 0.9, h = 0.22) {
  const g = new THREE.Group(); g.add(mesh(new THREE.CylinderGeometry(r, r * 1.08, h, 40), M.metal(0x10163a, 0.25, 0.9), 0, h / 2, 0), mesh(new THREE.TorusGeometry(r * 0.98, 0.018, 8, 64), M.add(color, 0.95), 0, h + 0.003, 0).rotateX(Math.PI / 2), pool(color, r * 3.4, 0.45)); return g;
}

/* ───────── 0 · đường ống mã hoá ───────── */
function sceneIntro(r: THREE.WebGLRenderer): S {
  const scene = new THREE.Scene(), xs = [-5.4, -2.7, 0, 2.7, 5.4]; stage(scene, r, { a: C.blue, b: C.purple, focus: [0, 0] });
  const me = place(scene, actor(0, { me: true }), xs[0], 0.2, 0.5);
  // ③ khoá mã hoá (cột kim loại tím)
  const encM = new THREE.Group(); encM.add(plinth(C.purple), mesh(rbox(1.15, 1.45, 0.95, 0.1), M.metal(0x161a3e, 0.25, 0.9), 0, 1.0, 0));
  for (let i = 0; i < 4; i++) encM.add(mesh(new THREE.BoxGeometry(0.8, 0.045, 0.03), M.neon(C.purple, 2.4), 0, 0.55 + i * 0.28, 0.49));
  const el = lock3d(); el.position.set(0, 2.15, 0); encM.add(el); encM.position.x = xs[1]; scene.add(encM);
  // chuỗi khối
  const chain = new THREE.Group(); const cbs = [0, 1, 2].map((i) => { const b = chainBlock(C.blue); b.position.y = 0.5 + i * 0.62; b.rotation.y = i * 0.22; chain.add(b); return b; });
  chain.add(plinth(C.blue, 1.0)); chain.position.x = xs[2]; scene.add(chain);
  // bánh răng tính toán
  const gr = gear(); gr.position.set(xs[3], 1.45, 0); scene.add(gr); const gp = plinth(C.gold, 0.8); gp.position.set(xs[3], 0, 0); scene.add(gp);
  scene.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.3, 10), M.metal(0x2a3068, 0.3, 0.9), xs[3], 0.8, 0));
  // giải mã
  const dec = new THREE.Group(); dec.add(plinth(C.green)); const dl = lock3d(C.green); dl.position.y = 2.0; dec.add(dl);
  const key = keyProp(); key.position.set(0, 1.1, 0.5); key.scale.setScalar(0.9); dec.add(key); dec.position.x = xs[4]; scene.add(dec);
  // băng chuyền neon với vạch chạy
  const bt = document.createElement("canvas"); bt.width = 128; bt.height = 32; { const g = bt.getContext("2d")!; g.strokeStyle = "#8ab4ff"; g.lineWidth = 5; g.beginPath(); g.moveTo(34, 5); g.lineTo(78, 16); g.lineTo(34, 27); g.stroke(); }
  const btx = new THREE.CanvasTexture(bt); btx.wrapS = THREE.RepeatWrapping; btx.repeat.set(26, 1); btx.colorSpace = THREE.SRGBColorSpace;
  const belt = mesh(new THREE.PlaneGeometry(13, 0.5), new THREE.MeshBasicMaterial({ map: btx, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }), 0, 0.03, 0.3); belt.rotation.x = -Math.PI / 2; belt.renderOrder = 4; scene.add(belt);
  scene.add(mesh(new THREE.PlaneGeometry(13.2, 0.06), M.add(C.blue, 0.5), 0, 0.028, 0.0).rotateX(-Math.PI / 2), mesh(new THREE.PlaneGeometry(13.2, 0.06), M.add(C.blue, 0.5), 0, 0.028, 0.6).rotateX(-Math.PI / 2));
  const names = ["tk.p.1", "tk.p.2", "tk.p.3", "tk.p.4", "tk.p.5"], acc = [C.blue, C.purple, C.purple, C.gold, C.green];
  names.forEach((k, i) => { const l = label(t(k), { color: i === 2 || i === 3 ? "#d0b0ff" : "#eaf0ff", sub: t(k + "s"), w: 2.05, size: 50, accent: acc[i] }); l.position.set(xs[i], 3.5, 0.3); scene.add(l); });
  const pk = packet(), flash = halo(0xffffff, 2.6, 0); scene.add(pk, flash);
  return { scene, halfW: 7.5, halfH: 2.7, look: [0, 1.7, 0], sway: 0.6,
    update(T) {
      const P = 10, c = T % P, p = sm(clamp01(c / 8)), x = lerp(xs[0] + 0.8, xs[4] - 0.2, p);
      pk.position.set(x, 0.62 + Math.abs(Math.sin(c * 3)) * 0.16 + (x > xs[2] - 0.6 && x < xs[3] ? 0.55 : 0), 0.3); pk.tick(T);
      const enc = x > xs[1] && x < xs[4] - 0.25; pk.set(enc); pk.scale.setScalar(c > 8 ? 1 - seg(c, 8, 9) * 0.5 : 1); pk.visible = c < 9;
      const nd = xs.findIndex((n) => Math.abs(x - n) < 0.22 && c < 9 && c > 0.2); flash.visible = nd >= 0; if (nd >= 0) { flash.position.set(xs[nd], 1.2, 0.5); flash.material.opacity = 0.55 * (1 - Math.abs(x - xs[nd]) / 0.22); }
      el.open(x > xs[1] - 1.2 && x < xs[1] + 0.2 ? 1 : 0); dl.open(x > xs[4] - 1.5 ? 1 : 0);
      gr.rotation.z = T * (x > xs[3] - 1 && x < xs[3] + 1 ? 4 : 0.8);
      cbs.forEach((b, i) => { b.position.y = 0.5 + i * 0.62 + Math.sin(T * 2 + i) * 0.04; });
      key.rotation.y = T * 1.5; btx.offset.x = -T * 0.5; me.breathe(T);
    } };
}

/* ───────── 1 · ví ───────── */
function sceneWallets(r: THREE.WebGLRenderer): S {
  const scene = new THREE.Scene(), xs = [-6.2, -2.1, 2.1, 6.2]; stage(scene, r, { a: C.orange, b: C.gold, focus: [0, 0] });
  const me = place(scene, actor(0, { me: true }), xs[0] - 0.9, 0.5, 0.35); const mon = monitor(); mon.position.set(xs[0] + 0.7, 0, -0.3); mon.rotation.y = -0.25; scene.add(mon);
  const mm = fox(); mm.position.x = xs[1]; scene.add(mm, (() => { const p = pool(C.orange, 3.6, 0.4); p.position.x = xs[1]; return p; })());
  const gw = new THREE.Group(); const kg = keyProp(); kg.position.set(0, 1.35, 0); kg.scale.setScalar(1.15); gw.add(kg, plinth(C.gold, 0.95)); gw.position.x = xs[2]; scene.add(gw);
  const ch = new THREE.Group(); const cbs = [0, 1, 2].map((i) => { const b = chainBlock(0x2ee6c0, 1.3, 0.5, 1.1); b.position.y = 0.55 + i * 0.66; ch.add(b); return b; }); ch.add(plinth(0x2ee6c0, 1.1)); ch.position.x = xs[3]; scene.add(ch);
  const keys = ["w.you", "w.mm", "w.gw", "w.ch"], subs = ["tk.w.you2", "tk.w.mm2", "tk.w.gw2", "tk.w.ch2"], acc = [C.blue, C.orange, C.gold, 0x2ee6c0];
  keys.forEach((k, i) => { const l = label(t("tk." + k), { sub: t(subs[i]), w: 2.5, size: 52, accent: acc[i] }); l.position.set(xs[i], 3.75, 0); scene.add(l); });
  const y0 = 1.25, pulses: THREE.Sprite[] = [];
  for (let i = 0; i < 3; i++) { scene.add(link(V(xs[i] + 1.1, y0, 0), V(xs[i + 1] - 1.1, y0, 0), 0x6a8cff)); const p = halo(0xaec6ff, 0.6, 0.95); scene.add(p); pulses.push(p); }
  const L = [label(t("tk.w.l1"), { color: "#8bf0c4", w: 2.5, accent: C.green }), label(t("tk.w.l2"), { color: "#ffcf5a", w: 2.5, accent: C.gold }), label(t("tk.w.l3"), { color: "#d0b0ff", w: 2.7, accent: C.purple })];
  L.forEach((l, i) => { l.position.set((xs[i] + xs[i + 1]) / 2, 2.35, 0.6); scene.add(l); });
  const pn = pen(), eth = coin(), bursts = Array.from({ length: 6 }, () => { const p = packet(); p.set(true); scene.add(p); return p; });
  scene.add(pn, eth);
  return { scene, halfW: 8.5, halfH: 2.8, look: [0, 1.9, 0], sway: 0.6,
    update(T) {
      const P = 9.5, c = T % P, a = seg(c, 0.3, 2.6), b = seg(c, 3, 5.4), d = c > 5.8 && c < 9;
      pn.visible = a > 0 && a < 1; pn.position.set(lerp(xs[0] + 0.9, xs[1] - 0.9, sm(a)), 2.0 + Math.sin(a * Math.PI) * 0.45, 0.3);
      eth.visible = b > 0 && b < 1; eth.position.set(lerp(xs[1] + 1, xs[2] - 1, sm(b)), y0 + 0.25, 0.3); eth.rotation.y = T * 6;
      bursts.forEach((p, i) => { const k = (T * 0.9 + i / bursts.length) % 1; p.visible = d; p.position.set(lerp(xs[2] + 1.1, xs[3] - 1.1, k), y0 + 0.25, 0.3); p.scale.setScalar(0.75); p.tick(T + i); });
      pulses.forEach((p, i) => { const k = (T * 0.45 + i * 0.33) % 1; p.position.set(lerp(xs[i] + 1.1, xs[i + 1] - 1.1, k), y0, 0.05); (p.material as THREE.SpriteMaterial).opacity = 0.9 * Math.sin(Math.PI * k); });
      setOp(L[0], c > 0.2 && c < 3 ? 1 : 0.28); setOp(L[1], c > 2.9 && c < 5.6 ? 1 : 0.28); setOp(L[2], d ? 1 : 0.28);
      mm.head.rotation.y = Math.sin(T * 0.8) * 0.5; kg.rotation.y = T * 1.2; cbs.forEach((bk, i) => { bk.position.y = 0.55 + i * 0.66 + Math.sin(T * 2 + i) * 0.04; }); me.breathe(T);
    } };
}

/* ───────── 2 · vai trò ───────── */
function sceneRoles(r: THREE.WebGLRenderer): S {
  const scene = new THREE.Scene(), xs = [-5, -3, -1, 1, 3, 5], ME = 2; stage(scene, r, { a: C.green, b: C.purple, focus: [0, 0] });
  const sol = xs.map((x, i) => place(scene, actor(i === ME ? 0 : i < ME ? i + 1 : i, { me: i === ME }), x, 0, (i - 2.5) * -0.07, 1.1));
  const dc = dice(); scene.add(dc);
  const backTex = cardTex(77, "#0b3a2a", "#8bf0c4", "#4be0a0", "🕵️");
  const cards = xs.map((_, i) => {
    const g = new THREE.Group(), geo = new THREE.PlaneGeometry(0.9, 1.26), f = mesh(geo, new THREE.MeshBasicMaterial({ map: cardTex(i + 3), toneMapped: false })), b = mesh(geo, new THREE.MeshBasicMaterial({ map: i === ME ? backTex : cardTex(i + 9), toneMapped: false })); b.rotation.y = Math.PI;
    g.add(f, b, mesh(new THREE.PlaneGeometry(1.15, 1.5), new THREE.MeshBasicMaterial({ map: glowTex(), color: i === ME ? C.green : C.purple, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }), 0, 0, -0.01)); scene.add(g); return g;
  });
  const bm = beam(C.gold, 0.32, 2.4, 0.5); scene.add(bm); const kp = keyProp(); kp.scale.setScalar(0.7); scene.add(kp);
  const obs = label(t("tk.r.obs"), { color: "#d0b0ff", w: 2.5, size: 42, sub: "0x" + "9f3a7c1e5b02d84a", accent: C.purple }); obs.position.set(3.4, 4.45, 0); scene.add(obs);
  const me = label(t("tk.r.me"), { color: "#8bf0c4", w: 2.5, size: 46, sub: t("tk.r.spy"), subColor: "#8bf0c4", accent: C.green }); me.position.set(xs[ME] - 0.6, 4.45, 0); scene.add(me);
  const stepL = [1, 2, 3, 4].map((n) => { const l = label(t(`tk.r.s${n}`), { w: 3.2, size: 46, color: n === 4 ? "#8bf0c4" : "#cfd8ff", accent: n === 4 ? C.green : C.blue }); l.position.set(0, 5.55, 0); scene.add(l); return l; });
  return { scene, halfW: 6.0, halfH: 3.35, look: [0, 3.0, 0], elev: 0.2, sway: 0.4,
    update(T) {
      const P = 10, c = T % P, tumble = c < 2.2, out = seg(c, 2.2, 3.4), keyP = seg(c, 3.6, 4.8), flip = sm(seg(c, 5, 6)), fade = seg(c, 9, 9.9);
      dc.visible = c < 3.2; dc.position.set(0, 3.4 + Math.abs(Math.sin(c * 4)) * (tumble ? 0.55 : 0.1), 0.5); dc.rotation.set(T * 5, T * 6, T * 3); dc.scale.setScalar(c > 2.2 ? 1 - seg(c, 2.2, 3.2) : 1);
      cards.forEach((g, i) => { const k = sm(out) * (1 - fade); g.visible = k > 0.01; g.scale.setScalar(Math.max(0.01, k)); g.position.set(lerp(0, xs[i], sm(out)), lerp(3.4, 2.95, sm(out)) + Math.sin(T * 2 + i) * 0.05, 0.3); g.rotation.y = i === ME ? Math.PI * flip : Math.sin(T * 0.9 + i) * 0.12; });
      const showKey = keyP > 0 && keyP < 1 && flip < 0.1; kp.visible = showKey; kp.position.set(xs[ME], lerp(0.6, 2.4, sm(keyP)), 0.8); kp.rotation.y = T * 3; bm.visible = showKey; bm.position.set(xs[ME], 0, 0.35);
      setOp(me, flip > 0.5 ? 1 : 0); setOp(obs, out > 0.8 && fade < 0.5 ? 1 : 0);
      stepL.forEach((l, i) => setOp(l, [c < 2.2, c >= 2.2 && c < 3.6, c >= 3.6 && c < 5, c >= 5 && c < 9][i] ? 1 : 0));
      sol.forEach((s, i) => { s.breathe(T, i * 0.9); if (i === ME) { const k = flip > 0.5 ? 1 : 0; s.cheer(k * (0.55 + 0.45 * Math.abs(Math.sin(T * 5)))); if (!k) s.ready(); s.lift(k * Math.abs(Math.sin(T * 5)) * 0.14); } });
    } };
}

/* ───────── 3 · bỏ phiếu ───────── */
function sceneVoting(r: THREE.WebGLRenderer): S {
  const scene = new THREE.Scene(), xs = [-4.4, -2.2, 0, 2.2, 4.4], zs = [0.4, 1.3, 1.8, 1.3, 0.4], BOXZ = -2.5, KICK = 3; stage(scene, r, { a: C.purple, b: C.red, focus: [0, -1] });
  const sol = xs.map((x, i) => { const a = place(scene, actor(i + 1), x, zs[i], Math.atan2(-x * 0.5, 4) * 1.0, 1.1); a.slung(); return a; });
  const bx = new THREE.Group(), gb = glassBox(3.4, 1.9, 1.8); gb.position.y = 0.2; bx.add(plinth(C.purple, 1.9, 0.2));
  const bars = [0, 1, 2, 3].map((i) => { const b = mesh(rbox(0.46, 1, 0.46, 0.07), M.neon(C.purple, 0.9), -1.05 + i * 0.7, 0.3, 0); bx.add(b); return b; });
  const lk = lock3d(C.purple); lk.position.set(0, 2.7, 0.9); bx.add(gb, lk, halo(C.purple, 5.5, 0.28)); bx.position.set(0, 0, BOXZ); scene.add(bx);
  const envs = xs.map(() => { const e = envelope(); scene.add(e); return e; });
  const boxL = label(t("tk.v.box"), { color: "#d0b0ff", w: 3.0, size: 44, sub: t("tk.v.hidb"), subColor: "#b99cf5", accent: C.purple }); boxL.position.set(-2.6, 4.2, BOXZ); scene.add(boxL);
  const verdict = label(t("tk.v.pubb"), { color: "#8bf0c4", w: 3.4, size: 46, sub: t("tk.v.pub"), subColor: "#8bf0c4", accent: C.green }); verdict.position.set(2.9, 4.35, 0); scene.add(verdict);
  const rb = beam(C.red, 0.55, 6.5, 0.45); rb.position.set(xs[KICK], 0, zs[KICK]); scene.add(rb); const rp = pool(C.red, 4, 0.7); rp.position.set(xs[KICK], 0.025, zs[KICK]); scene.add(rp);
  const start: THREE.Vector3[] = xs.map(() => new THREE.Vector3());
  return { scene, halfW: 6.4, halfH: 3.5, look: [0, 2.2, 0], elev: 2.6, sway: 0.5,
    update(T) {
      const P = 11, c = T % P;
      xs.forEach((x, i) => {
        const k = seg(c, 0.6 + i * 0.7, 1.9 + i * 0.7), e = envs[i], a = sol[i]; a.breathe(T, i);
        const arm = k <= 0 ? -1.15 : k < 0.28 ? lerp(-1.15, -2.2, k / 0.28) : lerp(-2.2, -0.12, clamp01((k - 0.28) / 0.45));   // giơ phong bì → ném → buông tay
        a.rightArm(arm, k <= 0 ? -0.6 : -0.3);
        if (k <= 0.1) start[i].copy(handPos(a));
        const q = sm(clamp01((k - 0.2) / 0.8));
        if (c < 0.6 + i * 0.7 || k <= 0.2) { e.visible = k < 1; e.position.copy(start[i]).add(V(0, 0.05, 0.12)); e.rotation.set(0.3, 0, 0.2); }   // còn cầm trên tay
        else { e.visible = k < 1; e.position.set(lerp(start[i].x, 0, q), lerp(start[i].y, 2.35, q) + Math.sin(q * Math.PI) * 1.4, lerp(start[i].z, BOXZ, q)); e.rotation.set(q * 6, q * 4, 0.2); }
      });
      const done = xs.filter((_, i) => c > 1.9 + i * 0.7).length;
      bars.forEach((b, i) => { const h = 0.35 + (done / 5) * 0.95 * (0.55 + 0.45 * Math.abs(Math.sin(T * 6 + i * 1.7))); b.scale.y = h; b.position.y = 0.3 + h / 2; });
      lk.open(0);
      const v = seg(c, 6.4, 8), fade = seg(c, 10, 10.8), s3 = sol[KICK];
      s3.lift(sm(v) * 1.9 * (1 - fade)); s3.root.rotation.y = v * 9; s3.root.scale.setScalar(1 - fade * 0.9); s3.slung();
      if (v > 0.05) { const ak = Math.min(1, v * 3); s3.arms(-2.7 * ak, -2.7 * ak, 0.4); }
      rb.visible = rp.visible = v > 0.05 && fade < 1; rb.scale.set(1 + Math.sin(T * 8) * 0.05, 1, 1 + Math.sin(T * 8) * 0.05); rp.scale.setScalar(1 + Math.sin(T * 5) * 0.08);
      setOp(verdict, v > 0.6 && fade < 0.5 ? 1 : 0); setOp(boxL, 1);
    } };
}

/* ───────── 4 · chợ đấu giá kín ───────── */
function sceneMarket(r: THREE.WebGLRenderer): S {
  const scene = new THREE.Scene(), xs = [-4.2, 0, 4.2], WIN = 1, MZ = -3.6; stage(scene, r, { a: C.gold, b: C.purple, focus: [0, 0] });
  const names = [1, 0, 2];
  const bidders = xs.map((x, i) => {
    const a = place(scene, actor(i === WIN ? 0 : names[i] + 2, { me: i === WIN }), x, 2.4, -x * 0.07, 1.2); a.slung();
    const ch = new THREE.Group(); ch.add(mesh(rbox(0.95, 0.52, 0.62, 0.08), M.metal(0x4a3a14, 0.35, 0.8), 0, 0.26, 0), mesh(rbox(1.0, 0.06, 0.66, 0.03), M.metal(C.gold, 0.25, 1), 0, 0.53, 0)); const l = lock3d(); l.scale.setScalar(0.5); l.position.set(0, 0.45, 0.34); ch.add(l, halo(C.gold, 1.6, 0.25)); ch.position.set(x + 0.95, 0, 2.5); scene.add(ch);
    return a;
  });
  const mach = machine(); mach.position.z = MZ; scene.add(mach);
  const top = label(t("tk.m.top"), { color: "#d0b0ff", w: 3.3, size: 44, sub: "0x" + "c3a9e1f07b5d42", subColor: "#b99cf5", accent: C.purple }); top.position.set(0, 5.5, MZ); scene.add(top);
  const item = new THREE.Group(); { const hm = M.metal(C.gold, 0.22, 1); item.add(mesh(new THREE.SphereGeometry(0.42, 22, 14, 0, Math.PI * 2, 0, Math.PI / 2), hm), mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.07, 22), M.metal(0xe9c35a, 0.2, 1), 0, 0, 0), mesh(rbox(0.5, 0.1, 0.1, 0.03), M.neon(C.cyan, 2), 0, 0.14, 0.38), halo(C.gold, 1.7, 0.6)); } scene.add(item);
  const itemL = label(t("tk.m.item"), { w: 1.9, size: 42, color: "#ffcf5a", accent: C.gold }); scene.add(itemL);
  const bids = xs.map(() => { const p = packet(); p.set(true); scene.add(p); return p; });
  const refunds = [0, 2].map(() => { const c = coin(C.green); scene.add(c); return c; });
  const cr = crown(); scene.add(cr);
  const winL = label("🏆 " + t("tk.m.win"), { color: "#ffcf5a", w: 2.9, size: 48, accent: C.gold }); scene.add(winL);
  const loseL = [0, 2].map((i) => { const l = label("↩ " + t("tk.m.lose"), { color: "#8bf0c4", w: 2.5, size: 42, accent: C.green }); l.position.set(xs[i], 3.35, 2.4); scene.add(l); return l; });
  const wb = beam(C.gold, 0.55, 4.6, 0.16); wb.position.set(xs[WIN], 0, 2.4); scene.add(wb);
  return { scene, halfW: 7.2, halfH: 3.7, look: [0, 2.3, 0], elev: 1.6, sway: 0.5,
    update(T) {
      const P = 11, c = T % P;
      bids.forEach((p, i) => { const k = seg(c, 0.5 + i * 0.6, 2.2 + i * 0.6); p.visible = k > 0 && k < 1; p.position.set(lerp(xs[i], 0, sm(k)), lerp(1.0, 1.9, k) + Math.sin(k * Math.PI) * 1.5, lerp(3.4, MZ, sm(k))); p.scale.setScalar(0.85); p.tick(T + i); });
      const think = seg(c, 3.2, 4.6) * (1 - seg(c, 4.6, 4.7)), spin = c > 3.2 && c < 4.8;
      mach.ring.rotation.set(T * (spin ? 9 : 1.5), T * 0.7, 0); mach.ring2.rotation.set(T * 0.6, T * (spin ? -7 : -1), 0); (mach.ring.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.8 + think * 3 + Math.sin(T * 10) * 0.3;
      mach.core.rotation.y = T; mach.position.y = Math.sin(T * 2) * 0.05; (mach.eye.material as THREE.MeshStandardMaterial).emissiveIntensity = 2 + think * 4;
      const win = seg(c, 4.8, 5.4); cr.visible = win > 0; cr.position.set(xs[WIN], lerp(4.6, 2.5, sm(win)) + Math.sin(T * 5) * 0.05, 2.4); cr.rotation.y = T * 2;
      setOp(winL, win > 0.9 && c < 10.2 ? 1 : 0); winL.position.set(xs[WIN], 3.7, 2.4); wb.visible = win > 0.9 && c < 10.4;
      const f = seg(c, 5.8, 7.4); item.position.set(lerp(0, xs[WIN], sm(f)), lerp(3.6, 1.75, sm(f)) + Math.sin(f * Math.PI) * 0.9, lerp(MZ, 2.4, sm(f))); item.rotation.y = T * 2; item.visible = c > 5.8 && c < 10.4; itemL.position.set(item.position.x, item.position.y + 1.0, item.position.z); setOp(itemL, item.visible ? 1 : 0);
      const rf = seg(c, 5.2, 7); refunds.forEach((co, i) => { co.visible = rf > 0 && rf < 1; const x = xs[i * 2]; co.position.set(lerp(0, x, sm(rf)), lerp(1.9, 1.0, rf) + Math.sin(rf * Math.PI) * 1.3, lerp(MZ, 3.5, sm(rf))); co.rotation.y = T * 6; });
      loseL.forEach((l) => setOp(l, rf > 0.85 && c < 10.2 ? 1 : 0));
      bidders.forEach((b, i) => { b.breathe(T, i); if (i === WIN) { const k = win > 0.9 && c < 10.4 ? 1 : 0; if (k) { b.cheer(0.6 + 0.4 * Math.abs(Math.sin(T * 5))); b.lift(Math.abs(Math.sin(T * 5)) * 0.16); } else { b.slung(); b.lift(0); } } });
    } };
}

/* ───────── 5 · tổng kết ───────── */
function sceneSummary(r: THREE.WebGLRenderer): S {
  const scene = new THREE.Scene(); stage(scene, r, { a: C.green, b: C.purple, focus: [0, 0] });
  const win = new THREE.Group(); win.add(plinth(C.green, 1.9, 0.18), mesh(rbox(4, 3, 0.16, 0.1), M.metal(0x10382e, 0.3, 0.85), 0, 1.75, 0));
  win.add(mesh(new THREE.PlaneGeometry(3.6, 2.6), new THREE.MeshBasicMaterial({ color: C.green, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false }), 0, 1.75, 0.09), mesh(new THREE.PlaneGeometry(3.6, 0.04), M.add(0xbfffe6, 0.9), 0, 1.75, 0.1), halo(C.green, 6.5, 0.2));
  const scan = win.children[win.children.length - 2] as THREE.Mesh;
  const icons = ["👛", "📜", "🔗", "🏆"].map((e, i) => { const s = badge(e, C.green, 0.95); s.position.set(-1.0 + (i % 2) * 2.0, 2.35 - Math.floor(i / 2) * 1.2, 0.35); win.add(s); return s; });
  win.position.set(-4.4, 0, -0.2); scene.add(win);
  const vt = vault(); vt.position.set(4.4, 0, -0.2); scene.add(vt, (() => { const p = plinth(C.purple, 2.0, 0.18); p.position.set(4.4, 0, -0.2); return p; })());
  const inner = Array.from({ length: 6 }, (_, i) => { const m = mesh(rbox(0.3, 0.3, 0.3, 0.06), M.neon(C.purple, 2.6), 4.4 - 1.1 + (i % 3) * 1.1, 0.75 + Math.floor(i / 3) * 0.7, 1.3); scene.add(m); return m; });
  const eye = eyeball(); scene.add(eye);
  const shield = new THREE.Mesh(new THREE.SphereGeometry(2.4, 32, 20), new THREE.MeshBasicMaterial({ color: C.purple, transparent: true, opacity: 0, wireframe: true, blending: THREE.AdditiveBlending, depthWrite: false })); shield.position.set(4.4, 1.7, -0.2); scene.add(shield);
  const l1 = label(t("tk.s.vis"), { color: "#8bf0c4", w: 3.7, size: 48, accent: C.green }), l2 = label(t("tk.s.enc"), { color: "#d0b0ff", w: 3.7, size: 48, accent: C.purple }); l1.position.set(-4.4, 4.55, 0); l2.position.set(4.4, 4.55, 0); scene.add(l1, l2);
  const watcher = place(scene, actor(3), -1.0, 1.5, -0.8, 1.1), guard = place(scene, actor(0, { me: true }), 2.1, 1.1, 0.15, 1.1);
  return { scene, halfW: 7.2, halfH: 3.1, look: [0, 2.3, 0], elev: 0.9, sway: 0.6,
    update(T) {
      const c = T % 6, ex = c < 3 ? lerp(-0.6, 0.9, sm(c / 3)) : lerp(0.9, -0.6, sm(seg(c, 3.2, 5)));
      eye.position.set(ex, 2.55 + Math.sin(T * 3) * 0.1, 1.2); eye.look.position.set(Math.sin(T * 1.4) * 0.08, Math.cos(T * 1.1) * 0.05, 0); eye.rotation.y = c < 3 ? 0.5 : -0.5;
      (shield.material as THREE.MeshBasicMaterial).opacity = c > 2.2 && c < 3.8 ? 0.4 * Math.sin(seg(c, 2.2, 3.8) * Math.PI) : 0;
      icons.forEach((s, i) => { s.position.y = 2.35 - Math.floor(i / 2) * 1.2 + Math.sin(T * 2 + i) * 0.06; });
      scan.position.y = 0.55 + ((T * 0.5) % 1) * 2.4; (scan.material as THREE.MeshBasicMaterial).opacity = 0.9 * Math.sin(Math.PI * ((T * 0.5) % 1));
      inner.forEach((m, i) => { m.rotation.set(T * 2 + i, T * 3, 0); m.scale.setScalar(0.85 + 0.25 * Math.abs(Math.sin(T * 5 + i))); }); vt.door.rotation.z = Math.sin(T * 0.7) * 0.12;
      watcher.breathe(T, 1); guard.breathe(T, 2);
    } };
}

/** Một renderer cho tất cả khung .tk-3d (data-scene="0..5"). Gọi start()/stop() khi mở/đóng màn. `opts.clock` (giây) chỉ dùng khi chụp thử. */
export function createTechStage(host: HTMLElement, opts: { clock?: () => number } = {}) {
  const cv = document.createElement("canvas"); cv.className = "tk-gl"; host.appendChild(cv);
  const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); r.setClearColor(0x000000, 0); r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.12; r.autoClear = false;
  const builders = [sceneIntro, sceneWallets, sceneRoles, sceneVoting, sceneMarket, sceneSummary];
  const built: (S | undefined)[] = []; const cam = new THREE.PerspectiveCamera(33, 1, 0.1, 160), ov = makeOverlay();
  let on = false; const clock = opts.clock ?? (() => performance.now() / 1000);
  const size = () => { r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); r.setSize(innerWidth, innerHeight, false); cv.style.width = innerWidth + "px"; cv.style.height = innerHeight + "px"; };
  addEventListener("resize", size); size();
  const draw = () => {
    const T = clock(), dpr = r.getPixelRatio();
    r.setScissorTest(false); r.clear(); r.setScissorTest(true);
    host.querySelectorAll<HTMLElement>(".tk-3d").forEach((el) => {
      const b = el.getBoundingClientRect(); if (!el.closest(".tk-ch")?.classList.contains("in")) return; if (b.bottom < 0 || b.top > innerHeight || b.width < 10 || b.height < 10) return;
      const i = +el.dataset.scene!; const s = (built[i] ??= builders[i](r));
      cam.aspect = b.width / b.height; const tf = Math.tan((cam.fov * Math.PI) / 360), dist = Math.max(s.halfH / tf, s.halfW / (tf * cam.aspect)) * (1 - 0.03 * Math.sin(T * 0.13));
      const sw = s.sway ?? 0.5; cam.position.set(s.look[0] + Math.sin(T * 0.21) * sw, s.look[1] + (s.elev ?? 0.7) + Math.sin(T * 0.17) * 0.22, dist); cam.lookAt(s.look[0], s.look[1], s.look[2]); cam.updateProjectionMatrix();
      s.update(T); for (const f of upd(s.scene)) f(T);
      const y = innerHeight - b.bottom; r.setViewport(b.left, y, b.width, b.height); r.setScissor(b.left, y, b.width, b.height);
      r.clear(); r.render(s.scene, cam);
      ov.set(b.width * dpr, b.height * dpr, 22 * dpr, T); r.render(ov.scene, ov.cam);
    });
  };
  const frame = () => { if (!on) return; requestAnimationFrame(frame); draw(); };
  let warmed = false;
  const warmUp = () => { if (warmed) return; warmed = true; const step = prewarmActors(), go = () => { if (on && step()) setTimeout(go, 80); }; setTimeout(go, 250); };   // dựng sẵn từng mẫu lính lúc rảnh, mỗi lần một người → cuộn tới cảnh không bị khựng
  return { start() { if (!on) { on = true; size(); requestAnimationFrame(frame); warmUp(); } }, stop() { on = false; }, draw };
}
