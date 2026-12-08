import type { Look } from "../../profile/types";
import type { ItemMeta } from "../types";

/** Ngựa trọn bộ "Tuyết Lộc Ngự Phong Mã" (slot horse): màu lông + yên + giáp đầu/ngực/lưng/chân + antler + hào quang (snow). Hình dạng dựng trong world/horseGear.ts — chỉ ngoại hình. */
export const meta: ItemMeta = { id: "horseSet.reindeer", slot: "horse", tokenId: 93, rarity: "epic", vi: "Tuyết Lộc Ngự Phong Mã", en: "Snow-Antler Wind-Riding Steed" };
export const look: Look = { t: "horseSet", set: {
  coat: { body: 0xa0521f, mane: 0x6b3213, light: 0xd8a566, hoof: 0x2a1a10, muzzle: 0x7a4020 }, saddle: { pad: 0xb02424, leather: 0x1f6a3a, dark: 0x3a2410 },
  metal: 0xb02424, metal2: 0x1f6a3a, trim: 0xf3e3b0, glow: 0xffd24d, head: "antler", plume: 0xffe8a0,
  aura: { kind: "snow", color: 0xffffff, color2: 0xffd24d },
} };
