import * as THREE from "three";
import type { Look } from "../../profile/types";
import type { FaceCtx, ItemMeta } from "../types";
import { DZ, X0, arms, bridge, closedTube, hsl, lens, loopPts, openTube } from "./_kit";

/** Kính Thôi Miên — gọng tím neon, tròng tối với đường XOẮN ỐC hai nhánh đổi màu cầu vồng từ tâm ra rìa. */
export const meta: ItemMeta = { id: "face.hypno", slot: "face", tokenId: 132, rarity: "epic", vi: "Kính Thôi Miên Trong Suốt", en: "Hypnotic Spiral Glasses" };
export const look: Look = { t: "def", def: { face: { kind: "item", id: meta.id, c: 0xb04aff } } };

export function build(c: FaceCtx) {
  const { M, E, yE } = c, a = 1.32, b = 1.2;
  for (const s of [-1, 1]) {
    const cx = s * X0;
    M.add(closedTube(loopPts(c, cx, yE, a, b, 2), 0.2), 0x3a1a6a);
    E.add(closedTube(loopPts(c, cx, yE, a + 0.02, b + 0.02, 2, DZ + 0.1), 0.06), 0xff4ad0);
    lens(c, M, cx, yE, a - 0.1, b - 0.1, 0x120626, 2, DZ - 0.02, 0.1);                 // nền tròng tối
    const hue = (x: number, y: number) => hsl(0.72 + Math.hypot(x - cx, (y - yE) * (a / b)) * 0.34, 0.95, 0.6);
    for (const arm of [0, Math.PI]) {                                                   // hai nhánh xoắn ốc
      const pts: THREE.Vector3[] = [], turns = 2.5;
      for (let i = 0; i <= 56; i++) {
        const u = i / 56, r = 0.06 + (a - 0.3) * u, t = arm + u * turns * Math.PI * 2 * s, x = cx + Math.cos(t) * r, y = yE + Math.sin(t) * r * (b / a);
        pts.push(c.V(x, y, c.surfZ(x, y) + DZ + 0.12));
      }
      E.add(openTube(pts, 0.062, 4), (x, y) => hue(x, y));
    }
  }
  bridge(c, 0x3a1a6a, 0.12);
  arms(c, 0x3a1a6a, 0.13, 1.4, 0xff4ad0);
}
