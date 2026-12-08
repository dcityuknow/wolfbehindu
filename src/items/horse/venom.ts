import type { Look } from "../../profile/types";
import type { ItemMeta } from "../types";

/** Ngựa trọn bộ "Bích Lân Độc Mãng Mã" (slot horse): màu lông + yên + giáp đầu/ngực/lưng/chân + crest + hào quang (leaf). Hình dạng dựng trong world/horseGear.ts — chỉ ngoại hình. */
export const meta: ItemMeta = { id: "horseSet.venom", slot: "horse", tokenId: 90, rarity: "epic", vi: "Bích Lân Độc Mãng Mã", en: "Jade-Scale Venom Python Steed" };
export const look: Look = { t: "horseSet", set: {
  coat: { body: 0x14201a, mane: 0x0a120e, light: 0x24382c, hoof: 0x050805, muzzle: 0x1e2e24 }, saddle: { pad: 0x1c4a24, leather: 0x2a3a1a, dark: 0x0e1a10 },
  metal: 0x1c3a26, metal2: 0x142a1b, trim: 0xb8ff5a, glow: 0x62ff3a, head: "crest", plume: 0x7aff4a,
  aura: { kind: "leaf", color: 0x6aff4a, color2: 0xd0ff80 },
} };
