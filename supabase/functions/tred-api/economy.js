// Pure economy rules. No DOM, no storage: the same module can run inside a backend (authoritative).
// All functions take `db` + explicit `now` (ms epoch) and either mutate db and return a result, or throw EconomyError.
import { TASKS, DEFAULT_CHECKLIST, SECONDARY_DAILY_CAP_RC, TASK_RULES, CHECKIN, findItem, VEHICLES, STARTER_ITEMS, STAFF, GARDEN_PLOTS, SEEDS, FISH, FISH_COOLDOWN_MS, isHiddenWear } from "./catalog.js";
import { vnDay, vnHour } from "./progress.js";

export class EconomyError extends Error {}
const fail = (msg) => { throw new EconomyError(msg); };

export function newUser(staff, appearance) {
  return {
    id: staff.id, name: staff.name, job: staff.job, canReview: staff.canReview, testFunds: !!staff.testFunds, canSettle: !!staff.canSettle, guest: !!staff.guest,
    xp: 0, rc: 0, lastCheckinDay: null, shift: null,
    inventory: [...STARTER_ITEMS],
    equipped: { vehicle: null, pet: null, home: {} },
    appearance: appearance || {},
  };
}
export function newDb(appearances = {}) {
  const users = {};
  for (const s of STAFF) users[s.id] = newUser(s, appearances[s.id]);
  return { users, tasks: [], ledger: [], settlements: [], showcase: [], news: [], seq: 1 };
}
const user = (db, id) => db.users[id] || fail("Không tìm thấy nhân sự");
// Roles come from the roster for saves made before the flag existed.
const roster = (u) => STAFF.find((s) => s.id === u.id) || {};
export const isGuest = (u) => !!(u.guest || roster(u).guest);
export const canSettle = (u) => !!(u.canSettle || roster(u).canSettle);
const noGuest = (u, what) => { if (isGuest(u)) fail(`Tài khoản Khách chỉ xem, không ${what}`); };
const nextId = (db, p) => `${p}${db.seq++}`;
const log = (db, e) => { db.ledger.push({ id: nextId(db, "L"), ...e }); };

// Local test only: add a staff member (the real roster comes from the dashboard). The office layout gives every listed user a desk.
export function addStaff(db, byId, { name, job }, now) {
  if (!user(db, byId).testFunds) fail("Chỉ Giám đốc mới thêm nhân sự trong bản thử");
  name = String(name || "").trim().slice(0, 24); job = String(job || "Nhân viên").trim().slice(0, 40) || "Nhân viên";
  if (!name) fail("Cần nhập tên nhân sự");
  const base = "u_" + (name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "") || "x");
  let id = base, n = 2; while (db.users[id]) id = base + n++;
  db.users[id] = newUser({ id, name, job, canReview: false });
  log(db, { at: now, uid: byId, type: "add_staff", xp: 0, rc: 0, note: `Thêm nhân sự ${name}` });
  return db.users[id];
}

// ---- local test mode (director only; the remote backend never exposes this) ----
export const TEST_FUNDS_RC = 10_000_000;
export function testGrant(db, uid, now) {
  const u = user(db, uid);
  if (!u.testFunds) fail("Chỉ Giám đốc mới có chế độ test");
  const add = Math.max(0, TEST_FUNDS_RC - u.rc);
  u.rc += add; log(db, { at: now, uid, type: "test_grant", xp: 0, rc: add, note: "Nạp ví thử nghiệm" });
  return u;
}

// ---- admin top-up (remote backend only: the server decides who the admin is, from the signed-in account) ----
export const ADMIN_GRANT_MAX = 1_000_000;
export function adminGrant(db, targetId, amount, byId, now) {
  const u = user(db, targetId), n = Number(amount);
  if (!Number.isInteger(n) || n < 1 || n > ADMIN_GRANT_MAX) fail(`Số RC phải từ 1 đến ${ADMIN_GRANT_MAX.toLocaleString("en-US")}`);
  u.rc += n; log(db, { at: now, uid: u.id, type: "admin_grant", xp: 0, rc: n, by: byId, note: "Admin cấp RC" });
  return u;
}

// ---- shifts ----------------------------------------------------------------
// A shift left open is closed automatically at SHIFT_AUTO_CLOSE_H (VN time) or on the next VN day, so a forgotten
// check-out never blocks tomorrow's check-in. Returns true when it closed one.
export const SHIFT_AUTO_CLOSE_H = 22;
export function closeStaleShift(db, u, now) {
  if (!u.shift) return false;
  const start = u.shift.start, sameDay = vnDay(new Date(start)) === vnDay(new Date(now));
  if (sameDay && (vnHour(now) < SHIFT_AUTO_CLOSE_H || vnHour(start) >= SHIFT_AUTO_CLOSE_H)) return false;
  u.shift = null; log(db, { at: now, uid: u.id, type: "checkout", auto: true, xp: 0, rc: 0, note: "Tự đóng ca (quên đóng)" });
  return true;
}
export function sweepShifts(db, now) { let n = 0; for (const u of Object.values(db.users)) if (closeStaleShift(db, u, now)) n++; return n; }
export function checkIn(db, uid, mode, now) {
  const u = user(db, uid);
  noGuest(u, "vào ca");
  if (!["office", "onsite"].includes(mode)) fail("Chế độ vào ca không hợp lệ");
  closeStaleShift(db, u, now);
  if (u.shift) fail("Phải đóng ca đang mở trước khi vào ca mới");
  const day = vnDay(new Date(now));
  if (u.lastCheckinDay === day) fail("Hôm nay bạn đã check-in rồi");
  u.shift = { mode, start: now }; u.lastCheckinDay = day;
  u.xp += CHECKIN.xp; u.rc += CHECKIN.rc;
  log(db, { at: now, uid, type: "checkin", xp: CHECKIN.xp, rc: CHECKIN.rc, note: mode === "onsite" ? "Onsite" : "At Office" });
  return u;
}
export function checkOut(db, uid, now) {
  const u = user(db, uid);
  if (!u.shift) fail("Chưa có ca nào đang mở");
  u.shift = null; log(db, { at: now, uid, type: "checkout", xp: 0, rc: 0, note: "" });
  return u;
}

// ---- tasks -----------------------------------------------------------------
function reviewer(db, id) { const r = user(db, id); if (!r.canReview) fail("Bạn không có quyền giao/duyệt nhiệm vụ"); return r; }
const task = (db, id) => db.tasks.find((t) => t.id === id) || fail("Không tìm thấy nhiệm vụ");

export function assignTask(db, by, { templateId, assigneeId, due }, now) {
  reviewer(db, by); const a = user(db, assigneeId);
  if (assigneeId === by) fail("Không tự giao việc cho mình: người giao cũng là người duyệt");
  if (isGuest(a)) fail("Khách không nhận nhiệm vụ");
  if (!TASKS[templateId]) fail("Mẫu nhiệm vụ không tồn tại");
  if (!Number.isFinite(due) || due <= now) fail("Hạn phải ở tương lai");
  const t = {
    id: nextId(db, "T"), templateId, assigneeId, assignerId: by, due, status: "assigned",
    checklist: DEFAULT_CHECKLIST.map((text) => ({ text, done: false })), proof: "",
    submittedAt: null, review: null, reward: null, history: [{ at: now, by, action: "assigned" }],
  };
  db.tasks.push(t); return t;
}
export function extendTask(db, by, taskId, due, now) {
  reviewer(db, by); const t = task(db, taskId);
  if (!["assigned", "rejected"].includes(t.status)) fail("Chỉ gia hạn được việc chưa nộp hoặc bị trả lại");
  if (due <= now) fail("Hạn mới phải ở tương lai");
  t.due = due; t.history.push({ at: now, by, action: "extended" }); return t;
}
const IMAGE_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/, IMAGE_MAX = 300_000;   // optional photo proof (brief section 5.2)
export function submitTask(db, uid, taskId, { checklist, proof, image = null }, now) {
  const t = task(db, taskId);
  if (t.assigneeId !== uid) fail("Chỉ người được giao mới nộp được");
  if (!["assigned", "rejected"].includes(t.status)) fail("Nhiệm vụ không ở trạng thái nộp được");
  if (now > t.due) fail("Nhiệm vụ đã quá hạn, cần được gia hạn");
  if (!Array.isArray(checklist) || checklist.length !== t.checklist.length || !checklist.every(Boolean)) fail("Cần tích đủ checklist");
  if (typeof proof !== "string" || !proof.trim()) fail("Cần mô tả minh chứng");
  if (image != null && (typeof image !== "string" || image.length > IMAGE_MAX || !IMAGE_RE.test(image))) fail("Ảnh minh chứng phải là JPEG, PNG hoặc WebP, tối đa khoảng 200 KB");
  t.checklist.forEach((c) => { c.done = true; });
  t.proof = proof.trim().slice(0, 1000); t.image = image || null; t.hasImage = !!image;
  t.submittedAt = now; t.status = "submitted"; t.history.push({ at: now, by: uid, action: "submitted" });
  return t;
}

export function secondaryRcToday(db, uid, day) {
  return db.ledger.filter((e) => e.uid === uid && e.type === "task_reward" && e.secondary && vnDay(new Date(e.at)) === day)
    .reduce((s, e) => s + e.rc, 0);
}

// factor: 0 -> rejected, 1 -> standard, 1.2 -> exceeds (needs evidence flag, full checklist, on time).
export function reviewTask(db, by, taskId, { factor, reason, exceedsEvidence = false, selfCausedFix = false }, now) {
  reviewer(db, by); const t = task(db, taskId);
  if (t.status !== "submitted") fail("Chỉ xử lý được việc đang chờ duyệt");
  if (t.assigneeId === by) fail("Người duyệt phải khác người làm");
  if (![0, 1, 1.2].includes(factor)) fail("Mức đánh giá phải là 0%, 100% hoặc 120%");
  if (typeof reason !== "string" || !reason.trim()) fail("Cần ghi lý do");
  const rv = { reviewerId: by, factor, reason: reason.trim().slice(0, 500), at: now };
  if (factor === 0) {
    t.status = "rejected"; t.review = rv; t.history.push({ at: now, by, action: "rejected" }); return t;
  }
  if (factor === 1.2) {
    if (!exceedsEvidence) fail("Mức 120% cần bằng chứng vượt tiêu chí");
    if (!t.checklist.every((c) => c.done)) fail("Mức 120% cần đủ checklist");
    if (t.submittedAt > t.due) fail("Mức 120% cần nộp đúng hạn");
  }
  const tpl = TASKS[t.templateId], day = vnDay(new Date(now));
  const same = db.ledger.filter((e) => e.uid === t.assigneeId && e.type === "task_reward" && e.templateId === t.templateId);
  if (same.filter((e) => vnDay(new Date(e.at)) === day).length >= TASK_RULES.perDay) fail("Mẫu này đã nhận thưởng hôm nay");
  const lastAt = same.reduce((m, e) => Math.max(m, e.at), 0);
  if (lastAt && now - lastAt < TASK_RULES.cooldownHours * 3600e3) fail(`Phải cách lần thưởng trước ít nhất ${TASK_RULES.cooldownHours} giờ`);

  let xp = Math.round(tpl.xp * factor), rcRequired = Math.round(tpl.rc * factor), rc = rcRequired, capped = false;
  if (selfCausedFix) { xp = 0; rc = 0; rcRequired = 0; }
  else if (tpl.secondary) {
    const remaining = Math.max(0, SECONDARY_DAILY_CAP_RC - secondaryRcToday(db, t.assigneeId, day));
    if (rc > remaining) { rc = remaining; capped = true; }
  }
  const u = user(db, t.assigneeId); u.xp += xp; u.rc += rc;
  t.status = "approved"; t.review = { ...rv, selfCausedFix }; t.reward = { xp, rc, rcRequired, capped };
  t.history.push({ at: now, by, action: "approved" });
  log(db, { at: now, uid: u.id, type: "task_reward", taskId: t.id, templateId: t.templateId, secondary: tpl.secondary, xp, rc, by, note: tpl.name + (capped ? " (chạm trần 60 RC/ngày)" : "") });
  return t;
}

// Revoke after approval: RC clawback entry, XP kept. If the wallet is short nothing is taken: the revoke is handed to the
// accountant as an open settlement (task.pendingSettlement) instead of failing, so it is not lost.
export function revokeTask(db, by, taskId, reason, now) {
  reviewer(db, by); const t = task(db, taskId);
  if (t.status !== "approved") fail("Chỉ hủy được việc đã duyệt");
  if (typeof reason !== "string" || !reason.trim()) fail("Cần ghi lý do hủy");
  if (t.pendingSettlement) fail("Việc này đang chờ kế toán xử lý");
  const u = user(db, t.assigneeId);
  if (u.rc < t.reward.rc) {
    if (!Array.isArray(db.settlements)) db.settlements = [];
    const s = { id: nextId(db, "S"), taskId: t.id, uid: u.id, amount: t.reward.rc, by, reason: reason.trim().slice(0, 200), at: now, status: "open" };
    db.settlements.push(s); t.pendingSettlement = s.id; t.history.push({ at: now, by, action: "revoke_pending", reason: s.reason });
    return { ...t, settlement: s };
  }
  doRevoke(db, t, u, by, reason.trim(), now);
  return t;
}
function doRevoke(db, t, u, by, reason, now) {
  u.rc -= t.reward.rc; t.status = "revoked"; t.pendingSettlement = null; t.history.push({ at: now, by, action: "revoked", reason });
  log(db, { at: now, uid: u.id, type: "revoke", taskId: t.id, xp: 0, rc: -t.reward.rc, by, note: reason.slice(0, 200) });
}
// Accountant: take the RC now that the wallet can pay ("collect"), or close it as handled outside the game ("close":
// the task is marked revoked, no RC moves in the game).
export function settleRevoke(db, by, settlementId, action, note, now) {
  const acc = user(db, by); if (!canSettle(acc)) fail("Chỉ kế toán xử lý ví thiếu");
  const s = (db.settlements || []).find((x) => x.id === settlementId) || fail("Không tìm thấy yêu cầu");
  if (s.status !== "open") fail("Yêu cầu đã xử lý");
  const t = task(db, s.taskId), u = user(db, s.uid);
  if (action === "collect") {
    if (u.rc < s.amount) fail(`Ví vẫn thiếu (cần ${s.amount}, có ${u.rc})`);
    doRevoke(db, t, u, by, s.reason, now); s.status = "collected";
  } else if (action === "close") {
    if (typeof note !== "string" || !note.trim()) fail("Cần ghi cách đã xử lý");
    t.status = "revoked"; t.pendingSettlement = null; t.history.push({ at: now, by, action: "revoked", reason: s.reason });
    log(db, { at: now, uid: u.id, type: "revoke", taskId: t.id, xp: 0, rc: 0, by, note: `Kế toán xử lý ngoài game: ${note.trim().slice(0, 160)}` });
    s.status = "closed"; s.note = note.trim().slice(0, 200);
  } else fail("Thao tác không hợp lệ");
  s.closedAt = now; s.closedBy = by;
  return s;
}

// ---- showcase: featured projects on the office screen. Display only: no XP, RC or price. Managers curate it.
export const SHOWCASE_MAX = 12;
const showcaseOf = (db) => (Array.isArray(db.showcase) ? db.showcase : (db.showcase = []));
const clip = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");
export function addShowcase(db, by, { title, client, when, note, image = null, taskId = null }, now) {
  reviewer(db, by); const list = showcaseOf(db);
  title = clip(title, 60); if (!title) fail("Cần tên dự án");
  if (image != null && (typeof image !== "string" || image.length > IMAGE_MAX || !IMAGE_RE.test(image))) fail("Ảnh phải là JPEG, PNG hoặc WebP, tối đa khoảng 200 KB");
  if (taskId && list.some((x) => x.taskId === taskId)) fail("Việc này đã có trên màn hình");
  if (list.length >= SHOWCASE_MAX) fail(`Màn hình chỉ chiếu tối đa ${SHOWCASE_MAX} dự án, hãy gỡ bớt`);
  const item = { id: nextId(db, "P"), title, client: clip(client, 60), when: clip(when, 30), note: clip(note, 240), image: image || null, taskId, by, at: now };
  list.push(item); return item;
}
// Pin an approved task that has photo proof: title from the template, people from the task.
export function pinTask(db, by, taskId, { title, client } = {}, now) {
  reviewer(db, by); const t = task(db, taskId);
  if (t.status !== "approved") fail("Chỉ ghim được việc đã duyệt");
  if (!t.image) fail("Việc này không có ảnh minh chứng");
  const who = user(db, t.assigneeId).name;
  return addShowcase(db, by, { title: clip(title, 60) || TASKS[t.templateId].name, client: clip(client, 60) || `Thực hiện: ${who}`, when: vnDay(new Date(t.review?.at || now)).split("-").reverse().join("/"), note: t.proof, image: t.image, taskId }, now);
}
export function removeShowcase(db, by, id) {
  reviewer(db, by); const list = showcaseOf(db), i = list.findIndex((x) => x.id === id);
  if (i < 0) fail("Không tìm thấy dự án"); list.splice(i, 1); return true;
}
export function moveShowcase(db, by, id, dir) {
  reviewer(db, by); const list = showcaseOf(db), i = list.findIndex((x) => x.id === id), j = i + (dir < 0 ? -1 : 1);
  if (i < 0) fail("Không tìm thấy dự án"); if (j < 0 || j >= list.length) return list;
  [list[i], list[j]] = [list[j], list[i]]; return list;
}

// ---- kiosk bulletin: announcements and polls. Display and voting only: no XP, RC or price.
export const NEWS_MAX = 30, POLL_OPTS = [2, 5];
const newsOf = (db) => (Array.isArray(db.news) ? db.news : (db.news = []));
// Managers post an announcement or a poll; `options` makes it a poll. Newest first, oldest dropped past NEWS_MAX.
export function postNews(db, by, { title, body, options = null, pinned = false }, now) {
  reviewer(db, by); const list = newsOf(db);
  title = clip(title, 80); body = clip(body, 600); if (!title) fail("Cần tiêu đề");
  let poll = null;
  if (options != null) {
    const opts = (Array.isArray(options) ? options : []).map((o) => clip(o, 40)).filter(Boolean);
    if (new Set(opts).size !== opts.length) fail("Các lựa chọn không được trùng nhau");
    if (opts.length < POLL_OPTS[0] || opts.length > POLL_OPTS[1]) fail(`Bình chọn cần từ ${POLL_OPTS[0]} đến ${POLL_OPTS[1]} lựa chọn`);
    poll = { options: opts, votes: {}, closed: false };
  }
  const item = { id: nextId(db, "N"), title, body, by, at: now, pinned: !!pinned, poll, reads: [by] };
  list.unshift(item); while (list.length > NEWS_MAX) { const i = list.map((x) => x.pinned).lastIndexOf(false); list.splice(i < 0 ? list.length - 1 : i, 1); }
  return item;
}
const newsItem = (db, id) => newsOf(db).find((x) => x.id === id) || fail("Không tìm thấy tin");
export function removeNews(db, by, id) { reviewer(db, by); const list = newsOf(db), i = list.indexOf(newsItem(db, id)); list.splice(i, 1); return true; }
export function pinNews(db, by, id, pinned) { reviewer(db, by); const n = newsItem(db, id); n.pinned = !!pinned; return n; }
export function votePoll(db, uid, id, option, now) {
  const u = user(db, uid), n = newsItem(db, id); noGuest(u, "bình chọn");
  if (!n.poll) fail("Tin này không có bình chọn"); if (n.poll.closed) fail("Bình chọn đã đóng");
  if (!Number.isInteger(option) || option < 0 || option >= n.poll.options.length) fail("Lựa chọn không hợp lệ");
  n.poll.votes[uid] = option; n.poll.at = now; return n;   // one vote per person, changeable until closed
}
export function closePoll(db, by, id) { reviewer(db, by); const n = newsItem(db, id); if (!n.poll) fail("Tin này không có bình chọn"); n.poll.closed = true; return n; }
export function markNewsRead(db, uid) { user(db, uid); for (const n of newsOf(db)) if (!n.reads.includes(uid)) n.reads.push(uid); return true; }
export const unreadNews = (db, uid) => newsOf(db).filter((n) => !n.reads.includes(uid)).length;

// ---- shop & equipment ------------------------------------------------------
export const owns = (u, itemId) => u.inventory.includes(itemId);
export function buy(db, uid, itemId, now) {
  const u = user(db, uid), item = findItem(itemId) || fail("Vật phẩm không tồn tại");
  noGuest(u, "mua đồ");
  if (item.kind === "gear" && isHiddenWear(item.slot, item.tierIdx)) fail("Món này đang được vẽ lại, tạm ngừng bán");
  if (owns(u, itemId)) fail("Bạn đã sở hữu vật phẩm này");
  if (item.kind === "vehicle" && item.versionIdx > 0) fail("Hãy mua bản Classic rồi nâng cấp dần");
  if (u.rc < item.price) fail(`Không đủ RC (cần ${item.price}, có ${u.rc})`);
  u.rc -= item.price; u.inventory.push(itemId); // XP is never spent
  log(db, { at: now, uid, type: "purchase", itemId, xp: 0, rc: -item.price, note: item.name });
  return u;
}
// Vehicle upgrade: one owned vehicle per line; each step costs the price difference, so reaching a version
// costs exactly what the old "buy that version" price was (no new price source).
export function upgradeVehicle(db, uid, line, now) {
  const u = user(db, uid), prefix = `veh:${String(line).toLowerCase()}:`;
  noGuest(u, "mua đồ");
  const cur = u.inventory.find((id) => id.startsWith(prefix)) || fail("Bạn chưa có xe thuộc dòng này");
  const curItem = findItem(cur), next = VEHICLES.find((v) => v.id.startsWith(prefix) && v.versionIdx === curItem.versionIdx + 1) || fail("Xe đã nâng cấp tối đa");
  const cost = next.price - curItem.price;
  if (u.rc < cost) fail(`Không đủ RC (cần ${cost}, có ${u.rc})`);
  u.rc -= cost; u.inventory[u.inventory.indexOf(cur)] = next.id;
  if (u.equipped.vehicle === cur) u.equipped.vehicle = next.id;
  log(db, { at: now, uid, type: "upgrade", itemId: next.id, xp: 0, rc: -cost, note: `Nâng cấp ${next.name}` });
  return u;
}
export function equip(db, uid, slot, itemId) {
  const u = user(db, uid);
  if (["vehicle", "pet"].includes(slot)) {
    if (itemId !== null && !(owns(u, itemId) && findItem(itemId)?.kind === slot)) fail("Chưa sở hữu vật phẩm này");
    u.equipped[slot] = itemId; return u;
  }
  if (slot.startsWith("home.")) {
    const key = slot.slice(5);
    if (itemId !== null && !(owns(u, itemId) && findItem(itemId)?.slot === key)) fail("Chưa sở hữu vật phẩm này");
    u.equipped.home[key] = itemId ? itemId.slice(key.length + 1) : null; return u; // e.g. "t3_chomgiau:2"
  }
  if (["top", "glasses", "hat", "shoes"].includes(slot)) {
    if (itemId !== null && !(owns(u, itemId) && findItem(itemId)?.slot === slot)) fail("Chưa sở hữu vật phẩm này");
    u.appearance[slot] = itemId ? itemId.slice(slot.length + 1) : null; return u; // e.g. "t2_thoatngheo:3"
  }
  fail("Vị trí trang bị không hợp lệ");
}

// ---- garden: planting and fishing ---------------------------------------------
// Collection only: nothing here touches xp, rc or the ledger (brief: new activities add no reward source).
export function gardenOf(u) {
  const g = u.garden && typeof u.garden === "object" ? u.garden : (u.garden = {});
  if (!Array.isArray(g.plots)) g.plots = [];
  while (g.plots.length < GARDEN_PLOTS) g.plots.push(null);
  g.plots.length = GARDEN_PLOTS;
  if (!g.harvest || typeof g.harvest !== "object") g.harvest = {};
  if (!g.fish || typeof g.fish !== "object") g.fish = {};
  return g;
}
// "empty" | "dry" (planted, waiting for water) | "growing" | "ripe"; `left` = ms until ripe, `progress` 0..1
export function plotState(plot, now) {
  if (!plot) return { state: "empty" };
  const seed = SEEDS.find((s) => s.id === plot.seed);
  if (!seed) return { state: "empty" };
  if (!plot.wateredAt) return { state: "dry", seed };
  const total = seed.growMin * 60e3, left = Math.max(0, plot.wateredAt + total - now);
  return { state: left ? "growing" : "ripe", seed, left, progress: 1 - left / total };
}
const plotAt = (g, i) => (Number.isInteger(i) && i >= 0 && i < GARDEN_PLOTS ? i : fail("Ô đất không hợp lệ"));
export function plantSeed(db, uid, plot, seedId, now) {
  const g = gardenOf(user(db, uid)), i = plotAt(g, plot);
  if (!SEEDS.some((s) => s.id === seedId)) fail("Hạt giống không tồn tại");
  if (plotState(g.plots[i], now).state !== "empty") fail("Ô đất này đang có cây");
  g.plots[i] = { seed: seedId, plantedAt: now, wateredAt: null };
  return g;
}
export function waterPlot(db, uid, plot, now) {
  const g = gardenOf(user(db, uid)), i = plotAt(g, plot), st = plotState(g.plots[i], now).state;
  if (st === "empty") fail("Ô đất chưa gieo hạt");
  if (st !== "dry") fail("Cây đã được tưới rồi");
  g.plots[i].wateredAt = now;
  return g;
}
export function harvestPlot(db, uid, plot, now) {
  const g = gardenOf(user(db, uid)), i = plotAt(g, plot), st = plotState(g.plots[i], now);
  if (st.state !== "ripe") fail(st.state === "empty" ? "Ô đất chưa gieo hạt" : "Cây chưa lớn xong");
  g.harvest[st.seed.id] = (g.harvest[st.seed.id] || 0) + 1; g.plots[i] = null;
  return { garden: g, seed: st.seed.id, total: g.harvest[st.seed.id] };
}
// One catch. `rnd` is injectable for tests; the server rolls the fish, never the client.
export function catchFish(db, uid, now, rnd = Math.random) {
  const g = gardenOf(user(db, uid));
  if (g.lastFishAt && now - g.lastFishAt < FISH_COOLDOWN_MS) fail("Thả câu chậm lại một chút");
  g.lastFishAt = now;
  let r = rnd() * FISH.reduce((s, f) => s + f.weight, 0), fish = FISH[0];
  for (const f of FISH) { if (r < f.weight) { fish = f; break; } r -= f.weight; }
  const size = Math.round(fish.size[0] + rnd() * (fish.size[1] - fish.size[0]));
  const rec = g.fish[fish.id] || { n: 0, best: 0 }, isNew = rec.n === 0, isBest = size > rec.best;
  g.fish[fish.id] = { n: rec.n + 1, best: Math.max(rec.best, size) };
  return { fish: fish.id, size, isNew, isBest, garden: g };
}
