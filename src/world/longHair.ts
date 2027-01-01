/** TÓC DÀI: phần buông xuống (toạ độ đầu, PX; y = 0 ngang vai, mặt nhìn +z). Phần đỉnh đầu dùng lại lọn tóc ngắn ở hairStyles.ts.
 *  Mỗi lọn: [điểm…], bề rộng, độ dày, tông màu. Phần này vẫn hiện khi đội mũ (bắt đầu dưới vành mũ). */
export type LongStyle = "long_straight" | "long_wavy" | "long_curly" | "shoulder_bob" | "ponytail" | "twin_tails" | "braid" | "man_bun";
export interface Lock { pts: [number, number, number][]; w: number; h: number; tone: "main" | "light" | "deep" }
export const LONG_STYLES: LongStyle[] = ["long_straight", "long_wavy", "long_curly", "shoulder_bob", "ponytail", "twin_tails", "braid", "man_bun"];
const TONES = ["main", "light", "deep"] as const;

/** Màn tóc quanh hai bên + sau gáy. `wave` = biên độ gợn, `len` = y của đuôi tóc. */
function curtain(len: number, wave: number, freq: number, curlIn: number): Lock[] {
  const out: Lock[] = [], N = 15;
  for (let i = 0; i < N; i++) {
    const a = (78 + (204 * i) / (N - 1)) * (Math.PI / 180);   // 78° (thái dương trái) → 282° (thái dương phải), vòng qua gáy
    const s = Math.sin(a), c = Math.cos(a), pts: [number, number, number][] = [];
    for (let k = 0; k <= 8; k++) {
      const t = k / 8, y = 5.3 + (len - (i % 3) * 0.25 - 5.3) * t;
      const out_ = t > 0.85 ? -curlIn * (t - 0.85) * 6 : 0, w = Math.sin(t * freq * Math.PI + i * 1.7) * wave * Math.min(1, t * 2.5);
      const r = 3.4 + 0.15 * Math.sin(Math.PI * Math.min(1, t * 1.4)) + out_ + w * 0.5;
      pts.push([s * r * (t < 0.08 ? 0.85 : 1) + c * w, y, c * (r - 0.25) * (t < 0.08 ? 0.85 : 1) - 0.35 * t - s * w]);
    }
    out.push({ pts, w: 0.72, h: 0.3, tone: TONES[i % 3] });
  }
  return out;
}
/** Chùm đuôi tóc xuất phát từ `root`, rủ xuống tới y = `end`. */
function tail(root: [number, number, number], end: number, dx: number, dz: number): Lock[] {
  const [x, y, z] = root, out: Lock[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, ox = Math.cos(a) * 0.45, oz = Math.sin(a) * 0.45;
    out.push({ pts: [[x, y, z], [x + dx * 0.55 + ox, y + 0.2 + oz * 0.4, z + dz * 0.6 + oz], [x + dx + ox * 1.3, y - (y - end) * 0.35, z + dz + oz], [x + dx * 0.9 + ox, y - (y - end) * 0.7, z + dz * 0.85 + oz], [x + dx * 0.8 + ox * 0.3, end + (i % 3) * 0.3, z + dz * 0.8 + oz * 0.3]], w: 0.55, h: 0.35, tone: TONES[i % 3] });
  }
  return out;
}
/** Bím tết: ba dải xoắn quanh một trục đi từ gáy xuống lưng. */
function plait(): Lock[] {
  return [0, 1, 2].map((s) => ({
    pts: Array.from({ length: 22 }, (_, k): [number, number, number] => { const t = k / 21, a = t * Math.PI * 7 + (s * Math.PI * 2) / 3, r = 0.55 * (1 - 0.55 * t); return [Math.sin(a) * r, 3.6 - 7.6 * t, -3.35 - 0.5 * Math.sin(Math.PI * t * 0.7) + Math.cos(a) * r * 0.5]; }),
    w: 0.42, h: 0.38, tone: TONES[s],
  }));
}
/** Lọn chải vuốt từ đỉnh đầu, thái dương về chỗ buộc (che kín nửa sau đầu). */
function pulled(to: [number, number, number]): Lock[] {
  return Array.from({ length: 11 }, (_, i): Lock => {
    const a = (80 + i * 20) * (Math.PI / 180), s = Math.sin(a), c = Math.cos(a);
    return { pts: [[s * 3.36, 4.4, c * 2.98], [(s * 3.9 + to[0]) / 2, (4.4 + to[1]) / 2 + 0.35, c * 2.9 + to[2] * 0.4], [to[0], to[1], to[2] + 0.1]], w: 0.72, h: 0.26, tone: TONES[i % 3] };
  });
}
/** Búi tóc: các vòng lọn cuộn thành một khối sau đỉnh đầu. */
function bun(): Lock[] {
  return [0, 1, 2, 3, 4].map((i) => ({
    pts: Array.from({ length: 13 }, (_, k): [number, number, number] => { const a = (k / 12) * Math.PI * 2 + i, tilt = (i - 2) * 0.5; return [Math.cos(a) * 1.25, 6.7 + Math.sin(a) * 1.05 * Math.sin(tilt) + (i - 2) * 0.22, -2.2 + Math.sin(a) * 1.25 * Math.cos(tilt)]; }),
    w: 0.52, h: 0.52, tone: TONES[i % 3],
  }));
}

export function longLocks(style: LongStyle, covered: boolean): Lock[] {
  switch (style) {
    case "long_straight": return curtain(-3.6, 0, 0, 0);
    case "long_wavy": return curtain(-3.2, 0.32, 3, 0);
    case "long_curly": return curtain(-2.4, 0.5, 5, 0.25);
    case "shoulder_bob": return curtain(0.5, 0, 0, 0.5);
    case "ponytail": { const r: [number, number, number] = [0, covered ? 3.9 : 5.2, -3.0]; return [...pulled(r), ...tail(r, -2.8, 0, -1.3)]; }
    case "twin_tails": return [...pulled([-3.05, 4.3, -1.2]).slice(4, 11), ...pulled([3.05, 4.3, -1.2]).slice(0, 7), ...tail([-3.05, 4.3, -1.2], -2.4, -1.35, -0.4), ...tail([3.05, 4.3, -1.2], -2.4, 1.35, -0.4)];
    case "braid": return [...pulled([0, 3.6, -3.3]), ...plait()];
    case "man_bun": return covered ? [] : [...pulled([0, 6.2, -2.4]), ...bun()];
  }
}
