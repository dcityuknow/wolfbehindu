import * as THREE from "three";
import type { Look } from "../../profile/types";
import { T } from "../../world/smooth";
import type { FaceCtx, ItemMeta } from "../types";
import { DZ, X0, arms, bridge, closedTube, lens, loopPts, openTube } from "./_kit";

/** Kính Độc Xà — thân rắn lục vằn quấn quanh hai tròng, đầu rắn mắt vàng nanh trắng lưỡi đỏ chẻ ngay trên sống mũi, nọc độc nhỏ giọt từ khung. */
export const meta: ItemMeta = { id: "face.snake", slot: "face", tokenId: 134, rarity: "epic", vi: "Kính Độc Xà Trong Suốt", en: "Venom Serpent Glasses" };
export const look: Look = { t: "def", def: { face: { kind: "item", id: meta.id, c: 0x2fb23c } } };

export function build(c: FaceCtx) {
  const { M, E, GL, yE } = c, a = 1.34, b = 1.06;
  const hz = c.surfZ(0, yE + 1.2) + DZ + 0.35;
  for (const s of [-1, 1]) {
    const cx = s * X0;
    // thân rắn: vằn ngang đổi màu theo góc, bụng (nửa dưới) sáng hơn
    const skin = (x: number, y: number) => { const band = Math.floor(((Math.atan2(y - yE, x - cx) + Math.PI) / (Math.PI * 2)) * 26) % 2; return y < yE - 0.1 ? (band ? 0xb6e070 : 0x86bc4a) : band ? 0x2fb23c : 0x1a7428; };
    M.add(closedTube(loopPts(c, cx, yE, a, b, 2), 0.23, 7), (x, y) => skin(x, y));
    lens(c, GL, cx, yE, a - 0.12, b - 0.12, 0x70ff80, 2, DZ, 0.12);
    // cổ rắn nối từ đầu xuống đỉnh khung
    const top = c.V(cx - s * 0.1, yE + b, c.surfZ(cx, yE + b) + DZ + 0.05);
    M.add(openTube([c.V(s * 0.22, yE + 1.12, hz - 0.05), c.V(s * 0.75, yE + 1.35, hz - 0.1), top], 0.2, 6), (x, y) => skin(x, y + 0.3));
    // nọc độc nhỏ giọt từ đáy khung
    for (const [ang, len] of [[-1.9, 0.75], [-1.2, 0.5]] as const) {
      const px = cx + Math.cos(ang) * (a + 0.02), py = yE + Math.sin(ang) * (b + 0.02), pz = c.surfZ(px, py) + DZ + 0.05;
      E.add(openTube([c.V(px, py, pz), c.V(px, py - len * 0.5, pz + 0.04), c.V(px, py - len, pz + 0.05)], 0.05, 4), 0x7dff2e);
      E.add(new THREE.SphereGeometry(0.1, 8, 6), 0xb6ff5a, T(px, py - len - 0.08, pz + 0.05, 0, 0, 0, 1, 1.4, 1));
    }
  }
  // đầu rắn trên sống mũi
  const hy = yE + 1.2, hm = T(0, hy, hz, 0.28, 0, 0);
  M.add(new THREE.SphereGeometry(0.62, 18, 12), (x, y) => (y > hy + 0.05 ? 0x2fb23c : 0xb6e070), hm.clone().multiply(T(0, 0, 0.15, 0, 0, 0, 0.95, 0.72, 1.4)));
  M.add(new THREE.SphereGeometry(0.2, 8, 6), 0x1a7428, hm.clone().multiply(T(0.38, 0.28, 0.0)));
  M.add(new THREE.SphereGeometry(0.2, 8, 6), 0x1a7428, hm.clone().multiply(T(-0.38, 0.28, 0.0)));
  for (const s of [-1, 1]) {
    E.add(new THREE.SphereGeometry(0.14, 10, 8), 0xffe030, hm.clone().multiply(T(s * 0.36, 0.3, 0.12)));
    M.add(new THREE.BoxGeometry(0.05, 0.2, 0.05), 0x0a0a0a, hm.clone().multiply(T(s * 0.36, 0.3, 0.25)));         // đồng tử khe
    M.add(new THREE.ConeGeometry(0.06, 0.32, 6), 0xffffff, hm.clone().multiply(T(s * 0.2, -0.32, 0.78, Math.PI, 0, 0)));   // nanh
    E.add(openTube([c.V(s * 0.04, hy - 0.4, hz + 0.95), c.V(s * 0.12, hy - 0.55, hz + 1.3), c.V(s * 0.3, hy - 0.62, hz + 1.55)], 0.03, 3), 0xe0203a);   // hai nhánh lưỡi
  }
  E.add(openTube([c.V(0, hy - 0.3, hz + 0.8), c.V(0, hy - 0.42, hz + 1.0), c.V(0, hy - 0.5, hz + 1.2)], 0.04, 3), 0xe0203a);   // gốc lưỡi
  bridge(c, 0x1a7428, 0.12, 0.05);
  arms(c, 0x1f8a2e, 0.15, 1.45, 0x7dff2e);
}
