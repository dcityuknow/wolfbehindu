import type * as THREE from "three";

/**
 * Băng giá phủ lên vật liệu BẤT KỲ (dùng cho ngựa + yên) với uniform RIÊNG từng đối tượng — khác altitude.ts (một bộ uniform chung cho người chơi).
 * Cùng kiểu: từng ô nhỏ (nhiễu theo toạ độ đỉnh) chuyển trắng-xanh băng, mặt hướng lên bị phủ trước; mất màu dần vì lạnh. Hợp với mesh flatShading (lấy pháp tuyến trong fragment).
 */
export interface FrostU { uFrost: { value: number }; uCold: { value: number } }
export const newFrostU = (): FrostU => ({ uFrost: { value: 0 }, uCold: { value: 0 } });
const sm = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
/** Đặt mức lạnh k (0..1) cho một bộ uniform. */
export function setFrost(u: FrostU, k: number) { u.uCold.value = k; u.uFrost.value = sm(k * 1.05); }

/** Gọi trong onBeforeCompile (sau khi đã sửa vertex shader của riêng vật liệu). cells = số ô trên mỗi đơn vị toạ độ đỉnh (kích cỡ "hạt" băng). */
export function injectFrost(sh: THREE.WebGLProgramParametersWithUniforms, u: FrostU, cells: number, desat = 0.6) {
  sh.uniforms.uFrost = u.uFrost; sh.uniforms.uCold = u.uCold;
  sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vFrP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvFrP = position;");
  sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uFrost; uniform float uCold; varying vec3 vFrP;")
    .replace("#include <lights_physical_fragment>", `
      {
        float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lum * 0.86, lum * 0.97, lum * 1.12), uCold * ${desat.toFixed(2)});
        float fn = fract(sin(dot(floor(vFrP * ${cells.toFixed(4)}), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        float fup = clamp(dot(normalize(normal), normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)) * 0.5 + 0.5, 0.0, 1.0);
        float fthr = fn * 0.72 + (1.0 - fup) * 0.28;
        float fe = uFrost * 1.25;
        float fmask = 1.0 - smoothstep(fe - 0.12, fe, fthr);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.88, 0.95, 1.0), fmask * 0.93);
      }
      #include <lights_physical_fragment>`);
}
