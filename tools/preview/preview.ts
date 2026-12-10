import * as THREE from "three";
import { buildSoldier, defOf } from "../../src/world/soldier";
import { attachGun, buildGun } from "../../src/world/guns";
import { curlArm, poseFull } from "../../src/world/gunpose";
import { W, MV } from "../../src/weaponState";
import { buildParaPack } from "../../src/world/parapack";

/** Khung xem thử nhân vật (không cần chạy game): ?nation=us&mode=game|cine&view=front|back|head|gun|side&old=1 */
const q = new URLSearchParams(location.search);
const nation = q.get("nation") ?? "us", mode = q.get("mode") ?? "game", view = q.get("view") ?? "front", old = q.get("old") === "1";
const CW = +(q.get("w") ?? 900), CHH = +(q.get("h") ?? 1100);
const canvas = document.getElementById("c") as HTMLCanvasElement; canvas.width = CW; canvas.height = CHH;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setSize(CW, CHH, false); renderer.setPixelRatio(1); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight(0xcfe6ff, 0xe3d3a0, 1.6));
const sun = new THREE.DirectionalLight(0xfff0d6, 3.2); sun.position.set(3, 6, 4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.5, far: 20 }); sun.shadow.bias = -0.0004; scene.add(sun);
const fill = new THREE.DirectionalLight(0xbfd4ff, 1.0); fill.position.set(-4, 2.5, -3); scene.add(fill);
const gnd = new THREE.Mesh(new THREE.CircleGeometry(4, 48), new THREE.ShadowMaterial({ opacity: 0.22 })); gnd.rotation.x = -Math.PI / 2; gnd.receiveShadow = true; scene.add(gnd);

const def = { ...defOf(nation) }; if (old) { delete (def as any).head; }
const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
const s = buildSoldier(def, mat, 0x4da6ff);
const GID = (q.get("gun") ?? "rifle") as "rifle" | "pistol" | "sniper";
const FULL = mode === "game";   // như trong game: giá súng đầy đủ + poseFull (tay phải ôm báng, tay trái đỡ ốp tay)
const gun = attachGun(s.g, GID, FULL, def.pack ? -0.27 : -0.16);
if (FULL) {
  const e: any = { aim: +(q.get("aim") ?? 0), pitch: +(q.get("pitch") ?? 0), kick: 0, rel: 0, stun: 0, i: 1 };
  W.reload = 0; MV.roll = 0; MV.swimK = 0;
  for (let i = 0; i < 80; i++) poseFull(e, gun, s.armL, s.armR, 0.05, 0, GID);
} else {
  const th = -0.75; s.armL.rotation.set(th, 0, 0.3); s.armR.rotation.set(th, 0, -0.3);
  for (const a of [s.armL, s.armR]) { a.userData.elbow.rotation.x = -1.0; curlArm(a, 1.4, 0.8); }
  gun.pivot.rotation.x = 0.1; gun.pivot.position.y = 1.344 - 0.14;
}
if (mode === "cine") {   // như cảnh nhảy dù: ba lô dù + súng ở hông
  const HIP: Record<string, { p: [number, number, number]; s: number }> = { rifle: { p: [-0.4, 0.8, -0.1], s: 0.85 }, sniper: { p: [0.4, 0.78, -0.1], s: 0.72 } };
  for (const t of ["rifle", "sniper"] as const) { const sl = gun.slung[t]!, h = HIP[t]; sl.position.set(...h.p); sl.scale.setScalar(h.s); sl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0.04).normalize()); }
  for (const t of Object.keys(gun.slung) as any[]) gun.slung[t]!.visible = true;
  gun.pivot.visible = false; gun.extra.visible = true;
  buildParaPack(s.g);
  s.armL.rotation.set(0, 0, 0.08); s.armR.rotation.set(0, 0, -0.08); for (const a of [s.armL, s.armR]) { a.userData.elbow.rotation.x = -0.15; curlArm(a, 0.9, 0.5); }
}
s.g.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = true; });
scene.add(s.g);
if (q.get("yaw")) s.g.rotation.y = +q.get("yaw")!;
if (q.get("nod")) s.head.rotation.x = +q.get("nod")!;
if (q.get("face")) s.face(+q.get("face")!);

if (mode === "guns") {   // dàn 3 súng nhìn ngang
  scene.remove(s.g);
  const ids = ["pistol", "rifle", "sniper"] as const; ids.forEach((id, i) => { const g = buildGun(id); g.position.set(0, 0.35 + i * 0.5, 0.1 - (id === "sniper" ? 0.2 : 0) - (id === "pistol" ? -0.35 : 0)); g.rotation.y = Math.PI / 2 - 0.25; scene.add(g); });
}
if (mode === "hands") {   // hai tay giơ trước, ngón hơi khép
  gun.pivot.visible = false; gun.extra.visible = false;
  s.armL.rotation.set(-1.45, 0, 0.15); s.armR.rotation.set(-1.45, 0, -0.15); for (const a of [s.armL, s.armR]) { a.userData.elbow.rotation.x = -0.35; curlArm(a, 0.5, 0.4); }
  curlArm(s.armR, 1.5, 0.9);
}
const cams: Record<string, { p: [number, number, number]; t: [number, number, number]; fov: number }> = {
  front: { p: [2.3, 1.45, 4.3], t: [0, 0.95, 0.2], fov: 30 },
  back: { p: [-2.0, 1.45, -3.9], t: [0, 0.98, 0], fov: 30 },
  head: { p: [0.75, 1.7, 1.25], t: [0, 1.6, 0], fov: 24 },
  headback: { p: [-0.8, 1.72, -1.25], t: [0, 1.6, 0], fov: 24 },
  headside: { p: [1.5, 1.64, 0.1], t: [0, 1.6, 0], fov: 22 },
  headtop: { p: [0.2, 2.7, 0.8], t: [0, 1.72, 0], fov: 22 },
  headlow: { p: [0.6, 1.25, 1.1], t: [0, 1.66, 0], fov: 28 },
  side: { p: [4.0, 1.2, 0.1], t: [0, 0.98, 0], fov: 30 },
  gun: { p: [2.1, 1.25, 1.4], t: [0, 1.15, 0.5], fov: 24 },
  guns: { p: [0.2, 1.0, 4.6], t: [0.2, 1.0, 0], fov: 28 },
  hands: { p: [0.9, 1.5, 1.9], t: [0, 1.15, 0.5], fov: 26 },
  handsfront: { p: [0.2, 1.45, 2.2], t: [0, 1.1, 0.5], fov: 24 },
};
const c = q.get("cam") ? (() => { const v = q.get("cam")!.split(",").map(Number); return { p: [v[0], v[1], v[2]] as [number, number, number], t: [v[3], v[4], v[5]] as [number, number, number], fov: v[6] ?? 20 }; })() : cams[view];   // ?cam=px,py,pz,tx,ty,tz,fov: camera tự đặt
const _c = c; const cam = new THREE.PerspectiveCamera(c.fov, CW / CHH, 0.05, 50); cam.position.set(...c.p); cam.lookAt(...c.t);
renderer.render(scene, cam); (window as any).__ready = true;
