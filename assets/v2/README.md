# T-RED WORLD • V2

Giải nén rồi mở index.html. Chọn nhân vật, quần áo, từng phụ kiện, nhấn Đi tại chỗ và Đổi hướng. Bấm nền để di chuyển. Ẩn đồ đạc và ẩn nhân vật để xem nền sạch. Xuất PNG tạo dải 8 frame đúng bộ đồ và hướng hiện tại. Phòng thử độc lập không ghi vào ví, kho hay dữ liệu công ty.

## Gắn vào game Canvas 2D

Chép tred.js, actors/starter.png và wear/ vào cùng thư mục public/tred. Nạp script /tred/tred.js. Chỉ bản xem offline cần offline.js. Ví dụ sau sử dụng tên vật phẩm đã được máy chủ xác nhận.

~~~js
await TRed.preload('/tred/')
const equip = {shirt:'shirt-2-0', shorts:2, hat:'hat-1-0', glasses:1, shoes:3}
// Trong vòng vẽ của game, time tính theo mili giây
TRed.draw(ctx,{actor:'thinh',x:320,y:410,height:144,walking:true,right:false,time:performance.now(),equip})
// Hoặc tạo spritesheet cho Phaser khi đổi bộ đồ
const sheet = TRed.sheet('thinh',equip,false)
this.textures.addSpriteSheet('thinh-set-01',sheet,{frameWidth:384,frameHeight:448})
~~~

Actor dùng chỉ số 0–7 hoặc thinh, tuyen, hung, hai, dan, xinh, huy_tran, muoi. Không truyền equip hoặc dùng {} cho nhân viên mới. Thứ tự quần, áo, giày, kính, mũ. Mỗi slot nhận 0 để tháo, 1–5 chọn mẫu, hoặc ID catalog của đúng slot. Quần shorts có 5 mẫu bổ sung, chưa gán giá RC. Hướng phải có thể lật nguyên sprite trái bằng flipX. Tránh lật hai lần. Frame 0–3 nhún 270 ms/frame, 4–7 đi 125 ms/frame. Neo (192,439) trong ô 384×448. Chỉ tạo sheet một lần khi đổi đồ. Dùng khóa texture khác nhau cho mỗi bộ.

## Tài nguyên

- wear/layout.json lưu tọa độ đích và kích thước một khung của từng lớp. 25 PNG ngang × 8 khung dùng chung 8 người. Các lớp được căn từ hình Store gốc, chuyển động theo cơ thể. Bộ nghề cũ trong actors/store là skin liền thân tùy chọn riêng.
- maps/ có 8 nền trống 1254×621. rooms.json lưu tên cảnh và danh sách [key, x, y, rộng tối đa, cao tối đa] theo pixel, neo giữa chân. Đọc ảnh từ key + .png. Bố cục văn phòng cũ trong office.json chỉ dành cho catalog.html.
- city/ có 9 mặt tiền tối giản. sheets/ chứa atlas PNG và JSON. manifest.json ánh xạ 205 đối tượng. catalog.json gồm 299 mã tính cả biến thể màu. Thuộc tính hue là góc xoay màu, không phải hình mới. Giữ nguyên luật mua và mở bán của máy chủ.
- Demo minh họa hiển thị, chưa có va chạm, đăng nhập hay giao dịch. Xe và pet giữ hình tĩnh. Lớp quần áo không mô phỏng vật lý vải.
