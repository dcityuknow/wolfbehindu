import type { Look } from "../../profile/types";
import type { ItemMeta } from "../types";

/** Ngựa trọn bộ "Hàn Sương Băng Phách Mã" (slot horse): màu lông + yên + giáp đầu/ngực/lưng/chân + spike + hào quang (snow). Hình dạng dựng trong world/horseGear.ts — chỉ ngoại hình. */
export const meta: ItemMeta = { id: "horseSet.frost", slot: "horse", tokenId: 88, rarity: "legendary", vi: "Hàn Sương Băng Phách Mã", en: "Frost-Soul Winter Steed" };
export const look: Look = { t: "horseSet", set: {
  coat: { body: 0xe8eef2, mane: 0xcfe6f5, light: 0xffffff, hoof: 0x6a7a88, muzzle: 0xc8d8e4 }, saddle: { pad: 0x2a5a8a, leather: 0x6a8aa8, dark: 0x1a2a3a },
  metal: 0xcfe6f5, metal2: 0x8fb8d6, trim: 0xffffff, glow: 0x5ad8ff, head: "spike", plume: 0x8ae8ff,
  aura: { kind: "snow", color: 0xcff6ff, color2: 0x7ad0ff },
} };
