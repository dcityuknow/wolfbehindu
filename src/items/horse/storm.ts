import type { Look } from "../../profile/types";
import type { ItemMeta } from "../types";

/** Ngựa trọn bộ "Lôi Đình Phích Lịch Mã" (slot horse): màu lông + yên + giáp đầu/ngực/lưng/chân + horned + hào quang (bolt). Hình dạng dựng trong world/horseGear.ts — chỉ ngoại hình. */
export const meta: ItemMeta = { id: "horseSet.storm", slot: "horse", tokenId: 94, rarity: "epic", vi: "Lôi Đình Phích Lịch Mã", en: "Thunderclap Lightning Steed" };
export const look: Look = { t: "horseSet", set: {
  coat: { body: 0x23283a, mane: 0x11141f, light: 0x3a4260, hoof: 0x07080c, muzzle: 0x2a3048 }, saddle: { pad: 0x1a2a5a, leather: 0x2a2a3a, dark: 0x0e1020 },
  metal: 0x2c3550, metal2: 0x1f2640, trim: 0xfff2a0, glow: 0x58b8ff, head: "horned", plume: 0x9ad8ff,
  aura: { kind: "bolt", color: 0xfff080, color2: 0x60c0ff },
} };
