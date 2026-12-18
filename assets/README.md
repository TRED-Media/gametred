# Sprite nhân vật tách lớp (nhìn ngang)

- Canvas 48x64, điểm neo chân (24, 60), tất cả nhìn PHẢI. Engine lật ngang để ra hướng trái.
- 8 khung mỗi lớp: idle_0-1, walk_0-3, sit_0-1.
- Mọi lớp sinh từ MỘT khung xương dùng chung (hàm `pose()` trong `tools/gen_sprites.py`), nên đổi đồ không thể lệch.
- Thứ tự lớp (sau ra trước): hair_back, body, shoes, bottom, top, glasses, hair_front, hat.
- Mũ cắt tóc: `hat_hair_clip_y` trong manifest.json. Engine cắt hair_front phía trên y = clip + dy của khung.
- Tạo lại + kiểm tra: `python3 -I tools/gen_sprites.py <out_dir>` (in CHECK OK nếu không lỗi).
- QA nhìn bằng mắt: `sprites/qa/qa_matrix.png`, `sprites/qa/tiers_idle_sit.png`.
- Đây là bản v0 để chốt pipeline và quy tắc ghép. Phong cách chưa phải art cuối.
