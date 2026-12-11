import * as THREE from "three";
import type { Look } from "../../profile/types";
import { T, rbox } from "../../world/smooth";
import type { FaceCtx, ItemMeta } from "../types";
import { DZ, X0, arms, bridge, closedTube, hsl, lens, loopPts, mixHex, openTube, rad } from "./_kit";

/** Kính Pha Lê Vô Cực — khung pha lê đổi màu cầu vồng quanh vòng, tròng trong suốt ánh bảy sắc, hai CÁNH thiên thần trắng ở mép ngoài, tinh thể lấp lánh bay quanh. */
export const meta: ItemMeta = { id: "face.prism", slot: "face", tokenId: 135, rarity: "legendary", vi: "Kính Pha Lê Vô Cực", en: "Infinity Prism Glasses" };
export const look: Look = { t: "def", def: { face: { kind: "item", id: meta.id, c: 0xffffff } } };

export function build(c: FaceCtx) {
  const { M, E, GL, yE } = c, a = 1.36, b = 1.12;
  for (const s of [-1, 1]) {
    const cx = s * X0;
    const rainbow = (x: number, y: number) => hsl(Math.atan2(y - yE, x - cx) / (Math.PI * 2) + 0.5 + (s > 0 ? 0 : 0.25), 0.85, 0.66);
    M.add(closedTube(loopPts(c, cx, yE, a, b, 2), 0.19, 7), (x, y) => rainbow(x, y));
    E.add(closedTube(loopPts(c, cx, yE, a + 0.06, b + 0.06, 2, DZ + 0.1), 0.035), (x, y) => mixHex(rainbow(x, y), 0xffffff, 0.55));
    lens(c, GL, cx, yE, a - 0.1, b - 0.1, (x) => hsl(0.5 + ((x - cx) / a) * 0.28, 0.7, 0.8), 2, DZ + 0.02, 0.18);
    const arc: THREE.Vector3[] = [];   // vệt sáng phản chiếu
    for (let i = 0; i <= 10; i++) { const t = rad(105 + i * 7), x = cx + Math.cos(t) * a * 0.7, y = yE + Math.sin(t) * b * 0.7; arc.push(c.V(x, y, c.surfZ(x, y) + DZ + 0.22)); }
    E.add(openTube(arc, 0.04, 4), 0xffffff);
    // tinh thể trên khung
    for (const [ang, r] of [[rad(90), 0.3], [rad(205 + (s > 0 ? 0 : -50)), 0.24], [rad(-80), 0.26]] as const) {
      const x = cx + Math.cos(ang) * (a + 0.08), y = yE + Math.sin(ang) * (b + 0.08);
      M.add(new THREE.OctahedronGeometry(r, 0), hsl(ang / 6 + 0.3, 0.8, 0.72), T(x, y, c.surfZ(x, y) + DZ + 0.2, 0.3, ang, 0, 1, 1.5, 0.8));
    }
    // CÁNH: 5 lông vũ xoè ra từ mép ngoài, xếp tầng, hơi chếch về sau
    const bx = s * (X0 + a + 0.15), by = yE + 0.3, bz = c.surfZ(bx - s * 0.3, by) + DZ - 0.1;
    for (let k = 0; k < 5; k++) {
      const L = 3.0 - k * 0.38, ang = rad(8 + k * 15);
      const geo = rbox(L, 0.42 - k * 0.025, 0.12, 0.05, 2).translate(s * L / 2, 0, 0);
      M.add(geo, (x, y, z) => mixHex(0xffffff, hsl(k * 0.14 + 0.5, 0.7, 0.86), clampT((Math.abs(x - bx) / L) * 0.7)), T(bx, by + k * 0.08, bz - k * 0.05, 0, s * 0.42, s * ang));
    }
    // vầng sáng + tinh thể bay quanh cánh
    E.add(new THREE.OctahedronGeometry(0.16, 0), 0x9ff4ff, T(s * 5.2, yE + 1.9, bz - 0.6, 0.4, 0.4, 0));
    E.add(new THREE.OctahedronGeometry(0.12, 0), 0xffb0f0, T(s * 6.0, yE + 0.8, bz - 1.2, 0.2, 0.9, 0));
    E.add(new THREE.OctahedronGeometry(0.14, 0), 0xfff0a0, T(s * 4.6, yE - 0.9, bz - 0.9, 0.7, 0.2, 0));
  }
  bridge(c, 0xe8f4ff, 0.11, 0.2);
  arms(c, 0xe8f4ff, 0.12, 1.5, 0xffffff);
}
const clampT = (x: number) => Math.min(1, Math.max(0, x));
