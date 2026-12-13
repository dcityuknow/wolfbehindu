import type { FaceCtx, HatCtx, ItemModule, OutfitCtx } from "./types";
/* ═══ DANH SÁCH MÓN RIÊNG TỪNG TỆP — thêm món mới = thêm 1 dòng import + 1 tên vào ITEM_MODULES ═══ */
// Giáng Sinh
import * as xmasSanta from "./xmas/santa-fatigue";
import * as xmasElf from "./xmas/elf-camo";
import * as xmasCamo from "./xmas/christmas-camo";
import * as xmasSnow from "./xmas/snow-camo";
import * as xmasReindeer from "./xmas/reindeer-outfit";
import * as xmasDress from "./xmas/festival-dress";
import * as xmasBeret from "./xmas/noel-beret";
import * as xmasBoonie from "./xmas/winter-boonie";
import * as xmasUshanka from "./xmas/santa-ushanka";
import * as xmasElves from "./xmas/elves-helmet";
import * as xmasCap from "./xmas/snow-cap";
import * as xmasCapDx from "./xmas/snow-cap-deluxe";
// Trung cổ
import * as medRoyal from "./medieval/royal-plate-armor";
import * as medPaladin from "./medieval/paladin-armor";
import * as medCrusader from "./medieval/crusader-chainmail";
import * as medVanguard from "./medieval/iron-vanguard";
import * as medDread from "./medieval/dread-plate";
import * as medTunic from "./medieval/knights-tunic";
import * as medKnight from "./medieval/knight-helm";
import * as medSallet from "./medieval/iron-sallet";
import * as medBascinet from "./medieval/heavy-bascinet";
import * as medBarbuta from "./medieval/barbuta-helm";
import * as medKettle from "./medieval/kettle-hat";
import * as medVisored from "./medieval/visored-barbute";

// Mũ giáp hiệp sĩ NGUYÊN TỐ (lửa · sấm sét · điện · băng · bóng đêm) — hình mũ giáp trung cổ + hào quang / hiệu ứng động
import * as elemInferno from "./elemental/inferno-helm";
import * as elemThunder from "./elemental/thunder-helm";
import * as elemPlasma from "./elemental/plasma-helm";
import * as elemFrost from "./elemental/frost-helm";
import * as elemMagma from "./elemental/magma-helm";
import * as elemStorm from "./elemental/storm-helm";
import * as elemBlizzard from "./elemental/blizzard-helm";
import * as elemShadow from "./elemental/shadow-helm";

// Mũ giáp SAMURAI (kabuto): bản gốc + nguyên tố
import * as samClassic from "./samurai/classic-kabuto";
import * as samThunder from "./samurai/thunder-kabuto";
import * as samFire from "./samurai/fire-kabuto";
import * as samFrost from "./samurai/frost-kabuto";
import * as samShadow from "./samurai/shadow-kabuto";
import * as samSakura from "./samurai/sakura-kabuto";
import * as samVenom from "./samurai/venom-kabuto";

// Kính (slot face) — mỗi mẫu một hình riêng
import * as faceFire from "./face/fire";
import * as faceCyber from "./face/cyber";
import * as faceGhost from "./face/ghost";
import * as faceSteam from "./face/steampunk";
import * as faceHypno from "./face/hypno";
import * as faceMatrix from "./face/matrix";
import * as faceSnake from "./face/snake";
import * as facePrism from "./face/prism";

// Ngựa trọn bộ có giáp + hào quang (slot horse)
import * as horseLava from "./horse/lava";
import * as horseFrost from "./horse/frost";
import * as horseRoyal from "./horse/royal";
import * as horseVenom from "./horse/venom";
import * as horseVoid from "./horse/void";
import * as horseSteel from "./horse/steel";
import * as horseReindeer from "./horse/reindeer";
import * as horseStorm from "./horse/storm";

export const ITEM_MODULES: ItemModule[] = [
  xmasSanta, xmasElf, xmasCamo, xmasSnow, xmasReindeer, xmasDress, xmasBeret, xmasBoonie, xmasUshanka, xmasElves, xmasCap, xmasCapDx,
  medRoyal, medPaladin, medCrusader, medVanguard, medDread, medTunic, medKnight, medSallet, medBascinet, medBarbuta, medKettle, medVisored,
  faceFire, faceCyber, faceGhost, faceSteam, faceHypno, faceMatrix, faceSnake, facePrism,
  horseLava, horseFrost, horseRoyal, horseVenom, horseVoid, horseSteel, horseReindeer, horseStorm,
  elemInferno, elemThunder, elemPlasma, elemFrost, elemMagma, elemStorm, elemBlizzard, elemShadow,
  samClassic, samThunder, samFire, samFrost, samShadow, samSakura, samVenom,
];
/** id món → hàm dựng (robloxHead.ts gọi cho mũ, soldier.ts gọi cho áo). */
export const HAT_MODELS: Record<string, (c: HatCtx) => void> = {};
export const OUTFIT_MODELS: Record<string, (c: OutfitCtx) => void> = {};
export const FACE_MODELS: Record<string, (c: FaceCtx) => void> = {};
for (const m of ITEM_MODULES) { if (m.meta.slot === "head") HAT_MODELS[m.meta.id] = m.build as (c: HatCtx) => void; else if (m.meta.slot === "outfit") OUTFIT_MODELS[m.meta.id] = m.build as (c: OutfitCtx) => void; else if (m.meta.slot === "face") FACE_MODELS[m.meta.id] = m.build as (c: FaceCtx) => void; }
