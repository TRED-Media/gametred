# T-RED World (prototype)

Game nội bộ T-RED Media, nhìn ngang kiểu Avatar, nhân vật 2 hướng (lật sprite), sprite tách lớp.

## Chạy thử
```
node server.js        # http://localhost:8080  (hoặc: npm start)
```
Không cần build hay cài thư viện. Mũi tên/WASD hoặc bấm chuột để đi; `E` hoặc bấm vào cửa, máy chấm công, ghế.

## Hiện có
- 5 cảnh: văn phòng, phố, nhà (đồ trang bị hiện ra), vườn (ngồi ghế đá), quán cà phê (ngồi bàn, chat bong bóng chỉ hiện trên máy bạn). Nền là placeholder vẽ bằng code.
- Nhân vật ghép lớp từ `assets/v2` (art V2), 2 hướng bằng lật sprite; pet đi theo, xe đậu ở phố. Phím M = bản đồ nhảy phòng; Giám đốc (Thịnh) có nút nạp đầy ví để test.
- Kinh tế theo brief trong `src/economy.js` (thuần, có test `npm test`): chấm công +2 XP, giao việc, nộp, duyệt 0/100/120%, trần 60 RC/ngày cho việc phụ, 1 lần/ngày + cách 24h, thu hồi RC giữ XP, mua/trang bị (áo, kính, mũ, giày, 7 loại đồ nhà, 48 xe, 20 pet).
- Đổi tài khoản 10 nhân sự để thử luồng giao/nộp/duyệt. Dữ liệu lưu localStorage.

## Nối dashboard
Xem `docs/DASHBOARD_INTEGRATION.md`. Chưa nối; `RemoteBackend` trong `src/backend.js` mới là khung chưa kiểm với server thật.

## Chưa có
Đăng nhập online thật, ảnh minh chứng, nhiều người chơi thấy nhau theo thời gian thực, mini-game/hoạt động vườn, art thật.

Build file HTML gộp để chia sẻ: `python3 -I tools/publish via artifact (see docs) out.html`.
