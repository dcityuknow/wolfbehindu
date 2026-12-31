import * as THREE from "three";

/**
 * LỬA ĐỘNG cho lửa trại + đuốc — cùng kỹ thuật với ngọn lửa của bộ ngựa lửa (horseGear.ts):
 *  · mỗi "lưỡi lửa" là một ỐNG THON 3D (9 hàng × 7 cạnh, đung đưa trong không gian thật), một mesh duy nhất cho TẤT CẢ lưỡi lửa trong cảnh;
 *  · hình dạng / màu tính hoàn toàn trong shader theo thời gian: thân thon dần lên ngọn, đung đưa, đầu lưỡi nhún dài ngắn, cộng hưởng nhiều tần số nên mỗi lưỡi chuyển động khác nhau;
 *  · màu 3 tầng: lõi vàng trắng ở gốc → cam ở giữa → đỏ sẫm ở đầu ngọn, trộn cộng (additive) nên chỗ nhiều lưỡi chồng lên nhau tự sáng rực như lửa thật.
 * Thêm: tàn lửa bay lên (Points, cộng sáng), quầng sáng nền dưới đất + quầng trên ngọn nhấp nháy. Không dùng đèn thật cho đuốc (rẻ); lửa trại có PointLight riêng ở map.ts.
 */
export interface Tongue {
  x: number; y: number; z: number;                       // gốc lưỡi lửa (toạ độ thế giới, mét)
  L: number; W: number;                                  // chiều dài · bề rộng ở chỗ phình nhất
  dx?: number; dy?: number; dz?: number;                 // hướng bốc lên (mặc định thẳng đứng, hơi nghiêng tuỳ gió)
  ph?: number; sw?: number; hot?: number;                // pha ngẫu nhiên · biên độ đung đưa (0–0.5) · độ sáng (≈1)
}
export const flameTime = { value: 0 };                   // uniform thời gian dùng chung (map.ts cập nhật mỗi khung)
export const FLAME_PAL = { core: new THREE.Color(1.0, 0.86, 0.42), mid: new THREE.Color(1.0, 0.36, 0.05), tip: new THREE.Color(0.62, 0.07, 0.015) };

const NR = 9, NS = 7;   // 9 hàng dọc thân × 7 cạnh quanh trục → mỗi lưỡi lửa là một ỐNG THON 3D (không phải tấm phẳng) nên nhìn từ trên xuống / bên hông đều có khối
export function buildFlames(list: Tongue[]): THREE.Mesh {
  const nF = list.length, n = nF * NR * NS, pos = new Float32Array(n * 3), aT = new Float32Array(n), aAng = new Float32Array(n), aBase = new Float32Array(n * 3), aDir = new Float32Array(n * 3), aP = new Float32Array(n * 4), aQ = new Float32Array(n), ix: number[] = [];
  list.forEach((f, fi) => {
    const d = new THREE.Vector3(f.dx ?? 0, f.dy ?? 1, f.dz ?? 0).normalize();
    for (let r = 0; r < NR; r++) for (let s = 0; s < NS; s++) {
      const j = (fi * NR + r) * NS + s;
      aT[j] = r / (NR - 1); aAng[j] = (s / NS) * Math.PI * 2;
      aBase.set([f.x, f.y, f.z], j * 3); pos.set([f.x, f.y, f.z], j * 3); aDir.set([d.x, d.y, d.z], j * 3);
      aP.set([f.L, f.W, f.ph ?? fi * 1.7, f.sw ?? 0.22], j * 4); aQ[j] = f.hot ?? 1;
    }
    for (let r = 0; r < NR - 1; r++) for (let s = 0; s < NS; s++) {
      const s2 = (s + 1) % NS, a = (fi * NR + r) * NS, b = (fi * NR + r + 1) * NS;
      ix.push(a + s, a + s2, b + s, a + s2, b + s2, b + s);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aT", new THREE.BufferAttribute(aT, 1)); g.setAttribute("aAng", new THREE.BufferAttribute(aAng, 1));
  g.setAttribute("aBase", new THREE.BufferAttribute(aBase, 3)); g.setAttribute("aDir", new THREE.BufferAttribute(aDir, 3)); g.setAttribute("aP", new THREE.BufferAttribute(aP, 4)); g.setAttribute("aQ", new THREE.BufferAttribute(aQ, 1));
  g.setIndex(ix);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uT: flameTime, uCore: { value: FLAME_PAL.core }, uMid: { value: FLAME_PAL.mid }, uTip: { value: FLAME_PAL.tip } },
    vertexShader: `uniform float uT; attribute float aT, aAng, aQ; attribute vec3 aBase, aDir; attribute vec4 aP; varying float vK, vF, vHot;
      void main() {
        float k = aT, ph = aP.z;
        float pulse = 0.84 + 0.12 * sin(uT * 6.3 + ph) + 0.07 * sin(uT * 11.7 + ph * 1.9) + 0.05 * sin(uT * 3.1 + ph * 0.6);   // đầu lưỡi lúc dài lúc ngắn
        float L = aP.x * pulse, t2 = uT * 2.4 + ph;
        vec3 d = normalize(aDir), a = normalize(cross(d, vec3(0.0, 0.0, 1.0))), b = cross(d, a);                                  // hệ trục vuông góc với thân lửa (thế giới)
        vec3 p = aBase + d * L * k; p.y += L * 0.10 * k * k;
        float k2 = k * k;                                                                                                          // đung đưa THẬT trong không gian 3D (hai hướng ngang lệch pha) — mạnh dần về ngọn
        p += a * (sin(t2 + k * 5.0) + 0.45 * sin(t2 * 1.9 + k * 8.0)) * aP.w * L * k2 + b * (cos(t2 * 0.83 + k * 4.3 + 1.3) + 0.4 * sin(t2 * 1.6 + k * 7.0)) * aP.w * L * k2 * 0.85;
        float w = aP.y * 1.5 * pow(max(1.0 - k, 0.0), 0.62) * (1.0 + 0.14 * sin(t2 * 2.0 + k * 9.0)) * (0.55 + 0.45 * smoothstep(0.0, 0.22, k)) + 0.012;   // thon dần, phình ở gốc
        vec3 n = a * cos(aAng) + b * sin(aAng);
        vec4 mv = modelViewMatrix * vec4(p + n * w * 0.5, 1.0);
        vec3 vN = normalize(mat3(modelViewMatrix) * n); vF = abs(dot(vN, normalize(-mv.xyz)));                                    // mặt hướng thẳng vào mắt thì sáng, mép thì mờ → khối tròn mềm
        gl_Position = projectionMatrix * mv; vK = k; vHot = aQ * (0.9 + 0.1 * sin(uT * 14.0 + ph * 3.0));
      }`,
    fragmentShader: `uniform vec3 uCore, uMid, uTip; varying float vK, vF, vHot;
      void main() {
        float a = pow(1.0 - vK, 1.3) * vHot, b = max(0.0, 1.0 - abs(2.0 * vK - 0.75)) * 0.62 * vHot, c = vK * 0.5 * vHot;
        float edge = 0.18 + 0.82 * pow(vF, 0.8), hot = pow(vF, 3.0) * (1.0 - 0.6 * vK) * vHot;                                     // lõi nóng ở giữa khối (nhìn từ bất kỳ hướng nào)
        vec3 col = (uCore * (a * 0.75 + hot * 0.7) + uMid * b + uTip * c) * 1.45 * (1.0 - 0.4 * vK) * edge; col = 1.0 - exp(-col * 1.2);
        gl_FragColor = vec4(col, clamp(max(col.r, max(col.g, col.b)), 0.0, 1.0));
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, fog: false,
  });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 4; m.castShadow = false; m.receiveShadow = false; return m;
}

let _tex: THREE.CanvasTexture | null = null;
/** Vệt sáng tròn mờ dần (dùng cho quầng sáng + hạt tàn lửa). */
export function glowTex() {
  if (_tex) return _tex;
  const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d")!, gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.25, "rgba(255,255,255,0.55)"); gr.addColorStop(0.6, "rgba(255,255,255,0.14)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64); _tex = new THREE.CanvasTexture(c); _tex.colorSpace = THREE.SRGBColorSpace; return _tex;
}

/** Một "ổ lửa": các quầng sáng + tàn lửa bay lên quanh vị trí (x, y, z). `size` = tỉ lệ so với lửa trại (đuốc ≈ 0.3). Trả hàm cập nhật (t, dt). */
export function makeFireDecor(scene: THREE.Scene, x: number, y: number, z: number, o: { size: number; sparks: number; groundR: number; haloY: number; haloR: number; seed?: number }) {
  const g = new THREE.Group(); g.position.set(x, y, z); scene.add(g);
  const sd = o.seed ?? x * 3.1 + z * 1.7;
  // quầng sáng ấm trên mặt đất (cộng sáng)
  const pg = new THREE.PlaneGeometry(1, 1); pg.rotateX(-Math.PI / 2);
  const gm = new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xff7a22, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const ground = new THREE.Mesh(pg, gm); ground.scale.set(o.groundR * 2, 1, o.groundR * 2); ground.position.y = 0.06; ground.renderOrder = 3; g.add(ground);
  // quầng sáng quanh thân lửa (sprite luôn quay mặt về camera)
  const sm = new THREE.SpriteMaterial({ map: glowTex(), color: 0xff9a3a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.55 });
  const halo = new THREE.Sprite(sm); halo.position.y = o.haloY; halo.scale.setScalar(o.haloR * 2); halo.renderOrder = 3; g.add(halo);
  const sm2 = new THREE.SpriteMaterial({ map: glowTex(), color: 0xffd27a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.5 });
  const core = new THREE.Sprite(sm2); core.position.y = o.haloY * 0.55; core.scale.setScalar(o.haloR * 0.9); core.renderOrder = 3; g.add(core);
  // tàn lửa bay lên
  const N = o.sparks, pp = new Float32Array(N * 3), pc = new Float32Array(N * 3), age = new Float32Array(N), life = new Float32Array(N), vx = new Float32Array(N), vy = new Float32Array(N), vz = new Float32Array(N), ph = new Float32Array(N);
  const rnd = (() => { let a = (Math.floor(sd * 1000) >>> 0) || 7; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
  const respawn = (i: number, first: boolean) => {
    const r = rnd() * 0.28 * o.size * 2.4, a = rnd() * 6.283; life[i] = (0.9 + rnd() * 1.6) * (0.55 + 0.45 * o.size); age[i] = first ? rnd() * life[i] : 0; ph[i] = rnd() * 6.283;
    pp[i * 3] = Math.cos(a) * r; pp[i * 3 + 1] = (0.15 + rnd() * 0.4) * o.size * 2; pp[i * 3 + 2] = Math.sin(a) * r;
    vx[i] = (rnd() - 0.5) * 0.5 * o.size * 2; vy[i] = (0.8 + rnd() * 1.4) * (0.5 + 0.7 * o.size); vz[i] = (rnd() - 0.5) * 0.5 * o.size * 2;
  };
  for (let i = 0; i < N; i++) respawn(i, true);
  const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(pp, 3)); sg.setAttribute("color", new THREE.BufferAttribute(pc, 3));
  const spm = new THREE.PointsMaterial({ map: glowTex(), size: 0.1 + 0.08 * o.size, sizeAttenuation: true, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const sparks = new THREE.Points(sg, spm); sparks.frustumCulled = false; sparks.renderOrder = 5; g.add(sparks);
  const c1 = new THREE.Color(1, 0.86, 0.4), c2 = new THREE.Color(1, 0.3, 0.04), cc = new THREE.Color();
  return (t: number, dt: number) => {
    const fl = 0.8 + 0.12 * Math.sin(t * 9.1 + sd) + 0.08 * Math.sin(t * 23.3 + sd * 2) + 0.06 * Math.sin(t * 4.3 + sd * 0.5);    // nhấp nháy chung của ổ lửa
    gm.opacity = 0.34 * fl; sm.opacity = 0.5 * fl; sm2.opacity = 0.42 * fl; halo.scale.setScalar(o.haloR * 2 * (0.94 + 0.1 * fl)); core.scale.setScalar(o.haloR * 0.9 * (0.9 + 0.2 * fl));
    for (let i = 0; i < N; i++) {
      age[i] += dt; if (age[i] >= life[i]) respawn(i, false);
      const u = age[i] / life[i], j = i * 3;
      pp[j] += (vx[i] + Math.sin(t * 3 + ph[i]) * 0.22) * dt; pp[j + 1] += vy[i] * dt; pp[j + 2] += (vz[i] + Math.cos(t * 2.6 + ph[i]) * 0.22) * dt; vy[i] *= 1 - 0.18 * dt;
      cc.copy(c1).lerp(c2, Math.min(1, u * 1.4)).multiplyScalar(Math.max(0, 1 - u * u) * (0.7 + 0.3 * Math.sin(t * 30 + ph[i])));   // sáng nhấp nháy rồi tắt dần
      pc[j] = cc.r; pc[j + 1] = cc.g; pc[j + 2] = cc.b;
    }
    sg.attributes.position.needsUpdate = true; sg.attributes.color.needsUpdate = true;
  };
}

/**
 * BỂ LƯỠI LỬA cho đám cháy thay đổi liên tục (cây / khúc gỗ): cùng hình dạng + shader với lửa trại, dựng sẵn `max` lưỡi,
 * mỗi khung ghi lại những lưỡi đang cháy: begin() → push(...) → end(). Một draw call cho cả rừng.
 */
export function makeFlamePool(max: number) {
  const mesh = buildFlames(Array.from({ length: max }, () => ({ x: 0, y: 0, z: 0, L: 0, W: 0 }))), g = mesh.geometry, V = NR * NS;
  const attrs = ["aBase", "aDir", "aP", "aQ"].map((k) => (g.getAttribute(k) as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage));
  const [base, dir, par, hot] = attrs.map((a) => a.array as Float32Array);
  let n = 0;
  g.setDrawRange(0, 0);
  return {
    mesh,
    begin() { n = 0; },
    /** Hướng = (dx, 1, dz). Trả false khi bể đã đầy. */
    push(x: number, y: number, z: number, L: number, W: number, ph: number, q = 1, dx = 0, dz = 0) {
      if (n >= max) return false;
      const d = 1 / Math.hypot(dx, 1, dz);
      for (let j = n * V, e = j + V; j < e; j++) {
        base[j * 3] = x; base[j * 3 + 1] = y; base[j * 3 + 2] = z;
        dir[j * 3] = dx * d; dir[j * 3 + 1] = d; dir[j * 3 + 2] = dz * d;
        par[j * 4] = L; par[j * 4 + 1] = W; par[j * 4 + 2] = ph; par[j * 4 + 3] = 0.22; hot[j] = q;
      }
      n++; return true;
    },
    end() {
      g.setDrawRange(0, n * (NR - 1) * NS * 6);
      if (n) for (const a of attrs) { a.clearUpdateRanges(); a.addUpdateRange(0, n * V * a.itemSize); a.needsUpdate = true; }
    },
  };
}
