/** Pháo giấy nhẹ (canvas 2D, không thư viện): bắn khi nhận / chốt được vật phẩm. Tự dọn sau ~2,5 giây; bỏ qua nếu người dùng bật "giảm chuyển động". */
export function confetti(n = 110) {
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const cv = document.createElement("canvas"), W = (cv.width = innerWidth), H = (cv.height = innerHeight);
  cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:99999";
  document.body.appendChild(cv);
  const x = cv.getContext("2d")!, cols = ["#ffd24d", "#4be08a", "#4a7ad6", "#ff6ac8", "#40e8ff", "#ffffff"];
  const ps = Array.from({ length: n }, () => {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.5, v = 9 + Math.random() * 10;
    return { x: W / 2, y: H * 0.62, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, w: 6 + Math.random() * 6, h: 3 + Math.random() * 4, c: cols[(Math.random() * cols.length) | 0] };
  });
  const t0 = performance.now();
  const step = (now: number) => {
    const t = now - t0; x.clearRect(0, 0, W, H);
    for (const p of ps) { p.vy += 0.38; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr; x.save(); x.globalAlpha = Math.max(0, 1 - t / 2500); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); x.restore(); }
    if (t < 2500) requestAnimationFrame(step); else cv.remove();
  };
  requestAnimationFrame(step);
}
