/** Diện mạo địa hình: texture tự sinh (không cần file ảnh), hoà cỏ/đá/tuyết/cát theo độ cao + độ dốc, và thảm cỏ đi theo camera. */
import * as THREE from "three";
import { hash, fbm } from "./noise";
import { PONDS } from "./island";
import { mesh, blade, type P3, fernGeo, flowerGeo, herbGeo, litterGeo, pebbleGeo, GRADE, gradeGLSL } from "./flora";

/* Texture nhiễu 256² lặp liền mép: R = mảng lớn, G = hạt mịn, B = vết nứt / sợi */
function noiseTex() {
  const N = 256, data = new Uint8Array(N * N * 4);
  const val = (x: number, y: number, f: number, s: number) => {
    const gx = (x / N) * f, gy = (y / N) * f, i = Math.floor(gx), j = Math.floor(gy);
    let u = gx - i, v = gy - j; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v);
    const h = (a: number, b: number) => hash(a % f, b % f, s);
    return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = (y * N + x) * 4;
    data[o] = 255 * (val(x, y, 4, 1) * 0.55 + val(x, y, 9, 2) * 0.3 + val(x, y, 19, 3) * 0.15);
    data[o + 1] = 255 * (val(x, y, 48, 4) * 0.6 + val(x, y, 128, 5) * 0.4);
    data[o + 2] = 255 * (1 - Math.abs(val(x, y, 12, 6) + val(x, y, 31, 7) * 0.5 - 0.75) * 1.6);
    data[o + 3] = 255;
  }
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
export const uN = { value: noiseTex() };

/** Thuộc tính paint = 1: dùng màu đỉnh (sân đá, đất nện, hố nổ, đáy hồ); 0: tự nhiên. */
export const landMat = new THREE.MeshLambertMaterial({ vertexColors: true });
landMat.onBeforeCompile = (s) => {
  s.uniforms.uN = uN; s.uniforms.uT = uT;
  s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float paint;\nvarying float vPaint;\nvarying vec3 vP, vNw;")
    .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPaint = paint; vP = (modelMatrix * vec4(position, 1.)).xyz; vNw = normal;");
  s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uN;\nuniform float uT;\nvarying float vPaint;\nvarying vec3 vP, vNw;")
    .replace("#include <color_fragment>", `
      vec3 n = normalize(vNw);
      vec4 big = texture2D(uN, vP.xz / 97.), mid = texture2D(uN, vP.xz / 19.), fine = texture2D(uN, vP.xz / 3.7);
      // đá: chiếu từ 2 mặt bên nên vách không bị kéo sọc
      vec4 side = mix(texture2D(uN, vP.zy / 11.), texture2D(uN, vP.xy / 11.), step(abs(n.x), abs(n.z)));
      vec3 grass = mix(vec3(.075,.17,.028), vec3(.24,.37,.065), smoothstep(.3,.7,big.r));
      grass = mix(grass, vec3(.34,.31,.09), smoothstep(.58,.76,mid.r) * .55);
      grass *= .72 + .42 * fine.g + .18 * mid.g;
      // đất mùn lộ giữa các bụi cỏ + vụn lá khô (chỉ thấy gần)
      float nearK = 1. - smoothstep(20., 55., distance(vP, cameraPosition));
      float soil = smoothstep(.45, .68, texture2D(uN, vP.xz / 6.3 + .21).r + (fine.g - .5) * .35);
      grass = mix(grass, vec3(.085,.052,.024) * (.7 + .8 * fine.g), soil * .6 * nearK);
      grass = mix(grass, vec3(.27,.15,.035), smoothstep(.68,.8, texture2D(uN, vP.xz / 1.9).g) * nearK * .45);
      ${gradeGLSL("grass", GRADE.grass)}
      // sợi cỏ li ti khi nhìn gần (phai dần ở xa để khỏi nhiễu hạt)
      vec2 gq = vP.xz + (fine.rg - .5) * .5;
      float blade = texture2D(uN, gq * vec2(.9, .31)).g * texture2D(uN, gq.yx * vec2(.77, .27) + .37).g;
      grass *= mix(1., .68 + 1.25 * blade, 1. - smoothstep(12., 45., distance(vP, cameraPosition)));
      vec3 rock = mix(vec3(.11,.105,.1), vec3(.31,.29,.26), side.r) * (.65 + .55 * side.b);
      rock *= .9 + .12 * sin(vP.y * 1.9 + big.r * 14.);
      vec3 dirt = vec3(.19,.12,.06) * (.75 + .5 * fine.g);
      vec3 sand = vec3(.76,.62,.34) * (.86 + .2 * fine.g + .08 * mid.r);
      vec3 snow = mix(vec3(.66,.74,.88), vec3(.93,.95,.98), smoothstep(.3,.65,mid.r)) * (.95 + .08 * fine.g);
      float slope = 1. - n.y + (mid.r - .5) * .16;
      vec3 c = mix(grass, dirt, smoothstep(.13,.21,slope));
      c = mix(c, rock, smoothstep(.21,.32,slope));
      c = mix(sand, c, smoothstep(.7, 2.4, vP.y + (mid.r - .5) * 2.));
      // ── NÚI CAO: đá xám ấm nhiều mặt cắt · khe nứt sẫm · tuyết đọng loang theo rãnh · rừng bám chân núi ──
      float alp = smoothstep(14., 30., vP.y), cover = 0.;
      if (vP.y > 14.) {   // đồng bằng bỏ qua toàn bộ phần núi (đỡ ~10 lần đọc texture mỗi điểm ảnh)
      vec2 wp = vP.xz + (vec2(big.g, mid.r) - .5) * 3.;
      // chiếu 2 mặt bên theo hướng sườn; nén phương đứng ít thôi để đá không bị kéo thành vệt nhoè
      float wx = smoothstep(.35, .65, abs(n.x) / (abs(n.x) + abs(n.z) + 1e-4));
      #define FACE(sc, st) mix(texture2D(uN, vec2(wp.x, vP.y * st) / sc), texture2D(uN, vec2(wp.y, vP.y * st) / sc + .37), wx)
      vec4 r1 = FACE(47., .55), r2 = FACE(15., .7), r3 = FACE(4.6, 1.);
      float facet = smoothstep(.32, .7, r1.r * .55 + r2.r * .45);
      vec3 peakRock = mix(vec3(.045,.043,.046), vec3(.27,.26,.245), facet);
      peakRock = mix(peakRock, vec3(.19,.15,.11), smoothstep(.55,.75, big.g) * .35);        // mảng đá ngả nâu
      peakRock *= .5 + .65 * smoothstep(.15,.75, r2.b) + .2 * r3.b;                          // khe nứt
      peakRock *= .75 + .5 * r3.g;
      peakRock *= .82 + .28 * smoothstep(-.4,.7, sin(vP.y * .85 + r1.r * 9. + r2.r * 4.));  // tầng đá nghiêng
      c = mix(c, peakRock, alp * smoothstep(.1,.27, slope + (r2.r - .5) * .12));
      float steep = 1. - n.y;
      // rừng / cây bụi li ti leo lên các rãnh ở chân núi
      float wood = alp * (1. - smoothstep(34., 54., vP.y + (r1.r - .5) * 30.)) * (1. - smoothstep(.34,.5, steep))
                 * smoothstep(.48,.6, mid.r + (r2.r - .5) * .6 + (fine.g - .5) * .35);
      c = mix(c, mix(vec3(.012,.032,.01), vec3(.085,.11,.028), smoothstep(.3,.75, fine.g)), wood);
      float line = 44. + (big.r - .5) * 12. + (mid.r - .5) * 7.;
      // tuyết: rìa sắc, loang lổ nhiều cỡ; vách dốc trơ đá, càng cao giữ tuyết càng nhiều
      float rough = steep + (r1.r - .5) * .55 + (r2.r - .5) * .42 + (r3.g - .5) * .14;
      float hold = .36 + smoothstep(52., 95., vP.y) * .16;
      cover = smoothstep(line - 7., line + 9., vP.y + (r2.r - .5) * 14.) * (1. - smoothstep(hold - .035, hold + .035, rough));
      // vệt tuyết hẹp còn sót trong khe, kéo dài xuống thấp
      float gully = smoothstep(.66,.74, texture2D(uN, vec2(wp.x + wp.y, vP.y * .22) / 17.).r + (r3.g - .5) * .18);
      cover = max(cover, gully * smoothstep(.42,.62, r2.r + (r3.g - .5) * .5) * smoothstep(line - 6., line + 6., vP.y) * (1. - smoothstep(.5,.62, steep)) * .85);
      vec3 snowC = mix(vec3(.5,.58,.72), vec3(.86,.85,.83), smoothstep(.3,.7, r1.r * .5 + r2.r * .5)) * (.93 + .1 * fine.g);
      c = mix(c, snowC, cover);
      }
      diffuseColor.rgb = mix(c, vColor.rgb * (.65 + .7 * fine.g), smoothstep(.05, .95, vPaint + (fine.g - .5) * .5 * step(vPaint, .99)));
      float wet = 1. - smoothstep(-1.0, -.65, vP.y);   // dưới mực nước: cát ẩm ngả xanh + vân nắng lung linh
      float c1 = texture2D(uN, vP.xz / 9. + vec2(uT * .019, uT * .011)).r, c2 = texture2D(uN, vP.xz / 7. - vec2(uT * .014, uT * .023)).r;
      float caus = pow(1. - clamp(abs(c1 - c2) * 4., 0., 1.), 5.);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.7, .92, .9) * (1. + caus * .9), wet);`)
    .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      {   // gồ ghề giả từng điểm ảnh cho đá / tuyết trên núi (không thêm tam giác)
        float far = 1. / (1. + length(vP - cameraPosition) * .006), e = 1. / 256.;
        vec2 q1 = vP.xz / 29. + vP.y / 83., q2 = vP.xz / 8.3 + vP.y / 21.;
        float a0 = texture2D(uN, q1).r, b0 = texture2D(uN, q2).r;
        vec2 g1 = vec2(texture2D(uN, q1 + vec2(e, 0.)).r - a0, texture2D(uN, q1 + vec2(0., e)).r - a0);
        vec2 g2 = vec2(texture2D(uN, q2 + vec2(e, 0.)).r - b0, texture2D(uN, q2 + vec2(0., e)).r - b0);
        vec2 gb = (g1 * 26. + g2 * 17.) * alp * mix(1.3, .4, cover) * (.35 + .65 * far) * (1. - vPaint);
        normal = normalize(normal - (viewMatrix * vec4(gb.x, 0., gb.y, 0.)).xyz);
      }`)
    .replace("#include <fog_fragment>", `
      #ifdef USE_FOG
        // đỉnh cao nhìn rõ hơn, thung lũng xa mờ sương
        float ff = (1. - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth)) * mix(1., .4, smoothstep(14., 70., vP.y));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, ff);
        // phối cảnh khí quyển: núi xa ngả xanh lam nhạt
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * vec3(.82, .93, 1.08), smoothstep(90., 420., vFogDepth) * .38 * smoothstep(14., 34., vP.y));
      #endif`);
};

/* ── Thảm cỏ: bụi cỏ instanced trong bán kính R quanh camera, lay theo gió, thu nhỏ dần ở rìa ── */
const uT = { value: 0 }, uC = { value: new THREE.Vector2() };
const SMALL = typeof navigator !== "undefined" && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
/** Bụi cỏ: nhiều lá mảnh cong 3 đoạn, toả ra từ gốc, xen vài lá khô.
 *  Màu đỉnh là HỆ SỐ nhân với màu nền tại chỗ mọc (gốc sẫm → ngọn sáng) nên cỏ liền một thảm với mặt đất. */
function tuft(N: number, spread: number, hMin: number, hVar: number, width: number, seed: number) {
  const m = mesh();
  for (let b = 0; b < N; b++) {
    const k = (s: number) => hash(b, seed, s);
    const a = b * 2.4 + k(1), r = 0.03 + spread * Math.sqrt((b + 0.5) / N), x = Math.cos(a) * r, z = Math.sin(a) * r;
    const h = hMin + hVar * k(2), w = width * (0.75 + 0.6 * k(3)), da = a + (k(4) - 0.5) * 1.8, lean = h * (0.25 + 0.7 * k(5));
    const dx = Math.cos(da), dz = Math.sin(da), dry = k(6) < 0.09;
    const p: P3[] = [[x, 0, z], [x + dx * lean * 0.3, h * 0.66, z + dz * lean * 0.3], [x + dx * lean, h * (0.98 - 0.22 * k(7)), z + dz * lean]];
    const cool = 0.85 + 0.3 * k(8);
    const C: P3[] = dry ? [[0.6, 0.55, 0.5], [1.75, 1.35, 1.05], [2.7, 2.0, 1.6]] : [[0.38, 0.45, 0.45], [1.05, 1.15, 0.95 * cool], [2.0, 1.85, 1.35]];
    blade(m, p, [w, w * 0.75, 0], -dz, dx, C);
  }
  return m.done();
}
/** Cây thân mảnh instanced: lay theo sóng/gió, thu nhỏ dần ở rìa bán kính R. */
function swayMat(R: number, amp: number, speed: number, ground = false) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uT = uT; s.uniforms.uC = uC; s.uniforms.uN = uN;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uT;\nuniform vec2 uC;\nuniform sampler2D uN;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vec3 at = instanceMatrix[3].xyz;
        transformed *= 1. - smoothstep(${(R * 0.65).toFixed(1)}, ${R.toFixed(1)}, distance(at.xz, uC));
        transformed.x += sin(uT * ${speed.toFixed(2)} + at.x * .4 + at.z * .3 + position.y * 2.) * position.y * ${amp.toFixed(2)};${ground ? `
        // cùng công thức màu cỏ với landMat → ngọn cỏ cùng tông mảng đất bên dưới
        float big = texture2D(uN, at.xz / 97.).r; vec2 md = texture2D(uN, at.xz / 19.).rg;
        vec3 base = mix(vec3(.075,.17,.028), vec3(.24,.37,.065), smoothstep(.3,.7,big));
        base = mix(base, vec3(.34,.31,.09), smoothstep(.58,.76,md.r) * .55);
        vColor.rgb *= base * (.92 + .18 * md.g + .2 * fract(sin(dot(at.xz, vec2(12.9898, 78.233))) * 43758.5453));
        transformed.x += sin(uT * .9 - at.x * .16 - at.z * .11) * position.y * .22;   // từng đợt gió lướt qua đồng cỏ` : ""}`);
    s.fragmentShader = s.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>\n${gradeGLSL("diffuseColor.rgb", GRADE.grass)}`)
      .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);");
  };
  m.customProgramCacheKey = () => "sway" + R + "_" + amp + ground;
  return m;
}
/** Lá rong: dải uốn 2 đoạn, cao ~1 m (co theo độ sâu). */
function weed() {
  const pos: number[] = [], col: number[] = [];
  for (let b = 0; b < 4; b++) {
    const a = b * 1.9, x = Math.cos(a) * 0.16, z = Math.sin(a) * 0.16, dx = -Math.sin(a) * 0.04, dz = Math.cos(a) * 0.04, h = 0.7 + 0.1 * b, mx = x + 0.08, mz = z - 0.05;
    pos.push(x - dx, 0, z - dz, x + dx, 0, z + dz, mx + dx, h * 0.55, mz + dz,  x - dx, 0, z - dz, mx + dx, h * 0.55, mz + dz, mx - dx, h * 0.55, mz - dz,  mx - dx, h * 0.55, mz - dz, mx + dx, h * 0.55, mz + dz, x, h, z);
    for (let v = 0; v < 9; v++) { const top = v === 8, low = v === 0 || v === 1 || v === 3; col.push(top ? 0.12 : low ? 0.015 : 0.05, top ? 0.22 : low ? 0.05 : 0.12, top ? 0.04 : 0.02); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return g;
}
type Spot = (x: number, z: number) => number | null;
function carpet(scene: THREE.Scene, spot: Spot, geo: THREE.BufferGeometry, R: number, STEP_G: number, MAX: number, amp: number, speed: number, patch: number, tall: (y: number, x: number, z: number) => number, ground = false, seed = 0) {
  const NEAR = 9;   // đĩa sát chân luôn vẽ (máy quay góc thứ ba đứng sau người vài mét)
  // ngoài đĩa đó: 8 múi quanh người chơi, mỗi múi 1 InstancedMesh có hộp cầu riêng → múi ngoài khung hình không bị vẽ
  const mat = swayMat(R, amp, speed, ground), SEC = 8, CAP = Math.ceil(MAX / 5);
  const meshes = Array.from({ length: SEC + 1 }, () => { const m = new THREE.InstancedMesh(geo, mat, CAP); m.receiveShadow = true; m.count = 0; m.boundingSphere = new THREE.Sphere(); scene.add(m); return m; });
  const cache = new Map<number, number | null>(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3();
  const box = meshes.map(() => new THREE.Box3()), n = new Array<number>(SEC + 1);
  let lx = 1e9, lz = 1e9;
  return {
    reset() { cache.clear(); lx = 1e9; },
    update(t: number, cam: THREE.Vector3) {
      uT.value = t; uC.value.set(cam.x, cam.z);
      const show = cam.y < 110;
      for (const m of meshes) m.visible = show && m.count > 0;
      if (!show || Math.hypot(cam.x - lx, cam.z - lz) < 4) return;
      lx = cam.x; lz = cam.z; n.fill(0); for (const b of box) b.makeEmpty();
      const cx = Math.round(cam.x / STEP_G), cz = Math.round(cam.z / STEP_G), W = Math.ceil(R / STEP_G);
      for (let i = cx - W; i <= cx + W; i++) for (let j = cz - W; j <= cz + W; j++) {
        if ((i - cx) ** 2 + (j - cz) ** 2 > W * W) continue;
        const x = (i + hash(i, j, 1 + seed) - 0.5) * STEP_G, z = (j + hash(i, j, 2 + seed) - 0.5) * STEP_G, k = (i + 4096) * 8192 + j + 4096;
        let y = cache.get(k);
        if (y === undefined) { y = fbm(x * 0.09 + seed, z * 0.09 - seed) > patch ? spot(x, z) : null; cache.set(k, y); }
        if (y === null) continue;
        const q = Math.hypot(x - cam.x, z - cam.z) < NEAR ? SEC : Math.min(SEC - 1, Math.floor(((Math.atan2(z - cam.z, x - cam.x) + Math.PI) / (Math.PI * 2)) * SEC));
        if (n[q] >= CAP) continue;
        const sc = 0.7 + 0.7 * hash(i, j, 3);
        M.compose(P.set(x, y - 0.03, z), Q.setFromAxisAngle(UP, hash(i, j, 4) * 6.28), S.set(sc, sc * tall(y, x, z), sc));
        meshes[q].setMatrixAt(n[q]++, M); box[q].expandByPoint(P);
      }
      meshes.forEach((m, q) => { m.count = n[q]; m.visible = n[q] > 0; m.instanceMatrix.needsUpdate = true; if (n[q]) { box[q].getBoundingSphere(m.boundingSphere!); m.boundingSphere!.radius += 2; } });
      if (cache.size > 120000) cache.clear();
    },
  };
}
/** Thảm thực vật nhiều tầng: cỏ nền (xa) · cỏ mịn sát chân · dương xỉ · cây lá tròn · hoa 3 màu · lá rụng · sỏi. */
export function makeGrass(scene: THREE.Scene, spot: Spot) {
  const clump = (x: number, z: number) => 0.6 + 1.25 * Math.max(0, fbm(x * 0.21 + 31, z * 0.21 + 7) - 0.2);   // chỗ cỏ thấp, chỗ mọc thành vạt cao
  const one = () => 1, K = SMALL ? 0.55 : 1;
  const layer = (geo: THREE.BufferGeometry, R: number, step: number, amp: number, patch: number, seed: number, tall: (y: number, x: number, z: number) => number = one, ground = false) =>
    carpet(scene, spot, geo, R * (SMALL ? 0.78 : 1), step / Math.sqrt(K), Math.ceil((3.3 * R * R) / (step * step)), amp, 1.8, patch, tall, ground, seed);
  const all = [
    layer(tuft(SMALL ? 7 : 11, 0.32, 0.22, 0.34, 0.023, 7), 36, 0.68, 0.2, 0.2, 0, (_y, x, z) => clump(x, z), true),
    layer(tuft(SMALL ? 6 : 9, 0.26, 0.08, 0.14, 0.017, 11), 15, 0.48, 0.14, 0.12, 13, one, true),
    layer(fernGeo(), 30, 2.3, 0.05, 0.5, 29),
    layer(herbGeo(), 24, 1.35, 0.03, 0.48, 41),
    layer(flowerGeo([0.95, 0.94, 0.88], [0.9, 0.55, 0.03]), 26, 1.5, 0.12, 0.54, 53),
    layer(flowerGeo([0.95, 0.62, 0.04], [0.55, 0.2, 0.01]), 26, 1.9, 0.12, 0.57, 67),
    layer(flowerGeo([0.36, 0.2, 0.72], [0.9, 0.7, 0.1]), 26, 2.1, 0.12, 0.58, 79),
    layer(litterGeo(), 18, 0.95, 0, 0.3, 83),
    layer(pebbleGeo(), 28, 3.4, 0, 0.45, 97),
  ];
  return { reset: () => all.forEach((c) => c.reset()), update: (t: number, cam: THREE.Vector3) => all.forEach((c) => c.update(t, cam)) };
}
/** Rong biển: cao tối đa gần chạm mặt nước. */
export const makeWeed = (scene: THREE.Scene, spot: Spot) => carpet(scene, spot, weed(), 36, 1.0, 2500, 0.22, 1.1, 0.5, (y) => Math.max(0.4, Math.min(1.2, (y > 1 ? PONDS[0].y : -0.75) - y)));

/* ── Biển: texture khoảng cách tới bờ (lưới 2 m, phủ ±512 m) để hoà màu nông → sâu và vẽ bọt viền bờ ── */
function shoreTex(isLand: (x: number, z: number) => boolean) {
  const N = 512, d = new Float32Array(N * N).fill(1e3);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (isLand(i * 2 - 511, j * 2 - 511)) d[j * N + i] = 0;
  const near = (i: number, j: number, a: number, b: number, c: number) => {
    const x = i + a, y = j + b; if (x >= 0 && y >= 0 && x < N && y < N) d[j * N + i] = Math.min(d[j * N + i], d[y * N + x] + c);
  };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { near(i, j, -1, 0, 2); near(i, j, 0, -1, 2); near(i, j, -1, -1, 2.83); near(i, j, 1, -1, 2.83); }
  for (let j = N - 1; j >= 0; j--) for (let i = N - 1; i >= 0; i--) { near(i, j, 1, 0, 2); near(i, j, 0, 1, 2); near(i, j, 1, 1, 2.83); near(i, j, -1, 1, 2.83); }
  const data = new Uint8Array(N * N * 4);
  for (let k = 0; k < N * N; k++) data[k * 4] = Math.min(255, (d[k] / 48) * 255);
  const t = new THREE.DataTexture(data, N, N);
  t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
/** Gắn vào onBeforeCompile của mặt biển (shader đã có uT, vW, vFoam). */
export function seaLook(s: { uniforms: Record<string, THREE.IUniform>; fragmentShader: string }, isLand: (x: number, z: number) => boolean) {
  s.uniforms.uN = uN; s.uniforms.uD = { value: shoreTex(isLand) };
  s.fragmentShader = s.fragmentShader
    .replace("#include <common>", "#include <common>\nuniform float uT;\nuniform sampler2D uN, uD;\nvarying vec3 vW;\nvarying float vFoam, vAmp, vH;")
    .replace("#include <color_fragment>", `#include <color_fragment>
      float d = texture2D(uD, (vW.xz + 512.) / 1024.).r;   // 0 = bờ, 1 = xa bờ ≥ 48 m
      float nz = texture2D(uN, vW.xz / 23. + vec2(uT * .012, -uT * .009)).r;
      float grain = texture2D(uN, vW.xz / 4.5 - vec2(uT * .03, uT * .021)).g;
      vec3 c = mix(vec3(.05,.62,.55), vec3(.008,.27,.4), smoothstep(.08,.45,d));
      c = mix(c, vec3(.006,.085,.22), smoothstep(.3,1.,d));
      c *= .9 + .2 * texture2D(uN, vW.xz / 131.).r;
      float fres = pow(1. - clamp(normalize(cameraPosition - vW).y, 0., 1.), 4.);
      float cl = smoothstep(.48,.75, texture2D(uN, vW.xz / 61. + vec2(uT * .004, grain * .02)).r);
      c = mix(c, mix(vec3(.3,.54,.76), vec3(.78,.84,.9), cl), fres * .68);   // nhìn xiên: phản trời + mây
      float near = 1. - smoothstep(.0,.13,d);
      float wave = smoothstep(.55,.95, sin(d * 190. - uT * 2.2 + nz * 7.)) * near;   // lớp sóng vỗ vào bờ
      float edge = 1. - smoothstep(.01,.045, d + (nz - .5) * .04);
      float foam = clamp(max(edge, wave * .8) * smoothstep(.3,.65, grain + nz * .3), 0., 1.);
      foam = max(foam, vFoam * .9);
      c *= 1. + clamp(vH * 1.6, -.3, .45);   // đỉnh sóng sáng, lòng sóng tối
      foam = max(foam, smoothstep(.2, .34, vH + (grain - .5) * .12) * smoothstep(1.3, 2.4, vAmp) * .7);   // bọt đầu sóng ngoài khơi
      diffuseColor.rgb = mix(c, vec3(.9,.95,.97), foam);
      diffuseColor.a = clamp(diffuseColor.a * (mix(.36, 1.2, smoothstep(.03,.5,d)) + fres * .5) + foam * diffuseColor.a * .4, 0., 1.);`)
    .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      {   // gợn sóng nhỏ: 2 lớp nhiễu trôi ngược nhau, phai dần ở xa để khỏi nhấp nháy
        vec2 p1 = vW.xz / 17. + vec2(uT * .021, uT * .013), p2 = vW.xz / 7. - vec2(uT * .017, uT * .029);
        float e = 1. / 128.;
        float h0 = texture2D(uN, p1).r + texture2D(uN, p2).r * .5;
        float hx = texture2D(uN, p1 + vec2(e, 0.)).r + texture2D(uN, p2 + vec2(e, 0.)).r * .5;
        float hz = texture2D(uN, p1 + vec2(0., e)).r + texture2D(uN, p2 + vec2(0., e)).r * .5;
        float k = 11. / (1. + length(vW - cameraPosition) * .02);
        // độ dốc của 4 sóng lớn (đạo hàm đúng công thức ở vertex shader) → sáng tối rõ theo từng con sóng
        vec2 k1 = vec2(.45, .16), k2 = vec2(-.22, .55), k3 = vec2(.52, -.45), k4 = vec2(-.3, -.12);
        float a1 = dot(vW.xz, k1) + uT * 1.25, a2 = dot(vW.xz, k2) + uT * 1.6, a3 = dot(vW.xz, k3) + uT * 2.0, a4 = dot(vW.xz, k4) + uT * .9;
        vec2 sl = (k1 * exp(sin(a1)) * cos(a1) * .09 + k2 * exp(sin(a2)) * cos(a2) * .06 + k3 * exp(sin(a3)) * cos(a3) * .03 + k4 * cos(a4) * .09) * vAmp * 1.7 / (1. + length(vW - cameraPosition) * .006);
        normal = normalize((viewMatrix * vec4(normalize(vec3((h0 - hx) * k - sl.x, 1., (h0 - hz) * k - sl.y)), 0.)).xyz);
      }`);
}

/* ── Hồ trên cao nguyên: mặt nước liền, trong ở mép, gợn sóng theo gió; thuộc tính deep = độ sâu dưới đỉnh ── */
export const lakeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, roughness: 0.14, depthWrite: false });
lakeMat.onBeforeCompile = (s) => {
  s.uniforms.uN = uN; s.uniforms.uT = uT;
  s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float deep;\nuniform float uT;\nvarying float vDeep;\nvarying vec3 vW;")
    .replace("#include <begin_vertex>", `#include <begin_vertex>
      vDeep = deep; vW = (modelMatrix * vec4(position, 1.)).xyz;
      transformed.y += (sin(vW.x * .9 + uT * 1.7) + sin(vW.z * 1.2 - uT * 1.4)) * .035 * smoothstep(0., 1.5, deep);`);
  s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uN;\nuniform float uT;\nvarying float vDeep;\nvarying vec3 vW;")
    .replace("#include <color_fragment>", `#include <color_fragment>
      float grain = texture2D(uN, vW.xz / 3.5 + vec2(uT * .025, uT * .017)).g;
      vec3 c = mix(vec3(.08,.52,.46), vec3(.008,.16,.27), smoothstep(.3, 4.5, vDeep));
      float fres = pow(1. - clamp(normalize(cameraPosition - vW).y, 0., 1.), 4.);
      float cl = smoothstep(.48,.75, texture2D(uN, vW.xz / 37. + vec2(uT * .006, 0.)).r);
      c = mix(c, mix(vec3(.3,.54,.76), vec3(.78,.84,.9), cl), fres * .68);
      float foam = (1. - smoothstep(.05, .45, vDeep + (grain - .5) * .4)) * smoothstep(.35, .65, grain);
      diffuseColor.rgb = mix(c, vec3(.9,.95,.97), foam);
      diffuseColor.a = smoothstep(0., .25, vDeep) * clamp(mix(.4, .92, smoothstep(.2, 3., vDeep)) + fres * .3 + foam * .3, 0., 1.);`)
    .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      {
        vec2 p1 = vW.xz / 11. + vec2(uT * .035, uT * .022), p2 = vW.xz / 5. - vec2(uT * .028, uT * .047);
        float e = 1. / 128.;
        float h0 = texture2D(uN, p1).r + texture2D(uN, p2).r * .6;
        float hx = texture2D(uN, p1 + vec2(e, 0.)).r + texture2D(uN, p2 + vec2(e, 0.)).r * .6;
        float hz = texture2D(uN, p1 + vec2(0., e)).r + texture2D(uN, p2 + vec2(0., e)).r * .6;
        float a = vW.x * .9 + uT * 1.7, b = vW.z * 1.2 - uT * 1.4, k = 9. / (1. + length(vW - cameraPosition) * .02);
        normal = normalize((viewMatrix * vec4(normalize(vec3((h0 - hx) * k - cos(a) * .12, 1., (h0 - hz) * k - cos(b) * .14)), 0.)).xyz);
      }`);
};
