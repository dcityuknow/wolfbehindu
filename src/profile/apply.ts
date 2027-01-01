import { G } from "../state";
import { clearLooks, setLook } from "../world/soldier";
import { SQUAD } from "../config";
import { BY_ID, FREE_ITEMS, DEF_KEYS } from "./catalog";
import { botLook, emptyLook, lookOf, type LookData } from "./look";
import { owns, profile } from "./store";
import type { GunKind, GunSkin } from "./types";

/**
 * Cầu nối hồ sơ → thế giới game. Ngoại hình lưu theo MÃ QUỐC GIA (mỗi ván mỗi nước đúng một người): [0] = bạn (đồ đang mặc trong hồ sơ),
 * 10 Bot còn lại = skin ngẫu nhiên từ danh mục MIỄN PHÍ (không cần sở hữu). Hàm này chỉ ghi dữ liệu; dựng lại mô hình là việc của rebuildCrew() (world/characters.ts).
 */
export const looks: Record<string, LookData> = {};
export function applyLooks(rnd: () => number = Math.random) {
  clearLooks(); for (const k of Object.keys(looks)) delete looks[k];
  const mine = lookOf(profile().equipped, owns);   // món không sở hữu bị bỏ qua (lookOf kiểm tra owns)
  looks[SQUAD[G.slot]] = mine; setLook(SQUAD[G.slot], mine);
  const free = FREE_ITEMS.map((i) => i.id);
  for (const n of SQUAD.filter((_, i) => i !== G.slot)) { const b = botLook(free, rnd); looks[n] = b; setLook(n, b); }
  for (const [s, l] of peerLooks) if (s !== G.slot && SQUAD[s]) { looks[SQUAD[s]] = l; setLook(SQUAD[s], l); }   // PvP: other REAL players wear their own outfit, not a random bot skin
}

/* ── PvP: the outfit of every other real player (received over the relay), by chain slot ── */
export const peerLooks = new Map<number, LookData>();
/** my equipped outfit as plain data (what I send to the other players) */
export const myLookData = (): LookData => lookOf(profile().equipped, owns);
const GUN_KINDS = ["pistol", "rifle", "sniper"];
/** data from the network is untrusted: keep only the known keys / shapes */
export function cleanLook(raw: any): LookData {
  const out = emptyLook(); if (!raw || typeof raw !== "object") return out;
  if (typeof raw.outfitNation === "string" && raw.outfitNation.length <= 4) out.outfitNation = raw.outfitNation;
  if (typeof raw.outfit === "string" && BY_ID[raw.outfit]?.slot === "outfit") out.outfit = raw.outfit;
  if (raw.def && typeof raw.def === "object") for (const k of DEF_KEYS) if (k in raw.def) out.def[k] = raw.def[k];
  if (raw.guns && typeof raw.guns === "object") for (const k of GUN_KINDS) if (raw.guns[k] && typeof raw.guns[k] === "object") (out.guns as any)[k] = raw.guns[k];
  for (const k of ["horse", "saddle", "horseSet"] as const) if (raw[k] && typeof raw[k] === "object") (out as any)[k] = raw[k];
  if (raw.melee && typeof raw.melee === "object") for (let t = 0; t < 6; t++) { const k = raw.melee[t]; if (Number.isInteger(k) && k >= 0 && k < 8) (out.melee ??= {})[t] = k; }
  if (typeof raw.trail === "number") out.trail = raw.trail;
  return out;
}
/** remember another player's outfit; returns true when it is new / changed */
export function setPeerLook(slot: number, raw: any): boolean {
  if (!Number.isInteger(slot) || slot < 0 || slot >= SQUAD.length) return false;
  const l = cleanLook(raw), old = peerLooks.get(slot);
  if (old && JSON.stringify(old) === JSON.stringify(l)) return false;
  peerLooks.set(slot, l);
  if (slot !== G.slot) { looks[SQUAD[slot]] = l; setLook(SQUAD[slot], l); }
  return true;
}
export const lookOfEntity = (i: number): LookData => looks[SQUAD[i]] ?? emptyLook();
export const skinsFor = (i: number): Partial<Record<GunKind, GunSkin>> => lookOfEntity(i).guns;
/** Ngoại hình của chính người chơi (ngựa, yên, vệt đạn, skin súng góc thứ nhất). */
export const myLook = (): LookData => lookOfEntity(G.slot);
