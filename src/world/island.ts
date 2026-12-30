/**
 * Địa hình đảo (v28 — đảo rộng gấp 3 diện tích + khu thánh địa Đông-Nam): bản đồ độ cao dạng khối (voxel) — đồi lượn sóng, vách đá thẳng đứng ra biển, dãy núi tuyết phía Bắc, vịnh cát phía Nam.
 * Thuần toán học (không phụ thuộc three/DOM) nên chạy thử được bằng node. Mặc định mọi toạ độ là mét; x = Đông, z = Nam (+z), y = lên.
 * Độ cao H(ix,iz) là số NGUYÊN = mặt trên của khối tại ô [ix,ix+1)×[iz,iz+1). Mực nước biển ở y = WATER_Y (-0.75), đất liền luôn có H ≥ 0.
 */
import { fbm, fbm4, vnoise, hash, smooth, lerp } from "./noise";

/** Hệ số mở rộng bản đồ: DIỆN TÍCH đảo ×AREA_SCALE (bán kính ×√AREA_SCALE). v28: ×3 diện tích so với v27-bis (đảo cũ bán kính 192 m → ~333 m, đường kính ~ 670 m).
 *  Muốn đảo to/nhỏ hơn chỉ cần đổi AREA_SCALE (khu chơi chính quanh lửa trại và khu thánh địa KHÔNG đổi kích thước). Lưu ý: ×9 diện tích ≈ 1,9 triệu khối voxel — quá nặng cho trình duyệt. */
export const AREA_SCALE = 3;
export const SC = Math.sqrt(AREA_SCALE);
export const ISLE = Math.round(192 * SC);                  // bán kính đảo (m) ≈ 333
export const WATER_Y = -0.75;
export const NG = Math.ceil((256 * SC) / 16) * 16;         // nửa cạnh lưới độ cao (m) = 448
export const STEP = 1;                                    // leo được tối đa 1 khối mỗi bước (tự bước lên như Minecraft)
export const CORE_R = 92;                                 // bán kính "khu chơi chính" quanh lửa trại: trạm, hang, nhà, bot tuần tra, lính nhảy dù đều nằm trong đây (đủ để chạy về họp trong CALL_SECONDS)
/** Khoảng cách "mềm" tới tâm (siêu elip p=2.4: gần tròn, hơi vuông) — tên cũ dist6 giữ lại cho các file khác. */
export const dist6 = (x: number, z: number) => Math.pow(Math.pow(Math.abs(x), 2.4) + Math.pow(Math.abs(z), 2.4), 1 / 2.4);
/** Bán kính bờ biển theo hướng: vịnh & mũi đất lớn (nhiễu tần số thấp) + nhấp nhô nhỏ để bờ tự nhiên. Hình dáng bờ = hình đảo cũ phóng to ×SC. */
export const limit = (x: number, z: number) => {
  const a = Math.atan2(z, x);
  return ISLE * (1 + 0.06 * Math.sin(a * 3 + 1) + 0.04 * Math.sin(a * 5 + 2) + 0.025 * Math.sin(a * 7)) + (fbm((x * 0.0075) / SC + 9, (z * 0.0075) / SC + 4) - 0.5) * 36 * SC + (fbm(x * 0.03 + 3, z * 0.03 + 8) - 0.5) * 8;
};
/** Điểm trên bờ biển theo hướng `angle` (0 = Đông, π/2 = Nam), lùi vào trong `inset` mét. */
function shoreAt(angle: number, inset: number): [number, number] {
  const ux = Math.cos(angle), uz = Math.sin(angle); let r = 40;
  while (r < ISLE * 1.4 + 80 && dist6(ux * r, uz * r) < limit(ux * r, uz * r)) r += 0.5;
  return [Math.round(ux * (r - inset)), Math.round(uz * (r - inset))];
}

/* ───────────── Bố cục các điểm quan trọng ─────────────
 * KHU CHƠI CHÍNH (bán kính ~85 m quanh lửa trại, = bố cục cũ × 1.45): trạm nhiệm vụ, hang, nhà, đá — bot chạy về họp kịp trong CALL_SECONDS.
 * VÙNG HOANG DÃ phía ngoài: bãi biển + cầu tàu + xác tàu + võng nằm TẬN BỜ NAM, núi tuyết phía Bắc, hồ, rừng thông — để khám phá. */
export const CAMP: [number, number] = [0, 0];                                                    // lửa trại = nơi họp
export const STATION_XZ: [number, number][] = [[-58, -32], [58, -32], [-58, 49], [58, 49], [0, -46]];   // radio, decode, water, fire, supply
export const VENT_XZ: [number, number][] = [[52, 6], [-52, 6], [6, 55]];
export const HUT_XZ: [number, number][] = [[-75, 14], [-75, -14]];
export const RUINS_XZ: [number, number] = [70, -16];
export const ROCK_XZ: [number, number, number][] = [[73, 32, 1.1], [62, 42, 0.8], [-35, -61, 0.9]];
export const VOLCANO_XZ: [number, number] = [56, 58];
export const SUPPLY_CRATES_XZ: [number, number] = [-14, -55];
export const BEACH_XZ: [number, number] = shoreAt(Math.PI / 2 - 0.04, 16);                      // trại bãi biển cạnh cầu tàu (bờ Nam)
export const WRECK_XZ: [number, number] = shoreAt(Math.PI / 2 - 0.42, 13);                       // xác tàu mắc cạn
export const HAMMOCK_XZ: [number, number] = shoreAt(Math.PI / 2 + 0.5, 15);                      // võng dưới bóng cây, bờ Tây-Nam
/** Điểm mới ở vùng hoang dã mở rộng (ngoài khu chơi chính): tàn tích cổ + đá lớn rải rác (bản đồ rộng nên cần thêm điểm nhấn để khám phá). */
export const RUINS_EXTRA_XZ: [number, number][] = [[-160, 215], [235, 60]];
export const ROCK_EXTRA_XZ: [number, number, number][] = [[-150, 190, 1.0], [210, 90, 0.9], [-240, 20, 1.2], [30, 160, 0.8], [-80, 130, 1.0], [75, 215, 0.9]];

/* ═════════════════════ THÁNH ĐỊA (khu đất cho công trình nhà thờ lớn) ═════════════════════
 * Vị trí: Đông-Nam đảo, cách lửa trại ~210 m, trên cao nguyên rừng tối. Mặt tiền / cổng chính quay về phía ĐÔNG (+x) ra vịnh cát có cầu tàu riêng;
 * trục chính của thánh địa chạy Đông–Tây dọc theo z = SANCT_AXIS_Z.
 *
 *   SANCT  = KHU ĐẤT TRỐNG BẰNG PHẲNG 64 m (rộng, theo z) × 144 m (dài, theo x) — để bạn ốp công trình vào. Độ cao mặt đất = SANCT_PAD.y (một số nguyên, phẳng tuyệt đối).
 *   PREC   = "sân thánh địa" bao quanh (nền phẳng cùng độ cao, lát đá cũ nứt, tường rào đổ, cột, giếng, nghĩa địa, vườn tu viện — dựng ở world/sanctuary.ts).
 *            Rộng hơn SANCT: +30 m phía trước (Đông), +14 m phía sau (Tây), +14 m hai bên.
 * Khi đặt công trình: dùng SANCT_PAD (x0,x1,z0,z1,y) — tâm = (SANCT_CX, SANCT_CZ), cổng chính ở cạnh x = x1, hướng nhìn của mặt tiền = +x. */
export const SANCT = { x0: 68, x1: 212, z0: 124, z1: 188 };      // 144 (x) × 64 (z)
export const SANCT_CX = (SANCT.x0 + SANCT.x1) / 2, SANCT_CZ = (SANCT.z0 + SANCT.z1) / 2;
export const SANCT_AXIS_Z = SANCT_CZ;
export const PREC = { x0: SANCT.x0 - 14, x1: SANCT.x1 + 30, z0: SANCT.z0 - 14, z1: SANCT.z1 + 14 };
export const inRect = (x: number, z: number, r: { x0: number; x1: number; z0: number; z1: number }, m = 0) => x >= r.x0 - m && x <= r.x1 + m && z >= r.z0 - m && z <= r.z1 + m;
/** Khoảng cách tới hình chữ nhật (0 nếu ở trong). */
const rectDist = (x: number, z: number, r: { x0: number; x1: number; z0: number; z1: number }) => Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1));
/** Làng bỏ hoang ở bãi đáp (nhà tranh đổ nát, thuyền mắc cạn) — 3 mặt bằng tròn bán kính 5,5, nằm ngoài vành vuốt của sân thánh địa. */
export const VILLAGE_XZ: [number, number][] = [[284, 130], [292, 115], [288, 145]];
/** Nhà nguyện cũ đổ nát bên đường mòn, ngoài tường thánh địa (mặt bằng tròn bán kính 9). */
export const CHAPEL_XZ: [number, number] = [104, 76];
/** Đường mòn từ khu chơi chính (Đông-Nam trại lửa) xuyên rừng tới cổng phụ phía Bắc của thánh địa. */
export const TRAIL: [number, number][] = [[70, 66], [88, 88], [108, 102], [128, 110]];
export const trailDist = (x: number, z: number) => {
  let best = 1e9;
  for (let i = 0; i < TRAIL.length - 1; i++) {
    const [ax, az] = TRAIL[i], [bx, bz] = TRAIL[i + 1], dx = bx - ax, dz = bz - az, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - (ax + dx * u), z - (az + dz * u)));
  }
  return best;
};

/** TƯỢNG HIỆP SĨ ĐEN khổng lồ (cao 100 m) — đứng ngay phía Nam thánh địa, mặt hướng Đông (ra vịnh/bến thuyền) như người gác cổng.
 *  [x, z] = điểm giữa hai bàn chân (gốc toạ độ của mô hình). Thân rộng ~37 m (theo trục z), sâu ~20 m (theo trục x, mũi kiếm cắm xuống đất ở phía trước = +x). */
export const KNIGHT_XZ: [number, number] = [140, 246];

/** Mặt phẳng được san bằng quanh công trình. [x, z, bán kính phẳng, (tuỳ chọn) bán kính ao — hiện không còn dùng: hồ nước giờ là LAKE]. */
export const PADS: { x: number; z: number; r: number; pond?: number }[] = [
  { x: CAMP[0], z: CAMP[1], r: 9 },
  ...STATION_XZ.map(([x, z]) => ({ x, z, r: 4.5 })),
  ...VENT_XZ.map(([x, z]) => ({ x, z, r: 3.5 })),
  ...HUT_XZ.map(([x, z]) => ({ x, z, r: 5.5 })),
  { x: HAMMOCK_XZ[0], z: HAMMOCK_XZ[1], r: 6 },
  { x: RUINS_XZ[0], z: RUINS_XZ[1], r: 7 },
  ...ROCK_XZ.map(([x, z]) => ({ x, z, r: 4 })),
  { x: WRECK_XZ[0], z: WRECK_XZ[1], r: 7 },
  { x: VOLCANO_XZ[0], z: VOLCANO_XZ[1], r: 6.5 },
  { x: BEACH_XZ[0], z: BEACH_XZ[1], r: 7 },
  { x: SUPPLY_CRATES_XZ[0], z: SUPPLY_CRATES_XZ[1], r: 3.5 },
  // (đã bỏ 7 ao/vũng nước tròn nhỏ — thay bằng 1 HỒ LỚN duy nhất, xem LAKE bên dưới)
  ...RUINS_EXTRA_XZ.map(([x, z]) => ({ x, z, r: 7 })),
  ...ROCK_EXTRA_XZ.map(([x, z]) => ({ x, z, r: 4 })),
  ...VILLAGE_XZ.map(([x, z]) => ({ x, z, r: 5.5 })),
  { x: CHAPEL_XZ[0], z: CHAPEL_XZ[1], r: 9 },
  { x: KNIGHT_XZ[0], z: KNIGHT_XZ[1], r: 22 },          // nền phẳng dưới chân tượng hiệp sĩ đen (cũng chừa trống không rải cây)
];
const PAD_BLEND = 10;                                      // vuốt mặt phẳng vào địa hình xung quanh thật thoải
/** Quả đồi tròn trên cao nguyên: [x, z, bán kính, độ cao thêm]. Bán kính lớn → sườn thoải. */
const DOMES: [number, number, number, number][] = [
  [-44, -3, 42, 19], [41, 44, 31, 9], [-44, 32, 26, 8], [12, -29, 26, 8], [73, 3, 26, 10], [-12, 64, 21, 6],        // khu chơi chính
  [-128, -34, 54, 15], [124, -74, 46, 14], [-104, 104, 38, 9], [4, -118, 52, 14], [-26, 126, 34, 7], [150, 10, 36, 11], [-150, 60, 30, 8],   // hoang dã
  [-250, -10, 40, 10], [-235, 175, 34, 7], [235, -20, 40, 10], [-70, 245, 32, 6], [262, -150, 44, 12], [-60, -235, 50, 14], [-285, 70, 30, 9],        // vùng mở rộng
];

const sea = (t: number) => (t > -4 ? -1 : t > -9 ? -2 : -3);

/* ───────────── Cao nguyên + núi: tính 1 lần trên lưới, rồi VUỐT MƯỢT ─────────────
 * Địa hình thô (nhiễu + đồi + dãy núi) → làm mờ nhiều lượt (xoá nếp gấp/đỉnh nhọn) → giới hạn độ dốc tối đa (mỗi ô kề nhau chênh < ~0.85 khối)
 * → khi làm tròn thành khối ta được các bậc 1 khối trải rộng 2–4 ô, đồi lượn liền nhau như bản đồ Minecraft thật.
 * Vách đá ra biển (bờ) được cắt SAU bước này nên vẫn dựng đứng. */
const W2 = NG * 2;
const MAX_SLOPE = 0.85;
function rawLand(x: number, z: number): number {
  let P = 14 + (fbm4(x * 0.012 + 11, z * 0.012 + 3) - 0.5) * 16;           // cao nguyên lượn sóng (bước sóng lớn)
  for (const [dx, dz, r, h] of DOMES) { const u = Math.hypot(x - dx, z - dz) / r; if (u < 1) P += h * Math.pow(1 - u * u, 1.5); }
  const rad = dist6(x, z) || 1, north = smooth(-0.55, 0.5, -z / rad), ring = smooth(70, 125, rad) * north;      // dãy núi ôm cung phía Bắc
  if (ring > 0) {
    const r1 = 1 - Math.abs(2 * vnoise(x * 0.02 + 5, z * 0.02 + 2) - 1), r2 = 1 - Math.abs(2 * vnoise(x * 0.045 + 1, z * 0.045 + 9) - 1);
    const ridge = Math.min(1, 0.68 * r1 + 0.32 * r2);
    P += ring * (10 + 44 * Math.pow(ridge, 2) + (fbm(x * 0.08, z * 0.08) - 0.5) * 8);
  }
  return P;
}
const GP = new Float32Array(W2 * W2);
const FAR = ISLE * 1.2 + 40;                                              // xa hơn mức này chắc chắn là biển sâu: khỏi tính địa hình thô (nạp nhanh hơn ~25%)
for (let ix = -NG; ix < NG; ix++) for (let iz = -NG; iz < NG; iz++) GP[(ix + NG) * W2 + iz + NG] = dist6(ix + 0.5, iz + 0.5) > FAR ? 14 : rawLand(ix + 0.5, iz + 0.5);
{ // làm mờ: 12 lượt [1 2 1]/4 theo từng trục (σ ≈ 2.4 ô)
  const tmp = new Float32Array(W2 * W2);
  for (let pass = 0; pass < 12; pass++) {
    for (let a = 0; a < W2; a++) for (let b = 0; b < W2; b++) { const i = a * W2 + b; tmp[i] = (GP[Math.max(0, a - 1) * W2 + b] + 2 * GP[i] + GP[Math.min(W2 - 1, a + 1) * W2 + b]) * 0.25; }
    for (let a = 0; a < W2; a++) for (let b = 0; b < W2; b++) { const i = a * W2 + b; GP[i] = (tmp[a * W2 + Math.max(0, b - 1)] + 2 * tmp[i] + tmp[a * W2 + Math.min(W2 - 1, b + 1)]) * 0.25; }
  }
  // giới hạn dốc: chỗ nào chênh hơn MAX_SLOPE thì kéo hai ô lại gần nhau
  for (let it = 0; it < 16; it++) for (let a = 0; a < W2 - 1; a++) for (let b = 0; b < W2 - 1; b++) {
    const i = a * W2 + b;
    for (const j of [i + W2, i + 1]) { const d = GP[i] - GP[j], ad = Math.abs(d); if (ad > MAX_SLOPE) { const e = (ad - MAX_SLOPE) * 0.5 * Math.sign(d); GP[i] -= e; GP[j] += e; } }
  }
}
/* ── Tạc núi tuyết (SAU khi vuốt mượt, nên không bị làm tròn): sống núi sắc + rãnh xói + vài đỉnh nhọn hình sừng ở phía Bắc. ── */
/** [x, z, bán kính chân, độ cao đỉnh, góc xoay 3 sống núi] */
const HORNS: [number, number, number, number, number][] = [[-30, -215, 130, 108, 0.3], [115, -180, 80, 76, 1.7], [-160, -160, 82, 70, 2.9], [45, -285, 70, 72, 4.0]];
{
  const ridged = (x: number, z: number) => {
    let s = 0, a = 0.55, f = 1, w = 1;
    for (let o = 0; o < 4; o++) { let n = 1 - Math.abs(2 * vnoise(x * f + o * 17.3, z * f + o * 9.1) - 1); n = n * n * w; w = Math.min(1, n * 1.8); s += n * a; a *= 0.5; f *= 2.1; }
    return s;                                                             // ~0..1: 1 = sống núi, 0 = đáy rãnh
  };
  for (let ix = -NG; ix < NG; ix++) for (let iz = -NG; iz < NG; iz++) {
    const x = ix + 0.5, z = iz + 0.5, rad = dist6(x, z) || 1; if (rad > FAR) continue;
    const ring = smooth(70, 125, rad) * smooth(-0.3, 0.55, -z / rad); if (ring <= 0) continue;
    const i = (ix + NG) * W2 + iz + NG, wx = x + (vnoise(x * 0.03, z * 0.03) - 0.5) * 22, wz = z + (vnoise(x * 0.03 + 40, z * 0.03 + 7) - 0.5) * 22;
    let h = GP[i];
    for (const [hx, hz, r, top, rot] of HORNS) {
      const d = Math.hypot(wx - hx, wz - hz); if (d >= r * 1.35) continue;
      const u = d / (r * (1 + 0.32 * Math.cos(3 * Math.atan2(wz - hz, wx - hx) + rot)));   // chân núi 3 cạnh → có mặt vách + sống núi
      if (u < 1) h = Math.max(h, lerp(h, top, Math.pow(1 - u, 1.75) * Math.min(1, ring * 1.6)));
    }
    const k = ring * smooth(24, 50, h);
    if (k > 0) h += k * (ridged(wx * 0.028, wz * 0.028) - 0.48) * 22 * (1 - 0.55 * smooth(60, 95, h)) + k * (ridged(wx * 0.09, wz * 0.09) - 0.45) * 5;
    GP[i] = h > 92 ? 92 + 12 * Math.tanh((h - 92) / 12) : h;              // trần ~104 m (trên 110 m game ẩn mặt biển)
  }
}
/** Độ cao đã vuốt mượt, nội suy song tuyến theo toạ độ thực. */
function landAt(x: number, z: number): number {
  const fx = x - 0.5 + NG, fz = z - 0.5 + NG, a = Math.max(0, Math.min(W2 - 2, Math.floor(fx))), b = Math.max(0, Math.min(W2 - 2, Math.floor(fz))), u = Math.max(0, Math.min(1, fx - a)), v = Math.max(0, Math.min(1, fz - b));
  const i = a * W2 + b;
  return lerp(lerp(GP[i], GP[i + W2], u), lerp(GP[i + 1], GP[i + W2 + 1], u), v);
}
/** min trơn (đa thức): bo tròn vai vách đá thay vì gãy góc. */
const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0); return Math.min(a, b) - (h * h) / (4 * k); };

/** Hướng (rad) của vịnh cát Đông-Nam: đúng hướng từ lửa trại tới trục cổng chính của thánh địa. */
const COVE_E = Math.atan2(SANCT_AXIS_Z, 300);
/** Độ cao liên tục (chưa làm tròn, chưa san bằng). Biển trả số nguyên âm. */
function baseH(x: number, z: number): number {
  const rad = dist6(x, z); if (rad > FAR) return -3;
  const t = limit(x, z) - rad + (fbm(x * 0.11 + 1.3, z * 0.11 + 7.7) - 0.5) * 3.2;
  if (t <= 0) return sea(t + (hash(Math.floor(x), Math.floor(z), 3) - 0.5) * 1.6);
  const ang = Math.atan2(z, x), angD = (a: number) => { const d = Math.abs(ang - a); return d > Math.PI ? Math.PI * 2 - d : d; };
  const cove = Math.max(1 - smooth(0.35, 1.1, angD(Math.PI / 2)), 1 - smooth(0.16, 0.5, angD(COVE_E)));   // vịnh cát phía Nam + vịnh cát Đông-Nam trước thánh địa: bờ thoải, các phía còn lại là vách đá
  const rise = lerp(3.4 * t, 0.3 * t, cove);
  return smin(landAt(x, z), rise, 3);
}
/** Độ cao nền thánh địa = độ cao trung bình tự nhiên của cả sân (làm tròn) → đào/đắp ít nhất. Mặt đất của SANCT và PREC đều đúng bằng giá trị này (phẳng tuyệt đối). */
const SANCT_Y = (() => { let sum = 0, n = 0; for (let x = PREC.x0; x <= PREC.x1; x += 8) for (let z = PREC.z0; z <= PREC.z1; z += 8) { sum += Math.min(baseH(x, z), 24); n++; } return Math.max(6, Math.round(sum / n)); })();
export const SANCT_PAD = { ...SANCT, y: SANCT_Y, cx: SANCT_CX, cz: SANCT_CZ, width: SANCT.z1 - SANCT.z0, length: SANCT.x1 - SANCT.x0 };
const SANCT_BLEND = 18;                                    // vuốt sân thánh địa vào địa hình xung quanh (m)
const padH = new Map<number, number>();
const padHeight = (i: number) => { let h = padH.get(i); if (h === undefined) { const p = PADS[i]; h = Math.max(1, Math.round(baseH(p.x, p.z))); padH.set(i, h); } return h; };
/* ═════════════════════ HỒ LỚN DUY NHẤT (Tây-Nam, giữa đồng bằng) ═════════════════════
 * Thay cho 7 vũng nước tròn nhỏ cũ. Bờ hồ KHÔNG phải hình tròn: hình elip dài (~136 × 80 m) bị bẻ cong bằng sóng theo góc + nhiễu fbm 2 tầng → có vịnh, mũi đất, bờ lượn.
 * Mặt nước phẳng ở LAKE.y; xung quanh bờ được nâng nhẹ lên tới tối thiểu LAKE.bank (mặt nước + 0,8) rồi vuốt về địa hình tự nhiên; phía nào đất tự nhiên cao hơn thì thành vách/dốc đá đổ thẳng xuống hồ.
 * Lòng hồ hình bát: sát bờ nông 2 khối, ra giữa sâu tới 6 khối (bơi / lặn được). */
export const LAKE_C: [number, number] = [-70, 215];
const LAKE_A = 68, LAKE_B = 40, LAKE_ROT = -0.5, LK_COS = Math.cos(LAKE_ROT), LK_SIN = Math.sin(LAKE_ROT);
/** "Khoảng cách chuẩn hoá" tới tâm hồ: < 1 là trong hồ, = 1 là đúng mép nước. */
function lakeU(x: number, z: number): number {
  const dx = x - LAKE_C[0], dz = z - LAKE_C[1];
  const px = (dx * LK_COS + dz * LK_SIN) / LAKE_A, pz = (-dx * LK_SIN + dz * LK_COS) / LAKE_B, a = Math.atan2(pz, px);
  const harm = 1 + 0.13 * Math.sin(2 * a + 0.8) + 0.1 * Math.sin(3 * a + 2.3) + 0.06 * Math.sin(5 * a + 4.1);
  return Math.hypot(px, pz) / harm + (fbm(x * 0.03 + 21, z * 0.03 + 7) - 0.5) * 0.55 + (fbm(x * 0.09 + 5, z * 0.09 + 33) - 0.5) * 0.16;
}
const LAKE = (() => {
  const hs: number[] = []; let rmax = 0;
  for (let k = 0; k < 120; k++) {                           // đi theo từng hướng tới mép hồ, đo độ cao đất tự nhiên ở đó → chọn mực nước
    const a = (k / 120) * Math.PI * 2, ux = Math.cos(a), uz = Math.sin(a); let r = 5;
    while (r < 160 && lakeU(LAKE_C[0] + ux * r, LAKE_C[1] + uz * r) < 1.1) r += 1;
    rmax = Math.max(rmax, r); hs.push(baseH(LAKE_C[0] + ux * (r + 4), LAKE_C[1] + uz * (r + 4)));
  }
  hs.sort((p, q) => p - q);
  const bank = Math.max(4, Math.round(hs[Math.floor(hs.length * 0.4)]));       // mặt bờ = độ cao đất ở mép hồ, lấy mức ~40% (đa số bờ thấp & thoải, phía đất cao thành vách)
  return { bank, y: bank - 0.8, r: rmax + 2 };
})();
/** Lòng hồ (khối nguyên) tại khoảng cách chuẩn hoá u < 1. */
const lakeBed = (u: number) => LAKE.bank - 2 - Math.round(4 * smooth(0, 0.6, 1 - u));
function heightAt(x: number, z: number): number {
  let h = baseH(x, z);
  if (h < 0) return h;
  for (let i = 0; i < PADS.length; i++) {
    const p = PADS[i], d = Math.hypot(x - p.x, z - p.z); if (d >= p.r + PAD_BLEND) continue;
    h = lerp(h, padHeight(i), 1 - smooth(p.r, p.r + PAD_BLEND, d));
  }
  const sd = rectDist(x, z, PREC);                         // sân thánh địa: phẳng tuyệt đối trong PREC, vuốt thoải ra ngoài
  if (sd < SANCT_BLEND) { if (sd === 0) return SANCT_Y; h = lerp(h, SANCT_Y, 1 - smooth(0, SANCT_BLEND, sd)); }
  if (Math.hypot(x - LAKE_C[0], z - LAKE_C[1]) < LAKE.r * 1.7) {   // hồ lớn: khoét lòng hồ, nâng bờ lên ngang mực nước
    const u = lakeU(x, z), uj = u + (hash(Math.floor(x), Math.floor(z), 9) - 0.5) * 0.035;   // xô lệch nhẹ từng ô cho mép nước không quá mịn
    if (uj < 1) return lakeBed(uj);
    if (u < 1.6) {
      h += Math.max(0, LAKE.bank - h) * (1 - smooth(1, 1.6, u));                                   // đất thấp hơn bờ thì được nâng lên ngang bờ
      h = lerp(h, LAKE.bank, (1 - smooth(1, 1.3, u)) * (1 - smooth(LAKE.bank + 3, LAKE.bank + 7, h)));   // dải bờ ~12 m sát mép nước: san thoải ngang mực bờ để bơi lên được; chỗ đất cao hơn hẳn (> bờ+3) vẫn giữ làm bờ dốc/vách
    }
  }
  return Math.max(0, Math.round(h));
}

/* ───────────── lưới độ cao ───────────── */
const HT = new Int16Array(W2 * W2);
for (let ix = -NG; ix < NG; ix++) for (let iz = -NG; iz < NG; iz++) HT[(ix + NG) * W2 + iz + NG] = heightAt(ix + 0.5, iz + 0.5);
/** Độ cao khối tại ô nguyên (ix, iz). Ngoài lưới = đáy biển. */
export const H = (ix: number, iz: number) => (ix < -NG || ix >= NG || iz < -NG || iz >= NG ? -3 : HT[(ix + NG) * W2 + iz + NG]);
/** Sửa độ cao 1 ô (hố nổ lựu đạn). Gọi từ terrain.digCrater — luôn giữ ≥ 0 để ô đất liền không biến thành biển. */
export const setH = (ix: number, iz: number, h: number) => {
  if (ix < -NG || ix >= NG || iz < -NG || iz >= NG) return;
  const i = (ix + NG) * W2 + iz + NG;
  if (!DUG.has(i)) DUG.set(i, HT[i]);
  HT[i] = Math.max(0, h);
};
/* ── Mặt đất TỰ DO (low-poly): đỉnh lưới cách nhau 2 m tại (2i+0.5, 2j+0.5); hố nổ là phần trừ thêm ở độ phân giải 1 m ── */
const DUG = new Map<number, number>();   // ô đã đào → độ cao gốc
const origH = (ix: number, iz: number) => DUG.get((ix + NG) * W2 + iz + NG) ?? H(ix, iz);
const CRATERS: { x: number; z: number; r: number; d: number }[] = [];
const ease = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };
export const addCrater = (x: number, z: number, r: number, d: number) => { CRATERS.push({ x, z, r, d }); };
/** Độ sâu hố tại (x, z): lòng chảo tròn, mép có gờ đất hơi nhô (giá trị âm). */
function digDepth(x: number, z: number) {
  let deep = 0, rim = 0;
  for (const c of CRATERS) {
    const t = Math.hypot(x - c.x, z - c.z) / c.r;
    if (t >= 1.5) continue;
    if (t < 1) deep = Math.max(deep, c.d * (1 - t * t) ** 2);
    rim = Math.max(rim, 0.16 * Math.max(0, 1 - ((t - 1.1) / 0.35) ** 2));
  }
  return deep > rim ? deep - rim * (1 - deep / (deep + rim)) : deep - rim;
}
/** Độ cháy xém 0..1 (tô đất, không mọc cỏ); viền méo nhẹ cho tự nhiên. */
export function burnAt(x: number, z: number) {
  let b = 0;
  for (const c of CRATERS) {
    const t = Math.hypot(x - c.x, z - c.z) / c.r + (hash(Math.floor(x * 2), Math.floor(z * 2), 41) - 0.5) * 0.22;
    b = Math.max(b, ease((1.35 - t) / 0.65));
  }
  return b;
}
/** Đỉnh lưới đã làm mượt (bỏ bậc thang). Mặt bằng công trình và sân thánh địa giữ nguyên. */
const SM = new Map<number, number>();
function vertH(ix: number, iz: number) {
  const key = (ix + 2048) * 4096 + iz + 2048;
  let v = SM.get(key);
  if (v !== undefined) return v;
  const h = origH(ix, iz), x = ix + 0.5, z = iz + 0.5;
  // đỉnh sát mặt nước phải nằm dưới nước, nếu không sườn núi lấn ra chỗ bơi và nuốt mất camera
  let sea = false, bed = 1e9;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const c = origH(ix + a, iz + b);
    if (c < 0) sea = true; else if (isPond(x + a, z + b)) bed = Math.min(bed, c);
  }
  if (sea || bed < 1e9) { v = Math.min(h, bed, sea ? WATER_Y - 0.4 : 1e9); SM.set(key, v); return v; }
  v = h;
  if (!inRect(x, z, PREC, 2) && !PADS.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + 1)) {
    let sum = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) sum += origH(ix + a * 2, iz + b * 2) * (2 - Math.abs(a)) * (2 - Math.abs(b));
    v = h >= 0 ? Math.max(0, sum / 16) : Math.min(-0.3, sum / 16);
    if (h > 30) { const raw = baseH(x, z); if (Math.abs(raw - h) <= 1) v = lerp(v, raw, smooth(30, 44, h)); }   // núi cao: giữ sống núi sắc, không làm tròn
  }
  SM.set(key, v);
  return v;
}
/** Độ cao mặt lưới gốc (chưa trừ hố). Mỗi ô lưới = 2 tam giác, đường chéo từ (0,0) tới (1,1). */
export function baseSurf(x: number, z: number) {
  const gx = (x - 0.5) / 2, gz = (z - 0.5) / 2, i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j;
  const a = vertH(i * 2, j * 2), c = vertH(i * 2 + 2, j * 2 + 2);
  if (u > v) { const b = vertH(i * 2 + 2, j * 2); return a + (b - a) * u + (c - b) * v; }
  const d = vertH(i * 2, j * 2 + 2); return a + (c - d) * u + (d - a) * v;
}
/** Mặt đất thật tại (x, z) = đúng mặt lưới đang vẽ. */
export function surfH(x: number, z: number) {
  return CRATERS.length ? baseSurf(x, z) - digDepth(x, z) : baseSurf(x, z);
}

/** Hồ nước trên cao nguyên (mỗi hồ: tâm, bán kính bao, mực nước). Hiện chỉ có 1 hồ lớn. */
export const PONDS = [{ x: LAKE_C[0], z: LAKE_C[1], r: LAKE.r, y: LAKE.y }];
export const LAKE_BOX = { x0: LAKE_C[0] - LAKE.r - 6, x1: LAKE_C[0] + LAKE.r + 6, z0: LAKE_C[1] - LAKE.r - 6, z1: LAKE_C[1] + LAKE.r + 6 };
/** Mặt nạ ao/hồ: chỉ số ao ở từng ô lưới (-1 = không phải nước ao) → tra O(1). */
const PI = new Int8Array(W2 * W2).fill(-1);
PONDS.forEach((o, k) => {
  for (let ix = Math.floor(o.x - o.r - 3); ix <= Math.ceil(o.x + o.r + 3); ix++) for (let iz = Math.floor(o.z - o.r - 3); iz <= Math.ceil(o.z + o.r + 3); iz++) {
    if (ix < -NG || ix >= NG || iz < -NG || iz >= NG) continue;
    if (H(ix, iz) < o.y - 0.5 && Math.hypot(ix + 0.5 - o.x, iz + 0.5 - o.z) < o.r + 1.5 && lakeU(ix + 0.5, iz + 0.5) < 1.1) PI[(ix + NG) * W2 + iz + NG] = k;   // chỉ ô nằm trong đường viền hồ mới là nước
  }
});
/** Ao/hồ chứa điểm (x, z), hoặc null. */
export const pondAt = (x: number, z: number) => { const ix = Math.floor(x), iz = Math.floor(z); if (ix < -NG || ix >= NG || iz < -NG || iz >= NG) return null; const k = PI[(ix + NG) * W2 + iz + NG]; return k < 0 ? null : PONDS[k]; };
export const isPond = (x: number, z: number) => pondAt(x, z) !== null;
/** Mặt nước tại (x, z): hồ trên cao nguyên có mực riêng, còn lại là mực biển. */
export const surfaceAt = (x: number, z: number) => pondAt(x, z)?.y ?? WATER_Y;

/** Cầu tàu nhô ra biển phía Nam (đặt tại chỗ bờ biển cắt x = DOCK.x). */
export const DOCK = (() => {
  const x = BEACH_XZ[0] - 0.5; let z = BEACH_XZ[1]; while (z < NG - 2 && H(Math.floor(x), Math.floor(z)) >= 0) z += 0.5;
  return { x, hw: 1.2, z0: z - 3, z1: z + 20 };
})();
/** Cầu tàu thứ hai (bến thánh địa): nhô ra biển về phía Đông, đúng trục z = SANCT_AXIS_Z của thánh địa. */
export const DOCK_E = (() => {
  const z = SANCT_AXIS_Z; let x = PREC.x1; while (x < NG - 2 && H(Math.floor(x), Math.floor(z)) >= 0) x += 0.5;
  return { z, hw: 1.5, x0: x - 3, x1: x + 22 };
})();
const onDock = (x: number, z: number) => (Math.abs(x - DOCK.x) <= DOCK.hw - 0.3 && z >= DOCK.z0 && z <= DOCK.z1) || (Math.abs(z - DOCK_E.z) <= DOCK_E.hw - 0.3 && x >= DOCK_E.x0 && x <= DOCK_E.x1);

/** Vùng của thánh địa tại (x, z): 0 ngoài · 1 khu đất trống SANCT (đất nện) · 2 sân lát đá quanh (PREC) · 3 đường lát đá từ cổng chính ra bến · 4 đường mòn xuyên rừng. terrain.ts dùng để tô màu, đặt cây. */
export function sanctZone(x: number, z: number): 0 | 1 | 2 | 3 | 4 {
  if (inRect(x, z, SANCT)) return 1;
  if (inRect(x, z, PREC)) return 2;
  if (Math.abs(z - SANCT_AXIS_Z) <= 2.9 && x > PREC.x1 && x < DOCK_E.x0 - 1) return 3;
  if (trailDist(x, z) <= 1.2) return 4;
  return 0;
}
/** Vùng phải chừa trống (không rải cây / bụi): sân thánh địa + 4 m viền, hành lang trước mặt tiền ra bến (tầm nhìn từ biển), đường mòn. */
export const sanctClear = (x: number, z: number) => inRect(x, z, PREC, 4) || (x > PREC.x1 && Math.abs(z - SANCT_AXIS_Z) < 16 && x < DOCK_E.x0 + 3) || trailDist(x, z) < 2.2;
export const DOCK_Y = 0;
/** Mặt đất tại (x, z): độ cao khối (số nguyên), hoặc mặt cầu tàu (0). Mọi nhân vật đứng ở y = groundAt. */
/* ───────────── Bơi ngoài biển ─────────────
 * Người chơi bơi được trong vùng biển cách bờ tối đa SWIM_R mét (bản đồ khoảng cách tới bờ tính một lần lúc tải). Xa hơn là "biển sâu" (không bơi tiếp).
 * Khi bơi, chân đứng ở SWIM_Y (vai chìm dưới mặt nước, đầu nhô lên). Bot không bơi. */
export const SWIM_R = 16;
export const SWIM_Y = WATER_Y - 1.0;
/** Độ cao chân khi nổi trên mặt nước tại (x, z) (vai chìm, đầu nhô lên): biển và hồ có mực nước khác nhau. */
export const swimYAt = (x: number, z: number) => surfaceAt(x, z) - 1.0;
const SD = new Float32Array(W2 * W2).fill(1e3);
for (let ix = -NG; ix < NG; ix++) for (let iz = -NG; iz < NG; iz++) if (H(ix, iz) >= 0) SD[(ix + NG) * W2 + iz + NG] = 0;
{ // khoảng cách tới bờ (chamfer 2 lượt)
  const g = (a: number, b: number) => (a < 0 || b < 0 || a >= W2 || b >= W2 ? 1e3 : SD[a * W2 + b]);
  for (let a = 0; a < W2; a++) for (let b = 0; b < W2; b++) SD[a * W2 + b] = Math.min(SD[a * W2 + b], g(a - 1, b) + 1, g(a, b - 1) + 1, g(a - 1, b - 1) + 1.414, g(a - 1, b + 1) + 1.414);
  for (let a = W2 - 1; a >= 0; a--) for (let b = W2 - 1; b >= 0; b--) SD[a * W2 + b] = Math.min(SD[a * W2 + b], g(a + 1, b) + 1, g(a, b + 1) + 1, g(a + 1, b + 1) + 1.414, g(a + 1, b - 1) + 1.414);
}
export const shoreDist = (x: number, z: number) => { const ix = Math.floor(x), iz = Math.floor(z); return ix < -NG || ix >= NG || iz < -NG || iz >= NG ? 1e3 : SD[(ix + NG) * W2 + iz + NG]; };
/** Ô biển trong vùng bơi được (không tính cầu tàu). */
export const swimmable = (x: number, z: number) => !onDock(x, z) && ((H(Math.floor(x), Math.floor(z)) < 0 && shoreDist(x, z) <= SWIM_R) || isPond(x, z));   // biển gần bờ + mọi hồ/ao
/** Đáy nước (mặt trên khối đáy) tại (x, z): giới hạn độ sâu khi lặn. */
export const waterBed = (x: number, z: number) => H(Math.floor(x), Math.floor(z));
export const groundAt = (x: number, z: number) => (onDock(x, z) ? DOCK_Y : swimmable(x, z) ? swimYAt(x, z) : surfH(x, z));
/** Đứng được: là đất liền (không phải biển / lòng ao). */
export const walkable = (x: number, z: number) => onDock(x, z) || (H(Math.floor(x), Math.floor(z)) >= 0 && !isPond(x, z));
export const CAMP_Y = H(0, 0);
/** Đất tự nhiên đào được hố: đất liền, không phải ao/cầu tàu, ngoài mặt bằng công trình (PADS: trại, trạm, nhà, tượng…) và sân thánh địa. */
export const diggable = (x: number, z: number) => walkable(x, z) && !onDock(x, z) && H(Math.floor(x), Math.floor(z)) >= 1 && !PADS.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + 1) && !inRect(x, z, PREC, 3);

/** HỐ NÔNG (sâu 1 khối) cho phép cả TRONG vành ngoài của mặt bằng công trình: cách tâm công trình ≥ SHALLOW_RING × bán kính nền (đồ đạc/đuốc/lửa trại nằm gần tâm nên không bị lơ lửng).
 *  Vẫn cấm: nước, cầu tàu, sân thánh địa. Chỉnh SHALLOW_RING nhỏ hơn nếu muốn hố gần tâm hơn, lớn hơn nếu thấy đồ vật lơ lửng. */
export const SHALLOW_RING = 0.7;
export const diggableShallow = (x: number, z: number) => walkable(x, z) && !onDock(x, z) && H(Math.floor(x), Math.floor(z)) >= 1 && !PADS.some((p) => Math.hypot(p.x - x, p.z - z) < p.r * SHALLOW_RING) && !inRect(x, z, PREC, 3);

/** Độ dốc cục bộ = chênh lệch cao nhất giữa ô và 4 ô kề. */
export const slopeAt = (ix: number, iz: number) => { const h = H(ix, iz); return Math.max(Math.abs(H(ix + 1, iz) - h), Math.abs(H(ix - 1, iz) - h), Math.abs(H(ix, iz + 1) - h), Math.abs(H(ix, iz - 1) - h)); };

/** Bước từ (fx,fz) sang (tx,tz): đi được nếu đích là đất liền và không cao hơn mặt đứng (hoặc độ cao hiện tại nếu đang nhảy) quá STEP.
 *  swim = thực thể biết bơi (người chơi): được xuống nước trong vùng bơi; đang ở dưới nước thì trèo lên được bờ cao tối đa 1 khối trên mặt nước. */
export function canStep(fx: number, fz: number, y: number, tx: number, tz: number, swim = false) {
  if (swim && swimmable(tx, tz)) return true;
  if (!walkable(tx, tz)) return false;
  if (swim && swimmable(fx, fz) && y <= swimYAt(fx, fz) + 0.6) return groundAt(tx, tz) <= swimYAt(fx, fz) + 2.76;   // trèo từ nước lên bờ (cao tối đa 1 khối trên mặt nước; hồ: bờ cao hơn mặt nước 0,8)
  // luật leo vẫn tính theo ô độ cao (dốc mượt không cho trèo vách); chỉ dùng y khi đang nhảy
  const from = onDock(fx, fz) || swimmable(fx, fz) || y > groundAt(fx, fz) + 0.05 ? y : H(Math.floor(fx), Math.floor(fz));
  const to = onDock(tx, tz) ? groundAt(tx, tz) : H(Math.floor(tx), Math.floor(tz));
  return to <= from + STEP + 1e-3;
}

/** Đẩy điểm (x,z) ra khỏi các "vách" địa hình: ô cột cao hơn `y + step` mà khoảng cách từ điểm tới ô < r. Dùng cho người chơi / camera,
 *  vì canStep chỉ kiểm tra MỘT điểm nên trước đây có thể đứng sát mặt vách (mắt cách vách ~0) → mặt phẳng cắt gần (near) cắt vào vách, nhìn xuyên.
 *  out = [x, z]; trả true nếu có đẩy. Nước / bờ thấp không bị tính là vách (chỉ cột cao hơn tầm bước). */
export function pushFromTerrainWalls(out: [number, number], y: number, r: number, step = STEP): boolean {
  let moved = false;
  for (let it = 0; it < 3; it++) {
    const ix0 = Math.floor(out[0]), iz0 = Math.floor(out[1]); let any = false;
    for (let ix = ix0 - 1; ix <= ix0 + 1; ix++) for (let iz = iz0 - 1; iz <= iz0 + 1; iz++) {
      if (H(ix, iz) <= Math.max(y, H(ix0, iz0)) + step + 1e-3) continue;
      const nx = Math.max(ix, Math.min(out[0], ix + 1)), nz = Math.max(iz, Math.min(out[1], iz + 1));
      let dx = out[0] - nx, dz = out[1] - nz; const l = Math.hypot(dx, dz);
      if (l >= r) continue;
      if (l < 1e-4) { dx = out[0] - (ix + 0.5); dz = out[1] - (iz + 0.5); const m = Math.hypot(dx, dz) || 1; out[0] += (dx / m) * r; out[1] += (dz / m) * r; }
      else { out[0] += (dx / l) * (r - l); out[1] += (dz / l) * (r - l); }
      any = moved = true;
    }
    if (!any) break;
  }
  return moved;
}

/* ───────────── tia cắt địa hình (đạn, tầm nhìn, camera) ───────────── */
/** Đi dọc tia (o + d·t) tìm điểm đầu tiên nằm DƯỚI mặt đất. Trả t hoặc -1. d phải chuẩn hoá. */
export function terrainRay(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxT: number, step = 0.4) {
  let prev = 0;
  for (let t = step; t <= maxT + step; t += step) {
    const tt = Math.min(t, maxT), x = ox + dx * tt, y = oy + dy * tt, z = oz + dz * tt;
    if (y < groundAt(x, z)) { let a = prev, b = tt; for (let k = 0; k < 6; k++) { const m = (a + b) / 2; if (oy + dy * m < groundAt(ox + dx * m, oz + dz * m)) b = m; else a = m; } return b; }
    prev = tt; if (tt >= maxT) break;
  }
  return -1;
}
/** Địa hình có chắn đường nhìn giữa hai điểm không? (bỏ qua 1 chút ngay đầu tia để khỏi tự vướng đất dưới chân) */
export function losBlocked(ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz); if (L < 0.5) return false;
  return terrainRay(ax, ay, az, dx / L, dy / L, dz / L, L - 0.2, L > 120 ? 1 : 0.5) >= 0;   // đường nhìn xa: bước 1 m cho nhẹ (đồi/núi rộng hơn nhiều so với 1 m)
}
void hash;

/** Tia (đạn) cắt mặt nước đầu tiên — biển hoặc hồ có mực riêng; chỉ tính khi tia đi từ trên mặt nước xuống. Trả t hoặc -1. d phải chuẩn hoá. */
export function rayWater(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxT: number) {
  if (dy > -1e-4) return -1;
  let best = -1;
  for (const y of [WATER_Y, ...PONDS.map((p) => p.y)]) {
    if (oy <= y) continue;
    const t = (y - oy) / dy; if (t <= 0 || t >= maxT || (best >= 0 && t >= best)) continue;
    const x = ox + dx * t, z = oz + dz * t, p = pondAt(x, z);
    if (y === WATER_Y ? p === null && H(Math.floor(x), Math.floor(z)) < 0 : p !== null && p.y === y) best = t;
  }
  return best;
}
