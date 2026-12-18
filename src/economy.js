// Pure economy rules. No DOM, no storage: the same module can run inside a backend (authoritative).
// All functions take `db` + explicit `now` (ms epoch) and either mutate db and return a result, or throw EconomyError.
import { TASKS, DEFAULT_CHECKLIST, SECONDARY_DAILY_CAP_RC, TASK_RULES, CHECKIN, findItem, VEHICLES, STARTER_ITEMS, STAFF } from "./catalog.js";
import { vnDay } from "./progress.js";

export class EconomyError extends Error {}
const fail = (msg) => { throw new EconomyError(msg); };

export function newUser(staff, appearance) {
  return {
    id: staff.id, name: staff.name, job: staff.job, canReview: staff.canReview, testFunds: !!staff.testFunds,
    xp: 0, rc: 0, lastCheckinDay: null, shift: null,
    inventory: [...STARTER_ITEMS],
    equipped: { vehicle: null, pet: null, home: {} },
    appearance: appearance || {},
  };
}
export function newDb(appearances = {}) {
  const users = {};
  for (const s of STAFF) users[s.id] = newUser(s, appearances[s.id]);
  return { users, tasks: [], ledger: [], seq: 1 };
}
const user = (db, id) => db.users[id] || fail("Không tìm thấy nhân sự");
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

// ---- shifts ----------------------------------------------------------------
export function checkIn(db, uid, mode, now) {
  const u = user(db, uid);
  if (!["office", "onsite"].includes(mode)) fail("Chế độ vào ca không hợp lệ");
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
  reviewer(db, by); user(db, assigneeId);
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
export function submitTask(db, uid, taskId, { checklist, proof, hasImage = false }, now) {
  const t = task(db, taskId);
  if (t.assigneeId !== uid) fail("Chỉ người được giao mới nộp được");
  if (!["assigned", "rejected"].includes(t.status)) fail("Nhiệm vụ không ở trạng thái nộp được");
  if (now > t.due) fail("Nhiệm vụ đã quá hạn, cần được gia hạn");
  if (!Array.isArray(checklist) || checklist.length !== t.checklist.length || !checklist.every(Boolean)) fail("Cần tích đủ checklist");
  if (typeof proof !== "string" || !proof.trim()) fail("Cần mô tả minh chứng");
  t.checklist.forEach((c) => { c.done = true; });
  t.proof = proof.trim().slice(0, 1000); t.hasImage = !!hasImage;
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

// Revoke after approval: RC clawback entry, XP kept. If wallet is short, refuse everything (accountant handles).
export function revokeTask(db, by, taskId, reason, now) {
  reviewer(db, by); const t = task(db, taskId);
  if (t.status !== "approved") fail("Chỉ hủy được việc đã duyệt");
  if (typeof reason !== "string" || !reason.trim()) fail("Cần ghi lý do hủy");
  const u = user(db, t.assigneeId);
  if (u.rc < t.reward.rc) fail("Ví không đủ RC để thu hồi, chuyển kế toán xử lý");
  u.rc -= t.reward.rc; t.status = "revoked"; t.history.push({ at: now, by, action: "revoked", reason: reason.trim() });
  log(db, { at: now, uid: u.id, type: "revoke", taskId: t.id, xp: 0, rc: -t.reward.rc, by, note: reason.trim().slice(0, 200) });
  return t;
}

// ---- shop & equipment ------------------------------------------------------
export const owns = (u, itemId) => u.inventory.includes(itemId);
export function buy(db, uid, itemId, now) {
  const u = user(db, uid), item = findItem(itemId) || fail("Vật phẩm không tồn tại");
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
