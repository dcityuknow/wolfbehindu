import * as THREE from "three";
import type { Look } from "../../profile/types";
import { T, rbox } from "../../world/smooth";
import type { FaceCtx, ItemMeta } from "../types";
import { DZ, X0, arms, bridge, closedTube, lens, loopPts } from "./_kit";

/** Kính Matrix — gọng đen vuông mảnh, tròng xanh lục trong suốt, bên trong là những cột mã xanh rơi như màn hình Matrix. */
export const meta: ItemMeta = { id: "face.matrix", slot: "face", tokenId: 133, rarity: "epic", vi: "Kính Matrix Trong Suốt", en: "Matrix Code Glasses" };
export const look: Look = { t: "def", def: { face: { kind: "item", id: meta.id, c: 0x20ff60 } } };

export function build(c: FaceCtx) {
  const { M, E, GL, yE } = c, a = 1.38, b = 0.88;
  for (const s of [-1, 1]) {
    const cx = s * X0;
    M.add(closedTube(loopPts(c, cx, yE, a, b, 5, DZ, 48), 0.16), 0x07100a);
    E.add(closedTube(loopPts(c, cx, yE, a - 0.12, b - 0.12, 5, DZ + 0.1, 48), 0.04), 0x2dff6a);
    lens(c, GL, cx, yE, a - 0.1, b - 0.1, 0x20ff60, 5, DZ, 0.08);
    // mã rơi: 7 cột, mỗi cột 3 đoạn sáng dần về phía đầu cột (dưới cùng)
    for (let i = 0; i < 7; i++) {
      const x = cx + (-a * 0.78 + (i / 6) * a * 1.56), top = yE + b * 0.62 - (((i * 53 + (s > 0 ? 17 : 0)) % 7) / 7) * 0.45, z = c.surfZ(x, yE) + DZ + 0.09;
      [0x1a9a3c, 0x4dff7a, 0xcaffd4].forEach((col, k) => E.add(rbox(0.11, 0.3, 0.04, 0.02, 1), col, T(x, top - 0.34 * k, z)));
    }
  }
  bridge(c, 0x07100a, 0.1, 0.1);
  arms(c, 0x07100a, 0.12, 1.45, 0x2dff6a);
}
