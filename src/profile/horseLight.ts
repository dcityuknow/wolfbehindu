import type { HorseCoatLook, HorseSetLook, SaddleLook } from "./types";

/**
 * Ngựa ĐỔI MÀU (món chỉ có màu lông, không có bộ riêng) cũng mặc giáp theo ĐÚNG khung của mẫu gốc "Hắc Kim" (giáp chia mảng, đai chân, huy hiệu ngực, yên + túi),
 * nhưng bản "thường": viền giáp bằng kim loại (không dung nham), không lửa, không phát sáng, không hạt, không sừng. Màu giáp suy ra từ màu lông để ăn khớp:
 * lông sáng → giáp than sẫm · lông tối → giáp thép sáng + viền bạc · lông vừa → giáp nâu sẫm cùng tông + viền vàng.
 * Dữ liệu thuần (không import three) — look.ts gọi khi người chơi mặc món ngựa không có bộ.
 */
const rgb = (h: number): [number, number, number] => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
const hex = (c: number[]) => (Math.round(c[0]) << 16) | (Math.round(c[1]) << 8) | Math.round(c[2]);
const mix = (a: number, b: number, t: number) => { const x = rgb(a), y = rgb(b); return hex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]); };
const lum = (h: number) => { const [r, g, b] = rgb(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
const DEFAULT_SADDLE: SaddleLook = { pad: 0xa01818, leather: 0x5a2f14, dark: 0x2a1a10 };

export function lightSet(coat: HorseCoatLook, saddle?: SaddleLook): HorseSetLook {
  const L = lum(coat.body), sd = saddle ?? DEFAULT_SADDLE;
  const metal = L > 0.62 ? mix(coat.body, 0x1d1f27, 0.84) : L < 0.3 ? mix(coat.body, 0x9096a2, 0.5) : mix(coat.body, 0x0c0a08, 0.58);
  const trim = L < 0.3 ? 0xcfd5de : 0xe3bb4c;
  return {
    coat, saddle: sd, metal, metal2: mix(metal, 0x000000, 0.3), trim, glow: trim, head: "none", plume: null,
    aura: { kind: "star", color: trim, color2: trim }, cloth: coat.body, steel: mix(metal, 0xaab0ba, 0.45), gem: sd.pad, fx: false,
  };
}
