
/** VŨ KHÍ CẬN CHIẾN. Chuột trái = chém thường, chuột phải = skill. Chỉnh cân bằng ở bảng này.
 *  reach (m) · arc = cos nửa góc chém · cd = hồi skill (s). Hình dáng 40 mẫu: world/meleeModel.ts. */
export const MELEE = [
  { id: "sword", vi: "Kiếm", skill: "Kiếm khí", dmg: 40, reach: 2.6, arc: 0.6, rate: 2, cd: 6, color: 0x6fd8ff },
  { id: "dao", vi: "Đao", skill: "Toàn phong trảm", dmg: 52, reach: 2.6, arc: 0.45, rate: 1.4, cd: 8, color: 0xffb03a },
  { id: "scythe", vi: "Lưỡi hái", skill: "Gặt hồn", dmg: 48, reach: 3.4, arc: 0.35, rate: 1.1, cd: 10, color: 0xb266ff },
  { id: "dagger", vi: "Song dao", skill: "Ám ảnh bộ", dmg: 26, reach: 1.9, arc: 0.65, rate: 3.6, cd: 7, color: 0xff4d6d },
  { id: "spear", vi: "Thương", skill: "Xuyên vân", dmg: 36, reach: 3.8, arc: 0.85, rate: 1.7, cd: 7, color: 0x5fe08a },
  { id: "great", vi: "Đại kiếm", skill: "Phá thiên trảm", dmg: 64, reach: 3.0, arc: 0.4, rate: 1.05, cd: 10, color: 0xff7a3a },
];
export const MEL = { on: false, i: 0, cd: 0, skillCd: MELEE.map(() => 0), swing: 0, hit: false, skill: false, skill2: false, charge: 0, power: 0, step: 0, chain: 0, stop: 0, cd2: MELEE.map(() => 0) };

/** Combo đòn thường: [nghiêng mặt chém, chiều quét, góc (rad), ×dmg, ×tầm, ×hồi, đẩy lùi m] */
export const COMBO: number[][][] = [
  [[0.35, 1, 2, 0.9, 1, 1, 0], [-0.35, -1, 2, 1, 1, 1, 0], [1.45, 1, 2.2, 1.35, 1.1, 1.7, 1]],
  [[0.6, 1, 2.3, 1, 1, 1, 0], [-0.1, -1, 2.8, 1.1, 1, 1.1, 0], [1.5, 1, 2.5, 1.5, 1.05, 1.9, 1.5]],
  [[0.15, 1, 2.6, 0.9, 1, 1, 0], [-0.25, -1, 2.8, 1, 1, 1, 0], [0, 1, 6.28, 1.35, 1, 1.8, 1]],
  [[0.5, 1, 1.7, 0.85, 1, 0.8, 0], [-0.5, -1, 1.7, 0.85, 1, 0.8, 0], [1.3, 1, 1.6, 1, 1, 0.8, 0], [0, -1, 3, 1.6, 1.15, 1.8, 0.5]],
  [[1.57, 1, 0.8, 0.9, 1, 1, 0], [1.57, -1, 0.8, 1, 1.05, 1, 0], [0, 1, 3, 1.4, 1, 1.7, 1.8]],
  [[0.6, 1, 2.4, 1, 1, 1.1, 0.3], [-0.1, -1, 2.9, 1.15, 1, 1.2, 0.3], [1.5, 1, 2.6, 1.6, 1.1, 2, 2]],
];
export const SKILL2 = [
  { vi: "Vạn kiếm trận", cd: 14 }, { vi: "Liệt địa trảm", cd: 16 }, { vi: "Huyết nguyệt", cd: 15 },
  { vi: "Thiên nhận vũ", cd: 12 }, { vi: "Long vũ", cd: 14 }, { vi: "Thiên kiếm giáng", cd: 17 },
];

export { buildMelee } from "../world/meleeModel";
