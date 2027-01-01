import { LONG_STYLES } from "../world/longHair";
import { meleeImage } from "./meleeThumb";
import { BY_ID } from "../profile/catalog";
import * as THREE from "three";
import { lookOf } from "../profile/look";
import type { Item, Slot } from "../profile/types";
import { GUN_OF, disposeGroup } from "./avatarView";
import { buildGun } from "../world/guns";
import { buildHairDisplay, buildBeardDisplay, buildRobloxHead } from "../world/robloxHead";
import { buildPackMesh, buildSoldier, mergeDef, nativeDef } from "../world/soldier";
import { COLORS, SQUAD } from "../config";
import { buildHorsePreview, horseRigReady } from "../world/horses";

/**
 * Ảnh minh hoạ từng vật phẩm (chợ dùng): CHỈ HIỆN MÓN ĐÓ, không kèm nhân vật (nhân vật mặc thử nằm ở khung bên trái):
 * mũ → riêng cái mũ · kính → riêng cái kính · găng → một chiếc găng · ba lô → riêng ba lô · súng → riêng khẩu súng · quân phục → thân + tay + chân (không đầu, không súng).
 * Chụp một lần bằng một renderer nhỏ dùng chung, lần lượt từng món (không giật), lưu thành dataURL trong bộ nhớ nên mở lại chợ là có ngay.
 * Món ngựa → ngựa 3D thật (cùng Horse.glb như trong ván). Vệt đạn không có mô hình xem trước → giao diện vẽ ô màu thay thế.
 */
const THUMB_SLOTS: Slot[] = ["outfit", "hair", "beard", "head", "face", "eyes", "gloves", "back", "gunPistol", "gunRifle", "gunSniper", "horse", "trail", "mSword", "mDao", "mScythe", "mDagger", "mSpear", "mGreat"];
export const hasThumb = (slot: Slot) => THUMB_SLOTS.includes(slot);

const cache = new Map<string, string>(), waiting = new Map<string, Array<(u: string) => void>>(), queue: Item[] = [], hi: Item[] = [];   // hi = món đang nằm trong khung nhìn: chụp trước
let renderer: THREE.WebGLRenderer | null = null, scene: THREE.Scene | null = null, cam: THREE.PerspectiveCamera | null = null, pivot: THREE.Group | null = null, busy = false;
const SIZE = 384;   // chụp lớn rồi cắt sát món đồ → món nào cũng lấp đầy khung, to nhỏ theo hình dạng thật (súng dài thì ảnh dài, ba lô thì ảnh vuông)

function init() {
  if (renderer) return;
  const cv = document.createElement("canvas"); cv.width = cv.height = SIZE;
  renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(SIZE, SIZE, false); renderer.setClearColor(0x000000, 0);
  scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x303848, 1.8)); const sun = new THREE.DirectionalLight(0xffffff, 2.6); sun.position.set(2.5, 4, 3.5); scene.add(sun);
  pivot = new THREE.Group(); scene.add(pivot);
}
const vmat = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
/** Ba lô đứng riêng: dùng đúng mô hình đang đeo trên nhân vật (soldier.ts → buildPackMesh). */
function packModel(col: number): THREE.Group { const g = new THREE.Group(); g.add(buildPackMesh(col, vmat())); return g; }
/** Dựng đúng một món đồ (không nhân vật) + trả về góc xoay & độ phóng để chụp. */
function buildItem(it: Item): { g: THREE.Object3D; yaw: number; k: number; frame?: { c: THREE.Vector3; size: number } } {
  const L = lookOf({}, () => false, { slot: it.slot, id: it.id }), gid = GUN_OF[it.slot];
  if (it.slot === "horse") {   // NGỰA THẬT (Horse.glb như trong ván): mỗi món = nguyên một con ngựa (màu lông + yên + giáp nếu có)
    const h = buildHorsePreview(L.horse, L.saddle, true, L.horseSet);   // bộ giáp: ngựa mặc đủ giáp + yên + hào quang
    if (!h) throw new Error("horse rig not ready");
    return { g: h, yaw: 1.0, k: 1, frame: { c: new THREE.Vector3(0, 0.95, 0.15), size: it.look.t === "horseSet" ? 2.9 : 2.4 } };   // nhìn chéo 3/4; khung cố định vì Box3 của mô hình morph lấy theo tư thế phi, không phải tư thế đứng
  }
  if (it.slot === "trail") {   // vệt đạn: viên đạn + vệt sáng thon dần (mô hình 3D thật, màu theo item)
    const col = L.trail ?? 0xffffff, g = new THREE.Group();
    const core = new THREE.MeshBasicMaterial({ color: 0xffffff }), glow = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.55 }), tip = new THREE.MeshBasicMaterial({ color: col });
    const streak = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.05, 1.6, 16), glow); streak.rotation.z = Math.PI / 2; streak.position.x = -0.8;
    const line = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.018, 1.6, 12), core); line.rotation.z = Math.PI / 2; line.position.x = -0.8;
    const bullet = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.12, 6, 14), tip); bullet.rotation.z = -Math.PI / 2; bullet.position.x = 0.06;
    g.add(streak, line, bullet); return { g, yaw: 0.35, k: 0.5 };
  }
  if (gid) { const g = new THREE.Group(); g.add(buildGun(gid, L.guns?.[gid])); return { g, yaw: -Math.PI / 2 + 0.15, k: gid === "pistol" ? 0.56 : 0.52 }; }
  const def = mergeDef(nativeDef(SQUAD[0]), L);
  if (it.slot === "eyes") {   // khối đầu trơn + CHỈ hai con mắt (không tóc, lông mày, miệng): chụp cận cho thấy rõ tròng, mi, lấp lánh / phát sáng
    const rh = buildRobloxHead(def, vmat(), undefined, "eyes", true); rh.face(0);
    return { g: rh.neck, yaw: 0.28, k: 1, frame: { c: new THREE.Vector3(0, 1.5, 0.1), size: 0.3 } };
  }
  if (it.slot === "hair") {   // chỉ tóc + khối đầu trong mờ, khung rộng để thấy đủ kiểu tóc
    const rh = buildHairDisplay(def, vmat());
    const long = (LONG_STYLES as string[]).includes(def.hairStyle as string);   // tóc dài: khung thấp và rộng hơn
    return { g: rh.neck, yaw: long ? 2.4 : 0.55, k: 1, frame: { c: new THREE.Vector3(0, long ? 1.46 : 1.55, 0), size: long ? 0.68 : 0.48 } };
  }
  if (it.slot === "beard") { const rh = buildBeardDisplay(def, vmat()); return { g: rh.neck, yaw: 0.45, k: 1, frame: { c: new THREE.Vector3(0, 1.43, 0.05), size: 0.5 } }; }
  if (it.slot === "head" || it.slot === "face") { const rh = buildRobloxHead(def, vmat(), undefined, it.slot === "head" ? "hat" : "face"); return { g: rh.neck, yaw: it.slot === "head" ? 0.55 : 0.35, k: rh.neck.userData.hatFx ? 1.0 : 0.6 }; }   // nón có hiệu ứng (hào quang, lửa, tia điện…): lùi camera cho vừa khung
  if (it.slot === "back") return { g: packModel(def.pack ?? 0x5a6a3a), yaw: Math.PI - 0.55, k: 0.62 };
  const s = buildSoldier(def, vmat(), COLORS[0]);
  if (it.slot === "gloves") {   // một chiếc găng, bàn tay mở, ngón hướng lên
    const hand = s.armR.userData.hand as THREE.Object3D; hand.removeFromParent(); hand.position.set(0, 0, 0); hand.rotation.set(0, 0, 0);
    const skin = !!(def as any).gloveSkin;   // găng có skin: xòe bàn tay + xoay nhìn vào MU bàn tay (giáp, vân, tinh thể nằm ở mu) — găng trơn giữ nguyên góc cũ
    if (skin) (s.armR.userData.lph as { curl(a: number, b: number): void }).curl(0.08, 0.1);
    const g = new THREE.Group(); g.add(hand); g.rotation.set(-0.15, 0, Math.PI); return { g, yaw: skin ? 1.1 : 0.25, k: 0.62 };
  }
  s.head.removeFromParent();   // quân phục: chỉ thân + tay + chân (không đầu, không súng)
  return { g: s.g, yaw: 0.5, k: 0.64 };
}
/** Cắt ảnh sát phần có hình (alpha > 0) + lề nhỏ → khung ảnh bám theo kích thước món đồ, không để khoảng trống thừa. */
function trim(src: HTMLCanvasElement): string {
  const w = src.width, h = src.height, c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d", { willReadFrequently: true })!; x.drawImage(src, 0, 0);
  const d = new Uint32Array(x.getImageData(0, 0, w, h).data.buffer); let x0 = w, y0 = h, x1 = -1, y1 = -1;   // đọc 32-bit một lần cho mỗi điểm ảnh (alpha ở byte cao) → nhanh gấp ~4 lần
  for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) if ((d[y * w + i] >>> 24) > 8) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return src.toDataURL("image/png");
  const m = 6; x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(w - 1, x1 + m); y1 = Math.min(h - 1, y1 + m);
  const o = document.createElement("canvas"); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1; o.getContext("2d")!.drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
  return o.toDataURL("image/png");
}
function shoot(it: Item): string {
  init();
  const { g, yaw, k, frame } = buildItem(it);
  pivot!.add(g); pivot!.rotation.y = yaw; pivot!.updateMatrixWorld(true);
  let c: THREE.Vector3, sz: THREE.Vector3;
  if (frame) { c = frame.c.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw); sz = new THREE.Vector3(frame.size, frame.size, frame.size); }
  else {   // tự lấy khung theo kích thước món đồ — hào quang / hạt của nón (userData.noFrame) không tính vào khung, chỉ tính phần mũ thật
    const fxs: [THREE.Object3D, THREE.Object3D][] = []; pivot!.traverse((o) => { if (o.userData.noFrame && o.parent) fxs.push([o, o.parent]); });
    for (const [o] of fxs) o.removeFromParent(); pivot!.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(pivot!); c = box.getCenter(new THREE.Vector3()); sz = box.getSize(new THREE.Vector3());
    for (const [o, par] of fxs) par.add(o);
  }
  const d = (Math.max(sz.x, sz.y, sz.z) * Math.max(k, 0.7)) / Math.tan((30 * Math.PI) / 360);
  cam!.position.set(c.x, c.y + sz.y * 0.08, c.z + d); cam!.lookAt(c); cam!.updateProjectionMatrix();
  renderer!.render(scene!, cam!);
  const url = trim(renderer!.domElement);
  pivot!.remove(g); disposeGroup(g);
  return url;
}
async function pump() {
  if (busy) return; busy = true;
  while (hi.length || queue.length) {
    const it = (hi.length ? hi.shift() : queue.shift())!;
    try {
      if (it.slot === "horse") { if (!(await horseRigReady())) throw new Error("horse rig unavailable"); if (!waiting.has(it.id)) continue; }   // chờ mô hình ngựa nạp xong; chợ đã đóng trong lúc chờ thì bỏ
      const u = shoot(it); cache.set(it.id, u); saveIdb(it.id, u); for (const f of waiting.get(it.id) ?? []) f(u); } catch (e) { console.warn("[thumb]", it.id, e); }
    waiting.delete(it.id);
    await new Promise((r) => setTimeout(r, 0));   // nhường khung hình cho giao diện
  }
  busy = false;
}
/** Ảnh đã chụp (hoặc đã nhớ từ lần chơi trước) → trả về ngay, không thì undefined. */
export const peekThumb = (id: string): string | undefined => { const l = BY_ID[id]?.look; return l?.t === "melee" ? meleeImage(l.type, l.k) : cache.get(id); };
/** Ảnh chụp được nhớ lại trong IndexedDB: lần mở chợ sau (kể cả tải lại trang) có ảnh ngay, không phải chụp lại cả trăm món. Đổi VER khi đổi kiểu chụp / mô hình. */
const VER = "v8", IDB = "li-thumbs";
let idbDone = false, idbLoad: Promise<void> | null = null;
const idbOpen = () => new Promise<IDBDatabase>((res, rej) => { const r = indexedDB.open(IDB, 1); r.onupgradeneeded = () => r.result.createObjectStore("t"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
function loadIdb(): Promise<void> {
  return (idbLoad ??= (async () => {
    try {
      const db = await idbOpen();
      await new Promise<void>((done) => { const rq = db.transaction("t").objectStore("t").openCursor(); rq.onsuccess = () => { const c = rq.result; if (c) { const k = String(c.key); if (k.startsWith(VER + ":")) cache.set(k.slice(VER.length + 1), String(c.value)); c.continue(); } else done(); }; rq.onerror = () => done(); });
    } catch { /* không có IndexedDB (chế độ riêng tư…) → chụp như cũ */ }
    idbDone = true;
  })());
}
function saveIdb(id: string, u: string) { void (async () => { try { (await idbOpen()).transaction("t", "readwrite").objectStore("t").put(u, VER + ":" + id); } catch { /* bỏ qua */ } })(); }
/** Gọi `cb(dataURL)` khi ảnh sẵn sàng (ngay lập tức nếu đã có). Không hỗ trợ slot đó → không gọi.
 *  `urgent` = món đang nằm trong khung nhìn → chụp trước các món còn lại. */
export function thumb(it: Item, cb: (url: string) => void, urgent = false) {
  if (!hasThumb(it.slot)) return;
  if (it.look.t === "melee") { cb(meleeImage(it.look.type, it.look.k)); return; }   // ảnh 3D của vũ khí cận chiến
  const c = cache.get(it.id); if (c) { cb(c); return; }
  if (!idbDone) { void loadIdb().then(() => thumb(it, cb, urgent)); return; }
  const w = waiting.get(it.id);
  if (w) { w.push(cb); if (urgent) { const i = queue.indexOf(it); if (i >= 0) { queue.splice(i, 1); hi.push(it); } } return; }
  waiting.set(it.id, [cb]); (urgent ? hi : queue).push(it); void pump();
}
/** Giải phóng renderer khi đóng chợ (ảnh đã chụp vẫn giữ lại). */
export function disposeThumbs() { queue.length = 0; hi.length = 0; waiting.clear(); if (!renderer) return; renderer.dispose(); renderer.forceContextLoss?.(); renderer = null; scene = null; cam = null; pivot = null; }
