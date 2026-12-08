import type { Look } from "../../profile/types";
import type { ItemMeta } from "../types";

/** Ngựa trọn bộ "Bích Lân Độc Mãng Mã" (slot horse) — chế từ mẫu gốc Hắc Kim: thân xanh nhạt, giáp xanh lục gần đen, viền ĐỘC lục chảy, mào vây, lửa lục, hạt lá. Hình dạng dựng trong world/horseGear.ts — chỉ ngoại hình. */
export const meta: ItemMeta = { id: "horseSet.venom", slot: "horse", tokenId: 90, rarity: "epic", vi: "Bích Lân Độc Mãng Mã", en: "Jade-Scale Venom Python Steed" };
export const look: Look = { t: "horseSet", set: {
  coat: { body: 0x93a89a, mane: 0x1c3326, light: 0xc6d8cc, hoof: 0x0c140e, muzzle: 0xb59c96 }, saddle: { pad: 0x1c4a24, leather: 0x3a4a22, dark: 0x0e1a10 },
  metal: 0x0f2417, metal2: 0x0a1a10, trim: 0xa6f542, glow: 0x62ff3a, head: "crest", plume: 0x7aff4a,
  aura: { kind: "leaf", color: 0x6aff4a, color2: 0xd0ff80 },
  cloth: 0xaabdb0, horn: 0xe6ffd0, steel: 0x4f7a55, gem: 0x6dff3a,
  lava: [0x0b5a12, 0x38ff2c, 0xdfff8a], flame: [0xe8ffb0, 0x58ff30, 0x0f7a1a],
} };
