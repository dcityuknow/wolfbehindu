import * as THREE from "three";
import { SB, T, rbox, cylZ, coneZ, tube } from "./smooth";

/**
 * SÚNG TRƯỜNG MỊN kiểu ảnh mẫu: thân đen bo tròn, ốp lót tay xanh ô-liu có rãnh M-LOK, ray Picatinny, ống ngắm đen viền vàng kính tối,
 * đèn/laser dưới nòng đuôi vàng, hãm đầu nòng + vòng vàng, báng + má tựa, băng đạn đen đế ô-liu có vạch vàng.
 *
 * GIỮ NGUYÊN quy ước của súng voxel cũ để gunpose.ts / camera.ts / nạp đạn không phải sửa: nòng hướng +z, gốc = chỗ tay phải nắm báng,
 * userData: muzzle · fore · mag (nhóm riêng) · magHome · slide (nhóm riêng, lùi -z khi bắn) · travel.
 */
export const SMAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.22 });
export const GLASS = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.3 });
export const BLK = 0x1c1d21, DK = 0x2b2d33, DK2 = 0x383b42, OLV = 0x56663f, OLV2 = 0x46543a, YEL = 0xffc933, STEEL = 0x8d929b, RUBBER = 0x121316;

export function buildRifleSmooth(): THREE.Group {
  const g = new THREE.Group(), mag = new THREE.Group(), slide = new THREE.Group();
  const S = new SB(), G = new SB(), L = new SB(), M = new SB();
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

  /* ── báng + má tựa + đế cao su ── */
  S.add(cylZ(0.023, 0.2, 18), BLK, T(0, 0.035, -0.13));
  S.add(rbox(0.054, 0.09, 0.17, 0.022, 3), OLV2, T(0, 0.022, -0.2));
  S.add(rbox(0.04, 0.022, 0.11, 0.01, 2), BLK, T(0, 0.075, -0.17));
  S.add(rbox(0.056, 0.105, 0.024, 0.011, 2), RUBBER, T(0, 0.016, -0.295));
  /* ── thân súng: hộp khóa nòng dưới + trên, ray Picatinny có rãnh ── */
  S.add(rbox(0.054, 0.078, 0.21, 0.013, 3), BLK, T(0, -0.003, 0.06));
  S.add(rbox(0.058, 0.074, 0.36, 0.016, 3), DK, T(0, 0.061, 0.15));
  S.add(rbox(0.028, 0.012, 0.86, 0.004, 2), DK2, T(0, 0.103, 0.4));
  for (let i = 0; i < 22; i++) S.add(rbox(0.032, 0.008, 0.012, 0.003, 1), BLK, T(0, 0.109, -0.01 + i * 0.038));
  S.add(rbox(0.012, 0.045, 0.06, 0.005, 2), STEEL, T(0.032, 0.062, 0.1));              // cửa sổ nhả vỏ đạn
  S.add(rbox(0.018, 0.02, 0.03, 0.006, 2), DK2, T(-0.034, 0.036, 0.02));               // cần gạt chế độ bắn
  /* ── tay cầm, bảo vệ cò, cò ── */
  S.add(rbox(0.04, 0.12, 0.056, 0.016, 3), BLK, T(0, -0.068, -0.025, 0.3, 0, 0));
  S.add(rbox(0.043, 0.07, 0.01, 0.004, 1), OLV2, T(0, -0.06, -0.052, 0.3, 0, 0));
  S.add(tube([V(0, -0.028, 0.072), V(0, -0.06, 0.098), V(0, -0.056, 0.142), V(0, -0.03, 0.162)], 0.0065, 20, 6), BLK);
  S.add(rbox(0.008, 0.03, 0.01, 0.003, 1), STEEL, T(0, -0.04, 0.108, 0.2, 0, 0));
  /* ── cổ băng đạn ── */
  S.add(rbox(0.055, 0.05, 0.1, 0.012, 2), BLK, T(0, -0.04, 0.2));
  /* ── ốp lót tay xanh ô-liu: thân + rãnh M-LOK hai bên + sọc vàng + ray trên ── */
  S.add(rbox(0.068, 0.074, 0.42, 0.026, 3), OLV, T(0, 0.03, 0.52));
  S.add(rbox(0.074, 0.08, 0.025, 0.01, 2), DK, T(0, 0.03, 0.315));
  for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) S.add(rbox(0.006, 0.013, 0.05, 0.003, 1), BLK, T(sx * 0.0345, 0.03, 0.37 + i * 0.065));
  for (const z of [0.42, 0.6]) S.add(rbox(0.07, 0.012, 0.022, 0.004, 1), YEL, T(0, 0.062, z));
  S.add(rbox(0.07, 0.01, 0.1, 0.004, 1), YEL, T(0, -0.002, 0.7));
  /* ── nòng, khối khí, đầu ruồi, hãm đầu nòng + vòng vàng ── */
  S.add(cylZ(0.0105, 0.34, 16), STEEL, T(0, 0.035, 0.85));
  S.add(rbox(0.024, 0.052, 0.034, 0.008, 2), DK, T(0, 0.07, 0.74));
  S.add(rbox(0.006, 0.034, 0.006, 0.002, 1), BLK, T(0, 0.105, 0.74));
  S.add(cylZ(0.0165, 0.075, 18), DK, T(0, 0.035, 0.985));
  for (const z of [0.965, 0.985, 1.005]) S.add(cylZ(0.0178, 0.007, 18), BLK, T(0, 0.035, z));
  S.add(cylZ(0.0182, 0.012, 18), YEL, T(0, 0.035, 0.945));
  /* ── đèn / laser dưới đầu ốp tay: thân đen + đuôi vàng + thấu kính ── */
  S.add(cylZ(0.0185, 0.13, 18), BLK, T(0, -0.012, 0.64));
  S.add(cylZ(0.0192, 0.016, 18), YEL, T(0, -0.012, 0.715));
  G.add(cylZ(0.0135, 0.004, 14), 0x9fe8ff, T(0, -0.012, 0.725));
  S.add(rbox(0.03, 0.02, 0.05, 0.008, 2), DK2, T(0, 0.0, 0.64));
  /* ── ống ngắm: đế + thân đen + sọc vàng + kính trước / sau ── */
  S.add(rbox(0.038, 0.022, 0.09, 0.008, 2), DK2, T(0, 0.118, 0.2));
  S.add(rbox(0.044, 0.056, 0.15, 0.02, 3), BLK, T(0, 0.15, 0.2));
  S.add(rbox(0.014, 0.012, 0.1, 0.005, 2), YEL, T(0, 0.183, 0.2));
  S.add(rbox(0.046, 0.016, 0.04, 0.006, 2), DK2, T(0, 0.17, 0.285));
  G.add(cylZ(0.0185, 0.008, 18), 0x0a1017, T(0, 0.15, 0.278));
  G.add(cylZ(0.0135, 0.008, 18), 0x0a1017, T(0, 0.15, 0.123));
  /* ── thanh trượt / tay kéo khóa nòng: lùi khi bắn ── */
  L.add(rbox(0.034, 0.02, 0.05, 0.008, 2), STEEL, T(0, 0.098, -0.03));
  L.add(rbox(0.012, 0.03, 0.13, 0.004, 2), STEEL, T(0.034, 0.066, 0.1));
  /* ── băng đạn (nhóm riêng, nghiêng nhẹ): đen + đế ô-liu + vạch vàng ── */
  M.add(rbox(0.046, 0.17, 0.072, 0.012, 3), BLK, T(0, 0, 0));
  M.add(rbox(0.052, 0.016, 0.078, 0.008, 2), OLV, T(0, -0.094, 0));
  M.add(rbox(0.048, 0.012, 0.074, 0.004, 1), YEL, T(0, -0.06, 0));
  for (const k of [-1, 0, 1]) M.add(rbox(0.048, 0.006, 0.05, 0.002, 1), DK2, T(0, 0.015 + k * 0.02, 0));

  g.add(S.mesh(SMAT)); g.add(G.mesh(GLASS, false));
  slide.add(L.mesh(SMAT)); mag.add(M.mesh(SMAT)); mag.rotation.x = 0.25;
  const home = new THREE.Vector3(0, -0.12, 0.2); mag.position.copy(home);
  g.add(mag, slide);
  Object.assign(g.userData, { muzzle: new THREE.Vector3(0, 0.035, 1.02), fore: new THREE.Vector3(0, -0.04, 0.46), mag, magHome: home.clone(), slide, travel: 0.07, my: 0.035, mz: 1.02 });
  return g;
}

/** Tạo khung chung: trả về các bộ gom + hàm hoàn tất (gắn nhóm băng đạn / thanh trượt, userData theo quy ước cũ). */
export function finish(S: SB, G: SB, L: SB, M: SB, home: THREE.Vector3, magRot: number, ud: { muzzle: THREE.Vector3; fore: THREE.Vector3; travel: number; my: number; mz: number; slingMid?: number; slingK?: number }) {
  const g = new THREE.Group(), mag = new THREE.Group(), slide = new THREE.Group();
  g.add(S.mesh(SMAT)); if (!G.empty) g.add(G.mesh(GLASS, false));
  if (!L.empty) slide.add(L.mesh(SMAT)); mag.add(M.mesh(SMAT)); mag.rotation.x = magRot; mag.position.copy(home); g.add(mag, slide);
  Object.assign(g.userData, { ...ud, mag, magHome: home.clone(), slide }); return g;
}

/**
 * SÚNG LỤC mịn (cùng phong cách súng trường): thanh trượt đen có khía + sọc vàng, khung xám đậm, báng ô-liu, băng đạn đen đế ô-liu, vòng vàng ở nòng.
 * Quy ước cũ: muzzle z=.3 · fore (0,-.03,.06) · magHome (0,-.115,-.022) · travel .05.
 */
export function buildPistolSmooth(): THREE.Group {
  const S = new SB(), G = new SB(), L = new SB(), M = new SB(), V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  /* thanh trượt (nhóm riêng, lùi khi bắn) */
  L.add(rbox(0.037, 0.052, 0.31, 0.014, 3), BLK, T(0, 0.055, 0.115));
  L.add(rbox(0.039, 0.006, 0.12, 0.003, 1), YEL, T(0, 0.083, 0.12));                         // sọc vàng trên thanh trượt
  for (let i = 0; i < 5; i++) L.add(rbox(0.04, 0.036, 0.007, 0.002, 1), DK2, T(0, 0.052, -0.02 + i * 0.016));   // khía kéo phía sau
  L.add(rbox(0.014, 0.014, 0.012, 0.004, 1), BLK, T(0, 0.086, -0.025)); L.add(rbox(0.008, 0.014, 0.01, 0.003, 1), BLK, T(0, 0.088, 0.255));   // chuẩn ngắm
  L.add(rbox(0.012, 0.03, 0.05, 0.004, 1), STEEL, T(0.02, 0.058, 0.07));                      // cửa sổ nhả vỏ
  /* khung + đèn dưới nòng + bảo vệ cò + cò + báng cầm */
  S.add(rbox(0.04, 0.042, 0.27, 0.013, 3), DK, T(0, 0.012, 0.1));
  for (let i = 0; i < 3; i++) S.add(rbox(0.042, 0.007, 0.02, 0.002, 1), BLK, T(0, 0.0, 0.17 + i * 0.03));
  S.add(rbox(0.032, 0.026, 0.07, 0.01, 2), BLK, T(0, -0.012, 0.215));                           // ray / đèn nhỏ
  S.add(cylZ(0.0095, 0.03, 14), STEEL, T(0, 0.055, 0.285)); S.add(cylZ(0.0115, 0.006, 14), YEL, T(0, 0.055, 0.272));
  S.add(tube([V(0, -0.006, 0.04), V(0, -0.04, 0.062), V(0, -0.038, 0.115), V(0, -0.006, 0.135)], 0.0055, 18, 6), BLK);
  S.add(rbox(0.007, 0.026, 0.009, 0.003, 1), STEEL, T(0, -0.016, 0.075, 0.2, 0, 0));
  S.add(rbox(0.044, 0.125, 0.066, 0.018, 3), BLK, T(0, -0.065, -0.012, 0.18, 0, 0));
  S.add(rbox(0.046, 0.08, 0.012, 0.005, 1), OLV2, T(0, -0.062, -0.043, 0.18, 0, 0));
  S.add(rbox(0.046, 0.075, 0.012, 0.005, 1), OLV2, T(0, -0.066, 0.02, 0.18, 0, 0));
  /* băng đạn */
  M.add(rbox(0.034, 0.1, 0.05, 0.008, 3), BLK, T(0, 0, 0)); M.add(rbox(0.04, 0.014, 0.058, 0.006, 2), OLV, T(0, -0.057, 0));
  M.add(rbox(0.036, 0.008, 0.052, 0.003, 1), YEL, T(0, -0.035, 0));
  return finish(S, G, L, M, V(0, -0.115, -0.022), 0.18, { muzzle: V(0, 0.05, 0.3), fore: V(0, -0.05, 0.17), travel: 0.05, my: 0.05, mz: 0.3 });
}

/**
 * SÚNG NGẮM mịn: báng ô-liu + má tựa, thân đen, ốp lót tay ô-liu có rãnh M-LOK + sọc vàng, nòng dài + hãm đầu nòng vòng vàng,
 * ống ngắm lớn (thân, loa trước, mắt ngắm sau, núm chỉnh, vòng vàng, kính tối), tay kéo khóa nòng có núm vàng.
 * Quy ước cũ: muzzle z=1.38 · fore (0,-.03,.4) · magHome (0,-.105,.22) · travel .09.
 */
export function buildSniperSmooth(): THREE.Group {
  const S = new SB(), G = new SB(), L = new SB(), M = new SB(), V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  /* báng + má tựa + đế cao su */
  S.add(rbox(0.068, 0.12, 0.34, 0.03, 3), OLV2, T(0, 0.0, -0.26));
  S.add(rbox(0.05, 0.045, 0.17, 0.016, 2), BLK, T(0, 0.077, -0.28));
  S.add(rbox(0.074, 0.145, 0.026, 0.012, 2), RUBBER, T(0, -0.008, -0.44));
  /* thân súng + ray + cổ băng đạn */
  S.add(rbox(0.064, 0.098, 0.7, 0.022, 3), BLK, T(0, 0.035, 0.26));
  S.add(rbox(0.03, 0.012, 0.8, 0.004, 2), DK2, T(0, 0.095, 0.3));
  for (let i = 0; i < 20; i++) S.add(rbox(0.034, 0.008, 0.012, 0.003, 1), BLK, T(0, 0.101, -0.06 + i * 0.04));
  S.add(rbox(0.062, 0.05, 0.12, 0.014, 2), BLK, T(0, -0.04, 0.22));
  /* tay cầm + bảo vệ cò + cò */
  S.add(rbox(0.045, 0.13, 0.062, 0.02, 3), BLK, T(0, -0.08, -0.03, 0.22, 0, 0));
  S.add(rbox(0.047, 0.08, 0.012, 0.005, 1), OLV2, T(0, -0.074, -0.062, 0.22, 0, 0));
  S.add(tube([V(0, -0.012, 0.06), V(0, -0.05, 0.085), V(0, -0.048, 0.14), V(0, -0.012, 0.16)], 0.006, 18, 6), BLK);
  S.add(rbox(0.008, 0.028, 0.01, 0.003, 1), STEEL, T(0, -0.025, 0.095, 0.2, 0, 0));
  /* ốp lót tay ô-liu + rãnh M-LOK + sọc vàng */
  S.add(rbox(0.072, 0.078, 0.55, 0.028, 3), OLV, T(0, 0.028, 0.735));
  S.add(rbox(0.078, 0.084, 0.026, 0.01, 2), DK, T(0, 0.028, 0.47));
  for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) S.add(rbox(0.006, 0.013, 0.05, 0.003, 1), BLK, T(sx * 0.0365, 0.028, 0.585 + i * 0.07));
  for (const z of [0.605, 0.885]) S.add(rbox(0.074, 0.012, 0.022, 0.004, 1), YEL, T(0, 0.063, z));
  /* nòng dài + hãm đầu nòng + vòng vàng */
  S.add(cylZ(0.0125, 0.55, 18), STEEL, T(0, 0.04, 1.06));
  S.add(cylZ(0.021, 0.12, 20), DK, T(0, 0.04, 1.325));
  for (const z of [1.29, 1.325, 1.36]) S.add(cylZ(0.0235, 0.008, 20), BLK, T(0, 0.04, z));
  S.add(cylZ(0.0245, 0.014, 20), YEL, T(0, 0.04, 1.27));
  /* ống ngắm lớn */
  for (const z of [0.2, 0.42]) { S.add(rbox(0.046, 0.032, 0.055, 0.01, 2), DK2, T(0, 0.114, z)); S.add(cylZ(0.0345, 0.034, 22), DK2, T(0, 0.158, z)); S.add(cylZ(0.0355, 0.008, 22), YEL, T(0, 0.158, z + 0.022)); }
  S.add(cylZ(0.029, 0.4, 24), BLK, T(0, 0.158, 0.31));
  S.add(coneZ(0.029, 0.047, 0.13, 24), BLK, T(0, 0.158, 0.545));
  S.add(coneZ(0.039, 0.029, 0.09, 24), BLK, T(0, 0.158, 0.065));
  S.add(new THREE.CylinderGeometry(0.014, 0.014, 0.028, 16), DK2, T(0, 0.196, 0.31));                  // núm chỉnh trên
  S.add(new THREE.CylinderGeometry(0.0145, 0.0145, 0.012, 16), YEL, T(0, 0.213, 0.31));
  S.add(new THREE.CylinderGeometry(0.014, 0.014, 0.028, 16), DK2, T(0.038, 0.158, 0.31, 0, 0, Math.PI / 2));   // núm chỉnh bên
  G.add(cylZ(0.0425, 0.006, 24), 0x0a1017, T(0, 0.158, 0.615)); G.add(cylZ(0.0305, 0.006, 24), 0x0a1017, T(0, 0.158, 0.02));
  /* tay kéo khóa nòng bẻ ngang + núm vàng (nhóm trượt) */
  L.add(rbox(0.036, 0.024, 0.06, 0.008, 2), STEEL, T(0, 0.06, 0.1));
  L.add(tube([V(0.03, 0.06, 0.1), V(0.062, 0.058, 0.1), V(0.082, 0.045, 0.1)], 0.0085, 14, 6), STEEL);
  L.add(new THREE.SphereGeometry(0.017, 14, 10), YEL, T(0.088, 0.04, 0.1));
  /* băng đạn */
  M.add(rbox(0.054, 0.11, 0.088, 0.014, 3), BLK, T(0, 0, 0)); M.add(rbox(0.06, 0.014, 0.094, 0.007, 2), OLV, T(0, -0.062, 0));
  M.add(rbox(0.056, 0.008, 0.09, 0.003, 1), YEL, T(0, -0.038, 0));
  return finish(S, G, L, M, V(0, -0.105, 0.22), 0, { muzzle: V(0, 0.04, 1.38), fore: V(0, -0.045, 0.52), travel: 0.09, my: 0.04, mz: 1.38 });
}
