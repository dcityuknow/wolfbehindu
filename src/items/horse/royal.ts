import type { Look } from "../../profile/types";
import type { ItemMeta } from "../types";

/** Bộ giáp ngựa "Ngựa Giáp Hoàng Gia": màu lông + yên + giáp đầu/ngực/lưng/chân + crown + hào quang (star). Hình dạng dựng trong world/horseGear.ts — chỉ ngoại hình. */
export const meta: ItemMeta = { id: "horseSet.royal", slot: "horseSet", tokenId: 89, rarity: "legendary", vi: "Ngựa Giáp Hoàng Gia", en: "Royal warhorse" };
export const look: Look = { t: "horseSet", set: {
  coat: { body: 0xf4efe4, mane: 0xf5e6b8, light: 0xffffff, hoof: 0x8a7a50, muzzle: 0xe0b8a8 }, saddle: { pad: 0x8a1830, leather: 0x4a2a10, dark: 0x2a1408 },
  metal: 0xc9a032, metal2: 0x8a6a1c, trim: 0xfff0b0, glow: 0xffe070, head: "crown", plume: 0xffd860,
  aura: { kind: "star", color: 0xfff0a0, color2: 0xffc040 },
} };
