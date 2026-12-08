import type { Look } from "../../profile/types";
import type { ItemMeta } from "../types";

/** Ngựa trọn bộ "Liệt Hỏa Xích Diễm Câu" (slot horse) — MẪU GỐC "Hắc Kim": thân trắng, giáp đen viền dung nham, đai chân vàng, sừng trắng vòng vàng, yên + túi, lửa bờm / đuôi / cổ chân, mắt + móng phát sáng. Hình dạng dựng trong world/horseGear.ts — chỉ ngoại hình. */
export const meta: ItemMeta = { id: "horseSet.lava", slot: "horse", tokenId: 87, rarity: "legendary", vi: "Liệt Hỏa Xích Diễm Câu", en: "Blazing Crimson-Flame Steed" };
export const look: Look = { t: "horseSet", set: {
  coat: { body: 0xf0eee9, mane: 0x3a3b44, light: 0xffffff, hoof: 0x2a2220, muzzle: 0xe2a3a3 }, saddle: { pad: 0x3a2412, leather: 0x6b4020, dark: 0x17171c },
  metal: 0x212129, metal2: 0x17171f, trim: 0xe6b238, glow: 0xff6a1a, head: "horned", plume: 0xff7a1a,
  aura: { kind: "ember", color: 0xff8a30, color2: 0xffd060 },
  cloth: 0xe9e8ee, horn: 0xf6f3ea, steel: 0x6a6c76, gem: 0xc01414,
  lava: [0x8c0d00, 0xff6b08, 0xffb32e], flame: [0xffa033, 0xff6108, 0xcc1a05],
} };
