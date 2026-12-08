import type { Look } from "../../profile/types";
import type { ItemMeta } from "../types";

/** Ngựa trọn bộ "Hàn Sương Băng Phách Mã" (slot horse) — chế từ mẫu gốc Hắc Kim: thân trắng xanh, giáp lam đậm, viền BĂNG chảy màu lam, sừng đơn băng, lửa lam, hạt tuyết. Hình dạng dựng trong world/horseGear.ts — chỉ ngoại hình. */
export const meta: ItemMeta = { id: "horseSet.frost", slot: "horse", tokenId: 88, rarity: "legendary", vi: "Hàn Sương Băng Phách Mã", en: "Frost-Soul Winter Steed" };
export const look: Look = { t: "horseSet", set: {
  coat: { body: 0xeaf2f7, mane: 0x5a7a96, light: 0xffffff, hoof: 0x2a3642, muzzle: 0xd8b8c0 }, saddle: { pad: 0x1f3a5a, leather: 0x5a7690, dark: 0x142030 },
  metal: 0x243e5c, metal2: 0x1a2e46, trim: 0xdcecf8, glow: 0x5ad8ff, head: "spike", plume: 0x8ae8ff,
  aura: { kind: "snow", color: 0xcff6ff, color2: 0x7ad0ff },
  cloth: 0xf2f8fc, horn: 0xeaf9ff, steel: 0x8aa6bc, gem: 0x38c8ff,
  lava: [0x0a3f7a, 0x2bb4ff, 0xd8f6ff], flame: [0xd8f8ff, 0x4cc8ff, 0x1668b8],
} };
