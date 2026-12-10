import * as THREE from "three";
import { t } from "../i18n";

/**
 * "Technology knowledge" — 6 cảnh 3D sinh động (một renderer duy nhất, vẽ vào từng khung .tk-3d bằng scissor).
 * Nhân vật = lính của game; gói dữ liệu xanh = dữ liệu thường, khối tím nhấp nháy = ciphertext. Mọi chữ lấy từ i18n "tk.*".
 */
const GREEN = 0x4be0a0, PURPLE = 0xb27cff, BLUE = 0x6aa8ff, GOLD = 0xffcf5a, RED = 0xff5a7a, GREY = 0x7a86a8, DARK = 0x1c2650;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const seg = (T: number, a: number, b: number) => clamp01((T - a) / (b - a));
const sm = (x: number) => x * x * (3 - 2 * x);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

interface S { scene: THREE.Scene; update(T: number): void; halfW: number; halfH: number; look: [number, number, number] }

const mat = (c: number, e = 0, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: e, roughness: 0.45, metalness: 0.25, ...extra });
const box = (w: number, h: number, d: number, c: number, e = 0) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c, e));

function fitFont(g: CanvasRenderingContext2D, text: string, px: number, maxW: number, weight: number) {
  for (; px > 14; px -= 2) { g.font = `${weight} ${px}px system-ui,"Segoe UI",sans-serif`; if (g.measureText(text).width <= maxW) break; }
}
function label(text: string, o: { color?: string; size?: number; w?: number; sub?: string; subColor?: string } = {}) {
  const c = document.createElement("canvas"); c.width = 640; c.height = o.sub ? 180 : 110;
  const g = c.getContext("2d")!; g.textAlign = "center"; g.textBaseline = "middle";
  g.shadowColor = "#000c"; g.shadowBlur = 10;
  fitFont(g, text, o.size ?? 46, 600, 800); g.fillStyle = o.color ?? "#eaf0ff"; g.fillText(text, 320, o.sub ? 58 : 55);
  if (o.sub) { fitFont(g, o.sub, 30, 600, 500); g.fillStyle = o.subColor ?? "#a9b8e8"; g.fillText(o.sub, 320, 132); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false }));
  const w = (o.w ?? 3) * 1.25; s.scale.set(w, (w * c.height) / c.width, 1); s.renderOrder = 10; return s;
}
function emoji(ch: string, size = 1) {
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d")!;
  g.font = "96px system-ui,'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(ch, 64, 70);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false })); s.scale.set(size, size, 1); s.renderOrder = 11; return s;
}
const setOp = (s: THREE.Sprite, o: number) => { s.material.opacity = o; s.visible = o > 0.01; };

function soldier(color: number) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 0.55, 6, 14), mat(color, 0.15)); body.position.y = 0.62; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), mat(0xf0c8a0, 0.05)); head.position.y = 1.22; g.add(head);
  const hel = new THREE.Mesh(new THREE.SphereGeometry(0.235, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(color, 0.2)); hel.position.y = 1.26; g.add(hel);
  const gun = box(0.12, 0.12, 0.62, 0x222a40); gun.position.set(0.3, 0.7, 0.25); g.add(gun);
  return Object.assign(g, { body, hel });
}
function lock(c = GOLD) {
  const g = new THREE.Group(); const b = box(0.5, 0.4, 0.2, c, 0.2); g.add(b);
  const sh = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.045, 8, 20, Math.PI), mat(0xdfe6ff, 0.1)); sh.position.y = 0.2; g.add(sh);
  const hole = box(0.07, 0.14, 0.22, 0x201808); g.add(hole);
  return Object.assign(g, { open(v: number) { sh.position.y = 0.2 + 0.14 * v; sh.rotation.z = -0.5 * v; } });
}
function packet() {
  const g = new THREE.Group(), plain = box(0.34, 0.34, 0.34, GREEN, 0.9), enc = new THREE.Group(), minis: THREE.Mesh[] = [];
  for (let i = 0; i < 7; i++) { const m = box(0.14, 0.14, 0.14, PURPLE, 1); enc.add(m); minis.push(m); }
  g.add(plain, enc);
  return Object.assign(g, {
    set(e: boolean) { plain.visible = !e; enc.visible = e; },
    tick(T: number) { minis.forEach((m, i) => m.position.set(Math.sin(T * 7 + i * 2.1) * 0.24, Math.cos(T * 6 + i * 1.3) * 0.24, Math.sin(T * 5 + i) * 0.24)); g.rotation.y = T * 2; },
  });
}
function envelope() {
  const g = new THREE.Group(); g.add(box(0.5, 0.34, 0.05, 0xf3f0e6, 0.15));
  const seal = new THREE.Mesh(new THREE.CircleGeometry(0.07, 16), mat(RED, 0.6)); seal.position.z = 0.03; g.add(seal); return g;
}
function crown() {
  const g = new THREE.Group(); const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.26, 0.18, 16), mat(GOLD, 0.6)); g.add(ring);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2, c = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.24, 6), mat(GOLD, 0.7)); c.position.set(Math.cos(a) * 0.24, 0.2, Math.sin(a) * 0.24); g.add(c); }
  return g;
}
function coin(c = GOLD) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 20), mat(c, 0.6)); m.rotation.x = Math.PI / 2; const g = new THREE.Group(); g.add(m); return g; }
function link(a: THREE.Vector3, b: THREE.Vector3, c = 0x3a4a86) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, a.distanceTo(b), 6), mat(c, 0.5)); m.position.copy(a).lerp(b, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); return m;
}
function base(): THREE.Scene {
  const s = new THREE.Scene();
  s.add(new THREE.AmbientLight(0x9fb0e0, 1.1));
  const d = new THREE.DirectionalLight(0xffffff, 1.9); d.position.set(3, 7, 6); s.add(d);
  const p1 = new THREE.PointLight(BLUE, 80, 30); p1.position.set(-6, 3, 4); s.add(p1);
  const p2 = new THREE.PointLight(PURPLE, 80, 30); p2.position.set(6, 3, 3); s.add(p2);
  const grid = new THREE.GridHelper(40, 40, 0x2a3a78, 0x141c3a); (grid.material as THREE.Material).transparent = true; (grid.material as THREE.Material).opacity = 0.55; s.add(grid);
  return s;
}
const hexTex = (seed: number, w = 128, h = 176, fg = "#c9a8ff", bg = "#241446", head = "🔒") => {
  const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d")!;
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = "#b27cff"; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
  g.fillStyle = fg; g.font = "bold 13px ui-monospace,Consolas,monospace"; let s = seed * 7919 + 13;
  for (let r = 0; r < 8; r++) { let line = ""; for (let i = 0; i < 8; i++) { s = (s * 9301 + 49297) % 233280; line += "0123456789abcdef"[s % 16]; } g.fillText(line, 10, 70 + r * 14); }
  g.font = "34px system-ui,'Apple Color Emoji','Noto Color Emoji',sans-serif"; g.textAlign = "center"; g.fillText(head, w / 2, 44);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
};

/* ───────── 0 · đường ống mã hoá ───────── */
function sceneIntro(): S {
  const scene = base(), xs = [-6, -3, 0, 3, 6];
  const me = soldier(BLUE); me.position.set(xs[0], 0, 0); scene.add(me);
  const encM = new THREE.Group(); const eb = box(1.3, 1.1, 1, DARK, 0.1); eb.position.y = 0.55; const el = lock(); el.position.set(0, 1.5, 0); encM.add(eb, el); encM.position.set(xs[1], 0, 0); scene.add(encM);
  const chain = new THREE.Group(); for (let i = 0; i < 3; i++) { const b = box(1.2, 0.5, 1, 0x2a4a9a, 0.25); b.position.y = 0.3 + i * 0.58; b.rotation.y = i * 0.2; chain.add(b); } chain.position.set(xs[2], 0, 0); scene.add(chain);
  const gear = new THREE.Group(); const gb = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.2, 8, 8), mat(GOLD, 0.35)); gear.add(gb);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, tt = box(0.2, 0.3, 0.3, GOLD, 0.35); tt.position.set(Math.cos(a) * 0.78, Math.sin(a) * 0.78, 0); tt.rotation.z = a; gear.add(tt); }
  gear.position.set(xs[3], 1.1, 0); scene.add(gear);
  const dec = new THREE.Group(); const dl = lock(GREEN); dl.position.y = 1.5; const key = new THREE.Group(); const kr = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.06, 8, 16), mat(GOLD, 0.5)); const ks = box(0.7, 0.07, 0.07, GOLD, 0.5); ks.position.x = 0.45; const kt = box(0.07, 0.2, 0.07, GOLD, 0.5); kt.position.set(0.7, -0.1, 0); key.add(kr, ks, kt); key.position.set(0, 0.7, 0);
  const dp = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.8, 0.3, 20), mat(DARK, 0.1)); dp.position.y = 0.15; dec.add(dp, dl, key); dec.position.set(xs[4], 0, 0); scene.add(dec);
  const belt = box(13, 0.05, 0.5, 0x24305a, 0.4); belt.position.y = 0.03; scene.add(belt);
  const names = ["tk.p.1", "tk.p.2", "tk.p.3", "tk.p.4", "tk.p.5"];
  names.forEach((k, i) => { const l = label(t(k), { color: i === 2 || i === 3 ? "#d0b0ff" : "#eaf0ff", sub: t(k + "s"), w: 2.35, size: 44 }); l.position.set(xs[i], i === 0 ? 2.1 : 2.75, 0.3); l.position.y = 3.0; scene.add(l); });
  const pk = packet(); scene.add(pk);
  return { scene, halfW: 7.6, halfH: 2.6, look: [0, 1.6, 0],
    update(T) {
      const P = 10, c = T % P, p = sm(clamp01(c / 8)), x = lerp(xs[0] + 0.7, xs[4] - 0.2, p);
      pk.position.set(x, 0.55 + Math.abs(Math.sin(c * 3)) * 0.18 + (x > xs[2] - 0.6 && x < xs[3] ? 0.5 : 0), 0.2); pk.tick(T);
      const enc = x > xs[1] && x < xs[4] - 0.25; pk.set(enc); pk.scale.setScalar(c > 8 ? 1 - seg(c, 8, 9) * 0.5 : 1);
      pk.visible = c < 9;
      el.open(x > xs[1] - 1.2 && x < xs[1] + 0.2 ? 1 : 0); dl.open(x > xs[4] - 1.5 ? 1 : 0);
      gear.rotation.z = T * (x > xs[3] - 1 && x < xs[3] + 1 ? 4 : 0.8);
      chain.children.forEach((b, i) => { (b as THREE.Mesh).position.y = 0.3 + i * 0.58 + Math.sin(T * 2 + i) * 0.04; });
      key.rotation.y = T * 1.5; me.position.y = Math.abs(Math.sin(T * 2)) * 0.05;
    } };
}

/* ───────── 1 · ví ───────── */
function sceneWallets(): S {
  const scene = base(), xs = [-6.2, -2.1, 2.1, 6.2];
  const scr = new THREE.Group(); const sb = box(1.6, 1.1, 0.12, 0x1a2250, 0.2); sb.position.y = 1.3; const sf = box(1.4, 0.9, 0.04, BLUE, 0.55); sf.position.set(0, 1.3, 0.08); const st = box(0.2, 0.5, 0.2, 0x1a2250); st.position.y = 0.45; const sdsk = soldier(BLUE); sdsk.scale.setScalar(0.35); sdsk.position.set(0, 0.95, 0.12); scr.add(sb, sf, st, sdsk); scr.position.x = xs[0]; scene.add(scr);
  const mm = new THREE.Group(); const mb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.75, 0), mat(0xf6851b, 0.35)); mb.position.y = 1.2; mm.add(mb);
  for (const sx of [-1, 1]) { const ear = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.55, 4), mat(0xf6851b, 0.35)); ear.position.set(sx * 0.5, 1.95, 0); mm.add(ear); }
  mm.position.x = xs[1]; scene.add(mm);
  const gw = new THREE.Group(); const gr = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.1, 10, 20), mat(GOLD, 0.45)); const gs = box(1.0, 0.14, 0.14, GOLD, 0.45); gs.position.x = 0.65; const gt1 = box(0.14, 0.34, 0.14, GOLD, 0.45); gt1.position.set(0.95, -0.2, 0); const gt2 = box(0.14, 0.24, 0.14, GOLD, 0.45); gt2.position.set(0.7, -0.15, 0);
  const kg = new THREE.Group(); kg.add(gr, gs, gt1, gt2); kg.position.set(-0.35, 1.2, 0); const gh = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.12, 24), mat(0x2a3568, 0.3)); gh.position.y = 0.4; gw.add(kg, gh); gw.position.x = xs[2]; scene.add(gw);
  const ch = new THREE.Group(); for (let i = 0; i < 3; i++) { const b = box(1.3, 0.5, 1.1, 0x1f7a6a, 0.35); b.position.y = 0.3 + i * 0.58; ch.add(b); } ch.position.x = xs[3]; scene.add(ch);
  const keys = ["w.you", "w.mm", "w.gw", "w.ch"], subs = ["tk.w.you2", "tk.w.mm2", "tk.w.gw2", "tk.w.ch2"];
  keys.forEach((k, i) => { const l = label(t(k.startsWith("w.") ? "tk." + k : k), { sub: t(subs[i]), w: 3.2, size: 46 }); l.position.set(xs[i], 3.2, 0); scene.add(l); });
  const y0 = 1.2; for (let i = 0; i < 3; i++) scene.add(link(new THREE.Vector3(xs[i] + 1, y0, 0), new THREE.Vector3(xs[i + 1] - 1, y0, 0)));
  const L = [label(t("tk.w.l1"), { color: "#8bf0c4", w: 3.2 }), label(t("tk.w.l2"), { color: "#ffcf5a", w: 3.2 }), label(t("tk.w.l3"), { color: "#d0b0ff", w: 3.4 })];
  L.forEach((l, i) => { l.position.set((xs[i] + xs[i + 1]) / 2, 0.1, 0.6); scene.add(l); });
  const pen = emoji("✍️", 0.9), eth = coin(), bursts = Array.from({ length: 6 }, () => { const p = packet(); p.set(true); scene.add(p); return p; });
  scene.add(pen, eth);
  return { scene, halfW: 8.0, halfH: 2.5, look: [0, 1.6, 0],
    update(T) {
      const P = 9.5, c = T % P;
      const a = seg(c, 0.3, 2.6), b = seg(c, 3, 5.4), d = c > 5.8 && c < 9;
      pen.visible = a > 0 && a < 1; pen.position.set(lerp(xs[0] + 0.9, xs[1] - 0.9, sm(a)), 1.9 + Math.sin(a * Math.PI) * 0.4, 0.3);
      eth.visible = b > 0 && b < 1; eth.position.set(lerp(xs[1] + 0.9, xs[2] - 0.9, sm(b)), y0 + 0.2, 0.3); eth.rotation.y = T * 6;
      bursts.forEach((p, i) => { const k = ((T * 0.9 + i / bursts.length) % 1); p.visible = d; p.position.set(lerp(xs[2] + 1, xs[3] - 1, k), y0 + 0.2, 0.3); p.scale.setScalar(0.7); p.tick(T + i); });
      setOp(L[0], c > 0.2 && c < 3 ? 1 : 0.25); setOp(L[1], c > 2.9 && c < 5.6 ? 1 : 0.25); setOp(L[2], d ? 1 : 0.25);
      mb.rotation.y = T * 0.8; kg.rotation.y = T * 1.2; ch.children.forEach((bk, i) => { bk.position.y = 0.3 + i * 0.58 + Math.sin(T * 2 + i) * 0.04; });
    } };
}

/* ───────── 2 · vai trò ───────── */
function sceneRoles(): S {
  const scene = base(), xs = [-5, -3, -1, 1, 3, 5], ME = 2;
  const sol = xs.map((x, i) => { const s = soldier(i === ME ? BLUE : GREY); s.position.set(x, 0, 0); scene.add(s); return s; });
  const dice = new THREE.Group(); const db = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), mat(0xffffff, 0.2)); dice.add(db);
  for (const [px, py, pz] of [[0, 0.46, 0], [0.46, 0, 0], [0, 0, 0.46]] as number[][]) { const dot = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), mat(0x201040)); dot.position.set(px, py, pz); dice.add(dot); }
  scene.add(dice);
  const backTex = (() => { const c = document.createElement("canvas"); c.width = 128; c.height = 176; const g = c.getContext("2d")!; g.fillStyle = "#0d3a2a"; g.fillRect(0, 0, 128, 176); g.strokeStyle = "#4be0a0"; g.lineWidth = 6; g.strokeRect(3, 3, 122, 170); g.font = "56px system-ui,'Apple Color Emoji','Noto Color Emoji'"; g.textAlign = "center"; g.fillText("🕵️", 64, 80); g.fillStyle = "#8bf0c4"; g.font = "bold 24px system-ui,sans-serif"; fitFont(g, t("tk.r.spy"), 28, 108, 800); g.fillText(t("tk.r.spy"), 64, 132); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx; })();
  const cards = xs.map((x, i) => {
    const g = new THREE.Group(); const f = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.24), new THREE.MeshBasicMaterial({ map: hexTex(i + 3), side: THREE.FrontSide }));
    const b = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.24), new THREE.MeshBasicMaterial({ map: i === ME ? backTex : hexTex(i + 9), side: THREE.FrontSide })); b.rotation.y = Math.PI; g.add(f, b); scene.add(g); return g;
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.3, 8), mat(GOLD, 1)); scene.add(beam);
  const key = emoji("🗝️", 0.8); scene.add(key);
  const obs = label(t("tk.r.obs"), { color: "#d0b0ff", w: 2.8, size: 40, sub: "0x" + "9f3a7c1e5b02d84a" }); obs.position.set(-4, 4.35, 0); scene.add(obs);
  const me = label(t("tk.r.me"), { color: "#8bf0c4", w: 2.8, size: 44, sub: t("tk.r.spy"), subColor: "#8bf0c4" }); me.position.set(xs[ME], 4.35, 0); scene.add(me);
  const stepL = [1, 2, 3, 4].map((n) => { const l = label(t(`tk.r.s${n}`), { w: 3.6, size: 44, color: n === 4 ? "#8bf0c4" : "#cfd8ff" }); l.position.set(0, 5.3, 0); scene.add(l); return l; });
  return { scene, halfW: 6.4, halfH: 3.2, look: [0, 2.7, 0],
    update(T) {
      const P = 10, c = T % P, tumble = c < 2.2, out = seg(c, 2.2, 3.4), keyP = seg(c, 3.6, 4.8), flip = sm(seg(c, 5, 6)), fade = seg(c, 9, 9.9);
      dice.visible = c < 3.2; dice.position.set(0, 3.1 + Math.abs(Math.sin(c * 4)) * (tumble ? 0.5 : 0.1), 0.5); dice.rotation.set(T * 5, T * 6, T * 3); dice.scale.setScalar(c > 2.2 ? 1 - seg(c, 2.2, 3.2) : 1);
      cards.forEach((g, i) => { const k = sm(out) * (1 - fade); g.visible = k > 0.01; g.scale.setScalar(Math.max(0.01, k)); g.position.set(lerp(0, xs[i], sm(out)), lerp(3.1, 2.55, sm(out)) + Math.sin(T * 2 + i) * 0.05, 0.3); g.rotation.y = i === ME ? flip * Math.PI : Math.sin(T * 0.7 + i) * 0.08; });
      const showKey = keyP > 0 && keyP < 1 && flip < 0.1; key.visible = showKey; key.position.set(xs[ME], lerp(0.5, 2.1, sm(keyP)), 0.7); beam.visible = showKey; beam.position.set(xs[ME], lerp(0.5, 2.1, sm(keyP)) / 2 + 0.2, 0.3); beam.scale.y = Math.max(0.01, lerp(0.5, 2.1, sm(keyP)) / 1.3);
      setOp(me, flip > 0.5 ? 1 : 0); setOp(obs, out > 0.8 && fade < 0.5 ? 1 : 0);
      sol[ME].position.y = flip > 0.5 ? Math.abs(Math.sin(T * 5)) * 0.12 : 0; (sol[ME].body.material as THREE.MeshStandardMaterial).emissiveIntensity = flip > 0.5 ? 0.6 : 0.15;
      stepL.forEach((l, i) => setOp(l, [c < 2.2, c >= 2.2 && c < 3.6, c >= 3.6 && c < 5, c >= 5 && c < 9][i] ? 1 : 0));
    } };
}

/* ───────── 3 · bỏ phiếu ───────── */
function sceneVoting(): S {
  const scene = base(), xs = [-4, -2, 0, 2, 4], BOXZ = -2.2;
  const sol = xs.map((x, i) => { const s = soldier(i === 3 ? 0xc9a24a : [BLUE, GREEN, 0x8a6cff, 0xc9a24a, 0xff8a5a][i]); s.position.set(x, 0, 2.2); scene.add(s); return s; });
  const bx = new THREE.Group(); const glass = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.9, 1.8), new THREE.MeshStandardMaterial({ color: 0x8a6cff, transparent: true, opacity: 0.16, roughness: 0.1 })); glass.position.y = 0.95;
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(glass.geometry), new THREE.LineBasicMaterial({ color: PURPLE })); edges.position.y = 0.95; const lk = lock(PURPLE); lk.position.set(0, 2.25, 0.9);
  const bars = [0, 1, 2, 3].map((i) => { const b = box(0.44, 1, 0.44, PURPLE, 0.9); b.position.set(-1.05 + i * 0.7, 0.1, 0); bx.add(b); return b; });
  bx.add(glass, edges, lk); bx.position.set(0, 0, BOXZ); scene.add(bx);
  const envs = xs.map(() => { const e = envelope(); scene.add(e); return e; });
  const boxL = label(t("tk.v.box"), { color: "#d0b0ff", w: 3.4, size: 42, sub: t("tk.v.hidb"), subColor: "#b99cf5" }); boxL.position.set(0, 3.7, BOXZ); scene.add(boxL);
  const verdict = label(t("tk.v.pubb"), { color: "#8bf0c4", w: 4.2, size: 44, sub: t("tk.v.pub"), subColor: "#8bf0c4" }); verdict.position.set(2.8, 4.3, 1.5); scene.add(verdict);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 5, 16, 1, true), new THREE.MeshBasicMaterial({ color: RED, transparent: true, opacity: 0.25, side: THREE.DoubleSide })); beam.position.set(xs[3], 2.5, 2.2); scene.add(beam);
  return { scene, halfW: 5.6, halfH: 3.1, look: [0, 1.9, 0],
    update(T) {
      const P = 11, c = T % P;
      xs.forEach((x, i) => {
        const k = seg(c, 0.5 + i * 0.7, 1.9 + i * 0.7), e = envs[i]; e.visible = k > 0 && k < 1;
        e.position.set(lerp(x, 0, sm(k)), lerp(1.7, 2.3, k) + Math.sin(k * Math.PI) * 1.6, lerp(2.2, BOXZ, sm(k))); e.rotation.set(k * 6, k * 4, 0);
      });
      const done = xs.filter((_, i) => c > 1.9 + i * 0.7).length;
      bars.forEach((b, i) => { const h = 0.35 + (done / 5) * 0.9 * (0.55 + 0.45 * Math.abs(Math.sin(T * 6 + i * 1.7))); b.scale.y = h; b.position.y = 0.05 + h / 2; });
      lk.open(0); (glass.material as THREE.MeshStandardMaterial).opacity = 0.16 + (c > 5.5 ? 0.12 * Math.abs(Math.sin(T * 4)) : 0);
      const v = seg(c, 6.4, 8), fade = seg(c, 10, 10.8), s3 = sol[3];
      s3.position.y = sm(v) * 1.6 * (1 - fade); s3.rotation.y = v * 8; (s3.body.material as THREE.MeshStandardMaterial).color.setHex(v > 0.1 ? RED : 0xc9a24a); (s3.body.material as THREE.MeshStandardMaterial).emissive.setHex(v > 0.1 ? RED : 0xc9a24a);
      s3.scale.setScalar(1 - fade * 0.9); beam.visible = v > 0.05 && fade < 1; beam.scale.set(1 + Math.sin(T * 8) * 0.05, 1, 1);
      setOp(verdict, v > 0.6 && fade < 0.5 ? 1 : 0); setOp(boxL, 1);
      sol.forEach((s, i) => { if (i !== 3) s.position.y = c < 6 ? Math.max(0, Math.sin(c * 5 + i)) * 0.03 : 0; });
    } };
}

/* ───────── 4 · chợ đấu giá kín ───────── */
function sceneMarket(): S {
  const scene = base(), xs = [-4, 0, 4], WIN = 1, MZ = -1.8;
  const bidders = xs.map((x, i) => { const s = soldier([BLUE, GOLD, 0xff8a5a][i]); s.position.set(x, 0, 2.4); scene.add(s); const ch = new THREE.Group(); ch.add(box(0.9, 0.5, 0.6, 0x3a2f12, 0.2)); const l = lock(); l.position.set(0, 0.35, 0.32); l.scale.setScalar(0.7); ch.add(l); ch.position.set(x, 0.25, 3.5); scene.add(ch); const nm = label("ABC"[i], { w: 1.2, size: 54 }); nm.position.set(x, 2.1, 2.4); scene.add(nm); return s; });
  const mach = new THREE.Group(); const ms = new THREE.Mesh(new THREE.SphereGeometry(0.95, 24, 18), mat(0x0c1030, 0.4, { metalness: 0.7 })); ms.position.y = 1.6; const ring = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.06, 8, 40), mat(PURPLE, 1)); ring.position.y = 1.6; const q = emoji("❓", 0.8); q.position.set(0, 1.6, 1);
  mach.add(ms, ring, q); mach.position.z = MZ; scene.add(mach);
  const top = label(t("tk.m.top"), { color: "#d0b0ff", w: 3.2, size: 42, sub: "0x" + "c3a9e1f07b5d42", subColor: "#b99cf5" }); top.position.set(0, 4.6, MZ); scene.add(top);
  const item = new THREE.Group(); const ih = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(GOLD, 0.7)); item.add(ih); const ib = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 16), mat(GOLD, 0.7)); ib.position.y = -0.02; item.add(ib); scene.add(item);
  const itemL = label(t("tk.m.item"), { w: 1.8, size: 40, color: "#ffcf5a" }); scene.add(itemL);
  const bids = xs.map(() => { const p = packet(); p.set(true); scene.add(p); return p; });
  const refunds = [0, 2].map(() => { const c = coin(GREEN); scene.add(c); return c; });
  const cr = crown(); scene.add(cr);
  const winL = label("🏆 " + t("tk.m.win"), { color: "#ffcf5a", w: 2.8, size: 46 }); scene.add(winL);
  const loseL = [0, 2].map((i) => { const l = label("↩ " + t("tk.m.lose"), { color: "#8bf0c4", w: 2.4, size: 40 }); l.position.set(xs[i], 3.0, 2.4); scene.add(l); return l; });
  return { scene, halfW: 7.4, halfH: 3.5, look: [0, 1.9, 0],
    update(T) {
      const P = 11, c = T % P;
      bids.forEach((p, i) => { const k = seg(c, 0.5 + i * 0.6, 2.2 + i * 0.6); p.visible = k > 0 && k < 1; p.position.set(lerp(xs[i], 0, sm(k)), lerp(0.9, 1.6, k) + Math.sin(k * Math.PI) * 1.3, lerp(3.5, MZ, sm(k))); p.scale.setScalar(0.85); p.tick(T + i); });
      const think = seg(c, 3.2, 4.6) * (1 - seg(c, 4.6, 4.7)); ring.rotation.set(T * (c > 3.2 && c < 4.8 ? 9 : 1.5), T * 0.7, 0); (ring.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.6 + think * 2 + Math.sin(T * 10) * 0.2;
      ms.rotation.y = T; mach.position.y = Math.sin(T * 2) * 0.05;
      const win = seg(c, 4.8, 5.4); cr.visible = win > 0; cr.position.set(xs[WIN], lerp(4.2, 2.1, sm(win)) + Math.sin(T * 5) * 0.05, 2.4); cr.rotation.y = T * 2;
      setOp(winL, win > 0.9 && c < 10.2 ? 1 : 0); winL.position.set(xs[WIN], 3.05, 2.4);
      const f = seg(c, 5.8, 7.4); item.position.set(lerp(0, xs[WIN], sm(f)), lerp(3.5, 1.55, sm(f)) + Math.sin(f * Math.PI) * 0.8, lerp(MZ, 2.4, sm(f))); item.rotation.y = T * 2; itemL.position.set(item.position.x, item.position.y + 0.8, item.position.z); setOp(itemL, f < 0.1 ? 1 : 0);
      const rf = seg(c, 5.2, 7); refunds.forEach((co, i) => { co.visible = rf > 0 && rf < 1; const x = xs[i * 2]; co.position.set(lerp(0, x, sm(rf)), lerp(1.8, 0.9, rf) + Math.sin(rf * Math.PI) * 1.2, lerp(MZ, 3.5, sm(rf))); co.rotation.y = T * 6; });
      loseL.forEach((l) => setOp(l, rf > 0.85 && c < 10.2 ? 1 : 0));
      bidders[WIN].position.y = win > 0.9 ? Math.abs(Math.sin(T * 5)) * 0.15 : 0;
    } };
}

/* ───────── 5 · tổng kết ───────── */
function sceneSummary(): S {
  const scene = base();
  const win = new THREE.Group(); const fr = box(4, 3, 0.15, 0x1f7a56, 0.5); fr.position.y = 1.7; const pane = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.6), new THREE.MeshBasicMaterial({ color: GREEN, transparent: true, opacity: 0.14 })); pane.position.set(0, 1.7, 0.1); win.add(fr, pane);
  const icons = ["👛", "📜", "🔗", "🏆"].map((e, i) => { const s = emoji(e, 0.8); s.position.set(-1.1 + (i % 2) * 2.2, 2.3 - Math.floor(i / 2) * 1.1, 0.4); win.add(s); return s; });
  win.position.set(-4.2, 0, 0); scene.add(win);
  const vault = new THREE.Group(); const vb = box(3.4, 3, 1.6, 0x241446, 0.25); vb.position.y = 1.6; const vl = lock(PURPLE); vl.position.set(0, 1.6, 0.85); vl.scale.setScalar(2.2); vault.add(vb, vl);
  const inner = Array.from({ length: 6 }, (_, i) => { const m = box(0.28, 0.28, 0.28, PURPLE, 1); m.position.set(-1.1 + (i % 3) * 1.1, 0.7 + Math.floor(i / 3) * 0.7, 0.9); vault.add(m); return m; });
  vault.position.set(4.2, 0, 0); scene.add(vault);
  const eye = emoji("👁️", 1.2); scene.add(eye);
  const shield = new THREE.Mesh(new THREE.SphereGeometry(2.1, 24, 16), new THREE.MeshBasicMaterial({ color: PURPLE, transparent: true, opacity: 0, wireframe: true })); shield.position.set(4.2, 1.6, 0.2); scene.add(shield);
  const l1 = label(t("tk.s.vis"), { color: "#8bf0c4", w: 3.6, size: 46 }), l2 = label(t("tk.s.enc"), { color: "#d0b0ff", w: 3.6, size: 46 }); l1.position.set(-4.2, 4.1, 0); l2.position.set(4.2, 4.1, 0); scene.add(l1, l2);
  return { scene, halfW: 7.0, halfH: 2.9, look: [0, 2.1, 0],
    update(T) {
      const c = T % 6, k = c < 3 ? sm(c / 3) : sm(1 - (c - 3) / 3) * 0, bounce = c > 3 ? seg(c, 3, 4.2) : 0;
      const ex = c < 3 ? lerp(-0.5, 0.9, sm(c / 3)) : lerp(0.9, -0.6, sm(seg(c, 3.2, 5)));
      eye.position.set(ex, 2.1 + Math.sin(T * 3) * 0.12, 1.3); void k;
      (shield.material as THREE.MeshBasicMaterial).opacity = c > 2.2 && c < 3.8 ? 0.35 * Math.sin(seg(c, 2.2, 3.8) * Math.PI) : 0; void bounce;
      icons.forEach((s, i) => { s.position.y = 2.3 - Math.floor(i / 2) * 1.1 + Math.sin(T * 2 + i) * 0.08; });
      inner.forEach((m, i) => { m.rotation.set(T * 2 + i, T * 3, 0); m.scale.setScalar(0.8 + 0.3 * Math.abs(Math.sin(T * 5 + i))); }); vault.rotation.y = Math.sin(T * 0.6) * 0.08;
    } };
}

/** Một renderer cho tất cả khung .tk-3d (data-scene="0..5"). Gọi start()/stop() khi mở/đóng màn. */
export function createTechStage(host: HTMLElement) {
  const cv = document.createElement("canvas"); cv.className = "tk-gl"; host.appendChild(cv);
  const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); r.setClearColor(0x000000, 0); r.outputColorSpace = THREE.SRGBColorSpace;
  const builders = [sceneIntro, sceneWallets, sceneRoles, sceneVoting, sceneMarket, sceneSummary];
  const built: (S | undefined)[] = []; const cam = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  let on = false;
  const size = () => { r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); r.setSize(innerWidth, innerHeight, false); cv.style.width = innerWidth + "px"; cv.style.height = innerHeight + "px"; };
  addEventListener("resize", size); size();
  const frame = () => {
    if (!on) return;
    requestAnimationFrame(frame);
    const T = performance.now() / 1000;
    r.setScissorTest(false); r.clear(); r.setScissorTest(true);
    host.querySelectorAll<HTMLElement>(".tk-3d").forEach((el) => {
      const b = el.getBoundingClientRect(); if (!el.closest(".tk-ch")?.classList.contains("in")) return; if (b.bottom < 0 || b.top > innerHeight || b.width < 10 || b.height < 10) return;
      const i = +el.dataset.scene!; const s = (built[i] ??= builders[i]());
      cam.aspect = b.width / b.height; const tf = Math.tan((cam.fov * Math.PI) / 360);
      cam.position.set(0, s.look[1] + 0.7, Math.max(s.halfH / tf, s.halfW / (tf * cam.aspect))); cam.lookAt(...s.look); cam.updateProjectionMatrix();
      s.update(T);
      const y = innerHeight - b.bottom; r.setViewport(b.left, y, b.width, b.height); r.setScissor(b.left, y, b.width, b.height); r.render(s.scene, cam);
    });
  };
  return { start() { if (!on) { on = true; size(); requestAnimationFrame(frame); } }, stop() { on = false; } };
}
