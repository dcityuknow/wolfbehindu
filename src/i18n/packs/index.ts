import { registerPacks } from "../index";
import { EN } from "./en";
import { VI } from "./vi";
import { ALL } from "./full";
import { TECH_EN, TECH_VI } from "./tech";
import { TECH_LANGS } from "./techLangs";
import { TECH_FRAR } from "./techFrAr";
import type { Lang } from "../index";

/** Đăng ký mọi bản dịch. Muốn thêm ngôn ngữ mới: thêm vào LANGS (i18n/index.ts) + bảng MORE (more.ts). */
const merged = Object.fromEntries((Object.keys(ALL) as Lang[]).map((l) => [l, { ...ALL[l], ...TECH_LANGS[l], ...TECH_FRAR[l] }]));
registerPacks({ ...EN, ...TECH_EN }, { vi: { ...VI, ...TECH_VI }, ...merged });
