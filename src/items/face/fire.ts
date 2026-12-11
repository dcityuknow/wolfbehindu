import * as THREE from "three";
import type { Look } from "../../profile/types";
import { T } from "../../world/smooth";
import type { FaceCtx, ItemMeta } from "../types";
import { DZ, X0, arms, bridge, closedTube, lens, loopPts, mixHex, clamp01, rad } from "./_kit";

/** Kính Lửa Thần — gọng than hồng, rìa rực cháy, tròng cam trong suốt, ngọn lửa bốc lên quanh hai mắt + vài đốm tàn bay. */
export const meta: ItemMeta = { id: "face.fire", slot: "face", tokenId: 128, rarity: "epic", vi: "Kính Lửa Thần Trong Suốt", en: "Transparent Firegod Glasses" };
export const look: Look = { t: "def", def: { face: { kind: "item", id: meta.id, c: 0xff5a14 } } };

const flameCol = (bx: number, by: number, dx: number, dy: number, h: number) => (x: number, y: number) => {
  const t = clamp01(((x - bx) * dx + (y - by) * dy) / h);
  return t < 0.5 ? mixHex(0xff2a08, 0xff9a1c, t / 0.5) : mixHex(0xff9a1c, 0xffee80, (t - 0.5) / 0.5);
};

export function build(c: FaceCtx) {
  const { M, E, GL, yE } = c, a = 1.3, b = 1.02;
  for (const s of [-1, 1]) {
    const cx = s * X0;
    M.add(closedTube(loopPts(c, cx, yE, a, b, 2.2), 0.17), 0x8a1a08);                                // khung than hồng
    E.add(closedTube(loopPts(c, cx, yE, a - 0.02, b - 0.02, 2.2, DZ + 0.09), 0.065), 0xffb030);       // viền cháy sáng
    lens(c, GL, cx, yE, a - 0.1, b - 0.1, (x, y) => mixHex(0xffe0a0, 0xff7a20, clamp01((yE - y) / 1.1 + 0.4)), 2.2, DZ + 0.03, 0.22);
    // lưỡi lửa dọc nửa trên của khung (cao thấp so le)
    for (let k = 0; k < 8; k++) {
      const th = rad(18 + k * 20.5), dx = Math.cos(th), dy = Math.sin(th), h = 0.75 + 0.6 * (((k * 37 + (s > 0 ? 3 : 0)) % 5) / 4);
      const px = cx + dx * (a + 0.05), py = yE + dy * (b + 0.05), pz = c.surfZ(px, py) + DZ + 0.02;
      const bx = px - dx * 0.08, by = py - dy * 0.08, f = flameCol(bx, by, dx, dy, h);
      E.add(new THREE.ConeGeometry(0.3 - 0.015 * (k % 3), h, 7), (x, y) => f(x, y), T(px + dx * h * 0.42, py + dy * h * 0.42, pz, -0.22, 0, th - Math.PI / 2));
    }
    // ngọn lửa cao ở lông mày, hất ra ngoài
    for (const [ox, oy, h, tilt] of [[0.9, 1.25, 1.5, -0.2], [1.8, 1.05, 1.15, -0.5]] as const) {
      const px = cx + s * (ox - 0.9) * 0.6, py = yE + oy, pz = c.surfZ(px, py) + DZ, f = flameCol(px, py - h / 2, 0, 1, h);
      E.add(new THREE.ConeGeometry(0.34, h, 7), (x, y) => f(x, y), T(px, py + h * 0.25, pz, -0.2, 0, s * tilt));
    }
    // tàn lửa bay
    for (let k = 0; k < 3; k++) { const px = cx + s * (0.6 + k * 0.7), py = yE + 2.0 + k * 0.45, pz = c.surfZ(px, Math.min(py, 5)) + DZ + 0.5; E.add(new THREE.OctahedronGeometry(0.1 + 0.03 * k, 0), k % 2 ? 0xffd24a : 0xff6a1a, T(px, py, pz, k, k * 2, 0)); }
  }
  bridge(c, 0x8a1a08);
  arms(c, 0x6a1406, 0.13, 1.3, 0xff8a20);
}
