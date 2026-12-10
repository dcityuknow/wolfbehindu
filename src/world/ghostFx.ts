import * as THREE from "three";
import type { Entity } from "../types";

/**
 * LINH HỒN (PvP, sau khi bị giết): ở góc nhìn thứ ba, chính avatar của người chơi trở thành bóng xanh trong suốt phát sáng — thân cyan mờ, cột sáng bao quanh,
 * vòng sáng dưới chân, đốm sáng bay lên, lơ lửng nhẹ — còn XÁC thật nằm lại chỗ ngã (characters.ts → ownCorpse).
 * Chỉ ngoại hình: không đổi va chạm / tốc độ. Vật liệu của avatar được NHÂN BẢN khi thành ma và trả lại nguyên vẹn khi hết ma (không sửa vật liệu dùng chung).
 */
const TINT = 0xbdf1ff, GLOW = 0x34b4ff, N = 40;
interface Saved { m: THREE.Mesh; mat: THREE.Material | THREE.Material[]; cast: boolean }
interface FX { saved: Saved[]; clones: THREE.Material[]; root: THREE.Group; beamMat: THREE.MeshBasicMaterial; ring: THREE.Mesh; ringMat: THREE.MeshBasicMaterial; pts: THREE.Points; seed: Float32Array; tex: THREE.Texture[] }
const on = new WeakMap<THREE.Object3D, FX>();

function canvasTex(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function ghostify(m: THREE.Material): THREE.Material {
  const c = m.clone() as THREE.Material & { color?: THREE.Color; emissive?: THREE.Color; emissiveIntensity?: number };
  c.transparent = true; c.opacity = 0.5; c.depthWrite = false;
  c.color?.setHex(TINT);
  if (c.emissive) { c.emissive.setHex(GLOW); c.emissiveIntensity = 0.9; }   // MeshStandard: phát sáng cyan (màu đỉnh camo chỉ còn là bóng đổ)
  c.needsUpdate = true; return c;
}

function build(e: Entity): FX {
  const g = e.g, saved: Saved[] = [], clones: THREE.Material[] = [];
  const gr = g.userData.gunRig as { pivot?: THREE.Object3D; extra?: THREE.Object3D } | undefined, skip = new Set<THREE.Object3D>([gr?.pivot, gr?.extra].filter(Boolean) as THREE.Object3D[]);
  const visit = (o: THREE.Object3D) => {
    if (skip.has(o)) return;
    const m = o as THREE.Mesh;
    if (m.isMesh && m.material) {
      saved.push({ m, mat: m.material, cast: m.castShadow });
      const nm = Array.isArray(m.material) ? m.material.map(ghostify) : ghostify(m.material); clones.push(...(Array.isArray(nm) ? nm : [nm]));
      m.material = nm; m.castShadow = false;
    }
    o.children.forEach(visit);
  };
  visit(g);
  const tex: THREE.Texture[] = [];
  const grad = canvasTex(8, 128, (x) => { const k = x.createLinearGradient(0, 0, 0, 128); k.addColorStop(0, "rgba(255,255,255,0)"); k.addColorStop(0.55, "rgba(255,255,255,.55)"); k.addColorStop(1, "rgba(255,255,255,1)"); x.fillStyle = k; x.fillRect(0, 0, 8, 128); });
  const dot = canvasTex(32, 32, (x) => { const k = x.createRadialGradient(16, 16, 0, 16, 16, 16); k.addColorStop(0, "rgba(255,255,255,1)"); k.addColorStop(0.4, "rgba(160,230,255,.6)"); k.addColorStop(1, "rgba(160,230,255,0)"); x.fillStyle = k; x.fillRect(0, 0, 32, 32); });
  tex.push(grad, dot);
  const root = new THREE.Group(); root.name = "ghostFx";
  // cột sáng mờ bao quanh thân (đậm ở chân, tan dần lên trên)
  const beamMat = new THREE.MeshBasicMaterial({ map: grad, color: 0x6fd6ff, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.78, 3.3, 24, 1, true), beamMat); beam.position.y = 1.65; beam.renderOrder = 3; root.add(beam);
  // vòng sáng dưới chân
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x7fe3ff, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.9, 40), ringMat); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; ring.renderOrder = 3; root.add(ring);
  // đốm sáng bay lên
  const seed = new Float32Array(N * 3); for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: dot, color: 0xcff4ff, size: 0.16, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); pts.frustumCulled = false; pts.renderOrder = 4; root.add(pts);
  g.add(root);
  return { saved, clones, root, beamMat, ring, ringMat, pts, seed, tex };
}

function dispose(g: THREE.Object3D, fx: FX) {
  for (const s of fx.saved) { s.m.material = s.mat; s.m.castShadow = s.cast; }
  for (const c of fx.clones) c.dispose();
  g.remove(fx.root);
  fx.root.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); const mt = m.material as THREE.Material | undefined; mt?.dispose?.(); });
  fx.tex.forEach((t) => t.dispose());
}

/** Gọi mỗi khung hình cho avatar của CHÍNH người chơi. ghost=true: thành ma (dựng hiệu ứng lần đầu) + hoạt ảnh; false: trả về như cũ nếu đang là ma. */
export function tickGhost(e: Entity, ghost: boolean, t: number) {
  const g = e.g; let fx = on.get(g);
  if (!ghost) { if (fx) { dispose(g, fx); on.delete(g); } return; }
  if (!fx) { fx = build(e); on.set(g, fx); }
  g.position.y += 0.12 + Math.sin(t * 1.8) * 0.05;   // lơ lửng
  fx.beamMat.opacity = 0.22 + Math.sin(t * 2.3) * 0.06; fx.ringMat.opacity = 0.34 + Math.sin(t * 3.1) * 0.1; fx.ring.scale.setScalar(1 + Math.sin(t * 2.3) * 0.08);
  const a = fx.pts.geometry.getAttribute("position") as THREE.BufferAttribute, s = fx.seed;
  for (let i = 0; i < N; i++) {
    const k = (s[i * 3] * 2.4 + t * (0.25 + s[i * 3 + 1] * 0.35)) % 2.4, ang = s[i * 3 + 2] * 6.283 + t * (0.5 + s[i * 3] * 0.6), r = 0.35 + s[i * 3 + 1] * 0.5;
    a.setXYZ(i, Math.cos(ang) * r, k + 0.05, Math.sin(ang) * r);
  }
  a.needsUpdate = true;
}
