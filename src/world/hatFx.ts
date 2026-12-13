import * as THREE from "three";
import type { HatFx, Tongue, V3 } from "../items/types";

/**
 * HIỆU ỨNG ĐỘNG CHO NÓN (hào quang, lửa, sấm sét, điện, băng, hạt bay, vật thể quay quanh đầu).
 * Dùng chung kiểu với skin găng tay (gloveSkin.ts): mỗi nón tự khai báo hiệu ứng qua `HatCtx.fx`, vòng lặp requestAnimationFrame chung cập nhật tất cả.
 * Toạ độ tính bằng PX trong hệ đầu (như HatCtx) — nhóm `root` được gắn vào `shell` của robloxHead.ts nên tự co theo cỡ đầu.
 * Chỉ NGOẠI HÌNH: không có hitbox, không ánh sáng thật (PointLight) → không tốn GPU theo số người chơi, không đổi tầm nhìn của Bot.
 *
 * Tiết kiệm: vòng lặp chỉ cập nhật nón đang HIỆN trong một Scene (nhân vật bị ẩn ở góc nhìn thứ nhất, ngoài khung ván, ảnh xem trước đã chụp xong… thì bỏ qua);
 * tia điện dùng InstancedMesh (1 draw call cho cả cụm tia).
 */

export interface HatFxState { root: THREE.Object3D; emissive?: THREE.MeshBasicMaterial; update(t: number): void; dead: boolean }

/* ───── tiện ích ───── */
function rng(seed: number) { let s = seed >>> 0 || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
const mixC = (a: number, b: number, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();
const _up = new THREE.Vector3(0, 1, 0), _p0 = new THREE.Vector3(), _p1 = new THREE.Vector3(), _d = new THREE.Vector3(), _n = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(), _mid = new THREE.Vector3();
const _zero = new THREE.Matrix4().makeScale(0, 0, 0);

/* ───── texture dùng chung (vẽ canvas một lần): quầng sáng · sao 4 cánh · khói mềm ───── */
let TX: { glow: THREE.Texture; star: THREE.Texture; smoke: THREE.Texture } | null = null;
function tex() {
  if (TX) return TX;
  const mk = (draw: (g: CanvasRenderingContext2D) => void) => { const c = document.createElement("canvas"); c.width = c.height = 64; draw(c.getContext("2d")!); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const radial = (g: CanvasRenderingContext2D, stops: [number, number][]) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); for (const [o, a] of stops) r.addColorStop(o, `rgba(255,255,255,${a})`); g.fillStyle = r; g.fillRect(0, 0, 64, 64); };
  TX = {
    glow: mk((g) => radial(g, [[0, 1], [0.25, 0.55], [0.6, 0.14], [1, 0]])),
    smoke: mk((g) => radial(g, [[0, 0.75], [0.5, 0.32], [1, 0]])),
    star: mk((g) => {
      radial(g, [[0, 0.9], [0.18, 0.35], [0.4, 0]]);
      g.fillStyle = "rgba(255,255,255,.95)"; g.beginPath(); g.moveTo(32, 2); g.lineTo(36, 28); g.lineTo(62, 32); g.lineTo(36, 36); g.lineTo(32, 62); g.lineTo(28, 36); g.lineTo(2, 32); g.lineTo(28, 28); g.closePath(); g.fill();
    }),
  };
  return TX;
}

/** LỬA kiểu bộ ngựa lửa (horseGear.ts): mỗi lưỡi là một ỐNG THON 3D (9 hàng × 7 cạnh) đung đưa trong không gian thật, cộng sáng; lõi sáng ở gốc → màu giữa → sẫm ở ngọn.
 *  Cả cụm lưỡi lửa chung MỘT mesh (1 draw call). `colors` = [ngọn, giữa, lõi gốc]. Toạ độ PX trong hệ đầu. */
function flameMesh(list: Tongue[], colors: [number, number, number], speed: number) {
  const NR = 9, NS = 7, n = list.length * NR * NS, pos = new Float32Array(n * 3), aT = new Float32Array(n), aAng = new Float32Array(n), aDir = new Float32Array(n * 3), aP = new Float32Array(n * 4), aHot = new Float32Array(n), ix: number[] = [];
  list.forEach((f, fi) => {
    for (let r = 0; r < NR; r++) for (let s = 0; s < NS; s++) {
      const j = (fi * NR + r) * NS + s; aT[j] = r / (NR - 1); aAng[j] = (s / NS) * Math.PI * 2;
      pos.set(f.p, j * 3); aDir.set(f.d, j * 3); aP.set([f.L, f.W, f.ph ?? fi * 2.399, f.sw ?? 0.18], j * 4); aHot[j] = f.hot ?? 1;
    }
    for (let r = 0; r < NR - 1; r++) for (let s = 0; s < NS; s++) { const s2 = (s + 1) % NS, a = (fi * NR + r) * NS, b = a + NS; ix.push(a + s, a + s2, b + s, a + s2, b + s2, b + s); }
  });
  const g = new THREE.BufferGeometry();
  for (const [k, a, size] of [["position", pos, 3], ["aT", aT, 1], ["aAng", aAng, 1], ["aDir", aDir, 3], ["aP", aP, 4], ["aHot", aHot, 1]] as [string, Float32Array, number][]) g.setAttribute(k, new THREE.BufferAttribute(a, size));
  g.setIndex(ix);
  const uT = { value: 0 };
  const m = new THREE.ShaderMaterial({
    uniforms: { uT, uTip: { value: new THREE.Color(colors[0]) }, uMid: { value: new THREE.Color(colors[1]) }, uCore: { value: new THREE.Color(colors[2]) } },
    vertexShader: `uniform float uT; attribute float aT, aAng, aHot; attribute vec3 aDir; attribute vec4 aP; varying float vK, vF, vHot;
      void main() {
        float k = aT, L = aP.x * (0.9 + 0.1 * sin(uT * 7.0 + aP.z) + 0.07 * sin(uT * 12.3 + aP.z * 1.9) + 0.03), ph = aP.z + uT * 2.4;
        vec3 d = normalize(aDir), h = abs(d.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), a = normalize(cross(d, h)), b = cross(d, a);
        vec3 p = position + d * L * k; p.y += L * 0.14 * k * k;
        float sw = aP.w * L * k;
        p += a * sin(ph + k * 5.0) * sw + b * (cos(ph * 0.83 + k * 4.1 + 1.3) + 0.35 * sin(ph * 1.7 + k * 7.0)) * sw * 0.8;
        float w = aP.y * 1.5 * pow(max(1.0 - k, 0.0), 0.6) * (1.0 + 0.12 * sin(ph * 2.0 + k * 9.0)) * (0.2 + 0.8 * smoothstep(0.0, 0.25, k));
        vec3 n = a * cos(aAng) + b * sin(aAng);
        vec4 mv = modelViewMatrix * vec4(p + n * w * 0.5, 1.0);
        vF = abs(dot(normalize(mat3(modelViewMatrix) * n), normalize(-mv.xyz)));
        gl_Position = projectionMatrix * mv; vK = k; vHot = aHot;
      }`,
    fragmentShader: `uniform vec3 uCore, uMid, uTip; varying float vK, vF, vHot;
      void main() {
        float a = pow(1.0 - vK, 1.2) * vHot, b = max(0.0, 1.0 - abs(2.0 * vK - 0.8)) * 0.5 * vHot, c = vK * 0.55 * vHot;
        float edge = 0.18 + 0.82 * pow(vF, 0.8), hot = pow(vF, 3.0) * (1.0 - 0.6 * vK) * vHot;
        vec3 col = (uCore * (a * 0.65 + hot * 0.45) + uMid * b + uTip * c) * 1.3 * (1.0 - 0.5 * vK) * edge; col = 1.0 - exp(-col * 1.15);
        gl_FragColor = vec4(col, clamp(max(col.r, max(col.g, col.b)), 0.0, 1.0));
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 4;
  return { mesh, m, tick: (t: number) => { uT.value = t * speed; } };
}

/* ═════════════ BỘ DỰNG HIỆU ỨNG (một bản cho mỗi cái nón) ═════════════ */
export class HatFxBuilder implements HatFx {
  readonly root = new THREE.Group();
  readonly mats: THREE.Material[] = [];
  private fxs: ((t: number) => void)[] = [];
  private rnd = rng(9173);
  private breath: { lo: number; hi: number; speed: number; rainbow: boolean } | null = null;
  constructor() { this.root.name = "hatFx"; this.root.userData.noFrame = true; }   // noFrame: ảnh xem trước ở chợ không tính hào quang vào khung hình (itemThumb.ts)
  get empty() { return this.fxs.length === 0 && !this.breath; }

  private put<T extends THREE.Object3D>(o: T, p?: V3) { if (p) o.position.set(p[0], p[1], p[2]); this.root.add(o); return o; }
  private basic(color: number, o: THREE.MeshBasicMaterialParameters = {}) { const m = new THREE.MeshBasicMaterial({ color, toneMapped: false, ...o }); this.mats.push(m); return m; }
  private sprite(map: THREE.Texture, color: number, op: number, additive = true) {
    const m = new THREE.SpriteMaterial({ map, color, transparent: true, opacity: op, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: false }); this.mats.push(m); return m;
  }

  halo(color: number, size: number, op: number, o: { at?: V3; pulse?: number; speed?: number; rainbow?: boolean } = {}) {
    const m = this.sprite(tex().glow, color, op), sp = this.put(new THREE.Sprite(m), o.at ?? [0, 5.5, -0.6]); sp.scale.setScalar(size);
    const ph = this.rnd() * 6.28, pulse = o.pulse ?? 0.3, speed = o.speed ?? 2.2;
    this.fxs.push((t) => { m.opacity = op * (1 - pulse + pulse * (0.5 + 0.5 * Math.sin(t * speed + ph))); if (o.rainbow) m.color.setHSL((t * 0.18) % 1, 1, 0.6); });
  }

  emitter(o: Parameters<HatFx["emitter"]>[0]) {
    const T = tex()[o.map], sps: { sp: THREE.Sprite; ph: number; ox: number; oy: number; oz: number; sw: number }[] = [];
    for (let i = 0; i < o.n; i++) {
      const m = this.sprite(T, o.color, 0, o.additive !== false), sp = this.put(new THREE.Sprite(m)), r = this.rnd;
      let ox = (r() - 0.5) * 2 * o.spread[0], oz = (r() - 0.5) * 2 * o.spread[2];
      if (o.ring) { const a = r() * 6.2832; ox = Math.cos(a) * o.ring + ox * 0.25; oz = Math.sin(a) * o.ring * 0.92 + oz * 0.25; }
      sps.push({ sp, ph: i / o.n + r() * 0.08, ox, oy: (r() - 0.5) * 2 * o.spread[1], oz, sw: r() * 6.28 });
    }
    this.fxs.push((t) => {
      for (const s of sps) {
        const u = (t / o.life + s.ph) % 1, sway = (o.sway ?? 0.12) * Math.sin(t * 2.3 + s.sw);
        s.sp.position.set(o.origin[0] + s.ox + o.dir[0] * u + sway, o.origin[1] + s.oy + o.dir[1] * u, o.origin[2] + s.oz + o.dir[2] * u);
        const m = s.sp.material as THREE.SpriteMaterial; let a = Math.sin(Math.PI * u); if (o.twinkle) a *= 0.55 + 0.45 * Math.sin(t * 9 + s.sw * 3);
        m.opacity = o.op * a; s.sp.scale.setScalar(o.size * (1 + (o.grow ?? 0) * u)); if (o.rainbow) m.color.setHSL((t * 0.2 + s.ph) % 1, 1, 0.65);
      }
    });
  }

  flames(o: Parameters<HatFx["flames"]>[0]) {
    const list: Tongue[] = [];
    for (let i = 0; i < o.n; i++) {
      const a = o.n === 1 ? 0 : (i / o.n) * 6.2832, hk = o.n === 1 ? 1 : 0.72 + 0.5 * (((i * 37) % 5) / 4), L = o.n === 1 ? 0 : (o.lean ?? 0.22);
      list.push({ p: [o.at[0] + Math.cos(a) * o.ring, o.at[1], o.at[2] + Math.sin(a) * o.ring * 0.92], d: [Math.cos(a) * L, 1, Math.sin(a) * L - 0.3], L: o.h * hk, W: o.w * hk });
    }
    this.tongues(list, o.colors, (o.speed ?? 6) / 6);
  }

  tongues(list: Tongue[], colors: [number, number, number], speed = 1) {
    const f = flameMesh(list, colors, speed); this.mats.push(f.m); this.put(f.mesh); this.fxs.push(f.tick);
  }

  arcs(o: Parameters<HatFx["arcs"]>[0]) {
    const per = Math.max(3, o.segs ?? 7), count = o.n * per * 2, rate = o.rate ?? 14, chance = o.chance ?? 0.75, jit = o.jitter ?? 0.5, thick = o.thick ?? 0.07;
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), this.basic(0xffffff, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), count);
    im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const core = new THREE.Color(mixC(o.color, 0xffffff, 0.6)), glow = new THREE.Color(o.color).multiplyScalar(0.55);
    for (let a = 0; a < o.n; a++) for (let i = 0; i < per; i++) { im.setColorAt(a * per * 2 + i, core); im.setColorAt(a * per * 2 + per + i, glow); im.setMatrixAt(a * per * 2 + i, _zero); im.setMatrixAt(a * per * 2 + per + i, _zero); }
    this.put(im);
    const last = new Array<number>(o.n).fill(-1), pts = Array.from({ length: per + 1 }, () => new THREE.Vector3()); let first = true;
    this.fxs.push((t) => {
      let changed = false;
      for (let a = 0; a < o.n; a++) {
        const tick = Math.floor(t * rate + a * 3.7); if (tick === last[a]) continue; last[a] = tick; changed = true;
        const rr = rng(tick * 31 + a * 131 + 7), base = a * per * 2;
        if (!first && rr() > chance) { for (let i = 0; i < per * 2; i++) im.setMatrixAt(base + i, _zero); continue; }
        const A = o.a(rr), B = o.b(rr); _p0.set(A[0], A[1], A[2]); _p1.set(B[0], B[1], B[2]);
        _d.subVectors(_p1, _p0); _n.set(rr() - 0.5, rr() - 0.5, rr() - 0.5).cross(_d).normalize();
        for (let i = 0; i <= per; i++) { const u = i / per, j = i === 0 || i === per ? 0 : jit * Math.sin(Math.PI * u) * 1.4; pts[i].lerpVectors(_p0, _p1, u).addScaledVector(_n, (rr() - 0.5) * 2 * j).add(_s.set((rr() - 0.5) * j, (rr() - 0.5) * j, (rr() - 0.5) * j)); }
        for (let i = 0; i < per; i++) {
          _d.subVectors(pts[i + 1], pts[i]); const len = _d.length() + 0.02; _mid.copy(pts[i]).addScaledVector(_d, 0.5); _q.setFromUnitVectors(_up, _d.normalize());
          im.setMatrixAt(base + i, _m.compose(_mid, _q, _s.set(thick, len, thick)));
          im.setMatrixAt(base + per + i, _m.compose(_mid, _q, _s.set(thick * 2.8, len, thick * 2.8)));
        }
      }
      first = false;
      if (changed) im.instanceMatrix.needsUpdate = true;
    });
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
  }

  orbit(o: Parameters<HatFx["orbit"]>[0]) {
    const n = o.n ?? 1, R = o.orbit ?? 0, rz = o.rz ?? 0.92, os = o.orbitSpeed ?? 0.6, additive = o.additive !== false, op = o.opacity ?? 1, rot = o.rot ?? [0, 0, 0], sc = o.scale ?? 1;
    const mk = () => this.basic(o.color, { transparent: additive || op < 1, opacity: op, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: !additive, side: THREE.DoubleSide });
    const shared = o.rainbow ? null : mk(), items: { m: THREE.Mesh; ph: number }[] = [];
    for (let i = 0; i < n; i++) {
      const m = this.put(new THREE.Mesh(o.geo, shared ?? mk()), o.at); m.scale.setScalar(sc); m.rotation.set(rot[0], rot[1], rot[2]); m.frustumCulled = false; items.push({ m, ph: this.rnd() * 6.28 });
    }
    this.fxs.push((t) => {
      items.forEach((it, i) => {
        const a = (i / n) * 6.2832 + t * os, bob = o.bob ? o.bob[0] * Math.sin(t * o.bob[1] + it.ph) : 0;
        it.m.position.set(o.at[0] + Math.cos(a) * R, o.at[1] + bob, o.at[2] + Math.sin(a) * R * rz);
        if (o.spin) it.m.rotation.set(rot[0] + t * o.spin[0] + it.ph, rot[1] + t * o.spin[1], rot[2] + t * o.spin[2]);
        const mm = it.m.material as THREE.MeshBasicMaterial;
        if (o.rainbow) mm.color.setHSL((t * 0.2 + i / n) % 1, 1, 0.6);
        if (o.flicker) mm.opacity = op * (1 - o.flicker + o.flicker * (0.5 + 0.5 * Math.sin(t * 13 + it.ph * 3)));
      });
    });
  }

  breathe(lo: number, hi: number, speed: number, rainbow = false) { this.breath = { lo, hi, speed, rainbow }; }

  /** Chốt: trả về trạng thái để đăng ký vào vòng lặp (null = nón không có hiệu ứng nào). `em` = vật liệu phần tự phát sáng của đầu (nếu có). */
  finish(em?: THREE.MeshBasicMaterial): HatFxState | null {
    if (this.empty) return null;
    const fxs = this.fxs, b = this.breath;
    const st: HatFxState = {
      root: this.root, emissive: em, dead: false,
      update(t) {
        for (const f of fxs) f(t);
        if (em && b) { const k = b.lo + (b.hi - b.lo) * (0.5 + 0.5 * Math.sin(t * b.speed)); if (b.rainbow) em.color.setHSL((t * 0.18) % 1, 0.8, 0.55).multiplyScalar(k * 1.5); else em.color.setScalar(k); }
      },
    };
    st.update(0.9);   // khung hình đầu tiên (và ảnh xem trước ở chợ) đã có đủ hạt / lửa / tia điện
    register(st); return st;
  }
}

/* ───── vòng lặp chung ───── */
const live: WeakRef<HatFxState>[] = [];
let raf = 0;
/** Có nằm trong một Scene và không bị ẩn không (nhân vật góc nhìn thứ nhất, người chơi ở xa bị ẩn… → khỏi tốn công cập nhật). */
function shown(o: THREE.Object3D) { for (let p: THREE.Object3D | null = o; p; p = p.parent) { if (!p.visible) return false; if ((p as THREE.Scene).isScene) return true; } return false; }
function loop() {
  raf = 0; const t = performance.now() / 1000;
  for (let i = live.length - 1; i >= 0; i--) { const s = live[i].deref(); if (!s || s.dead) { live.splice(i, 1); continue; } if (shown(s.root)) s.update(t); }
  if (live.length && typeof requestAnimationFrame === "function") raf = requestAnimationFrame(loop);
}
function register(st: HatFxState) {
  if (typeof requestAnimationFrame !== "function" || typeof WeakRef === "undefined") return;
  live.push(new WeakRef(st)); if (!raf) raf = requestAnimationFrame(loop);
}

/** Tắt hiệu ứng của nón trên đầu `head` (nhân vật chết: xác không bốc lửa / giật điện nữa; phần tự phát sáng mờ đi). An toàn khi gọi nhiều lần hoặc khi đầu không có nón hiệu ứng. */
export function silenceHatFx(head: THREE.Object3D | undefined) {
  const s = head?.userData.hatFx as HatFxState | undefined; if (!s) return;
  s.dead = true; s.root.visible = false; s.emissive?.color.setScalar(0.3);
}
