import * as THREE from "three";
import { scene, camera } from "./scene";
import { groundAt } from "./island";

/** Khói / lửa dạng khối mềm: billboard instanced, 1 draw call, có đổ sáng giả và mờ dần khi chạm đất. */
const N = 900;
const tex = (() => {   // mật độ: nhiều đốm mềm chồng nhau -> viền cuộn như bông cải
  const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d")!;
  let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 70; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 38, R = 10 + r() * 16, px = 64 + Math.cos(a) * d, py = 64 + Math.sin(a) * d;
    const g = x.createRadialGradient(px, py, 0, px, py, R); g.addColorStop(0, "rgba(255,255,255,.34)"); g.addColorStop(0.6, "rgba(255,255,255,.18)"); g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.fillRect(px - R, py - R, R * 2, R * 2);
  }
  return new THREE.CanvasTexture(c);
})();
const quad = new THREE.PlaneGeometry(1, 1), geo = new THREE.InstancedBufferGeometry();
geo.index = quad.index; geo.setAttribute("position", quad.attributes.position); geo.setAttribute("uv", quad.attributes.uv);
const attr = (name: string, n: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * n), n); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; };
const aPos = attr("iPos", 3), aCol = attr("iCol", 4), aDat = attr("iDat", 4);   // dat: cỡ, góc, phát sáng, độ cao đất
const mat = new THREE.ShaderMaterial({
  uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null } }]),
  fog: true, transparent: true, depthWrite: false,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  vertexShader: `attribute vec3 iPos; attribute vec4 iCol; attribute vec4 iDat; varying vec2 vUv; varying vec2 vQ; varying vec4 vCol; varying vec3 vH;
    #include <fog_pars_vertex>
    void main(){ float c=cos(iDat.y), s=sin(iDat.y); vec2 o=mat2(c,s,-s,c)*position.xy*iDat.x; vec4 mvPosition=viewMatrix*vec4(iPos,1.); mvPosition.xy+=o;
      vUv=uv; vQ=o/max(iDat.x,.001); vCol=iCol; vH=vec3(iPos.y+dot(viewMatrix[1].xyz,vec3(o,0.))-iDat.w, iDat.x, iDat.z);
      gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying vec2 vQ; varying vec4 vCol; varying vec3 vH;
    #include <fog_pars_fragment>
    void main(){ float d=texture2D(map,vUv).a; float a=smoothstep(.04,.85,d)*vCol.a*smoothstep(-.05,.05+vH.y*.22,vH.x); if(a<.004) discard;
      float up=texture2D(map,vUv+vec2(0.,.09)).a; float lit=clamp(.95+vQ.y*.75+(d-up)*1.1,.45,1.6);
      gl_FragColor=vec4(vCol.rgb*mix(lit,.75+d*.7,vH.z),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
      gl_FragColor=vec4(gl_FragColor.rgb*a, a*(1.-vH.z)); }`,
});
mat.uniforms.map.value = tex;
const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 4; geo.instanceCount = 0; scene.add(mesh);

export interface Puff { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; s0: number; s1: number; rot: number; spin: number; drag: number; rise: number; a: number; hot: number; col: number; gy: number; d: number }
const list: Puff[] = [], C0 = new THREE.Color(), C1 = new THREE.Color();
/** hot = số giây còn rực lửa (trắng -> cam -> đỏ sẫm) trước khi thành khói màu col. t âm = xuất hiện trễ. */
export function puff(o: Partial<Puff> & { x: number; y: number; z: number; life: number }) {
  if (list.length >= N) list.shift();
  list.push({ vx: 0, vy: 0, vz: 0, t: 0, s0: 1, s1: 3, rot: Math.random() * 6.28, spin: (Math.random() - 0.5) * 0.7, drag: 1, rise: 0.4, a: 0.7, hot: 0, col: 0x55504a, gy: groundAt(o.x, o.z), d: 0, ...o });
}
const RAMP = [0xffffe0, 0xffb12e, 0xe8520f, 0x5a1605].map((c) => new THREE.Color(c));
export function updatePuffs(dt: number) {
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i]; p.t += dt; if (p.t >= p.life) { list.splice(i, 1); continue; }
    if (p.t < 0) continue;
    const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy = p.vy * k + p.rise * dt; p.vz *= k;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt;
  }
  for (const p of list) p.d = (p.x - camera.position.x) ** 2 + (p.y - camera.position.y) ** 2 + (p.z - camera.position.z) ** 2;
  list.sort((a, b) => b.d - a.d);   // xa vẽ trước
  let n = 0;
  for (const p of list) {
    if (p.t < 0) continue;
    const u = p.t / p.life, size = p.s0 + (p.s1 - p.s0) * (1 - (1 - u) ** 3);
    const h = p.hot ? Math.min(1, p.t / p.hot) : 1, glow = p.hot ? Math.max(0, 1 - h * h) : 0;
    C1.setHex(p.col);
    if (h < 1) { const f = h * 3, j = Math.min(2, f | 0); C0.copy(RAMP[j]).lerp(RAMP[j + 1], f - j).multiplyScalar(1.5); C1.lerp(C0, 1 - h * h * h); }
    const fade = Math.min(1, p.t / 0.06) * Math.min(1, (1 - u) / 0.55);
    aPos.setXYZ(n, p.x, p.y, p.z); aCol.setXYZW(n, C1.r, C1.g, C1.b, p.a * fade); aDat.setXYZW(n, size, p.rot, glow * 0.85, p.gy); n++;
  }
  geo.instanceCount = n;
  for (const a of [aPos, aCol, aDat]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
}
