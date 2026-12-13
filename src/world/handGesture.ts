import * as THREE from "three";
import { reach, SH, e3, cl } from "./gunpose";

/**
 * CỬ CHỈ TAY CỦA NGƯỜI ĐỌC PHIẾU (cảnh tòa ở đống lửa) — tách riêng khỏi tribunal.ts để dễ chỉnh / test.
 *
 *  1) ĐẾM PHIẾU: tay TRÁI cầm xấp phiếu ở mép trái (ngón co ôm, ngón cái ấn giữ mặt giấy) · tay PHẢI mỗi nhịp làm đủ một vòng:
 *       với tới → KẸP mép phải tờ trên cùng bằng ngón cái + ngón trỏ → nhấc & lật tờ giấy sang trái (bản lề ở mép trái xấp) → nhả ngón (bật xòe) → rút tay về
 *       trong lúc tờ giấy trượt nhét xuống đáy xấp (xấp được "đếm" xong một tờ). Từng ngón có độ co riêng + nhịp rung nhẹ nên bàn tay không bao giờ đứng yên như khối.
 *  2) CHỈ TAY: khi có `at` (điểm cần chỉ, toạ độ THÂN người đọc) tay phải duỗi thẳng về hướng đó, ngón trỏ thẳng, ba ngón còn lại + ngón cái gập, nhấn từng nhịp;
 *       tay trái cầm xấp phiếu hạ xuống bên hông (hoặc buông nếu phiếu đã bỏ). Không còn giơ nắm đấm lên trời.
 * Toạ độ THÂN: chân y = 0, mặt nhìn +z, vai phải ở SH.r. Mọi tay được đặt bằng reach() (2 đốt xương + khớp cùi chỏ) và các ngón bằng lowPolyHand.set().
 */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const damp = (k: number, dt: number) => 1 - Math.exp(-k * dt);

/** Kích thước tờ phiếu + độ dày (tribunal.ts dựng xấp phiếu theo đúng số này). */
export const SHEET = { w: 0.27, d: 0.36, t: 0.0075 };
export type CountMood = "read" | "tense" | "shock" | "anger" | "hold";   // hold = cầm yên, không lật (lúc đọc thông báo)

/** Trạng thái cử chỉ của MỘT người đọc (giữ giữa các khung hình). */
export interface HandRig {
  cyc: number;                 // pha vòng lật tờ hiện tại 0..1
  rk: number;                  // 0 = đang đếm phiếu → 1 = đang chỉ tay (mượt)
  aim: THREE.Vector3;          // hướng chỉ đã làm mượt (toạ độ thân)
  aimInit: boolean;
  fl: number[]; fr: number[];  // ngón tay trái / phải đã làm mượt: [trỏ, giữa, áp út, út, cái]
}
export const newHandRig = (): HandRig => ({ cyc: 0, rk: 0, aim: V(0, 0, 1), aimInit: false, fl: [0.5, 0.55, 0.6, 0.65, 0.2], fr: [0.2, 0.25, 0.3, 0.35, 0.15] });

export interface PaperRef { g: THREE.Group; sheets: THREE.Mesh[] }   // sheets[0] = đáy xấp … sheets[n-1] = tờ trên cùng
export interface HandOpts {
  mood: CountMood;
  lift: number;                // nâng (+) / hạ (−) cả xấp phiếu (m)
  at: THREE.Vector3 | null;    // điểm cần chỉ (toạ độ thân) — null = không chỉ
  talk: boolean;
}

const _hold = V(), _tgt = V(), _d = V(), _c = V(), _o = V();
const _m = new THREE.Matrix4();
const ph = (u: number, a: number, b: number) => e3(cl(u, a, b));

/** Làm mượt từng ngón về giá trị đích rồi áp vào bàn tay đa giác. */
function fingers(arm: THREE.Object3D, cur: number[], want: number[], dt: number, k = 20) {
  const a = damp(k, dt); for (let i = 0; i < 5; i++) cur[i] += (want[i] - cur[i]) * a;
  const l = arm.userData.lph; if (l) l.set([cur[0], cur[1], cur[2], cur[3]], cur[4]);
}

export function ballotHands(armL: THREE.Object3D, armR: THREE.Object3D, rig: HandRig, P: PaperRef | null, tt: number, dt: number, o: HandOpts) {
  const mood = o.mood, N = P ? P.sheets.length : 0, TH = SHEET.t, topY = (N - 1) * TH;
  // ── chuyển giữa đếm phiếu ↔ chỉ tay ──
  rig.rk += ((o.at ? 1 : 0) - rig.rk) * damp(8, dt); const rk = e3(Math.min(1, Math.max(0, rig.rk))), pointing = rk > 0.5;
  // ── nhịp lật tờ: đọc nhanh vừa · căng thẳng chậm · giận dữ gấp; sốc thì khựng lại cầm chặt ──
  const period = mood === "read" ? 1.35 : mood === "tense" ? 2.3 : mood === "anger" ? 0.95 : 0;
  if (rk < 0.2) { if (period > 0) rig.cyc += dt / period; else if (rig.cyc > 0) rig.cyc += dt / 1.1; }   // hold / shock: không lật tờ mới nhưng cho tờ đang lật nốt cho xong
  if (rig.cyc >= 1) { rig.cyc = period > 0 ? rig.cyc - 1 : 0; if (P && P.sheets.length) P.sheets.unshift(P.sheets.pop()!); }   // tờ vừa lật nằm lại đáy xấp
  const u = rk >= 0.2 ? 0 : rig.cyc;
  const shake = mood === "shock" ? 0.011 : mood === "anger" ? 0.006 : mood === "tense" ? 0.0025 : 0.0012;

  // ── đặt cả xấp phiếu: trước ngực khi đọc, hạ sang hông trái khi chỉ tay ──
  const gS = P ? P.g : null;
  if (gS) {
    gS.position.set(
      lerp(0, -0.2, rk) + Math.sin(tt * 31) * shake,
      lerp(1.0 + o.lift, 0.99, rk) + Math.cos(tt * 27) * shake,
      lerp(0.53, 0.3, rk));
    gS.rotation.set(lerp(-0.75 - o.lift * 0.5, -0.3, rk), 0, lerp(0, 0.28, rk));
    gS.updateMatrix();
  }
  const toB = (x: number, y: number, z: number, out: THREE.Vector3) => out.set(x, y, z).applyMatrix4(gS ? gS.matrix : _m);

  // ── TAY TRÁI: giữ xấp ở mép trái, ngón co ôm, ngón cái ấn giữ; có nhịp "siết nhẹ" mỗi lần giấy được nhét xuống ──
  const lift01 = ph(u, 0.12, 0.2) * (1 - ph(u, 0.5, 0.62)), settle = ph(u, 0.72, 0.84) * (1 - ph(u, 0.92, 1));
  if (gS) toB(-0.15, 0.03 + 0.004 * settle, -0.1, _hold);
  else _hold.set(-0.27, 0.86, 0.1);
  reach(armL, SH.l, _hold);
  const t = tt;
  const tight = mood === "shock" ? 0.28 : mood === "anger" ? 0.14 : 0;
  const lw = (k: number, f: number) => Math.sin(t * f + k) * (mood === "shock" ? 0.05 : 0.025);   // mỗi ngón rung riêng một nhịp
  const left = gS ? [0.52 + tight + lw(0, 3.1) + settle * 0.12, 0.6 + tight + lw(1, 3.7) + settle * 0.1, 0.66 + tight + lw(2, 4.3), 0.7 + tight + lw(3, 5.1),
    0.22 + tight * 0.6 + lift01 * 0.34 + settle * 0.1 + lw(4, 2.3)]   // ngón cái ấn xuống tờ trên khi tay phải nhấc giấy lên
    : [0.85, 0.9, 0.95, 1.0, 0.6];                                      // không còn phiếu: nắm tay
  fingers(armL, rig.fl, left, dt);

  // ── TAY PHẢI ──
  const A1 = 2.0, KV = 0.85, ang0 = ph(u, 0.14, 0.5) * A1;
  const ang = u < 0.5 ? ang0 : u < 0.64 ? lerp(A1, Math.PI, ph(u, 0.5, 0.64)) : Math.PI + ph(u, 0.64, 0.92) * Math.PI;
  const tuck = ph(u, 0.64, 0.92), hingeY = lerp(topY, 0, tuck), HX = -SHEET.w / 2;
  const pinch = (ph(u, 0.06, 0.16) * (1 - ph(u, 0.5, 0.56))) * (mood === "anger" ? 1.15 : 1);   // 0 = mở · 1 = kẹp
  const preOpen = ph(u, 0, 0.07) * (1 - ph(u, 0.07, 0.15));                                  // xòe ngón trước khi kẹp
  // điểm đầu ngón chạm: mép phải tờ trên (a = 0) → đi theo mép tự do của tờ đang lật
  const gs = lerp(0.255, 0.17, ph(u, 0.14, 0.3));   // ngón "bò" dần vào phía trong tờ giấy khi nhấc → cung lật thấp hơn, tay không vọt lên sát mặt
  const cx = (a: number) => HX + gs * Math.cos(a), cy = (a: number) => hingeY + gs * KV * Math.sin(a) + 0.01;
  let fx: number, fy: number, fz = 0.02;
  const hx = 0.3 + Math.sin(t * 1.7) * 0.012, hy = topY + 0.035 + Math.sin(t * 2.3) * 0.01;   // vị trí "chờ" lơ lửng ngay phía phải xấp (thấp, không che mặt)
  if (mood === "shock") { fx = cx(0); fy = cy(0) - 0.01; }                                    // sốc: bấu chặt mép phải xấp
  else if (u < 0.14) { const k = ph(u, 0, 0.14); fx = lerp(hx, cx(0), k); fy = lerp(hy, cy(0), k) + Math.sin(k * Math.PI) * 0.025; }
  else if (u < 0.5) { fx = cx(ang); fy = cy(ang); fz = 0.02 + Math.sin(ph(u, 0.14, 0.5) * Math.PI) * 0.03; }
  else { const k = ph(u, 0.5, 0.82); fx = lerp(cx(A1), hx, k); fy = lerp(cy(A1), hy, k) + Math.sin(k * Math.PI) * 0.03; }
  if (gS) toB(fx, fy, fz, _c); else _c.set(0.2, 1.0, 0.3);
  // bàn tay đặt theo LÒNG BÀN TAY: lùi lại dọc theo cẳng tay để đầu ngón rơi đúng chỗ kẹp
  _d.copy(_c).sub(SH.r); const dist = _d.length(); _d.divideScalar(dist || 1);
  _tgt.copy(_c).addScaledVector(_d, -Math.min(0.25, dist * 0.45));
  // khi chỉ tay: duỗi thẳng về điểm `at`
  if (o.at) {
    _o.copy(o.at).sub(SH.r); const dd = _o.length(); _o.divideScalar(dd || 1);
    if (!rig.aimInit) { rig.aim.copy(_o); rig.aimInit = true; } else rig.aim.lerp(_o, damp(10, dt)).normalize();
    const jab = Math.pow(Math.max(0, Math.sin(tt * 6.2)), 2) * 0.03 + Math.sin(tt * 37) * 0.004 * (mood === "anger" ? 1.4 : 1);   // nhấn tay từng nhịp theo lời quát
    const ext = Math.min(0.585, Math.max(0.27, dd - 0.1)) + jab;
    _c.copy(SH.r).addScaledVector(rig.aim, ext); _tgt.lerp(_c, rk);
  } else rig.aimInit = false;
  reach(armR, SH.r, _tgt);

  const rw = (k: number, f: number) => Math.sin(t * f + k) * 0.035;
  const idle = [0.2 + rw(0, 3.3), 0.27 + rw(1, 4.1), 0.36 + rw(2, 3.7), 0.42 + rw(3, 4.9), 0.16 + rw(4, 2.9)];
  const open = [0.04, 0.07, 0.1, 0.16, 0.0], pin = [0.5, 0.42, 0.5, 0.58, 0.62];
  const grab = [0.78, 0.84, 0.9, 0.95, 0.5];
  let right = idle.map((v, i) => lerp(lerp(v, pin[i], pinch), open[i], preOpen * 0.8));
  if (mood === "shock") right = grab.map((v, i) => v + Math.sin(t * 29 + i) * 0.05);
  if (mood === "anger") right = right.map((v, i) => v + Math.sin(t * 17 + i * 1.3) * 0.03);
  const pt = [0.0, 1.0, 1.04, 1.08, 0.66];   // trỏ thẳng · giữa/áp út/út gập chặt · ngón cái ép vào
  if (o.at) right = right.map((v, i) => lerp(v, pt[i], rk));
  fingers(armR, rig.fr, right, dt, o.at ? 26 : 24);

  // ── TỜ GIẤY ──
  if (!P) return;
  P.sheets.forEach((s, k) => {
    const j = (s.userData.j as [number, number, number] | undefined) ?? [0, 0, 0], top = k === N - 1;
    if (top && u > 0.001 && mood !== "shock" && !pointing) {
      const bend = Math.sin(Math.min(1, ph(u, 0.14, 0.5)) * Math.PI) * 0.12;   // mép giấy cong theo lực kẹp
      s.position.set(HX + (SHEET.w / 2) * Math.cos(ang), hingeY + (SHEET.w / 2) * KV * Math.sin(ang), j[1]);
      s.rotation.set(bend, 0, ang);
    } else {
      s.position.set(j[0], (k + (u >= 0.64 && !top ? tuck : 0)) * TH, j[1]); s.rotation.set(0, j[2], 0);
    }
  });
}

/* ───── xấp phiếu: 9 tờ, mỗi tờ có sẵn mấy dòng chữ trên mặt trên (nên lật tờ nào thì chữ đi theo tờ đó) ───── */
const PM = new Map<number, THREE.MeshStandardMaterial>();
const pm = (c: number) => { let m = PM.get(c); if (!m) { m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.95 }); PM.set(c, m); } return m; };
const SHEET_GEO = new THREE.BoxGeometry(SHEET.w, 0.006, SHEET.d), INK_GEO = [new THREE.BoxGeometry(0.2, 0.002, 0.012), new THREE.BoxGeometry(0.14, 0.002, 0.012)];
export function buildPapers(n = 9): PaperRef {
  const g = new THREE.Group(), sheets: THREE.Mesh[] = [];
  for (let k = 0; k < n; k++) {
    const s = new THREE.Mesh(SHEET_GEO, pm(k % 2 ? 0xf1ead2 : 0xfaf4de)); s.castShadow = true;
    const jx = (Math.random() - 0.5) * 0.012, jz = (Math.random() - 0.5) * 0.012, ry = (Math.random() - 0.5) * 0.12;
    s.userData.j = [jx, jz, ry]; s.position.set(jx, k * SHEET.t, jz); s.rotation.y = ry;
    for (const [z, gi, c] of [[-0.1, 0, 0x2b2b2b], [-0.03, 0, 0x2b2b2b], [0.05, 1, 0xb02020]] as [number, number, number][]) { const ink = new THREE.Mesh(INK_GEO[gi], pm(c)); ink.position.set(0, 0.004, z); s.add(ink); }
    g.add(s); sheets.push(s);
  }
  return { g, sheets };
}

/** Trả mọi tờ về vị trí xếp ngay ngắn (khi bỏ phiếu xuống). */
export function squareSheets(P: PaperRef) {
  P.sheets.forEach((s, k) => { const j = (s.userData.j as [number, number, number] | undefined) ?? [0, 0, 0]; s.position.set(j[0], k * SHEET.t, j[1]); s.rotation.set(0, j[2], 0); });
}
