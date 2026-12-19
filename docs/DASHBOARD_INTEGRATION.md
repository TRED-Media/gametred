# Nối T-RED World với dashboard công ty

Trạng thái: **chưa nối**. Chưa biết dashboard xác thực kiểu gì (cookie phiên, JWT, SSO...), nên game chạy bằng `LocalBackend` (localStorage, đổi tài khoản thủ công để thử).

## Điểm nối
- `src/backend.js` là cổng duy nhất UI dùng. `RemoteBackend` là khung REST (chưa kiểm với server thật).
- Trang host của dashboard bật chế độ online bằng:
  `window.TRED_CONFIG = { backend: "remote", baseUrl: "/api/tred", getToken: async () => "<token phiên hiện tại>" }`
  rồi nhúng game (iframe cùng origin hoặc cùng bundle). Dùng lại phiên đăng nhập sẵn có, game không tự có form đăng nhập.
- `src/economy.js` là ESM thuần (không DOM). Server nên import đúng file này để áp rule (thưởng, trần 60 RC, 24h, thu hồi, mua bán), tránh viết lại hai nơi. **Máy chủ phải là nơi quyết định số dư; client chỉ hiển thị.**

## REST mà RemoteBackend gọi (actor lấy từ phiên, không nhận từ body)
| Method | Path | Body |
|---|---|---|
| GET | /users, /users/:id, /users/:id/ledger | |
| POST | /shifts/check-in, /shifts/check-out | {mode: "office"\|"onsite"} |
| GET/POST | /tasks | {templateId, assigneeId, due} |
| POST | /tasks/:id/extend, submit, review, revoke | extend {due}; submit {checklist[], proof}; review {factor 0\|1\|1.2, reason, exceedsEvidence, selfCausedFix}; revoke {reason} |
| POST | /shop/buy, /equip | {itemId}; {slot, itemId} |
| GET | /users/:id/garden | |
| POST | /garden/plant, water, harvest, fish | plant {plot, seedId}; water {plot}; harvest {plot}; fish {} (máy chủ tự quay cá, không cộng XP/RC) |
| GET | /ledger, /settlements | sổ cái toàn công ty (màn Tổng quan của quản lý), yêu cầu thu hồi chờ kế toán |
| POST | /settlements/:id | {action: "collect"\|"close", note} (chỉ kế toán, `canSettle`) |
| GET | /showcase | danh sách dự án nổi bật chiếu trên màn hình văn phòng (tối đa 12, theo thứ tự chiếu) |
| POST | /showcase | {title, client, when, note, image} (chỉ người duyệt `canReview`; ảnh JPEG/PNG/WebP data URL) |
| POST | /showcase/pin/:taskId | ghim việc đã duyệt có ảnh minh chứng lên màn hình |
| POST | /showcase/:id/move | {dir: -1\|1} đổi thứ tự; DELETE /showcase/:id gỡ khỏi màn hình. Chỉ trưng bày, không cộng XP/RC |
Máy chủ cũng phải gọi `sweepShifts(db, now)` (tự đóng ca quên đóng lúc 22:00 giờ VN) trước khi trả /users. Huy chương, hạng và mục tiêu đội tính bằng `src/achievements.js` từ dữ liệu sẵn có, không lưu thêm và không cộng XP/RC.
Lỗi: HTTP 4xx với `{error: "<thông báo tiếng Việt>"}`.

## Cần dashboard trả lời
1. Xác thực: cookie phiên hay token? Cùng origin với game không?
2. Mã nhân sự: map `users.id` (thinh, hung...) với id hồ sơ thật.
3. Ai được giao/duyệt (`canReview`, đang là giả định: Thịnh, Hưng, Hải) và ai thu hồi/xử lý ví thiếu (kế toán).
4. Ảnh minh chứng: lưu ở đâu (game hiện chỉ nhận mô tả chữ).
5. Chat quán cà phê: chưa có kênh server. Nếu làm, phải tách khỏi dữ liệu công việc và nói rõ ai đọc được.

## Giả định đang dùng
- Đồ cơ bản miễn phí = Áo và Giày bậc 1 (sprite), Da/Tóc/Quần tự do. Bảng giá không định nghĩa "cơ bản".
- Trần 60 RC/ngày tính trên tổng RC phụ đã phát trong ngày (không hoàn lại khi thu hồi).
- Duyệt bị từ chối nếu vi phạm "1 lần/ngày" hoặc "cách 24 giờ" (brief không nói rõ là từ chối hay chỉ không thưởng).

## Room chat (not wired to a server yet)
`src/chat.js` keeps one chat log per map (`office, studio, street, cafe, house, garden, shop, warehouse`) in localStorage and mirrors it between tabs of one browser. Players on other devices do not see each other until the backend gets: `GET /chat/{room}?since=<ms>` (last 50 messages) and `POST /chat/{room}` `{text}` (server derives the sender from the session, trims to 80 chars, rate limit about 1 message per second, no XP/RC effects). Poll every 3 s or use SSE/WebSocket.
