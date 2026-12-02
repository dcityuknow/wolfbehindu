# Phong ấn bom nguyên tử trong tượng (v29)

Tượng Hiệp Sĩ Đen cao 100 m ở thánh địa (`KNIGHT_XZ`, `src/world/sanctuary.ts`) chứa một quả bom nguyên tử.

| Kết cục | Gọi từ | Hiệu ứng |
| --- | --- | --- |
| Commando thắng (`finish(1)`) | `gameplay/round.ts` | `playSealHold()` — dòng "PHONG ẤN GIỮ VỮNG" ~3 s, tượng không đổi |
| Spy thắng (`finish(2)`) | `gameplay/round.ts` | `playBombCollapse()` — nứt sáng (0–4,6 s) → vỡ vỏ ngực + mảnh văng + còi → đếm ngược 5→1 → nổ, cầu lửa, vòng xung kích, nấm mây (tổng ~16 s) |

Các kết cục khác (bị ám sát, bị cả đội xử bắn, vắng mặt họp) giữ nguyên.

## Các điểm `E`
| Trạm (TaskType) | Tên mới | Mini-game (không đổi) |
| --- | --- | --- |
| decode | Giải mã khoá phong ấn (bệ thờ) | nhớ mã 3 s |
| fire | Cắt dòng cấp năng lượng (trụ năng lượng) | giữ nút |
| radio | Chặn tín hiệu kích hoạt (ăng-ten) | nối dây |
| supply | Lấy mã an toàn (tủ linh kiện) | bấm CẮT 3 lần |
| water | Siết chốt niêm phong (bàn điều khiển) | van 1→5 |

Trạm vẫn nằm trong khu chơi chính (bán kính ~85 m quanh lửa trại) vì bot chỉ đi lại trong vùng này; tượng cách trại ~280 m.

## Tuỳ chỉnh
- Thời lượng: hằng `T_BREAK`, `T_COUNT`, `COUNT_N`, `T_END` đầu `src/world/knightbomb.ts`.
- Chữ: `SEAL` trong `src/story.ts` (+ khoá `SEAL.*` trong gói ngôn ngữ).
- Test Solo: console → `testBomb()` / `testSeal()`.
