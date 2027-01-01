/** 40 VŨ KHÍ CẬN CHIẾN — dữ liệu thuần (không import three): hình 3D dựng ở world/meleeModel.ts.
 *  Loại: 0 kiếm · 1 đao · 2 lưỡi hái · 3 dao găm · 4 thương · 5 đại kiếm. Mỗi loại 8 mẫu (k = 0..7). Đơn vị mét, chuôi ở gốc, mũi hướng +y. */
export const MELEE_SLOTS = ["mSword", "mDao", "mScythe", "mDagger", "mSpear", "mGreat"] as const;
export const MELEE_NAMES = [
  "Thanh Vân|Cự Khuyết|Hoả Lân|Trấn Nhạc|Tử Điện|Xích Tiêu|Long Tuyền|Hàn Sương",
  "Phá Quân|Lưu Phong|Khai Sơn|Câu Hồn|Huyết Ẩm|Bích Ba|Kim Bối|Dạ Xoa",
  "Vong Hồn|Song Nguyệt|Quỷ Nha|Thiên Dực|U Minh|Huyết Nguyệt|Băng Phách|Diêm La",
  "Liễu Diệp|Xà Ảnh|Nguyệt Nha|Lang Nha|Ảnh Sát|Độc Tâm|Kim Tước|Tuyết Nhận",
  "Lượng Ngân|Bá Vương|Tam Xoa|Phương Thiên|Hoả Tiêm|Thanh Long|Bạch Hổ|Phá Thiên",
  "Huyền Thiết|Trảm Mã|Phá Nhạc|Cuồng Sa|Trấn Hải|Viêm Long|Lôi Đình|Khai Thiên",
].map((s) => s.split("|"));
/** bộ vật liệu theo mẫu: [thép lưỡi, kim loại chắn tay, ngọc, da quấn chuôi] — tông trầm */
export const PAL = [
  [0xb9c0c8, 0x8d8f94, 0x2d6f8f, 0x23303a], [0x9aa0a6, 0x8a6a3a, 0x7a1420, 0x3a2016],
  [0xa2a5ad, 0xb08d46, 0x9c2a18, 0x1c1414], [0xaeb8b2, 0x6f7f5a, 0x1f6b48, 0x1e2a1e],
  [0x80848f, 0x6a6c76, 0x5b3a8c, 0x141418], [0xc4c2bd, 0xa8743f, 0x8a2a3c, 0x40221c],
  [0xd5d8dc, 0xc2a35a, 0x2c4a8a, 0x1a2036], [0x8f9bab, 0x3f4650, 0x66b5c9, 0x202830],
];
export const meleeColor = (t: number, k: number) => PAL[(k + t * 3) % 8][1];

/* ───── HIỆU ỨNG theo độ hiếm (world/weaponFx.ts): bậc 1 (hiếm) hào quang · bậc 2 (sử thi) thêm nguyên tố · bậc 3 (huyền thoại) mạnh nhất ───── */
export const FX_ELEMENTS = ["fire", "thunder", "ice", "venom", "shadow", "holy"] as const;
export type FxElement = (typeof FX_ELEMENTS)[number];
export interface WeaponFxLook { tier: number; el: FxElement }
/** nguyên tố của mẫu k = 3..7 (mẫu 0..2 không có hiệu ứng) */
const MELEE_ELEMENTS: FxElement[][] = [
  ["holy", "thunder", "fire", "holy", "ice"],
  ["shadow", "fire", "ice", "holy", "shadow"],
  ["holy", "shadow", "fire", "ice", "fire"],
  ["holy", "shadow", "venom", "holy", "ice"],
  ["holy", "fire", "thunder", "ice", "thunder"],
  ["holy", "ice", "fire", "thunder", "holy"],
];
export const meleeFxLook = (t: number, k: number): WeaponFxLook | null => (k < 3 ? null : { tier: k >= 7 ? 3 : k >= 5 ? 2 : 1, el: MELEE_ELEMENTS[t][k - 3] });
