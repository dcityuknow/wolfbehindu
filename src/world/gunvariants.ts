import * as THREE from "three";
import { SB, T, rbox, cylZ, coneZ, tube } from "./smooth";
import { BLK, DK, DK2, OLV, OLV2, YEL, STEEL, RUBBER, finish } from "./gunsmooth";
import type { GunKind } from "../profile/types";

/**
 * SÚNG MỚI — HÌNH DÁNG RIÊNG (không chỉ đổi màu): mỗi mẫu là một mô hình mịn dựng bằng cùng bộ phần tử với gunsmooth.ts và
 * dùng ĐÚNG bảng màu gốc (ô-liu / vàng / đen / thép) nên skin màu (gunskin.ts) vẫn đổi được màu từng mẫu.
 * Cùng quy ước toạ độ + userData với súng cũ (nòng +z, gốc = tay phải nắm báng; muzzle · fore · mag · magHome · slide · travel) nên tư thế tay,
 * nạp đạn, giật, camera không phải sửa. CHỈ NGOẠI HÌNH: sát thương / tốc độ bắn / băng đạn vẫn theo loại súng gốc (config.ts).
 * Tuỳ chọn: slingMid / slingK = chỗ đặt + tỉ lệ khi đeo sau lưng (súng dài / nặng).
 */
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const GLOW = new THREE.MeshBasicMaterial({ vertexColors: true });   // phần phát sáng (cuộn từ trường súng Gauss) — không phụ thuộc ánh sáng
const CYAN = 0x3de6ff, LENS = 0x0a1017;
const sets = () => ({ S: new SB(), G: new SB(), L: new SB(), M: new SB() });
const guard = (S: SB, z = 0) => {   // bảo vệ cò + cò (giống súng trường gốc)
  S.add(tube([V(0, -0.028, 0.072 + z), V(0, -0.06, 0.098 + z), V(0, -0.056, 0.142 + z), V(0, -0.03, 0.162 + z)], 0.0065, 20, 6), BLK);
  S.add(rbox(0.008, 0.03, 0.01, 0.003, 1), STEEL, T(0, -0.04, 0.108 + z, 0.2, 0, 0));
};
const pguard = (S: SB) => {   // bảo vệ cò súng lục
  S.add(tube([V(0, -0.006, 0.04), V(0, -0.04, 0.062), V(0, -0.038, 0.115), V(0, -0.006, 0.135)], 0.0055, 18, 6), BLK);
  S.add(rbox(0.007, 0.026, 0.009, 0.003, 1), STEEL, T(0, -0.016, 0.075, 0.2, 0, 0));
};
/** Ống ngắm lớn (như súng ngắm gốc; tâm ống ở y .158 để chế độ ngắm ADS vẫn trùng tâm camera). */
function bigScope(S: SB, G: SB, riser = 0) {
  for (const z of [0.2, 0.42]) {
    if (riser) S.add(rbox(0.034, riser, 0.05, 0.008, 2), DK2, T(0, 0.098 - riser / 2 + 0.014, z));
    S.add(rbox(0.046, 0.032, 0.055, 0.01, 2), DK2, T(0, 0.114, z)); S.add(cylZ(0.0345, 0.034, 22), DK2, T(0, 0.158, z)); S.add(cylZ(0.0355, 0.008, 22), YEL, T(0, 0.158, z + 0.022));
  }
  S.add(cylZ(0.029, 0.4, 24), BLK, T(0, 0.158, 0.31)); S.add(coneZ(0.029, 0.047, 0.13, 24), BLK, T(0, 0.158, 0.545)); S.add(coneZ(0.039, 0.029, 0.09, 24), BLK, T(0, 0.158, 0.065));
  S.add(new THREE.CylinderGeometry(0.014, 0.014, 0.028, 16), DK2, T(0, 0.196, 0.31)); S.add(new THREE.CylinderGeometry(0.0145, 0.0145, 0.012, 16), YEL, T(0, 0.213, 0.31));
  S.add(new THREE.CylinderGeometry(0.014, 0.014, 0.028, 16), DK2, T(0.038, 0.158, 0.31, 0, 0, Math.PI / 2));
  G.add(cylZ(0.0425, 0.006, 24), LENS, T(0, 0.158, 0.615)); G.add(cylZ(0.0305, 0.006, 24), LENS, T(0, 0.158, 0.02));
}
const sniperMag = (M: SB, w = 0.054, h = 0.11, d = 0.088) => { M.add(rbox(w, h, d, 0.014, 3), BLK, T(0, 0, 0)); M.add(rbox(w + 0.006, 0.014, d + 0.006, 0.007, 2), OLV, T(0, -h / 2 - 0.007, 0)); M.add(rbox(w + 0.002, 0.008, d + 0.002, 0.003, 1), YEL, T(0, -h / 2 + 0.017, 0)); };

/* ═════════════════════════ SÚNG LỤC ═════════════════════════ */

/** MAGNUM SA MẠC: thanh trượt dày dài, rãnh xả khí trên nòng, báng gỗ to, ray dưới nòng. */
function magnum(): THREE.Group {
  const { S, G, L, M } = sets();
  L.add(rbox(0.048, 0.064, 0.36, 0.018, 3), BLK, T(0, 0.06, 0.15));
  L.add(rbox(0.05, 0.008, 0.3, 0.003, 1), DK2, T(0, 0.095, 0.15));
  for (let i = 0; i < 4; i++) L.add(rbox(0.052, 0.012, 0.02, 0.002, 1), BLK, T(0, 0.094, 0.24 + i * 0.027));   // rãnh xả khí
  for (let i = 0; i < 6; i++) L.add(rbox(0.05, 0.04, 0.007, 0.002, 1), DK2, T(0, 0.058, -0.015 + i * 0.016));  // khía kéo
  L.add(rbox(0.016, 0.016, 0.012, 0.004, 1), BLK, T(0, 0.102, -0.02)); L.add(rbox(0.01, 0.018, 0.012, 0.003, 1), BLK, T(0, 0.104, 0.31));
  S.add(rbox(0.05, 0.05, 0.3, 0.014, 3), DK, T(0, 0.01, 0.12));
  S.add(rbox(0.036, 0.022, 0.12, 0.008, 2), BLK, T(0, -0.016, 0.25));
  S.add(cylZ(0.0215, 0.03, 18), STEEL, T(0, 0.06, 0.345)); S.add(cylZ(0.024, 0.01, 18), YEL, T(0, 0.06, 0.332));
  pguard(S);
  S.add(rbox(0.052, 0.14, 0.074, 0.02, 3), BLK, T(0, -0.07, -0.012, 0.18, 0, 0));
  S.add(rbox(0.054, 0.1, 0.014, 0.005, 1), OLV2, T(0, -0.068, -0.05, 0.18, 0, 0)); S.add(rbox(0.054, 0.095, 0.014, 0.005, 1), OLV2, T(0, -0.072, 0.026, 0.18, 0, 0));
  S.add(rbox(0.056, 0.02, 0.07, 0.008, 2), OLV, T(0, -0.14, -0.03, 0.18, 0, 0));
  M.add(rbox(0.038, 0.1, 0.056, 0.008, 3), BLK, T(0, 0, 0)); M.add(rbox(0.044, 0.014, 0.062, 0.006, 2), OLV, T(0, -0.057, 0)); M.add(rbox(0.04, 0.008, 0.058, 0.003, 1), YEL, T(0, -0.035, 0));
  return finish(S, G, L, M, V(0, -0.12, -0.022), 0.18, { muzzle: V(0, 0.06, 0.37), fore: V(0, -0.05, 0.2), travel: 0.06, my: 0.06, mz: 0.37 });
}

/** SÚNG LỤC Ổ XOAY: ổ đạn tròn có 6 lỗ, nòng dài + ống đẩy vỏ, búa nhỏ (búa giật lùi khi bắn), báng gỗ cong. */
function revolver(): THREE.Group {
  const { S, G, L, M } = sets();
  S.add(rbox(0.036, 0.075, 0.2, 0.014, 3), DK, T(0, 0.03, 0.02));
  S.add(cylZ(0.04, 0.11, 26), STEEL, T(0, 0.04, 0.125));
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; S.add(cylZ(0.0078, 0.114, 10), BLK, T(0.027 * Math.cos(a), 0.04 + 0.027 * Math.sin(a), 0.125)); }
  S.add(cylZ(0.012, 0.114, 12), DK2, T(0, 0.04, 0.125));
  S.add(cylZ(0.0165, 0.34, 18), STEEL, T(0, 0.062, 0.27)); S.add(cylZ(0.0185, 0.012, 18), YEL, T(0, 0.062, 0.435));
  S.add(rbox(0.028, 0.034, 0.22, 0.01, 2), DK, T(0, 0.034, 0.32)); S.add(cylZ(0.0065, 0.2, 10), STEEL, T(0, 0.01, 0.33));
  S.add(rbox(0.03, 0.016, 0.2, 0.006, 2), DK2, T(0, 0.084, 0.1));
  S.add(rbox(0.018, 0.012, 0.012, 0.004, 1), BLK, T(0, 0.096, -0.025)); S.add(rbox(0.008, 0.022, 0.012, 0.003, 1), BLK, T(0, 0.092, 0.42));
  pguard(S);
  S.add(rbox(0.044, 0.13, 0.07, 0.022, 3), OLV2, T(0, -0.07, -0.03, 0.32, 0, 0)); S.add(rbox(0.046, 0.02, 0.07, 0.01, 2), YEL, T(0, -0.135, -0.062, 0.32, 0, 0));
  L.add(rbox(0.014, 0.036, 0.02, 0.005, 2), STEEL, T(0, 0.09, -0.052, -0.6, 0, 0)); L.add(rbox(0.016, 0.01, 0.026, 0.004, 1), DK2, T(0, 0.104, -0.062));
  M.add(cylZ(0.03, 0.012, 18), STEEL, T(0, 0, 0));   // vành nạp đạn (nằm gọn trong ổ đạn)
  return finish(S, G, L, M, V(0, 0.04, 0.125), 0, { muzzle: V(0, 0.062, 0.45), fore: V(0, -0.05, 0.14), travel: 0.03, my: 0.062, mz: 0.45 });
}

/** SÚNG LỤC LIÊN THANH (kiểu tiểu liên mini): băng đạn dài, hãm giật, tay cầm phụ, báng khung dây gập. */
function machinePistol(): THREE.Group {
  const { S, G, L, M } = sets();
  L.add(rbox(0.04, 0.058, 0.27, 0.014, 3), BLK, T(0, 0.058, 0.1));
  for (let i = 0; i < 3; i++) L.add(rbox(0.042, 0.01, 0.026, 0.002, 1), DK2, T(0, 0.088, 0.12 + i * 0.045));   // rãnh thoát nhiệt
  for (let i = 0; i < 5; i++) L.add(rbox(0.042, 0.04, 0.007, 0.002, 1), DK2, T(0, 0.054, -0.03 + i * 0.015));
  L.add(rbox(0.012, 0.012, 0.012, 0.004, 1), BLK, T(0, 0.092, -0.03)); L.add(rbox(0.008, 0.014, 0.01, 0.003, 1), BLK, T(0, 0.094, 0.22));
  S.add(rbox(0.04, 0.045, 0.24, 0.013, 3), DK, T(0, 0.012, 0.09));
  S.add(cylZ(0.0165, 0.06, 18), DK, T(0, 0.052, 0.3)); S.add(rbox(0.034, 0.014, 0.05, 0.005, 1), STEEL, T(0, 0.075, 0.3)); S.add(cylZ(0.018, 0.008, 18), YEL, T(0, 0.052, 0.272));
  S.add(rbox(0.03, 0.075, 0.04, 0.012, 2), BLK, T(0, -0.035, 0.2, 0.18, 0, 0)); S.add(rbox(0.032, 0.012, 0.044, 0.005, 1), OLV, T(0, -0.075, 0.206, 0.18, 0, 0));   // tay cầm phụ
  pguard(S);
  S.add(rbox(0.044, 0.125, 0.066, 0.018, 3), BLK, T(0, -0.065, -0.012, 0.18, 0, 0));
  S.add(rbox(0.046, 0.08, 0.012, 0.005, 1), OLV2, T(0, -0.062, -0.043, 0.18, 0, 0)); S.add(rbox(0.046, 0.075, 0.012, 0.005, 1), OLV2, T(0, -0.066, 0.02, 0.18, 0, 0));
  for (const sx of [-1, 1]) S.add(tube([V(sx * 0.02, 0.05, -0.03), V(sx * 0.02, 0.05, -0.18), V(sx * 0.02, 0.0, -0.23)], 0.0045, 24, 6), STEEL);   // báng khung dây
  S.add(rbox(0.056, 0.07, 0.012, 0.005, 1), RUBBER, T(0, 0.0, -0.235, 0.12, 0, 0));
  M.add(rbox(0.034, 0.2, 0.05, 0.008, 3), BLK, T(0, 0, 0)); M.add(rbox(0.04, 0.014, 0.058, 0.006, 2), OLV, T(0, -0.107, 0));
  for (let i = 0; i < 4; i++) M.add(rbox(0.036, 0.006, 0.052, 0.002, 1), i === 1 ? YEL : DK2, T(0, 0.06 - i * 0.04, 0));
  return finish(S, G, L, M, V(0, -0.165, -0.022), 0.18, { muzzle: V(0, 0.052, 0.335), fore: V(0, -0.05, 0.2), travel: 0.045, my: 0.052, mz: 0.335 });
}

/** SÚNG LỤC TIÊU ÂM: ống giảm thanh dài, ống ngắm chấm đỏ trên thanh trượt (lùi theo thanh trượt). */
function silenced(): THREE.Group {
  const { S, G, L, M } = sets();
  L.add(rbox(0.037, 0.052, 0.3, 0.014, 3), BLK, T(0, 0.055, 0.105));
  for (let i = 0; i < 5; i++) L.add(rbox(0.04, 0.036, 0.007, 0.002, 1), DK2, T(0, 0.052, -0.03 + i * 0.016));
  L.add(rbox(0.03, 0.014, 0.07, 0.006, 2), DK2, T(0, 0.088, 0.09));                 // đế chấm đỏ
  L.add(rbox(0.034, 0.012, 0.075, 0.005, 1), BLK, T(0, 0.128, 0.09));                // mũ che
  for (const sx of [-1, 1]) L.add(rbox(0.004, 0.036, 0.075, 0.002, 1), BLK, T(sx * 0.015, 0.108, 0.09));
  L.add(rbox(0.022, 0.026, 0.004, 0.001, 1), 0x2a7a9a, T(0, 0.108, 0.115));         // kính chấm đỏ
  L.add(rbox(0.004, 0.004, 0.004, 0.001, 1), 0xff3030, T(0, 0.108, 0.113));
  S.add(rbox(0.04, 0.042, 0.27, 0.013, 3), DK, T(0, 0.012, 0.1));
  S.add(cylZ(0.0125, 0.05, 14), STEEL, T(0, 0.055, 0.285));                          // ren nối ống giảm thanh
  S.add(cylZ(0.0215, 0.26, 24), DK, T(0, 0.055, 0.43)); S.add(cylZ(0.0228, 0.01, 24), YEL, T(0, 0.055, 0.34)); S.add(cylZ(0.0222, 0.012, 24), BLK, T(0, 0.055, 0.558));
  for (let i = 0; i < 4; i++) S.add(cylZ(0.0222, 0.006, 24), DK2, T(0, 0.055, 0.39 + i * 0.045));
  S.add(rbox(0.032, 0.026, 0.07, 0.01, 2), BLK, T(0, -0.012, 0.215));
  pguard(S);
  S.add(rbox(0.044, 0.125, 0.066, 0.018, 3), BLK, T(0, -0.065, -0.012, 0.18, 0, 0));
  S.add(rbox(0.046, 0.08, 0.012, 0.005, 1), OLV2, T(0, -0.062, -0.043, 0.18, 0, 0)); S.add(rbox(0.046, 0.075, 0.012, 0.005, 1), OLV2, T(0, -0.066, 0.02, 0.18, 0, 0));
  M.add(rbox(0.034, 0.1, 0.05, 0.008, 3), BLK, T(0, 0, 0)); M.add(rbox(0.04, 0.014, 0.058, 0.006, 2), OLV, T(0, -0.057, 0)); M.add(rbox(0.036, 0.008, 0.052, 0.003, 1), YEL, T(0, -0.035, 0));
  return finish(S, G, L, M, V(0, -0.115, -0.022), 0.18, { muzzle: V(0, 0.055, 0.57), fore: V(0, -0.05, 0.2), travel: 0.05, my: 0.055, mz: 0.57 });
}

/* ═════════════════════════ SÚNG TRƯỜNG (AK) ═════════════════════════ */

/** AKM CỔ ĐIỂN: báng + ốp tay gỗ, nắp hộp khóa nòng dập gân, ống dẫn khí, hãm đầu nòng vát chéo, BĂNG ĐẠN CONG. */
function akm(): THREE.Group {
  const { S, G, L, M } = sets();
  S.add(rbox(0.05, 0.1, 0.3, 0.02, 3), OLV2, T(0, 0.0, -0.2, 0.06, 0, 0)); S.add(rbox(0.056, 0.11, 0.022, 0.01, 2), RUBBER, T(0, -0.006, -0.357, 0.06, 0, 0));
  S.add(rbox(0.054, 0.08, 0.1, 0.014, 3), DK, T(0, 0.03, -0.07));
  S.add(rbox(0.058, 0.082, 0.4, 0.014, 3), DK, T(0, 0.032, 0.14)); S.add(rbox(0.05, 0.03, 0.4, 0.014, 3), DK2, T(0, 0.085, 0.145));
  for (let i = 0; i < 5; i++) S.add(rbox(0.052, 0.006, 0.012, 0.002, 1), BLK, T(0, 0.1, 0.0 + i * 0.07));
  S.add(rbox(0.04, 0.12, 0.056, 0.016, 3), OLV2, T(0, -0.068, -0.025, 0.3, 0, 0)); guard(S);
  S.add(rbox(0.055, 0.05, 0.1, 0.012, 2), DK, T(0, -0.04, 0.2));
  S.add(rbox(0.064, 0.056, 0.26, 0.022, 3), OLV, T(0, 0.012, 0.5)); S.add(rbox(0.058, 0.034, 0.24, 0.014, 3), OLV2, T(0, 0.066, 0.5)); S.add(rbox(0.07, 0.05, 0.02, 0.008, 2), STEEL, T(0, 0.03, 0.37));
  S.add(cylZ(0.0115, 0.32, 14), STEEL, T(0, 0.085, 0.7)); S.add(rbox(0.026, 0.06, 0.04, 0.008, 2), DK, T(0, 0.065, 0.88)); S.add(rbox(0.008, 0.045, 0.008, 0.003, 1), BLK, T(0, 0.115, 0.88));
  S.add(cylZ(0.0105, 0.42, 16), STEEL, T(0, 0.035, 0.85));
  S.add(cylZ(0.0165, 0.075, 18), DK, T(0, 0.035, 1.0)); S.add(rbox(0.04, 0.03, 0.05, 0.008, 1), DK2, T(0, 0.054, 1.012, -0.28, 0, 0)); S.add(cylZ(0.0182, 0.012, 18), YEL, T(0, 0.035, 0.955));
  S.add(rbox(0.03, 0.026, 0.09, 0.008, 2), DK2, T(0, 0.12, 0.33)); S.add(rbox(0.038, 0.02, 0.012, 0.004, 1), BLK, T(0, 0.14, 0.345));
  L.add(rbox(0.012, 0.03, 0.13, 0.004, 2), STEEL, T(0.034, 0.07, 0.12)); L.add(rbox(0.022, 0.02, 0.03, 0.006, 2), STEEL, T(0.04, 0.07, 0.07));
  M.add(rbox(0.046, 0.1, 0.072, 0.012, 3), BLK, T(0, 0, 0)); M.add(rbox(0.046, 0.09, 0.072, 0.012, 3), BLK, T(0, -0.085, 0.012, -0.25, 0, 0));
  M.add(rbox(0.046, 0.08, 0.072, 0.012, 3), BLK, T(0, -0.16, 0.047, -0.5, 0, 0)); M.add(rbox(0.05, 0.014, 0.078, 0.006, 2), OLV, T(0, -0.205, 0.08, -0.5, 0, 0));
  M.add(rbox(0.048, 0.01, 0.074, 0.003, 1), YEL, T(0, -0.1, 0.02, -0.28, 0, 0));
  return finish(S, G, L, M, V(0, -0.1, 0.2), 0.1, { muzzle: V(0, 0.035, 1.04), fore: V(0, -0.03, 0.5), travel: 0.07, my: 0.035, mz: 1.04, slingMid: -0.28 });
}

/** AK NGẮN ĐỘT KÍCH (kiểu AKS-74U): thân ngắn, hãm giật hình phễu to, báng khung dây, băng cong. */
function aks(): THREE.Group {
  const { S, G, L, M } = sets();
  for (const dy of [[0.058, 0.05], [-0.012, -0.036]]) S.add(tube([V(0, dy[0], -0.04), V(0, dy[1] + 0.006, -0.15), V(0, dy[1], -0.27)], 0.007, 24, 6), STEEL);
  S.add(rbox(0.052, 0.1, 0.018, 0.008, 2), RUBBER, T(0, 0.01, -0.285, 0.12, 0, 0));
  S.add(rbox(0.054, 0.078, 0.08, 0.014, 3), DK, T(0, 0.03, -0.05));
  S.add(rbox(0.058, 0.082, 0.34, 0.014, 3), DK, T(0, 0.032, 0.11)); S.add(rbox(0.05, 0.03, 0.34, 0.014, 3), DK2, T(0, 0.085, 0.115));
  for (let i = 0; i < 4; i++) S.add(rbox(0.052, 0.006, 0.012, 0.002, 1), BLK, T(0, 0.1, -0.02 + i * 0.07));
  S.add(rbox(0.04, 0.12, 0.056, 0.016, 3), BLK, T(0, -0.068, -0.025, 0.3, 0, 0)); S.add(rbox(0.043, 0.07, 0.01, 0.004, 1), OLV2, T(0, -0.06, -0.052, 0.3, 0, 0)); guard(S);
  S.add(rbox(0.055, 0.05, 0.1, 0.012, 2), DK, T(0, -0.04, 0.2));
  S.add(rbox(0.066, 0.06, 0.17, 0.022, 3), OLV, T(0, 0.014, 0.42)); S.add(rbox(0.07, 0.05, 0.02, 0.008, 2), DK, T(0, 0.02, 0.32)); S.add(rbox(0.006, 0.046, 0.12, 0.002, 1), YEL, T(0.034, 0.02, 0.42));
  S.add(cylZ(0.0105, 0.2, 14), STEEL, T(0, 0.035, 0.66)); S.add(cylZ(0.012, 0.14, 14), STEEL, T(0, 0.078, 0.56)); S.add(rbox(0.024, 0.06, 0.03, 0.008, 2), DK, T(0, 0.062, 0.65)); S.add(rbox(0.008, 0.04, 0.008, 0.003, 1), BLK, T(0, 0.104, 0.65));
  S.add(coneZ(0.017, 0.03, 0.1, 20), DK, T(0, 0.035, 0.76)); S.add(cylZ(0.031, 0.012, 20), BLK, T(0, 0.035, 0.82)); S.add(cylZ(0.0185, 0.01, 18), YEL, T(0, 0.035, 0.705));
  S.add(rbox(0.03, 0.03, 0.08, 0.008, 2), DK2, T(0, 0.12, 0.2)); S.add(rbox(0.038, 0.02, 0.012, 0.004, 1), BLK, T(0, 0.14, 0.215));
  L.add(rbox(0.012, 0.03, 0.12, 0.004, 2), STEEL, T(0.034, 0.07, 0.1)); L.add(rbox(0.022, 0.02, 0.03, 0.006, 2), STEEL, T(0.04, 0.07, 0.055));
  M.add(rbox(0.046, 0.1, 0.07, 0.012, 3), BLK, T(0, 0, 0)); M.add(rbox(0.046, 0.085, 0.07, 0.012, 3), BLK, T(0, -0.082, 0.01, -0.22, 0, 0));
  M.add(rbox(0.05, 0.014, 0.076, 0.006, 2), OLV, T(0, -0.14, 0.03, -0.22, 0, 0)); M.add(rbox(0.048, 0.01, 0.072, 0.003, 1), YEL, T(0, -0.05, 0));
  return finish(S, G, L, M, V(0, -0.1, 0.2), 0.12, { muzzle: V(0, 0.035, 0.835), fore: V(0, -0.03, 0.42), travel: 0.06, my: 0.035, mz: 0.835, slingMid: -0.2 });
}

/** AK HẠNG NẶNG TRỐNG ĐẠN (kiểu RPK): nòng dài có vây tản nhiệt, ốp gỗ dài, chân chống gập, TRỐNG ĐẠN tròn lớn. */
function lmg(): THREE.Group {
  const { S, G, L, M } = sets();
  S.add(rbox(0.054, 0.11, 0.32, 0.022, 3), OLV2, T(0, 0.0, -0.2, 0.05, 0, 0)); S.add(rbox(0.056, 0.12, 0.022, 0.01, 2), RUBBER, T(0, -0.006, -0.368, 0.05, 0, 0)); S.add(rbox(0.04, 0.03, 0.2, 0.012, 2), OLV2, T(0, 0.075, -0.2));
  S.add(rbox(0.054, 0.08, 0.1, 0.014, 3), DK, T(0, 0.03, -0.07));
  S.add(rbox(0.058, 0.084, 0.42, 0.014, 3), DK, T(0, 0.032, 0.15)); S.add(rbox(0.05, 0.03, 0.42, 0.014, 3), DK2, T(0, 0.086, 0.155));
  for (let i = 0; i < 6; i++) S.add(rbox(0.052, 0.006, 0.012, 0.002, 1), BLK, T(0, 0.102, 0.0 + i * 0.07));
  S.add(rbox(0.04, 0.12, 0.056, 0.016, 3), OLV2, T(0, -0.068, -0.025, 0.3, 0, 0)); guard(S);
  S.add(rbox(0.055, 0.05, 0.1, 0.012, 2), DK, T(0, -0.04, 0.2));
  S.add(rbox(0.066, 0.058, 0.4, 0.022, 3), OLV, T(0, 0.012, 0.58)); S.add(rbox(0.06, 0.034, 0.36, 0.014, 3), OLV2, T(0, 0.068, 0.58)); S.add(rbox(0.07, 0.05, 0.02, 0.008, 2), STEEL, T(0, 0.03, 0.37));
  S.add(cylZ(0.0135, 0.62, 16), STEEL, T(0, 0.035, 0.98));
  for (let i = 0; i < 9; i++) S.add(cylZ(0.0185, 0.008, 16), DK2, T(0, 0.035, 0.8 + i * 0.045));   // vây tản nhiệt
  S.add(cylZ(0.0115, 0.4, 14), STEEL, T(0, 0.086, 0.8)); S.add(rbox(0.028, 0.06, 0.04, 0.008, 2), DK, T(0, 0.066, 1.02)); S.add(rbox(0.008, 0.046, 0.008, 0.003, 1), BLK, T(0, 0.116, 1.02));
  S.add(cylZ(0.0175, 0.09, 18), DK, T(0, 0.035, 1.3)); for (const z of [1.275, 1.3, 1.325]) S.add(cylZ(0.019, 0.007, 18), BLK, T(0, 0.035, z)); S.add(cylZ(0.0195, 0.012, 18), YEL, T(0, 0.035, 1.24));
  for (const sx of [-1, 1]) S.add(tube([V(sx * 0.02, 0.0, 1.1), V(sx * 0.034, -0.07, 0.98), V(sx * 0.03, -0.075, 0.84)], 0.0065, 24, 6), STEEL);   // chân chống gập sát ốp tay
  S.add(rbox(0.03, 0.026, 0.09, 0.008, 2), DK2, T(0, 0.12, 0.33)); S.add(rbox(0.038, 0.02, 0.012, 0.004, 1), BLK, T(0, 0.14, 0.345));
  L.add(rbox(0.012, 0.03, 0.13, 0.004, 2), STEEL, T(0.034, 0.07, 0.12)); L.add(rbox(0.022, 0.02, 0.03, 0.006, 2), STEEL, T(0.04, 0.07, 0.07));
  M.add(rbox(0.05, 0.08, 0.07, 0.012, 3), BLK, T(0, 0, 0));   // cổ trống đạn
  M.add(new THREE.CylinderGeometry(0.1, 0.1, 0.075, 30), BLK, T(0, -0.1, 0, 0, 0, Math.PI / 2));
  M.add(new THREE.CylinderGeometry(0.103, 0.103, 0.014, 30), YEL, T(0, -0.1, 0, 0, 0, Math.PI / 2));
  M.add(new THREE.CylinderGeometry(0.05, 0.05, 0.082, 20), DK2, T(0, -0.1, 0, 0, 0, Math.PI / 2));
  M.add(new THREE.CylinderGeometry(0.018, 0.018, 0.09, 12), OLV, T(0, -0.1, 0, 0, 0, Math.PI / 2));
  return finish(S, G, L, M, V(0, -0.07, 0.2), 0, { muzzle: V(0, 0.035, 1.34), fore: V(0, -0.03, 0.6), travel: 0.07, my: 0.035, mz: 1.34, slingMid: -0.4, slingK: 0.9 });
}

/** AK CHIẾN THUẬT TIÊU ÂM: ray Picatinny dài, ống ngắm chấm đỏ, tay cầm phụ nghiêng, đèn hông, ống giảm thanh. */
function tacticalAk(): THREE.Group {
  const { S, G, L, M } = sets();
  S.add(cylZ(0.023, 0.2, 18), BLK, T(0, 0.035, -0.13)); S.add(rbox(0.054, 0.09, 0.17, 0.022, 3), OLV2, T(0, 0.022, -0.2)); S.add(rbox(0.04, 0.022, 0.11, 0.01, 2), BLK, T(0, 0.075, -0.17)); S.add(rbox(0.056, 0.105, 0.024, 0.011, 2), RUBBER, T(0, 0.016, -0.295));
  S.add(rbox(0.054, 0.078, 0.21, 0.013, 3), BLK, T(0, -0.003, 0.06)); S.add(rbox(0.058, 0.074, 0.36, 0.016, 3), DK, T(0, 0.061, 0.15));
  S.add(rbox(0.028, 0.012, 0.9, 0.004, 2), DK2, T(0, 0.103, 0.42)); for (let i = 0; i < 23; i++) S.add(rbox(0.032, 0.008, 0.012, 0.003, 1), BLK, T(0, 0.109, -0.01 + i * 0.038));
  S.add(rbox(0.04, 0.12, 0.056, 0.016, 3), BLK, T(0, -0.068, -0.025, 0.3, 0, 0)); S.add(rbox(0.043, 0.07, 0.01, 0.004, 1), OLV2, T(0, -0.06, -0.052, 0.3, 0, 0)); guard(S);
  S.add(rbox(0.055, 0.05, 0.1, 0.012, 2), BLK, T(0, -0.04, 0.2));
  S.add(rbox(0.07, 0.078, 0.44, 0.026, 3), DK2, T(0, 0.03, 0.54)); S.add(rbox(0.076, 0.084, 0.025, 0.01, 2), DK, T(0, 0.03, 0.315));
  for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) S.add(rbox(0.006, 0.013, 0.05, 0.003, 1), BLK, T(sx * 0.0355, 0.03, 0.38 + i * 0.065));
  S.add(rbox(0.036, 0.1, 0.04, 0.014, 3), OLV, T(0, -0.075, 0.6, 0.22, 0, 0)); S.add(rbox(0.04, 0.012, 0.046, 0.006, 1), YEL, T(0, -0.128, 0.612, 0.22, 0, 0));   // tay cầm phụ
  S.add(rbox(0.024, 0.03, 0.08, 0.008, 2), BLK, T(0.044, 0.035, 0.7)); S.add(cylZ(0.012, 0.01, 12), 0x9fe8ff, T(0.044, 0.035, 0.745));   // đèn hông
  S.add(cylZ(0.0105, 0.34, 16), STEEL, T(0, 0.035, 0.85));
  S.add(cylZ(0.0235, 0.3, 22), DK, T(0, 0.035, 1.12)); S.add(cylZ(0.0248, 0.01, 22), YEL, T(0, 0.035, 0.98)); S.add(cylZ(0.0242, 0.012, 22), BLK, T(0, 0.035, 1.262));
  for (let i = 0; i < 5; i++) S.add(cylZ(0.0242, 0.006, 22), DK2, T(0, 0.035, 1.03 + i * 0.05));
  S.add(rbox(0.038, 0.022, 0.09, 0.008, 2), DK2, T(0, 0.118, 0.22)); S.add(rbox(0.048, 0.012, 0.1, 0.005, 1), BLK, T(0, 0.178, 0.22));   // ống ngắm chấm đỏ: đế + mũ che + hai trụ + kính
  for (const sx of [-1, 1]) S.add(rbox(0.006, 0.05, 0.09, 0.002, 1), BLK, T(sx * 0.022, 0.148, 0.22));
  G.add(rbox(0.038, 0.044, 0.004, 0.001, 1), 0x2a6a8a, T(0, 0.15, 0.255)); S.add(rbox(0.005, 0.005, 0.005, 0.001, 1), 0xff3030, T(0, 0.15, 0.25));
  L.add(rbox(0.034, 0.02, 0.05, 0.008, 2), STEEL, T(0, 0.098, -0.03)); L.add(rbox(0.012, 0.03, 0.13, 0.004, 2), STEEL, T(0.034, 0.066, 0.1));
  M.add(rbox(0.046, 0.17, 0.072, 0.012, 3), BLK, T(0, 0, 0)); M.add(rbox(0.052, 0.016, 0.078, 0.008, 2), OLV, T(0, -0.094, 0)); M.add(rbox(0.048, 0.012, 0.074, 0.004, 1), YEL, T(0, -0.06, 0));
  for (const k of [-1, 0, 1]) M.add(rbox(0.048, 0.006, 0.05, 0.002, 1), DK2, T(0, 0.015 + k * 0.02, 0));
  return finish(S, G, L, M, V(0, -0.12, 0.2), 0.25, { muzzle: V(0, 0.035, 1.27), fore: V(0, -0.04, 0.54), travel: 0.07, my: 0.035, mz: 1.27, slingMid: -0.36 });
}

/* ═════════════════════════ SÚNG NGẮM HẠNG NẶNG ═════════════════════════ */

/** SÚNG CHỐNG TĂNG .50 (kiểu Barrett): thân đồ sộ, nòng dày có rãnh, HÃM GIẬT 3 KHE khổng lồ, chân chống đôi gập, băng đạn hộp lớn. */
function amr(): THREE.Group {
  const { S, G, L, M } = sets();
  S.add(rbox(0.09, 0.14, 0.34, 0.03, 3), OLV2, T(0, 0.0, -0.27)); S.add(rbox(0.06, 0.05, 0.2, 0.016, 2), BLK, T(0, 0.095, -0.28)); S.add(rbox(0.1, 0.17, 0.04, 0.014, 2), RUBBER, T(0, -0.01, -0.465));
  S.add(tube([V(0, -0.07, -0.4), V(0, -0.14, -0.4), V(0, -0.22, -0.4)], 0.011, 8, 6), STEEL); S.add(rbox(0.04, 0.012, 0.06, 0.004, 1), RUBBER, T(0, -0.226, -0.4));
  S.add(rbox(0.09, 0.12, 0.8, 0.026, 3), DK, T(0, 0.035, 0.3)); S.add(rbox(0.082, 0.07, 0.5, 0.02, 3), BLK, T(0, -0.02, 0.35));
  S.add(rbox(0.036, 0.014, 1.0, 0.004, 2), DK2, T(0, 0.102, 0.42)); for (let i = 0; i < 24; i++) S.add(rbox(0.04, 0.008, 0.012, 0.003, 1), BLK, T(0, 0.108, -0.06 + i * 0.04));
  S.add(rbox(0.048, 0.14, 0.066, 0.02, 3), BLK, T(0, -0.085, -0.03, 0.25, 0, 0)); S.add(rbox(0.05, 0.085, 0.012, 0.005, 1), OLV2, T(0, -0.08, -0.064, 0.25, 0, 0)); guard(S);
  S.add(rbox(0.09, 0.09, 0.4, 0.03, 3), OLV, T(0, 0.025, 0.93));
  for (const sx of [-1, 1]) for (let i = 0; i < 5; i++) S.add(rbox(0.006, 0.014, 0.05, 0.003, 1), BLK, T(sx * 0.0455, 0.025, 0.79 + i * 0.07));
  for (const z of [0.78, 1.08]) S.add(rbox(0.092, 0.012, 0.022, 0.004, 1), YEL, T(0, 0.07, z));
  S.add(cylZ(0.0225, 0.7, 22), STEEL, T(0, 0.04, 1.25)); for (let i = 0; i < 7; i++) S.add(cylZ(0.0245, 0.012, 22), DK2, T(0, 0.04, 1.14 + i * 0.07));   // rãnh làm mát nòng
  S.add(cylZ(0.035, 0.17, 24), DK, T(0, 0.04, 1.69)); S.add(cylZ(0.0375, 0.014, 24), YEL, T(0, 0.04, 1.595));
  for (let i = 0; i < 3; i++) { S.add(rbox(0.08, 0.022, 0.024, 0.004, 1), BLK, T(0, 0.04, 1.64 + i * 0.05)); S.add(rbox(0.022, 0.08, 0.024, 0.004, 1), BLK, T(0, 0.04, 1.64 + i * 0.05)); }
  for (const sx of [-1, 1]) S.add(tube([V(sx * 0.05, 0.0, 1.12), V(sx * 0.07, -0.1, 1.04), V(sx * 0.075, -0.18, 0.92)], 0.0085, 24, 6), STEEL);   // chân chống đôi
  for (const sx of [-1, 1]) S.add(rbox(0.03, 0.012, 0.05, 0.004, 1), RUBBER, T(sx * 0.075, -0.186, 0.915));
  bigScope(S, G, 0.02);
  L.add(rbox(0.04, 0.03, 0.08, 0.01, 2), STEEL, T(0, 0.064, 0.08));
  L.add(tube([V(0.034, 0.064, 0.08), V(0.075, 0.06, 0.08), V(0.096, 0.04, 0.08)], 0.01, 14, 6), STEEL); L.add(new THREE.SphereGeometry(0.02, 14, 10), YEL, T(0.102, 0.03, 0.08));
  sniperMag(M, 0.07, 0.12, 0.14);
  return finish(S, G, L, M, V(0, -0.1, 0.4), 0, { muzzle: V(0, 0.04, 1.77), fore: V(0, -0.045, 0.9), travel: 0.1, my: 0.04, mz: 1.77, slingMid: -0.62, slingK: 0.78 });
}

/** SÚNG NGẮM GỖ CỔ ĐIỂN (kiểu Mosin): báng gỗ liền từ vai tới đầu nòng, nòng rất dài, chốt kéo khóa nòng cong, ống ngắm đặt cao. */
function bolt(): THREE.Group {
  const { S, G, L, M } = sets();
  S.add(rbox(0.066, 0.12, 0.36, 0.026, 3), OLV2, T(0, 0.0, -0.26, 0.04, 0, 0)); S.add(rbox(0.07, 0.14, 0.022, 0.01, 2), RUBBER, T(0, -0.01, -0.445, 0.04, 0));
  S.add(rbox(0.054, 0.095, 0.3, 0.02, 3), OLV2, T(0, -0.005, 0.0)); S.add(rbox(0.058, 0.064, 0.7, 0.024, 3), OLV, T(0, -0.002, 0.78));
  S.add(rbox(0.05, 0.075, 0.36, 0.014, 3), DK, T(0, 0.044, 0.2));
  S.add(rbox(0.046, 0.12, 0.06, 0.018, 3), OLV2, T(0, -0.07, -0.02, 0.35, 0, 0)); guard(S, -0.02);
  S.add(cylZ(0.0125, 0.9, 18), STEEL, T(0, 0.046, 1.0)); S.add(cylZ(0.0175, 0.04, 18), DK, T(0, 0.046, 1.43)); S.add(cylZ(0.0185, 0.01, 18), YEL, T(0, 0.046, 1.4));
  for (const z of [0.82, 1.1]) S.add(cylZ(0.021, 0.016, 16), STEEL, T(0, 0.02, z));
  S.add(rbox(0.022, 0.03, 0.022, 0.006, 1), BLK, T(0, 0.075, 1.36));
  bigScope(S, G, 0.03);
  L.add(rbox(0.036, 0.026, 0.07, 0.008, 2), STEEL, T(0, 0.07, 0.1));
  L.add(tube([V(0.03, 0.07, 0.1), V(0.07, 0.066, 0.1), V(0.098, 0.04, 0.1)], 0.0085, 14, 6), STEEL); L.add(new THREE.SphereGeometry(0.019, 14, 10), YEL, T(0.104, 0.03, 0.1));
  sniperMag(M, 0.05, 0.07, 0.1);
  return finish(S, G, L, M, V(0, -0.07, 0.2), 0, { muzzle: V(0, 0.046, 1.46), fore: V(0, -0.03, 0.78), travel: 0.09, my: 0.046, mz: 1.46, slingMid: -0.48 });
}

/** SÚNG NGẮM GAUSS (điện từ): hai nòng ray song song, các VÒNG CUỘN TỪ TRƯỜNG PHÁT SÁNG xanh lam, bộ pin thay cho băng đạn. */
function rail(): THREE.Group {
  const { S, G, L, M } = sets(), E = new SB();
  S.add(rbox(0.05, 0.1, 0.26, 0.02, 3), DK2, T(0, 0.0, -0.27)); S.add(rbox(0.044, 0.04, 0.16, 0.014, 2), BLK, T(0, 0.07, -0.27)); S.add(rbox(0.056, 0.13, 0.02, 0.01, 2), RUBBER, T(0, 0.0, -0.405));
  S.add(rbox(0.07, 0.1, 0.55, 0.026, 3), BLK, T(0, 0.035, 0.22)); S.add(rbox(0.06, 0.036, 0.4, 0.014, 3), DK, T(0, 0.092, 0.2));
  S.add(rbox(0.03, 0.012, 0.8, 0.004, 2), DK2, T(0, 0.108, 0.4));
  S.add(rbox(0.045, 0.13, 0.062, 0.02, 3), BLK, T(0, -0.08, -0.03, 0.22, 0, 0)); S.add(rbox(0.047, 0.08, 0.012, 0.005, 1), OLV2, T(0, -0.074, -0.062, 0.22, 0, 0)); guard(S);
  for (const sx of [-1, 1]) { S.add(rbox(0.02, 0.026, 1.0, 0.008, 2), STEEL, T(sx * 0.026, 0.04, 0.95)); E.add(rbox(0.006, 0.006, 0.9, 0.002, 1), CYAN, T(sx * 0.0145, 0.04, 0.97)); }
  S.add(rbox(0.07, 0.07, 0.3, 0.022, 3), OLV, T(0, 0.03, 0.62));
  for (let i = 0; i < 6; i++) { const z = 0.82 + i * 0.12; S.add(rbox(0.1, 0.066, 0.05, 0.014, 2), DK, T(0, 0.04, z)); E.add(rbox(0.106, 0.072, 0.012, 0.006, 1), CYAN, T(0, 0.04, z + 0.03)); }
  S.add(rbox(0.08, 0.05, 0.05, 0.014, 2), DK2, T(0, 0.04, 1.5)); E.add(rbox(0.06, 0.036, 0.012, 0.005, 1), CYAN, T(0, 0.04, 1.535));
  bigScope(S, G, 0.014);
  L.add(rbox(0.034, 0.024, 0.08, 0.008, 2), STEEL, T(0.042, 0.062, 0.1)); L.add(new THREE.SphereGeometry(0.014, 12, 8), CYAN, T(0.066, 0.062, 0.1));
  M.add(rbox(0.062, 0.1, 0.1, 0.014, 3), DK2, T(0, 0, 0)); M.add(rbox(0.066, 0.012, 0.104, 0.005, 1), CYAN, T(0, -0.03, 0)); M.add(rbox(0.066, 0.012, 0.104, 0.005, 1), CYAN, T(0, 0.03, 0)); M.add(rbox(0.07, 0.014, 0.106, 0.006, 2), OLV, T(0, -0.057, 0));
  const g = finish(S, G, L, M, V(0, -0.11, 0.2), 0, { muzzle: V(0, 0.04, 1.56), fore: V(0, -0.04, 0.7), travel: 0.06, my: 0.04, mz: 1.56, slingMid: -0.5, slingK: 0.85 });
  g.add(E.mesh(GLOW, false)); return g;
}

/** Danh sách mẫu súng mới: id mẫu (dùng trong catalog: skin.model) → loại súng + hàm dựng. */
export const VARIANTS: Record<string, { kind: GunKind; build: () => THREE.Group }> = {
  magnum: { kind: "pistol", build: magnum }, revolver: { kind: "pistol", build: revolver }, machinepistol: { kind: "pistol", build: machinePistol }, silenced: { kind: "pistol", build: silenced },
  akm: { kind: "rifle", build: akm }, aks: { kind: "rifle", build: aks }, lmg: { kind: "rifle", build: lmg }, tacak: { kind: "rifle", build: tacticalAk },
  amr: { kind: "sniper", build: amr }, bolt: { kind: "sniper", build: bolt }, rail: { kind: "sniper", build: rail },
};
