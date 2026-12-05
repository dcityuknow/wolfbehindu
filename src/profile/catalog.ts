import type { Item, Look, Rarity, Slot } from "./types";

/** Danh mục vật phẩm. Thêm món mới = thêm 1 dòng cuối mảng với tokenId mới (không bao giờ đổi / tái dùng tokenId cũ). */
const hx = (n: number) => "#" + n.toString(16).padStart(6, "0");
const I = (id: string, slot: Slot, tokenId: number, rarity: Rarity, vi: string, en: string, look: Look, o: { free?: boolean; unlock?: string; preview?: string } = {}): Item =>
  ({ id, slot, tokenId, rarity, name: { vi, en }, free: !!o.free, unlock: o.unlock, look, preview: o.preview ?? previewOf(look) });

function previewOf(l: Look): string {
  switch (l.t) {
    case "def": { const d = l.def as any; const c = d.hat?.c ?? d.uni?.pal?.[1] ?? d.gloveColor ?? d.pack ?? d.face?.c; return typeof c === "number" ? hx(c) : "#6b7a4a"; }
    case "gun": return hx(l.skin.furniture ?? l.skin.body ?? l.skin.accent ?? 0x777777);
    case "horse": return hx(l.coat.body);
    case "saddle": return hx(l.saddle.pad);
    case "trail": return hx(l.color);
  }
}
const hat = (kind: string, c: number | "uni", extra: Record<string, unknown> = {}): Look => ({ t: "def", def: { hat: { kind, c, ...extra } } });
const uni = (pal: number[], kind: string, seed: number, extra: Record<string, unknown> = {}): Look => ({ t: "def", def: { uni: { pal, kind, seed }, ...extra } });
const gun = (g: "pistol" | "rifle" | "sniper", skin: Record<string, number>): Look => ({ t: "gun", gun: g, skin });
const coat = (body: number, mane: number, light: number, hoof: number, muzzle: number, legs?: number): Look => ({ t: "horse", coat: { body, mane, light, hoof, muzzle, legs } });
const sad = (pad: number, leather: number, dark: number): Look => ({ t: "saddle", saddle: { pad, leather, dark } });

export const ITEMS: Item[] = [
  /* ── quân phục (outfit) ── */
  I("outfit.us", "outfit", 1, "common", "Quân phục Mỹ", "US fatigues", { t: "def", def: {}, outfitNation: "us" }, { free: true }),
  I("outfit.ru", "outfit", 2, "common", "Quân phục Nga", "Russian fatigues", { t: "def", def: {}, outfitNation: "ru" }, { free: true }),
  I("outfit.cn", "outfit", 3, "uncommon", "Quân phục Trung Quốc", "Chinese fatigues", { t: "def", def: {}, outfitNation: "cn" }, { unlock: "ach.firstWin" }),
  I("outfit.kr", "outfit", 4, "uncommon", "Quân phục Hàn Quốc", "Korean fatigues", { t: "def", def: {}, outfitNation: "kr" }, { unlock: "ach.rounds10" }),
  I("outfit.ua", "outfit", 5, "uncommon", "Quân phục Ukraine", "Ukrainian fatigues", { t: "def", def: {}, outfitNation: "ua" }, { unlock: "ach.vote3" }),
  I("outfit.desert", "outfit", 6, "rare", "Rằn ri sa mạc", "Desert camo", uni([0x8a7447, 0xb5a06a, 0x6d5c38, 0xcdb98a], "blob", 301, { vest: 0x8a7a58, pouch: 0x6e6044, boots: 0x6b5a3c, belt: 0x4a3f2a }), { unlock: "ach.summit" }),
  I("outfit.ember", "outfit", 7, "epic", "Rằn ri than hồng", "Ember camo", uni([0x2b1a14, 0x6b2a18, 0x1a1a1a, 0x8a3a1c], "pix", 311, { vest: 0x3a2a22, pouch: 0x2a1c16, boots: 0x1a1a1a, belt: 0x2a1c16 }), { unlock: "ach.huntSurvive" }),
  I("outfit.parade", "outfit", 8, "legendary", "Lễ phục diễu binh", "Parade dress", uni([0x1f3a2a, 0x2c5a3e], "plain", 321, { tabs: 0xffd23f, belt: 0xd9b13b, boots: 0x1c1c1c }), { unlock: "ach.horseAll" }),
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
  /* ── ngựa: màu lông + yên (chỉ hiện trên con ngựa BẠN thu phục) ── */
  I("horse.black", "horseCoat", 37, "uncommon", "Ngựa đen tuyền", "Jet-black horse", coat(0x17171b, 0x09090b, 0x2a2a30, 0x050505, 0x26262b)),
  I("horse.white", "horseCoat", 38, "rare", "Ngựa bạch", "White horse", coat(0xefefeb, 0xdedcd4, 0xffffff, 0x8a8478, 0xd9a9a5)),
  I("horse.chestnut", "horseCoat", 39, "uncommon", "Ngựa nâu hạt dẻ", "Chestnut horse", coat(0xa0521f, 0x6b3213, 0xd8a566, 0x2a1a10, 0x7a4020)),
  I("horse.palomino", "horseCoat", 40, "rare", "Ngựa vàng kem", "Palomino horse", coat(0xd6b06a, 0xf5eddb, 0xffffff, 0x6a5a40, 0xc89a8a)),
  I("saddle.blue", "saddle", 41, "uncommon", "Yên xanh", "Blue saddle", sad(0x1c3c8a, 0x3a2410, 0x1a1a20)),
  I("saddle.green", "saddle", 42, "uncommon", "Yên lục", "Green saddle", sad(0x1c6a34, 0x3a2410, 0x1a1a20)),
  I("saddle.black", "saddle", 43, "rare", "Yên đen", "Black saddle", sad(0x141418, 0x1c1c20, 0x0a0a0c)),
  I("saddle.gold", "saddle", 44, "epic", "Yên dát vàng", "Gold saddle", sad(0xc9a032, 0x6a4a14, 0x3a2a0c)),
  /* ── vệt đạn (trail) ── */
  I("trail.cyan", "trail", 45, "uncommon", "Vệt đạn xanh ngọc", "Cyan tracer", { t: "trail", color: 0x40e8ff }),
  I("trail.pink", "trail", 46, "rare", "Vệt đạn hồng", "Pink tracer", { t: "trail", color: 0xff6ac8 }),
  I("trail.green", "trail", 47, "rare", "Vệt đạn lục", "Green tracer", { t: "trail", color: 0x60ff70 }),
  I("trail.white", "trail", 48, "epic", "Vệt đạn trắng sáng", "White tracer", { t: "trail", color: 0xffffff }),
];

export const BY_ID: Record<string, Item> = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
export const itemsOf = (slot: Slot) => ITEMS.filter((i) => i.slot === slot);
export const FREE_ITEMS = ITEMS.filter((i) => i.free);
export const itemName = (it: Item, lang: string) => (lang === "vi" ? it.name.vi : it.name.en);

/** Khoá được phép ghi đè vào định nghĩa lính (soldier.ts). Không có khoá nào ngoài danh sách này — nên vật phẩm KHÔNG thể đổi kích thước / hitbox / tầm nhìn. */
export const DEF_KEYS = ["uni", "vest", "pouch", "tabs", "boots", "belt", "knee", "hat", "gloveColor", "pack", "face"] as const;
export const HAT_KINDS = ["pith", "beret", "cap", "boonie", "ushanka", "helmet", "none"] as const;
export const FACE_KINDS = ["glasses", "shades"] as const;

/** Kiểm tra danh mục (chạy trong kiểm thử): id / tokenId không trùng, chỉ dùng khoá cho phép, đủ số lượng. */
export function validateCatalog(items: Item[] = ITEMS): string[] {
  const err: string[] = [], ids = new Set<string>(), toks = new Set<number>();
  for (const it of items) {
    if (ids.has(it.id)) err.push("trùng id " + it.id); ids.add(it.id);
    if (toks.has(it.tokenId)) err.push("trùng tokenId " + it.tokenId); toks.add(it.tokenId);
    const pre: Record<string, string> = { gunPistol: "gun.pistol", gunRifle: "gun.rifle", gunSniper: "gun.sniper", horseCoat: "horse" };
    if (!it.id.startsWith((pre[it.slot] ?? it.slot) + ".")) err.push("id không khớp slot: " + it.id);
    if (it.look.t === "def") {
      for (const k of Object.keys(it.look.def)) if (!(DEF_KEYS as readonly string[]).includes(k)) err.push(`${it.id}: khoá cấm ${k}`);
      const h = (it.look.def as any).hat; if (h && !(HAT_KINDS as readonly string[]).includes(h.kind)) err.push(`${it.id}: kiểu mũ lạ ${h.kind}`);
      const f = (it.look.def as any).face; if (f && !(FACE_KINDS as readonly string[]).includes(f.kind)) err.push(`${it.id}: kiểu kính lạ ${f.kind}`);
    }
  }
  if (items.length < 30) err.push("ít hơn 30 món");
  if (items.filter((i) => i.free).length < 8) err.push("ít hơn 8 món miễn phí");
  return err;
}
export type { Rarity };
