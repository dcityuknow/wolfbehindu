import type { Look } from "../../profile/types";
import type { ItemMeta } from "../types";

/** Ngựa trọn bộ "Liệt Hỏa Xích Diễm Câu" (slot horse): màu lông + yên + giáp đầu/ngực/lưng/chân + horned + hào quang (ember). Hình dạng dựng trong world/horseGear.ts — chỉ ngoại hình. */
export const meta: ItemMeta = { id: "horseSet.lava", slot: "horse", tokenId: 87, rarity: "legendary", vi: "Liệt Hỏa Xích Diễm Câu", en: "Blazing Crimson-Flame Steed" };
export const look: Look = { t: "horseSet", set: {
  coat: { body: 0x15151a, mane: 0x0a0a0c, light: 0x2a2a30, hoof: 0x050505, muzzle: 0x26262b }, saddle: { pad: 0x1a1a1f, leather: 0x3a2a1a, dark: 0x120f0c },
  metal: 0x1b1b22, metal2: 0x2a2a33, trim: 0xeee0b8, glow: 0xff6a1a, head: "horned", plume: 0xff7a1a,
  aura: { kind: "ember", color: 0xff8a30, color2: 0xffd060 },
} };
