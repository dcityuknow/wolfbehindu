import * as THREE from "three";
import type { Look } from "../../profile/types";
import { T, rbox } from "../../world/smooth";
import type { FaceCtx, ItemMeta } from "../types";
import { DZ, X0, openTube, rad } from "./_kit";

/** Kính Steampunk Pha Lê — hai ống kính đồng thau dày, viền đồng + đinh tán, tròng hổ phách lồi, bánh răng, dây da quấn quanh đầu và ống hơi nước. */
export const meta: ItemMeta = { id: "face.steampunk", slot: "face", tokenId: 131, rarity: "rare", vi: "Kính Steampunk Pha Lê", en: "Steampunk Crystal Goggles" };
export const look: Look = { t: "def", def: { face: { kind: "item", id: meta.id, c: 0xc8943c } } };

const BRASS = 0xc8943c, COPPER = 0x9a5a28, DARK = 0x4a3016, LEATHER = 0x3a2414;

function cog(c: FaceCtx, m: THREE.Matrix4, R: number, teeth: number) {
  c.M.add(new THREE.CylinderGeometry(R, R, 0.14, 16).rotateX(Math.PI / 2), COPPER, m);
  for (let i = 0; i < teeth; i++) { const t = (i / teeth) * Math.PI * 2; c.M.add(rbox(R * 0.42, R * 0.4, 0.14, 0.03, 1), COPPER, m.clone().multiply(T(Math.cos(t) * R * 1.02, Math.sin(t) * R * 1.02, 0, 0, 0, t))); }
  c.M.add(new THREE.CylinderGeometry(R * 0.28, R * 0.28, 0.2, 10).rotateX(Math.PI / 2), DARK, m.clone().multiply(T(0, 0, 0.03)));
}

export function build(c: FaceCtx) {
  const { M, GL, E, yE } = c, R = 1.36, L = 0.95;
  for (const s of [-1, 1]) {
    const cx = s * X0, zc = c.surfZ(cx, yE) + DZ + 0.18, m = T(cx, yE, zc, 0, s * 0.22, 0);
    const at = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => m.clone().multiply(T(x, y, z, rx, ry, rz, sx, sy, sz));
    M.add(new THREE.CylinderGeometry(R, R, L, 30, 1, true).rotateX(Math.PI / 2), (x, y) => { const f = 1.0 + 0.25 * Math.max(0, (y - yE) / R); return (Math.min(255, Math.round(0xe4 * f)) << 16) | (Math.min(255, Math.round(0xb0 * f)) << 8) | Math.min(255, Math.round(0x50 * f)); }, at());   // ống đồng thau
    for (const z of [L / 2, -L / 2]) M.add(new THREE.TorusGeometry(R, 0.14, 8, 32), COPPER, at(0, 0, z));          // hai gờ đồng
    M.add(new THREE.TorusGeometry(R * 0.72, 0.05, 6, 28), DARK, at(0, 0, L / 2 + 0.06));                              // vòng chỉnh tiêu
    GL.add(new THREE.SphereGeometry(R * 0.93, 26, 16), 0xffc470, at(0, 0, L / 2 - 0.2, 0, 0, 0, 1, 1, 0.3));          // tròng hổ phách lồi
    E.add(new THREE.TorusGeometry(R * 0.55, 0.035, 4, 20, 1.1), 0xfff0c0, at(-R * 0.1, R * 0.05, L / 2 + 0.2, 0, 0, 2.2));   // vệt sáng phản chiếu
    for (let i = 0; i < 12; i++) { const t = (i / 12) * Math.PI * 2; M.add(new THREE.SphereGeometry(0.1, 7, 5), 0xf0cc78, at(Math.cos(t) * (R + 0.02), Math.sin(t) * (R + 0.02), L / 2)); }   // đinh tán
    cog(c, at(s * 1.0, 1.0, L / 2 + 0.12), s > 0 ? 0.5 : 0.36, s > 0 ? 9 : 7);                                       // bánh răng trên mép ngoài
    // dây da từ ống kính vòng ra sau đầu
    const sx = cx + s * (R + 0.1);
    M.add(openTube([c.V(sx, yE, c.surfZ(sx, yE) + DZ - 0.1), c.surf(yE + 0.15, s * rad(88), 0.38), c.surf(yE + 0.3, s * rad(120), 0.5), c.surf(yE + 0.4, s * rad(150), 0.55), c.surf(yE + 0.45, s * rad(176), 0.55)], 0.3, 6), LEATHER);
    M.add(rbox(0.5, 0.7, 0.42, 0.1, 2), BRASS, T(...(c.surf(yE + 0.2, s * rad(95), 0.5).toArray() as [number, number, number])));   // khoá dây
  }
  M.add(rbox(0.9, 0.55, 0.5, 0.15, 2), BRASS, T(0, yE + 0.05, c.surfZ(0, yE) + DZ + 0.2));                             // cầu mũi đồng thau
  // ống hơi nước: từ ống kính trái lên trán, kết thúc bằng van tròn
  const p0 = c.V(-X0 - 0.9, yE + 1.15, c.surfZ(-X0 - 0.9, yE + 1.15) + DZ + 0.6), p1 = c.V(-1.7, yE + 2.1, c.surfZ(-1.7, yE + 2.1) + DZ + 0.5), p2 = c.surf(yE + 2.55, -rad(14), 0.55);
  M.add(openTube([p0, p1, p2], 0.16, 6), COPPER);
  M.add(new THREE.CylinderGeometry(0.3, 0.3, 0.3, 12).rotateX(Math.PI / 2), BRASS, T(p2.x, p2.y, p2.z + 0.1)); E.add(new THREE.SphereGeometry(0.1, 8, 6), 0xffe8a8, T(p2.x, p2.y, p2.z + 0.3));
}
