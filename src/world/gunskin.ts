import * as THREE from "three";
import type { GunSkin } from "../profile/types";
import { applyGunSurface } from "./gunmat";
import { SMAT } from "./gunsmooth";
import { attachGunFx } from "./weaponFx";

/**
 * Skin súng = ĐỔI MÀU đỉnh theo nhóm màu của gunsmooth.ts (ốp tay/báng ô-liu · điểm nhấn vàng · thân đen · thép). Không đổi hình, kích thước, nòng, chỗ nắm — nên
 * tư thế tay, nạp đạn, giật, camera không đổi. Giữ bản màu gốc trong mesh.userData.origCol nên áp lại nhiều lần / gỡ skin đều đúng.
 */
const GROUPS: { key: Exclude<keyof GunSkin, "model" | "fx">; refs: number[] }[] = [
  { key: "furniture", refs: [0x56663f, 0x46543a] },
  { key: "accent", refs: [0xffc933] },
  { key: "body", refs: [0x1c1d21, 0x2b2d33, 0x383b42, 0x121316] },
  { key: "steel", refs: [0x8d929b] },
];
const lin = (h: number) => new THREE.Color().setHex(h);
const REF = GROUPS.map((g) => g.refs.map((h) => { const c = lin(h); return { r: c.r, g: c.g, b: c.b, l: 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b }; }));
const TOL2 = 0.0012;

export function applyGunSkin(root: THREE.Object3D, skin: GunSkin | null | undefined) {
  const tg = skin ? GROUPS.map((g) => { const h = skin[g.key]; if (h === undefined) return null; const c = lin(h); return { r: c.r, g: c.g, b: c.b, l: 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b }; }) : null;
  root.traverse((o) => {
    const m = o as THREE.Mesh, geo = m.geometry as THREE.BufferGeometry | undefined, col = geo?.attributes?.color as THREE.BufferAttribute | undefined;
    if (!m.isMesh || !col || m.userData.noSkin) return;   // noSkin: tay áo góc thứ nhất nằm trong nhóm súng nhưng không phải súng
    if (!m.userData.origCol) { if (!tg) return; m.userData.origCol = (col.array as Float32Array).slice(); }
    const orig = m.userData.origCol as Float32Array, out = col.array as Float32Array;
    out.set(orig);
    if (tg) for (let i = 0; i < col.count; i++) {
      const r = orig[i * 3], g = orig[i * 3 + 1], b = orig[i * 3 + 2];
      for (let k = 0; k < GROUPS.length; k++) {
        const t = tg[k]; if (!t) continue;
        for (const ref of REF[k]) {
          const d = (r - ref.r) ** 2 + (g - ref.g) ** 2 + (b - ref.b) ** 2;
          if (d < TOL2) { const f = Math.min(2.2, Math.max(0.35, (0.2126 * r + 0.7152 * g + 0.0722 * b) / Math.max(1e-4, REF[k][0].l))); out[i * 3] = Math.min(1, t.r * f); out[i * 3 + 1] = Math.min(1, t.g * f); out[i * 3 + 2] = Math.min(1, t.b * f); k = 99; break; }
        }
      }
    }
    col.needsUpdate = true;
  });
  attachGunFx(root, skin?.fx);
  applyGunSurface(root, SMAT);   // màu đổi thì chia lại vật liệu (gỗ / nhựa / mạ vàng)
}
