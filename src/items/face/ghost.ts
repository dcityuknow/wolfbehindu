import * as THREE from "three";
import type { Look } from "../../profile/types";
import { T } from "../../world/smooth";
import type { FaceCtx, ItemMeta } from "../types";
import { DZ, X0, arms, bridge, closedTube, lens, loopPts, openTube } from "./_kit";

/** Kính Ma Nhãn — gọng tím ma quái, tròng trong suốt, trong mỗi tròng là MỘT CON MẮT thật (tròng trắng, mống tím, đồng tử, tia máu), khói ma bay ra từ khung. */
export const meta: ItemMeta = { id: "face.ghost", slot: "face", tokenId: 130, rarity: "legendary", vi: "Kính Ma Nhãn Trong Suốt", en: "Phantom Eyeball Glasses" };
export const look: Look = { t: "def", def: { face: { kind: "item", id: meta.id, c: 0x7a3ad8 } } };

export function build(c: FaceCtx) {
  const { M, E, GL, yE } = c, a = 1.36, b = 1.18;
  for (const s of [-1, 1]) {
    const cx = s * X0, zc = c.surfZ(cx, yE) + DZ;
    M.add(closedTube(loopPts(c, cx, yE, a, b, 2), 0.19), 0x5a2ab0);
    E.add(closedTube(loopPts(c, cx, yE, a + 0.12, b + 0.12, 2, DZ + 0.04), 0.05), 0xb890ff);
    lens(c, GL, cx, yE, a - 0.1, b - 0.1, 0xd8c8ff, 2, DZ, 0.15);
    // nhãn cầu: tròng trắng + mống mắt + đồng tử + điểm sáng + vài tia máu
    M.add(new THREE.SphereGeometry(0.74, 20, 14), 0xf6f2ff, T(cx, yE, zc + 0.12, 0, 0, 0, 1, 1, 0.78));
    M.add(new THREE.SphereGeometry(0.36, 16, 10), (x, y) => (Math.hypot(x - cx, y - yE) > 0.22 ? 0x6a2ad8 : 0x9a60ff), T(cx, yE, zc + 0.46, 0, 0, 0, 1, 1, 0.5));
    M.add(new THREE.SphereGeometry(0.17, 12, 8), 0x0a0414, T(cx, yE, zc + 0.6, 0, 0, 0, 1, 1, 0.6));
    E.add(new THREE.SphereGeometry(0.07, 8, 6), 0xffffff, T(cx - s * 0.1, yE + 0.12, zc + 0.68));
    for (const ang of [0.5, 2.2, 3.7, 5.2]) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < 4; i++) { const r = 0.7 - i * 0.1, x = cx + Math.cos(ang + i * 0.12) * r, y = yE + Math.sin(ang + i * 0.12) * r; pts.push(c.V(x, y, zc + 0.12 + 0.78 * Math.sqrt(Math.max(0, 0.74 * 0.74 - r * r)) + 0.02)); }
      M.add(openTube(pts, 0.022, 3), 0xd03a58);
    }
    // khói ma bay lên từ mép ngoài
    for (const [dy, len] of [[0.5, 1.6], [-0.1, 1.2]] as const) {
      const ox = cx + s * (a + 0.1), oy = yE + dy;
      E.add(openTube([c.V(ox, oy, c.surfZ(ox, oy) + DZ + 0.1), c.V(ox + s * 0.5, oy + len * 0.4, c.surfZ(ox, oy) + DZ + 0.4), c.V(ox + s * 0.2, oy + len * 0.8, c.surfZ(ox, oy) + DZ + 0.5), c.V(ox + s * 0.6, oy + len, c.surfZ(ox, oy) + DZ + 0.3)], 0.06, 4), 0xc8a8ff);
    }
  }
  bridge(c, 0x5a2ab0, 0.12);
  arms(c, 0x5a2ab0, 0.13, 1.45, 0xb890ff);
}
