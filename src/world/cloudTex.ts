import * as THREE from "three";

/**
 * Texture 1 đám mây mềm (vẽ bằng canvas): nhiều cụm bông chồng nhau, đỉnh sáng – đáy xám, mép tan mờ.
 * Dùng cho Sprite (mây trong cảnh phim + sân khấu intro) thay cho các khối hộp cứng.
 * Màu cuối = màu vật liệu × texture → đổi màu theo giờ / thời tiết chỉ cần material.color.
 */
let tex: THREE.CanvasTexture | null = null;
export function cloudTexture(): THREE.CanvasTexture {
  if (tex) return tex;
  const W = 512, H = 256, c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  let sd = 20240; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const puffs: { x: number; y: number; r: number }[] = [];
  for (let i = 0; i < 46; i++) {
    const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd());
    const x = W / 2 + Math.cos(a) * d * W * 0.34, y = H * 0.58 + Math.sin(a) * d * H * 0.2 - Math.max(0, 1 - Math.abs(x - W / 2) / (W * 0.3)) * H * 0.1;
    puffs.push({ x, y, r: H * (0.1 + rnd() * 0.16) * (1 - d * 0.35) });
  }
  puffs.sort((p, q) => q.y - p.y);                     // vẽ từ dưới lên: đáy tối trước, đỉnh sáng đè lên
  for (const p of puffs) {
    const v = Math.round(168 + 87 * Math.max(0, Math.min(1, 1 - (p.y - H * 0.28) / (H * 0.55))));   // cao → sáng, thấp → xám
    const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
    gr.addColorStop(0, `rgba(${v},${v},${Math.min(255, v + 6)},0.9)`); gr.addColorStop(0.55, `rgba(${v},${v},${Math.min(255, v + 6)},0.5)`); gr.addColorStop(1, `rgba(${v},${v},${v},0)`);
    g.fillStyle = gr; g.beginPath(); g.arc(p.x, p.y, p.r, 0, Math.PI * 2); g.fill();
  }
  const fade = g.createLinearGradient(0, H * 0.7, 0, H);   // đáy tan dần cho phẳng tự nhiên
  g.globalCompositeOperation = "destination-out"; fade.addColorStop(0, "rgba(0,0,0,0)"); fade.addColorStop(1, "rgba(0,0,0,0.85)"); g.fillStyle = fade; g.fillRect(0, 0, W, H);
  tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}
