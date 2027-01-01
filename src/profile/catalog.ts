import { GLOVE_STYLES, type EyeLook, type GloveSkin, type GunSkin, type Item, type Look, type Rarity, type Slot } from "./types";
import { ITEM_MODULES } from "../items";
import { MELEE_NAMES, MELEE_SLOTS, meleeColor, type FxElement } from "./meleeShapes";

/** Danh mục vật phẩm. Thêm món mới = thêm 1 dòng cuối mảng với tokenId mới (không bao giờ đổi / tái dùng tokenId cũ). */
const hx = (n: number) => "#" + n.toString(16).padStart(6, "0");
const I = (id: string, slot: Slot, tokenId: number, rarity: Rarity, vi: string, en: string, look: Look, o: { free?: boolean; unlock?: string; preview?: string } = {}): Item =>
  ({ id, slot, tokenId, rarity, name: { vi, en }, free: !!o.free, unlock: o.unlock, look, preview: o.preview ?? previewOf(look) });

function previewOf(l: Look): string {
  switch (l.t) {
    case "def": { const d = l.def as any; if (d.hairStyle || d.beardStyle) return d.hairColor != null ? hx(d.hairColor) : "#6a4a2a"; const c = d.hat?.c ?? d.uni?.pal?.[1] ?? d.gloveColor ?? d.pack ?? d.face?.c; return typeof c === "number" ? hx(c) : "#6b7a4a"; }
    case "gun": return hx(l.skin.furniture ?? l.skin.body ?? l.skin.accent ?? 0x777777);
    case "horse": return hx(l.coat.body);
    case "horseSet": return hx(l.set.glow);
    case "eyes": return hx(l.eyes.glow ?? l.eyes.iris2);
    case "trail": return hx(l.color);
    case "melee": return hx(meleeColor(l.type, l.k));
  }
}
const hat = (kind: string, c: number | "uni", extra: Record<string, unknown> = {}): Look => ({ t: "def", def: { hat: { kind, c, ...extra } } });
const uni = (pal: number[], kind: string, seed: number, extra: Record<string, unknown> = {}): Look => ({ t: "def", def: { uni: { pal, kind, seed }, ...extra } });
/** Kiểu tóc (world/hairStyles.ts). */
const hair = (hairStyle: string, extra: Record<string, unknown> = {}): Look => ({ t: "def", def: { hairStyle, ...extra } });
const beard = (beardStyle: string): Look => ({ t: "def", def: { beardStyle } });
/** Màu nhuộm tóc. `accent` = màu móc lai (các lọn sáng). `no` cố định vì tokenId tính từ nó — chỉ thêm màu mới ở cuối. */
export const HAIR_COLORS: { key: string; no: number; vi: string; en: string; c: number; accent?: number }[] = [
  { key: "black", no: 0, vi: "Đen tuyền", en: "Jet black", c: 0x17141a },
  { key: "brown", no: 1, vi: "Nâu hạt dẻ", en: "Chestnut", c: 0x7a4524 },
  { key: "blonde", no: 2, vi: "Vàng nắng", en: "Blonde", c: 0xe0ac3c },
  { key: "platinum", no: 3, vi: "Bạch kim", en: "Platinum", c: 0xddd8cc },
  { key: "red", no: 4, vi: "Đỏ rực", en: "Crimson", c: 0xb3202a },
  { key: "pink", no: 5, vi: "Hồng anh đào", en: "Cherry pink", c: 0xee6fa8 },
  { key: "blue", no: 6, vi: "Xanh dương", en: "Azure blue", c: 0x2a74d8 },
  { key: "emerald", no: 7, vi: "Xanh ngọc", en: "Emerald", c: 0x169c7c },
  { key: "violet", no: 8, vi: "Tím", en: "Violet", c: 0x7a42c0 },
  { key: "blackred", no: 9, vi: "Đen móc đỏ", en: "Black & red", c: 0x1a151a, accent: 0xe0262e },
  { key: "blackblue", no: 10, vi: "Đen móc xanh", en: "Black & blue", c: 0x141722, accent: 0x2fb8ff },
  { key: "violetpink", no: 11, vi: "Tím móc hồng", en: "Violet & pink", c: 0x5a2a98, accent: 0xff7ac8 },
];
const eye = (e: EyeLook): Look => ({ t: "eyes", eyes: e });
/** Găng có skin (giáp / hào quang / hiệu ứng): gloveColor = màu nền (các chỗ cũ vẫn đọc được), gloveSkin = kiểu dáng + bảng màu (world/gloveSkin.ts). */
const glove = (g: GloveSkin): Look => ({ t: "def", def: { gloveColor: g.c1, gloveSkin: { ...g } } });
const gun = (g: "pistol" | "rifle" | "sniper", skin: GunSkin): Look => ({ t: "gun", gun: g, skin });
/** Ngựa nguyên con: màu lông + (tuỳ chọn) bộ yên riêng. */
const coat = (body: number, mane: number, light: number, hoof: number, muzzle: number, saddle?: [number, number, number]): Look =>
  ({ t: "horse", coat: { body, mane, light, hoof, muzzle }, saddle: saddle ? { pad: saddle[0], leather: saddle[1], dark: saddle[2] } : undefined });

/** Nguyên tố hiệu ứng của skin súng từ bậc hiếm trở lên. */
const GUN_ELEMENT: Record<string, FxElement> = {
  "gun.pistol.chrome": "ice", "gun.pistol.gold": "holy", "gun.pistol.magnum": "fire", "gun.pistol.magnum.gold": "holy", "gun.pistol.machine": "fire", "gun.pistol.silent": "shadow",
  "gun.rifle.gold": "holy", "gun.rifle.ice": "ice", "gun.rifle.aks": "fire", "gun.rifle.lmg": "fire", "gun.rifle.tacak": "ice", "gun.rifle.akm.gold": "holy",
  "gun.sniper.desert": "holy", "gun.sniper.noir": "shadow", "gun.sniper.bolt": "holy", "gun.sniper.amr": "thunder", "gun.sniper.amr.desert": "fire", "gun.sniper.rail": "thunder",
};
const GUN_TIER: Partial<Record<Rarity, number>> = { rare: 1, epic: 2, legendary: 3 };

export const ITEMS: Item[] = [
  /* ── 48 vũ khí cận chiến (tokenId 200–247), hình dáng ở meleeShapes.ts ── */
  ...MELEE_NAMES.flatMap((names, type) => names.map((name, k) => I(`${MELEE_SLOTS[type]}.${k}`, MELEE_SLOTS[type], 200 + type * 8 + k,
    (["common", "uncommon", "uncommon", "rare", "rare", "epic", "epic", "legendary"] as const)[k], name, name, { t: "melee", type, k }, { free: k === 0 }))),   // mẫu đầu mỗi loại miễn phí, còn lại quay mới có
  /* ── quân phục (outfit) ── */
  I("outfit.us", "outfit", 1, "common", "Quân phục Mỹ", "US fatigues", { t: "def", def: {}, outfitNation: "us" }, { free: true }),
  I("outfit.ru", "outfit", 2, "common", "Quân phục Nga", "Russian fatigues", { t: "def", def: {}, outfitNation: "ru" }, { free: true }),
  I("outfit.cn", "outfit", 3, "uncommon", "Quân phục Trung Quốc", "Chinese fatigues", { t: "def", def: {}, outfitNation: "cn" }, { unlock: "ach.firstWin" }),
  I("outfit.kr", "outfit", 4, "uncommon", "Quân phục Hàn Quốc", "Korean fatigues", { t: "def", def: {}, outfitNation: "kr" }, { unlock: "ach.rounds10" }),
  I("outfit.ua", "outfit", 5, "uncommon", "Quân phục Ukraine", "Ukrainian fatigues", { t: "def", def: {}, outfitNation: "ua" }, { unlock: "ach.vote3" }),
  I("outfit.desert", "outfit", 6, "rare", "Rằn ri sa mạc", "Desert camo", uni([0x8a7447, 0xb5a06a, 0x6d5c38, 0xcdb98a], "blob", 301, { vest: 0x8a7a58, pouch: 0x6e6044, boots: 0x6b5a3c, belt: 0x4a3f2a }), { unlock: "ach.summit" }),
  I("outfit.ember", "outfit", 7, "epic", "Rằn ri than hồng", "Ember camo", uni([0x2b1a14, 0x6b2a18, 0x1a1a1a, 0x8a3a1c], "pix", 311, { vest: 0x3a2a22, pouch: 0x2a1c16, boots: 0x1a1a1a, belt: 0x2a1c16 }), { unlock: "ach.huntSurvive" }),
  I("outfit.parade", "outfit", 8, "legendary", "Lễ phục diễu binh", "Parade dress", uni([0x1f3a2a, 0x2c5a3e], "plain", 321, { tabs: 0xffd23f, belt: 0xd9b13b, boots: 0x1c1c1c }), { unlock: "ach.horseAll" }),
  /* ── kiểu tóc (hair): tất cả MIỄN PHÍ ── */
  I("hair.slicked", "hair", 151, "common", "Vuốt ngược", "Slicked back", hair("slicked"), { free: true }),
  I("hair.swept_curls", "hair", 152, "common", "Xoăn vuốt lệch", "Swept curls", hair("swept_curls"), { free: true }),
  I("hair.pompadour", "hair", 153, "common", "Pompadour", "Pompadour", hair("pompadour"), { free: true }),
  I("hair.frost_sweep", "hair", 154, "common", "Mái dài vuốt lệch", "Long swept bangs", hair("frost_sweep"), { free: true }),
  I("hair.emerald_sweep", "hair", 155, "common", "Mái xéo", "Side sweep", hair("emerald_sweep"), { free: true }),
  I("hair.tousled_fringe", "hair", 156, "common", "Mái rối", "Tousled fringe", hair("tousled_fringe"), { free: true }),
  I("hair.spiky_crown", "hair", 157, "common", "Đầu đinh dựng", "Spiky crown", hair("spiky_crown"), { free: true }),
  I("hair.flame_spiky", "hair", 158, "common", "Gai lửa", "Flame spikes", hair("flame_spiky"), { free: true }),
  I("hair.long_straight", "hair", 159, "common", "Dài thẳng", "Long straight", hair("long_straight"), { free: true }),
  I("hair.long_wavy", "hair", 160, "common", "Dài gợn sóng", "Long wavy", hair("long_wavy"), { free: true }),
  I("hair.long_curly", "hair", 161, "common", "Dài xoăn", "Long curls", hair("long_curly"), { free: true }),
  I("hair.shoulder_bob", "hair", 162, "common", "Ngang vai cụp", "Shoulder bob", hair("shoulder_bob"), { free: true }),
  I("hair.ponytail", "hair", 163, "common", "Đuôi ngựa", "Ponytail", hair("ponytail"), { free: true }),
  I("hair.twin_tails", "hair", 164, "common", "Hai bên đuôi", "Twin tails", hair("twin_tails"), { free: true }),
  I("hair.braid", "hair", 165, "common", "Bím tết", "Braid", hair("braid"), { free: true }),
  I("hair.man_bun", "hair", 166, "common", "Búi cao", "Top bun", hair("man_bun"), { free: true }),
  /* ── râu (beard): miễn phí, màu theo màu tóc (world/beard.ts) ── */
  I("beard.stubble", "beard", 1300, "common", "Râu lún phún", "Stubble", beard("stubble"), { free: true }),
  I("beard.mustache", "beard", 1301, "common", "Ria mép", "Mustache", beard("mustache"), { free: true }),
  I("beard.handlebar", "beard", 1302, "common", "Ria ghi-đông", "Handlebar", beard("handlebar"), { free: true }),
  I("beard.fu_manchu", "beard", 1303, "common", "Ria dài rủ", "Fu Manchu", beard("fu_manchu"), { free: true }),
  I("beard.goatee", "beard", 1304, "common", "Râu dê", "Goatee", beard("goatee"), { free: true }),
  I("beard.chinstrap", "beard", 1305, "common", "Râu viền hàm", "Chinstrap", beard("chinstrap"), { free: true }),
  I("beard.mutton", "beard", 1306, "common", "Tóc mai quai xồm", "Mutton chops", beard("mutton"), { free: true }),
  I("beard.full", "beard", 1307, "common", "Râu quai nón", "Full beard", beard("full"), { free: true }),
  I("beard.viking", "beard", 1308, "common", "Râu tết Viking", "Viking braid", beard("viking"), { free: true }),
  I("beard.sage", "beard", 1309, "common", "Râu tiên ông", "Sage beard", beard("sage"), { free: true }),
  /* ── mũ (head) ── */
  I("head.beret.green", "head", 9, "common", "Mũ nồi xanh", "Green beret", hat("beret", 0x2a4a2a, { badge: 0xd9b13b }), { free: true }),
  I("head.cap.navy", "head", 10, "common", "Mũ lưỡi trai xanh than", "Navy cap", hat("cap", 0x1f2a44, { visor: 0x141a2a, badge: 0xd9b13b }), { free: true }),
  I("head.beret.red", "head", 11, "uncommon", "Mũ nồi đỏ", "Red beret", hat("beret", 0xb01820, { badge: 0xd9b13b }), { unlock: "ach.horseFirst" }),
  I("head.boonie.tan", "head", 12, "uncommon", "Mũ tai bèo cát", "Tan boonie", hat("boonie", 0xa8946a), { unlock: "ach.campOnTime" }),
  I("head.ushanka.grey", "head", 13, "rare", "Mũ ushanka xám", "Grey ushanka", hat("ushanka", 0x8a868c, { badge: "star" }), { unlock: "ach.swim" }),
  I("head.pith.sand", "head", 14, "rare", "Mũ cối cát", "Sand pith helmet", hat("pith", 0xcdbb8a, { brim: 0xa8946a, badge: "star" })),
  I("head.helmet.plain", "head", 15, "uncommon", "Mũ sắt rằn ri", "Camo helmet", hat("helmet", "uni"), { unlock: "ach.grenade" }),
  I("head.cap.gold", "head", 16, "epic", "Mũ lưỡi trai vàng", "Gold cap", hat("cap", 0xd9b13b, { visor: 0x8a6a1c, badge: 0x1c1c1c }), { unlock: "ach.spyWin" }),
  /* ── kính (face): chỉ vùng mắt, mỏng, không che nametag ── */
  I("face.glasses.black", "face", 17, "uncommon", "Kính gọng đen", "Black glasses", { t: "def", def: { face: { kind: "glasses", c: 0x16171a } } }, { unlock: "ach.headshot" }),
  I("face.glasses.gold", "face", 18, "rare", "Kính gọng vàng", "Gold glasses", { t: "def", def: { face: { kind: "glasses", c: 0xd9b13b } } }, { unlock: "ach.rounds25" }),
  I("face.shades", "face", 19, "epic", "Kính râm", "Sunglasses", { t: "def", def: { face: { kind: "shades", c: 0x16171a } } }, { unlock: "ach.spyWin3" }),
  /* ── găng tay (gloves) ── */
  I("gloves.black", "gloves", 20, "common", "Găng đen", "Black gloves", { t: "def", def: { gloveColor: 0x24262a } }, { free: true }),
  I("gloves.tan", "gloves", 21, "uncommon", "Găng cát", "Tan gloves", { t: "def", def: { gloveColor: 0x9a8458 } }, { unlock: "ach.firstKill" }),
  I("gloves.red", "gloves", 22, "rare", "Găng đỏ", "Red gloves", { t: "def", def: { gloveColor: 0x9a2424 } }),
  I("gloves.blue", "gloves", 23, "rare", "Găng xanh", "Blue gloves", { t: "def", def: { gloveColor: 0x2a4c8a } }),
  /* ── găng có skin: giáp + hiệu ứng (tokenId 119+; kiểu dáng dựng ở world/gloveSkin.ts) ── */
  I("gloves.tactical", "gloves", 119, "rare", "Găng chiến thuật", "Tactical gloves", glove({ style: "tactical", c1: 0x8f7f52, c2: 0x1b1c1e, c3: 0x4d4a31 })),
  I("gloves.dragon", "gloves", 120, "epic", "Găng rồng lửa", "Dragonfire gauntlets", glove({ style: "dragon", c1: 0x5c0f06, c2: 0x1c0905, c3: 0xff7a1a, glow: 0xff5a14 })),
  I("gloves.tech", "gloves", 121, "epic", "Găng công nghệ", "Cyber-tech gloves", glove({ style: "tech", c1: 0x30475f, c2: 0x0d141c, c3: 0x2ee6ff })),
  I("gloves.gold", "gloves", 122, "legendary", "Găng vàng hoàng kim", "Imperial gold gauntlets", glove({ style: "gold", c1: 0xd9a41e, c2: 0x6e4a0a, c3: 0xe0213f, glow: 0xffd24a })),
  I("gloves.shadow", "gloves", 123, "epic", "Găng bóng đêm", "Nightshade gloves", glove({ style: "shadow", c1: 0x241a31, c2: 0x0b0812, c3: 0xa550ff })),
  I("gloves.ice", "gloves", 124, "epic", "Găng băng giá", "Frostbite gauntlets", glove({ style: "ice", c1: 0x8fd0ec, c2: 0x3b82b2, c3: 0xe9fbff, glow: 0x7fe3ff })),
  I("gloves.venom", "gloves", 125, "rare", "Găng độc dược", "Venom gloves", glove({ style: "venom", c1: 0x24521a, c2: 0x0b1807, c3: 0x8dff2e })),
  I("gloves.thunder", "gloves", 126, "epic", "Găng sấm sét", "Thunder gauntlets", glove({ style: "thunder", c1: 0x2b3658, c2: 0x10162b, c3: 0xffe840, glow: 0x7cc4ff })),
  I("gloves.neon", "gloves", 127, "legendary", "Găng neon cầu vồng", "Rainbow neon gloves", glove({ style: "neon", c1: 0x15151f, c2: 0x07070b, c3: 0xff3df0 })),
  /* ── ba lô (back): kích thước cố định 7×8×2 px, chỉ đổi màu ── */
  I("back.pack.olive", "back", 24, "common", "Ba lô ô-liu", "Olive pack", { t: "def", def: { pack: 0x5a6a3a } }, { free: true }),
  I("back.pack.tan", "back", 25, "uncommon", "Ba lô cát", "Tan pack", { t: "def", def: { pack: 0x9a8458 } }),
  I("back.pack.black", "back", 26, "rare", "Ba lô đen", "Black pack", { t: "def", def: { pack: 0x222428 } }),
  /* ── skin súng (chỉ MÀU + điểm nhấn) ── */
  I("gun.pistol.slate", "gunPistol", 27, "common", "Súng ngắn xám đá", "Slate pistol", gun("pistol", { body: 0x3a4048, furniture: 0x5a6068 }), { free: true }),
  I("gun.pistol.chrome", "gunPistol", 28, "rare", "Súng ngắn mạ crôm", "Chrome pistol", gun("pistol", { body: 0x9aa0a8, furniture: 0xc4c8ce, accent: 0xe8eaee })),
  I("gun.pistol.gold", "gunPistol", 29, "legendary", "Súng ngắn mạ vàng", "Gold pistol", gun("pistol", { body: 0xb8902c, furniture: 0xe0b440, accent: 0xfff0b0 })),
  I("gun.rifle.sand", "gunRifle", 30, "common", "AK màu cát", "Sand rifle", gun("rifle", { furniture: 0xa8946a, accent: 0x6a5a3a }), { free: true }),
  I("gun.rifle.crimson", "gunRifle", 31, "uncommon", "AK đỏ thẫm", "Crimson rifle", gun("rifle", { furniture: 0x8a1c24, accent: 0xe8e0d0 })),
  I("gun.rifle.gold", "gunRifle", 32, "epic", "AK mạ vàng", "Gold rifle", gun("rifle", { furniture: 0xc9a032, accent: 0xfff0b0, body: 0x2a2616 })),
  I("gun.rifle.ice", "gunRifle", 33, "rare", "AK xanh băng", "Ice rifle", gun("rifle", { furniture: 0x3a7a9a, accent: 0xd8f0ff })),
  I("gun.sniper.forest", "gunSniper", 34, "uncommon", "Súng ngắm rừng", "Forest sniper", gun("sniper", { furniture: 0x3a5a2e, accent: 0xc8d4a0 }), { unlock: "ach.sniper100" }),
  I("gun.sniper.desert", "gunSniper", 35, "rare", "Súng ngắm sa mạc", "Desert sniper", gun("sniper", { furniture: 0xb59a63, accent: 0x6a5a3a })),
  I("gun.sniper.noir", "gunSniper", 36, "epic", "Súng ngắm đen tuyền", "Noir sniper", gun("sniper", { furniture: 0x1a1b1f, accent: 0xb0b4bc, body: 0x0e0f12 })),
  /* ── NGỰA (một mục duy nhất): mỗi món là NGUYÊN MỘT CON NGỰA có tên kiếm hiệp — không còn tách yên / giáp ngựa. Hiện trên con ngựa BẠN thu phục.
        id cũ (horse.* / saddle.* / horseSet.*) và tokenId 37–44, 87–94 được GIỮ NGUYÊN để không mất đồ đã mua. ── */
  I("horse.black", "horse", 37, "uncommon", "Ô Vân Đạp Tuyết", "Black Cloud Snow-Trampler", coat(0x17171b, 0x09090b, 0x2a2a30, 0x050505, 0x26262b)),
  I("horse.white", "horse", 38, "rare", "Chiếu Dạ Ngọc Sư Tử", "Moonlit Jade Lion", coat(0xefefeb, 0xdedcd4, 0xffffff, 0x8a8478, 0xd9a9a5)),
  I("horse.chestnut", "horse", 39, "uncommon", "Xích Thố Hãn Huyết", "Blood-Sweat Red Hare", coat(0xa0521f, 0x6b3213, 0xd8a566, 0x2a1a10, 0x7a4020)),
  I("horse.palomino", "horse", 40, "rare", "Hoàng Phiêu Kim Câu", "Golden Dapple Colt", coat(0xd6b06a, 0xf5eddb, 0xffffff, 0x6a5a40, 0xc89a8a)),
  I("saddle.blue", "horse", 41, "uncommon", "Lam Điện Truy Phong", "Azure Lightning Wind-Chaser", coat(0x5a6a86, 0x1c2a4a, 0x8a9ab8, 0x1a1a22, 0x3a4660, [0x1c3c8a, 0x3a2410, 0x1a1a20])),
  I("saddle.green", "horse", 42, "uncommon", "Bích Ảnh Phi Yến", "Jade Shadow Swallow-Flight", coat(0x6a7a5a, 0x2a3a24, 0xa0b088, 0x1a2014, 0x4a5a3a, [0x1c6a34, 0x3a2410, 0x1a1a20])),
  I("saddle.black", "horse", 43, "rare", "Mặc Ảnh Truy Hồn", "Ink Shadow Soul-Chaser", coat(0x2b2c33, 0x8a8c96, 0x4a4c56, 0x0a0a0c, 0x3a3b44, [0x141418, 0x1c1c20, 0x0a0a0c])),
  I("saddle.gold", "horse", 44, "epic", "Kim Lân Thiên Lý Mã", "Golden-Scale Thousand-Li Steed", coat(0xb8863a, 0xf0d890, 0xf5e6b0, 0x4a3a20, 0xa87a4a, [0xc9a032, 0x6a4a14, 0x3a2a0c])),
  /* ── MẮT ANIME (slot eyes, tokenId 95–118): tròng chuyển màu + điểm sáng + mi cong; có loại LẤP LÁNH (sao / ngọc / tim nhấp nháy), PHÁT SÁNG (quầng cộng sáng) và đồng tử đặc biệt. Vẽ ở world/eyeTex.ts. ── */
  I("eyes.onyx", "eyes", 95, "common", "Mặc Ngọc Nhãn", "Onyx Eyes", eye({ iris: 0x1c1218, iris2: 0x7a5a6a, blush: 0xff9a9a })),
  I("eyes.amber", "eyes", 96, "common", "Hổ Phách Nhãn", "Amber Eyes", eye({ iris: 0x8a4a12, iris2: 0xffc060, blush: 0xff9a8a })),
  I("eyes.azure", "eyes", 97, "uncommon", "Thanh Lam Nhãn", "Azure Eyes", eye({ iris: 0x1c4aa8, iris2: 0x7ad0ff, shadow: 0x9ab8ff, blush: 0xffa0a0 })),
  I("eyes.emerald", "eyes", 98, "uncommon", "Bích Ngọc Nhãn", "Emerald Eyes", eye({ iris: 0x0f6a3a, iris2: 0x7aff9a, shadow: 0x9affb8, blush: 0xffa0a0 })),
  I("eyes.silver", "eyes", 99, "uncommon", "Ngân Nguyệt Nhãn", "Silver Moon Eyes", eye({ iris: 0x6a7080, iris2: 0xe8f0ff, lash: 0x2a2e38, shadow: 0xc8d0e8 })),
  I("eyes.violet", "eyes", 100, "rare", "Tử Ngọc Nhãn", "Violet Jade Eyes", eye({ iris: 0x4a1a78, iris2: 0xc890ff, shadow: 0xf0a8b0, blush: 0xffa0a0, gloss: true, hl: 1.15 })),
  I("eyes.sakura", "eyes", 101, "rare", "Anh Đào Nhãn", "Cherry Blossom Eyes", eye({ iris: 0xc84a8a, iris2: 0xffc0e0, shadow: 0xffb0c8, blush: 0xff8aa8, gloss: true })),
  I("eyes.gold", "eyes", 102, "rare", "Kim Đồng Nhãn", "Golden Pupil Eyes", eye({ iris: 0xb07a10, iris2: 0xffe880, shadow: 0xf0c060, gloss: true })),
  I("eyes.ice", "eyes", 103, "rare", "Hàn Băng Nhãn", "Frost Eyes", eye({ iris: 0x2a8ac0, iris2: 0xe0fbff, shadow: 0xb0e8ff, sparkle: "snow", sparkC: 0xcff6ff })),
  I("eyes.swirl", "eyes", 104, "rare", "Toàn Phong Nhãn", "Whirlwind Eyes", eye({ iris: 0x8a8a98, iris2: 0xf0f0f6, pupil: "swirl", pupilC: 0x14141c, blush: 0xff9aa8 })),
  I("eyes.dew", "eyes", 105, "rare", "Lộ Châu Nhãn", "Dewdrop Eyes", eye({ iris: 0x2a6ac8, iris2: 0x9ae0ff, gloss: true, hl: 1.35, big: 1.12, sparkle: "gems", sparkC: 0xcfefff, blush: 0xffa8a8 })),
  I("eyes.crimson", "eyes", 106, "epic", "Huyết Nhãn", "Blood Eyes", eye({ iris: 0x8a0a14, iris2: 0xff5a4a, pupil: "slit", shadow: 0xff8a7a, lash: 0x2a0a0a })),
  I("eyes.starblue", "eyes", 107, "epic", "Lam Tinh Nhãn", "Blue Starlight Eyes", eye({ iris: 0x1858d8, iris2: 0x8ae0ff, sparkle: "stars", sparkC: 0xcdf4ff, big: 1.1, hl: 1.2, shadow: 0x9ab8ff })),
  I("eyes.starpink", "eyes", 108, "epic", "Phấn Tinh Nhãn", "Pink Starlight Eyes", eye({ iris: 0xd0409a, iris2: 0xffb8f0, sparkle: "stars", sparkC: 0xffd0f4, shadow: 0xffa8d8, blush: 0xff8aa8, big: 1.1 })),
  I("eyes.stargold", "eyes", 109, "epic", "Kim Tinh Nhãn", "Gold Starlight Eyes", eye({ iris: 0xc88a10, iris2: 0xfff0a0, pupil: "star", pupilC: 0x3a2400, sparkle: "stars", sparkC: 0xffe890, shadow: 0xf8d070 })),
  I("eyes.heart", "eyes", 110, "epic", "Tâm Ý Nhãn", "Lovestruck Eyes", eye({ iris: 0xd02060, iris2: 0xff90b8, pupil: "heart", pupilC: 0xff3a7a, sparkle: "hearts", sparkC: 0xff8ab8, blush: 0xff6a9a, shadow: 0xffa0c0 })),
  I("eyes.thunder", "eyes", 111, "epic", "Lôi Quang Nhãn", "Thunderlight Eyes", eye({ iris: 0xd0a010, iris2: 0xffffa0, glow: 0xffe85a, shadow: 0xffe070 })),
  I("eyes.jade", "eyes", 112, "epic", "Thanh Hỏa Nhãn", "Jade Flame Eyes", eye({ iris: 0x20a040, iris2: 0xc8ff80, glow: 0x5aff6a, pupil: "slit", pupilC: 0x042a0c })),
  I("eyes.cyanglow", "eyes", 113, "epic", "Bích Hỏa Nhãn", "Cyan Flame Eyes", eye({ iris: 0x1090c0, iris2: 0xc0ffff, glow: 0x4af0ff, pupilC: 0x03283a })),
  I("eyes.rainbow", "eyes", 114, "legendary", "Thất Thải Nhãn", "Rainbow Eyes", eye({ iris: 0x7a5aff, iris2: 0xffffff, rainbow: true, gloss: true, sparkle: "gems", sparkC: 0xffffff, big: 1.1, hl: 1.2, shadow: 0xd0b0ff })),
  I("eyes.galaxy", "eyes", 115, "legendary", "Tinh Hà Nhãn", "Galaxy Eyes", eye({ iris: 0x2a1060, iris2: 0xb070ff, glow: 0x9a5aff, sparkle: "stars", sparkC: 0xe0c8ff, shadow: 0x7a4ac8, big: 1.08 })),
  I("eyes.inferno", "eyes", 116, "legendary", "Quỷ Hỏa Nhãn", "Demon Flame Eyes", eye({ iris: 0xc02800, iris2: 0xffd040, glow: 0xff6a1a, pupil: "slit", pupilC: 0x1a0400, sclera: 0x2a0a08, lash: 0x1a0606 })),
  I("eyes.void", "eyes", 117, "legendary", "U Minh Nhãn", "Netherworld Eyes", eye({ iris: 0x5a20c0, iris2: 0xe0a0ff, glow: 0xb050ff, pupil: "cross", pupilC: 0xffffff, sclera: 0x07050c, lash: 0x0a0612 })),
  I("eyes.byakugan", "eyes", 118, "legendary", "Bạch Quang Nhãn", "White Radiance Eyes", eye({ iris: 0x8890d8, iris2: 0xe8ecff, pupil: "ring", pupilC: 0x6a74c0, glow: 0x8a9aff, sclera: 0xd6dcf4, lash: 0x40405a, shadow: 0xb0b8e0 })),
  /* ── vệt đạn (trail) ── */
  I("trail.cyan", "trail", 45, "uncommon", "Vệt đạn xanh ngọc", "Cyan tracer", { t: "trail", color: 0x40e8ff }),
  I("trail.pink", "trail", 46, "rare", "Vệt đạn hồng", "Pink tracer", { t: "trail", color: 0xff6ac8 }),
  I("trail.green", "trail", 47, "rare", "Vệt đạn lục", "Green tracer", { t: "trail", color: 0x60ff70 }),
  I("trail.white", "trail", 48, "epic", "Vệt đạn trắng sáng", "White tracer", { t: "trail", color: 0xffffff }),
  /* ── SÚNG MẪU MỚI (hình dáng riêng — world/gunvariants.ts; skin.model = mẫu). Chỉ ngoại hình, số liệu bắn theo loại súng gốc ── */
  I("gun.pistol.magnum", "gunPistol", 49, "rare", "Magnum Sa Mạc", "Desert Magnum", gun("pistol", { model: "magnum", furniture: 0x6e4a2c, accent: 0xe0b440, body: 0x4a4f58 })),
  I("gun.pistol.magnum.gold", "gunPistol", 50, "legendary", "Magnum Mạ Vàng", "Gold Magnum", gun("pistol", { model: "magnum", furniture: 0x5a3a1c, accent: 0xfff0b0, body: 0xb8902c, steel: 0xe0b440 })),
  I("gun.pistol.revolver", "gunPistol", 51, "uncommon", "Súng lục ổ xoay Cao Bồi", "Cowboy revolver", gun("pistol", { model: "revolver", furniture: 0x7b5232, accent: 0xd9b13b, body: 0x2a2c32, steel: 0xb8bcc4 })),
  I("gun.pistol.machine", "gunPistol", 52, "epic", "Súng lục liên thanh Bọ Cạp", "Scorpion machine pistol", gun("pistol", { model: "machinepistol", furniture: 0x2a2d33, accent: 0xff5a2a, body: 0x1a1b1f })),
  I("gun.pistol.silent", "gunPistol", 53, "epic", "Súng lục tiêu âm Bóng Đêm", "Shadow silenced pistol", gun("pistol", { model: "silenced", furniture: 0x1d1f24, accent: 0x40e8ff, body: 0x121316, steel: 0x5a6068 })),
  I("gun.rifle.akm", "gunRifle", 54, "uncommon", "AKM gỗ cổ điển", "Classic wood AKM", gun("rifle", { model: "akm", furniture: 0x8a5a34, accent: 0x6a5a3a, body: 0x23252a })),
  I("gun.rifle.aks", "gunRifle", 55, "rare", "AK ngắn Đột Kích", "Raider carbine", gun("rifle", { model: "aks", accent: 0xff8a2a })),
  I("gun.rifle.lmg", "gunRifle", 56, "epic", "AK hạng nặng trống đạn", "Drum-fed heavy AK", gun("rifle", { model: "lmg", furniture: 0x6a4a2c, accent: 0xe0a030 })),
  I("gun.rifle.tacak", "gunRifle", 57, "epic", "AK chiến thuật tiêu âm", "Tactical suppressed AK", gun("rifle", { model: "tacak", furniture: 0x3a3d44, accent: 0x40e8ff, body: 0x16171a })),
  I("gun.rifle.akm.gold", "gunRifle", 58, "legendary", "AKM mạ vàng", "Gold AKM", gun("rifle", { model: "akm", furniture: 0xc9a032, accent: 0xfff0b0, body: 0x2a2616, steel: 0xe0b440 })),
  I("gun.sniper.bolt", "gunSniper", 59, "rare", "Súng ngắm gỗ Cổ Điển", "Classic bolt-action", gun("sniper", { model: "bolt", furniture: 0x7b5232, accent: 0xb08a3a, body: 0x23252a })),
  I("gun.sniper.amr", "gunSniper", 60, "epic", "Súng chống tăng .50 hạng nặng", "Heavy .50 anti-materiel", gun("sniper", { model: "amr" })),
  I("gun.sniper.amr.desert", "gunSniper", 61, "epic", "Chống tăng .50 Sa Mạc", "Desert .50 anti-materiel", gun("sniper", { model: "amr", furniture: 0xb59a63, accent: 0x6a5a3a })),
  I("gun.sniper.rail", "gunSniper", 62, "legendary", "Súng ngắm Gauss Tia Điện", "Gauss rail sniper", gun("sniper", { model: "rail", furniture: 0x2a3036, accent: 0x40e8ff, body: 0x14171c, steel: 0xc8d0da })),
  /* ── MÓN RIÊNG TỪNG TỆP: src/items/xmas/*.ts (Giáng Sinh) + src/items/medieval/*.ts (trung cổ). Mỗi tệp có meta (id, tokenId, độ hiếm, tên) + look (màu) + build() (hình dạng). ── */
  ...ITEM_MODULES.map((m) => I(m.meta.id, m.meta.slot, m.meta.tokenId, m.meta.rarity, m.meta.vi, m.meta.en, m.look)),
];

/* tóc nhuộm: mỗi kiểu tóc × mỗi màu (tokenId 1000+), miễn phí */
for (const base of ITEMS.filter((i) => i.slot === "hair")) for (const k of HAIR_COLORS) {
  const style = base.id.split(".")[1];
  ITEMS.push(I(`${base.id}.${k.key}`, "hair", 1000 + k.no * 20 + (base.tokenId - 151), k.accent ? "rare" : "common", `${base.name.vi} · ${k.vi}`, `${base.name.en} · ${k.en}`,
    hair(style, { hairColor: k.c, ...(k.accent != null ? { hairAccent: k.accent } : {}) }), { free: true }));
}

for (const it of ITEMS) { const tier = GUN_TIER[it.rarity]; if (it.look.t === "gun" && tier) it.look.skin.fx = { tier, el: GUN_ELEMENT[it.id] ?? "holy" }; }

export const BY_ID: Record<string, Item> = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
export const itemsOf = (slot: Slot) => ITEMS.filter((i) => i.slot === slot);
export const FREE_ITEMS = ITEMS.filter((i) => i.free);
/** Biểu tượng từng slot (phòng thay đồ + chợ dùng chung). */
export const SLOT_ICON: Record<Slot, string> = { outfit: "🪖", hair: "💇", beard: "🧔", head: "🎩", face: "🕶", eyes: "👁️", gloves: "🧤", back: "🎒", gunPistol: "🔫", gunRifle: "🔫", gunSniper: "🎯", horse: "🐎", mSword: "⚔", mDao: "⚔", mScythe: "⚔", mDagger: "⚔", mSpear: "⚔", mGreat: "⚔", trail: "✨", emote: "😀" };
export const itemName = (it: Item, lang: string) => (lang === "vi" ? it.name.vi : it.name.en);

/** Khoá được phép ghi đè vào định nghĩa lính (soldier.ts). Không có khoá nào ngoài danh sách này — nên vật phẩm KHÔNG thể đổi kích thước / hitbox / tầm nhìn. */
export const DEF_KEYS = ["uni", "vest", "pouch", "tabs", "boots", "belt", "knee", "hat", "gloveColor", "gloveSkin", "pack", "face", "eyes", "outfitItem", "hairStyle", "hairColor", "hairAccent", "beardStyle"] as const;
export const HAT_KINDS = ["pith", "beret", "cap", "boonie", "ushanka", "helmet", "item", "none"] as const;
export const FACE_KINDS = ["glasses", "shades", "item"] as const;   // "item" = kính có hình riêng từng tệp (src/items/face/*.ts)

/** Kiểm tra danh mục (chạy trong kiểm thử): id / tokenId không trùng, chỉ dùng khoá cho phép, đủ số lượng. */
export function validateCatalog(items: Item[] = ITEMS): string[] {
  const err: string[] = [], ids = new Set<string>(), toks = new Set<number>();
  for (const it of items) {
    if (ids.has(it.id)) err.push("trùng id " + it.id); ids.add(it.id);
    if (toks.has(it.tokenId)) err.push("trùng tokenId " + it.tokenId); toks.add(it.tokenId);
    const pre: Record<string, string[]> = { gunPistol: ["gun.pistol"], gunRifle: ["gun.rifle"], gunSniper: ["gun.sniper"], horse: ["horse", "horseSet", "saddle"] };   // món ngựa giữ id cũ để không mất đồ đã mua
    if (!(pre[it.slot] ?? [it.slot]).some((p) => it.id.startsWith(p + "."))) err.push("id không khớp slot: " + it.id);
    if (it.look.t === "def") {
      for (const k of Object.keys(it.look.def)) if (!(DEF_KEYS as readonly string[]).includes(k)) err.push(`${it.id}: khoá cấm ${k}`);
      const h = (it.look.def as any).hat; if (h && !(HAT_KINDS as readonly string[]).includes(h.kind)) err.push(`${it.id}: kiểu mũ lạ ${h.kind}`);
      const f = (it.look.def as any).face; if (f && !(FACE_KINDS as readonly string[]).includes(f.kind)) err.push(`${it.id}: kiểu kính lạ ${f.kind}`);
      const gs = (it.look.def as any).gloveSkin; if (gs && !(GLOVE_STYLES as readonly string[]).includes(gs.style)) err.push(`${it.id}: kiểu găng lạ ${gs.style}`);
    }
  }
  if (items.length < 30) err.push("ít hơn 30 món");
  if (items.filter((i) => i.free).length < 8) err.push("ít hơn 8 món miễn phí");
  return err;
}
export type { Rarity };
