/**
 * Tạm dừng thế giới 3D phía sau khi một màn hình phủ kín (chợ, tủ đồ) đang mở:
 * main.ts bỏ qua update() + render() của thế giới → nhường GPU/CPU cho việc chụp ảnh vật phẩm và nhân vật xem thử.
 * Không xoá / nạp lại gì cả: đóng màn hình là vòng lặp chạy lại ngay ở khung kế tiếp.
 * Dùng: const resume = pauseWorld(); ... resume();  (gọi resume nhiều lần cũng an toàn)
 */
let n = 0;
export const worldPaused = () => n > 0;
export function pauseWorld(): () => void { n++; let done = false; return () => { if (!done) { done = true; n = Math.max(0, n - 1); } }; }
