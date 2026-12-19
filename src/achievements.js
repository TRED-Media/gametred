// Ranks, medals, team goal and day summary. Pure functions over data the backend already returns
// (user, tasks, ledger, garden): no DOM, no storage, so a server can run the same code.
// Brief rule: medals and ranks are titles only. They never add XP or RC and have no price.
import { TASKS, TIERS, findItem, SEEDS, FISH } from "./catalog.js";
import { levelInfo, vnDay, vnHour } from "./progress.js";

// Rank = badge colour on top of the brief's level titles (titles themselves are unchanged).
export const RANKS = [
  { min: 1, id: "dong-nhat", name: "Đồng nhạt", color: "#c9a27e", dark: "#6e4b2e" },
  { min: 5, id: "dong", name: "Đồng", color: "#d4823c", dark: "#7a3f12" },
  { min: 10, id: "bac", name: "Bạc", color: "#cfd8e6", dark: "#5b6b85" },
  { min: 15, id: "vang", name: "Vàng", color: "#ffd24a", dark: "#9a6a00" },
  { min: 20, id: "bach-kim", name: "Bạch kim", color: "#9ff0ff", dark: "#2a7d93" },
  { min: 30, id: "kim-cuong", name: "Kim cương", color: "#d9b8ff", dark: "#6a3fb5" },
];
export const rankOf = (level) => RANKS.reduce((r, x) => (level >= x.min ? x : r), RANKS[0]);
export function rankInfo(xp) {
  const li = levelInfo(xp), r = rankOf(li.level), i = RANKS.indexOf(r), next = RANKS[i + 1] || null;
  return { ...li, rank: r, rankIdx: i, nextRank: next };
}

export const MEDAL_TIERS = ["", "Đồng", "Bạc", "Vàng"];
// steps: thresholds for bronze / silver / gold (one step = a single gold medal). The glyph is assets/v2/medals/<id>.png (art V7);
// the `icon` argument is only used by the 4 outfit-set medals (set-*), which have no V7 glyph yet.
const M = (id, group, name, icon, steps, desc, value, hidden = false) => ({ id, group, name, icon: id.startsWith("set-") ? icon : "medals/" + id, steps, desc, value, hidden });
const tpl = (id) => (s) => s.byTpl[id] || 0;
export const MEDAL_GROUPS = { attend: "Chuyên cần", work: "Công việc", collect: "Cửa hàng và sưu tập", garden: "Vườn và câu cá", team: "Gắn kết", secret: "Bí mật" };
export const MEDALS = [
  M("first-day", "attend", "Ngày đầu tiên", "ui3/icon_at_office", [1], () => "Check-in lần đầu", (s) => s.checkins),
  M("streak", "attend", "Chuyên cần", "ui/calendar", [7, 14, 30], (n) => `${n} ngày làm việc liên tiếp có check-in (Chủ nhật không tính)`, (s) => s.bestStreak),
  M("shifts", "attend", "Đủ ca", "ui/clock", [20, 60, 150], (n) => `${n} ca tự đóng đúng (không để máy tự đóng)`, (s) => s.closedShifts),
  M("first-task", "work", "Việc đầu tiên", "ui/check", [1], () => "Nhiệm vụ đầu tiên được duyệt", (s) => s.approved),
  M("on-time", "work", "Đúng hẹn", "ui/clock", [10, 30, 100], (n) => `${n} việc nộp đúng hạn và được duyệt`, (s) => s.onTime),
  M("exceed", "work", "Vượt kỳ vọng", "ui/star", [5, 15, 40], (n) => `${n} lần được duyệt 120%`, (s) => s.exceed),
  M("clean", "work", "Một lần là xong", "ui/gem", [15, 40, 100], (n) => `${n} việc duyệt ngay lần nộp đầu, không bị trả lại`, (s) => s.firstTry),
  M("photo-set", "work", "Bàn giao dự án", "ui/photo", [10, 30, 80], (n) => `${n} lần bàn giao bộ ảnh dự án`, tpl("professional")),
  M("post", "work", "Bậc thầy hậu kỳ", "ui/camera", [10, 25, 60], (n) => `${n} việc hậu kỳ dự án phức tạp`, tpl("complex")),
  M("show", "work", "Linh hồn show", "ui/trophy", [5, 15, 40], (n) => `${n} nhiệm vụ chính trong show`, tpl("show")),
  M("skill", "work", "Chứng nhận kỹ năng", "ui/id", [1, 3, 6], (n) => `${n} chứng nhận kỹ năng`, tpl("skill")),
  M("team-task", "team", "Đội trưởng", "ui/heart", [5, 15, 40], (n) => `${n} nhiệm vụ tập thể`, tpl("team")),
  M("new-look", "collect", "Diện mạo mới", "ui/slot_top", [1], () => "Mua món áo, kính, mũ hoặc giày đầu tiên", (s) => s.wear),
  ...TIERS.slice(1).map((t, i) => M(`set-${t.id}`, "collect", `Bộ cánh ${t.name}`, "ui/bag", [4], () => `Sở hữu đủ áo, kính, mũ, giày bậc ${t.name}`, (s) => s.setCount[i + 1] || 0)),
  M("rider", "collect", "Hội xe", "ui/slot_pet", [1, 3, 6], (n) => `Sở hữu ${n} dòng xe khác nhau`, (s) => s.lines),
  M("signature", "collect", "Signature", "ui/gem", [1], () => "Nâng một xe lên bản Signature", (s) => s.signature),
  M("pets", "collect", "Bạn thú", "ui/slot_vehicle", [1, 5, 12], (n) => `Có ${n} thú cưng`, (s) => s.pets),
  M("farmer", "garden", "Nhà nông", "ui/gift", [4, 10, SEEDS.length], (n) => `Thu hoạch ${n} loại cây khác nhau`, (s) => s.cropKinds),
  M("angler", "garden", "Cần thủ", "ui/map", [6, 14, FISH.length], (n) => `Câu được ${n} loài cá`, (s) => s.fishKinds),
  M("catches", "garden", "Chăm câu", "ui/box", [20, 80, 250], (n) => `Tổng ${n} con cá`, (s) => s.fishTotal),
  M("legend-fish", "garden", "Săn cá huyền thoại", "ui/trophy", [1], () => "Câu được cá bậc Huyền thoại", (s) => s.legendFish),
  M("reviewer", "team", "Người duyệt công tâm", "ui/quests", [30, 100, 300], (n) => `Duyệt ${n} việc của người khác`, (s) => s.reviews),
  M("mentor", "team", "Người dẫn đường", "ui/mail", [20, 60, 150], (n) => `Giao ${n} việc cho đồng đội`, (s) => s.assigned),
  M("night-owl", "secret", "Cú đêm", "ui/star", [1], () => "Nộp việc sau 22:00", (s) => s.nightSubmit, true),
  M("early-bird", "secret", "Chim sớm", "ui/bell", [1], () => "Check-in trước 7:30", (s) => s.early, true),
  M("fashion", "secret", "Lên đồ đủ bộ", "ui/slot_hat", [1], () => "Mặc cùng lúc áo, kính, mũ và giày", (s) => s.fullOutfit, true),
  M("green", "secret", "Tay xanh", "ui/heart", [50], () => "Thu hoạch tổng 50 lần", (s) => s.harvestTotal, true),
  M("lotus", "secret", "Cá sen", "ui/gift", [1], () => "Câu được Cá sen", (s) => s.lotus, true),
];

const DAY = 86400e3;
const dayMs = (d) => Date.parse(d + "T00:00:00Z");   // VN day key -> comparable number
// Longest run of check-in days where only Sundays may sit between two days.
function bestStreak(days) {
  const list = [...new Set(days)].sort();
  let best = 0, run = 0, prev = null;
  for (const d of list) {
    if (prev) {
      let gap = (dayMs(d) - dayMs(prev)) / DAY, ok = gap === 1;
      if (gap === 2 && new Date(dayMs(prev) + DAY).getUTCDay() === 0) ok = true;   // skipped day is a Sunday
      run = ok ? run + 1 : 1;
    } else run = 1;
    best = Math.max(best, run); prev = d;
  }
  return best;
}

// All counters the medals need, from { user, tasks (all), ledger (this user's), garden }.
export function statsOf({ user, tasks = [], ledger = [], garden = null }) {
  const mine = ledger.filter((e) => e.uid === user.id);
  const checks = mine.filter((e) => e.type === "checkin");
  const done = tasks.filter((t) => t.assigneeId === user.id && t.status === "approved");
  const byTpl = {}; for (const t of done) byTpl[t.templateId] = (byTpl[t.templateId] || 0) + 1;
  const inv = (user.inventory || []).map(findItem).filter(Boolean);
  const wear = inv.filter((i) => i.kind === "gear" && ["top", "glasses", "hat", "shoes"].includes(i.slot));
  const setCount = {}; for (let ti = 0; ti < TIERS.length; ti++) setCount[ti] = new Set(wear.filter((w) => w.tierIdx === ti).map((w) => w.slot)).size;
  const veh = inv.filter((i) => i.kind === "vehicle"), g = garden || { harvest: {}, fish: {} };
  const fishIds = Object.keys(g.fish || {}).filter((k) => g.fish[k]?.n > 0), look = user.appearance || {};
  return {
    checkins: checks.length, bestStreak: bestStreak(checks.map((e) => vnDay(new Date(e.at)))),
    early: checks.some((e) => { const h = new Date(e.at + 7 * 3600e3); return h.getUTCHours() * 60 + h.getUTCMinutes() < 450; }) ? 1 : 0,
    closedShifts: mine.filter((e) => e.type === "checkout" && !e.auto).length,
    approved: done.length, byTpl,
    onTime: done.filter((t) => t.submittedAt && t.submittedAt <= t.due).length,
    exceed: done.filter((t) => t.review?.factor === 1.2).length,
    firstTry: done.filter((t) => !t.history?.some((h) => h.action === "rejected")).length,
    nightSubmit: tasks.some((t) => t.assigneeId === user.id && t.submittedAt && (vnHour(t.submittedAt) >= 22 || vnHour(t.submittedAt) < 5)) ? 1 : 0,
    reviews: tasks.filter((t) => t.history?.some((h) => h.by === user.id && (h.action === "approved" || h.action === "rejected")) && t.assigneeId !== user.id).length,
    assigned: tasks.filter((t) => t.assignerId === user.id && t.assigneeId !== user.id).length,
    wear: wear.length, setCount,
    fullOutfit: ["top", "glasses", "hat", "shoes"].every((k) => look[k]) ? 1 : 0,
    lines: new Set(veh.map((v) => v.line)).size, signature: veh.some((v) => v.versionIdx === 3) ? 1 : 0,
    pets: inv.filter((i) => i.kind === "pet").length,
    cropKinds: Object.values(g.harvest || {}).filter((n) => n > 0).length,
    harvestTotal: Object.values(g.harvest || {}).reduce((a, n) => a + (n || 0), 0),
    fishKinds: fishIds.length, fishTotal: fishIds.reduce((a, k) => a + g.fish[k].n, 0),
    legendFish: fishIds.some((k) => FISH.find((f) => f.id === k)?.rarity === 4) ? 1 : 0,
    lotus: fishIds.includes("sen") ? 1 : 0,
  };
}

// tier: 0 = not yet, 1..3 = bronze/silver/gold (a single-step medal jumps straight to 3 = gold).
export function medalsOf(data) {
  const s = statsOf(data);
  return MEDALS.map((m) => {
    const value = m.value(s), got = m.steps.filter((x) => value >= x).length;
    const tier = m.steps.length === 1 ? (got ? 3 : 0) : got, next = m.steps[got] ?? null;
    return { id: m.id, group: m.group, name: m.name, icon: m.icon, hidden: m.hidden, tier, value, next, desc: m.desc(next ?? m.steps[m.steps.length - 1]), steps: m.steps };
  });
}
// Distinct key per earned tier, used by the client to announce new medals once.
export const medalKeys = (list) => list.filter((m) => m.tier).map((m) => `${m.id}:${m.tier}`);

// ---- team goal: main / team / skill tasks approved this VN week (Monday start). Shared progress, no reward.
export const TEAM_WEEK_TARGET = 12;
export function weekStart(now) {
  const d = vnDay(new Date(now)), ms = dayMs(d), dow = (new Date(ms).getUTCDay() + 6) % 7;   // 0 = Monday
  return ms - dow * DAY - 7 * 3600e3;   // VN midnight of Monday, as epoch ms
}
export function teamWeek(tasks, now, target = TEAM_WEEK_TARGET) {
  const from = weekStart(now);
  const ok = tasks.filter((t) => t.status === "approved" && !TASKS[t.templateId]?.secondary && t.review?.at >= from);
  return { done: ok.length, target, from, people: new Set(ok.map((t) => t.assigneeId)).size };
}

// ---- end-of-shift summary for one user and VN day
export function daySummary({ user, tasks = [], ledger = [] }, now) {
  const day = vnDay(new Date(now)), today = ledger.filter((e) => e.uid === user.id && vnDay(new Date(e.at)) === day);
  return {
    day, xp: today.reduce((a, e) => a + (e.xp || 0), 0), rc: today.filter((e) => e.type !== "test_grant").reduce((a, e) => a + (e.rc || 0), 0),
    approved: today.filter((e) => e.type === "task_reward").length,
    submitted: tasks.filter((t) => t.assigneeId === user.id && t.submittedAt && vnDay(new Date(t.submittedAt)) === day).length,
    open: tasks.filter((t) => t.assigneeId === user.id && (t.status === "assigned" || t.status === "rejected")).length,
  };
}
