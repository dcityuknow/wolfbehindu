import { ITEMS, BY_ID, validateCatalog, FREE_ITEMS } from "../src/profile/catalog";
import { lookOf, botLook } from "../src/profile/look";
import { migrate, setActiveAddress, profile, equip, grant, owns, markUnlocked } from "../src/profile/store";
import { handle, ACHIEVEMENTS } from "../src/profile/achievements";
import assert from "node:assert";
const ok = (n: string) => console.log("✓", n);

assert.deepEqual(validateCatalog(), []); ok("catalog hợp lệ: " + ITEMS.length + " món, " + FREE_ITEMS.length + " miễn phí");
assert(ACHIEVEMENTS.length >= 12); for (const a of ACHIEVEMENTS) assert(BY_ID[a.reward], a.id); ok("≥12 thành tựu, phần thưởng đều có trong catalog");
for (const a of ACHIEVEMENTS) assert.equal(BY_ID[a.reward].unlock, a.id, a.id); for (const it of ITEMS) if (it.unlock) assert(ACHIEVEMENTS.some((a) => a.id === it.unlock && a.reward === it.id), it.id); ok("unlock trong catalog khớp phần thưởng thành tựu");

// vật phẩm không thể đổi chiến đấu: kết quả look chỉ có các khoá ngoại hình
const all = Object.fromEntries(ITEMS.map((i) => [i.slot, i.id])) as any;
const L = lookOf(all, () => true);
const allowed = new Set(["uni", "vest", "pouch", "tabs", "boots", "belt", "knee", "hat", "gloveColor", "gloveSkin", "pack", "face", "eyes", "outfitItem", "hairStyle", "hairColor", "hairAccent", "beardStyle"]);
for (const k of Object.keys(L.def)) assert(allowed.has(k), k); ok("look chỉ chứa khoá ngoại hình");
assert.deepEqual(Object.keys(lookOf({ outfit: "outfit.cn" }, () => false).def), []); ok("món không sở hữu bị bỏ qua");
assert.equal(lookOf({}, () => false, { slot: "head", id: "head.cap.gold" }).def.hat !== undefined, true); ok("xem thử món chưa sở hữu");
const hl = lookOf({ hair: "hair.pompadour" }, (id) => id === "hair.pompadour").def as any; assert.equal(hl.hairStyle, "pompadour"); assert.equal(hl.hat.kind, "none"); ok("chọn tóc, không mũ → đầu trần");
const bl = botLook(FREE_ITEMS.map((i) => i.id), () => 0.3); assert(bl.def.hat || bl.outfitNation || Object.keys(bl.guns).length); ok("bot dùng đồ miễn phí");

// store
setActiveAddress(null);
assert.equal(equip("outfit", "outfit.cn"), false); ok("không trang bị được món chưa có");
assert.equal(equip("outfit", "outfit.us"), true); assert.equal(profile().equipped.outfit, "outfit.us"); ok("trang bị món miễn phí");
assert.equal(equip("head", "outfit.us"), false); ok("sai slot bị từ chối");
const m = migrate({ owned: ["outfit.cn", "bogus"], equipped: { outfit: "outfit.kr", head: "head.cap.navy" }, stats: { a: 1, b: "x" } }, "0xAbC"); 
assert.deepEqual(m.owned, ["outfit.cn"]); assert.equal(m.equipped.outfit, undefined); assert.equal(m.equipped.head, "head.cap.navy"); assert.deepEqual(m.stats, { a: 1 }); ok("migrate làm sạch dữ liệu hỏng / gian lận");

// thành tựu
setActiveAddress("0xTEST1");
handle({ type: "hit", gun: "sniper", head: true, dist: 120, killed: true });
for (const id of ["gloves.tan", "face.glasses.black", "gun.sniper.forest"]) assert(owns(id), id); ok("hit → 3 thành tựu");
for (let i = 0; i < 11; i++) handle({ type: "horse:tamed", coat: i }); assert(owns("outfit.parade")); ok("đủ 11 màu ngựa → lễ phục");
for (let i = 0; i < 10; i++) handle({ type: "camp:ontime" }); assert(owns("head.boonie.tan")); ok("10 lần đúng giờ");
handle({ type: "hunt:start" }); handle({ type: "round:end", winner: 1, role: 0, alive: true, hunted: false, rounds: 1 }); assert(owns("outfit.ember") && owns("outfit.cn")); ok("sống sót truy sát + thắng đầu tay");
for (let i = 0; i < 3; i++) handle({ type: "round:end", winner: 2, role: 1, alive: true, hunted: false, rounds: 1 }); assert(owns("face.shades")); ok("3 lần thắng gián điệp");
handle({ type: "summit", frost: 0.1 }); assert(owns("outfit.desert")); ok("đỉnh núi");
setActiveAddress("0xother"); assert(!owns("outfit.desert")); ok("hồ sơ tách theo ví");
import { HAT_MODELS, OUTFIT_MODELS, FACE_MODELS, ITEM_MODULES } from "../src/items";
for (const m of ITEM_MODULES.filter((x) => x.meta.slot !== "horse")) { assert.equal(typeof m.build, "function", m.meta.id); assert(BY_ID[m.meta.id], m.meta.id); assert(m.meta.slot === "head" ? HAT_MODELS[m.meta.id] : m.meta.slot === "face" ? FACE_MODELS[m.meta.id] : OUTFIT_MODELS[m.meta.id], m.meta.id); }
ok("mỗi món riêng tệp (trừ ngựa) đều có hàm dựng hình: " + ITEM_MODULES.filter((x) => x.meta.slot !== "horse").length);
console.log("TẤT CẢ ĐẠT");
