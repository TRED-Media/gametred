# T-RED World (prototype)

Game nội bộ T-RED Media, nhìn ngang kiểu Avatar, nhân vật 2 hướng (lật sprite), sprite tách lớp.

## Chạy thử
```
node server.js        # http://localhost:8080  (hoặc: npm start)
```
Không cần build hay cài thư viện. Mũi tên/WASD hoặc bấm chuột để đi; `E` hoặc bấm vào cửa, máy chấm công, ghế.

## Hiện có
- Văn phòng + phố (nền placeholder vẽ bằng code, `src/world.js`), 2 cảnh nối bằng cửa.
- Nhân vật ghép lớp từ `assets/sprites` (v0 placeholder, thay asset thật bằng cách giữ nguyên `manifest.json` và quy tắc canvas 48x64, neo chân 24,60).
- Chấm công 1 lần/ngày (Asia/Ho_Chi_Minh) +2 XP, 0 RC; công thức cấp theo brief.
- Tủ đồ xem thử (chưa có mua bán). Dữ liệu lưu localStorage.

## Chưa có
Đăng nhập online và tích hợp dashboard (chưa biết cách dashboard xác thực), nhiệm vụ/duyệt, cửa hàng, pet, xe, nhiều người chơi.

Sinh lại sprite v0: `python3 -I tools/gen_sprites.py <out_dir>`.
