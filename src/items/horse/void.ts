import type { Look } from "../../profile/types";
import type { ItemMeta } from "../types";

/** Ngựa trọn bộ "U Minh Hư Không Mã" (slot horse): màu lông + yên + giáp đầu/ngực/lưng/chân + spike + hào quang (void). Hình dạng dựng trong world/horseGear.ts — chỉ ngoại hình. */
export const meta: ItemMeta = { id: "horseSet.void", slot: "horse", tokenId: 91, rarity: "legendary", vi: "U Minh Hư Không Mã", en: "Netherworld Void Steed" };
export const look: Look = { t: "horseSet", set: {
  coat: { body: 0x15101f, mane: 0x0a0612, light: 0x2a1c40, hoof: 0x050308, muzzle: 0x241a38 }, saddle: { pad: 0x2a1450, leather: 0x1c1030, dark: 0x0c0618 },
  metal: 0x2a1e44, metal2: 0x181028, trim: 0xd9b8ff, glow: 0xb050ff, head: "spike", plume: 0xc070ff,
  aura: { kind: "void", color: 0xb060ff, color2: 0xff70e0 },
} };
