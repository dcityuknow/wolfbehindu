import * as THREE from "three";
import { buildBlackHawk } from "./blackhawk";

/**
 * The Black Hawk cabin of the opening cutscene, built the same way as in cine3d.ts (same hull, benches, straps, window panes,
 * ceiling panels, floor light pools, green aisle LEDs, red alarm lamps) so the PvP waiting room looks identical.
 * Local coordinates are the cutscene's: x = across, y = up from the floor, z = along (nose -z, tail +z).
 */
export interface CabinInterior { group: THREE.Group; lamp: THREE.MeshBasicMaterial; pane: THREE.MeshBasicMaterial; ceil: THREE.MeshBasicMaterial; pool: THREE.MeshBasicMaterial; spin: THREE.Group[] }
export function buildCabinInterior(): CabinInterior {
  const mt = (c: number, r = 0.85, m = 0.1) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
  const mb = (c: number) => new THREE.MeshBasicMaterial({ color: c, fog: false });
  const plane = new THREE.Group();
  const bx = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) => { const k = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); k.position.set(x, y, z); plane.add(k); return k; };
  const lampMat = mb(0xff2a2a), tipR = mb(0xff2020), tipG = mb(0x20ff40);
  const cabLampMat = mb(0xfff4d8), cabLedMat = mb(0x40ff90), cabPoolMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.4, fog: false, side: THREE.DoubleSide });
  const paneMat = mb(0x0b1424);
  const bh = buildBlackHawk({ tipR, tipG }); plane.add(bh.body);
  const dark = mt(0x2c3322, 0.9), strap = mt(0x3a4a2e, 0.95);
  for (const z of [-5.7, -3.8, -1.9, 0, 5.7]) for (const sx of [-1, 1]) { bx(0.03, 0.62, 0.82, sx * 1.935, 1.5, z, dark); bx(0.02, 0.5, 0.7, sx * 1.92, 1.5, z, paneMat); }
  bx(0.5, 0.5, 12, -1.65, 0.25, -1, dark); bx(0.5, 0.5, 12, 1.65, 0.25, -1, dark);
  for (const sx of [-1, 1]) { bx(0.08, 1.3, 7.2, sx * 1.86, 1.15, -3.4, strap); bx(0.08, 1.3, 2.2, sx * 1.86, 1.15, 5.7, strap); }
  bx(0.25, 0.05, 11.8, 0, 2.95, -0.9, mb(0x602020)); bx(0.35, 0.2, 0.35, 0, 2.9, 6.2, lampMat);
  const gc = document.createElement("canvas"); gc.width = gc.height = 64; const g = gc.getContext("2d")!, gr = g.createRadialGradient(32, 32, 1, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,236,190,1)"); gr.addColorStop(0.45, "rgba(255,220,160,0.4)"); gr.addColorStop(1, "rgba(255,210,150,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); cabPoolMat.map = new THREE.CanvasTexture(gc);
  for (let z = -6; z <= 5.4; z += 2.4) {
    bx(0.5, 0.05, 1.0, 0, 2.93, z, cabLampMat);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), cabPoolMat); pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.05, z); plane.add(pool);
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.8), cabPoolMat); halo.rotation.x = Math.PI / 2; halo.position.set(0, 2.9, z); plane.add(halo);
  }
  for (const x of [-1.38, 1.38]) for (let z = -6.8; z <= 5.6; z += 1.2) bx(0.05, 0.03, 0.26, x, 0.04, z, cabLedMat);
  for (const x of [-1.2, 1.2]) for (const z of [-6.4, -2.2, 3.0]) bx(0.22, 0.16, 0.22, x, 2.9, z, lampMat);
  return { group: plane, lamp: lampMat, pane: paneMat, ceil: cabLampMat, pool: cabPoolMat, spin: [bh.rotorMain, bh.rotorTail] };
}
