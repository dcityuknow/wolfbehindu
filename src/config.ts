import { locale } from "./i18n";
/** Hằng số game — chỉnh cân bằng/giao diện tại đây. */
export const NO_TARGET = 255;          // = NO_TARGET trong contract (skip vote / kill giả)
export const TASKS_PER_PLAYER = 3;     // = TASKS_PER_PLAYER trong contract
export const KILL_RANGE = 2.2;
export const PLAYER_SPEED = 7;
export const BOT_SPEED = 3.8;
export const BOTS = 10;                // = SOLO_BOTS trong contract
export const PLAYERS = BOTS + 1;       // bạn + bot
/** Họp: ghế quanh đống lửa (mỗi người một ghế) · thời gian chạy tới lửa trại sau khi có người gọi họp · tầm với để ngồi vào ghế. */
export const CALL_SECONDS = 15;
export const CALL_PORTAL_DIST = 40;   // Bot xa lửa trại hơn mức này (m) khi có người gọi họp → bị cổng không gian hút về; người chơi thì tự chui cổng (gameplay/portal.ts)
export const MEET_SECONDS = 30;   // cuộc họp ở đống lửa: đếm ngược 30 s; về 0 -> phiên tòa (tribunal.ts) chiếu trong lúc chờ giao dịch kiểm phiếu
export const CAMP_REACH = 7.5;   // ghế nay rải rộng tới ~5,6 m quanh lửa → tầm với để ngồi cũng phải rộng theo

/* ───── GHẾ QUANH LỬA TRẠI: rải ngẫu nhiên (không xếp vòng tròn), thưa hơn, mỗi ghế một kiểu / độ cao / hướng hơi lệch ─────
 * Mỗi ván bốc một bố cục mới (theo seed lúc nạp trang). PvP: seedSquad(seed) đặt lại cùng seed ở mọi máy → mọi người thấy cùng một bố cục. */
export interface SeatInfo { x: number; z: number; yaw: number; kind: number; h: number; tone: number }
export const SEAT_KINDS = 4;       // 0 gốc cây · 1 ghế ván · 2 khối đá · 3 khúc gỗ nằm
export const SIT_DROP = 0.56;      // hông người ngồi thấp hơn lúc đứng bao nhiêu mét (đùi nằm ngang trên mặt ghế) — dùng chung cho seats.ts + dựng ghế
const SEAT_R0 = 3.0, SEAT_R1 = 6.1, SEAT_GAP = 2.1;       // bán kính trong / ngoài quanh lửa · khoảng cách tối thiểu giữa 2 ghế (m)
const TIKI_AT: [number, number][] = [[4.6, 4.6], [-4.6, 4.6], [4.6, -4.6], [-4.6, -4.6]];   // đuốc quanh trại (map.ts) — ghế không đè lên
export const SEATS: SeatInfo[] = [];
export const seatListeners: (() => void)[] = [];            // map.ts đăng ký để dựng lại mô hình ghế khi bố cục đổi (PvP)
function genSeats(seed: number) {
  let a = (seed >>> 0) || 1; const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const n = PLAYERS, off = rnd() * Math.PI * 2, quad = Array.from({ length: n }, (_, k) => k % 4).sort(() => rnd() - 0.5);   // mỗi góc phần tư ≥ 2 ghế (tránh dồn hết một phía), vị trí trong góc là ngẫu nhiên hoàn toàn
  let out: { x: number; z: number; jit: number }[] = [];
  for (let gap = SEAT_GAP; gap > 1.2 && out.length < n; gap -= 0.15) {           // rải điểm kiểu Poisson: ngẫu nhiên nhưng không chồng nhau; nếu kẹt thì nới khoảng cách tối thiểu
    out = [];
    for (let k = 0; k < n; k++) {
      let ok = false;
      for (let tr = 0; tr < 300 && !ok; tr++) {
        const ang = off + (quad[k] + rnd()) * (Math.PI / 2), r = Math.sqrt(SEAT_R0 * SEAT_R0 + rnd() * (SEAT_R1 * SEAT_R1 - SEAT_R0 * SEAT_R0)), x = Math.cos(ang) * r, z = Math.sin(ang) * r;   // đều theo diện tích trong vành khuyên
        if (out.some((s) => Math.hypot(s.x - x, s.z - z) < gap) || TIKI_AT.some(([tx, tz]) => Math.hypot(tx - x, tz - z) < 1.7)) continue;
        out.push({ x, z, jit: (rnd() - 0.5) * 1.0 }); ok = true;
      }
      if (!ok) break;
    }
  }
  for (let k = out.length; k < n; k++) { const ang = k * 2.4, r = 3.4 + (k % 3) * 0.8; out.push({ x: Math.cos(ang) * r, z: Math.sin(ang) * r, jit: 0 }); }   // (không xảy ra) dự phòng nếu kẹt hẳn
  const seats: SeatInfo[] = out.map((s) => ({ x: s.x, z: s.z, yaw: Math.atan2(-s.x, -s.z) + s.jit, kind: Math.floor(rnd() * SEAT_KINDS), h: 0.27 + rnd() * 0.08, tone: 0.88 + rnd() * 0.24 }));
  SEATS.splice(0, SEATS.length, ...seats);
  for (const f of seatListeners) f();
}
let SEAT_HOME = (Math.random() * 4294967296) >>> 0;
genSeats(SEAT_HOME);
export const reseedSeats = (seed: number) => genSeats(seed);
export const restoreSeats = () => genSeats(SEAT_HOME);
export const seatPos = (k: number) => { const s = SEATS[k]; return { x: s.x, z: s.z }; };
export const COLORS = [0xff4d4d, 0x4da6ff, 0x4dff88, 0xffd24d, 0xff9f43, 0xc77dff, 0x2ee6d6, 0xff7aa8, 0xb8e04d, 0xa0a8ff, 0xe8e8e8];
/** 13 quốc gia = 13 kiểu lính = 13 ngôn ngữ (mã quân phục trong soldier.ts: vn us ru ng bd id in cn ph ua kr fr lb).
 *  Mỗi ván chỉ có 11 người (Hợp đồng: MAX_SLOTS = 11, SOLO_BOTS = 10) nên đội hình = [bạn] + 10 nước BỐC NGẪU NHIÊN trong 12 nước còn lại.
 *  [0] = bạn = lính của quốc gia bạn đang truy cập (i18n/index.ts: theo IP hoặc ngôn ngữ đã chọn) — luôn có mặt.
 *  Bốc 1 lần lúc nạp trang (config.ts được nạp 1 lần) → mỗi ván mới ("Chơi lại" tải lại trang) ra một đội hình khác, và trong cùng ván
 *  mọi cảnh (cutscene, họp, phiên tòa…) dùng đúng cùng 11 lính (ảnh đại diện / ô họp được cache theo chỉ số ghế nên SQUAD không được đổi giữa chừng). */
export const ALL_NATIONS = ["vn", "us", "ru", "ng", "bd", "id", "in", "cn", "ph", "ua", "kr", "fr", "lb"];
const shuffled = <T,>(a: T[]) => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
const others = shuffled(ALL_NATIONS.filter((c) => c !== locale.nation)).slice(0, PLAYERS - 1);
export const SQUAD = [locale.nation, ...others];
const SQUAD_HOME = SQUAD.slice();
/** Leaving a PvP room: go back to the squad drawn at page load (solo / menu), instead of the room-seeded one. */
export const restoreSquad = () => { SQUAD.splice(0, SQUAD.length, ...SQUAD_HOME); restoreSeats(); };
/** PvP: every machine must show the SAME soldier (nation) in each slot, so the squad is drawn from the room id instead of Math.random. */
export function seedSquad(seed: number) {
  let a = (seed >>> 0) || 1; const rnd = () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; };
  const r = ALL_NATIONS.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
  SQUAD.splice(0, SQUAD.length, ...r.slice(0, PLAYERS));
  reseedSeats(seed ^ 0x9e3779b9);   // cùng seed phòng → mọi máy có cùng bố cục ghế quanh lửa
}
export { CALLSIGNS as NAMES, CHAT_LINES } from "./story";
// Ánh sáng ngoài trời (three >= r155, đơn vị vật lý). Tối/sáng quá thì chỉnh ở đây.
export const LIGHT = { ambient: 1.6, sun: 3.2, torch: 18, torchRange: 12, fogPlay: 0.0030, fogGhost: 0.0022 };

/* ───────────── Vũ khí ───────────── */
/** Chỉ 3 súng (như game tham khảo): súng ngắn · súng dài · súng ngắm — cộng lựu đạn (phím 4 hoặc G). */
export type GunId = "pistol" | "rifle" | "sniper";
export interface GunDef {
  id: GunId; name: string; icon: string;
  dmg: number; pellets: number;          // sát thương mỗi viên · số viên mỗi phát
  mag: number; reserve: number;          // băng đạn · đạn dự trữ
  rate: number; auto: boolean;           // phát/giây · giữ chuột để bắn liên thanh
  reload: number;                        // giây nạp đạn
  spread: number; bloom: number;         // độ toả đạn cơ bản · tối đa khi bắn liên tục (rad) — súng ngắm: 0 khi đã nhìn qua kính
  range: number; recoil: number;         // tầm bắn (m) · độ giật camera (rad/phát)
}
/** Chỉnh cân bằng súng ở đây. Phím 1..3 chọn theo thứ tự mảng này, phím 4 = lựu đạn. */
export const GUNS: GunDef[] = [
  { id: "pistol", name: "Pistol", icon: "🔫", dmg: 30, pellets: 1, mag: 12, reserve: 168, rate: 5, auto: false, reload: 1.6, spread: 0.006, bloom: 0.02, range: 70, recoil: 0.02 },
  { id: "rifle", name: "Long Gun (AK-47)", icon: "🔫", dmg: 22, pellets: 1, mag: 30, reserve: 420, rate: 9, auto: true, reload: 2.3, spread: 0.008, bloom: 0.045, range: 110, recoil: 0.016 },
  { id: "sniper", name: "Sniper Rifle", icon: "🎯", dmg: 100, pellets: 1, mag: 5, reserve: 20, rate: 0.9, auto: false, reload: 3.2, spread: 0.05, bloom: 0, range: 220, recoil: 0.09 },
];
/** Lựu đạn: pin = giây giữ chuột để giật chốt xong · draw = giây móc túi hông lấy lựu đạn · throwT = giây vung tay ném · speed/speedMax = vận tốc ném (giữ lâu sau khi rút chốt = ném xa hơn) */
export const GRENADE = { count: 6, fuse: 2.3, radius: 6.5, dmg: 140, speed: 12, speedMax: 18, gravity: 17, cooldown: 0.8, pin: 1, draw: 0.6, throwT: 0.35 };
/** Thời gian đổi súng (giây): cất súng cũ về dây đeo · tay đưa sang chỗ súng mới · rút súng mới ra trước ngực. */
export const SWAP = { stow: 0.2, reach: 0.1, draw: 0.3 };
/** Chiến đấu: đồng đội trúng đạn → ngất tạm thời (không lệch trạng thái on-chain). Chỉ GIÁN ĐIỆP giết thật (1 lần/lượt, qua contract). */
export const COMBAT = { pvpLethal: true, botHp: 100, stunTime: 6, reviveHp: 60, headMul: 2, playerHp: 120, botDmg: 0.4, grace: 2.5 };   // botDmg: sát thương Bot bắn lại = dmg súng × hệ số · grace: giây tính là 1 "lần" bắn nhầm (xả liên thanh không bị tính nhiều lần)

/* ───────────── Độ cao núi: gió rít + băng giá ───────────── */
/** Đơn vị = độ cao mặt đất (m). Trại lửa ≈ 12 · tuyết bắt đầu ≈ 46 · đỉnh cao nhất ≈ 76.
 *  Gió: bắt đầu nghe thấy từ windFrom, to dần tới tối đa ở windMax (sát đỉnh).
 *  Băng: từ frostFrom trở lên, ĐỨNG LÂU thì quần áo phủ băng trắng và màn hình mất màu dần vì lạnh. Tốc độ (phần/giây): rateLow ở frostFrom → rateHigh ở đỉnh;
 *  đi lại thì chậm lại (moveMul); xuống thấp hoặc ra gần lửa trại thì tan dần (warm / campWarm). */
export const ALTITUDE = { windFrom: 26, windMax: 96, frostFrom: 40, peak: 102, rateLow: 0.008, rateHigh: 0.035, moveMul: 0.35, warm: 0.05, campWarm: 0.14, campR: 9 };

/* ───────────── Bơi lặn (hồ + biển) ───────────── */
/** air: giây nín thở tối đa khi ĐẦU chìm dưới nước · drownDmg/drownTick: máu mất mỗi nhịp khi hết hơi (không bao giờ xuống dưới 1 máu) ·
 *  diveSpeed: m/s chìm xuống khi giữ Shift · riseSpeed: m/s tự nổi lên mặt nước · upSpeed: m/s khi giữ Space (trồi nhanh) · diveMove: hệ số tốc độ khi lặn (so với đi bộ). */
export const WATER = { air: 20, drownDmg: 6, drownTick: 0.6, diveSpeed: 2.4, riseSpeed: 2.4, upSpeed: 4.8, swimMove: 0.55, diveMove: 0.45 };

/* ───────────── Gió + tuyết thổi trên đỉnh núi ───────────── */
/** Độ cao mặt đất (m). Từ from: bắt đầu có hạt tuyết bay · tới full: gió mạnh nhất, tuyết dày nhất. count: số hạt tối đa · box: bán kính vùng hạt quanh người (m). */
export const BLIZZARD = { from: 34, full: 84, count: 1400, box: 36, windMin: 5, windMax: 22 };
