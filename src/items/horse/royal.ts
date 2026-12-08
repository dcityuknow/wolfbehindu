import type { Look } from "../../profile/types";
import type { ItemMeta } from "../types";

/** Ngựa trọn bộ "Cửu Tiêu Hoàng Long Mã" (slot horse) — chế từ mẫu gốc Hắc Kim: thân trắng ngà, giáp đỏ thẫm, viền VÀNG NÓNG CHẢY, mão vàng, lửa vàng, hạt sao. Hình dạng dựng trong world/horseGear.ts — chỉ ngoại hình. */
export const meta: ItemMeta = { id: "horseSet.royal", slot: "horse", tokenId: 89, rarity: "legendary", vi: "Cửu Tiêu Hoàng Long Mã", en: "Nine-Heavens Imperial Dragon Steed" };
export const look: Look = { t: "horseSet", set: {
  coat: { body: 0xf4efe4, mane: 0xb8964a, light: 0xffffff, hoof: 0x7a6a40, muzzle: 0xe3b9a6 }, saddle: { pad: 0x8a1830, leather: 0x4a2a10, dark: 0x2a1408 },
  metal: 0x6a1224, metal2: 0x480c19, trim: 0xffd860, glow: 0xffd060, head: "crown", plume: 0xffd860,
  aura: { kind: "star", color: 0xfff0a0, color2: 0xffc040 },
  cloth: 0xfaf3e0, horn: 0xfff1c8, steel: 0xb89040, gem: 0xff3050,
  lava: [0x8a5200, 0xffbe2a, 0xfff4b0], flame: [0xfff0b0, 0xffc030, 0xc07010],
} };
