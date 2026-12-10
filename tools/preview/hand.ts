import * as THREE from "three";
import { buildLowPolyHand, frameHand } from "../../src/world/lowPolyHand";

/** Xem riêng bàn tay đa giác: ?view=palm|back|side|fp|fpside&curl=0.15&thumb=0.15  (fp = đúng hệ trục viewmodel góc nhìn thứ nhất) */
const q = new URLSearchParams(location.search), view = q.get("view") ?? "palm";
const canvas = document.getElementById("c") as HTMLCanvasElement; canvas.width = 700; canvas.height = 700;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true }); renderer.setSize(700, 700, false);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x2a2c32);
scene.add(new THREE.HemisphereLight(0xffffff, 0x26282e, 1.4));
const k = new THREE.DirectionalLight(0xffffff, 2.2); k.position.set(4, 7, 6); scene.add(k);
const f = new THREE.DirectionalLight(0xdbeafe, 0.9); f.position.set(-6, 2, 4); scene.add(f);
const clay = new THREE.MeshStandardMaterial({ color: 0xd0d2d6, roughness: 0.66, flatShading: true }), dark = new THREE.MeshStandardMaterial({ color: 0x3a3c42, roughness: 0.85, flatShading: true });
const h = buildLowPolyHand({ palm: clay, finger: clay, joint: dark, ring: dark });
h.curl(+(q.get("curl") ?? 0.15), +(q.get("thumb") ?? 0.15));
const cam = new THREE.PerspectiveCamera(34, 1, 0.01, 100);
if (view.startsWith("fp")) {
  // hệ viewmodel: ngón -z · lòng -y · ngón cái -x · wrist ở gốc (đơn vị mét)
  const g = new THREE.Group(); frameHand(h, new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, -1, 0), 0.058); g.add(h.root); scene.add(g);
  scene.add(new THREE.AxesHelper(0.15));
  if (view === "fp") cam.position.set(0.18, 0.2, 0.28); else cam.position.set(0.0, -0.3, -0.05);
  cam.lookAt(0, 0, -0.1);
} else {
  scene.add(h.root);
  const P: Record<string, [number, number, number]> = { palm: [0.2, 0.6, 9], back: [-0.2, 0.6, -9], side: [9, 0.6, 1.2], iso: [5.6, 2.8, 6.8] };
  cam.position.set(...P[view]); cam.lookAt(0, 1.5, 0);
}
renderer.render(scene, cam); (window as any).__ready = true;
