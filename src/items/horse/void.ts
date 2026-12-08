import type { Look } from "../../profile/types";
import type { ItemMeta } from "../types";

/** Ngựa trọn bộ "U Minh Hư Không Mã" (slot horse) — chế từ mẫu gốc Hắc Kim: thân tím sẫm, giáp đen hư không, viền TÍM-HỒNG chảy, sừng đơn, lửa tím, hạt xoáy. Hình dạng dựng trong world/horseGear.ts — chỉ ngoại hình. */
export const meta: ItemMeta = { id: "horseSet.void", slot: "horse", tokenId: 91, rarity: "legendary", vi: "U Minh Hư Không Mã", en: "Netherworld Void Steed" };
export const look: Look = { t: "horseSet", set: {
  coat: { body: 0x2f2446, mane: 0x120a22, light: 0x4a3a6a, hoof: 0x08040f, muzzle: 0x3a2a52 }, saddle: { pad: 0x2a1450, leather: 0x1c1030, dark: 0x0c0618 },
  metal: 0x0d0818, metal2: 0x090510, trim: 0xe3c8ff, glow: 0xb050ff, head: "spike", plume: 0xc070ff,
  aura: { kind: "void", color: 0xb060ff, color2: 0xff70e0 },
  cloth: 0x3d2f5c, horn: 0xe8d6ff, steel: 0x5a3f86, gem: 0xd070ff,
  lava: [0x4b0a8c, 0xb44dff, 0xff9af0], flame: [0xf0d0ff, 0xc070ff, 0x5a14a0],
} };
