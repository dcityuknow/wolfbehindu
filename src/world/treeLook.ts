/** Hình dáng cây low-poly mịn: tán lá, thân tròn, cành, rễ xoè. Chỉ là hình vẽ — va chạm / trúng đạn vẫn theo khối trong VoxelBatch. */
import * as THREE from "three";
import { uN } from "./terrainLook";
import type { VoxelBatch } from "./voxel";

export type Part = "leaf" | "wood" | "branch" | "root";
const geom = (pos: number[], idx: number[]) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
};
/** Các vòng đỉnh [y, bán kính, độ răng cưa] nối từ dưới lên, đóng bằng 2 đỉnh chóp. */
function lathe(n: number, rings: [number, number, number][], y0: number, y1: number) {
  const pos: number[] = [0, y0, 0], idx: number[] = [];
  rings.forEach(([y, r, jag], k) => { for (let i = 0; i < n; i++) { const a = ((i + k * 0.5) / n) * Math.PI * 2, q = r * (1 + (i % 2 ? -jag : jag)); pos.push(Math.cos(a) * q, y - (i % 2 ? 0 : jag * 0.5), Math.sin(a) * q); } });
  const top = pos.length / 3; pos.push(0, y1, 0);
  const v = (k: number, i: number) => 1 + k * n + (i % n);
  for (let i = 0; i < n; i++) {
    idx.push(0, v(0, i), v(0, i + 1));
    for (let k = 0; k < rings.length - 1; k++) idx.push(v(k, i), v(k + 1, i), v(k, i + 1), v(k, i + 1), v(k + 1, i), v(k + 1, i + 1));
    idx.push(v(rings.length - 1, i), top, v(rings.length - 1, i + 1));
  }
  return geom(pos, idx);
}
/** Gốc cây: cổ rễ loe + 5 rễ lớn bò ra xa rồi cắm xuống đất (toạ độ đơn vị, vươn quá khối va chạm). */
function roots() {
  const trunk = new THREE.CylinderGeometry(0.34, 0.62, 1, 8, 1, true);
  const pos = Array.from(trunk.attributes.position.array), idx = Array.from(trunk.index!.array);
  for (let k = 0; k < 5; k++) {
    const a = k * 1.2566 + (k % 2) * 0.3, c = Math.cos(a), s = Math.sin(a), len = 1.15 + 0.3 * (k % 3), o = pos.length / 3;
    const at = (r: number, y: number, w: number) => pos.push(c * r - s * w, y, s * r + c * w);
    at(0.25, 0.12, 0); at(0.4, -0.45, 0.24); at(0.4, -0.45, -0.24);       // gốc rễ (sống rễ + 2 mép)
    at(0.8, -0.2, 0); at(0.8, -0.46, 0.13); at(0.8, -0.46, -0.13);        // khúc giữa
    at(len, -0.52, 0);                                                    // chóp rễ
    idx.push(o, o + 1, o + 3, o + 3, o + 1, o + 4, o, o + 3, o + 2, o + 2, o + 3, o + 5, o + 3, o + 4, o + 6, o + 3, o + 6, o + 5);
  }
  trunk.dispose();
  return geom(pos, idx);
}
/** Đoạn thân / cành: thon nhẹ, bịt đầu để khớp nối không hở. */
const limb = (n: number) => new THREE.CylinderGeometry(0.46, 0.54, 1, n, 1);
const cyl = (n: number) => new THREE.CylinderGeometry(0.43, 0.56, 1, n, 1, true);
export const TREE_GEO: Record<Part, [THREE.BufferGeometry, THREE.BufferGeometry]> = {   // [gần, xa]
  leaf: [lathe(10, [[-0.2, 0.62, 0.3], [0.24, 0.4, 0.22]], -0.28, 0.52), lathe(6, [[-0.1, 0.62, 0.18]], -0.32, 0.52)],
  wood: [limb(7), limb(4)],
  branch: [cyl(6).rotateZ(Math.PI / 2), cyl(4).rotateZ(Math.PI / 2)],
  root: [roots(), cyl(6)],
};

function mat(leaf: boolean) {
  const m = new THREE.MeshLambertMaterial({ side: leaf ? THREE.FrontSide : THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uN = uN;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vT;\nvarying float vUp;")
      .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
        ${leaf ? "float ra = fract(sin(dot(instanceMatrix[3].xyz, vec3(12.9, 78.2, 37.7))) * 43758.5) * 6.28; mat2 rm = mat2(cos(ra), sin(ra), -sin(ra), cos(ra)); objectNormal.xz = rm * objectNormal.xz;" : ""}
        vUp = objectNormal.y;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        ${leaf ? "transformed.xz = rm * transformed.xz;" : ""}
        vT = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uN;\nvarying vec3 vT;\nvarying float vUp;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        ${leaf ? `float a = texture2D(uN, (vT.xz + vT.y * .7) / 2.3).g, b = texture2D(uN, (vT.xy + vT.z) / 5.).b;
        diffuseColor.rgb *= (.5 + .75 * a + .25 * b) * mix(.62, 1.22, clamp(vUp * .6 + .5, 0., 1.));`
          : `vec2 q = vec2((vT.x + vT.z) * .55, vT.y * .09);
        float grain = texture2D(uN, q).g, crack = texture2D(uN, q * vec2(.6, 1.4)).b;
        diffuseColor.rgb *= .45 + .65 * grain + .45 * crack;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.07, .12, .03), smoothstep(.6, .8, texture2D(uN, vT.xz / 6. + vT.y / 9.).r) * .5);`}`);
  };
  m.customProgramCacheKey = () => "tree" + leaf;
  return m;
}
const LEAF_MAT = mat(true), WOOD_MAT = mat(false);
export const treeMat = (p: Part) => (p === "leaf" ? LEAF_MAT : WOOD_MAT);

const lod: { m: THREE.InstancedMesh; p: Part; c: THREE.Vector3; r: number }[] = [];
export function buildTrees(scene: THREE.Scene, batches: VoxelBatch[], p: Part) {
  for (const b of batches) {
    const m = b.build(true, true, treeMat(p));
    (m as THREE.Mesh).geometry = TREE_GEO[p][0]; m.frustumCulled = true; m.computeBoundingSphere(); scene.add(m);
    lod.push({ m, p, c: m.boundingSphere!.center, r: m.boundingSphere!.radius });
  }
}
/** Mảng cây ở xa dùng hình ít tam giác hơn. */
export function updateTreeLod(cam: THREE.Vector3) {
  for (const t of lod) { const g = TREE_GEO[t.p][cam.distanceTo(t.c) - t.r < 45 ? 0 : 1]; const m = t.m as THREE.Mesh; if (m.geometry !== g) m.geometry = g; }
}
