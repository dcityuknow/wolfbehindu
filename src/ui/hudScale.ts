/**
 * Độ phóng to của toàn bộ HUD khi đang chơi (chữ thông số vai trò/nhiệm vụ, nút, radio, giờ, FPS, vũ khí, ghi chú; bản đồ mini giữ cỡ gốc).
 * Một chỗ duy nhất để chỉnh: 1 = cỡ gốc, 2 = gấp đôi, 1.4 = 70% của gấp đôi (mặc định). Giá trị được đẩy vào biến CSS --hud để styles.css dùng chung.
 */
export const HUD_SCALE = 1.4;
document.documentElement.style.setProperty("--hud", String(HUD_SCALE));
