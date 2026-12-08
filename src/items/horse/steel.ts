import type { Look } from "../../profile/types";
import type { ItemMeta } from "../types";

/** Ngựa trọn bộ "Huyền Thiết Kim Cang Mã" (slot horse): màu lông + yên + giáp đầu/ngực/lưng/chân + crest + hào quang (star). Hình dạng dựng trong world/horseGear.ts — chỉ ngoại hình. */
export const meta: ItemMeta = { id: "horseSet.steel", slot: "horse", tokenId: 92, rarity: "epic", vi: "Huyền Thiết Kim Cang Mã", en: "Dark-Iron Vajra Steed" };
export const look: Look = { t: "horseSet", set: {
  coat: { body: 0x8c9096, mane: 0x4c4f55, light: 0xb0b3b8, hoof: 0x222222, muzzle: 0x5d6066 }, saddle: { pad: 0x1c3c8a, leather: 0x3a2410, dark: 0x1a1a20 },
  metal: 0xaab0ba, metal2: 0x7a808a, trim: 0xe6e8ea, glow: 0x6ab0ff, head: "crest", plume: null,
  aura: { kind: "star", color: 0xdfe8ff, color2: 0x9ac0ff },
} };
