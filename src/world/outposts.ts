import { hash } from "./noise";

/**
 * ĐIỂM LÀM TASK + NHÀ TRẠI — dựng bằng khối voxel (cùng phong cách map.ts) nhưng có bố cục, chi tiết và màu sắc đàng hoàng:
 * mỗi trạm [E] là một "tiền đồn" nhỏ gồm nền bê tông + bàn console có khung màn hình + công trình theo chủ đề Zama/phong ấn
 * (radio = trạm thu phát · decode = bệ thờ ký hiệu · fire = trạm biến áp · water = bảng chốt niêm phong · supply = kho tiếp tế).
 * Module thuần hình học: không biết THREE / scene, chỉ gọi 4 hàm của OutpostApi nên dùng chung được cho map.ts, sanctuary.ts và bản chụp thử.
 * Quy ước: (x, z) là tâm trạm, MẶT TRƯỚC (người chơi đứng, màn hình `m`) quay về +z; y tính từ mặt đất (0 = nền).
 * Màn hình tương tác (`m` trong map.ts) nằm ở (x, 1.3, z+0.9) → không đặt gì chắn vùng z+0.9…z+2.2 (người chơi đứng ở đó, bán kính bấm E = 2 m).
 * Mọi thứ nằm trong ±3 m quanh tâm (mặt bằng đã san phẳng bán kính 4.5 m ở island.ts).
 */
export interface OutpostApi {
  box(x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number, jitter?: number): void;
  glow(x: number, y: number, z: number, size: number, color: number, speed?: number, phase?: number, min?: number): void;
  /** Hộp va chạm (không chắn tầm nhìn). */
  col(x: number, z: number, w: number, d: number): void;
  /** Vật cản đặc (chắn cả tầm nhìn). */
  solid(x: number, z: number, w: number, d: number): void;
}
export type StationKind = "radio" | "decode" | "fire" | "water" | "supply";

const C = {
  steel: 0x5c625a, steelD: 0x3f4640, dark: 0x2b2f2a, conc: 0x8a8d82, conc2: 0x6f736a, olive: 0x4f5f3d, oliveD: 0x3f4c31, sand: 0xc2b088,
  yel: 0xf2c200, blk: 0x1b1b1b, wood: 0x8a5a32, woodD: 0x5a3a1c, woodL: 0xa8764a, stone: 0xa8a291, stoneD: 0x8f8a7a, stoneL: 0xbab4a5,
  moss: 0x4f7d3a, red: 0xd2553a, white: 0xdfe3da, brass: 0xb08a3a, copper: 0xc98a4a,
};

/** Bộ vẽ theo toạ độ TƯƠNG ĐỐI so với tâm (x, z). L: hộp theo biên [x0,x1]×[y0,y1]×[z0,z1]. */
function kit(a: OutpostApi, x: number, z: number) {
  const L = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: number, j = 0.06) =>
    a.box(x + (x0 + x1) / 2, (y0 + y1) / 2, z + (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, c, j);
  const G = (dx: number, y: number, dz: number, s: number, c: number, sp = 0, ph = 0, mn = 0.35) => a.glow(x + dx, y, z + dz, s, c, sp, ph, mn);
  const K = (dx: number, dz: number, w: number, d: number) => a.col(x + dx, z + dz, w, d);
  return { L, G, K };
}
type Kit = ReturnType<typeof kit>;

/** Nền bê tông 2 tầng + cọc cảnh báo vàng đen ở 4 góc + dải dẫn sáng tới console. */
function plaza(k: Kit, accent: number, floor = C.conc) {
  const { L, G } = k;
  L(-3, 3, -0.45, 0.14, -3, 3, C.conc2, 0.04); L(-2.75, 2.75, 0.14, 0.2, -2.75, 2.75, floor, 0.04);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    L(sx * 2.85 - 0.15, sx * 2.85 + 0.15, 0.2, 0.62, sz * 2.85 - 0.15, sz * 2.85 + 0.15, C.blk, 0.02);
    L(sx * 2.85 - 0.16, sx * 2.85 + 0.16, 0.38, 0.5, sz * 2.85 - 0.16, sz * 2.85 + 0.16, C.yel, 0.02);
  }
  for (let i = 0; i < 4; i++) L(-0.55, 0.55, 0.2, 0.235, 1.35 + i * 0.35, 1.6 + i * 0.35, i % 2 ? C.blk : C.yel, 0.02);   // vạch hướng tới màn hình
  for (const s of [-1, 1]) G(s * 0.8, 0.26, 2.4, 0.11, accent, 3, s, 0.3);
}

/** Bàn console có khung bao quanh màn hình tương tác `m` (tâm (0, 1.3, 0.9), nghiêng ngửa ra sau 0.35 rad). */
function console_(k: Kit, accent: number) {
  const { L, G, K } = k;
  L(-1.25, 1.25, 0.2, 0.98, 0.05, 0.85, C.dark, 0.03);                      // thân bàn
  L(-1.35, 1.35, 0.98, 1.06, 0.0, 0.92, C.steel, 0.03);                     // mặt bàn
  L(-0.72, 0.72, 1.06, 1.76, 0.58, 0.68, C.dark, 0.02);                     // tấm lưng sau màn hình
  L(-0.8, 0.8, 1.72, 1.82, 0.62, 0.86, C.steelD, 0.02);                     // gờ trên
  L(-0.82, -0.7, 1.06, 1.76, 0.62, 0.86, C.steelD, 0.02); L(0.7, 0.82, 1.06, 1.76, 0.62, 0.86, C.steelD, 0.02);   // hai gờ bên
  for (let i = -3; i <= 3; i++) L(i * 0.3 - 0.07, i * 0.3 + 0.07, 1.06, 1.1, 0.74, 0.88, i % 2 ? C.dark : C.blk, 0.02);   // hàng phím
  for (let i = 0; i < 5; i++) G(-0.9 + i * 0.45, 0.62, 0.86, 0.07, i % 2 ? 0xffb02a : 0x6fff9a, 2 + i * 0.6, i, 0.25);   // đèn trạng thái ở mặt bàn
  for (const s of [-1, 1]) { L(s * 1.1 - 0.05, s * 1.1 + 0.05, 1.06, 1.66, 0.1, 0.2, C.steel, 0.02); G(s * 1.1, 1.72, 0.15, 0.14, accent, 2.2, s, 0.25); }   // cột đèn hiệu hai bên
  K(0, 0.4, 2.7, 1.1);
}

/* ═══════════════ 5 TRẠM ═══════════════ */

/** 📡 radio — trạm thu phát: hầm bê tông + cột ăng-ten giàn sơn đỏ trắng, đĩa thu, máy phát điện. */
function radio(a: OutpostApi, x: number, z: number) {
  const k = kit(a, x, z), { L, G, K } = k, ac = 0xffd24d;
  plaza(k, ac); console_(k, ac);
  L(-2.5, 0.6, 0.2, 2.2, -3.0, -1.5, C.conc, 0.05); L(-2.7, 0.8, 2.2, 2.45, -3.2, -1.3, C.steel, 0.04);    // hầm + mái
  L(-2.5, 0.6, 0.95, 1.1, -1.52, -1.48, C.yel, 0.02);                                                      // vạch vàng
  L(-1.4, -0.5, 0.2, 1.65, -1.52, -1.46, C.dark, 0.02); G(-0.95, 1.9, -1.45, 0.16, 0x6fff9a, 2, 0, 0.5);    // cửa + đèn
  for (let i = 0; i < 3; i++) L(-2.3 + i * 0.28, -2.15 + i * 0.28, 1.25, 1.9, -1.52, -1.48, C.steelD, 0.02);   // khe thông gió
  K(-0.95, -2.25, 3.2, 1.6);
  // cột ăng-ten: 6 đốt thu nhỏ dần, sơn đỏ/trắng
  for (let s = 0; s < 6; s++) {
    const w = 0.6 - s * 0.06, y0 = 0.2 + s * 1.45, y1 = y0 + 1.45, c = s % 2 ? C.red : C.white;
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) L(1.6 + sx * w - 0.06, 1.6 + sx * w + 0.06, y0, y1, -2.4 + sz * w - 0.06, -2.4 + sz * w + 0.06, c, 0.03);
    L(1.6 - w, 1.6 + w, y0 + 0.7, y0 + 0.78, -2.4 - w, -2.4 + w, C.steel, 0.03);
    G(1.6, y0 + 0.74, -2.4 + w + 0.06, 0.1, 0x7fe8ff, 2.5 + s * 0.4, s, 0.15);
  }
  L(0.7, 2.5, 8.7, 8.8, -2.45, -2.35, C.steel, 0.03); L(0.95, 2.25, 8.2, 8.28, -2.45, -2.35, C.steel, 0.03); L(1.55, 1.65, 8.9, 10.2, -2.45, -2.35, C.white, 0.02);
  L(1.0, 2.2, 0.2, 0.5, -2.8, -2.0, C.conc, 0.04);
  G(1.6, 10.3, -2.4, 0.3, 0xff3b30, 4, 0, 0.1);
  K(1.6, -2.4, 1.3, 1.3);
  // đĩa thu sóng quay mặt ra phía trước
  L(-3.0, -2.9, 0.2, 0.95, 0.4, 0.5, C.steel, 0.02);
  L(-3.05, -2.75, 0.2, 1.0, -0.35, -0.05, C.steelD, 0.03);                                                 // trụ đế
  L(-3.45, -2.35, 1.0, 1.1, -0.45, 0.05, C.steel, 0.03);
  L(-3.5, -2.3, 1.1, 2.3, -0.12, 0.04, C.white, 0.03); L(-3.3, -2.5, 1.3, 2.1, 0.04, 0.12, 0xc2c7bd, 0.03);   // lòng đĩa 2 lớp
  L(-3.56, -2.24, 2.22, 2.34, -0.12, 0.3, C.white, 0.03); L(-3.56, -2.24, 1.06, 1.18, -0.12, 0.3, C.white, 0.03);
  L(-3.56, -3.44, 1.1, 2.3, -0.12, 0.3, C.white, 0.03); L(-2.36, -2.24, 1.1, 2.3, -0.12, 0.3, C.white, 0.03);   // viền đĩa
  L(-2.93, -2.87, 1.64, 1.76, 0.1, 0.95, C.steel, 0.02); L(-3.0, -2.8, 1.6, 1.8, 0.95, 1.1, C.dark, 0.02);    // cần + đầu thu
  G(-2.9, 1.7, 1.15, 0.12, 0x7fe8ff, 3, 1, 0.2);
  // máy phát điện + thùng nhiên liệu + bao cát
  L(1.7, 2.7, 0.2, 1.0, -0.2, 0.55, C.olive, 0.04); L(1.7, 2.7, 1.0, 1.06, -0.2, 0.55, C.oliveD, 0.03); L(2.4, 2.5, 1.06, 1.7, 0.3, 0.4, C.steelD, 0.02);
  L(1.8, 2.1, 0.5, 0.8, 0.55, 0.58, C.blk, 0.02); G(2.5, 0.72, 0.58, 0.09, 0x6fff9a, 3, 2, 0.3);
  L(2.2, 2.8, 0.2, 1.0, -1.1, -0.5, C.red, 0.04); L(2.2, 2.8, 0.55, 0.65, -1.1, -0.5, C.blk, 0.03);
  K(2.2, 0.15, 1.2, 0.9); K(2.5, -0.8, 0.8, 0.7);
  for (let r = 0; r < 2; r++) for (let i = 0; i < 3; i++) L(-2.9 + i * 0.55 + r * 0.25, -2.4 + i * 0.55 + r * 0.25, 0.2 + r * 0.3, 0.5 + r * 0.3, 1.45, 1.9, C.sand, 0.09);
  K(-2.4, 1.7, 1.8, 0.6);
  L(0.9, 2.1, 0.2, 0.25, 0.55, 0.65, C.blk, 0.02); L(1.6, 1.7, 0.2, 0.25, -0.3, 0.55, C.blk, 0.02);         // dây cáp nối máy phát → bàn
}

/** 🔐 decode — bệ thờ ký hiệu: bậc đá, bia khắc ký hiệu phát sáng, hai cột trụ có lư lửa, vòng rune dưới sàn. */
function decode(a: OutpostApi, x: number, z: number) {
  const k = kit(a, x, z), { L, G, K } = k, ac = 0x4dd8ff;
  plaza(k, ac, C.stone); console_(k, ac);
  L(-2.5, 2.5, 0.2, 0.45, -2.6, -0.7, C.stone, 0.06); L(-2.0, 2.0, 0.45, 0.7, -2.6, -1.1, C.stoneL, 0.06); L(-1.5, 1.5, 0.7, 0.95, -2.6, -1.5, C.stone, 0.06);   // 3 bậc
  L(-1.7, 1.7, 0.95, 4.1, -2.95, -2.5, C.stoneD, 0.06);                                                          // bia chính
  L(-1.3, 1.3, 4.1, 4.5, -2.95, -2.5, C.stone, 0.06); L(-0.8, 0.8, 4.5, 4.8, -2.95, -2.5, C.stoneL, 0.06);         // đỉnh bậc thang
  L(-2.0, 2.0, 0.95, 1.2, -3.0, -2.45, C.stone, 0.05);
  for (let r = 0; r < 5; r++) for (let c = -2; c <= 2; c++) if ((r + c + 4) % 2 === 0 || (r === 2 && c === 0)) {
    const big = r === 2 && c === 0;
    G(c * 0.55, 2.0 + r * 0.45, -2.46, big ? 0.28 : 0.13, big ? 0xffffff : ac, 2 + (r + c + 5) * 0.35, r * 1.3 + c, 0.25);
    L(c * 0.55 - 0.18, c * 0.55 + 0.18, 2.0 + r * 0.45 - 0.17, 2.0 + r * 0.45 + 0.17, -2.5, -2.47, 0x6f6a5a, 0.04);   // ô khắc lõm quanh ký hiệu
  }
  for (const s of [-1, 1]) {                                                                                        // cột trụ + đầu cột
    L(s * 2.5 - 0.45, s * 2.5 + 0.45, 0.2, 0.55, -1.65, -0.75, C.stoneL, 0.05);
    L(s * 2.5 - 0.3, s * 2.5 + 0.3, 0.55, 3.5, -1.5, -0.9, C.stone, 0.05);
    L(s * 2.5 - 0.42, s * 2.5 + 0.42, 3.5, 3.8, -1.62, -0.78, C.stoneL, 0.05);
    for (let i = 0; i < 3; i++) L(s * 2.5 - 0.31, s * 2.5 + 0.31, 1.0 + i * 0.9, 1.1 + i * 0.9, -1.51, -0.89, 0x6f6a5a, 0.03);   // vân khắc
    L(s * 2.5 - 0.18, s * 2.5 + 0.18, 2.0, 2.9, -0.92, -0.88, C.moss, 0.1);                                           // rêu
    K(s * 2.5, -1.2, 1.0, 1.0);
    L(s * 1.75 - 0.3, s * 1.75 + 0.3, 0.2, 0.75, 0.0, 0.5, C.stoneD, 0.05); L(s * 1.75 - 0.4, s * 1.75 + 0.4, 0.75, 0.9, -0.1, 0.6, C.dark, 0.03);   // lư than
    G(s * 1.75, 1.0, 0.25, 0.3, 0xff7a1a, 7 + s, s, 0.4); G(s * 1.75 + 0.05, 1.22, 0.22, 0.16, 0xffc34d, 11, s + 2, 0.3);
    K(s * 1.75, 0.25, 0.9, 0.7);
  }
  L(-2.95, 2.95, 3.8, 4.15, -1.62, -0.78, C.stoneD, 0.05);                                                          // xà ngang nối hai cột
  L(-2.0, 2.0, 4.15, 4.35, -1.55, -0.85, C.stone, 0.05);
  G(0, 3.97, -0.78, 0.2, ac, 2.4, 0, 0.3);
  for (let i = 0; i < 16; i++) { const t = (i / 16) * Math.PI * 2; G(Math.cos(t) * 2.55, 0.26, 0.3 + Math.sin(t) * 2.3, 0.1, ac, 3 + (i % 4) * 0.5, i * 0.4, 0.25); }   // vòng rune
  for (const [dx, dz, s] of [[-2.7, 1.4, 0.5], [2.8, 1.0, 0.4], [-2.6, -2.9, 0.6], [2.6, -2.6, 0.5]]) L(dx - s / 2, dx + s / 2, 0.2, 0.2 + s * 0.7, dz - s / 2, dz + s / 2, C.moss, 0.12);   // cụm rêu cỏ
}

/** ⚡ fire — trạm biến áp: tháp cách điện + vòng đồng, 2 máy biến áp, hàng rào, biển cảnh báo, cột thu lôi. */
function fire(a: OutpostApi, x: number, z: number) {
  const k = kit(a, x, z), { L, G, K } = k, ac = 0x7fd8ff;
  plaza(k, ac, C.conc2); console_(k, ac);
  L(-1.1, 1.1, 0.2, 0.8, -2.8, -1.2, C.conc, 0.04); L(-0.28, 0.28, 0.8, 4.4, -2.28, -1.72, C.steelD, 0.03);
  for (let i = 0; i < 8; i++) L(-0.55, 0.55, 1.0 + i * 0.42, 1.14 + i * 0.42, -2.55, -1.45, i % 2 ? 0xb8bcb4 : 0x8d9388, 0.04);
  L(-0.85, 0.85, 4.4, 4.7, -2.85, -1.15, C.copper, 0.03); L(-0.5, 0.5, 4.7, 4.85, -2.5, -1.5, 0xe0a060, 0.03); L(-0.06, 0.06, 4.85, 6.2, -2.06, -1.94, C.steel, 0.02);
  G(0, 6.3, -2, 0.2, 0xffffff, 13, 0, 0.35); G(0, 6.3, -2, 0.36, ac, 11, 1, 0.2);
  for (let i = 0; i < 5; i++) { const t = i * 1.3; G(Math.cos(t) * 0.55, 4.75 + (i % 2) * 0.3, -2 + Math.sin(t) * 0.55, 0.12, 0xbff4ff, 14 + i, i * 1.7, 0.05); }
  K(0, -2, 2.2, 1.6);
  for (const s of [-1, 1]) {                                                                                       // 2 máy biến áp
    const cx = s * 2.05;
    L(cx - 0.7, cx + 0.7, 0.2, 1.7, -2.4, -1.0, 0x56604f, 0.05); L(cx - 0.78, cx + 0.78, 1.7, 1.82, -2.48, -0.92, C.steelD, 0.03);
    for (let i = 0; i < 6; i++) L(cx - 0.58 + i * 0.23, cx - 0.46 + i * 0.23, 0.3, 1.6, -1.0, -0.88, 0x3f4a3a, 0.04);   // lá tản nhiệt
    for (let i = -1; i <= 1; i++) { L(cx + i * 0.4 - 0.07, cx + i * 0.4 + 0.07, 1.82, 2.4, -1.85, -1.7, 0x8a5a3a, 0.04); L(cx + i * 0.4 - 0.11, cx + i * 0.4 + 0.11, 2.4, 2.5, -1.89, -1.66, 0x6a3f24, 0.04); }
    L(cx - 0.3, cx + 0.3, 1.0, 1.4, -0.88, -0.84, C.yel, 0.02); L(cx - 0.05, cx + 0.05, 1.05, 1.35, -0.86, -0.82, C.blk, 0.02);
    G(cx, 1.6, -0.86, 0.1, s > 0 ? 0xff3b30 : 0x6fff9a, 3, s, 0.2);
    K(cx, -1.7, 1.5, 1.5);
  }
  L(-2.9, 2.9, 0.2, 0.5, -0.55, -0.35, C.blk, 0.02); L(-0.1, 0.1, 0.2, 0.3, -1.2, -0.45, C.blk, 0.02);              // máng cáp dưới sàn
  for (let i = -2; i <= 2; i++) { L(i * 1.45 - 0.07, i * 1.45 + 0.07, 0.2, 1.7, -3.0, -2.86, C.steel, 0.03); }
  L(-2.95, 2.95, 1.45, 1.52, -3.0, -2.9, C.steel, 0.03); L(-2.95, 2.95, 0.8, 0.87, -3.0, -2.9, C.steel, 0.03);        // hàng rào sau
  for (const s of [-1, 1]) { for (const pz of [-3.0, -1.8, -0.6, 0.2]) L(s * 2.9 - 0.07, s * 2.9 + 0.07, 0.2, 1.7, pz - 0.07, pz + 0.07, C.steel, 0.03); for (const ry of [0.85, 1.5]) L(s * 2.9 - 0.04, s * 2.9 + 0.04, ry, ry + 0.07, -3.0, 0.2, C.steel, 0.03); }
  K(0, -3.0, 6, 0.3); K(-2.95, -1.4, 0.3, 3.2); K(2.95, -1.4, 0.3, 3.2);
  L(2.45, 2.55, 0.2, 1.5, 1.2, 1.3, C.steel, 0.02); L(2.0, 2.95, 1.1, 1.8, 1.17, 1.23, C.yel, 0.02); L(2.38, 2.58, 1.18, 1.72, 1.23, 1.26, C.blk, 0.02);   // biển nguy hiểm điện
  K(2.5, 1.25, 1.0, 0.3);
  L(-2.6, -2.5, 0.2, 5.6, -2.8, -2.7, C.steel, 0.02); G(-2.55, 5.7, -2.75, 0.16, 0xffffff, 6, 3, 0.3);             // cột thu lôi
}

/** 🔩 water — bảng chốt niêm phong: tấm giáp thép đóng 5 bu-lông đồng, đèn báo từng chốt, ống dẫn, van, đồng hồ áp suất. */
function water(a: OutpostApi, x: number, z: number) {
  const k = kit(a, x, z), { L, G, K } = k, ac = 0x6fe08a;
  plaza(k, ac, C.conc); console_(k, ac);
  L(-2.8, 2.8, 0.2, 3.7, -3.0, -2.55, C.steelD, 0.04);                                                            // tấm giáp
  for (let r = 0; r < 2; r++) for (let i = 0; i <= 11; i++) L(-2.6 + i * 0.47 - 0.05, -2.6 + i * 0.47 + 0.05, (r ? 0.5 : 3.4) - 0.05, (r ? 0.5 : 3.4) + 0.05, -2.53, -2.49, 0x8d9388, 0.03);   // đinh tán
  for (const s of [-1, 1]) { L(s * 2.8 - 0.25, s * 2.8 + 0.25, 0.2, 4.0, -3.05, -2.2, C.steel, 0.04); for (let i = 0; i < 4; i++) L(s * 2.8 - 0.26, s * 2.8 + 0.26, 0.5 + i * 1.0, 0.8 + i * 1.0, -3.06, -2.19, i % 2 ? C.blk : C.yel, 0.03); K(s * 2.8, -2.6, 0.6, 0.9); }
  L(-3.05, 3.05, 3.7, 4.05, -3.05, -2.2, C.steel, 0.04);
  for (let i = 0; i < 5; i++) {
    const bx = -2.0 + i * 1.0;
    L(bx - 0.4, bx + 0.4, 2.2, 3.0, -2.55, -2.45, 0x6e7468, 0.03);                                               // đệm
    L(bx - 0.3, bx + 0.3, 2.3, 2.9, -2.45, -2.2, C.brass, 0.05); L(bx - 0.14, bx + 0.14, 2.43, 2.77, -2.2, -2.15, 0x8a6a2a, 0.04);   // đầu bu-lông lục giác
    L(bx - 0.17, bx + 0.17, 1.55, 1.95, -2.55, -2.42, C.dark, 0.02); G(bx, 1.75, -2.4, 0.14, i % 2 ? 0xffb02a : ac, 3 + i * 0.5, i, 0.2);   // đèn báo từng chốt
  }
  L(-2.7, 2.7, 0.5, 0.85, -2.5, -2.15, 0x4b7fa0, 0.04); for (let i = 0; i <= 4; i++) L(-2.4 + i * 1.2 - 0.12, -2.4 + i * 1.2 + 0.12, 0.45, 0.9, -2.55, -2.1, 0x3a3f55, 0.03);   // ống ngang + mặt bích
  L(-3.0, -2.75, 0.2, 0.9, -2.35, -2.1, 0x4b7fa0, 0.04);
  L(-2.1, -1.5, 1.05, 1.15, -2.3, -2.05, C.red, 0.03); L(-1.95, -1.65, 1.0, 1.2, -2.3, -2.05, C.red, 0.03); L(-1.82, -1.78, 0.85, 1.05, -2.2, -2.15, C.steel, 0.02);   // van vô lăng
  L(1.5, 2.1, 1.0, 1.6, -2.5, -2.44, C.white, 0.02); L(1.78, 1.82, 1.1, 1.5, -2.44, -2.4, C.red, 0.02); G(1.8, 1.3, -2.4, 0.06, 0xff3b30, 0, 0, 1);       // đồng hồ áp suất
  L(1.7, 2.7, 0.2, 1.7, -1.5, -0.3, 0x4a8fd2, 0.04); for (const y of [0.55, 1.0, 1.45]) L(1.64, 2.76, y - 0.05, y + 0.05, -1.56, -0.24, C.steelD, 0.03);    // bồn nước + đai
  L(1.7, 2.7, 1.7, 1.8, -1.5, -0.3, C.steel, 0.03); L(2.1, 2.3, 1.8, 2.3, -0.95, -0.85, C.steel, 0.03);
  K(2.2, -0.9, 1.3, 1.4);
  L(-2.6, -1.2, 0.2, 0.22, -0.6, 0.2, 0x3a7ad2, 0.05);                                                               // vũng nước nhỏ
  L(-2.8, -2.2, 0.2, 0.75, -1.2, -0.6, C.woodD, 0.05); L(-2.75, -2.25, 0.75, 0.85, -1.15, -0.65, C.wood, 0.05); K(-2.5, -0.9, 0.8, 0.8);   // thùng gỗ dụng cụ
}

/** 🧰 supply — kho tiếp tế: mái tôn dựng trên 4 cột, kệ hòm, tủ kỹ thuật cửa mở có đèn LED, bạt phủ, can xăng, đèn treo. */
function supply(a: OutpostApi, x: number, z: number) {
  const k = kit(a, x, z), { L, G, K } = k, ac = 0xffb02a;
  plaza(k, ac, C.sand); console_(k, ac);
  for (const [px, pz] of [[-2.8, -3.0], [2.8, -3.0], [-2.8, -0.9], [2.8, -0.9]]) { L(px - 0.14, px + 0.14, 0.2, 3.1, pz - 0.14, pz + 0.14, C.woodD, 0.05); K(px, pz, 0.4, 0.4); }
  L(-3.0, 3.0, 3.0, 3.2, -3.25, -0.65, 0x66764f, 0.04); L(-3.1, 3.1, 3.2, 3.4, -2.9, -0.95, 0x77885c, 0.04); L(-3.2, 3.2, 3.4, 3.58, -2.5, -1.35, 0x66764f, 0.04); L(-3.25, 3.25, 3.58, 3.72, -2.1, -1.75, 0x77885c, 0.04);
  for (let i = -5; i <= 5; i++) L(i * 0.55 - 0.03, i * 0.55 + 0.03, 3.2, 3.24, -2.9, -0.95, C.steelD, 0.03);   // gân tôn
  L(-2.8, 2.8, 0.2, 2.95, -3.1, -3.0, 0x6b5a3a, 0.06); for (let i = 0; i < 6; i++) L(-2.8, 2.8, 0.45 + i * 0.5, 0.5 + i * 0.5, -3.0, -2.97, 0x4a3c26, 0.04);   // vách ván sau
  // tủ kỹ thuật cửa mở
  L(-0.95, 0.95, 0.2, 2.45, -2.9, -2.3, C.olive, 0.04); L(-0.85, 0.85, 0.3, 2.35, -2.32, -2.28, C.dark, 0.02);
  L(0.95, 1.05, 0.25, 2.4, -2.3, -1.65, C.oliveD, 0.03); L(0.96, 1.04, 1.2, 1.5, -2.25, -2.0, C.yel, 0.02);
  for (let r = 0; r < 4; r++) for (let c = -2; c <= 2; c++) G(c * 0.3, 0.75 + r * 0.38, -2.31, 0.07, (r + c) % 3 === 0 ? 0xff9a3a : (r + c) % 3 === 1 ? 0x6fff9a : 0x7fe8ff, 2 + ((r * 5 + c) % 5) * 0.7, r + c, 0.2);
  K(0, -2.6, 2.1, 0.8);
  // kệ hòm bên trái
  L(-2.7, -1.2, 0.2, 0.28, -3.0, -1.5, C.woodD, 0.04);
  for (const sy of [0.75, 1.45, 2.15]) L(-2.7, -1.2, sy, sy + 0.08, -3.0, -1.6, C.wood, 0.05);
  for (const px of [-2.65, -1.25]) L(px - 0.05, px + 0.05, 0.2, 2.6, -3.0, -2.9, C.woodD, 0.04);
  for (const [sy, cs] of [[0.28, [0xb5833f, 0x4f5f3d, 0xa5733a]], [0.83, [0x3f4c31, 0xb5833f]], [1.53, [0xa5733a, 0x4f5f3d, 0xc59350]]] as [number, number[]][])
    cs.forEach((c, i) => L(-2.65 + i * 0.5, -2.2 + i * 0.5, sy, sy + 0.55, -2.9, -2.2, c, 0.07));
  L(-2.6, -2.2, 0.28, 0.5, -2.1, -1.7, C.red, 0.06); L(-2.15, -1.75, 0.28, 0.5, -2.05, -1.65, C.red, 0.06);        // can xăng
  K(-1.95, -2.35, 1.7, 1.4);
  // bạt phủ hàng bên phải + hòm đạn
  L(1.5, 2.7, 0.2, 1.1, -2.9, -1.7, 0x55603f, 0.06); L(1.7, 2.5, 1.1, 1.35, -2.8, -1.8, 0x4a5538, 0.06);
  for (const px of [1.9, 2.3]) L(px - 0.03, px + 0.03, 0.2, 1.36, -2.92, -1.68, C.blk, 0.02);
  L(1.6, 2.4, 0.2, 0.65, -1.6, -1.0, C.oliveD, 0.05); L(1.7, 2.3, 0.65, 0.95, -1.55, -1.1, C.olive, 0.05); L(1.75, 2.25, 0.4, 0.5, -1.01, -0.99, C.yel, 0.02);
  K(2.1, -2.0, 1.4, 1.5); K(2.0, -1.3, 1.0, 0.7);
  L(-0.04, 0.04, 2.7, 3.0, -1.5, -1.42, C.woodD, 0.02); L(-0.16, 0.16, 2.35, 2.7, -1.58, -1.34, C.dark, 0.03); G(0, 2.52, -1.46, 0.28, 0xffc060, 2.4, 1, 0.5);   // đèn treo
  L(-1.2, 1.2, 0.2, 0.34, -1.4, -0.9, C.woodD, 0.04);                                                                  // pallet
}

export function buildStation(a: OutpostApi, type: StationKind, x: number, z: number) {
  ({ radio, decode, fire, water, supply })[type](a, x, z);
}

/* ═══════════════ NHÀ TRẠI (nhà tranh cũ) ═══════════════ */
/**
 * Nhà gỗ trại: móng đá, tường ván 2 tông, cột góc, cửa sổ có chớp, cửa chính + bậc thềm, hiên nhỏ, mái hai dốc có hiên đua và gờ nóc, ống khói, đèn lồng.
 * Cửa quay về +z. Chiếm đúng 3.7 × 3.7 m như nhà cũ (vật cản `solid(x, z, 3.7, 3.7)` do bên gọi khai báo).
 * `ruin` = true: bản đổ nát cho làng bỏ hoang (mái thủng, tường thấp 1 bên, rêu, không đèn).
 */
export function buildCabin(a: OutpostApi, x: number, z: number, opt: { ruin?: boolean; seed?: number } = {}) {
  const { L, G } = kit(a, x, z), ruin = !!opt.ruin, sd = opt.seed ?? 0, R = (k: number) => hash(x * 1.3 + k, z * 0.7 + sd, 211);
  L(-1.95, 1.95, -0.35, 0.34, -1.95, 1.95, ruin ? 0x77746f : C.conc2, 0.06); L(-1.9, 1.9, 0.34, 0.4, -1.9, 1.9, C.woodD, 0.05);   // móng đá + sàn
  const wall = ruin ? [0xb89852, 0xa88848] : [0xc9a55f, 0xb8934e];
  for (let i = 0; i < 6; i++) {                                                                                                // tường ván ngang xen kẽ 2 tông
    const y0 = 0.4 + i * 0.36, y1 = y0 + 0.36, c = wall[i % 2], skipE = ruin && i > 3, skipW = ruin && i > 1 && R(i) > 0.4;
    L(-1.7, 1.7, y0, y1, -1.7, -1.55, c, 0.05);                                                                                // sau
    if (!skipW) L(-1.7, -1.55, y0, y1, -1.55, 1.55, c, 0.05);                                                                 // trái
    if (!skipE) L(1.55, 1.7, y0, y1, -1.55, 1.55, c, 0.05);                                                                   // phải
    if (!(ruin && i > 3)) { L(-1.7, -0.55, y0, y1, 1.55, 1.7, c, 0.05); L(0.55, 1.7, y0, y1, 1.55, 1.7, c, 0.05); }            // trước, chừa cửa
  }
  L(-0.55, 0.55, 1.65, 2.6, 1.55, 1.7, wall[0], 0.05);                                                                          // phần trên khung cửa
  for (const [dx, dz] of [[-1.72, -1.72], [1.72, -1.72], [-1.72, 1.72], [1.72, 1.72]]) L(dx - 0.14, dx + 0.14, 0.34, ruin && R(dx + dz) > 0.5 ? 2.0 : 2.6, dz - 0.14, dz + 0.14, C.woodD, 0.04);   // cột góc
  L(-0.58, -0.45, 0.4, 1.7, 1.52, 1.74, C.woodD, 0.03); L(0.45, 0.58, 0.4, 1.7, 1.52, 1.74, C.woodD, 0.03); L(-0.58, 0.58, 1.7, 1.82, 1.52, 1.74, C.woodD, 0.03);   // khung cửa
  L(-0.45, 0.45, 0.4, 1.7, 1.56, 1.6, ruin ? 0x4a3a28 : 0x3a2616, 0.04);                                                       // cánh cửa
  if (!ruin) { L(0.25, 0.32, 0.95, 1.05, 1.6, 1.68, C.brass, 0.02); L(-0.7, 0.7, 0.2, 0.4, 1.85, 2.35, C.conc2, 0.05); L(-0.6, 0.6, 0.0, 0.2, 2.3, 2.6, C.conc2, 0.05); }   // tay nắm + 2 bậc thềm
  const win = (cx: number, onFront: boolean) => {
    if (onFront) {
      L(cx - 0.4, cx + 0.4, 1.0, 1.7, 1.52, 1.58, C.woodD, 0.03);
      if (!ruin) { L(cx - 0.32, cx + 0.32, 1.08, 1.62, 1.58, 1.61, 0x2a3a46, 0.02); G(cx, 1.35, 1.64, 0.5, 0xffd88a, 0, 0, 1); }
      L(cx - 0.42, cx - 0.3, 1.0, 1.7, 1.6, 1.64, C.wood, 0.04); L(cx + 0.3, cx + 0.42, 1.0, 1.7, 1.6, 1.64, C.wood, 0.04);   // chớp cửa
    } else {
      L(1.5, 1.58, 1.0, 1.7, cx - 0.4, cx + 0.4, C.woodD, 0.03);
      if (!ruin) { L(1.57, 1.61, 1.08, 1.62, cx - 0.32, cx + 0.32, 0x2a3a46, 0.02); G(1.65, 1.35, cx, 0.5, 0xffd88a, 0, 0, 1); }
    }
  };
  win(-1.15, true); win(1.15, true); if (!ruin) win(0, false);
  // mái hai dốc (nóc chạy dọc x), hiên đua ra 0.4 m
  const roofCols = ruin ? [0xa4814a, 0x8f6c3c] : [0x7a4a2a, 0x6a3f24];
  for (let k = 0; k < 5; k++) {
    const d = 2.35 - k * 0.5, y0 = 2.6 + k * 0.4;
    for (const s of [-1, 1]) {
      if (ruin && (k > 1 || (k === 1 && R(k * 3 + s) > 0.45) || (k === 0 && s === -1 && R(40) > 0.5))) continue;   // nhà đổ: chỉ còn 1–2 dải mái dưới cùng (không để mảnh mái lơ lửng)
      L(-2.3, 2.3, y0, y0 + 0.4, s > 0 ? d - 0.5 : -d, s > 0 ? d : -d + 0.5, roofCols[(k + (s > 0 ? 1 : 0)) % 2], 0.06);
    }
  }
  if (ruin) for (let k = 0; k < 2; k++) L(-1.65, -1.45, 2.6 + k * 0.4, 3.0 + k * 0.4, -(1.85 - k * 0.5), 1.85 - k * 0.5, wall[k % 2], 0.05);
  if (!ruin) {
    L(-2.4, 2.4, 4.55, 4.7, -0.3, 0.3, 0x4a2c18, 0.04);                                                                          // gờ nóc
    for (let k = 0; k < 4; k++) for (const sx of [-1, 1]) L(sx * 1.55 - 0.1, sx * 1.55 + 0.1, 2.6 + k * 0.4, 3.0 + k * 0.4, -(1.85 - k * 0.5), 1.85 - k * 0.5, wall[(k + 1) % 2], 0.05);   // đầu hồi 2 bên lấp kín dưới mái
    L(1.05, 1.55, 4.0, 5.2, -1.0, -0.5, 0x77746f, 0.06); L(0.98, 1.62, 5.2, 5.35, -1.07, -0.43, 0x5a5854, 0.05);                  // ống khói
    L(-1.9, 1.9, 2.55, 2.62, 1.6, 2.7, 0x6a3f24, 0.05); for (const s of [-1, 1]) L(s * 1.75 - 0.07, s * 1.75 + 0.07, 0.34, 2.55, 2.5, 2.64, C.woodD, 0.04);   // mái hiên + cột hiên
    L(1.2, 1.28, 2.1, 2.45, 1.95, 2.03, C.dark, 0.02); G(1.24, 1.85, 2.0, 0.26, 0xffc060, 2.4, 1, 0.5); L(1.2, 1.28, 2.48, 2.52, 1.95, 2.03, C.dark, 0.02);   // đèn lồng
    L(-1.9, -1.2, 0.34, 0.9, 1.9, 2.4, C.woodD, 0.06); L(-1.85, -1.25, 0.9, 1.0, 1.95, 2.35, C.wood, 0.05);                       // hòm gỗ dưới hiên
  } else {
    for (let i = 0; i < 5; i++) { const px = x + (R(i + 9) - 0.5) * 3.2, pz = z + (R(i + 19) - 0.5) * 2.8; a.box(px, 0.5 + (i % 3) * 0.2, pz, 1.0 + R(i) * 0.6, 0.25, 0.7, roofCols[i % 2], 0.09); }   // mảnh mái rơi
    L(-1.9, -1.4, 0.4, 1.0, 0.8, 1.4, C.moss, 0.1); L(1.2, 1.9, 0.4, 0.9, -1.0, -0.4, C.moss, 0.1);
  }
}
