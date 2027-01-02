import * as THREE from "three";
import { buildMelee, TWIN_CROSS } from "../world/meleeModel";

let r: THREE.WebGLRenderer | null = null;
const done = new Map<string, string>();
/** ảnh 3D thật của vũ khí (chụp 1 lần rồi nhớ) */
export function meleeImage(t: number, k: number): string {
  const key = `${t}.${k}`; let url = done.get(key); if (url) return url;
  r ??= new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(300, 420, false); r.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene(), w = buildMelee(t, k), sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.set(2, 2, 3); w.rotation.set(0, -0.35, t === 3 ? TWIN_CROSS / 2 : t === 2 || t === 4 ? -0.45 : -0.6);
  scene.add(w, sun, new THREE.HemisphereLight(0xbcd0ff, 0x302418, 0.8));
  const box = new THREE.Box3().setFromObject(w), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
  const h = Math.max(s.y, s.x * 1.4) * 0.53, cam = new THREE.OrthographicCamera(-h / 1.4, h / 1.4, h, -h, 0.1, 20);
  cam.position.set(c.x, c.y, 5); r.render(scene, cam);
  url = r.domElement.toDataURL(); done.set(key, url); w.traverse((o: any) => o.geometry?.dispose());
  return url;
}
