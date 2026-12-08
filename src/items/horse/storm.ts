import type { Look } from "../../profile/types";
import type { ItemMeta } from "../types";

/** Ngựa trọn bộ "Lôi Đình Phích Lịch Mã" (slot horse) — chế từ mẫu gốc Hắc Kim: thân xám xanh, giáp lam đêm, viền SẤM SÉT lam-vàng chảy, hai sừng, lửa lam, hạt tia chớp. Hình dạng dựng trong world/horseGear.ts — chỉ ngoại hình. */
export const meta: ItemMeta = { id: "horseSet.storm", slot: "horse", tokenId: 94, rarity: "epic", vi: "Lôi Đình Phích Lịch Mã", en: "Thunderclap Lightning Steed" };
export const look: Look = { t: "horseSet", set: {
  coat: { body: 0xb4bcd2, mane: 0x2a3250, light: 0xe0e6f4, hoof: 0x10131f, muzzle: 0xa0a0b4 }, saddle: { pad: 0x1a2a5a, leather: 0x2a2a3a, dark: 0x0e1020 },
  metal: 0x161c34, metal2: 0x0f1426, trim: 0xfff2a0, glow: 0x58b8ff, head: "horned", plume: 0x9ad8ff,
  aura: { kind: "bolt", color: 0xfff080, color2: 0x60c0ff },
  cloth: 0xc8cee0, horn: 0xfff6c0, steel: 0x56608a, gem: 0xffe040,
  lava: [0x143d9a, 0x4aa8ff, 0xfffbc0], flame: [0xe0f4ff, 0x58b8ff, 0x2050b0],
} };
