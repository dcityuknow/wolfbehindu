import type { Look } from "../../profile/types";
import type { ItemMeta } from "../types";

/** Ngựa trọn bộ "Tuyết Lộc Ngự Phong Mã" (slot horse) — chế từ mẫu gốc Hắc Kim: thân nâu hạt dẻ, giáp đỏ + lục Giáng Sinh, viền ĐÈN VÀNG chảy, gạc nai, lửa vàng nhạt, hạt tuyết. Hình dạng dựng trong world/horseGear.ts — chỉ ngoại hình. */
export const meta: ItemMeta = { id: "horseSet.reindeer", slot: "horse", tokenId: 93, rarity: "epic", vi: "Tuyết Lộc Ngự Phong Mã", en: "Snow-Antler Wind-Riding Steed" };
export const look: Look = { t: "horseSet", set: {
  coat: { body: 0xa65a28, mane: 0x5a2a10, light: 0xe8bd80, hoof: 0x2a1a10, muzzle: 0xe0b090 }, saddle: { pad: 0xb02424, leather: 0x1f6a3a, dark: 0x3a2410 },
  metal: 0x9a1c1c, metal2: 0x1f5a34, trim: 0xf3e3b0, glow: 0xffd24d, head: "antler", plume: 0xffe8a0,
  aura: { kind: "snow", color: 0xffffff, color2: 0xffd24d },
  cloth: 0xf4ead8, horn: 0xf3e3b0, steel: 0xc8a860, gem: 0xff3a3a,
  lava: [0x8a5a00, 0xffc83a, 0xfff4c0], flame: [0xfff0c0, 0xffd24d, 0xc87a10],
} };
