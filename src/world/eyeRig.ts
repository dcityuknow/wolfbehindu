import * as THREE from "three";
import type { EyeLook } from "../profile/types";
import { EYE_RECT, eyeTextures } from "./eyeTex";

/**
 * Bộ MẮT ANIME gắn lên đầu Roblox (chỉ ngoại hình): mỗi mắt là các mảnh lưới ÔM THEO MẶT ĐẦU (z lấy từ surfZ) dán ảnh vẽ ở eyeTex.ts:
 *   lòng trắng (10) → tròng + điểm sáng (11, dịch ngang khi liếc) → viền mi + lông mi (12) → quầng sáng phát sáng (13, cộng sáng) → sao lấp lánh (sprite, nhấp nháy).
 * Chớp mắt / trợn / nheo = co giãn dọc theo độ mở `eo`; nhắm hẳn = đổi sang ảnh mắt nhắm. Hào quang + sao tự chạy theo đồng hồ (onBeforeRender), không cần ai gọi mỗi khung.
 */
export interface EyeRig {
  /** show = có hiện mắt không; eo = độ mở (1 thường · >1 trợn · <0.18 nhắm); gx, gy = hướng liếc −1..1 */
  apply(show: boolean, eo: number, gx: number, gy: number): void;
  hide(): void;
}
type SurfZ = (x: number, y: number) => number;

export function buildEyeRig(parent: THREE.Object3D, e: EyeLook, centers: number[], cy: number, surfZ: SurfZ): EyeRig {
  const T = eyeTextures(e), R = EYE_RECT, N = 14;
  const glowOn = e.glow !== undefined, sparkOn = !!T.star;
  /** Mảnh lưới ôm mặt: kích thước `size`, cách mặt `dz`; flip = lật gương theo trục x (mắt bên -x). Toạ độ cục bộ quanh tâm mắt, mesh đặt ở (cx, cy, 0). */
  const patch = (cx: number, size: number, dz: number, flip: boolean) => {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const u = i / N, v = j / N, lx = (u - 0.5) * size * (flip ? -1 : 1), ly = (0.5 - v) * size;
      pos.push(lx, ly, surfZ(cx + lx, cy + ly) + dz); uv.push(u, 1 - v);
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1;
      if (flip) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);   // luôn quay mặt ra +z
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  };
  const lit = (map: THREE.Texture, emi: number, order: number) => {
    const m = new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.5, metalness: 0, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: emi, polygonOffset: true, polygonOffsetFactor: -2 - order, polygonOffsetUnits: -2 });
    return m;
  };
  const mk = (g: THREE.BufferGeometry, m: THREE.Material, cx: number, order: number) => { const o = new THREE.Mesh(g, m); o.position.set(cx, cy, 0); o.renderOrder = order; o.visible = false; o.frustumCulled = false; parent.add(o); return o; };

  const eyes = centers.map((cx, k) => {
    const flip = cx < 0;
    const base = mk(patch(cx, R, 0.1, flip), lit(T.base, 0.22, 0), cx, 10);
    const iris = mk(patch(cx, R, 0.16, flip), lit(T.iris, glowOn ? 1.15 : 0.3, 1), cx, 11);
    const lid = mk(patch(cx, R, 0.22, flip), lit(T.lid, 0.05, 2), cx, 12);
    const closed = mk(patch(cx, R, 0.22, flip), lit(T.closed, 0.05, 2), cx, 12);
    let halo: THREE.Mesh | null = null;
    if (glowOn && T.glow) {
      const m = new THREE.MeshBasicMaterial({ map: T.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9, side: THREE.DoubleSide });
      halo = mk(patch(cx, R * 1.2, 0.3, flip), m, cx, 13);
    }
    const sprites: { s: THREE.Sprite; base: number; ph: number; dir: number }[] = [];
    if (sparkOn && T.star) {
      const spots: number[][] = [[0.62, 0.52, 0.8, 0.0], [-0.55, -0.5, 0.55, 0.37], [0.2, -0.72, 0.62, 0.71], [-0.78, 0.4, 0.42, 0.18], [0.95, -0.15, 0.46, 0.55]];
      spots.forEach(([dx, dy, sz, ph], i) => {
        const ox = (flip ? -dx : dx) * 0.9, oy = dy * 0.9, x = cx + ox, y = cy + oy;
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.star!, color: e.sparkC ?? e.iris2, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
        s.position.set(x, y, surfZ(x, y) + 0.5); s.scale.set(sz, sz, 1); s.renderOrder = 14; s.visible = false; parent.add(s);
        sprites.push({ s, base: sz, ph: ph + k * 0.31, dir: i % 2 ? 1 : -1 });
      });
    }
    // chạy theo đồng hồ mỗi lần tròng được vẽ: sao nhấp nháy + xoay, hào quang thở
    iris.onBeforeRender = () => {
      const t = performance.now() / 1000;
      for (const q of sprites) { const k2 = 0.5 + 0.5 * Math.sin(t * 2.7 + q.ph * 6.283), sz = q.base * (0.3 + 0.9 * k2); q.s.scale.set(sz, sz, 1); (q.s.material as THREE.SpriteMaterial).opacity = 0.2 + 0.8 * k2; (q.s.material as THREE.SpriteMaterial).rotation = q.dir * t * 0.55 + q.ph * 3; q.s.updateMatrixWorld(); }
      if (halo) (halo.material as THREE.MeshBasicMaterial).opacity = 0.62 + 0.3 * Math.sin(t * 2.1 + k);
    };
    return { cx, base, iris, lid, closed, halo, sprites };
  });

  const hide = () => { for (const q of eyes) { q.base.visible = q.iris.visible = q.lid.visible = q.closed.visible = false; if (q.halo) q.halo.visible = false; for (const s of q.sprites) s.s.visible = false; } };
  const apply = (show: boolean, eo: number, gx: number, gy: number) => {
    if (!show) { hide(); return; }
    const open = eo > 0.18, sy = Math.min(1.32, Math.max(0.32, eo));
    for (const q of eyes) {
      q.base.visible = q.iris.visible = q.lid.visible = open; q.closed.visible = !open;
      if (q.halo) q.halo.visible = open; for (const s of q.sprites) s.s.visible = open;
      for (const o of [q.base, q.iris, q.lid]) o.scale.set(1, sy, 1);
      q.iris.position.set(q.cx + gx * 0.2, cy + gy * 0.07, 0);   // liếc: chỉ dịch ngang đáng kể (tròng bị cắt theo hạt hạnh nhân nên vẫn gọn)
      if (q.halo) q.halo.scale.set(1, 0.7 + 0.3 * sy, 1);
    }
  };
  return { apply, hide };
}
