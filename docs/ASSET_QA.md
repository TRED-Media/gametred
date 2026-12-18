# Kết quả kiểm bộ asset V2 (chi tiết từng nhóm: project files `qa/*.md`)

Đã resize trong repo bằng `tools/optimize_assets.py` (bản gốc nằm trong TRED_WORLD_V2.zip): 39.4 MB còn 18.1 MB.
Quy mô game: canvas logic 1254x621, nhân vật cao 153 px (phố: 60-114 px theo độ sâu).

## Đã xử lý ở phía code
- Đồ trang bị trong Nhà không hiện (sai định dạng id), bố cục 7 món nhà, đồ chồng nhau.
- Tọa độ cửa, điểm spawn, vùng đi được và va chạm đồ đạc theo số đo của QA; người ngồi không còn bị che.
- Nhân vật phố thu nhỏ theo độ sâu (60 -> 114 px) cho khớp cửa mặt tiền.
- Pet vẽ theo cỡ riêng từng loại, 4 bò sát quay phải được lật đúng chiều.
- Save localStorage hỏng không còn làm treo game; chờ tải xong phòng mới chuyển cảnh; toast lỗi nổi trên panel.
- Resize: nhân vật + lớp đồ x0.5, bản đồ sang WebP, pet/đồ nhà/icon theo cỡ vẽ thật.

## Việc cần artist (ưu tiên)
1. **Xe (12 file) vẽ lại nhìn ngang, quay trái.** Hiện là ảnh nhìn từ trên xuống nên như hình dán. Cỡ vẽ đề xuất: xe đạp ~120x72, xe tay ga ~130x80, mô tô ~145x82, ô tô ~230x95 (xuất gấp đôi). 4 phiên bản chỉ khác hue nên xe trắng/đen gần như không đổi: cần tách vùng sơn hoặc vẽ riêng.
2. **Khung ngồi** cho nhân vật (hiện dùng khung đứng hạ thấp 10%); cần 2 khung sit (nhìn trái).
3. **Cộng tác viên và Khách chưa có nhân vật** (đang mượn Dân/Xinh). Cần 2 hàng nữa trong starter.png.
4. **Lỗi trong starter.png:** hàng Muội bị cắt đuôi ngựa ở mép phải ô (x=359), thân lệch phải ~20 px. Chân đi gần như không chuyển động (khung 4 và 6 giống khung 0, chỉ 3 ảnh khác nhau trong 8 khung).
5. **Lớp đồ:** `glasses_4` che kín mắt; `hat_4` (tai nghe) thấp hơn các mũ khác ~17 px và tóc nhô qua; vương miện `hat_5` lộ tóc phía sau. Màu hue 290 biến mũ xanh bậc 2 thành nâu bùn.
6. **Cửa ra vào chưa có hình:** Quán cà phê, Vườn, Kho (cửa cuốn có), Studio->Văn phòng, Văn phòng->Studio đang là điểm bấm tạm ở mép phòng. Cần cổng/cầu thang/mũi tên cho từng phòng.
7. **Pet chỉ 1 tư thế tĩnh**, 16/20 nhìn thẳng. Cần khung đi hoặc ít nhất khung nhìn trái. Akita giống Shiba/Corgi; Samoyed, Poodle, Persian dễ nhầm.
8. Phòng/đồ: Kho có hộp, case, tripod cao bằng nhân vật (nên nhỏ lại); 2 gear_shelf hai cỡ khác nhau; 4 mặt tiền phố 4 tỉ lệ khác nhau (0.68-0.84, nên chung 0.72); roses chồng tomatoes ở Vườn; menu_sign che lối vào ở Quán cà phê; mirror chắn lối tới cửa Kho ở Studio.
9. **Đồ nhà:** bậc 1 màu xám nên 4 màu hue giống hệt nhau; mỗi bậc của accessory/decor là vật khác nhau (chuột, bàn phím, webcam...), tỉ lệ khác nhau nên khó chung một ô.
10. UI chưa có: khung bóng thoại, thẻ tên, nút bấm, icon At Office/Onsite/Đóng ca/Chơi lại (25 icon `ui/` có sẵn nhưng game chưa dùng; nên xuất 64 và 128 px vuông).
11. Shorts (quần) chưa có giá RC nên chưa bán/trang bị được. `actors/store` (skin nguyên bộ) chưa dùng vì chưa có luật/mã catalog.

## Chưa làm ở code (cần quyết định)
- Canvas chưa theo devicePixelRatio, nên màn retina hơi mềm. Map 2x chỉ cần nếu muốn nét hơn.
- Màn điện thoại 390 px: canvas nhỏ, đã chỉnh panel/nút nhưng cần thử trên máy thật.


## Art V3 integration (2026-12-18)
Integrated (tools/integrate_v3.py): 48 side-view vehicles (one sprite per version), 20 pets x 3 frames (all face left), doors (office->studio, studio->office, street<->garden gate), UI kit (ui3/), beige tier-1 PC items, glasses_4 / hat_4 / hat_5 fixes, new rooms.json.
NOT integrated, needs a decision:
- V3 characters (sit frames, CTV, Khach, Muoi, new walk cycle) are SIDE PROFILE, while the V2 base bodies and ALL wear layers are FRONT view. Mixing them would make clothes/glasses/hats unusable on those frames. Either redraw the wear layers in profile, or redraw the 8 base actors in profile (front body + profile walk is inconsistent).
- maps/ (2x nearest-neighbour of the V2 maps): no new detail, 4x memory, skipped.
- Parked scooters on the street map (rooms.json vehicles/honda, vehicles/vespa) are still the old top-down V2 art.
Wear alignment (rewritten): all 8 actors share one template body drawn with 1-3 px of drift, and wear layers are authored against the reference actor (hung) frame 0. tools/align_wear.py finds each actor's eyes and neckline on every frame by template matching (never the hair silhouette) and records how much each layer's own frames already bob. src/actors.js `wearShift` = actor anchor - layer motion + fit nudge. Hats and glasses follow the eyes, shirts follow the neckline, shoes stay on the ground. Guarded by test/wear.test.js.
The previous version measured the head centre from the top of the hair (Thinh's quiff moved hats 17 px left) and added the idle bob on top of layers that already contain it (double bob).

Wear art that code cannot fix (needs redraw, keep the same canvas and anchor):
- ALL glasses and hats are drawn FRONT view, the heads are 3/4 view facing left. Glasses overhang the far cheek by ~15 px. Redraw in the same 3/4 view: near lens full size, far lens ~70% width, bridge on the nose line.
- hat_4 (headphones) is drawn as a standalone object with both cups facing the viewer, 85 px wide on a 120 px head, so it can only sit on top of the hair. Redraw as worn: band over the crown, one cup covering the visible ear, far cup mostly hidden.
- glasses_4, hat_4, hat_5 have 8 identical frames (no bob); the code now adds the bob. A redraw should either bob like the body (0,2,3,2 / 0,3,0,3 px) or stay static in all frames, never a mix.
- glasses_4 is drawn 7 px left of centre in its box (compensated by a fit nudge).
Office: scrolls horizontally; one 880 px work bay per 6 staff (2 rows x 3 desks), built from the original map's window bay. Desk = the user's equipped home items (default tier-1) at 0.6 scale; guests have no desk.

## Art V5 (TRED_WORLD_V5.zip, full regeneration)
- Integrated by `tools/integrate_v5.py <unzipped dir>`: 64 sheets / 449 cells + 5 hat back views. Characters and wear live in `assets/v5`, the rest overwrites the same paths in `assets/v2`.
- Standard: one 384x448 body template for all 10 actors (now including CTV and Khách), head and torso locked in all 6 poses (0 idle, 1-4 walk, 5 seated seen from behind). Wear layers are full cells drawn at (0,0); bobbing is done in code (`bobOf`). The old offsets/align pipeline is removed.
- Base white tee: a per-actor mask (`<actor>_tee.png`) hides the tee wherever a worn shirt does not cover it.
- Desk: one row of 4 desks per 880 px bay against the window wall; the seated player is drawn between the desk/monitor and the chair back. Pose 5 is never mirrored and hides glasses and shoes.
- Known art limits: Hưng and Thịnh heads move ~2% between walk frames (others are pixel-locked); hat_4 headphones sit over the forehead; CTV lanyard / Khách badge are hidden under worn shirts; Mercedes is drawn as an SUV, shorter than the other cars.
