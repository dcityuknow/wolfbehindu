import * as THREE from "three";
import { reach, curlArm, gripHand, SH, e3 } from "./gunpose";

/**
 * CẦM VŨ KHÍ + HOẠT ẢNH CẬN CHIẾN.
 * Vũ khí được đặt theo keyframe trong hệ THÂN nhân vật (là con của `g`), sau đó hai tay giải IK để bàn tay nắm đúng cán.
 * Vì vậy tay không bao giờ trượt khỏi cán, kể cả vũ khí hai tay.
 *
 * Quy ước: chân y=0, mặt nhìn +z, tay chính = armR (x > 0, giống tay cầm súng), tay phụ = armL.
 * Góc phương vị (az) tính từ hướng trước, dương = về phía tay chính. Góc ngẩng (el) dương = lên, > π/2 = chĩa ra sau đầu.
 */

/* ───── Dữ liệu cầm của từng loại: 0 kiếm · 1 đao (một tay) · 2 lưỡi hái · 3 dao găm · 4 thương · 5 đại kiếm (hai tay) ───── */
interface GripDef {
  main: number;   // vị trí tay chính trên trục y của mô hình
  off: number;    // tay phụ cách tay chính bao nhiêu dọc cán (âm = phía chuôi)
  tip: number;    // chiều dài tới mũi (dùng để tính hướng lưỡi khi vung)
}
export const GRIPS: GripDef[] = [
  { main: -0.045, off: -0.1, tip: 1.05 },
  { main: -0.02, off: -0.12, tip: 1.05 },
  { main: -0.05, off: 0.36, tip: 1.2 },
  { main: -0.045, off: -0.1, tip: 0.6 },
  { main: -0.08, off: 0.36, tip: 1.65 },
  { main: -0.02, off: -0.15, tip: 1.5 },
];

/* ───── Một tư thế ───── */
export interface Pose {
  haz: number; r: number; y: number;   // tay chính (toạ độ trụ quanh thân)
  daz: number; del: number;            // hướng lưỡi
  tw: number; ln: number;              // xoay thân · chồm người
  cr: number; st: number;              // hạ trọng tâm · bước chân trước
  fw: number; hop: number;             // lao tới · nhảy
  two: number;                         // 1 = tay phụ nắm cán
}
const FIELDS = ["haz", "r", "y", "daz", "del", "tw", "ln", "cr", "st", "fw", "hop", "two"] as const;
const P = (haz: number, r: number, y: number, daz: number, del: number, o: Partial<Pose> = {}): Pose =>
  ({ haz, r, y, daz, del, tw: 0, ln: 0, cr: 0, st: 0, fw: 0, hop: 0, two: 0, ...o });

/* ───── 4 dáng cầm: đứng nghỉ · thủ thế · đi · chạy ───── */
interface Stances { idle: Pose; ready: Pose; walk: Pose; run: Pose }
const STANCE: Stances[] = [
  { // kiếm: mũi chúc xuống khi nghỉ, thủ giữa khi chiến, kéo kiếm sau lưng khi chạy
    idle: P(1.0, 0.4, 0.86, 0.25, -0.72),
    ready: P(0.55, 0.43, 1.02, -0.3, 0.8, { tw: 0.25, cr: 0.2, st: 0.55 }),
    walk: P(0.9, 0.4, 0.9, 0.15, -0.35),
    run: P(1.25, 0.4, 0.88, 2.65, -0.25, { ln: 0.16 }),
  },
  { // đao: một tay, mũi chúc khi nghỉ, giơ cao ngang vai khi thủ
    idle: P(0.95, 0.4, 0.9, 0.2, -0.45),
    ready: P(0.75, 0.42, 1.16, -0.2, 1.0, { tw: 0.3, cr: 0.22, st: 0.55 }),
    walk: P(0.92, 0.4, 0.92, 0.15, -0.25),
    run: P(1.2, 0.4, 0.92, 2.7, 0.1, { ln: 0.16 }),
  },
  { // lưỡi hái: chống đứng khi nghỉ, chéo trước người khi thủ, kéo sau khi chạy
    idle: P(1.15, 0.44, 0.98, 0.15, 1.46),
    ready: P(1.15, 0.28, 1.04, -1.1, 0.5, { tw: 0.55, cr: 0.25, st: 0.6, two: 1 }),
    walk: P(1.1, 0.42, 1.0, 0.4, 1.25),
    run: P(1.4, 0.38, 0.95, 2.8, 0.3, { ln: 0.2 }),
  },
  { // dao găm: thấp người, tay trái che
    idle: P(0.95, 0.4, 0.82, 0.1, -0.5),
    ready: P(0.6, 0.42, 1.08, -0.35, 0.35, { tw: 0.2, cr: 0.42, st: 0.7, ln: 0.12 }),
    walk: P(0.9, 0.4, 0.92, 0, -0.1),
    run: P(1.15, 0.4, 0.92, 2.9, -0.3, { ln: 0.25 }),
  },
  { // thương: dựng đứng khi nghỉ, chĩa ngang hai tay khi thủ
    idle: P(1.15, 0.44, 1.02, 0, 1.5),
    ready: P(1.2, 0.27, 1.06, -0.75, 0.08, { tw: 0.72, cr: 0.3, st: 0.75, two: 1 }),
    walk: P(1.1, 0.42, 1.04, 0, 1.2),
    run: P(1.25, 0.4, 0.98, 0.15, 0.25, { ln: 0.18 }),
  },
  { // đại kiếm: vác vai khi nghỉ, hai tay khi thủ
    idle: P(0.8, 0.32, 1.12, 2.85, 0.65),
    ready: P(0.15, 0.36, 1.06, -0.15, 0.85, { tw: 0.2, cr: 0.28, st: 0.65, two: 1 }),
    walk: P(0.8, 0.32, 1.1, 2.85, 0.6),
    run: P(0.85, 0.34, 1.08, 2.95, 0.4, { ln: 0.18 }),
  },
];

/* ───── Đòn đánh: mỗi khoá = [thời điểm 0..1, kiểu nội suy, thay đổi so với khoá trước] ───── */
export type Move = "right" | "left" | "chop" | "thrust" | "spin";
type Ease = "io" | "in" | "out";
type Key = [number, Ease, Partial<Pose>];
export interface Clip { dur: number; hits: number[]; keys: Key[]; move: Move; spin?: boolean }

const TAU = Math.PI * 2;
/** Khung chung của một nhát: lấy đà (chậm dần) → nín → chém (tăng tốc) → quá đà → giữ → thu đòn. */
const swing = (wind: Partial<Pose>, hit: Partial<Pose>, follow: Partial<Pose>): Key[] => [
  [0.28, "out", wind], [0.38, "io", {}], [0.52, "in", hit], [0.64, "out", follow], [0.74, "io", {}],
];
const RIGHT = swing(
  { haz: 1.6, r: 0.42, y: 1.28, daz: 2.0, del: 0.45, tw: 0.75, ln: -0.05, cr: 0.25, st: 0.5 },
  { haz: -0.1, r: 0.52, y: 1.06, daz: -0.6, del: -0.05, tw: -0.55, ln: 0.16, cr: 0.35, st: 1, fw: 0.22 },
  { haz: -0.65, r: 0.42, y: 0.92, daz: -2.0, del: -0.4, tw: -0.85 });
const LEFT = swing(
  { haz: -0.45, r: 0.36, y: 1.26, daz: -2.1, del: 0.45, tw: -0.7, ln: -0.02, cr: 0.25, st: 0.5 },
  { haz: 0.6, r: 0.52, y: 1.08, daz: 0.35, del: -0.05, tw: 0.4, ln: 0.14, cr: 0.35, st: 0.9, fw: 0.2 },
  { haz: 1.5, r: 0.45, y: 0.96, daz: 2.1, del: -0.35, tw: 0.75 });
const CHOP = swing(
  { haz: 0.95, r: 0.42, y: 1.6, daz: 0.1, del: 2.45, tw: 0.25, ln: -0.22, cr: 0.05, st: 0.4, hop: 0.06 },
  { haz: 0.25, r: 0.52, y: 1.0, daz: -0.05, del: -0.35, tw: -0.1, ln: 0.36, cr: 0.65, st: 1.1, fw: 0.3, hop: 0 },
  { haz: 0.3, r: 0.46, y: 0.82, del: -0.75, ln: 0.42, cr: 0.75 });
const THRUST = swing(
  { haz: 1.75, r: 0.34, y: 1.06, daz: -0.15, del: 0.05, tw: 0.75, ln: -0.08, cr: 0.35, st: 0.4 },
  { haz: 0.25, r: 0.58, y: 1.14, daz: 0.15, del: 0, tw: -0.35, ln: 0.24, cr: 0.5, st: 1.35, fw: 0.42 },
  { haz: 0.2, r: 0.59, del: -0.03, tw: -0.42 });
const SPIN: Key[] = [
  [0.24, "out", { haz: 1.6, r: 0.45, y: 1.14, daz: 2.2, del: 0.15, tw: 1.0, cr: 0.45, st: 0.5 }],
  [0.32, "io", {}],
  [0.68, "io", { haz: 0.9, r: 0.56, y: 1.12, daz: 0.9, del: 0, tw: -TAU - 0.4, cr: 0.3, ln: 0.1, st: 0.8 }],
  [0.8, "out", { daz: -0.4, del: -0.2, tw: -TAU - 0.75, cr: 0.45 }],
];

/** Thương hai tay: lùi thương → phóng thẳng, thân xoay theo hông. */
const LANCE = swing(
  { haz: 1.75, r: 0.38, y: 1.02, daz: -1.0, del: 0.06, tw: 1.0, ln: -0.05, cr: 0.4, st: 0.5, two: 1 },
  { haz: 0.5, r: 0.5, y: 1.14, daz: -0.15, del: 0, tw: 0.12, ln: 0.22, cr: 0.55, st: 1.35, fw: 0.4 },
  { r: 0.54, tw: 0.05 });

const two = (keys: Key[]): Key[] => keys.map(([t, e, p], i) => [t, e, i === 0 ? { ...p, two: 1 } : p]);
const NORMAL_DUR = [[0.48, 0.74], [0.58, 0.9], [0.68, 1.0], [0.32, 0.52], [0.48, 0.88], [0.66, 1.02]];   // [đòn nhẹ, đòn kết]
const COMBO_MOVES: Move[][] = [["right", "left", "chop"], ["right", "left", "chop"], ["right", "left", "spin"], ["right", "left", "chop", "thrust"], ["thrust", "thrust", "spin"], ["right", "left", "chop"]];

function normalClip(i: number, step: number): Clip {
  const moves = COMBO_MOVES[i], n = Math.min(step, moves.length - 1), move = moves[n];
  let keys = i === 4 && move === "thrust" ? LANCE : { right: RIGHT, left: LEFT, chop: CHOP, thrust: THRUST, spin: SPIN }[move];
  if (i === 5 || (i === 2 && move !== "spin")) keys = two(keys);
  if (i === 4 && n === 1) keys = keys.map(([t, e, p]) => [t, e, { ...p, ...(p.y ? { y: p.y - 0.12 } : {}) }]);   // mũi đâm thứ hai thấp hơn
  const dur = NORMAL_DUR[i][n === moves.length - 1 ? 1 : 0], spin = move === "spin";
  return { dur, hits: [dur * (spin ? 0.5 : 0.5)], keys, move, spin };
}

/* ───── Kỹ năng 1 ───── */
/* thế rút kiếm (tay ở hông trái, lưỡi chỉ ra sau) và thế quỳ thu chiêu (kiếm duỗi sang bên phải phía sau) */
const IAI: Partial<Pose> = { haz: -0.75, r: 0.33, y: 0.9, daz: -2.6, del: -0.25, tw: -0.75, ln: 0.35, cr: 0.95, st: 1.1, hop: 0, fw: 0.1, two: 0 };
const KNEEL: Partial<Pose> = { haz: 1.35, r: 0.57, y: 0.86, daz: 1.9, del: -0.18, tw: 0.35, ln: 0.3, cr: 1, st: 1.25, hop: 0, fw: 0.15 };

const S1: Clip[] = [
  { dur: 1.7, hits: [0.4], move: "chop", keys: [   // KIẾM KHÍ: ngồi thấp rút kiếm → chém ngang → chỉ trời → bổ xuống → quỳ thu thế
    [0.16, "out", IAI],
    [0.2, "io", { y: 0.84 }],
    [0.24, "in", { haz: 1.2, r: 0.57, y: 1.08, daz: 1.5, del: 0, tw: 0.6, ln: 0.25, st: 1.4, fw: 0.4 }],
    [0.34, "out", { haz: 1.4, daz: 2.4, del: 0.15, tw: 0.9 }],
    [0.46, "io", { haz: 0.35, r: 0.34, y: 1.68, daz: 0, del: 1.55, tw: 0, ln: -0.15, cr: 0.25, st: 0.5, fw: 0.1 }],
    [0.54, "io", {}],
    [0.62, "in", KNEEL],
    [0.86, "io", { y: 0.82, del: -0.05 }]] },
  { dur: 1.1, hits: [0.46], move: "spin", spin: true, keys: [   // TOÀN PHONG TRẢM: hai vòng lốc đao
    [0.24, "out", { haz: 1.4, r: 0.42, y: 1.12, daz: 2.2, del: 0.25, tw: 1.2, cr: 0.6, st: 0.5 }],
    [0.32, "io", {}],
    [0.7, "io", { haz: 0.5, r: 0.46, y: 1.12, daz: 0.6, del: 0, tw: -TAU * 2, cr: 0.35, hop: 0.12 }],
    [0.82, "out", { daz: -0.7, del: -0.35, tw: -TAU * 2 - 0.7, cr: 0.7, hop: 0, ln: 0.25 }]] },
  { dur: 1.15, hits: [0.5], move: "right", keys: two([   // GẶT HỒN: vươn rộng → quét ngang → giật hồn về
    [0.3, "out", { haz: 1.8, r: 0.4, y: 1.24, daz: 2.4, del: 0.35, tw: 1.15, cr: 0.45, st: 0.6 }],
    [0.4, "io", {}],
    [0.52, "in", { haz: -0.1, r: 0.55, y: 1.02, daz: -0.5, del: -0.2, tw: -0.6, ln: 0.25, cr: 0.6, st: 1.1, fw: 0.25 }],
    [0.6, "out", { daz: -1.2, tw: -0.8 }],
    [0.76, "in", { haz: 0.9, r: 0.24, y: 1.12, daz: -0.9, del: 0.25, tw: 0.3, ln: -0.16, fw: -0.1 }]]) },
  { dur: 0.8, hits: [0.2], move: "thrust", keys: [   // ÁM ẢNH BỘ: rạp người → lướt đâm → trảm chữ X
    [0.22, "out", { haz: 1.8, r: 0.3, y: 0.98, daz: -0.1, del: 0, tw: 0.8, ln: 0.35, cr: 0.85, st: 0.8 }],
    [0.32, "in", { haz: 0.2, r: 0.58, y: 1.06, tw: -0.4, ln: 0.45, cr: 0.6, st: 1.4, fw: 0.45 }],
    [0.48, "out", { haz: 1.3, r: 0.44, y: 1.34, daz: 1.5, del: 0.8, tw: 0.4, ln: 0.15 }],
    [0.6, "in", { haz: -0.5, y: 0.94, daz: -1.5, del: -0.55, tw: -0.6 }],
    [0.76, "out", { haz: -0.6, y: 0.9, daz: -1.8, tw: -0.7 }]] },
  { dur: 0.95, hits: [0.37], move: "thrust", keys: [   // XUYÊN VÂN: cuộn người → một mũi phóng xuyên
    [0.3, "out", { haz: 1.9, r: 0.4, y: 1.0, daz: -1.1, del: 0.1, tw: 1.2, ln: -0.1, cr: 0.65, st: 0.7, two: 1 }],
    [0.39, "io", { tw: 1.3 }],
    [0.47, "in", { haz: 0.35, r: 0.55, y: 1.14, daz: 0.05, del: 0, tw: -0.05, ln: 0.38, cr: 0.6, st: 1.5, fw: 0.5 }],
    [0.76, "out", { r: 0.57, tw: -0.12 }]] },
];

/* ───── Kỹ năng 2 ───── */
const S2: Clip[] = [
  { dur: 3.2, hits: [0.5], move: "chop", spin: true, keys: [   // VẠN KIẾM TRẬN: chỉ trời → 2 vòng xoáy → nhảy bổ → quỳ → thu kiếm
    [0.08, "out", { haz: 0.35, r: 0.34, y: 1.68, daz: 0, del: 1.55, tw: 0, ln: -0.18, cr: 0.15, st: 0.4, two: 0 }],
    [0.13, "io", {}],
    [0.17, "in", { haz: 1.5, r: 0.57, y: 1.05, daz: 1.6, del: -0.15, tw: 1.0, ln: 0.25, cr: 0.8, st: 1.3 }],
    [0.32, "io", { haz: 1.1, daz: 1.2, del: 0.2, tw: -TAU, cr: 0.6, hop: 0.15 }],
    [0.46, "io", { del: -0.15, tw: -TAU * 2 + 0.5, cr: 0.85, hop: 0 }],
    [0.55, "out", { haz: 0.4, r: 0.32, y: 1.68, daz: 0.1, del: 2.4, tw: -TAU * 2, ln: -0.3, cr: 0.9, st: 0.5, hop: 0.9 }],
    [0.59, "io", {}],
    [0.65, "in", { haz: 0.15, r: 0.54, y: 0.8, daz: 0, del: -0.7, ln: 0.5, cr: 1, st: 1.4, hop: 0, fw: 0.35 }],
    [0.73, "out", { ...KNEEL, tw: -TAU * 2 + 0.7 }],
    [0.84, "io", { y: 0.82 }],
    [0.93, "io", { haz: 0.1, r: 0.36, y: 1.0, daz: -1.5, del: 0.05, tw: -TAU * 2, ln: 0.15, cr: 0.6, st: 0.7, fw: 0.1 }],
    [0.98, "io", { ...IAI, tw: -TAU * 2 - 0.4 }]] },
  { dur: 1.2, hits: [0.5], move: "chop", keys: [   // LIỆT ĐỊA TRẢM: nhún → nhảy bổ → cắm đất
    [0.15, "out", { haz: 0.4, r: 0.38, y: 0.98, daz: 0, del: 0.5, cr: 0.8, ln: 0.25, st: 0.4 }],
    [0.32, "out", { haz: 0.8, r: 0.28, y: 1.62, del: 2.55, cr: 0.35, ln: -0.28, hop: 0.75, tw: 0.2 }],
    [0.4, "io", { hop: 0.7 }],
    [0.47, "in", { haz: 0.15, r: 0.5, y: 0.98, del: -0.65, tw: 0, cr: 0.95, ln: 0.48, st: 1.2, hop: 0, fw: 0.35 }],
    [0.76, "out", { y: 0.94, del: -0.7 }]] },
  { dur: 1.2, hits: [0.5], move: "spin", spin: true, keys: two([   // HUYẾT NGUYỆT
    [0.28, "out", { haz: 1.6, r: 0.4, y: 1.22, daz: 2.4, del: 0.5, tw: 1.3, cr: 0.55, st: 0.5 }],
    [0.36, "io", {}],
    [0.68, "io", { haz: 0.7, r: 0.52, y: 1.1, daz: 0.6, del: -0.1, tw: -TAU * 2, cr: 0.5, hop: 0.2 }],
    [0.82, "out", { daz: -0.8, del: -0.35, tw: -TAU * 2 - 0.8, cr: 0.75, hop: 0, ln: 0.3 }]]) },
  { dur: 1.05, hits: [0.2], move: "spin", keys: [   // THIÊN NHẬN VŨ: 6 nhát đâm xen kẽ khớp 6 đợt sát thương
    [0.12, "out", { haz: 1.6, r: 0.32, y: 1.1, daz: 0.1, del: 0.1, tw: 0.6, cr: 0.6, st: 0.8, ln: 0.2 }],
    ...[0, 1, 2, 3, 4, 5].flatMap((n): Key[] => {
      const t = (0.2 + n * 0.1) / 1.05, odd = n % 2;
      return [
        [t, "in", { haz: odd ? -0.1 : 0.5, r: 0.58, y: odd ? 1.26 : 0.98, daz: odd ? -0.25 : 0.15, del: odd ? 0.25 : -0.2, tw: odd ? -0.55 : -0.15 }],
        [t + 0.048, "out", { haz: odd ? 1.4 : 0.9, r: 0.3, y: 1.08, daz: odd ? 0.9 : -0.7, del: 0.1, tw: odd ? 0.45 : 0.15 }]];
    }),
    [0.86, "io", { haz: -0.5, r: 0.5, daz: -1.8, del: -0.3, tw: -0.8 }]] },
  { dur: 1.3, hits: [0.55], move: "spin", keys: [   // LONG VŨ: múa thương trên đầu → quật xuống
    [0.18, "out", { haz: 1.0, r: 0.3, y: 1.7, daz: 1.6, del: 0.12, tw: 0.4, cr: 0.35, st: 0.5, two: 0 }],
    [0.34, "in", { daz: 1.6 - TAU }],
    [0.44, "io", { daz: 1.6 - TAU * 2, tw: 0.9, ln: -0.2, hop: 0.3, del: 0.5 }],
    [0.54, "in", { haz: 0.4, r: 0.48, y: 0.98, daz: -TAU * 2 - 0.15, del: -0.45, tw: -0.2, ln: 0.42, cr: 0.85, st: 1.3, hop: 0, fw: 0.35 }],
    [0.8, "out", {}]] },
];

/* ── Bộ chiêu kiểu video: lấy đà thấp → bung đòn → hoa chiêu → thu thế. Giữ nguyên thời điểm gây sát thương (hits). ── */
type Step = [number, Ease, Partial<Pose>];   // thời điểm 0..1 tính từ lúc trúng đòn tới hết chiêu
function form(old: Clip, dur: number, wind: Partial<Pose>, strike: Partial<Pose>, after: Step[]): Clip {
  const h = old.hits[0] / dur;
  return { ...old, dur, spin: true, keys: [[h * 0.6, "out", wind], [h * 0.8, "io", {}], [Math.min(0.96, h + 0.02), "in", strike],
    ...after.map(([u, e, p]): Key => [h + 0.02 + u * (0.98 - h - 0.02), e, p])] };
}
const T1 = TAU, T2 = TAU * 2;
const SKY: Partial<Pose> = { haz: 0.35, r: 0.32, y: 1.68, daz: 0, del: 1.55, ln: -0.18, cr: 0.2, st: 0.5, hop: 0 };
const SLAM: Partial<Pose> = { haz: 0.15, r: 0.54, y: 0.82, daz: 0, del: -0.7, ln: 0.5, cr: 1, st: 1.4, hop: 0, fw: 0.35 };

// ĐAO · TOÀN PHONG TRẢM: vác đao sau vai → 2 vòng lốc → nhảy bổ → quỳ
S1[1] = form(S1[1], 1.9, { haz: 1.6, r: 0.38, y: 1.35, daz: 2.7, del: 0.4, tw: 1.3, cr: 0.8, st: 1 },
  { haz: 0.6, r: 0.55, y: 1.1, daz: 0.6, del: 0, tw: -0.4, ln: 0.2, st: 1.3 },
  [[0.35, "io", { daz: 1.2, tw: -T2, cr: 0.5, hop: 0.2 }], [0.52, "out", { ...SKY, del: 2.4, tw: -T2, hop: 0.8, cr: 0.9 }],
   [0.66, "in", { ...SLAM, tw: -T2 }], [0.8, "out", { ...KNEEL, tw: -T2 + 0.4 }], [1, "io", {}]]);
// ĐAO · LIỆT ĐỊA TRẢM: nhún → nhảy lộn → cắm đất → nhổ đao vác vai
S2[1] = form(S2[1], 2.4, { haz: 0.4, r: 0.36, y: 0.9, daz: 2.8, del: -0.2, tw: 0.9, cr: 1, ln: 0.35, st: 0.8 },
  { ...SLAM, tw: -0.1 },
  [[0.25, "out", KNEEL], [0.45, "io", { ...SKY, tw: -0.6, hop: 0.9, cr: 0.85 }], [0.58, "in", { ...SLAM, tw: -T1 }],
   [0.78, "io", { y: 0.76 }], [1, "io", { haz: 1.4, r: 0.36, y: 1.3, daz: 2.7, del: 0.5, tw: -T1 + 0.5, ln: 0.1, cr: 0.45, st: 0.7, fw: 0 }]]);
// LƯỠI HÁI · GẶT HỒN: vươn liềm → quét tròn sát đất → giật hồn về
S1[2] = form(S1[2], 2.0, { haz: 1.7, r: 0.4, y: 1.3, daz: 2.6, del: 0.45, tw: 1.4, cr: 0.6, st: 0.8, two: 1 },
  { haz: 0, r: 0.56, y: 0.92, daz: -0.6, del: -0.3, tw: -0.7, ln: 0.35, cr: 0.9, st: 1.3, fw: 0.2 },
  [[0.35, "io", { daz: -1.4, tw: -T1 - 0.6, cr: 0.8 }], [0.55, "out", { ...SKY, tw: -T1, two: 1 }], [0.62, "io", {}],
   [0.78, "in", { haz: 0.9, r: 0.24, y: 1.05, daz: -0.9, del: 0.25, tw: -T1 + 0.4, ln: -0.2, cr: 0.7, fw: -0.1 }], [1, "io", { y: 1.0 }]]);
// LƯỠI HÁI · HUYẾT NGUYỆT: giơ liềm dưới trăng → 3 vòng máu → bổ xuống
S2[2] = form(S2[2], 2.6, { ...SKY, tw: 0.6, two: 1 },
  { haz: 1.6, r: 0.57, y: 1.1, daz: 1.7, del: 0, tw: 0.8, ln: 0.2, cr: 0.7, st: 1.2 },
  [[0.45, "io", { daz: 1.4, del: 0.3, tw: -T2, cr: 0.4, hop: 0.35 }], [0.6, "out", { ...SKY, del: 2.5, tw: -T2, hop: 0.9, cr: 0.9 }],
   [0.72, "in", { ...SLAM, tw: -T2 }], [1, "out", { ...KNEEL, tw: -T2 + 0.5 }]]);
// DAO GĂM · ÁM ẢNH BỘ: rạp sát đất → lướt đâm → trảm chữ X → ngồi thu dao
S1[3] = form(S1[3], 1.3, { ...IAI, y: 0.82 },
  { haz: 0.2, r: 0.58, y: 1.05, daz: 0, del: 0, tw: -0.4, ln: 0.5, cr: 0.7, st: 1.4, fw: 0.45 },
  [[0.18, "out", { haz: 1.3, r: 0.44, y: 1.4, daz: 1.5, del: 0.9, tw: 0.5, ln: 0.1 }], [0.3, "in", { haz: -0.5, y: 0.9, daz: -1.5, del: -0.6, tw: -0.7 }],
   [0.44, "out", { haz: -0.5, y: 1.4, daz: -1.5, del: 0.9, tw: -0.6 }], [0.56, "in", { haz: 1.3, y: 0.88, daz: 1.5, del: -0.6, tw: 0.6 }],
   [0.8, "out", KNEEL], [1, "io", IAI]]);
// DAO GĂM · THIÊN NHẬN VŨ: 6 nhát đâm giữ đúng nhịp sát thương → xoáy → quỳ
{
  const old = S2[3], k = old.dur / 2.1;
  S2[3] = { ...old, dur: 2.1, spin: true, keys: [...old.keys.slice(0, -1).map(([t, e, p]): Key => [t * k, e, p]),
    [0.56, "io", { haz: 1.4, r: 0.52, y: 1.1, daz: 1.4, del: 0, tw: -T1, cr: 0.6, hop: 0.35 }], [0.66, "out", { ...SKY, tw: -T1, hop: 0.7, cr: 0.9 }],
    [0.74, "in", { ...SLAM, tw: -T1 }], [0.86, "out", { ...KNEEL, tw: -T1 + 0.4 }], [0.97, "io", { ...IAI, tw: -T1 - 0.6 }]] };
}
// THƯƠNG · XUYÊN VÂN: cuộn người → phóng xuyên → múa hoa thương → cắm giáo
S1[4] = form(S1[4], 1.8, { haz: 1.9, r: 0.4, y: 0.95, daz: -1.0, del: 0.1, tw: 1.3, cr: 0.9, st: 0.9, two: 1 },
  { haz: 0.35, r: 0.56, y: 1.12, daz: 0.05, del: 0, tw: -0.05, ln: 0.45, cr: 0.7, st: 1.5, fw: 0.55 },
  [[0.2, "out", {}], [0.5, "io", { haz: 0.6, r: 0.3, y: 1.7, daz: T2, del: 0.1, tw: 0.3, ln: -0.1, cr: 0.3, st: 0.6, fw: 0.1, two: 0 }],
   [0.7, "in", { haz: 0.8, r: 0.48, y: 0.95, daz: T2 + 1.6, del: -0.2, tw: 0.6, cr: 0.8, st: 1.2, two: 1 }], [1, "out", { daz: T2 + 2.0, del: -0.1 }]]);
// THƯƠNG · LONG VŨ: múa chong chóng → rồng xoay → quật đất → tấn thương
S2[4] = form(S2[4], 2.8, { haz: 0.9, r: 0.3, y: 1.72, daz: 2.2, del: 0.1, tw: 0.6, cr: 0.4, st: 0.6, two: 0 },
  { haz: 0.9, y: 1.72, daz: -T1 },
  [[0.25, "io", { haz: 1.4, r: 0.52, y: 1.1, daz: -T1 + 1.4, tw: -T1, cr: 0.7, st: 1.2, hop: 0.2 }], [0.45, "io", { tw: -T2, hop: 0.4 }],
   [0.6, "out", { ...SKY, daz: -T1, del: 2.4, tw: -T2, hop: 0.9, cr: 0.9, two: 1 }], [0.72, "in", { ...SLAM, daz: -T1, tw: -T2 }],
   [1, "out", { haz: 1.2, r: 0.28, y: 1.08, daz: -T1 - 0.7, del: 0.08, tw: -T2 + 0.72, ln: 0.15, cr: 0.6, st: 1, fw: 0.1 }]]);
// ĐẠI KIẾM · PHÁ THIÊN TRẢM: kéo kiếm lê đất → hất lên → nhảy bổ → chống kiếm quỳ
S1[5] = form({ ...S1[1], hits: [0.5], move: "spin" }, 2.2, { haz: 1.8, r: 0.4, y: 0.9, daz: 2.8, del: -0.5, tw: 1.3, cr: 0.95, ln: 0.35, st: 1, two: 1 },
  { haz: 0.1, r: 0.52, y: 1.15, daz: 0, del: 0.2, tw: -0.5, ln: 0.15, st: 1.3 },
  [[0.22, "out", { ...SKY, del: 1.9, tw: -0.6 }], [0.46, "io", { tw: -T1, hop: 0.9, cr: 0.85, del: 2.5 }],
   [0.6, "in", { ...SLAM, tw: -T1 }], [0.8, "io", { y: 0.78 }], [1, "io", { haz: 0.1, r: 0.46, y: 0.98, del: -1.25, tw: -T1, ln: 0.25, cr: 0.85, st: 0.9, fw: 0.1 }]]);
// ĐẠI KIẾM · THIÊN KIẾM GIÁNG: giơ kiếm gọi trời → đại xoáy → giáng xuống
S2[5] = form({ ...S2[1], hits: [0.55], move: "chop" }, 3.0, { ...SKY, two: 1 },
  { haz: 1.5, r: 0.57, y: 1.08, daz: 1.6, del: -0.1, tw: 0.9, ln: 0.25, cr: 0.8, st: 1.3 },
  [[0.3, "io", { tw: -T1, cr: 0.6 }], [0.5, "out", { ...SKY, tw: -T1, ln: -0.35, cr: 0.95 }], [0.62, "out", { del: 2.5, hop: 1.0 }],
   [0.72, "in", { ...SLAM, tw: -T1 }], [0.88, "io", { y: 0.76 }], [1, "io", { ...KNEEL, tw: -T1 + 0.4 }]]);

/** k ≤ 0: đòn combo thứ -k · k = 1 / 3: kỹ năng 1 (3 = tụ đủ lực) · k = 2: kỹ năng 2. */
export const meleeClip = (i: number, k: number): Clip => (k <= 0 ? normalClip(i, -k) : k === 2 ? S2[i] : S1[i]);
export const moveOf = (i: number, k: number): Move => meleeClip(i, k).move;
/** Giây kể từ lúc bấm tới khung va chạm — gameplay gây sát thương đúng lúc này. */
export const meleeHitTime = (i: number, k: number) => meleeClip(i, k).hits[0];

/* ───── Nội suy ───── */
const wrap = (a: number, ref: number) => a + Math.round((ref - a) / TAU) * TAU;   // chọn góc tương đương gần `ref` (không quay ngược cả vòng)
const EASE: Record<Ease, (x: number) => number> = { io: e3, in: (x) => x * x * x * 0.6 + x * x * 0.4, out: (x) => 1 - (1 - x) ** 3 };
function lerpPose(a: Pose, b: Pose, t: number, out: Pose) { for (const f of FIELDS) out[f] = a[f] + (b[f] - a[f]) * t; return out; }
const near = (p: Pose, ref: Pose): Pose => ({ ...p, tw: wrap(p.tw, ref.tw), daz: wrap(p.daz, ref.daz) });

export interface MeleeInput {
  dt: number;
  speed: number;          // m/s trên mặt đất
  ready?: boolean;        // ép thủ thế (góc nhìn thứ nhất)
  charge?: number;        // giây đã giữ chuột phải (tụ lực)
  frozen?: boolean;       // hitstop
  legs?: boolean;         // false khi cưỡi ngựa
  stowed?: boolean;       // đang lăn / bơi: đeo vũ khí sau lưng
}

/** Bài múa tụ lực theo thời gian giữ t (0 → 1,2 s): ~0,8 s múa, rồi chuyển sang thế tụ khí. */
function chargePose(type: number, t: number, p: Pose): Pose {
  const u = Math.min(1, t / 0.8), spin = TAU * (u * u + u), set = (o: Partial<Pose>) => Object.assign(p, o);   // quay nhanh dần, đúng 2 vòng
  const s = Math.sin(spin), c = Math.cos(spin);
  if (type === 0) { const m = e3(Math.max(0, Math.min(1, (t - 0.4) / 0.35))); set(IAI); set({ haz: -0.75 + m * 0.9, r: 0.33 + m * 0.17, y: 0.9 + m * 0.14, daz: -2.6 + m * 1.3, del: -0.25 + m * 0.3, tw: -0.75 + m * 0.5 }); }   // rút kiếm chậm
  else if (type === 1) set({ haz: 0.5 + s * 0.4, r: 0.3, y: 1.68, daz: spin, del: 0.15, tw: s * 0.5, cr: 0.5, st: 0.8, two: 0 });   // vần đao trên đầu
  else if (type === 2) set({ haz: 0.85, r: 0.45, y: 1.2, daz: 0.25 + s * 0.4, del: spin, tw: 0.4 + s * 0.3, cr: 0.45, st: 0.7 });   // cối xay gió bên hông
  else if (type === 3) { const f = Math.sin(spin * 3); set({ haz: f * 0.7, r: 0.45, y: 1.15 + Math.cos(spin * 3) * 0.2, daz: -f * 1.6, del: Math.cos(spin * 2) * 0.9, tw: f * 0.5, cr: 0.75, st: 0.9, ln: 0.25, two: 0 }); }   // loạn đao chữ X
  else if (type === 4) set({ haz: s * 0.6, r: 0.28, y: 1.72, daz: spin * 1.5, del: 0.05 + s * 0.2, tw: s * 0.4, cr: 0.35, st: 0.6 });   // múa thương chong chóng
  else set({ haz: 0.4 - u * 0.4, r: 0.4, y: 0.95 + u * 0.75, daz: 0.3, del: -0.9 + u * 2.4, tw: 0.5 - u * 0.5, cr: 0.9 - u * 0.4, ln: 0.25 - u * 0.5, st: 0.9, two: 1 });   // nâng đại kiếm lên trời
  const low = type && type !== 4 ? 1 - e3(Math.min(1, t / 0.45)) : 0;   // mở đầu: ngồi thấp thủ thế như khi rút kiếm
  if (low > 0) for (const k of Object.keys(IAI) as (keyof Pose)[]) p[k] += ((k === "daz" || k === "del" ? wrap(IAI[k]!, p[k]) : IAI[k]!) - p[k]) * low;
  const q = e3(Math.max(0, Math.min(1, (t - 0.8) / 0.25)));
  if (q > 0) {
    const end: Partial<Pose> = [
      { haz: 0.1, r: 0.34, y: 1.5, daz: 0, del: 1.55, tw: 0, cr: 0.4, ln: -0.1, two: 0 },          // kiếm chỉ thiên
      { haz: 1.5, r: 0.38, y: 1.3, daz: 2.6, del: 0.35, tw: 1.1, cr: 0.8, st: 1.1 },                // kéo đao ra sau vai
      { haz: 1.4, r: 0.45, y: 1.05, daz: 2.3, del: -0.25, tw: 1.2, cr: 0.85, ln: 0.3, st: 1 },      // hạ liềm sát đất
      { haz: 0.1, r: 0.35, y: 1.05, daz: -1.4, del: 0.1, tw: -0.4, cr: 1, ln: 0.5, st: 1.2 },       // thủ thế ám sát
      { haz: 0.9, r: 0.3, y: 1.12, daz: 0, del: 0.02, tw: 0.9, cr: 0.8, ln: 0.25, st: 1.3 },        // thu thương chờ đâm
      {},
    ][type];
    for (const k of Object.keys(end) as (keyof Pose)[]) p[k] += ((k === "daz" || k === "del" ? wrap(end[k]!, p[k]) : end[k]!) - p[k]) * q;
  }
  return p;
}

/* ───── Bộ điều khiển cho một người cầm ───── */
export class MeleeAnimator {
  readonly pose: Pose;
  private clip: Clip | null = null;
  private from: Pose;
  private t = 0; private readyT = 1.2; private readyW = 0; private walkW = 0; private runW = 0; private ph = 0; private time = 0;
  private base: Pose;
  private tipPrev = new THREE.Vector3(); private edge = new THREE.Vector3(0, 0, 1);
  /** mũi lưỡi đang đi nhanh → vẽ vệt */
  swinging = false;
  constructor(readonly type: number) {
    this.pose = { ...STANCE[type].idle }; this.from = { ...this.pose }; this.base = { ...this.pose };
  }
  play(k: number) {
    this.clip = meleeClip(this.type, k); this.t = 0; this.readyT = 5;
    Object.assign(this.from, this.pose, { tw: wrap(this.pose.tw, 0) }); this.from.daz = wrap(this.from.daz, 0);   // nối từ đúng tư thế hiện tại, không giật về thủ thế
  }
  get attacking() { return !!this.clip; }
  /** Chỉ tính tư thế (không đụng xương) — góc nhìn thứ nhất dùng trực tiếp. */
  step(i: MeleeInput): Pose {
    const S = STANCE[this.type], dt = i.dt, k = (rate: number) => Math.min(1, dt * rate);
    this.time += dt;
    if ((i.charge ?? 0) > 0) this.readyT = 5;
    this.readyT = Math.max(0, this.readyT - dt);
    this.readyW += ((i.ready || this.readyT > 0 ? 1 : 0) - this.readyW) * k(7);
    this.walkW += ((i.speed > 0.6 ? 1 : 0) - this.walkW) * k(9);
    this.runW += ((i.speed > 3.6 ? 1 : 0) - this.runW) * k(7);
    this.ph += Math.min(i.speed, 8) * dt * 2.3;
    const base = this.base, tmp = { ...S.idle };
    lerpPose(S.idle, near(S.ready, S.idle), this.readyW, base);
    // đang thủ thế mà di chuyển: giữ vũ khí ở thủ thế khi đi bộ, chạy thì mới kéo về dáng chạy
    lerpPose(base, near(S.walk, base), this.walkW * (1 - this.readyW), tmp);
    lerpPose(tmp, near(S.run, tmp), this.runW, base);
    const br = Math.sin(this.time * 2.1), bob = Math.sin(this.ph * 2);
    base.y += br * 0.008 * (1 - this.walkW) + bob * 0.02 * this.walkW;
    base.del += br * 0.015 * (1 - this.walkW) + bob * 0.05 * this.walkW;
    base.daz += Math.sin(this.ph) * 0.08 * this.walkW;

    const c = this.clip;
    if (c) {
      if (!i.frozen) this.t += dt / c.dur;
      if (this.t >= 1) {
        this.clip = null; this.pose.tw = wrap(this.pose.tw, base.tw); this.pose.daz = wrap(this.pose.daz, base.daz);
        Object.assign(this.pose, base);
      } else {
        // dựng chuỗi khoá: tư thế lúc bấm → các khoá của đòn → dáng hiện tại
        let prevT = 0, prev: Pose = this.from, built: Pose = { ...STANCE[this.type].ready, two: STANCE[this.type].ready.two };
        let done = false;
        for (const [t, ease, change] of c.keys) {
          built = { ...built, ...change };
          const next = built;
          if (this.t <= t) { lerpPose(prev, next, EASE[ease]((this.t - prevT) / Math.max(1e-4, t - prevT)), this.pose); done = true; break; }
          prevT = t; prev = next;
        }
        if (!done) lerpPose(prev, near(base, prev), e3((this.t - prevT) / Math.max(1e-4, 1 - prevT)), this.pose);
      }
    } else if ((i.charge ?? 0) > 0) {   // tụ lực: mỗi loại vũ khí một bài múa, đủ lực thì thủ thế chờ bung
      const t = i.charge!, dance = chargePose(this.type, t, { ...S.ready });
      lerpPose(base, near(dance, base), e3(Math.min(1, t / 0.18)), this.pose);
      this.pose.del = wrap(this.pose.del, 0);
      this.pose.y += Math.sin(this.time * 55) * 0.009 * Math.min(1, t / 1.2);
    } else Object.assign(this.pose, base);
    return this.pose;
  }

  /** Tư thế đầy đủ cho nhân vật ngôi thứ ba. Gọi SAU hoạt ảnh đi / bắn. `w` phải là con trực tiếp của `g`. */
  apply(g: THREE.Object3D, w: THREE.Object3D, i: MeleeInput) {
    const u = g.userData, p = this.step(i), grip = GRIPS[this.type];
    const armR = u.armR as THREE.Object3D, armL = u.armL as THREE.Object3D;
    undoBody(g);
    if (i.stowed) {   // lăn / bơi: đeo chéo sau lưng
      w.position.set(0.18, 0.85, -0.2); w.quaternion.setFromEuler(_eu.set(0, 0, 0.55)); this.swinging = false;
      const t2 = this.type === 3 ? w.getObjectByName("twin") : undefined;
      if (t2) placeTwin(w, t2, _G.set(-0.18, 0.85, -0.2), _A.set(0.52, 0.85, 0), _v.set(0, 0, 1), grip.main);   // song dao: đeo chéo chữ X
      return;
    }
    // trọng số phần thân dưới: đang ra đòn = đầy đủ, đang chạy thì để chân chạy
    const act = this.clip || (i.charge ?? 0) > 0 ? 1 : this.readyW;
    const legW = (i.legs === false ? 0 : act) * (1 - this.walkW * 0.8);
    const floor = g.position.y;
    applyBody(g, p, legW, !!this.clip?.spin, i.legs !== false);

    const G = weaponLocal(p, this.type, _G, _A);
    // mũi vũ khí không được cắm xuyên đất (tính cả lúc thân chồm / khuỵu)
    g.updateMatrix();
    for (let n = 0; n < 4; n++) {
      const low = _tip.copy(G).addScaledVector(_A, grip.tip).applyMatrix4(g.matrix).y - floor;
      if (low >= 0.07) break;
      _A.y += (0.07 - low) / grip.tip; _A.normalize();
    }
    // lưỡi (trục +x của mô hình) quay theo hướng đang vung; đứng yên thì hướng ra trước / xuống
    _tip.copy(G).addScaledVector(_A, grip.tip);
    _v.copy(_tip).sub(this.tipPrev); const speed = i.dt > 0 ? _v.length() / i.dt : 0; this.tipPrev.copy(_tip);
    this.swinging = !!this.clip && speed > 3.5 && !i.frozen;
    const edgeT = speed > 2.5 && this.clip ? _v : _v.set(0, -0.35, 1);
    edgeT.addScaledVector(_A, -edgeT.dot(_A));
    if (edgeT.lengthSq() < 1e-6) edgeT.set(1, 0, 0).addScaledVector(_A, -_A.x);
    this.edge.lerp(edgeT.normalize(), Math.min(1, i.dt * 18));
    orient(w, G, _A, this.edge, grip.main);

    // hai tay nắm cán
    placeHand(armR, SH.r, G, _A, 1);
    const twin = this.type === 3 ? w.getObjectByName("twin") : undefined;
    if (twin) {   // SONG DAO: tay trái cầm dao thứ hai, đối xứng gương với tay phải (chém thành chữ X)
      const G2 = _off.set(Math.min(-0.2, -G.x), G.y - 0.04, G.z), A2 = _free.set(-_A.x, _A.y, _A.z);
      clampReach(G2, SH.l, REACH_MAX);
      placeTwin(w, twin, G2, A2, _v.set(-this.edge.x, this.edge.y, this.edge.z), grip.main);
      placeHand(armL, SH.l, G2, A2, 1);
      return;
    }
    const offPt = _off.copy(G).addScaledVector(_A, grip.off);
    const tooFar = THREE.MathUtils.clamp((offPt.distanceTo(SH.l) - 0.68) / 0.1, 0, 1), two = p.two * (1 - tooFar);
    const free = _free.set(-0.4, 0.98 - this.walkW * 0.12, 0.2 + Math.sin(this.ph) * 0.26 * this.walkW - p.tw * 0.16);
    if (this.readyW < 0.5 && !this.clip) free.set(-0.4, 0.82, 0.04 + Math.sin(this.ph) * 0.3 * this.walkW);
    placeHand(armL, SH.l, free.lerp(offPt, two), _A, two);
  }
}

/* ───── hình học ───── */
const V = () => new THREE.Vector3();
const _G = V(), _A = V(), _tip = V(), _v = V(), _off = V(), _free = V(), _x = V(), _y = V(), _z = V(), _m = new THREE.Matrix4(), _eu = new THREE.Euler();
const REACH_MAX = 0.585;
const clampReach = (p: THREE.Vector3, sh: THREE.Vector3, max: number) => { _x.copy(p).sub(sh); const d = _x.length(); if (d > max) p.copy(sh).addScaledVector(_x, max / d); };

/** Điểm nắm + hướng lưỡi trong hệ thân, đã kéo về trong tầm tay và không xuyên ngực. */
export function weaponLocal(p: Pose, type: number, G: THREE.Vector3, A: THREE.Vector3) {
  const grip = GRIPS[type];
  G.set(Math.sin(p.haz) * p.r, p.y, Math.cos(p.haz) * p.r);
  A.set(Math.sin(p.daz) * Math.cos(p.del), Math.sin(p.del), Math.cos(p.daz) * Math.cos(p.del));
  clampReach(G, SH.r, REACH_MAX);
  if (p.two > 0) for (let n = 0; n < 4; n++) {   // kéo cả vũ khí lại để tay phụ với tới
    _y.copy(G).addScaledVector(A, grip.off).sub(SH.l); const d = _y.length();
    if (d > 0.59) G.addScaledVector(_y, -((d - 0.59) / d) * p.two);
    clampReach(G, SH.r, REACH_MAX);
  }
  if (G.y < 1.4 && Math.abs(G.x) < 0.24 && G.z < 0.23) G.z = 0.23;
  return G;
}
/** Đặt mô hình: trục +y = hướng lưỡi, +x = cạnh sắc, điểm `main` trên cán trùng G. */
function orient(w: THREE.Object3D, G: THREE.Vector3, A: THREE.Vector3, edge: THREE.Vector3, main: number) {
  _y.copy(A); _x.copy(edge).addScaledVector(_y, -edge.dot(_y));
  if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0).addScaledVector(_y, -_y.x);
  _x.normalize(); _z.crossVectors(_x, _y);
  w.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
  w.position.copy(G).addScaledVector(A, -main);
}
/** Đặt dao tay trái (con của `w`) theo điểm nắm + hướng lưỡi trong hệ THÂN. */
const _tw = new THREE.Object3D(), _inv = new THREE.Matrix4();
function placeTwin(w: THREE.Object3D, twin: THREE.Object3D, G: THREE.Vector3, A: THREE.Vector3, edge: THREE.Vector3, main: number) {
  orient(_tw, G, A, edge, main); _tw.updateMatrix(); w.updateMatrix();
  _inv.copy(w.matrix).invert().multiply(_tw.matrix).decompose(twin.position, twin.quaternion, twin.scale);
}
const _want = V(), _got = V(), _aim = V(), _fa = V(), _face = V();
/** IK: đưa ĐIỂM NẮM trong lòng bàn tay (không phải cổ tay) tới `at`, cổ tay thẳng theo cẳng tay, ngón quấn quanh trục `axis`. */
function placeHand(arm: THREE.Object3D, sh: THREE.Vector3, at: THREE.Vector3, axis: THREE.Vector3, k: number) {
  const u = arm.userData, el = u.elbow as THREE.Object3D | undefined, hand = u.hand as THREE.Object3D | undefined, root = u.lph?.root as THREE.Object3D | undefined;
  curlArm(arm, 0.7 + 1.3 * k, 0.4 + 0.6 * k);
  if (!el || !hand || !root) { reach(arm, sh, at); return; }
  _want.copy(at); _aim.copy(at);
  for (let n = 0; n < 4; n++) {
    reach(arm, sh, _aim);
    // hướng cẳng tay → chọn mặt ngón sao cho cổ tay ít phải vặn nhất
    _fa.set(0, -1, 0).applyQuaternion(el.quaternion).applyQuaternion(arm.quaternion);
    _fa.addScaledVector(axis, -_fa.dot(axis));
    if (_fa.lengthSq() < 0.02) _fa.set(0, 0, 1).addScaledVector(axis, -axis.z);
    _face.crossVectors(axis, _fa.normalize()).multiplyScalar(u.inw as number);
    u.gk = k; gripHand(arm, axis, _face, k, 1);
    if (k <= 0) return;
    arm.updateMatrix(); el.updateMatrix(); hand.updateMatrix(); root.updateMatrix();
    _got.set(0, 1.75, 0.6).applyMatrix4(root.matrix).applyMatrix4(hand.matrix).applyMatrix4(el.matrix).applyMatrix4(arm.matrix);
    if (n < 3) _aim.addScaledVector(_got.sub(_want), -k);
  }
}

/* ───── thân + chân ───── */
const HIP = 0.672, SEG = 0.336;   // độ cao hông · chiều dài đùi = cẳng
interface Applied { x: number; y: number; z: number; ry: number; rx: number; px: number; py: number; pz: number; qy: number; hy: number }
/** Gỡ phần thân đã cộng ở khung trước nếu chưa ai đặt lại (tránh cộng dồn). */
export function undoBody(g: THREE.Object3D) {
  const u = g.userData, a = u.mb as Applied | undefined; if (!a) return;
  if (g.position.x === a.px && g.position.y === a.py && g.position.z === a.pz) g.position.set(a.px - a.x, a.py - a.y, a.pz - a.z);
  if (g.rotation.y === a.qy) g.rotation.y -= a.ry;
  if (g.rotation.x === a.rx) g.rotation.x = 0;
  if (u.head) u.head.rotation.y -= a.hy;
  u.mb = undefined;
}
function applyBody(g: THREE.Object3D, p: Pose, legW: number, spin: boolean, grounded: boolean) {
  const u = g.userData, tw = p.tw;
  g.rotation.order = "YXZ";
  let drop = 0;
  if (legW > 0.001 && u.legL && u.legR) {
    const set = (leg: THREE.Object3D, a: number, k: number, z: number) => {
      leg.rotation.x += (a - leg.rotation.x) * legW; leg.rotation.z += (z - leg.rotation.z) * legW;
      const knee = leg.userData.knee as THREE.Object3D | undefined; if (knee) knee.rotation.x += (k - knee.rotation.x) * legW;
      return SEG * Math.cos(leg.rotation.x) + SEG * Math.cos(leg.rotation.x + (knee?.rotation.x ?? 0));
    };
    const lead = set(u.legL, -0.42 * p.st - 0.5 * p.cr, 0.12 * p.st + 0.95 * p.cr, -0.07);
    const rear = set(u.legR, 0.38 * p.st - 0.28 * p.cr, 0.08 * p.st + 0.75 * p.cr, 0.07);
    drop = Math.max(0, HIP - Math.max(lead, rear)) * legW;   // hạ thân đúng bằng phần chân gập → bàn chân vẫn chạm đất
  }
  const ln = p.ln * (grounded ? 1 : 0.4), bodyTw = grounded ? tw : tw * 0.5;
  const yaw = g.rotation.y + bodyTw, fx = Math.sin(yaw), fz = Math.cos(yaw);
  const fwd = (grounded ? p.fw : 0) - HIP * Math.sin(ln);
  const x = fx * fwd, y = HIP * (1 - Math.cos(ln)) - drop + p.hop, z = fz * fwd;
  g.position.x += x; g.position.y += y; g.position.z += z; g.rotation.y = yaw; g.rotation.x += ln;
  if (u.hip) { u.hip.rotation.x = -ln; if (!spin) u.hip.rotation.y -= Math.atan2(Math.sin(bodyTw), Math.cos(bodyTw)) * 0.6; }   // hông xoay ít hơn vai → thân có độ vặn
  const hy = spin ? 0 : -Math.atan2(Math.sin(bodyTw), Math.cos(bodyTw)) * 0.65;   // mắt vẫn nhìn mục tiêu
  if (u.head) u.head.rotation.y += hy;
  u.mb = { x, y, z, ry: bodyTw, rx: g.rotation.x, px: g.position.x, py: g.position.y, pz: g.position.z, qy: g.rotation.y, hy: u.head ? hy : 0 } satisfies Applied;
}
/** Trả thân + chân về bình thường khi cất vũ khí. */
export function resetMeleeBody(g: THREE.Object3D) {
  undoBody(g);
  const u = g.userData;
  if (u.hip) u.hip.rotation.x = 0;
  for (const l of [u.legL, u.legR]) if (l) l.rotation.z = 0;
}
