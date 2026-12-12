import type { HorseT } from "./horses";

/**
 * Ai đang cưỡi ngựa: chỉ số lính (entity.i) → con ngựa. horses.ts điền lại MỖI KHUNG (người chơi, bot do máy này điều khiển,
 * và người / bot do máy khác điều khiển — lấy từ bản tin ngựa). characters.ts / footsteps.ts đọc để vẽ tư thế ngồi yên,
 * không đẩy nhau, không phát tiếng bước chân. Tách file riêng để characters.ts không phải import ngược horses.ts.
 */
export const RID = new Map<number, HorseT>();
export const isRiding = (i: number) => RID.has(i);
