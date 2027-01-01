import type { WeaponFxLook } from "./meleeShapes";
/**
 * Hồ sơ ngoại hình theo ví. Riêng áo quần (outfit) có thêm chỉ số phòng thủ / máu theo độ hiếm (profile/stats.ts). Còn lại CHỈ NGOẠI HÌNH: mọi vật phẩm là DỮ LIỆU (màu / kiểu mũ), không có mã chạy,
 * không có trường nào đụng tới máu, sát thương, tốc độ, tầm bắn, băng đạn, hitbox hay tầm nhìn của Bot.
 */
export const SLOTS = ["outfit", "hair", "beard", "head", "face", "eyes", "gloves", "back", "gunPistol", "gunRifle", "gunSniper", "horse", "trail", "mSword", "mDao", "mScythe", "mDagger", "mSpear", "mGreat", "emote"] as const;
export type Slot = (typeof SLOTS)[number];
export type Rarity = "common" | "uncommon" | "rare" | "epic" | "legendary";
export type GunKind = "pistol" | "rifle" | "sniper";

/** Skin súng: bảng MÀU (ốp tay/báng, điểm nhấn vàng, thân đen) + tuỳ chọn `model` = mẫu súng có HÌNH DÁNG riêng (world/gunvariants.ts). Chỉ ngoại hình — số liệu bắn vẫn theo loại súng gốc. */
export interface GunSkin { furniture?: number; accent?: number; body?: number; steel?: number; model?: string; fx?: WeaponFxLook }
export interface HorseCoatLook { body: number; mane: number; light: number; hoof: number; muzzle: number; legs?: number }
export interface SaddleLook { pad: number; leather: number; dark: number }

/** SKIN GĂNG TAY (slot gloves): kiểu dáng + bảng màu. Dữ liệu thuần — phần dựng hình (giáp, gai, móng, vân phát sáng, hào quang, hạt) nằm ở world/gloveSkin.ts.
 *  c1 = màu nền găng · c2 = màu tối (khớp, viền, giáp phụ) · c3 = màu nhấn / vân phát sáng / đá quý · glow = màu hào quang (bỏ trống = lấy c3). Chỉ ngoại hình. */
export const GLOVE_STYLES = ["tactical", "dragon", "tech", "gold", "shadow", "ice", "venom", "thunder", "neon"] as const;
export type GloveStyle = (typeof GLOVE_STYLES)[number];
export interface GloveSkin { style: GloveStyle; c1: number; c2: number; c3: number; glow?: number }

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
export type HorseHead = "horned" | "crest" | "crown" | "antler" | "spike" | "none";
export type HorseAura = "ember" | "snow" | "star" | "leaf" | "bolt" | "void";
export interface HorseSetLook {
  coat: HorseCoatLook; saddle: SaddleLook;
  metal: number;    // giáp đầu · cổ · ngực · lưng (tấm giáp chính — mẫu Hắc Kim: đen)
  metal2: number;   // giáp chân + phụ kiện yên (tối hơn một chút)
  trim: number;     // đai chân · vòng sừng · huy hiệu · viền yên (mẫu: vàng)
  glow: number;     // màu mắt + ngọc phát sáng (và màu gốc để suy ra dung nham / lửa nếu không khai báo riêng)
  head: HorseHead;
  plume: number | null;   // màu lửa bờm + đuôi + lông vũ cổ chân (null = không có lửa)
  aura: { kind: HorseAura; color: number; color2: number };   // hạt lấp lánh nhẹ quanh chân / đuôi (KHÔNG còn quầng sáng toàn thân hay vòng sáng dưới đất)
  /* ── các trường dưới đây tuỳ chọn: bỏ qua thì tự suy ra từ màu ở trên (xem horseGear.ts → palette) ── */
  cloth?: number;   // vải phủ bụng + hông (mặc định = màu lông)
  horn?: number;    // sừng / gạc (mặc định trắng ngà)
  steel?: number;   // khớp cổ chân
  gem?: number;     // ngọc huy hiệu + túi yên
  lava?: [number, number, number];    // dòng dung nham chảy trên đường viền giáp: tối · giữa · sáng nhất
  flame?: [number, number, number];   // lửa: lõi · giữa · chóp
  fx?: boolean;     // false = bản "giáp thường": không dung nham / lửa / phát sáng / hạt — chỉ giáp + đai + yên túi (dùng cho ngựa đổi màu lông)
}

/** Kiểu hiệu ứng của vật phẩm — mỗi kiểu chỉ mang màu / kiểu mũ, không mang số liệu chiến đấu. */
export type Look =
  | { t: "def"; def: Record<string, unknown>; outfitNation?: string }
  | { t: "gun"; gun: GunKind; skin: GunSkin }
  | { t: "horse"; coat: HorseCoatLook; saddle?: SaddleLook }   // ngựa nguyên con: màu lông (+ yên riêng nếu có)
  | { t: "horseSet"; set: HorseSetLook }
  | { t: "eyes"; eyes: EyeLook }
  | { t: "trail"; color: number }
  | { t: "melee"; type: number; k: number };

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
