import type { Look } from "../../profile/types";
import type { ItemMeta } from "../types";

/** Ngựa trọn bộ "Huyền Thiết Kim Cang Mã" (slot horse) — chế từ mẫu gốc Hắc Kim: thân xám thép, giáp thép sẫm, viền ĐIỆN lam chảy, mào vây, KHÔNG có lửa bờm / đuôi, hạt sao. Hình dạng dựng trong world/horseGear.ts — chỉ ngoại hình. */
export const meta: ItemMeta = { id: "horseSet.steel", slot: "horse", tokenId: 92, rarity: "epic", vi: "Huyền Thiết Kim Cang Mã", en: "Dark-Iron Vajra Steed" };
export const look: Look = { t: "horseSet", set: {
  coat: { body: 0xaeb4bc, mane: 0x4a4f58, light: 0xd0d4da, hoof: 0x22262c, muzzle: 0x8d8e94 }, saddle: { pad: 0x1c3c8a, leather: 0x3a2410, dark: 0x1a1a20 },
  metal: 0x3c424c, metal2: 0x2c313a, trim: 0xe8edf2, glow: 0x6ab0ff, head: "crest", plume: null,
  aura: { kind: "star", color: 0xdfe8ff, color2: 0x9ac0ff },
  cloth: 0xc4cad2, horn: 0xf2f6fa, steel: 0x7a828e, gem: 0x5ab0ff,
  lava: [0x1c3f78, 0x4f9cff, 0xe8f4ff], flame: [0xe8f4ff, 0x5aa8ff, 0x1c4a9a],
} };
