import test from "node:test";
import assert from "node:assert/strict";
import { newDb, assignTask, submitTask, reviewTask, checkIn, checkOut, buy } from "../src/economy.js";
import { medalsOf, rankInfo, rankOf, teamWeek, daySummary, MEDALS } from "../src/achievements.js";

const DAY = 86400e3, T0 = Date.UTC(2026, 11, 14, 3, 0);   // Monday 10:00 VN
const medal = (list, id) => list.find((m) => m.id === id);
const data = (db, uid) => ({ user: db.users[uid], tasks: db.tasks, ledger: db.ledger, garden: db.users[uid].garden });

test("rank follows the brief's levels and adds badge tiers only", () => {
  assert.equal(rankOf(1).name, "Đồng nhạt"); assert.equal(rankOf(5).name, "Đồng"); assert.equal(rankOf(10).name, "Bạc");
  assert.equal(rankOf(15).name, "Vàng"); assert.equal(rankOf(20).name, "Bạch kim"); assert.equal(rankOf(30).name, "Kim cương");
  const r = rankInfo(9500); assert.equal(r.level, 20); assert.equal(r.title, "Huyền thoại T-RED"); assert.equal(r.nextRank.name, "Kim cương");
});
test("medals never touch xp or rc and count real work", () => {
  const db = newDb({});
  for (let d = 0; d < 7; d++) { checkIn(db, "dan", "office", T0 + d * DAY); checkOut(db, "dan", T0 + d * DAY + 3600e3); }   // Mon..Sun
  const t = assignTask(db, "thinh", { templateId: "show", assigneeId: "dan", due: T0 + 9 * DAY }, T0);
  submitTask(db, "dan", t.id, { checklist: [true, true], proof: "x" }, T0 + 1000);
  reviewTask(db, "hung", t.id, { factor: 1.2, reason: "tốt", exceedsEvidence: true }, T0 + 2000);
  const xp = db.users.dan.xp, rc = db.users.dan.rc, list = medalsOf(data(db, "dan"));
  assert.equal(db.users.dan.xp, xp); assert.equal(db.users.dan.rc, rc);
  assert.equal(medal(list, "first-day").tier, 3); assert.equal(medal(list, "first-task").tier, 3);
  assert.equal(medal(list, "streak").value, 7); assert.equal(medal(list, "streak").tier, 1);
  assert.equal(medal(list, "on-time").value, 1); assert.equal(medal(list, "exceed").value, 1);
  assert.equal(medalsOf(data(db, "hung")).find((m) => m.id === "reviewer").value, 1);
  assert.equal(medalsOf(data(db, "thinh")).find((m) => m.id === "mentor").value, 1);
});
test("streak skips Sundays only", () => {
  const db = newDb({});
  for (const d of [0, 1, 2, 3, 4, 5, 7, 8]) { checkIn(db, "xinh", "office", T0 + d * DAY); checkOut(db, "xinh", T0 + d * DAY + 1); }   // no Sunday (d=6)
  assert.equal(medal(medalsOf(data(db, "xinh")), "streak").value, 8);
  checkIn(db, "xinh", "office", T0 + 10 * DAY);   // Thursday after a Wednesday gap
  assert.equal(medal(medalsOf(data(db, "xinh")), "streak").value, 8);
});
test("team week counts approved main tasks since Monday", () => {
  const db = newDb({});
  const t = assignTask(db, "thinh", { templateId: "professional", assigneeId: "dan", due: T0 + DAY }, T0);
  submitTask(db, "dan", t.id, { checklist: [true, true], proof: "x" }, T0 + 1);
  reviewTask(db, "hung", t.id, { factor: 1, reason: "ok" }, T0 + 2);
  assert.deepEqual([teamWeek(db.tasks, T0 + DAY).done, teamWeek(db.tasks, T0 + 7 * DAY).done], [1, 0]);
  const s = daySummary(data(db, "dan"), T0 + 5);
  assert.deepEqual([s.xp, s.rc, s.approved], [40, 40, 1]);
});
test("medal list is well formed", () => {
  const ids = new Set(MEDALS.map((m) => m.id)); assert.equal(ids.size, MEDALS.length);
  for (const m of MEDALS) assert.ok(m.steps.length === 1 || m.steps.length === 3, m.id);
  const db = newDb({}); db.users.dan.rc = 1e5;
  for (const id of ["top:t2_thoatngheo", "glasses:t2_thoatngheo", "hat:t4_giaunucvach", "shoes:t2_thoatngheo"]) { try { buy(db, "dan", id, T0); } catch { /* hidden */ } }
  assert.equal(medal(medalsOf(data(db, "dan")), "new-look").tier, 3);
});
