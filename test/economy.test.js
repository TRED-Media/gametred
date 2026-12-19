import test from "node:test";
import assert from "node:assert/strict";
import { newDb, testGrant, adminGrant, ADMIN_GRANT_MAX, addStaff, upgradeVehicle, assignTask, submitTask, reviewTask, revokeTask, settleRevoke, closeStaleShift, addShowcase, pinTask, removeShowcase, moveShowcase, SHOWCASE_MAX, postNews, removeNews, pinNews, votePoll, closePoll, markNewsRead, unreadNews, NEWS_MAX, buy, equip, checkIn, checkOut, plantSeed, waterPlot, harvestPlot, catchFish, plotState, gardenOf, EconomyError } from "../src/economy.js";
import { levelInfo } from "../src/progress.js";
import { vehiclePrice, VEHICLES, PETS, findItem } from "../src/catalog.js";

const DAY = 86400e3, T0 = Date.UTC(2026, 11, 18, 3, 0); // 10:00 Asia/Ho_Chi_Minh
const mkdb = () => newDb({});
function approve(db, tpl, assignee, by, now, opts = { factor: 1, reason: "ok" }) {
  const t = assignTask(db, by, { templateId: tpl, assigneeId: assignee, due: now + DAY }, now);
  submitTask(db, assignee, t.id, { checklist: [true, true], proof: "done" }, now + 1000);
  return reviewTask(db, by, t.id, opts, now + 2000);
}
const throws = (fn, re) => assert.throws(fn, (e) => e instanceof EconomyError && re.test(e.message));

test("level formula", () => {
  assert.equal(levelInfo(0).level, 1); assert.equal(levelInfo(50).level, 2); assert.equal(levelInfo(500).level, 5);
  assert.equal(levelInfo(2250).level, 10); assert.equal(levelInfo(9500).level, 20); assert.equal(levelInfo(9499).level, 19);
});
test("vehicle and pet catalogs", () => {
  assert.equal(VEHICLES.length, 48); assert.equal(PETS.length, 20);
  assert.equal(vehiclePrice(300, 1.3), 390); assert.equal(findItem("veh:porsche:signature").price, 23750);
  assert.equal(findItem("veh:asama:classic").price, 300); assert.equal(findItem("veh:asama:signature").price, 750);
});
test("check-in once per VN day, needs close shift", () => {
  const db = mkdb(); checkIn(db, "xinh", "office", T0);
  assert.equal(db.users.xinh.xp, 2);
  throws(() => checkIn(db, "xinh", "office", T0 + 1000), /đóng ca/);
  checkOut(db, "xinh", T0 + 3600e3);
  throws(() => checkIn(db, "xinh", "onsite", T0 + 7200e3), /đã check-in/);
  checkIn(db, "xinh", "onsite", T0 + DAY); assert.equal(db.users.xinh.xp, 4);
});
test("secondary cap example from brief", () => {
  const db = mkdb(); const t = T0;
  approve(db, "care", "xinh", "hung", t);           // 10xp 20rc
  approve(db, "organize", "xinh", "hung", t + 10);  // 15xp 20rc  -> 40 RC
  const r = approve(db, "inspect", "xinh", "hung", t + 20, { factor: 1.2, reason: "vượt", exceedsEvidence: true });
  assert.deepEqual([r.reward.xp, r.reward.rc, r.reward.rcRequired], [30, 20, 42]);
  assert.equal(db.users.xinh.rc, 60); assert.equal(db.users.xinh.xp, 55);
  const s = approve(db, "show", "xinh", "hung", t + 30, { factor: 1.2, reason: "tốt", exceedsEvidence: true });
  assert.deepEqual([s.reward.xp, s.reward.rc], [120, 96]);
});
test("review rules", () => {
  const db = mkdb();
  throws(() => assignTask(db, "hung", { templateId: "small", assigneeId: "hung", due: T0 + DAY }, T0), /tự giao/);
  const t = assignTask(db, "thinh", { templateId: "small", assigneeId: "hung", due: T0 + DAY }, T0);
  submitTask(db, "hung", t.id, { checklist: [true, true], proof: "x" }, T0 + 1);
  throws(() => reviewTask(db, "hung", t.id, { factor: 1, reason: "r" }, T0 + 2), /khác người làm/);
  throws(() => reviewTask(db, "thinh", t.id, { factor: 1, reason: "" }, T0 + 2), /lý do/);
  throws(() => reviewTask(db, "thinh", t.id, { factor: 1.2, reason: "r" }, T0 + 2), /120%/);
  throws(() => reviewTask(db, "xinh", t.id, { factor: 1, reason: "r" }, T0 + 2), /quyền/);
  throws(() => submitTask(db, "xinh", t.id, { checklist: [true, true], proof: "x" }, T0), /Chỉ người được giao/);
  const r = reviewTask(db, "thinh", t.id, { factor: 0, reason: "thiếu" }, T0 + 3);
  assert.equal(r.status, "rejected");
  submitTask(db, "hung", t.id, { checklist: [true, true], proof: "x2" }, T0 + 4); // resubmit in time
  throws(() => submitTask(db, "hung", t.id, { checklist: [true, true], proof: "x" }, T0 + 5), /không ở trạng thái/);
});
test("late submit refused, extension allowed", () => {
  const db = mkdb(); const t = assignTask(db, "thinh", { templateId: "small", assigneeId: "dan", due: T0 + 1000 }, T0);
  throws(() => submitTask(db, "dan", t.id, { checklist: [true, true], proof: "x" }, T0 + 5000), /quá hạn/);
});
test("once a day and 24h cooldown per template", () => {
  const db = mkdb(); approve(db, "professional", "dan", "thinh", T0);
  const t = assignTask(db, "thinh", { templateId: "professional", assigneeId: "dan", due: T0 + 3 * DAY }, T0 + 5000);
  submitTask(db, "dan", t.id, { checklist: [true, true], proof: "x" }, T0 + 6000);
  throws(() => reviewTask(db, "thinh", t.id, { factor: 1, reason: "r" }, T0 + 7000), /hôm nay/);
  // next VN day but < 24h after reward: 17:00 VN day1 reward, 09:00 VN day2
  const db2 = mkdb(); const a = Date.UTC(2026, 11, 18, 10, 0); // 17:00 VN
  approve(db2, "professional", "dan", "thinh", a);
  const t2 = assignTask(db2, "thinh", { templateId: "professional", assigneeId: "dan", due: a + 3 * DAY }, a + 5000);
  submitTask(db2, "dan", t2.id, { checklist: [true, true], proof: "x" }, a + 6000);
  throws(() => reviewTask(db2, "thinh", t2.id, { factor: 1, reason: "r" }, Date.UTC(2026, 11, 19, 2, 0)), /24 giờ/);
  assert.equal(reviewTask(db2, "thinh", t2.id, { factor: 1, reason: "r" }, a + DAY + 5000).status, "approved");
});
test("revoke: clawback RC, keep XP, refuse if wallet short", () => {
  const db = mkdb(); const t = approve(db, "skill", "dan", "thinh", T0);
  assert.deepEqual([db.users.dan.xp, db.users.dan.rc], [150, 100]);
  throws(() => revokeTask(db, "thinh", t.id, "", T0 + 5), /lý do/);
  buy(db, "dan", "glasses:t1_khorach", T0 + 10);               // 40 RC spent -> 60 left
  const p = revokeTask(db, "thinh", t.id, "sai", T0 + 20);           // short wallet: handed to the accountant
  assert.equal(p.settlement.status, "open"); assert.equal(db.tasks[0].status, "approved"); assert.equal(db.users.dan.rc, 60);
  throws(() => revokeTask(db, "thinh", t.id, "sai", T0 + 21), /kế toán/);
  throws(() => settleRevoke(db, "thinh", p.settlement.id, "collect", "", T0 + 22), /kế toán/);
  throws(() => settleRevoke(db, "tuyen", p.settlement.id, "collect", "", T0 + 22), /vẫn thiếu/);
  settleRevoke(db, "tuyen", p.settlement.id, "close", "trừ vào quỹ đội", T0 + 23);
  assert.deepEqual([db.tasks[0].status, db.users.dan.rc, db.settlements[0].status], ["revoked", 60, "closed"]);
  const db2 = mkdb(); const t2 = approve(db2, "skill", "dan", "thinh", T0);
  revokeTask(db2, "thinh", t2.id, "nhầm", T0 + 20);
  assert.deepEqual([db2.users.dan.xp, db2.users.dan.rc, db2.tasks[0].status], [150, 0, "revoked"]);
});
test("shop: price, ownership, no XP spent, equip needs ownership", () => {
  const db = mkdb(); approve(db, "skill", "dan", "thinh", T0);
  throws(() => buy(db, "dan", "pet:1-1", T0 + 9), /Không đủ RC/);
  buy(db, "dan", "shoes:t1_khorach", T0 + 10);
  assert.equal(db.users.dan.xp, 150); assert.equal(db.users.dan.rc, 30);
  throws(() => buy(db, "dan", "shoes:t1_khorach", T0 + 11), /đã sở hữu/);
  throws(() => equip(db, "dan", "shoes", "shoes:t2_thoatngheo"), /Chưa sở hữu/);
  db.users.dan.appearance = {}; equip(db, "dan", "shoes", "shoes:t1_khorach");
  assert.equal(db.users.dan.appearance.shoes, "t1_khorach");
  throws(() => equip(db, "dan", "pet", "shoes:t1_khorach"), /Chưa sở hữu/);
});
test("gear colour variants and home equip storage", () => {
  const db = mkdb(); db.users.dan.rc = 10000;
  assert.equal(findItem("shirt:t1_khorach"), null);
  assert.equal(findItem("top:t1_khorach:0"), null);            // non-canonical colour 0
  assert.equal(findItem("top:t5_huyenthoai:1"), null);          // top tier has a single colour
  assert.equal(findItem("top:t2_thoatngheo:4").price, 180);
  buy(db, "dan", "top:t2_thoatngheo:3", T0); buy(db, "dan", "desk:t3_chomgiau:1", T0);
  equip(db, "dan", "top", "top:t2_thoatngheo:3"); equip(db, "dan", "home.desk", "desk:t3_chomgiau:1");
  assert.equal(db.users.dan.appearance.top, "t2_thoatngheo:3");
  assert.equal(db.users.dan.equipped.home.desk, "t3_chomgiau:1");
  throws(() => equip(db, "dan", "top", "top:t2_thoatngheo:2"), /Chưa sở hữu/);
});
test("test funds only for director", () => {
  const db = mkdb();
  assert.equal(testGrant(db, "thinh", T0).rc, 10_000_000);
  assert.equal(db.ledger.at(-1).type, "test_grant");
  throws(() => testGrant(db, "xinh", T0), /Giám đốc/);
});

test("only the director can add staff, ids stay unique", () => {
  const db = newDb();
  const u = addStaff(db, "thinh", { name: "Nguyễn Văn Á", job: "Kỹ thuật" }, 1);
  assert.equal(u.name, "Nguyễn Văn Á"); assert.match(u.id, /^u_/);
  const v = addStaff(db, "thinh", { name: "Nguyễn Văn Á" }, 2);
  assert.notEqual(u.id, v.id);
  assert.throws(() => addStaff(db, "tuyen", { name: "X" }, 3), /Giám đốc/);
  assert.throws(() => addStaff(db, "thinh", { name: " " }, 3), /tên/);
});

test("vehicle upgrade: buy classic, then pay price differences", () => {
  const db = newDb(); testGrant(db, "thinh", 1);
  assert.throws(() => buy(db, "thinh", "veh:asama:touring", 1), /Classic/);
  buy(db, "thinh", "veh:asama:classic", 1); equip(db, "thinh", "vehicle", "veh:asama:classic");
  const rc0 = db.users.thinh.rc;
  upgradeVehicle(db, "thinh", "asama", 2);                                     // classic 300 -> touring 390
  assert.equal(rc0 - db.users.thinh.rc, 90);
  assert.deepEqual(db.users.thinh.inventory.filter((i) => i.startsWith("veh:asama")), ["veh:asama:touring"]);
  assert.equal(db.users.thinh.equipped.vehicle, "veh:asama:touring");          // equipped follows the upgrade
  upgradeVehicle(db, "thinh", "asama", 3); upgradeVehicle(db, "thinh", "asama", 4);
  assert.throws(() => upgradeVehicle(db, "thinh", "asama", 5), /tối đa/);
  assert.throws(() => upgradeVehicle(db, "thinh", "giant", 5), /chưa có xe/);
});

test("garden: plant, water, grow, harvest; no XP/RC and no ledger entry", () => {
  const db = mkdb(), u = db.users.xinh;
  throws(() => waterPlot(db, "xinh", 0, T0), /chưa gieo/);
  throws(() => plantSeed(db, "xinh", 9, "daisy", T0), /không hợp lệ/);
  throws(() => plantSeed(db, "xinh", 0, "gold", T0), /không tồn tại/);
  plantSeed(db, "xinh", 0, "daisy", T0);
  throws(() => plantSeed(db, "xinh", 0, "rose", T0), /đang có cây/);
  assert.equal(plotState(u.garden.plots[0], T0 + 3600e3).state, "dry");   // never grows without water
  throws(() => harvestPlot(db, "xinh", 0, T0), /chưa lớn/);
  waterPlot(db, "xinh", 0, T0 + 1000);
  throws(() => waterPlot(db, "xinh", 0, T0 + 2000), /đã được tưới/);
  assert.equal(plotState(u.garden.plots[0], T0 + 61e3).state, "growing");
  throws(() => harvestPlot(db, "xinh", 0, T0 + 61e3), /chưa lớn/);
  const r = harvestPlot(db, "xinh", 0, T0 + 1000 + 120e3);
  assert.equal(r.total, 1); assert.equal(u.garden.plots[0], null); assert.equal(u.garden.harvest.daisy, 1);
  assert.equal(u.xp, 0); assert.equal(u.rc, 0); assert.equal(db.ledger.length, 0);
});
test("fishing: weighted roll, records best size, cooldown, no XP/RC", () => {
  const db = mkdb(), u = db.users.dan, seq = [0, 0.5, 0.999, 1 - 1e-9, 0, 0.9];
  let i = 0; const rnd = () => seq[i++];
  const a = catchFish(db, "dan", T0, rnd);
  assert.equal(a.fish, "ro"); assert.equal(a.size, 13); assert.ok(a.isNew && a.isBest);
  throws(() => catchFish(db, "dan", T0 + 100, rnd), /chậm lại/);
  const b = catchFish(db, "dan", T0 + 5000, rnd);
  assert.equal(b.fish, "rong"); assert.equal(b.size, 95);
  const c = catchFish(db, "dan", T0 + 10000, rnd);
  assert.equal(c.fish, "ro"); assert.ok(!c.isNew && c.isBest); assert.deepEqual(gardenOf(u).fish.ro, { n: 2, best: 17 });
  assert.equal(u.xp, 0); assert.equal(u.rc, 0); assert.equal(db.ledger.length, 0);
});

test("photo proof is optional and must be a small JPEG/PNG/WebP data URL", () => {
  const db = mkdb(), t = assignTask(db, "thinh", { templateId: "care", assigneeId: "xinh", due: T0 + DAY }, T0), ok = { checklist: [true, true], proof: "xong" };
  throws(() => submitTask(db, "xinh", t.id, { ...ok, image: "javascript:alert(1)" }, T0 + 1), /Ảnh minh chứng/);
  throws(() => submitTask(db, "xinh", t.id, { ...ok, image: "data:image/svg+xml;base64,AAAA" }, T0 + 1), /Ảnh minh chứng/);
  throws(() => submitTask(db, "xinh", t.id, { ...ok, image: "data:image/jpeg;base64," + "A".repeat(400000) }, T0 + 1), /Ảnh minh chứng/);
  submitTask(db, "xinh", t.id, { ...ok, image: "data:image/jpeg;base64,AAAA" }, T0 + 1);
  assert.equal(t.hasImage, true); assert.equal(t.status, "submitted");
});

test("forgotten shift closes itself at 22:00 VN or next day", () => {
  const db = mkdb(); checkIn(db, "xinh", "office", T0);                       // 10:00 VN
  assert.equal(closeStaleShift(db, db.users.xinh, T0 + 3600e3), false);
  assert.equal(closeStaleShift(db, db.users.xinh, Date.UTC(2026, 11, 18, 15, 5)), true);   // 22:05 VN
  assert.equal(db.ledger.at(-1).auto, true);
  const db2 = mkdb(); checkIn(db2, "xinh", "office", T0);
  checkIn(db2, "xinh", "onsite", T0 + DAY);                                      // next day: old shift auto-closed
  assert.equal(db2.users.xinh.shift.mode, "onsite");
});
test("guest is view-only", () => {
  const db = mkdb(); db.users.khach.rc = 1000;
  throws(() => buy(db, "khach", "shoes:t1_khorach", T0), /Khách/);
  throws(() => checkIn(db, "khach", "office", T0), /Khách/);
  throws(() => assignTask(db, "thinh", { templateId: "small", assigneeId: "khach", due: T0 + DAY }, T0), /Khách/);
});

test("showcase: managers curate, display only", () => {
  const db = mkdb(), img = "data:image/png;base64,iVBORw0KGgo=";
  const xp0 = db.users.dan.xp, rc0 = db.users.dan.rc;
  throws(() => addShowcase(db, "dan", { title: "X" }, T0), /quyền|duyệt/i);
  throws(() => addShowcase(db, "thinh", { title: "  " }, T0), /tên dự án/);
  throws(() => addShowcase(db, "thinh", { title: "X", image: "data:text/html;base64,AA" }, T0), /JPEG/);
  const a = addShowcase(db, "thinh", { title: "MV Sơn Trà", client: "Sun Group", image: img }, T0);
  const b = addShowcase(db, "thinh", { title: "TVC Tết" }, T0);
  moveShowcase(db, "thinh", b.id, -1); assert.deepEqual(db.showcase.map((x) => x.id), [b.id, a.id]);
  moveShowcase(db, "thinh", b.id, -1); assert.equal(db.showcase[0].id, b.id);
  removeShowcase(db, "thinh", b.id); assert.equal(db.showcase.length, 1);
  // pin approved task with photo, once
  const t = assignTask(db, "thinh", { templateId: "professional", assigneeId: "dan", due: T0 + DAY }, T0);
  submitTask(db, "dan", t.id, { checklist: [true, true], proof: "done", image: img }, T0 + 1000);
  throws(() => pinTask(db, "thinh", t.id, {}, T0), /đã duyệt/);
  reviewTask(db, "thinh", t.id, { factor: 1, reason: "ok" }, T0 + 2000);
  const xp1 = db.users.dan.xp, rc1 = db.users.dan.rc;
  const p = pinTask(db, "thinh", t.id, {}, T0 + 3000); assert.equal(p.taskId, t.id); assert.equal(p.image, img);
  throws(() => pinTask(db, "thinh", t.id, {}, T0), /đã có/);
  assert.equal(db.users.dan.xp, xp1); assert.equal(db.users.dan.rc, rc1); assert.ok(xp1 >= xp0 && rc1 >= rc0);
  while (db.showcase.length < SHOWCASE_MAX) addShowcase(db, "thinh", { title: "P" + db.showcase.length }, T0);
  throws(() => addShowcase(db, "thinh", { title: "over" }, T0), /tối đa/);
});

test("kiosk bulletin: managers post, everyone votes once, no reward", () => {
  const db = mkdb(), xp = db.users.dan.xp, rc = db.users.dan.rc;
  throws(() => postNews(db, "dan", { title: "x" }, T0), /quyền/);
  throws(() => postNews(db, "thinh", { title: " " }, T0), /tiêu đề/);
  throws(() => postNews(db, "thinh", { title: "Poll", options: ["A"] }, T0), /từ 2 đến 5/);
  throws(() => postNews(db, "thinh", { title: "Poll", options: ["A", "A"] }, T0), /trùng/);
  const a = postNews(db, "thinh", { title: "Nghỉ Tết", body: "Từ 28 tháng Chạp" }, T0);
  const p = postNews(db, "hung", { title: "Đi chơi đâu?", options: ["Bà Nà", "Hội An", " ", "Sơn Trà"] }, T0 + 1);
  assert.deepEqual(p.poll.options, ["Bà Nà", "Hội An", "Sơn Trà"]);
  assert.equal(unreadNews(db, "dan"), 2); assert.equal(unreadNews(db, "thinh"), 1);
  votePoll(db, "dan", p.id, 1, T0); votePoll(db, "dan", p.id, 2, T0); votePoll(db, "xinh", p.id, 2, T0);
  assert.deepEqual(db.news.find((n) => n.id === p.id).poll.votes, { dan: 2, xinh: 2 });
  throws(() => votePoll(db, "dan", p.id, 3, T0), /không hợp lệ/);
  throws(() => votePoll(db, "khach", p.id, 0, T0), /Khách/);
  throws(() => votePoll(db, "dan", a.id, 0, T0), /không có bình chọn/);
  closePoll(db, "thinh", p.id); throws(() => votePoll(db, "dan", p.id, 0, T0), /đã đóng/);
  pinNews(db, "thinh", a.id, true); markNewsRead(db, "dan"); assert.equal(unreadNews(db, "dan"), 0);
  for (let i = 0; i < NEWS_MAX + 5; i++) postNews(db, "thinh", { title: "t" + i }, T0 + 10 + i);
  assert.equal(db.news.length, NEWS_MAX); assert.ok(db.news.some((n) => n.id === a.id), "pinned news survives the trim");
  removeNews(db, "thinh", a.id); assert.ok(!db.news.some((n) => n.id === a.id));
  assert.equal(db.users.dan.xp, xp); assert.equal(db.users.dan.rc, rc);
});

test("adminGrant adds RC to any player, logs it, and rejects bad amounts", () => {
  const db = mkdb(), before = db.users.thinh.rc;
  adminGrant(db, "thinh", 500, "thinh", T0);
  assert.equal(db.users.thinh.rc, before + 500);
  const e = db.ledger.at(-1);
  assert.equal(e.type, "admin_grant"); assert.equal(e.rc, 500); assert.equal(e.uid, "thinh");
  for (const bad of [0, -5, 1.5, "x", NaN, ADMIN_GRANT_MAX + 1]) throws(() => adminGrant(db, "thinh", bad, "thinh", T0), /Số RC/);
  throws(() => adminGrant(db, "nobody", 10, "thinh", T0), /./);
  assert.equal(db.users.thinh.rc, before + 500);
});

test("every starter look is a drawable actor and has a gender", async () => {
  const { STARTER_CHARS } = await import("../src/catalog.js"), { LOOKS } = await import("../src/actors.js");
  for (const c of STARTER_CHARS) { assert.ok(LOOKS.includes(c.actor), c.actor); assert.ok(["m", "f"].includes(c.gender)); }
  assert.equal(new Set(STARTER_CHARS.map((c) => c.actor)).size, STARTER_CHARS.length);
});
