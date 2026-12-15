import type { Dict, Lang } from "../../index";
import { MORE } from "../more";
import { ZH_MORE } from "./zhMore";
import { MENU } from "./menu";
import { EXTRA } from "./extra";
import { GUEST_LEAVE } from "./guestLeave";
import { ZH } from "./zh"; import { RU } from "./ru"; import { KO } from "./ko"; import { NG } from "./ng"; import { BN } from "./bn";
import { ID } from "./id"; import { HI } from "./hi"; import { FIL } from "./fil"; import { UK } from "./uk"; import { FR } from "./fr"; import { AR } from "./ar";

/** Bản dịch ĐẦY ĐỦ cho 11 ngôn ngữ (luật chơi, intro, lời Bot, kết thúc, minigame, phụ đề…) gộp lên bản giao diện cơ bản ở more.ts. */
const FULL: Partial<Record<Lang, Dict>> = { zh: { ...ZH, ...ZH_MORE }, ru: RU, ko: KO, ng: NG, bn: BN, id: ID, hi: HI, fil: FIL, uk: UK, fr: FR, ar: AR };
export const ALL: Partial<Record<Lang, Dict>> = Object.fromEntries(
  (Object.keys(FULL) as Lang[]).map((l) => [l, { ...MORE[l], ...EXTRA[l], ...FULL[l], ...MENU[l], ...GUEST_LEAVE[l] }]),
);
