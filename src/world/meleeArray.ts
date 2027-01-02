import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { buildMelee } from "./meleeModel";
import { MOBILE_GFX } from "./scene";
import { mark, crater } from "./meleeMark";
import { groundAt } from "./island";
import { add, spark } from "./meleeVfx";

/** Kiếm khí mang đúng hình vũ khí đang cầm + trận pháp của chiêu T. Chỉ là hình ảnh. */
const cache = new Map<string, THREE.BufferGeometry>();
let cur: THREE.BufferGeometry;
export function useShape(type: number, k = 0) {
  const key = type + ":" + k;
  let geo = cache.get(key);
  if (!geo) {
    const g = buildMelee(type, k, true), parts: THREE.BufferGeometry[] = [];
    for (const c of g.children as THREE.Mesh[]) {
      if (!c.isMesh) continue;
      c.updateMatrix();
      const p = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone();
      for (const n of Object.keys(p.attributes)) if (n !== "position" && n !== "normal") p.deleteAttribute(n);
      parts.push(p.applyMatrix4(c.matrix));
    }
    geo = mergeGeometries(parts)!;
    geo.center().computeBoundingBox();
    const s = 1.4 / (geo.boundingBox!.max.y - geo.boundingBox!.min.y);
    geo.scale(s, s, s).rotateX(Math.PI / 2);   // mũi hướng +z
    g.traverse((o: any) => { o.geometry?.dispose(); o.material?.dispose?.(); });
    cache.set(key, geo);
  }
  cur = geo;
}
/** thân trong mờ màu nguyên tố, viền trắng nóng (rõ cả ban ngày) */
export const ghostMat = (color: number) => new THREE.ShaderMaterial({
  transparent: true, premultipliedAlpha: true, depthWrite: false,
  uniforms: { c: { value: new THREE.Color(color) }, o: { value: 1 } },
  vertexShader: `varying vec3 n,v;void main(){vec4 p=vec4(position,1.);vec3 q=normal;
#ifdef USE_INSTANCING
p=instanceMatrix*p;q=mat3(instanceMatrix)*q;
#endif
vec4 m=modelViewMatrix*p;n=normalMatrix*q;v=-m.xyz;gl_Position=projectionMatrix*m;}`,
  fragmentShader: `uniform vec3 c;uniform float o;varying vec3 n,v;
void main(){float r=pow(1.-abs(dot(normalize(n),normalize(v))),2.);
gl_FragColor=vec4((c*(.7+.6*r)+vec3(r*r*.6))*o,(.65+.3*r)*o);
#include <colorspace_fragment>
}`,
});
export const ghost = (m: THREE.Material) => new THREE.Mesh(cur, m);

const additive = (color: number, opacity: number, map?: THREE.Texture) =>
  new THREE.MeshBasicMaterial({ color, map: map ?? null, opacity, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
let runes: THREE.Texture | null = null;
function runeTex() {
  if (runes) return runes;
  const cv = document.createElement("canvas"); cv.width = cv.height = 1024;
  const x = cv.getContext("2d")!; x.translate(512, 512);
  x.strokeStyle = x.fillStyle = x.shadowColor = "#fff"; x.shadowBlur = 14;
  for (const [r, w] of [[500, 10], [480, 3], [390, 5], [300, 3], [285, 8], [150, 4]]) { x.lineWidth = w; x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke(); }
  x.lineWidth = 5;
  for (const [sides, r] of [[4, 480], [4, 390], [3, 285], [3, 285], [6, 150]]) {
    x.beginPath(); for (let i = 0; i <= sides; i++) x.lineTo(Math.cos((i / sides) * 6.283) * r, Math.sin((i / sides) * 6.283) * r); x.stroke(); x.rotate(Math.PI / sides);
  }
  x.font = "46px serif"; x.textAlign = "center";
  for (const [n, r] of [[48, 420], [32, 220]]) for (let i = 0; i < n; i++) { x.fillText("ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊ"[i % 16], 0, -r); x.rotate(6.283 / n); }
  runes = new THREE.CanvasTexture(cv); runes.colorSpace = THREE.SRGBColorSpace; return runes;
}
/** gộp đỉnh theo lưới 3 cm rồi bỏ tam giác suy biến: nhẹ hơn nhiều mà nhìn xa vẫn đúng hình */
function lowPoly(src: THREE.BufferGeometry) {
  const p = src.attributes.position, out: number[] = [], snap = (v: number) => Math.round(v / 0.03) * 0.03;
  for (let i = 0; i < p.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((j) => new THREE.Vector3(snap(p.getX(i + j)), snap(p.getY(i + j)), snap(p.getZ(i + j))));
    if (new THREE.Triangle(a, b, c).getArea() > 1e-5) for (const v of [a, b, c]) out.push(v.x, v.y, v.z);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(out, 3)); g.computeVertexNormals(); return g;
}
const ease = (x: number) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;
/** dải mờ dần: dùng cho cột sáng và đuôi kiếm khí */
let grad: THREE.Texture | null = null;
function gradTex() {
  if (grad) return grad;
  const cv = document.createElement("canvas"); cv.width = 4; cv.height = 128;
  const x = cv.getContext("2d")!, g = x.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, "#0000"); g.addColorStop(1, "#ffff"); x.fillStyle = g; x.fillRect(0, 0, 4, 128);
  return (grad = new THREE.CanvasTexture(cv));
}

export function swordArray(type: number, ground: THREE.Vector3, color: number) {
  const LIFE = 4.5, root = new THREE.Group(), alt = [0xffd56a, 0xff6a1a, 0xff4fd8, 0xff2a5c, 0xffe27a, 0xffd040][type];
  const main = ghostMat(color), side = ghostMat(alt);
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(11, 11).rotateX(-Math.PI / 2), additive(color, 1, runeTex()));
  disc.position.y = 0.16; root.add(disc);
  const NS = MOBILE_GFX ? 10 : 16, NF = MOBILE_GFX ? 48 : 120, H = 6;
  const beam = new THREE.CylinderGeometry(0.06, 0.22, 2.8, 10, 1, true).translate(0, 1.4, 0);
  const stand = Array.from({ length: NS }, (_, i) => {
    const a = (i / NS) * 6.283, w = ghost(i % 4 === 3 ? side : main), b = new THREE.Mesh(beam, additive(i % 4 === 3 ? alt : color, 0.3, gradTex()));
    w.rotation.set(type === 2 ? -Math.PI / 2 : Math.PI / 2, a, 0, "YXZ"); w.scale.setScalar(2.2);
    w.position.set(Math.sin(a) * 4.8, 0, Math.cos(a) * 4.8); b.position.copy(w.position); root.add(w, b); return w;
  });
  // kiếm khí cuốn theo lốc: vẽ instancing (cả trăm thanh chỉ tốn vài lệnh vẽ), mỗi thanh kéo một đuôi sáng
  const inst = (geo: THREE.BufferGeometry, m: THREE.Material, n: number) => { const o = new THREE.InstancedMesh(geo, m, n); o.frustumCulled = false; root.add(o); return o; };
  const NB = Math.ceil(NF / 4), fly = inst(lowPoly(cur), main, NF - NB), gold = inst(lowPoly(cur), side, NB);
  const tailGeo = new THREE.PlaneGeometry(0.16, 1.1).rotateX(-Math.PI / 2).translate(0, 0, -0.9);
  const tails = inst(tailGeo, additive(color, 0.6, gradTex()), NF);
  const profile = (u: number) => 1.7 + u * u * 2.1;   // lốc hẹp ở gốc, loe ở ngọn
  const ribbons = [0, 1, 2, 3].map((n) => {
    const pts = Array.from({ length: 80 }, (_, i) => { const u = i / 79, a = u * 13 + n * 1.571, r = profile(u) * 0.85; return new THREE.Vector3(Math.sin(a) * r, 0.2 + u * H, Math.cos(a) * r); });
    const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.012, 4), additive(n % 2 ? color : alt, 0.45)); root.add(t); return t;
  });
  root.position.copy(ground);
  const d = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0), spot = new THREE.Vector3();
  const landed = stand.map(() => false);
  const floor = stand.map((w) => groundAt(ground.x + w.position.x, ground.z + w.position.z) - ground.y);
  add(root, LIFE, (k, dt) => {
    const t = k * LIFE, fade = Math.min(1, (1 - k) * 4);
    main.uniforms.o.value = side.uniforms.o.value = fade;
    disc.scale.setScalar(0.01 + ease(t * 3)); disc.rotation.y = t * 0.5; (disc.material as THREE.MeshBasicMaterial).opacity = fade;
    stand.forEach((w, i) => {   // lao từ trên xuống, cắm vào đất / sườn núi
      const q = Math.min(1, Math.max(0, t * 3 - i * 0.12));
      w.position.y = floor[i] + 1.3 + 6 * (1 - q * q);
      if (q === 1 && !landed[i]) { landed[i] = true; crater(spot.set(ground.x + w.position.x, ground.y + floor[i], ground.z + w.position.z), i % 4 === 3 ? alt : color); }
    });
    let nm = 0, ng = 0;
    for (let i = 0; i < NF; i++) {
      const u = (i / NF + t * 0.1) % 1, lane = i % 3;   // 3 lớp quỹ đạo: trong, giữa, ngoài
      const a = i * 2.4 + t * (4.2 - lane * 0.7), r = (profile(u) + lane * 0.55) * ease(t * 2);
      d.position.set(Math.sin(a) * r, 0.5 + u * H + Math.sin(i * 7 + t * 5) * 0.2, Math.cos(a) * r);
      d.lookAt(d.position.x + Math.cos(a), d.position.y + 0.08, d.position.z - Math.sin(a));
      d.rotateZ(Math.PI / 2);   // dựng bản lưỡi lên cho thấy rõ hình vũ khí
      d.scale.setScalar(Math.max(0.001, (0.8 + lane * 0.25) * ease(t * 3 - (i % 30) * 0.03) * Math.min(1, u * 8, (1 - u) * 8)));
      d.updateMatrix();
      const wx = ground.x + d.position.x, wz = ground.z + d.position.z, gy = groundAt(wx, wz);
      if (ground.y + d.position.y < gy && Math.random() < dt * 3) mark(spot.set(wx, gy, wz), up, color, 1.2);   // quệt vào sườn dốc
      if (i % 4 === 0) gold.setMatrixAt(ng++, d.matrix); else fly.setMatrixAt(nm++, d.matrix);
      tails.setMatrixAt(i, d.matrix);
    }
    for (const o of [fly, gold, tails]) o.instanceMatrix.needsUpdate = true;
    (tails.material as THREE.MeshBasicMaterial).opacity = 0.6 * fade;
    ribbons.forEach((r) => { r.rotation.y = t * 3; (r.material as THREE.MeshBasicMaterial).opacity = 0.45 * fade * ease(t * 2); });
    for (let n = 0; n < 2; n++) if (Math.random() < dt * 60) {
      const a = Math.random() * 6.283, r = Math.random() * 5;
      spark(new THREE.Vector3(ground.x + Math.sin(a) * r, ground.y + 0.2, ground.z + Math.cos(a) * r), new THREE.Vector3(0, 1 + Math.random() * 3, 0), Math.random() < 0.3 ? alt : color, 1, 0.1, 0);
    }
  });
}
