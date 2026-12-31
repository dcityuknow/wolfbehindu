import { SCREAM_SND } from "./world/screamSounds";
import { HORSE_SND } from "./world/horseSounds";
/** Âm thanh tổng hợp bằng WebAudio (không cần file mp3). Mọi hàm bọc try/catch: không có âm thanh vẫn chơi được. */
let ac: AudioContext | null = null, nb: AudioBuffer | null = null;
function A(): AudioContext {
  if (!ac) { const C = window.AudioContext || (window as any).webkitAudioContext; ac = new C(); }
  if (ac!.state === "suspended") void ac!.resume();
  return ac!;
}
/** Dùng chung AudioContext của game (cuộc họp: giọng nói nhiều người cùng lúc). */
export const audioCtx = () => A();
function noise(a: AudioContext) {
  if (nb) return nb;
  nb = a.createBuffer(1, a.sampleRate, a.sampleRate);
  const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return nb;
}
let VOL = 1;
function hiss(freq: number, dur: number, vol: number, type: BiquadFilterType = "lowpass", delay = 0) {
  const a = A(), s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime + delay;
  s.buffer = noise(a); f.type = type; f.frequency.value = freq;
  g.gain.setValueAtTime(vol * VOL, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(a.destination); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.03);
}
function thump(f0: number, f1: number, dur: number, vol: number, delay = 0) {
  const a = A(), o = a.createOscillator(), g = a.createGain(), t = a.currentTime + delay;
  o.type = "sine"; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(vol * VOL, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.03);
}
const safe = <T extends unknown[]>(f: (...a: T) => void) => (...a: T) => { try { f(...a); } catch { /* không có audio */ } };

/* ───────────── Tiếng ngựa: mẫu mp3 render sẵn (world/horseSounds.ts), giải mã một lần ───────────── */
const hBuf: Record<string, AudioBuffer> = {}; let hLoading = false;
export function warmHorseVoices() {
  if (hLoading) return; hLoading = true;
  try {
    const a = A();
    for (const [k, b64] of Object.entries(HORSE_SND)) {
      const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      a.decodeAudioData(u.buffer).then((b) => { hBuf[k] = b; }).catch(() => {});
    }
  } catch { hLoading = false; }
}
const sBuf: Record<string, AudioBuffer> = {}; let sLoading = false;
export function warmScreams() {
  if (sLoading) return; sLoading = true;
  try {
    const a = A();
    for (const [k, b64] of Object.entries(SCREAM_SND)) {
      const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      a.decodeAudioData(u.buffer).then((b) => { sBuf[k] = b; }).catch(() => {});
    }
  } catch { sLoading = false; }
}
/** Phát một tiếng ngựa. vol 0..1 · pan -1..1 (trái/phải) · rate = cao độ/tốc độ. Trả về thời lượng (giây), 0 nếu chưa sẵn sàng. */
export function horseVoice(name: string, vol = 1, pan = 0, rate = 1): number {
  try {
    warmHorseVoices(); const b = hBuf[name]; if (!b) return 0;
    const a = A(), s = a.createBufferSource(), g = a.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = Math.max(0, vol) * VOL;
    s.connect(g);
    if (a.createStereoPanner) { const p = a.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(a.destination); } else g.connect(a.destination);
    s.start(); return b.duration / rate;
  } catch { return 0; }
}

/* ───────────── Âm thanh súng / lựu đạn: lấy nguyên từ game tham khảo (src/engine/sound.js) ───────────── */
const GUN_VOL = 1;        // to/nhỏ tiếng súng ngắn + AK (như game tham khảo)
const SNIPER_VOL = 0.85;  // to/nhỏ tiếng súng ngắm
let gb: GainNode | null = null, bm: { comp: DynamicsCompressorNode; send: GainNode } | null = null, nb2: AudioBuffer | null = null;
function noise2(a: AudioContext) {
  if (nb2) return nb2;
  nb2 = a.createBuffer(1, a.sampleRate * 2, a.sampleRate);
  const d = nb2.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return nb2;
}
/** Bíp đơn giản (hàm snd() của game tham khảo): tần số giảm dần về 40Hz. */
function snd(f: number, d: number, type: OscillatorType = "square", v = 0.05) {
  const a = A(), o = a.createOscillator(), g = a.createGain(), n = a.currentTime;
  o.type = type; o.frequency.setValueAtTime(f, n); o.frequency.exponentialRampToValueAtTime(40, n + d);
  g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(0.001, n + d);
  o.connect(g); g.connect(a.destination); o.start(); o.stop(n + d);
}
/** Bus súng: bộ nén để tiếng to mà không vỡ. */
function gunBus(a: AudioContext) {
  if (gb) return gb;
  const c = a.createDynamicsCompressor(); c.threshold.value = -10; c.ratio.value = 8; c.attack.value = 0.001; c.release.value = 0.12;
  const g = a.createGain(); g.gain.value = GUN_VOL; g.connect(c); c.connect(a.destination);
  return (gb = g);
}
/** Bus nổ: bộ nén + vang vọng 3 giây + dội lặp. */
function boomBus(a: AudioContext) {
  if (bm) return bm;
  const comp = a.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 8; comp.connect(a.destination);
  const n = (a.sampleRate * 3) | 0, ir = a.createBuffer(2, n, a.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3); }
  const cvl = a.createConvolver(); cvl.buffer = ir; const rg = a.createGain(); rg.gain.value = 1.1; cvl.connect(rg); rg.connect(comp);
  const dl = a.createDelay(1), fb = a.createGain(), lp = a.createBiquadFilter(); dl.delayTime.value = 0.23; fb.gain.value = 0.5; lp.type = "lowpass"; lp.frequency.value = 700;
  dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(comp);
  const send = a.createGain(); send.connect(cvl); send.connect(dl);
  return (bm = { comp, send });
}
/** Tiếng súng ngắn / AK của game tham khảo. vol: 1 = to như người chơi bắn. */
function gunShot(rifle: boolean, vol: number) {
  const a = A(), n = a.currentTime, out = a.createGain(), r = 0.95 + Math.random() * 0.1; out.gain.value = vol; out.connect(gunBus(a));
  const s = a.createBufferSource(), fl = a.createBiquadFilter(), ng = a.createGain(), nd = rifle ? 0.09 : 0.12;
  s.buffer = noise2(a); fl.type = "bandpass"; fl.Q.value = 0.8; fl.frequency.setValueAtTime((rifle ? 2000 : 2500) * r, n); fl.frequency.exponentialRampToValueAtTime(500, n + nd);
  ng.gain.setValueAtTime(rifle ? 0.9 : 1, n); ng.gain.exponentialRampToValueAtTime(0.001, n + nd); s.connect(fl); fl.connect(ng); ng.connect(out); s.start(n, Math.random() * 1.5); s.stop(n + nd + 0.02);
  const tone = (ty: OscillatorType, f0: number, f1: number, d: number, v: number) => {
    const o = a.createOscillator(), g = a.createGain(); o.type = ty; o.frequency.setValueAtTime(f0, n); o.frequency.exponentialRampToValueAtTime(f1, n + d);
    g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(0.001, n + d); o.connect(g); g.connect(out); o.start(n); o.stop(n + d + 0.02);
  };
  tone("square", (rifle ? 420 : 520) * r, 80, rifle ? 0.1 : 0.11, 0.32);   // tiếng nổ chính
  tone("sine", (rifle ? 130 : 160) * r, 45, 0.14, 0.9);                    // cú giật trầm
}
/** Tiếng súng ngắm của game tham khảo: nổ giòn + ục trầm + vang vọng. */
function sniperShot(vol: number) {
  const a = A(), B = boomBus(a), n = a.currentTime, bus = a.createGain(); bus.gain.value = 1.2 * SNIPER_VOL * vol;
  const sg = a.createGain(); sg.gain.value = 0.8; bus.connect(B.comp); bus.connect(sg); sg.connect(B.send);
  const ns = a.createBufferSource(), hp = a.createBiquadFilter(), lp = a.createBiquadFilter(), ng = a.createGain();
  ns.buffer = noise2(a); hp.type = "highpass"; hp.frequency.value = 500; lp.type = "lowpass";
  lp.frequency.setValueAtTime(7000, n); lp.frequency.exponentialRampToValueAtTime(250, n + 0.7);
  ng.gain.setValueAtTime(1.4, n); ng.gain.exponentialRampToValueAtTime(0.001, n + 0.8);
  ns.connect(hp); hp.connect(lp); lp.connect(ng); ng.connect(bus); ns.start(n); ns.stop(n + 0.8);
  const tone = (ty: OscillatorType, f0: number, f1: number, d: number, v: number) => {
    const o = a.createOscillator(), g = a.createGain(); o.type = ty; o.frequency.setValueAtTime(f0, n); o.frequency.exponentialRampToValueAtTime(f1, n + d * 0.85);
    g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(0.001, n + d); o.connect(g); g.connect(bus); o.start(n); o.stop(n + d);
  };
  tone("sine", 150, 30, 0.9, 1.5); tone("sawtooth", 900, 70, 0.14, 0.7); tone("square", 320, 50, 0.35, 0.3);
}
/** Tiếng nổ lựu đạn của game tham khảo: nhiều lớp + vang vọng. dist = khoảng cách tới người nghe (m). */
function boom(dist: number, range = 90) {
  if (dist >= range) return;   // nổ quá xa: không nghe gì (range = Infinity cho cảnh kịch bản: nghe toàn đảo)
  const a = A(), B = boomBus(a), n = a.currentTime, bus = a.createGain();
  bus.gain.value = range === Infinity ? 0.3 + 2.2 / (1 + dist / 8) : (2.5 / (1 + dist / 8)) * (1 - dist / range);   // gần thì cực lớn, xa nhỏ dần về 0 ở mép tầm nghe
  bus.connect(B.comp); bus.connect(B.send);
  const ns = a.createBufferSource(), lp = a.createBiquadFilter(), ng = a.createGain(); ns.buffer = noise2(a); lp.type = "lowpass";
  lp.frequency.setValueAtTime(4000, n); lp.frequency.exponentialRampToValueAtTime(90, n + 1.6);
  ng.gain.setValueAtTime(1.3, n); ng.gain.exponentialRampToValueAtTime(0.001, n + 1.8); ns.connect(lp); lp.connect(ng); ng.connect(bus); ns.start(n); ns.stop(n + 1.8);
  const tone = (ty: OscillatorType, f0: number, f1: number, d: number, v: number) => {
    const o = a.createOscillator(), g = a.createGain(); o.type = ty; o.frequency.setValueAtTime(f0, n); o.frequency.exponentialRampToValueAtTime(f1, n + d * 0.85);
    g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(0.001, n + d); o.connect(g); g.connect(bus); o.start(n); o.stop(n + d);
  };
  tone("sine", 120, 26, 1.4, 1.6); tone("sawtooth", 260, 35, 0.5, 0.6);
}

/* ───────────── Âm thanh nước: lấy NGUYÊN từ game tham khảo (src/engine/sound.js: splashSnd · wadeSnd · tiếng đạn/lựu đạn xuống nước · lặn · chết đuối) ───────────── */
function tone2(type: OscillatorType, f0: number, f1: number, dur: number, v: number, t0 = 0) {
  const a = A(), n = a.currentTime + t0, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, n); o.frequency.exponentialRampToValueAtTime(f1, n + dur);
  g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(0.001, n + dur); o.connect(g); g.connect(a.destination); o.start(n); o.stop(n + dur + 0.02);
}
function noiseBurst(kind: BiquadFilterType, f0: number, f1: number, dur: number, v: number, q = 1, t0 = 0) {
  const a = A(), n = a.currentTime + t0, s = a.createBufferSource(), fl = a.createBiquadFilter(), g = a.createGain();
  s.buffer = noise2(a); fl.type = kind; fl.Q.value = q; fl.frequency.setValueAtTime(f0, n); fl.frequency.exponentialRampToValueAtTime(f1, n + dur);
  g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(0.001, n + dur); s.connect(fl); fl.connect(g); g.connect(a.destination); s.start(n, Math.random() * 1.5); s.stop(n + dur + 0.02);
}
/** Chạm nước: "tũm" trầm, mềm (big = rơi/nhảy xuống · false = bước lên bờ, hạt nước nhỏ). k = hệ số to nhỏ (xa thì nhỏ). */
function splashSnd(big: boolean, k0 = 1) {
  const r = 0.94 + Math.random() * 0.12, k = (big ? 1 : 0.55) * k0;
  tone2("sine", 300 * r, 85 * r, 0.2, 0.5 * k, 0);                              // "tũm": âm trầm rơi nhanh
  tone2("sine", 170 * r, 380 * r, 0.13, 0.2 * k, 0.05);                         // bọt khí nhỏ nổi lên "bủm"
  noiseBurst("lowpass", 650, 140, big ? 0.28 : 0.18, 0.3 * k, 0.4, 0);          // nước xao nhẹ, đã lọc mềm
  if (big) tone2("sine", 240 * r, 520 * r, 0.09, 0.09 * k0, 0.16);              // giọt nước rơi lại rất khẽ
}
/** Một nhịp quạt nước / bước lội: "bì - bõm" (bọt nhỏ rồi bọt lớn trầm, âm đi lên như bong bóng nước). */
function wadeSnd(k = 1) {
  const r = 0.88 + Math.random() * 0.24;
  tone2("sine", 210 * r, 480 * r, 0.07, 0.3 * k, 0);                            // "bì": bọt nhỏ
  tone2("sine", 110 * r, 280 * r, 0.17, 0.7 * k, 0.09);                         // "bõm": bọt lớn, trầm
  tone2("sine", 330 * r, 720 * r, 0.06, 0.12 * k, 0.21);                        // giọt nước li ti rơi lại
  noiseBurst("lowpass", 800, 160, 0.24, 0.3 * k, 0.5, 0.02);                    // nước xào xạc, mềm, không chói
}
/** Hệ số to nhỏ theo khoảng cách tới người nghe (game tham khảo dùng loa 3D; ở đây chỉ giảm âm lượng). */
/** Quá tầm nghe thì im hẳn: giữ nguyên tới 50 m rồi nhỏ dần về 0 ở 80 m. */
const nearK = (d: number) => (d >= 80 ? 0 : (2.5 / (1 + d / 8)) * (d <= 50 ? 1 : (80 - d) / 30));

export const sfx = {
  /** Tiếng bắn: pistol / rifle (AK) / sniper, đúng như game tham khảo. v = hệ số to nhỏ (bot ở xa nhỏ hơn). */
  shot: safe((id: string, v: number = 1) => { if (id === "sniper") sniperShot(v); else gunShot(id === "rifle", v); }),
  empty: safe(() => snd(90, 0.05, "square", 0.04)),
  reload: safe((_dur: number) => snd(300, 0.15, "sine", 0.05)),
  swap: safe(() => hiss(3000, 0.05, 0.22, "bandpass")),
  /** chém / skill cận chiến: mỗi loại vũ khí một cao độ (kiếm, đao, lưỡi hái, dao găm, thương) */
  melee: safe((i: number, skill: boolean, vol: number) => {
    const f = [2600, 1500, 900, 4200, 2000][i] ?? 2000;
    hiss(f, 0.12, 0.35 * vol, "bandpass");
    if (skill) { setTimeout(() => hiss(f * 0.6, 0.35, 0.4 * vol, "bandpass"), 60); setTimeout(() => hiss(f * 1.5, 0.2, 0.25 * vol, "highpass"), 160); }
  }),
  meleeHit: safe((i: number, heavy: boolean, armor = false) => {
    const v = heavy ? 1 : 0.65, ring = [2400, 1400, 900, 3600, 1900][i] ?? 2000;
    if (armor) {   // giáp: "keng" chói, nhiều hoạ âm
      noiseBurst("highpass", 3000, 6000, 0.07, 0.45 * v, 0.7, 0);
      for (const h of [1, 1.51, 2.27]) tone2("square", ring * h, ring * h * 0.97, heavy ? 0.3 : 0.18, 0.05 * v, 0);
      return;
    }
    thump(heavy ? 130 : 190, 45, heavy ? 0.18 : 0.1, 0.45 * v);            // thịt
    noiseBurst("lowpass", 1400, 250, 0.14, 0.4 * v, 0.8, 0);
    tone2("triangle", ring, ring * 0.92, heavy ? 0.22 : 0.1, 0.05 * v, 0.01);
  }),
  roll: safe(() => { hiss(700, 0.22, 0.35, "lowpass"); thump(160, 70, 0.12, 0.3, 0.3); }),   // vút gió + tiếp đất
  pin: safe(() => snd(240, 0.08, "sine", 0.03)),            // giật chốt lựu đạn (game tham khảo)
  /** Kính vỡ: "xoảng" chói rồi loạt mảnh kính rơi leng keng. v = hệ số to nhỏ (xa thì nhỏ). */
  glassBreak: safe((v: number = 1) => {
    noiseBurst("highpass", 2600, 7000, 0.22, 0.5 * v, 0.7, 0);
    noiseBurst("bandpass", 4200, 2200, 0.35, 0.25 * v, 1.2, 0.02);
    tone2("sine", 3100, 2400, 0.09, 0.16 * v, 0);
    for (let i = 0; i < 7; i++) { const f = 2200 + Math.random() * 4200; tone2("sine", f, f * 0.93, 0.05 + Math.random() * 0.09, (0.05 + Math.random() * 0.06) * v, 0.05 + Math.random() * 0.6); }
  }),
  /** Ghế gỗ gãy: "rắc" khô + thịch trầm + vài mảnh gỗ rơi lách cách. */
  woodBreak: safe((v: number = 1) => {
    noiseBurst("bandpass", 1800, 420, 0.12, 0.55 * v, 1.4, 0);
    tone2("triangle", 190, 70, 0.14, 0.4 * v, 0.01);
    noiseBurst("lowpass", 700, 150, 0.22, 0.35 * v, 0.6, 0.03);
    for (let i = 0; i < 3; i++) tone2("square", 520 + Math.random() * 380, 200, 0.03, 0.05 * v, 0.1 + i * 0.07 + Math.random() * 0.05);
  }),
  nadeThrow: safe((dist: number = 0) => { const k = dist <= 0 ? 1 : nearK(dist) / 2.5; if (k > 0.02) snd(300, 0.1, "sine", 0.04 * k); }),   // vung tay ném (bot ở xa: nhỏ / im)
  nadeLaunch: safe(() => snd(200, 0.12, "sine", 0.05)),     // lựu đạn rời tay
  hit: safe(() => thump(900, 400, 0.06, 0.18)),
  /** Ngựa: thu phục (chuông ngân lên) · hí (kêu đau / hoảng) · vó (một nhịp gõ đất) */
  tame: safe(() => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.5, 0.1, "sine", i * 0.11)); thump(110, 60, 0.3, 0.35, 0.4); }),
  neigh: safe((v: number = 1) => { if (!horseVoice(v > 1 ? "neigh_long" : "neigh_mid", Math.min(1, 0.8 * v))) { snd(1500, 0.38, "sawtooth", 0.05 * v); snd(900, 0.5, "triangle", 0.05 * v); hiss(2200, 0.3, 0.12 * v, "bandpass"); } }),   // mẫu hí render sẵn; chưa giải mã xong thì dùng tiếng tổng hợp cũ
  fall: safe(() => { thump(120, 38, 0.3, 0.7); hiss(260, 0.3, 0.4); }),   // thân ngựa đổ xuống đất
  hoof: safe((v: number = 1) => { thump(190, 70, 0.07, 0.3 * v); hiss(700, 0.05, 0.14 * v, "lowpass", 0.02); }),
  /** Nước (từ game tham khảo): xuống/lên nước, quạt nước, lặn, bong bóng, đạn/lựu đạn rơi xuống nước, chết đuối. */
  splash: safe((big: boolean = true, k: number = 1) => splashSnd(big, k)),
  wade: safe((k: number = 1) => wadeSnd(k)),
  dive: safe(() => snd(150, 0.25, "sine", 0.05)),                                        // đầu chìm xuống dưới mặt nước
  bubble: safe(() => tone2("sine", 380 + Math.random() * 260, 980, 0.05, 0.045)),        // bong bóng khí nổi lên khi lặn
  waterShot: safe((dist: number = 0) => { const k = nearK(dist); if (k <= 0) return; snd(650, 0.08, "sine", 0.12 * k); snd(260, 0.16, "triangle", 0.1 * k); }),   // đạn chạm mặt nước
  waterBlast: safe((dist: number = 0) => { const k = nearK(dist); if (k <= 0) return; splashSnd(true, Math.min(1.6, k)); snd(220, 0.3, "sine", 0.14 * k); snd(120, 0.5, "triangle", 0.12 * k); }),   // lựu đạn nổ dưới nước
  drown: safe(() => snd(110, 0.3, "sawtooth", 0.07)),                                      // hết hơi, bị mất máu
  explode: safe((dist: number = 0) => boom(dist)),
  ignite: safe((dist: number = 0) => { const k = nearK(dist); if (k <= 0) return; hiss(900, 0.7, 0.2 * k, "lowpass"); thump(110, 55, 0.25, 0.14 * k, 0); }),   // cây bắt lửa: vụt + trầm
  crackle: safe((v: number = 1) => { hiss(1500 + Math.random() * 2600, 0.02 + Math.random() * 0.05, 0.1 * v, "bandpass"); }),            // lửa tí tách
  /** Footstep: v = loudness 0..1 (bots far away are quieter). Soft thud + a little crunch. */
  step: safe((v: number = 1) => { hiss(520 + Math.random() * 220, 0.06, 0.2 * v, "lowpass"); thump(125 + Math.random() * 30, 62, 0.055, 0.2 * v); }),
  /** Lỗ đen mở: tiếng hút trầm dần + rít lên. */
  warp: safe((v: number = 1) => {
    tone2("sine", 420, 45, 0.9, 0.3 * v, 0); tone2("sawtooth", 90, 700, 0.7, 0.07 * v, 0.1);
    noiseBurst("bandpass", 300, 3200, 0.9, 0.3 * v, 2, 0);
  }),
  /** Emergency siren (body found / meeting called): 4 rising-falling wails. */
  siren: safe(() => {
    const a = A(), o = a.createOscillator(), f = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime;
    o.type = "sawtooth"; f.type = "lowpass"; f.frequency.value = 2400;
    for (let k = 0; k < 4; k++) { const b = t + k * 0.56; o.frequency.setValueAtTime(600, b); o.frequency.exponentialRampToValueAtTime(1000, b + 0.28); o.frequency.exponentialRampToValueAtTime(600, b + 0.56); }
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.2 * VOL, t + 0.05); g.gain.setValueAtTime(0.2 * VOL, t + 2.0); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.3);
    o.connect(f); f.connect(g); g.connect(a.destination); o.start(t); o.stop(t + 2.4);
  }),
  /** Murder sting: low thump + two clashing notes (minor second) + a hiss. */
  kill: safe(() => { thump(150, 38, 0.4, 1); hiss(3200, 0.12, 0.5, "highpass"); tone(233, 0.9, 0.14, "sawtooth", 0.04); tone(247, 0.9, 0.14, "sawtooth", 0.04); }),
  coin: safe(() => { tone(1320, 0.09, 0.12, "sine"); tone(1760, 0.22, 0.1, "sine", 0.07); }),
  will: safe(() => { tone(196, 1.3, 0.13, "sine"); tone(294, 1.1, 0.07, "sine", 0.12); }),
  tick: safe(() => tone(980, 0.05, 0.06, "sine")),
};

/** Âm thanh cho cảnh mở đầu: bíp của kẻ nội gián, tim đập, sấm, dù bung, rừng đêm + tiếng nền (động cơ / gió / mưa) chạy vòng lặp. */
let amb: { lo: GainNode; lof: BiquadFilterNode; hi: GainNode; hif: BiquadFilterNode; s1: AudioBufferSourceNode; s2: AudioBufferSourceNode } | null = null;
const tone = (f: number, dur: number, vol: number, type: OscillatorType = "square", delay = 0) => {
  const a = A(), o = a.createOscillator(), g = a.createGain(), t = a.currentTime + delay;
  o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.03);
};
/** Tiếng HÉT của nhân vật khi rơi không dù: sawtooth + vuông trượt cao độ (lên rồi trôi xuống), rung vibrato, 3 formant "AAA", nhiễu hơi thở, méo nhẹ cho khàn. Dừng bằng screamStop() (lúc chạm đất). */
let scr: { stop: () => void } | null = null;
const screamStopNow = () => { if (!scr) return; const s = scr; scr = null; s.stop(); };
export const cineSfx = {
  static: safe((d: number, v: number = 0.5) => hiss(2600, d, v, "highpass")),
  scream: safe((dur: number = 12, vol: number = 1, voice: number = 0) => {
    screamStopNow(); warmScreams();
    const pool = Object.keys(sBuf).filter((k) => k === "s" + voice || k.startsWith("s" + voice + "_")), pk = pool[(Math.random() * pool.length) | 0] ?? "s0_0", buf = sBuf[pk] ?? sBuf["s0"] ?? sBuf["s0_0"];
    if (buf) {
      const a = A(), s = a.createBufferSource(), g = a.createGain(); s.buffer = buf; g.gain.value = 0.8 * vol * VOL; s.connect(g); g.connect(a.destination); s.start();
      const stop = () => { const n2 = a.currentTime; g.gain.cancelScheduledValues(n2); g.gain.setTargetAtTime(0, n2, 0.04); setTimeout(() => { try { s.stop(); } catch { /* đã dừng */ } try { g.disconnect(); } catch { /* */ } }, 300); };
      scr = { stop }; setTimeout(() => { if (scr && scr.stop === stop) screamStopNow(); }, dur * 1000);
      return;
    }
    const a = A(), t = a.currentTime, out = a.createGain(), ws = a.createWaveShaper(), mix = a.createGain(), vib = a.createOscillator(), vg = a.createGain(), srcs: AudioScheduledSourceNode[] = [vib];
    const k = 28, cv = new Float32Array(257); for (let i = 0; i < 257; i++) { const x = (i / 128) - 1; cv[i] = Math.tanh(x * k * 0.1) ; } ws.curve = cv;
    vib.frequency.setValueAtTime(5.5, t); vib.frequency.linearRampToValueAtTime(8.5, t + 3); vg.gain.value = 16; vib.connect(vg);
    for (const [type, det] of [["sawtooth", 0], ["square", 7]] as [OscillatorType, number][]) {
      const o = a.createOscillator(); o.type = type; o.detune.value = det;
      o.frequency.setValueAtTime(260, t); o.frequency.exponentialRampToValueAtTime(560, t + 0.28); o.frequency.exponentialRampToValueAtTime(500, t + 2.5); o.frequency.exponentialRampToValueAtTime(420, t + Math.max(3, dur));
      vg.connect(o.frequency); const g = a.createGain(); g.gain.value = type === "square" ? 0.35 : 0.8; o.connect(g); g.connect(mix); o.start(t); srcs.push(o);
    }
    for (const [f, q, gv] of [[850, 5, 1.0], [1350, 6, 0.8], [2700, 9, 0.35]] as number[][]) { const bp = a.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = f; bp.Q.value = q; const g = a.createGain(); g.gain.value = gv; mix.connect(bp); bp.connect(g); g.connect(ws); }
    const n = a.createBufferSource(), nf = a.createBiquadFilter(), ng = a.createGain(); n.buffer = noise(a); n.loop = true; nf.type = "bandpass"; nf.frequency.value = 2300; nf.Q.value = 0.8; ng.gain.value = 0.22; n.connect(nf); nf.connect(ng); ng.connect(ws); n.start(t); srcs.push(n);
    const lfo = a.createOscillator(), lg = a.createGain(); lfo.frequency.value = 11; lg.gain.value = 0.08 * vol * VOL; lfo.connect(lg); lg.connect(out.gain); lfo.start(t); srcs.push(lfo);   // run giọng
    ws.connect(out); out.connect(a.destination);
    out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(0.32 * vol * VOL, t + 0.07);
    const stop = () => { const n2 = a.currentTime; out.gain.cancelScheduledValues(n2); out.gain.setTargetAtTime(0, n2, 0.03); setTimeout(() => { for (const x of srcs) { try { x.stop(); } catch { /* đã dừng */ } } try { out.disconnect(); } catch { /* */ } }, 300); };
    scr = { stop }; setTimeout(() => { if (scr && scr.stop === stop) screamStopNow(); }, dur * 1000);
  }),
  screamStop: safe(() => screamStopNow()),
  squelch: safe(() => { hiss(3500, 0.05, 0.35, "bandpass"); tone(1300, 0.04, 0.08, "sine", 0.05); }),   // bấm nút nói bộ đàm
  beep: safe((vol: number = 1) => tone(1760, 0.16, 0.2 * vol)),                                  // tiếng bíp bộ phát tín hiệu (khớp giây 0:08 và 0:58)
  alarm: safe(() => { tone(2400, 0.09, 0.16); tone(2400, 0.09, 0.16, "square", 0.14); }),   // đồng hồ độ cao cảnh báo
  heart: safe(() => { thump(68, 38, 0.2, 0.9); thump(58, 36, 0.22, 0.65, 0.21); }),
  breath: safe(() => { hiss(1400, 0.28, 0.14, "bandpass"); hiss(900, 0.3, 0.1, "bandpass", 0.34); }),   // thở gấp
  cut: safe(() => { thump(85, 42, 0.14, 0.4); hiss(2400, 0.07, 0.2, "highpass"); }),                    // cắt cảnh: bụp + vút nhẹ
  thunder: safe((near: boolean) => { hiss(near ? 1100 : 380, near ? 1.5 : 2.6, near ? 1 : 0.7); thump(near ? 70 : 50, 22, near ? 1.3 : 2, near ? 1 : 0.8); if (near) hiss(4500, 0.12, 0.8, "highpass"); }),
  chute: safe(() => { hiss(900, 0.35, 1, "lowpass"); thump(95, 30, 0.5, 1); hiss(3200, 0.12, 0.7, "bandpass", 0.04); }),
  crack: safe(() => { hiss(2800, 0.05, 0.6, "bandpass"); hiss(1800, 0.07, 0.5, "bandpass", 0.08); hiss(3400, 0.04, 0.5, "bandpass", 0.17); }),
  thud: safe(() => { thump(120, 38, 0.3, 1); hiss(260, 0.35, 0.7); }),
  /** RẦM: rơi từ trên cao xuống đất không dù — cực to, trầm, kéo dài (nhiều lớp: đập chát, trầm dội, đất xào xạc, rung dư âm). */
  slam: safe(() => { hiss(3000, 0.12, 1.2, "bandpass"); thump(70, 22, 1.2, 2.0); thump(125, 35, 0.7, 1.7, 0.005); hiss(700, 1.1, 1.7, "lowpass"); thump(46, 20, 1.9, 1.5, 0.1); hiss(1800, 0.45, 0.8, "bandpass", 0.05); hiss(260, 1.6, 0.9, "lowpass", 0.2); }),
  /** Nảy / lăn lốc trên đất (k: 0..1 theo lực đập). */
  bounce: safe((k: number = 1) => { thump(100, 30, 0.55, 1.4 * k); hiss(600, 0.5, 1.1 * k, "lowpass"); hiss(2400, 0.06, 0.6 * k, "bandpass"); }),
  /** Cành cây gãy "rắc". */
  snap: safe(() => { hiss(2600, 0.05, 1.1, "highpass"); hiss(1500, 0.09, 1.0, "bandpass", 0.04); thump(260, 90, 0.12, 0.8); }),
  /** Tán lá xào xạc / rơi lả tả. */
  rustle: safe(() => { hiss(4200, 0.9, 0.7, "highpass"); hiss(2200, 1.2, 0.55, "bandpass", 0.05); }),
  /** Tiếng xương gãy đục. */
  crunch: safe(() => { hiss(900, 0.07, 1.0, "bandpass"); thump(190, 60, 0.12, 0.9); hiss(1300, 0.05, 0.8, "bandpass", 0.09); }),
  drip: safe(() => thump(1500, 650, 0.06, 0.12)),
  whoosh: safe(() => { hiss(900, 0.28, 0.5, "bandpass"); hiss(2600, 0.18, 0.25, "highpass", 0.03); }),   // camera lia nhanh
  pop: safe(() => { hiss(1500, 0.2, 0.55, "bandpass"); thump(110, 45, 0.28, 0.55); }),                    // dù của đồng đội bung
  cricket: safe(() => { for (let i = 0; i < 5; i++) tone(4300, 0.04, 0.035, "sine", i * 0.07); }),
  /** Bật nền âm thanh (vòng lặp nhiễu qua 2 bộ lọc: dải thấp = động cơ/sấm ì ầm, dải cao = gió/mưa). */
  ambStart: safe(() => {
    if (amb) return; const a = A(), mk = (type: BiquadFilterType, f: number) => { const s = a.createBufferSource(), fl = a.createBiquadFilter(), g = a.createGain(); s.buffer = noise(a); s.loop = true; fl.type = type; fl.frequency.value = f; g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(a.destination); s.start(); return { s, fl, g }; };
    const l = mk("lowpass", 170), h = mk("highpass", 1500); amb = { lo: l.g, lof: l.fl, hi: h.g, hif: h.fl, s1: l.s, s2: h.s };
  }),
  ambSet: safe((lo: number, loF: number, hi: number, hiF: number) => {
    if (!amb) return; const t = A().currentTime; amb.lo.gain.setTargetAtTime(lo, t, 0.15); amb.lof.frequency.setTargetAtTime(loF, t, 0.15); amb.hi.gain.setTargetAtTime(hi, t, 0.15); amb.hif.frequency.setTargetAtTime(hiF, t, 0.15);
  }),
  ambStop: safe(() => { if (!amb) return; const m = amb; amb = null; const t = A().currentTime; m.lo.gain.setTargetAtTime(0, t, 0.15); m.hi.gain.setTargetAtTime(0, t, 0.15); setTimeout(() => { try { m.s1.stop(); m.s2.stop(); } catch { /* đã dừng */ } }, 900); }),
};

/** Gió trên núi: thân gió ù ù (noise lọc thấp) + tiếng rít (noise băng hẹp Q cao, tần số trôi theo cơn gió), cả hai nhấp nhô theo các cơn gió giật (LFO chậm).
 *  set(level 0..1): 0 = im lặng, 1 = bão sát đỉnh. Tự tạo node ở lần gọi đầu có level > 0. */
let wind: { g1: GainNode; lp: AudioBufferSourceNode | null; f1: BiquadFilterNode; d1: GainNode; g2: GainNode; f2: BiquadFilterNode; d2: GainNode; df: GainNode; srcs: AudioScheduledSourceNode[] } | null = null;
export const windSfx = {
  set: safe((level: number) => {
    if (!wind) {
      if (level < 0.01) return;
      const a = A(), mk = (off: number) => { const s = a.createBufferSource(); s.buffer = noise(a); s.loop = true; s.start(0, off); return s; };
      const n1 = mk(0.1), n2 = mk(0.55), f1 = a.createBiquadFilter(), f2 = a.createBiquadFilter(), g1 = a.createGain(), g2 = a.createGain();
      f1.type = "lowpass"; f1.frequency.value = 300; f2.type = "bandpass"; f2.Q.value = 9; f2.frequency.value = 900; g1.gain.value = 0; g2.gain.value = 0;
      n1.connect(f1); f1.connect(g1); g1.connect(a.destination); n2.connect(f2); f2.connect(g2); g2.connect(a.destination);
      const lfo = (hz: number) => { const o = a.createOscillator(); o.frequency.value = hz; o.start(); return o; };
      const l1 = lfo(0.23), l2 = lfo(0.37), l3 = lfo(0.15), d1 = a.createGain(), d2 = a.createGain(), df = a.createGain();
      l1.connect(d1); d1.connect(g1.gain); l2.connect(d2); d2.connect(g2.gain); l3.connect(df); df.connect(f2.frequency);   // cơn gió giật: nhấp nhô âm lượng + tần số tiếng rít
      wind = { g1, lp: null, f1, d1, g2, f2, d2, df, srcs: [n1, n2, l1, l2, l3] };
    }
    const w = wind, a = A(), t = a.currentTime, L = Math.max(0, Math.min(1, level)), body = 0.55 * Math.pow(L, 1.4) * VOL, whistle = 0.7 * Math.pow(L, 2.2) * VOL;
    w.g1.gain.setTargetAtTime(body, t, 0.35); w.d1.gain.setTargetAtTime(body * 0.45, t, 0.35); w.f1.frequency.setTargetAtTime(260 + 520 * L, t, 0.35);
    w.g2.gain.setTargetAtTime(whistle, t, 0.35); w.d2.gain.setTargetAtTime(whistle * 0.5, t, 0.35); w.f2.frequency.setTargetAtTime(700 + 900 * L, t, 0.35); w.df.gain.setTargetAtTime(160 + 420 * L, t, 0.35);
  }),
  stop: safe(() => { if (!wind) return; const w = wind; wind = null; const t = A().currentTime; w.g1.gain.setTargetAtTime(0, t, 0.2); w.g2.gain.setTargetAtTime(0, t, 0.2); setTimeout(() => { for (const s of w.srcs) { try { s.stop(); } catch { /* đã dừng */ } } }, 900); }),
};

/** Tiếng nền khi lặn: ù ù trầm của nước (noise lọc thấp). set(level 0..1) — 0 = tắt. */
let uwAmb: { g: GainNode; s: AudioBufferSourceNode } | null = null;
export const underSfx = {
  set: safe((level: number) => {
    if (!uwAmb) {
      if (level < 0.01) return;
      const a = A(), s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
      s.buffer = noise(a); s.loop = true; f.type = "lowpass"; f.frequency.value = 240; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(a.destination); s.start();
      uwAmb = { g, s };
    }
    uwAmb.g.gain.setTargetAtTime(0.16 * Math.max(0, Math.min(1, level)) * VOL, A().currentTime, 0.12);
  }),
};

/** Âm thanh cảnh tượng phong ấn: rung chuyển, đá nứt, còi báo động, bíp đếm ngược, nổ hạt nhân, phong ấn giữ vững. */
export const bombSfx = {
  rumble: safe((d: number = 3) => { thump(48, 24, d, 0.6); hiss(140, d, 0.35, "lowpass"); }),
  crack: safe(() => { hiss(3800, 0.14, 0.45, "highpass"); thump(95, 40, 0.3, 0.7); hiss(900, 0.4, 0.3, "bandpass", 0.05); }),
  shatter: safe(() => { hiss(2600, 0.9, 0.7, "bandpass"); thump(70, 22, 1.4, 1.2); boom(20, Infinity); hiss(500, 1.6, 0.5, "lowpass", 0.1); }),
  alarm: safe((sec: number = 6) => {
    const a = A(), o = a.createOscillator(), f = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime;
    o.type = "sawtooth"; f.type = "lowpass"; f.frequency.value = 2000;
    for (let k = 0; k * 0.7 < sec; k++) { const b = t + k * 0.7; o.frequency.setValueAtTime(520, b); o.frequency.exponentialRampToValueAtTime(980, b + 0.35); o.frequency.exponentialRampToValueAtTime(520, b + 0.7); }
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16 * VOL, t + 0.1); g.gain.setValueAtTime(0.16 * VOL, t + sec - 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + sec);
    o.connect(f); f.connect(g); g.connect(a.destination); o.start(t); o.stop(t + sec + 0.05);
  }),
  beep: safe((last: boolean = false) => { tone(last ? 1500 : 1100, last ? 0.5 : 0.13, 0.16, "square"); thump(80, 50, 0.12, 0.3); }),
  nuke: safe(() => { boom(0, Infinity); boom(0, Infinity); thump(70, 16, 3.2, 1.6); hiss(1800, 0.5, 0.9, "lowpass"); hiss(300, 4, 0.7, "lowpass", 0.2); boom(60, Infinity); }),
  /** Sóng xung kích quét qua đảo: ầm trầm kéo dài + tiếng nén khí. */
  wave: safe(() => { thump(46, 16, 5, 1.1); hiss(220, 6, 0.8, "lowpass", 0.1); hiss(90, 8, 0.7, "lowpass", 0.6); }),
  /** Đất đá vỡ vụn: nhiều tiếng rền/nứt rời rạc trong `d` giây. */
  crumble: safe((d: number = 8) => { for (let k = 0; k < 22; k++) { const t = Math.random() * d; hiss(250 + Math.random() * 1100, 0.5 + Math.random() * 0.9, 0.3 + Math.random() * 0.25, "bandpass", t); if (k % 3 === 0) thump(70 + Math.random() * 40, 22, 0.7, 0.45, t); } }),
  /** Biển nuốt hòn đảo: tiếng nước ào kéo dài, dâng rồi lắng. */
  sink: safe((d: number = 14) => { hiss(700, d, 0.4, "lowpass", 0.2); hiss(2400, d * 0.7, 0.14, "bandpass", 1.2); thump(38, 20, d * 0.5, 0.5, 0.5); }),
  seal: safe(() => { thump(110, 45, 0.5, 0.9); hiss(1200, 0.12, 0.4, "highpass"); tone(196, 1.6, 0.1, "sine", 0.2); tone(294, 1.5, 0.08, "sine", 0.35); tone(392, 1.8, 0.07, "sine", 0.5); }),
};

/** Tiếng cánh quạt trực thăng Black Hawk "phạch phạch" (blade-slap).
 *  Không dùng file mẫu: dựng sẵn MỘT vòng lặp 4 giây từ số liệu thật của UH-60 — rotor chính 4 cánh quay ~4,3 vòng/giây → 17 nhịp/giây,
 *  mỗi nhịp = tiếng đập trầm (~48 Hz) + một cú "tạch" nhiễu ngắn; cứ 4 nhịp (1 vòng) có một nhịp nhấn; rotor đuôi = nhiễu băng cao rung ~86 Hz.
 *  set(level, open, recede): level = độ to; open 0 = bị bóp nghẹt trong khoang (chỉ nghe thình thịch), 1 = cửa mở (tạch sắc, đầy đủ);
 *  recede 0..1 = đang rơi xa trực thăng (chậm nhịp nhẹ kiểu Doppler + nhỏ dần). */
let heli: { s: AudioBufferSourceNode; lp: BiquadFilterNode; g: GainNode; whine: OscillatorNode; wg: GainNode } | null = null;
let heliBuf: AudioBuffer | null = null;
function heliBuffer(a: AudioContext) {
  if (heliBuf) return heliBuf;
  const sr = a.sampleRate, N = sr * 4, PULSES = 68, buf = a.createBuffer(1, N, sr), d = buf.getChannelData(0);
  let seed = 12345; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);   // ngẫu nhiên có hạt giống: vòng lặp luôn giống nhau
  for (let k = 0; k < PULSES; k++) {
    const amp = (k % 4 === 0 ? 1 : 0.78) * (0.92 + 0.16 * rnd()), start = Math.round((k / PULSES) * N + (rnd() - 0.5) * 0.003 * sr), len = Math.round(sr * 0.11);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      lp += 0.16 * ((rnd() * 2 - 1) - lp);                                              // nhiễu lọc thấp ~1 kHz = "tạch"
      const atk = 1 - Math.exp(-i / (sr * 0.0015)), slap = lp * Math.exp(-i / (sr * 0.016)) * 1.6, boom = Math.sin((2 * Math.PI * 48 * i) / sr) * Math.exp(-i / (sr * 0.03)) * 0.9;
      d[(start + i + N) % N] += amp * atk * (slap + boom);
    }
  }
  let tail = 0;
  for (let i = 0; i < N; i++) { tail += 0.55 * ((rnd() * 2 - 1) - tail); d[i] += 0.07 * (tail - 0.0) * (0.5 + 0.5 * Math.sin((2 * Math.PI * 86 * i) / sr)); }   // rotor đuôi (86 Hz × 4 s = số nguyên chu kỳ → khít vòng lặp)
  let pk = 0; for (let i = 0; i < N; i++) pk = Math.max(pk, Math.abs(d[i])); for (let i = 0; i < N; i++) d[i] *= 0.9 / (pk || 1);
  return (heliBuf = buf);
}
export const heliSfx = {
  start: safe(() => {
    if (heli) return; const a = A(), s = a.createBufferSource(), lp = a.createBiquadFilter(), g = a.createGain(), whine = a.createOscillator(), wg = a.createGain();
    s.buffer = heliBuffer(a); s.loop = true; lp.type = "lowpass"; lp.frequency.value = 450; g.gain.value = 0;
    s.connect(lp); lp.connect(g); g.connect(a.destination);
    whine.type = "sine"; whine.frequency.value = 2100; wg.gain.value = 0; whine.connect(wg); wg.connect(a.destination);   // tiếng rít tuabin rất nhỏ
    s.start(); whine.start(); heli = { s, lp, g, whine, wg };
  }),
  set: safe((level: number, open: number = 0, recede: number = 0) => {
    if (!heli) return; const a = A(), t = a.currentTime, L = Math.max(0, Math.min(1, level)), o = Math.max(0, Math.min(1, open)), r = Math.max(0, Math.min(1, recede));
    heli.g.gain.setTargetAtTime(1.1 * L * VOL, t, 0.12);
    heli.lp.frequency.setTargetAtTime((450 + 3300 * o) * (1 - 0.55 * r), t, 0.12);
    heli.s.playbackRate.setTargetAtTime(1 - 0.08 * r, t, 0.2);
    heli.wg.gain.setTargetAtTime(0.012 * L * (0.4 + 0.6 * o) * VOL, t, 0.2);
  }),
  stop: safe(() => {
    if (!heli) return; const h = heli; heli = null; const t = A().currentTime; h.g.gain.setTargetAtTime(0, t, 0.1); h.wg.gain.setTargetAtTime(0, t, 0.1);
    setTimeout(() => { try { h.s.stop(); h.whine.stop(); } catch { /* đã dừng */ } }, 600);
  }),
};
