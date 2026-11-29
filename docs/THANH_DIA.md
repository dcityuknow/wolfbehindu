# Thánh địa & bản đồ mở rộng (v28)

## Bản đồ
- Đảo rộng **gấp 3 diện tích** (bán kính 192 → ~333 m). Đổi `AREA_SCALE` trong `src/world/island.ts` để to/nhỏ hơn (×9 ≈ 1,9 triệu khối: quá nặng).
- Khu chơi chính quanh lửa trại, trạm, bot **không đổi**. Phần mở rộng là vùng hoang dã: hồ mới, đồi mới, 2 tàn tích, đá lớn, vịnh cát Đông-Nam.

## Khu đất nhà thờ — `SANCT_PAD` (island.ts)
- Kích thước **144 m (trục x, dài) × 64 m (trục z, rộng)**, phẳng tuyệt đối tại độ cao `y = 14`.
- Góc: x 68 → 212, z 124 → 188. Tâm (140, 156). **Mặt tiền / cổng chính quay về +x (Đông)**, ra bến thuyền.
- Viền khu đất có 1 ô màu sáng + 6 cột mốc (tắt bằng `SHOW_PAD_MARKERS = false` trong `sanctuary.ts`).
- Muốn dời/đổi cỡ: sửa `SANCT` trong island.ts (mọi thứ xung quanh tự bám theo `PREC`).

## Xung quanh (`src/world/sanctuary.ts`) — "thánh địa bị rừng nuốt"
Sân lát đá nứt rêu phủ · tường rào đổ từng đoạn · cổng vòm gãy nửa · dãy cột lẻ loi · rễ/dây leo · cây cổ thụ vành ngoài ·
giếng, đài phun nước khô · nghĩa địa đá · vườn tu viện · nhà nguyện cũ + đường mòn từ trại · làng bỏ hoang · bến thuyền ·
đèn lồng phát sáng dọc trục từ bến tới cổng · đom đóm. Trước mặt tiền chừa trống tầm nhìn.

## Nhà thờ đã đặt vào (v28.1)
- File công trình: `src/world/nhathoparri.ts` (Notre-Dame voxel). Được đặt trong `sanctuary.ts`, mục "NHÀ THỜ ĐỨC BÀ PARIS".
- Toà nhà 60 × 140 m (gồm sân trước 8 m), xoay −90° để mặt tiền quay +x (Đông, ra bến), tâm dịch 2 m về Tây → còn 2 m mỗi bên khu đất 64 × 144.
- Va chạm: tường, cột, mặt tiền chặn người chơi, đi vào được qua cổng chính; ghế và bể nước không chặn. Cột mốc ranh giới đã tắt (`SHOW_PAD_MARKERS`).
- Thêm ~170 nghìn khối voxel (tổng khoảng 750 nghìn) và ~1 giây sinh khối khi nạp game.
