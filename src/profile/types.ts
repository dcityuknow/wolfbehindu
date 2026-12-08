/**
 * Hồ sơ ngoại hình theo ví. CHỈ NGOẠI HÌNH: mọi vật phẩm là DỮ LIỆU (màu / kiểu mũ), không có mã chạy,
 * không có trường nào đụng tới máu, sát thương, tốc độ, tầm bắn, băng đạn, hitbox hay tầm nhìn của Bot.
 */
export const SLOTS = ["outfit", "head", "face", "eyes", "gloves", "back", "gunPistol", "gunRifle", "gunSniper", "horse", "trail", "emote"] as const;
export type Slot = (typeof SLOTS)[number];
export type Rarity = "common" | "uncommon" | "rare" | "epic" | "legendary";
export type GunKind = "pistol" | "rifle" | "sniper";

/** Skin súng: bảng MÀU (ốp tay/báng, điểm nhấn vàng, thân đen) + tuỳ chọn `model` = mẫu súng có HÌNH DÁNG riêng (world/gunvariants.ts). Chỉ ngoại hình — số liệu bắn vẫn theo loại súng gốc. */
export interface GunSkin { furniture?: number; accent?: number; body?: number; steel?: number; model?: string }
export interface HorseCoatLook { body: number; mane: number; light: number; hoof: number; muzzle: number; legs?: number }
export interface SaddleLook { pad: number; leather: number; dark: number }

/** MẮT ANIME (slot eyes): màu tròng (rìa → tâm), đồng tử, mi, phấn mắt, má hồng, hào quang phát sáng, sao lấp lánh. Chỉ ngoại hình — vẽ ở world/eyeTex.ts + eyeRig.ts. */
export type EyePupil = "round" | "slit" | "star" | "heart" | "cross" | "ring" | "swirl" | "none";
export type EyeSparkle = "none" | "stars" | "gems" | "hearts" | "snow";
export interface EyeLook {
  iris: number; iris2: number;      // màu tròng: rìa (tối) → tâm (sáng)
  pupil?: EyePupil; pupilC?: number; // hình + màu đồng tử (mặc định tròn, gần đen)
  lash?: number;                     // màu viền mi + lông mi (mặc định gần đen)
  shadow?: number; blush?: number;   // phấn mắt phía trên · má hồng phía dưới
  sclera?: number;                   // màu lòng trắng (mặc định trắng; đen = mắt hư không)
  glow?: number;                     // có = mắt PHÁT SÁNG (quầng cộng sáng màu này + tròng tự sáng)
  sparkle?: EyeSparkle; sparkC?: number;   // sao / ngọc / tim / tuyết nhấp nháy quanh mắt
  big?: number;                      // phóng to mắt (1 = chuẩn)
  hl?: number;                       // độ lớn điểm sáng (0 = không, mặc định 1)
  gloss?: boolean;                   // ánh nước long lanh ở nửa dưới tròng
  rainbow?: boolean;                 // tròng cầu vồng
}

/** NGỰA TRỌN BỘ (slot horse, kiểu horseSet): một con ngựa có tên riêng, đi kèm một bộ — giáp đầu / ngực / lưng / chân, yên, sừng-mão-gạc, lửa bờm + đuôi và hào quang. Chỉ ngoại hình. */
export type HorseHead = "horned" | "crest" | "crown" | "antler" | "spike";
export type HorseAura = "ember" | "snow" | "star" | "leaf" | "bolt" | "void";
export interface HorseSetLook {
  coat: HorseCoatLook; saddle: SaddleLook;
  metal: number;    // giáp đầu · ngực · chân
  metal2: number;   // giáp lưng / hông + phụ kiện yên
  trim: number;     // sừng · mão · viền yên
  glow: number;     // màu đường nối giáp phát sáng + mắt
  head: HorseHead;
  plume: number | null;   // màu lửa / ánh sáng ở bờm + đuôi (null = không có)
  aura: { kind: HorseAura; color: number; color2: number };   // hào quang: viền sáng + hạt lấp lánh + vòng sáng dưới đất
}

/** Kiểu hiệu ứng của vật phẩm — mỗi kiểu chỉ mang màu / kiểu mũ, không mang số liệu chiến đấu. */
export type Look =
  | { t: "def"; def: Record<string, unknown>; outfitNation?: string }
  | { t: "gun"; gun: GunKind; skin: GunSkin }
  | { t: "horse"; coat: HorseCoatLook; saddle?: SaddleLook }   // ngựa nguyên con: màu lông (+ yên riêng nếu có)
  | { t: "horseSet"; set: HorseSetLook }
  | { t: "eyes"; eyes: EyeLook }
  | { t: "trail"; color: number };

export interface Item {
  id: string; slot: Slot; name: { vi: string; en: string }; rarity: Rarity;
  /** số hiệu ERC-1155 (giai đoạn 3) — KHÔNG bao giờ đổi sau khi đã phát hành */
  tokenId: number;
  free: boolean;
  /** màu CSS để vẽ ô xem trước trong phòng thay đồ */
  preview: string;
  /** thành tựu mở khoá món này (giai đoạn 2); không có = chỉ mua / nhận nơi khác */
  unlock?: string;
  look: Look;
}

export interface Profile {
  address: string; name: string;
  /** các món đã sở hữu (món miễn phí luôn coi là sở hữu — xem store.owns) */
  owned: string[];
  equipped: Partial<Record<Slot, string>>;
  version: number;
  /** thành tựu đã mở + bộ đếm cho thành tựu nhiều bước (giai đoạn 2) */
  unlocked: string[];
  stats: Record<string, number>;
}
