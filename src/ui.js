// DOM panels (tasks, shop, wardrobe, wallet). All text is set via textContent (no innerHTML).
import { TASKS, TIERS, GEAR, VEHICLES, VEHICLE_LINES, PETS, GEAR_ART, COLOR_HUES, colorsOf, gearId, findItem, isHiddenWear, SECONDARY_DAILY_CAP_RC, STAFF, SEEDS, FISH, RARITY } from "./catalog.js";
import { plotState } from "./economy.js";
import { drawFish, plotLabel } from "./garden.js";
import { ASSET } from "./art.js";
import { levelInfo, vnDay } from "./progress.js";
import { medalsOf, rankInfo, teamWeek, statsOf, MEDAL_GROUPS, RANKS, weekStart } from "./achievements.js";
import { rankBadge, medalCard } from "./badges.js";
import { soundPrefs, setSound } from "./sound.js";
import { isGuest, canSettle } from "./economy.js";

const CANVAS_PREVIEW = { w: 384, h: 448 };
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "value" || k === "checked" || k === "disabled" || k === "type" || k === "placeholder" || k === "rows" || k === "min") el[k] = v;
    else el.setAttribute(k, v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) el.append(k.nodeType ? k : document.createTextNode(String(k)));
  return el;
}
const fmt = (ms) => new Date(ms).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour12: false, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const STATUS = { assigned: "Đã giao", submitted: "Chờ duyệt", rejected: "Bị trả lại", approved: "Đã duyệt", revoked: "Đã thu hồi" };
const ROOM_NAMES = { office: "Văn phòng", studio: "Studio", street: "Phố", cafe: "Quán cà phê", house: "Nhà", garden: "Vườn", shop: "Cửa hàng", warehouse: "Kho" };
const TITLE_ICON = { garage: "slot_pet", tech: "slot_monitor", photo: "camera", news: "bell", greenhouse: "gem", showcase: "photo", tasks: "quests", shop: "store", wardrobe: "profile", wallet: "rc", map: "map", settings: "settings", garden: "heart", profile: "trophy" };
const BUILDINGS = [["garage", "Gara", "garage"], ["tech", "Cửa hàng công nghệ", "tech_store"], ["photo", "Studio ảnh", "studio"], ["news", "Ki-ốt bảng tin", "kiosk"], ["greenhouse", "Nhà kính", "greenhouse"]];
const nameOf = (users, id) => (users.find((u) => u.id === id) || { name: id }).name;

// Photo proof: only data URLs the rules accepted are ever shown.
const LEDGER_VN = { purchase: "Mua", upgrade: "Nâng cấp", checkin: "Chấm công", checkout: "Kết thúc ca", task_reward: "Thưởng nhiệm vụ", revoke: "Thu hồi thưởng", test_grant: "Nạp ví thử", add_staff: "Thêm nhân sự" };
const proofImg = (t) => (typeof t.image === "string" && /^data:image\/(jpeg|png|webp);base64,/.test(t.image) ? h("img", { class: "proof-img", src: t.image, alt: "Ảnh minh chứng" }) : null);
// Downscale a picked photo to a small JPEG so it fits in storage (longest side 640 px).
// Starter-tour flags kept per browser and account (photo taken, bulletin read, rooms visited).
const TOUR_KEY = (id) => "tred-world-tour-" + id;
export function tourFlags(id) { try { return JSON.parse(localStorage.getItem(TOUR_KEY(id))) || {}; } catch { return {}; } }
export function setTourFlag(id, k, v) { const f = tourFlags(id); if (k === "room") { f.rooms = [...new Set([...(f.rooms || []), v])]; } else f[k] = v; try { localStorage.setItem(TOUR_KEY(id), JSON.stringify(f)); } catch { /* ignore */ } }
// File input with a Vietnamese, styled button and the picked file name (the native one shows English text).
function filePick(label) {
  const input = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp", class: "file-hidden" }), name = h("span", { class: "muted file-name" }, "Chưa chọn ảnh");
  input.addEventListener("change", () => { name.textContent = input.files[0]?.name || "Chưa chọn ảnh"; });
  return { input, el: h("label", { class: "file-pick" }, input, h("span", { class: "file-btn" }, "📷 " + label), name) };
}
async function shrinkImage(file) {
  if (!file) return null;
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("Ảnh minh chứng phải là JPEG, PNG hoặc WebP");
  const bmp = await createImageBitmap(file), k = Math.min(1, 640 / Math.max(bmp.width, bmp.height));
  const cv = document.createElement("canvas"); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
  cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height);
  return cv.toDataURL("image/jpeg", 0.72);
}
// Tasks waiting for this user: to do / returned, plus submissions to review for reviewers.
export const pendingTasks = (me, tasks) => tasks.filter((t) => (t.assigneeId === me.id && (t.status === "assigned" || t.status === "rejected")) || (me.canReview && t.status === "submitted" && t.assigneeId !== me.id)).length;

export class Panels {
  // api: { backend, me(), refresh(), toast(msg, bad), preview(canvas) }
  constructor(root, api) { this.root = root; this.api = api; this.tab = {}; }

  open(name) { this.current = name; document.getElementById("toast")?.classList.add("over-panel"); this.render(); }
  close() { this.current = null; this.root.hidden = true; this.root.textContent = ""; document.getElementById("toast")?.classList.remove("over-panel"); }

  // `done` = success toast (text or fn(result)), shown before the refresh so it is not buried by reminders
  async run(fn, sound = "ok", done = null) {
    let r;
    try { r = await fn(); } catch (e) { this.api.toast(e.message || "Có lỗi xảy ra", true); return; }   // keep the form as typed
    this.api.sfx?.(sound);
    if (done) this.api.toast(typeof done === "function" ? done(r) : done);
    await this.api.refresh(); this.render(); return r;
  }
  taskName(t) { return TASKS[t.templateId]?.name || t.templateId; }

  async render() {
    if (!this.current) return;
    const me = this.api.me(), b = this.api.backend, usersP = b.listUsers();
    // Start this panel's own reads now: identical in-flight GETs are shared, so they overlap with the user list instead of queueing behind it.
    const warm = { tasks: ["listTasks"], profile: ["listTasks", "ledger"], wallet: ["listTasks", "ledger"], garden: ["garden"], greenhouse: ["garden"], news: ["listNews"], showcase: ["listShowcase", "listTasks"] }[this.current] || [];
    for (const fn of warm) b[fn]?.(me.id)?.catch?.(() => {});
    const users = await usersP;
    const body = await ({ garage: () => this.shop(me, "veh"), tech: () => this.shop(me, "home"), photo: () => this.photo(me), news: () => this.news(me, users), greenhouse: () => this.greenhouse(me), showcase: () => this.showcase(me, users), profile: () => this.profile(me, users), tasks: () => this.tasks(me, users), shop: () => this.shop(me), wardrobe: () => this.wardrobe(me), wallet: () => this.wallet(me), map: () => this.map(me), settings: () => this.settings(me), garden: () => this.garden(me) }[this.current])();
    const titles = { garage: "Gara", tech: "Cửa hàng công nghệ", photo: "Studio ảnh", news: "Ki-ốt bảng tin", greenhouse: "Nhà kính và thủy cung", showcase: "Dự án nổi bật", profile: "Hồ sơ", tasks: "Nhiệm vụ", shop: "Cửa hàng", wardrobe: "Tủ đồ", wallet: "Ví và lịch sử", map: "Bản đồ", settings: "Cài đặt", garden: "Sổ tay vườn" };
    const keep = this.root.querySelector(".panel > :last-child"), top = keep && this.lastKey === this.current + ":" + this.tab[this.current] ? keep.scrollTop : 0;   // buying or equipping must not throw the list back to the top
    this.lastKey = this.current + ":" + this.tab[this.current];
    this.root.textContent = "";
    this.root.append(h("div", { class: "panel" },
      h("div", { class: "panel-head" }, h("img", { class: "ico", src: ASSET + "ui/" + TITLE_ICON[this.current] + ".png", alt: "" }), h("b", {}, titles[this.current]), h("span", { class: "grow" }),
        h("span", { class: "chip" }, `${me.name} · ${me.xp} XP · ${me.rc.toLocaleString("vi-VN")} RC`), h("button", { onclick: () => this.close() }, "Đóng")),
      body));
    this.root.hidden = false;
    const nb = this.root.querySelector(".panel > :last-child"); if (nb && top) nb.scrollTop = top;
    this.root.querySelector(".slot-tabs .on")?.scrollIntoView({ inline: "center", block: "nearest" });
  }

  tabs(key, names, current, rerender = true) {
    return h("div", { class: "tabs" }, names.map(([id, label]) => h("button", { class: id === current ? "on" : "", onclick: () => { this.tab[key] = id; this.render(); } }, label)));
  }

  // ------------------------------------------------------------------ tasks
  async tasks(me, users) {
    const tasks = await this.api.backend.listTasks();
    const tab = this.tab.tasks || "mine";
    const names = [["mine", "Của tôi"]];
    if (me.canReview) names.push(["manage", "Giao việc và duyệt"], ["overview", "Tổng quan"]);
    if (canSettle(me)) names.push(["settle", "Kế toán"]);
    const tabBar = this.tabs("tasks", names, tab);
    if (tab === "manage" && me.canReview) return h("div", {}, tabBar, this.manage(me, users, tasks));
    if (tab === "overview" && me.canReview) return h("div", {}, tabBar, await this.overview(me, users, tasks));
    if (tab === "settle" && canSettle(me)) return h("div", {}, tabBar, await this.settle(me, users, tasks));
    // My tasks: things to do first, then waiting for review, then finished ones.
    const order = { rejected: 0, assigned: 1, submitted: 2, approved: 3, revoked: 4 };
    const mine = tasks.filter((t) => t.assigneeId === me.id).reverse().sort((a, b) => order[a.status] - order[b.status]);
    const empty = isGuest(me) ? h("div", { class: "empty" }, h("b", {}, "Bạn đang tham quan với tài khoản Khách"), h("p", { class: "muted" }, "Khách không nhận nhiệm vụ. Hãy dạo Phố, Quán cà phê và Vườn, hoặc mở Bản đồ (phím M)."))
      : h("div", { class: "empty" }, h("b", {}, "Chưa có việc nào được giao cho bạn"),
        h("p", { class: "muted" }, me.shift ? "Bạn đang trong ca. Khi quản lý giao việc, việc sẽ hiện ở đây kèm thông báo." : "Bắt đầu ngày bằng Chấm công để nhận XP, rồi chờ quản lý giao việc."),
        me.canReview ? h("button", { class: "primary", onclick: () => { this.tab.tasks = "manage"; this.render(); } }, "Giao việc cho đồng đội") : null);
    return h("div", {}, tabBar, mine.length ? mine.map((t) => this.myTask(t, users)) : empty);
  }

  myTask(t, users) {
    const tpl = TASKS[t.templateId], late = Date.now() > t.due;
    const card = h("div", { class: "card" },
      h("div", { class: "row" }, h("b", {}, tpl.name), h("span", { class: "grow" }), h("span", { class: "tag " + t.status }, STATUS[t.status])),
      h("div", { class: "muted" }, `${tpl.group} · ${tpl.xp} XP · ${tpl.rc} RC · hạn ${fmt(t.due)} · giao bởi ${nameOf(users, t.assignerId)}`));
    if (t.review && t.status !== "submitted") card.append(h("div", { class: "muted" }, `Đánh giá ${Math.round(t.review.factor * 100)}% bởi ${nameOf(users, t.review.reviewerId)}: ${t.review.reason}`));
    if (t.reward) card.append(h("div", {}, `Thưởng: +${t.reward.xp} XP, +${t.reward.rc} RC` + (t.reward.capped ? ` (chạm trần ${SECONDARY_DAILY_CAP_RC} RC/ngày, cần ${t.reward.rcRequired})` : "")));
    if (t.status === "assigned" || t.status === "rejected") {
      if (late) card.append(h("div", { class: "err" }, "Đã quá hạn, nhờ người giao gia hạn."));
      const boxes = t.checklist.map((c) => h("input", { type: "checkbox" }));
      const proof = h("textarea", { rows: 2, placeholder: "Mô tả minh chứng (bắt buộc)" });
      const pick = filePick("Chọn ảnh minh chứng"), photo = pick.input;
      card.append(...t.checklist.map((c, i) => h("label", { class: "chk" }, boxes[i], c.text)), proof, h("div", { class: "muted" }, "Ảnh minh chứng (không bắt buộc)"), pick.el,
        h("button", { class: "primary", disabled: late, onclick: () => this.run(async () => this.api.backend.submitTask(this.api.me().id, t.id, { checklist: boxes.map((b) => b.checked), proof: proof.value, image: await shrinkImage(photo.files[0]) }), "ok", "Đã nộp, chờ quản lý duyệt") }, "Nộp"));
    } else if (t.status === "submitted") card.append(h("div", { class: "muted" }, `Đã nộp lúc ${fmt(t.submittedAt)}: ${t.proof}`), proofImg(t) || "");
    return card;
  }

  manage(me, users, tasks) {
    const tpl = h("select", {}, Object.entries(TASKS).map(([id, t]) => h("option", { value: id }, `${t.name} (${t.xp} XP/${t.rc} RC)`)));
    const who = h("select", {}, users.filter((u) => u.id !== me.id && !isGuest(u)).map((u) => h("option", { value: u.id }, `${u.name} · ${u.job}`)));
    const dueDefault = new Date(Date.now() + 86400e3 - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    const due = h("input", { type: "datetime-local", value: dueDefault });
    const form = h("div", { class: "card" }, h("b", {}, "Giao việc mới"), h("div", { class: "row wrap" }, tpl, who, due,
      h("button", { onclick: () => this.run(() => this.api.backend.assignTask(me.id, { templateId: tpl.value, assigneeId: who.value, due: new Date(due.value).getTime() }), "ok", (t) => `Đã giao ${this.taskName(t)} cho ${nameOf(users, t.assigneeId)}`) }, "Giao")));
    // Review queue first (oldest submission first), then overdue, then the rest newest first.
    const waiting = tasks.filter((t) => t.status === "submitted" && t.assigneeId !== me.id).sort((a, b) => a.submittedAt - b.submittedAt);
    const late = tasks.filter((t) => (t.status === "assigned" || t.status === "rejected") && Date.now() > t.due);
    const rest = tasks.slice().reverse().filter((t) => !waiting.includes(t) && !late.includes(t));
    const minor = waiting.filter((t) => TASKS[t.templateId].secondary);
    const bulk = minor.length > 1 ? h("div", { class: "card hl" }, h("b", {}, `${minor.length} việc phụ (Daily) đang chờ duyệt`),
      h("p", { class: "muted" }, "Duyệt nhanh tất cả ở mức 100% với lý do \"Đạt chuẩn\". Việc chạm trần 60 RC/ngày vẫn bị cắt RC như thường."),
      h("button", { class: "primary", onclick: () => this.run(async () => {
        let ok = 0; const errs = [];
        for (const t of minor) { try { await this.api.backend.reviewTask(me.id, t.id, { factor: 1, reason: "Đạt chuẩn" }); ok++; } catch (e) { errs.push(`${nameOf(users, t.assigneeId)}: ${e.message}`); } }
        this.api.toast(`Đã duyệt ${ok}/${minor.length} việc` + (errs.length ? `. Bỏ qua: ${errs[0]}` : ""), !!errs.length && !ok);
      }) }, "Duyệt tất cả 100%")) : null;
    const sec = (title, arr) => (arr.length ? [h("h4", {}, `${title} (${arr.length})`), ...arr.map((t) => this.manageRow(me, users, t))] : []);
    return h("div", {}, form, bulk, sec("Chờ duyệt", waiting), sec("Quá hạn", late), sec("Các việc khác", rest),
      tasks.length ? null : h("p", { class: "muted" }, "Chưa có nhiệm vụ. Chọn mẫu việc, người nhận và hạn ở trên rồi bấm Giao."));
  }

  // Managers: who is in today, what is late or waiting, weekly XP per person, on-time rate, team goal, local usage.
  async overview(me, users, tasks) {
    const now = Date.now(), day = vnDay(), led = this.api.backend.ledgerAll ? await this.api.backend.ledgerAll() : [];
    const staff = users.filter((u) => !isGuest(u)), from = weekStart(now);
    const inToday = new Set(led.filter((e) => e.type === "checkin" && vnDay(new Date(e.at)) === day).map((e) => e.uid));
    const weekXp = Object.fromEntries(staff.map((u) => [u.id, led.filter((e) => e.uid === u.id && e.at >= from).reduce((a, e) => a + (e.xp || 0), 0)]));
    const done = tasks.filter((t) => t.status === "approved"), onTime = done.filter((t) => t.submittedAt <= t.due).length;
    const waiting = tasks.filter((t) => t.status === "submitted").length, late = tasks.filter((t) => (t.status === "assigned" || t.status === "rejected") && now > t.due);
    let opens = {}; try { opens = JSON.parse(localStorage.getItem("tred-world-metrics") || "{}"); } catch { /* ignore */ }
    const last7 = Array.from({ length: 7 }, (_, i) => vnDay(new Date(now - (6 - i) * 86400e3)));
    const stat = (n, l) => h("div", { class: "stat" }, h("b", {}, String(n)), h("span", {}, l));
    return h("div", {},
      h("div", { class: "stats" }, stat(`${inToday.size}/${staff.length}`, "đã check-in hôm nay"), stat(waiting, "việc chờ duyệt"), stat(late.length, "việc quá hạn"),
        stat(done.length ? `${Math.round((onTime / done.length) * 100)}%` : "–", "nộp đúng hạn")),
      this.teamGoal(tasks),
      h("h4", {}, "Chưa check-in hôm nay"), h("div", { class: "row wrap" }, staff.filter((u) => !inToday.has(u.id)).map((u) => h("span", { class: "chip" }, u.name))),
      late.length ? [h("h4", {}, "Quá hạn"), ...late.map((t) => h("div", { class: "item" }, h("span", { class: "grow" }, `${this.taskName(t)} → ${nameOf(users, t.assigneeId)}`), h("span", { class: "err" }, `hạn ${fmt(t.due)}`)))] : null,
      h("h4", {}, "XP tuần này (chỉ quản lý thấy)"),
      staff.slice().sort((a, b) => weekXp[b.id] - weekXp[a.id]).map((u) => { const li = levelInfo(u.xp);
        return h("div", { class: "item" }, rankBadge(li.level, 22), h("span", { class: "grow" }, `${u.name} · ${u.job}`), h("b", {}, `${weekXp[u.id]} XP`)); }),
      h("h4", {}, "Số lần mở game trên máy này, 7 ngày"),
      h("div", { class: "spark" }, last7.map((d) => { const n = opens[d] || 0, mx = Math.max(1, ...last7.map((x) => opens[x] || 0));
        return h("div", { class: "sbar", title: `${d}: ${n}` }, h("i", { style: `height:${Math.round((n / mx) * 100)}%` }), h("span", {}, d.slice(8))); })),
      h("p", { class: "muted" }, "Số liệu mở game chỉ tính trên trình duyệt này cho tới khi nối dashboard."));
  }

  // Accountant: revokes the wallet could not pay. Collect when the wallet has enough, or close as handled outside the game.
  async settle(me, users, tasks) {
    const list = await this.api.backend.settlements(), open = list.filter((x) => x.status === "open");
    const row = (x) => {
      const u = users.find((q) => q.id === x.uid), t = tasks.find((q) => q.id === x.taskId), note = h("input", { type: "text", placeholder: "Đã xử lý thế nào (bắt buộc khi đóng)" });
      return h("div", { class: "card" }, h("div", { class: "row" }, h("b", {}, `${u?.name || x.uid} · thu hồi ${x.amount} RC`), h("span", { class: "grow" }), h("span", { class: "tag " + (x.status === "open" ? "submitted" : "approved") }, x.status === "open" ? "Đang mở" : x.status === "collected" ? "Đã thu" : "Đã đóng")),
        h("div", { class: "muted" }, `${t ? this.taskName(t) : x.taskId} · ${nameOf(users, x.by)} hủy lúc ${fmt(x.at)}: ${x.reason}` + (x.note ? ` · ${x.note}` : "")),
        x.status === "open" ? [h("div", {}, `Ví hiện có ${u?.rc ?? 0} RC`), h("div", { class: "row wrap" },
          h("button", { class: "primary", disabled: (u?.rc ?? 0) < x.amount, onclick: () => this.run(() => this.api.backend.settleRevoke(me.id, x.id, "collect", "")) }, "Thu ngay"), note,
          h("button", { onclick: () => this.run(() => this.api.backend.settleRevoke(me.id, x.id, "close", note.value)) }, "Đóng (xử lý ngoài game)"))] : null);
    };
    return h("div", {}, h("p", { class: "muted" }, "Khi quản lý hủy thưởng mà ví nhân viên không đủ RC, game không trừ âm mà chuyển yêu cầu về đây."),
      open.length ? open.map(row) : h("div", { class: "empty" }, h("b", {}, "Không có yêu cầu nào đang mở")), list.filter((x) => x.status !== "open").length ? [h("h4", {}, "Đã xử lý"), ...list.filter((x) => x.status !== "open").map(row)] : null);
  }

  teamGoal(tasks) {
    const w = teamWeek(tasks, Date.now()), pct = Math.min(100, Math.round((w.done / w.target) * 100));
    return h("div", { class: "card goal" }, h("div", { class: "row" }, h("b", {}, "Mục tiêu đội tuần này"), h("span", { class: "grow" }), h("b", {}, `${w.done} / ${w.target} việc`)),
      h("div", { class: "gbar" }, h("i", { style: `width:${pct}%` })),
      h("div", { class: "muted" }, w.done >= w.target ? "Cả đội đã đạt mục tiêu tuần! Ghi nhận chung, không cộng thưởng riêng." : `Việc chính, tập thể và kỹ năng được duyệt từ thứ Hai. ${w.people} người đã góp sức.`));
  }

  manageRow(me, users, t) {
    const tpl = TASKS[t.templateId];
    const card = h("div", { class: "card" }, h("div", { class: "row" }, h("b", {}, `${tpl.name} → ${nameOf(users, t.assigneeId)}`), h("span", { class: "grow" }), h("span", { class: "tag " + t.status }, STATUS[t.status])),
      h("div", { class: "muted" }, `hạn ${fmt(t.due)}` + (t.proof ? ` · minh chứng: ${t.proof}` : "")), proofImg(t));
    if (t.status === "submitted") {
      if (t.assigneeId === me.id) { card.append(h("div", { class: "muted" }, "Việc của bạn: cần người khác duyệt.")); return card; }
      const factor = h("select", {}, [["1", "100% (chuẩn)"], ["1.2", "120% (vượt tiêu chí)"], ["0", "0% (trả lại)"]].map(([v, l]) => h("option", { value: v }, l)));
      const reason = h("input", { type: "text", placeholder: "Lý do (bắt buộc)" });
      const ex = h("input", { type: "checkbox" }), sc = h("input", { type: "checkbox" });
      card.append(h("div", { class: "row wrap" }, factor, reason),
        h("label", { class: "chk" }, ex, "Có bằng chứng vượt tiêu chí (cho 120%)"), h("label", { class: "chk" }, sc, "Sửa lỗi do chính người nhận gây ra (không thưởng)"),
        h("button", { onclick: () => this.run(() => this.api.backend.reviewTask(me.id, t.id, { factor: Number(factor.value), reason: reason.value, exceedsEvidence: ex.checked, selfCausedFix: sc.checked }), "ok", (r) => (r.status === "approved" ? `Đã duyệt: +${r.reward.xp} XP, +${r.reward.rc} RC cho ${nameOf(users, r.assigneeId)}` : "Đã trả lại để làm lại")) }, "Xử lý"));
    } else if (t.status === "approved") {
      const reason = h("input", { type: "text", placeholder: "Lý do hủy" });
      card.append(h("div", {}, `Đã thưởng +${t.reward.xp} XP, +${t.reward.rc} RC`), t.pendingSettlement ? h("div", { class: "muted" }, "Đang chờ kế toán xử lý thu hồi (ví không đủ RC).") : h("div", { class: "row" }, reason,
        h("button", { class: "danger", onclick: async () => { const r = await this.run(() => this.api.backend.revokeTask(me.id, t.id, reason.value)); if (r?.settlement) this.api.toast(`Ví không đủ ${r.settlement.amount} RC: đã chuyển kế toán xử lý`); } }, "Hủy sau duyệt (thu hồi RC)")));
    } else if ((t.status === "assigned" || t.status === "rejected") && Date.now() > t.due) {
      card.append(h("button", { onclick: () => this.run(() => this.api.backend.extendTask(me.id, t.id, Date.now() + 86400e3)) }, "Gia hạn 24 giờ"));
    }
    return card;
  }

  // ------------------------------------------------------------------ shop
  // `only` = a street building that sells one department (Gara: vehicles, tech store: PC and home gear)
  async shop(me, only = null) {
    const tab = only || this.tab.shop || "gear";
    const tabs = only ? null : this.tabs("shop", [["gear", "Quần áo"], ["home", "Nhà"], ["veh", "Xe"], ["pet", "Thú cưng"]], tab), guest = isGuest(me);
    const out = [];
    if (only === "veh") {   // garage: your own vehicles first, pick which one to ride
      const mine = me.inventory.filter((id) => id.startsWith("veh:")).map((id) => VEHICLES.find((v) => v.id === id)).filter(Boolean);
      out.push(h("h4", {}, "Xe của bạn"), mine.length ? h("div", { class: "grid" }, mine.map((v) => {
        const on = me.equipped.vehicle === v.id;
        return h("div", { class: "shop-card" + (on ? " on" : "") }, h("div", { class: "pic" }, h("img", { src: ASSET + `vehicles/${v.art}.png`, alt: "" })), h("b", {}, v.name),
          on ? h("button", { onclick: () => this.run(() => this.api.backend.equip(me.id, "vehicle", null)) }, "Cất xe") : h("button", { class: "primary", disabled: guest, onclick: () => this.run(() => this.api.backend.equip(me.id, "vehicle", v.id)) }, "Chọn xe này"));
      })) : h("p", { class: "muted" }, "Bạn chưa có xe. Mua một dòng xe ở dưới rồi bấm nút Lái xe để chạy ngoài phố và vườn."));
    }
    let grid = null;
    const section = (title) => { out.push(h("h4", {}, title)); grid = h("div", { class: "grid" }); out.push(grid); };
    const pic = (file, hue) => h("div", { class: "pic" }, h("img", { src: ASSET + file, style: hue ? `filter:hue-rotate(${hue}deg)` : null, alt: "", loading: "lazy" }));
    const buyBtn = (item, owned) => (owned ? h("span", { class: "tag approved" }, "Đã có")
      : h("button", { class: "primary", disabled: guest || me.rc < item.price, onclick: () => this.run(() => this.api.backend.buy(me.id, item.id), "buy", `Đã mua ${item.name}. Mặc hoặc lắp ở Tủ đồ`) }, "Mua"));
    const price = (item) => h("span", { class: "price" }, h("img", { src: ASSET + "ui/rc.png", alt: "" }), String(item.price));
    const card = (item, file, hue) => grid.append(h("div", { class: "shop-card" }, pic(file, hue), h("div", {}, item.name), price(item), buyBtn(item, me.inventory.includes(item.id))));
    if (tab === "gear" || tab === "home") {
      for (const [slot, g] of Object.entries(GEAR)) {
        if (!!g.home !== (tab === "home")) continue;
        section(g.name);
        TIERS.forEach((t, ti) => {
          if (isHiddenWear(slot, ti)) return;
          const [dir, name] = GEAR_ART[slot], n = colorsOf(ti), file = `${dir}/${name}_${ti + 1}.png`;
          const holder = h("div", { class: "shop-card" });
          const key = `${slot}:${ti}`, draw = (c) => {
            (this.shopColor ||= {})[key] = c;   // remember the picked colour across re-renders (e.g. after buying)
            const item = findItem(gearId(slot, ti, c));
            holder.textContent = "";
            holder.append(...[pic(file, ti >= 4 ? 0 : COLOR_HUES[c]), h("div", {}, t.name),
              n > 1 ? h("div", { class: "swatches", role: "radiogroup", "aria-label": "Màu" }, Array.from({ length: n }, (_, i) => h("button", { class: "sw" + (i === c ? " on" : ""), title: `Màu ${i + 1}` + (me.inventory.includes(gearId(slot, ti, i)) ? " (đã có)" : ""), "aria-label": `Màu ${i + 1}`, onclick: () => draw(i) },
                h("img", { src: ASSET + file, alt: "", style: COLOR_HUES[i] ? `filter:hue-rotate(${COLOR_HUES[i]}deg)` : null }), me.inventory.includes(gearId(slot, ti, i)) ? h("b", { class: "tick" }, "✓") : null))) : null,
              price(item), buyBtn(item, me.inventory.includes(item.id))].filter(Boolean));
          };
          draw(this.shopColor?.[key] ?? 0); grid.append(holder);
        });
      }
    } else if (tab === "veh") {
      let last = "";
      for (const l of VEHICLE_LINES) {
        if (l.groupName !== last) { section(l.groupName); last = l.groupName; }
        const id = l.name.toLowerCase(), vs = VEHICLES.filter((v) => v.line === id), ownedId = me.inventory.find((x) => x.startsWith(`veh:${id}:`));
        const cur = ownedId ? vs.find((v) => v.id === ownedId) : vs[0], next = ownedId ? vs[cur.versionIdx + 1] : null, diff = next ? next.price - cur.price : 0;
        const action = !ownedId ? h("button", { class: "primary", disabled: guest || me.rc < cur.price, onclick: () => this.run(() => this.api.backend.buy(me.id, cur.id), "buy", `Đã mua ${cur.name}. Chọn xe ở Gara hoặc Tủ đồ rồi bấm Lái xe`) }, "Mua")
          : next ? h("button", { class: "primary", disabled: guest || me.rc < diff, onclick: () => this.run(() => this.api.backend.upgradeVehicle(me.id, id), "buy", `Đã nâng cấp lên ${next.name}`) }, `Nâng cấp ${next.name} (+${diff})`)
          : h("span", { class: "tag approved" }, "Tối đa");
        grid.append(h("div", { class: "shop-card" }, pic(`vehicles/${cur.art}.png`, 0), h("div", {}, l.name), h("div", { class: "muted" }, ownedId ? `Bản ${cur.name}` : "Chưa có"), !ownedId ? price(cur) : null, action));
      }
    } else {
      for (let t = 1; t <= 4; t++) { section(`Bậc ${t}`); PETS.filter((p) => p.tier === t).forEach((p) => card(p, `pets/${p.art}_0.png`, 0)); }
    }
    return h("div", {}, tabs, guest ? h("p", { class: "err" }, "Tài khoản Khách chỉ xem cửa hàng, không mua được.") : null, only === "home" ? h("p", { class: "muted" }, "Đồ ở đây đặt lên bàn làm việc ở Văn phòng và ở Nhà. Mua xong vào Tủ đồ để lắp.") : null, h("p", { class: "muted" }, tab === "veh" ? "Mỗi dòng xe chỉ mua một lần (bản Classic), sau đó nâng cấp dần lên Touring, Sport, Signature. Tổng RC bằng mua thẳng bản đó." : "Mua bằng RC. XP không bị trừ. Trang bị không tăng XP/RC." + (tab === "gear" ? " Một số mũ và áo đang được vẽ lại nên tạm ẩn." : "")), out);
  }

  // ------------------------------------------------------------------ wardrobe
  async wardrobe(me) {
    const SLOTS = [["top", "Áo", "slot_top"], ["shoes", "Giày", "slot_shoes"], ["glasses", "Kính", "slot_glasses"], ["hat", "Mũ", "slot_hat"], ["vehicle", "Xe", "slot_pet"], ["pet", "Thú cưng", "slot_vehicle"],   // art pack: slot_pet.png is a car, slot_vehicle.png a dog
      ...Object.entries(GEAR).filter(([, g]) => g.home).map(([k, g]) => ["home." + k, g.name, "slot_" + k])];
    const cur = this.tab.wardrobe && SLOTS.some((x) => x[0] === this.tab.wardrobe) ? this.tab.wardrobe : "top";
    const a = me.appearance;
    const equippedId = (slot) => (slot === "vehicle" || slot === "pet" ? me.equipped[slot]
      : slot.startsWith("home.") ? (me.equipped.home[slot.slice(5)] ? `${slot.slice(5)}:${me.equipped.home[slot.slice(5)]}` : null) : a[slot] ? `${slot}:${a[slot]}` : null);
    const owned = me.inventory.filter((id) => { const it = findItem(id); if (!it) return false; if (it.kind === "gear" && isHiddenWear(it.slot, it.tierIdx)) return false; return cur === "vehicle" || cur === "pet" ? it.kind === cur : it.slot === cur.replace("home.", ""); });
    const thumb = (id) => {
      const it = findItem(id);
      if (it.kind === "vehicle") return [`vehicles/${it.art}.png`, 0];
      if (it.kind === "pet") return [`pets/${it.art}_0.png`, 0];
      const [dir, name] = GEAR_ART[it.slot]; return [`${dir}/${name}_${it.tierIdx + 1}.png`, it.tierIdx >= 4 ? 0 : COLOR_HUES[it.colour]];
    };
    const eq = equippedId(cur), equip = (id) => this.run(() => this.api.backend.equip(me.id, cur, id));
    const cell = (id) => {
      const [file, hue] = thumb(id), on = id === eq, it = findItem(id);
      return h("button", { class: "slot" + (on ? " on" : ""), title: it.name, onclick: () => equip(on ? null : id) },
        h("img", { src: ASSET + file, style: hue ? `filter:hue-rotate(${hue}deg)` : null, alt: "" }), h("span", {}, it.name), on ? h("b", { class: "tick" }, "✓") : null);
    };
    const prev = h("canvas", { width: CANVAS_PREVIEW.w, height: CANVAS_PREVIEW.h, class: "preview" });
    const draw = () => this.api.preview(prev, me.appearance, this.api.actorOf());
    draw(); const t = setInterval(() => { if (!prev.isConnected) clearInterval(t); else draw(); }, 400);
    const tabs = h("div", { class: "slot-tabs" }, SLOTS.map(([id, label, icon]) => h("button", { class: id === cur ? "on" : "", onclick: () => { this.tab.wardrobe = id; this.render(); } },
      h("img", { src: ASSET + `ui/${icon}.png`, alt: "" }), h("span", {}, label))));
    const none = h("button", { class: "slot none" + (eq ? "" : " on"), onclick: () => eq && equip(null) }, h("div", { class: "nope" }, "∅"), h("span", {}, "Không mặc"));
    return h("div", { class: "wardrobe" },
      h("div", { class: "stage" }, prev, h("div", { class: "muted" }, me.name),
        eq && (cur === "vehicle" || cur === "pet" || cur.startsWith("home.")) ? h("img", { class: "stage-item", src: ASSET + thumb(eq)[0], style: thumb(eq)[1] ? `filter:hue-rotate(${thumb(eq)[1]}deg)` : null, alt: "" }) : null),
      h("div", { class: "grow" }, tabs, h("div", { class: "slot-grid" }, none, owned.map(cell)),
        owned.length ? null : h("p", { class: "muted" }, "Chưa có món nào ở mục này. Mua ở Cửa hàng rồi quay lại đây."),
        h("p", { class: "muted" }, "Bấm một món để mặc, bấm lần nữa để tháo.")));
  }

  // ------------------------------------------------------------------ wallet
  async wallet(me) {
    const li = levelInfo(me.xp), led = await this.api.backend.ledger(me.id);
    const canTest = me.testFunds && typeof this.api.backend.testGrant === "function";
    return h("div", {}, h("div", { class: "card" }, h("b", {}, `Cấp ${li.level} · ${li.title}`), h("div", {}, `${me.xp} / ${li.next} XP · ${me.rc} RC`),
      h("div", { class: "muted" }, "RC là tiền nội bộ, không rút/chuyển, không dùng tính lương."),
      canTest ? h("div", { class: "row" }, h("span", { class: "badge" }, "TEST"), h("button", { class: "primary", onclick: () => this.run(() => this.api.backend.testGrant(me.id)) }, "Nạp đầy ví (Giám đốc test)")) : null),
      led.length ? led.slice(0, 60).map((e) => h("div", { class: "item" }, h("span", { class: "muted" }, fmt(e.at)), h("span", { class: "grow" }, `${LEDGER_VN[e.type] || e.type}${e.note ? " · " + e.note : ""}`),
        h("span", {}, `${e.xp ? (e.xp > 0 ? "+" : "") + e.xp + " XP " : ""}${e.rc ? (e.rc > 0 ? "+" : "") + e.rc + " RC" : ""}`))) : h("p", { class: "muted" }, "Chưa có giao dịch."));
  }

  // ------------------------------------------------------------------ garden (plots + collection)
  async garden(me) {
    const g = await this.api.backend.garden(me.id), tab = this.tab.garden || "plots", now = Date.now();
    const tabs = this.tabs("garden", [["plots", "Luống cây"], ["fish", "Sổ câu cá"]], tab);
    const note = h("p", { class: "muted" }, "Vườn là hoạt động thư giãn ngoài giờ: không cộng XP hay RC, hạt giống miễn phí.");
    if (tab === "fish") {
      const total = FISH.filter((f) => g.fish[f.id]).length;
      return h("div", {}, tabs, h("p", { class: "muted" }, `Đã câu được ${total}/${FISH.length} loài. Ra hồ ở Vườn, thả câu rồi chạm khi phao chìm.`),
        h("div", { class: "grid" }, FISH.map((f) => {
          const rec = g.fish[f.id], cv = h("canvas", { width: 220, height: 130, class: "fish-pic" });
          drawFish(cv.getContext("2d"), f, 110, 65, 150, !!rec);
          return h("div", { class: "shop-card" }, cv, h("b", {}, rec ? f.name : "???"), h("span", { class: "tag rar" + f.rarity }, RARITY[f.rarity]),
            h("div", { class: "muted" }, rec ? `${rec.n} con · lớn nhất ${rec.best} cm` : "Chưa câu được"));
        })), note);
    }
    const act = (fn) => this.run(fn);
    const cards = g.plots.map((p, i) => {
      const st = plotState(p, now), card = h("div", { class: "card" + (this.plot === i ? " focus" : "") }, h("div", { class: "row" }, h("b", {}, `Ô đất ${i + 1}`), h("span", { class: "grow" }),
        h("span", { class: "tag " + ({ empty: "", dry: "submitted", growing: "assigned", ripe: "approved" }[st.state]) }, st.state === "empty" ? "Trống" : plotLabel(st))));
      if (st.state === "empty") card.append(h("div", { class: "row wrap" }, SEEDS.map((s) => h("button", { class: "seed", onclick: () => this.run(() => this.api.backend.plantSeed(me.id, i, s.id), "ok", `Đã gieo ${s.name}. Nhớ tưới nước`) },
        h("img", { src: ASSET + s.art + ".png", alt: "" }), h("span", {}, `${s.name} · ${s.growMin} phút`)))));
      else if (st.state === "dry") card.append(h("button", { class: "primary", onclick: () => act(() => this.api.backend.waterPlot(me.id, i)) }, "Tưới nước"));
      else if (st.state === "ripe") card.append(h("button", { class: "primary", onclick: () => act(() => this.api.backend.harvestPlot(me.id, i)) }, "Thu hoạch"));
      else card.append(h("div", { class: "bar" }, h("div", { class: "bar-fill", style: `width:${Math.round(st.progress * 100)}%` })));
      return card;
    });
    const got = SEEDS.map((s) => h("span", { class: "chip" }, `${s.name}: ${g.harvest[s.id] || 0}`));
    return h("div", {}, tabs, cards, h("h4", {}, "Đã thu hoạch"), h("div", { class: "row wrap" }, got), note);
  }

  // ------------------------------------------------------------------ map (fast travel)
  async map(me) {
    const cur = this.api.currentRoom();
    return h("div", {}, h("p", { class: "muted" }, "Chọn một khu để nhảy thẳng tới, không cần đi qua từng cổng."),
      h("div", { class: "map-grid" }, Object.keys(ROOM_NAMES).map((id) => h("button", {
        class: "map-card" + (id === cur ? " here" : ""), onclick: () => { this.close(); this.api.travel(id); } },
        h("img", { src: ASSET + `maps/${id}.webp`, alt: "", loading: "lazy" }), h("span", {}, ROOM_NAMES[id])))),
      h("h4", {}, "Tòa nhà ngoài phố"), h("p", { class: "muted" }, "Mở thẳng tính năng của từng tòa nhà."),
      h("div", { class: "row wrap" }, BUILDINGS.map(([p, n, art]) => h("button", { class: "bld-btn", onclick: () => this.open(p) }, h("img", { src: ASSET + `city/${art}.png`, alt: "" }), h("span", {}, n)))));
  }

  // ------------------------------------------------------------------ photo studio (street): a souvenir picture, nothing stored
  async photo(me) {
    const o = (this.photoOpt ||= { bg: "street", pose: 0, right: true, pet: true, frame: "red", caption: "" });
    const BGS = [["street", "Cầu Rồng"], ["office", "Văn phòng"], ["studio", "Studio"], ["cafe", "Cà phê"], ["garden", "Vườn"], ["house", "Nhà"], ["plain", "Phông đỏ"]];
    const POSES = [[0, "Đứng"], [1, "Bước 1"], [3, "Bước 2"], [2, "Nhún"]], FRAMES = [["red", "Viền đỏ T-RED"], ["polaroid", "Polaroid"], ["none", "Không viền"]];
    const W = 720, H = 900, cv = h("canvas", { width: W, height: H, class: "photo-cv" });
    const load = (src) => new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });
    const draw = async () => {
      const g = cv.getContext("2d"), pad = o.frame === "none" ? 0 : 36, bottom = o.frame === "polaroid" ? 150 : o.frame === "red" ? 110 : 0;
      const iw = W - pad * 2, ih = H - pad - Math.max(pad, bottom);
      g.fillStyle = o.frame === "polaroid" ? "#fbf8f1" : o.frame === "red" ? "#d62839" : "#000"; g.fillRect(0, 0, W, H);
      g.save(); g.beginPath(); g.rect(pad, pad, iw, ih); g.clip();
      if (o.bg === "plain") { const gr = g.createLinearGradient(0, pad, 0, pad + ih); gr.addColorStop(0, "#ff5a5f"); gr.addColorStop(1, "#8e1020"); g.fillStyle = gr; g.fillRect(pad, pad, iw, ih); }
      else { const im = await load(ASSET + `maps/${o.bg}.webp`); if (im) { const k = ih / im.height, sw = iw / k, sx = Math.max(0, Math.min(im.width - sw, im.width * (o.bg === "street" ? 0.42 : 0.3))); g.drawImage(im, sx, 0, sw, im.height, pad, pad, iw, ih); } }
      const f = this.api.frame?.(this.api.actorOf(), me.appearance, o.pose), ch = ih * 0.78, feet = pad + ih - ih * 0.04;
      g.fillStyle = "rgba(0,0,0,.25)"; g.beginPath(); g.ellipse(W / 2, feet, ch * 0.2, ch * 0.04, 0, 0, Math.PI * 2); g.fill();
      if (f) { const k = ch / f.height; g.save(); g.translate(W / 2 + (o.pet && me.equipped.pet ? -60 : 0), feet + 9 * k); g.scale(o.right ? -k : k, k); g.drawImage(f, -f.width / 2, -f.height); g.restore(); }
      const pet = o.pet && PETS.find((x) => x.id === me.equipped.pet);
      if (pet) { const im = await load(ASSET + `pets/${pet.art}_0.png`); if (im) { const ph = ch * pet.h / 160, k = ph / im.height; g.save(); g.translate(W / 2 + 150, feet); if (o.right === !pet.facesRight) g.scale(-1, 1); g.drawImage(im, -im.width * k / 2, -ph, im.width * k, ph); g.restore(); } }
      g.restore();
      const day = new Date().toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }), cap = o.caption.trim() || me.name;
      g.textAlign = "center"; g.textBaseline = "middle";
      if (o.frame === "polaroid") { g.fillStyle = "#1b2038"; g.font = "bold 40px system-ui, sans-serif"; g.fillText(cap, W / 2, H - 92, W - 80); g.font = "22px system-ui, sans-serif"; g.fillStyle = "#6a7090"; g.fillText(`T-RED MEDIA · ${day}`, W / 2, H - 44); }
      else if (o.frame === "red") { g.fillStyle = "#fff"; g.font = "bold 38px system-ui, sans-serif"; g.fillText(cap, W / 2, H - 70, W - 80); g.font = "bold 20px system-ui, sans-serif"; g.fillStyle = "#ffd6d9"; g.fillText(`T-RED MEDIA · ${day}`, W / 2, H - 32); }
      else { g.fillStyle = "rgba(0,0,0,.55)"; g.fillRect(0, H - 70, W, 70); g.fillStyle = "#fff"; g.font = "bold 30px system-ui, sans-serif"; g.fillText(cap, W / 2, H - 35, W - 40); }
    };
    const set = (k, v) => { o[k] = v; this.render(); };
    const pick = (k, list) => h("div", { class: "row wrap" }, list.map(([v, l]) => h("button", { class: o[k] === v ? "on chipbtn" : "chipbtn", onclick: () => set(k, v) }, l)));
    const caption = h("input", { type: "text", placeholder: "Dòng chữ trên ảnh, tối đa 40 ký tự (mặc định là tên bạn)", value: o.caption, maxlength: "40", oninput: (e) => { o.caption = e.target.value.slice(0, 40); draw(); } });
    const save = () => { setTourFlag(me.id, "photo", true); const a = document.createElement("a"); a.download = `tred-world-${me.id}-${Date.now()}.png`; a.href = cv.toDataURL("image/png"); a.click(); this.api.sfx?.("ok"); };
    const share = navigator.canShare ? () => cv.toBlob(async (b) => { setTourFlag(me.id, "photo", true); try { const file = new File([b], "tred-world.png", { type: "image/png" }); if (navigator.canShare({ files: [file] })) await navigator.share({ files: [file], title: "T-RED World" }); else save(); } catch { /* cancelled */ } }) : null;
    draw();
    return h("div", { class: "photo" }, h("div", { class: "photo-stage" }, cv),
      h("div", { class: "photo-ctl" }, h("h4", {}, "Phông nền"), pick("bg", BGS), h("h4", {}, "Dáng"), pick("pose", POSES),
        h("div", { class: "row wrap" }, h("button", { class: "chipbtn", onclick: () => set("right", !o.right) }, "Quay hướng khác"), me.equipped.pet ? h("button", { class: "chipbtn" + (o.pet ? " on" : ""), onclick: () => set("pet", !o.pet) }, "Chụp cùng thú cưng") : null),
        h("h4", {}, "Khung ảnh"), pick("frame", FRAMES), caption,
        h("div", { class: "row wrap" }, h("button", { class: "primary", onclick: save }, "Tải ảnh về máy"), share ? h("button", { onclick: share }, "Chia sẻ") : null),
        h("p", { class: "muted" }, "Ảnh chụp đúng trang phục, xe và thú cưng bạn đang dùng. Ảnh chỉ lưu trên máy bạn, game không gửi đi đâu.")));
  }

  // ------------------------------------------------------------------ kiosk bulletin: announcements + polls
  async news(me, users) {
    const b = this.api.backend, list = await b.listNews(), guest = isGuest(me); setTourFlag(me.id, "news", true);
    if (list.some((n) => !n.reads.includes(me.id))) { await b.markNewsRead(me.id); this.api.refreshNews?.(); }
    const sorted = [...list].sort((x, y) => (y.pinned - x.pinned) || (y.at - x.at));
    const card = (n) => {
      const votes = n.poll ? Object.values(n.poll.votes) : [], total = votes.length, mine = n.poll?.votes[me.id];
      const poll = n.poll ? h("div", { class: "poll" }, n.poll.options.map((opt, i) => {
        const c = votes.filter((v) => v === i).length, pct = total ? Math.round((c / total) * 100) : 0;
        return h("button", { class: "poll-opt" + (mine === i ? " on" : ""), disabled: guest || n.poll.closed, onclick: () => this.run(() => b.votePoll(me.id, n.id, i), "click", `Đã chọn: ${opt}`) },
          h("span", { class: "poll-bar", style: `width:${pct}%` }), h("span", { class: "poll-txt" }, opt), h("b", {}, mine != null || n.poll.closed || me.canReview ? `${c} · ${pct}%` : ""));
      }), h("div", { class: "muted" }, n.poll.closed ? `Đã đóng · ${total} người bình chọn` : mine != null ? `Bạn đã chọn. Có thể đổi ý tới khi đóng · ${total} người đã bình chọn` : `Chạm một lựa chọn để bình chọn · ${total} người đã bình chọn`)) : null;
      const tools = me.canReview ? h("div", { class: "row wrap" },
        h("button", { onclick: () => this.run(() => b.pinNews(me.id, n.id, !n.pinned)) }, n.pinned ? "Bỏ ghim" : "Ghim lên đầu"),
        n.poll && !n.poll.closed ? h("button", { onclick: () => this.run(() => b.closePoll(me.id, n.id)) }, "Đóng bình chọn") : null,
        h("button", { class: "danger", onclick: () => this.run(() => b.removeNews(me.id, n.id)) }, "Xoá")) : null;
      return h("div", { class: "card news" + (n.pinned ? " pinned" : "") }, h("div", { class: "row" }, n.pinned ? h("span", { class: "tag approved" }, "Ghim") : null, h("b", { class: "grow" }, n.title)),
        h("div", { class: "muted" }, `${nameOf(users, n.by)} · ${fmt(n.at)}`), n.body ? h("p", { class: "news-body" }, n.body) : null, poll, tools);
    };
    let form = null;
    if (me.canReview) {
      const title = h("input", { type: "text", placeholder: "Tiêu đề (bắt buộc)", maxlength: "80" }), body = h("textarea", { rows: 3, placeholder: "Nội dung", maxlength: "600" });
      const asPoll = h("input", { type: "checkbox" }), opts = h("textarea", { rows: 3, placeholder: "Mỗi dòng một lựa chọn, 2 đến 5 dòng, mỗi dòng tối đa 40 ký tự" }), pin = h("input", { type: "checkbox" });
      form = h("div", { class: "card" }, h("b", {}, "Đăng tin mới"), title, body, h("label", { class: "chk" }, asPoll, "Kèm bình chọn"), opts, h("label", { class: "chk" }, pin, "Ghim lên đầu"),
        h("button", { class: "primary", onclick: () => this.run(() => b.postNews(me.id, { title: title.value, body: body.value, pinned: pin.checked, options: asPoll.checked ? opts.value.split("\n") : null }), "ok", "Đã đăng lên bảng tin") }, "Đăng"));
    }
    return h("div", {}, sorted.length ? sorted.map(card) : h("div", { class: "empty" }, h("b", {}, "Bảng tin đang trống"), h("p", { class: "muted" }, me.canReview ? "Đăng thông báo hoặc mở một cuộc bình chọn cho cả công ty ở dưới." : "Quản lý sẽ đăng thông báo và bình chọn ở đây.")),
      form, h("p", { class: "muted" }, "Bình chọn chỉ để lấy ý kiến, không cộng XP hay RC."));
  }

  // ------------------------------------------------------------------ greenhouse: the collection (plants + aquarium)
  async greenhouse(me) {
    const g = await this.api.backend.garden(me.id), plants = SEEDS.filter((s) => g.harvest[s.id]).length, fish = FISH.filter((f) => g.fish[f.id]);
    const pct = Math.round(((plants + fish.length) / (SEEDS.length + FISH.length)) * 100);
    const tank = h("canvas", { width: 720, height: 300, class: "aquarium" }), ctx = tank.getContext("2d"), t0 = performance.now(), bg = new Image();
    bg.src = ASSET + "ui/aquarium.webp";
    const swim = fish.map((f, i) => { const len = 70 + 10 * f.rarity; return { f, y: 60 + ((i * 53) % 190), sp: 18 + ((i * 7) % 20), ph: len + 80 + ((i * 211) % 560), len }; });   // every fish starts inside the tank
    const tick = () => {
      if (!tank.isConnected) return;
      const t = (performance.now() - t0) / 1000;
      if (bg.complete && bg.naturalWidth) ctx.drawImage(bg, 0, bg.naturalHeight - (bg.naturalWidth * 300) / 720, bg.naturalWidth, (bg.naturalWidth * 300) / 720, 0, 0, 720, 300);   // art V7 tank, bottom-aligned (sand)
      else { ctx.fillStyle = "#1f7fa6"; ctx.fillRect(0, 0, 720, 300); }
      ctx.fillStyle = "rgba(255,255,255,.5)"; for (let i = 0; i < 12; i++) { const y = 300 - ((t * 30 + i * 47) % 300); ctx.beginPath(); ctx.arc(100 + ((i * 131) % 560) + Math.sin(t + i) * 4, y, 3 + (i % 3), 0, Math.PI * 2); ctx.fill(); }
      for (const s of swim) {
        const span = 720 + 2 * s.len, p = (t * s.sp + s.ph) % (2 * span), right = p < span, x = right ? p - s.len : 2 * span - p - s.len, y = s.y + Math.sin(t * 1.3 + s.ph) * 6;
        ctx.save(); ctx.translate(x, y); if (right) ctx.scale(-1, 1); drawFish(ctx, s.f, 0, 0, s.len, true); ctx.restore();
      }
      if (!swim.length) { ctx.fillStyle = "#fff"; ctx.font = "bold 20px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.fillText("Bể còn trống. Câu cá ở hồ trong Vườn để thả vào đây", 360, 140); }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    const pic = (src, ok) => h("img", { src: ASSET + src + ".png", alt: "", class: ok ? "" : "locked", loading: "lazy" });
    const flora = h("div", { class: "grid" }, SEEDS.map((s) => { const n = g.harvest[s.id] || 0;
      return h("div", { class: "shop-card" }, h("div", { class: "row stages" }, s.stages.map((st) => pic(st, n))), h("b", {}, n ? s.name : "???"), h("div", { class: "muted" }, n ? `Đã thu ${n} lần · lớn trong ${s.growMin} phút` : `Chưa trồng · ${s.growMin} phút`)); }));
    return h("div", {}, h("div", { class: "card" }, h("b", {}, `Bộ sưu tập ${pct}%`), h("div", { class: "bar" }, h("div", { class: "bar-fill", style: `width:${pct}%` })),
        h("div", { class: "muted" }, `${plants}/${SEEDS.length} loài cây · ${fish.length}/${FISH.length} loài cá. Mỗi loài cá bạn câu được sẽ bơi trong bể này.`)),
      h("h4", {}, "Thủy cung"), tank, h("h4", {}, "Vườn ươm"), flora,
      h("div", { class: "row wrap" }, h("button", { class: "primary", onclick: () => { this.close(); this.api.travel("garden"); } }, "Ra Vườn trồng cây, câu cá"), h("button", { onclick: () => { this.tab.garden = "fish"; this.open("garden"); } }, "Xem sổ câu cá")),
      h("p", { class: "muted" }, "Bộ sưu tập chỉ để ngắm, không cộng XP hay RC."));
  }

  // ------------------------------------------------------------------ showcase: featured projects on the office screen
  async showcase(me, users) {
    const list = await this.api.backend.listShowcase(), b = this.api.backend;
    const pic = (p, cls) => (p.image && /^data:image\/(jpeg|png|webp);base64,/.test(p.image) ? h("img", { class: cls, src: p.image, alt: p.title }) : h("div", { class: cls + " ph" }, "T-RED"));
    const cur = Math.min(this.slide || 0, Math.max(0, list.length - 1)), p = list[cur];
    const go = (d) => { this.slide = (cur + d + list.length) % list.length; this.render(); };
    const stage = p ? h("div", { class: "sc-stage" }, pic(p, "sc-img"),
      h("div", { class: "sc-cap" }, h("b", {}, p.title), h("span", {}, [p.client, p.when].filter(Boolean).join(" · ")), p.note ? h("p", {}, p.note) : null),
      list.length > 1 ? [h("button", { class: "sc-nav l", "aria-label": "Dự án trước", onclick: () => go(-1) }, "‹"), h("button", { class: "sc-nav r", "aria-label": "Dự án sau", onclick: () => go(1) }, "›")] : null,
      h("span", { class: "sc-count" }, `${cur + 1}/${list.length}`))
      : h("div", { class: "empty" }, h("b", {}, "Chưa có dự án nào trên màn hình"), h("p", { class: "muted" }, me.canReview ? "Thêm dự án ở dưới, hoặc ghim một việc đã duyệt có ảnh minh chứng." : "Quản lý sẽ đưa các dự án nổi bật lên đây."));
    const thumbs = list.length > 1 ? h("div", { class: "sc-thumbs" }, list.map((q, i) => h("button", { class: "sc-th" + (i === cur ? " on" : ""), title: q.title, onclick: () => { this.slide = i; this.render(); } }, pic(q, "")))) : null;
    if (!me.canReview) return h("div", {}, stage, thumbs, h("p", { class: "muted" }, "Màn hình ở khu họp cuối văn phòng chiếu lần lượt các dự án này."));
    // managers: add, pin from approved tasks, reorder, remove
    const title = h("input", { type: "text", placeholder: "Tên dự án (bắt buộc)" }), client = h("input", { type: "text", placeholder: "Khách hàng / sự kiện" });
    const when = h("input", { type: "text", placeholder: "Thời gian, ví dụ 12/2026" }), note = h("textarea", { rows: 2, placeholder: "Mô tả ngắn" });
    const pick = filePick("Chọn ảnh bìa"), photo = pick.input;
    const add = h("div", { class: "card" }, h("b", {}, "Thêm dự án lên màn hình"), h("div", { class: "row wrap" }, title, client, when), note, pick.el,
      h("button", { class: "primary", onclick: () => this.run(async () => b.addShowcase(me.id, { title: title.value, client: client.value, when: when.value, note: note.value, image: await shrinkImage(photo.files[0]) }), "ok", "Đã thêm lên màn hình") }, "Thêm"));
    const tasks = await b.listTasks(), pinned = new Set(list.map((q) => q.taskId).filter(Boolean));
    const can = tasks.filter((t) => t.status === "approved" && t.image && !pinned.has(t.id)).reverse().slice(0, 8);
    const pins = can.length ? h("div", { class: "card" }, h("b", {}, "Ghim từ việc đã duyệt có ảnh"), can.map((t) => h("div", { class: "item" }, proofImg(t),
      h("span", { class: "grow" }, `${this.taskName(t)} · ${nameOf(users, t.assigneeId)}`), h("button", { onclick: () => this.run(() => b.pinTask(me.id, t.id, {})) }, "Ghim")))) : null;
    const manage = list.length ? h("div", { class: "card" }, h("b", {}, `Thứ tự chiếu (${list.length}/12)`), list.map((q, i) => h("div", { class: "item" }, h("span", { class: "grow" }, `${i + 1}. ${q.title}`),
      h("button", { disabled: i === 0, "aria-label": "Lên", onclick: () => this.run(() => b.moveShowcase(me.id, q.id, -1)) }, "↑"),
      h("button", { disabled: i === list.length - 1, "aria-label": "Xuống", onclick: () => this.run(() => b.moveShowcase(me.id, q.id, 1)) }, "↓"),
      h("button", { class: "danger", onclick: () => this.run(() => b.removeShowcase(me.id, q.id)) }, "Gỡ")))) : null;
    return h("div", {}, stage, thumbs, add, pins, manage, h("p", { class: "muted" }, "Chỉ để trưng bày, không cộng XP hay RC. Ảnh được thu nhỏ còn khoảng 640 px."));
  }

  // ------------------------------------------------------------------ profile: rank, medals, wallet
  async profile(me, users) {
    const tab = this.tab.profile || "me";
    const tabs = this.tabs("profile", [["me", "Hồ sơ"], ["medals", "Huy chương"], ["wallet", "Ví"]], tab);
    if (tab === "wallet") return h("div", {}, tabs, await this.wallet(me));
    const [tasks, led] = await Promise.all([this.api.backend.listTasks(), this.api.backend.ledger(me.id)]);
    const data = { user: me, tasks, ledger: led, garden: this.api.garden?.() }, medals = medalsOf(data), got = medals.filter((m) => m.tier);
    if (tab === "medals") {
      const groups = Object.entries(MEDAL_GROUPS).map(([g, label]) => { const list = medals.filter((m) => m.group === g); if (!list.length) return null;
        return [h("h4", {}, `${label} · ${list.filter((m) => m.tier).length}/${list.length}`), h("div", { class: "medal-grid" }, list.map(medalCard))]; });
      return h("div", {}, tabs, h("p", { class: "muted" }, `Đã có ${got.length}/${medals.length} huy chương, ${medals.filter((m) => m.tier === 3).length} cái hạng Vàng. Huy chương chỉ để ghi nhận: không cộng XP hay RC, không quy ra tiền.`), groups.filter(Boolean).flat());
    }
    const ri = rankInfo(me.xp), pct = Math.round(((me.xp - ri.floor) / (ri.next - ri.floor)) * 100), s = statsOf(data);
    const cv = h("canvas", { width: 192, height: 224, class: "prof-pic" }); this.api.preview(cv, me.appearance, this.api.actorOf());
    const near = medals.filter((m) => m.next != null && !m.hidden).sort((a, b) => b.value / b.next - a.value / a.next).slice(0, 3);
    const stat = (n, l) => h("div", { class: "stat" }, h("b", {}, String(n)), h("span", {}, l));
    return h("div", {}, tabs,
      h("div", { class: "prof" }, h("div", { class: "prof-left" }, cv),
        h("div", { class: "prof-main" },
          h("div", { class: "row" }, rankBadge(ri.level, 54), h("div", {}, h("div", { class: "prof-name" }, me.name), h("div", { class: "muted" }, me.job))),
          h("div", { class: "prof-rank" }, `Cấp ${ri.level} · ${ri.title} · Hạng ${ri.rank.name}`),
          h("div", { class: "gbar" }, h("i", { style: `width:${pct}%` })),
          h("div", { class: "muted" }, `${me.xp} XP · còn ${ri.next - me.xp} XP tới cấp ${ri.level + 1}` + (ri.nextRank ? ` · hạng ${ri.nextRank.name} ở cấp ${ri.nextRank.min}` : "")),
          h("div", { class: "rank-road" }, RANKS.map((r, i) => h("div", { class: "road" + (i <= ri.rankIdx ? " on" : "") }, rankBadge(r.min, 26), h("span", {}, r.name)))))),
      h("div", { class: "stats" }, stat(got.length, "huy chương"), stat(s.approved, "việc được duyệt"), stat(s.bestStreak, "ngày chuyên cần dài nhất"), stat(s.onTime, "việc đúng hạn")),
      this.tour(me, tasks, led),
      this.teamGoal(tasks),
      near.length ? [h("h4", {}, "Sắp đạt"), h("div", { class: "medal-grid" }, near.map(medalCard))] : null,
      h("button", { class: "primary", onclick: () => { this.tab.profile = "medals"; this.render(); } }, `Xem tủ huy chương (${got.length}/${medals.length})`));
  }

  // First steps (a guided tour like the starter quests of mobile games). Ticks come from real data or local flags; no reward.
  tour(me, tasks, led) {
    const f = tourFlags(me.id), g = this.api.garden?.() || { plots: [], harvest: {}, fish: {} }, guest = isGuest(me);
    const steps = [
      ["Thay một món đồ ở Tủ đồ", !!(me.appearance.top || me.appearance.hat || me.appearance.glasses || me.appearance.shoes), () => this.open("wardrobe")],
      !guest && ["Chấm công vào ca", led.some((e) => e.type === "checkin"), () => this.api.openCheckin?.()],
      !guest && ["Nộp một nhiệm vụ", tasks.some((t) => t.assigneeId === me.id && ["submitted", "approved"].includes(t.status)), () => { this.tab.tasks = "mine"; this.open("tasks"); }],
      ["Gieo hạt ở Vườn", g.plots.some((p) => p?.seed) || Object.keys(g.harvest).length > 0, () => { this.close(); this.api.travel("garden"); }],
      ["Câu được một con cá", Object.keys(g.fish).length > 0, () => { this.close(); this.api.travel("garden"); }],
      ["Chụp ảnh ở Studio ảnh", !!f.photo, () => this.open("photo")],
      ["Đọc Ki-ốt bảng tin", !!f.news, () => this.open("news")],
      [`Ghé đủ ${Object.keys(ROOM_NAMES).length} khu (${(f.rooms || []).length})`, (f.rooms || []).length >= Object.keys(ROOM_NAMES).length, () => this.open("map")],
    ].filter(Boolean);
    const done = steps.filter((x) => x[1]).length;
    if (done === steps.length && f.tourHidden) return null;
    return h("div", { class: "card tour" }, h("div", { class: "row" }, h("b", {}, "Hành trình tân thủ"), h("span", { class: "grow" }), h("b", {}, `${done}/${steps.length}`)),
      h("div", { class: "gbar" }, h("i", { style: `width:${Math.round((done / steps.length) * 100)}%` })),
      steps.map(([label, ok, go]) => h("div", { class: "tour-step" + (ok ? " ok" : "") }, h("span", { class: "tick-box" }, ok ? "✓" : ""), h("span", { class: "grow" }, label), ok ? null : h("button", { onclick: go }, "Đi"))),
      done === steps.length ? h("button", { onclick: () => { setTourFlag(me.id, "tourHidden", true); this.render(); } }, "Ẩn hành trình") : h("div", { class: "muted" }, "Chỉ để làm quen game, không cộng XP hay RC."));
  }

  // ------------------------------------------------------------------ settings
  // Online build: sign out, and for the director the list of account requests waiting for approval.
  async accountCard(me) {
    const b = this.api.backend, kids = [h("b", {}, "Tài khoản"), h("p", { class: "muted" }, `Đang chơi với ${me.name} (${me.job}).`),
      h("button", { class: "ghost", onclick: () => this.api.logout() }, "Đăng xuất")];
    if (me.testFunds) {
      let data = null; try { data = await b.accounts(); } catch (err) { kids.push(h("p", { class: "err" }, err.message)); }
      if (data) {
        kids.push(h("b", {}, `Chờ duyệt (${data.pending.length})`));
        if (!data.pending.length) kids.push(h("p", { class: "muted" }, "Không có yêu cầu nào."));
        for (const r of data.pending) {
          const claim = h("select", {}, h("option", { value: "" }, "Nhân viên mới"), data.free.map((f) => h("option", { value: f.id }, `Vị trí ${f.name} (${f.job})`)));
          kids.push(h("div", { class: "card" }, h("b", {}, r.name), h("span", { class: "muted" }, `${r.email} · ${fmt(Date.parse(r.at))}`), claim,
            h("div", { class: "row" },
              h("button", { class: "primary", onclick: () => this.run(async () => { await b.decideAccount(r.userId, "approve", claim.value || null); this.api.toast(`Đã duyệt ${r.name}`); }) }, "Duyệt"),
              h("button", { class: "danger", onclick: () => this.run(async () => { await b.decideAccount(r.userId, "reject"); this.api.toast(`Đã từ chối ${r.name}`); }) }, "Từ chối"))));
        }
      }
    }
    let admin = false; try { admin = !!(await b.me())?.profile?.admin; } catch { /* offline */ }
    if (admin && typeof b.adminGrant === "function") kids.push(await this.adminCard(b));
    return h("div", { class: "card" }, ...kids);
  }
  // Admin only (the server re-checks): add RC to yourself or any player.
  async adminCard(b) {
    const who = h("select", {}, (await b.listUsers()).map((s) => h("option", { value: s.id }, `${s.name} (${s.job}) · ${s.rc} RC`)));
    const amt = h("input", { type: "number", min: 1, max: 1000000, step: 1, value: 1000, inputmode: "numeric" });
    return h("div", { class: "card" }, h("b", {}, "Cấp RC (Admin)"),
      h("div", { class: "row wrap" }, who, amt, h("button", { class: "primary", onclick: () => this.run(async () => {
        const u = await b.adminGrant(who.value, Number(amt.value)); this.api.toast(`Đã cấp ${Number(amt.value).toLocaleString("vi-VN")} RC cho ${u.name}`); }) }, "Cấp")),
      h("p", { class: "muted" }, "Mỗi lần tối đa 1.000.000 RC, có ghi vào sổ cái."));
  }
  async settings(me) {
    const acc = h("select", {}, (await this.api.backend.listUsers()).map((s) => h("option", { value: s.id }, `${s.name} (${s.job})`)));
    acc.value = me.id; acc.addEventListener("change", () => this.api.switchAccount(acc.value));
    const nm = h("input", { type: "text", placeholder: "Tên nhân viên mới" }), jb = h("input", { type: "text", placeholder: "Chức danh" });
    const add = me.testFunds && typeof this.api.backend.addStaff === "function" ? h("div", { class: "card" }, h("b", {}, "Thêm nhân viên (bản thử)"),
      h("div", { class: "row wrap" }, nm, jb, h("button", { class: "primary", onclick: () => this.run(async () => { const u = await this.api.backend.addStaff(me.id, { name: nm.value, job: jb.value }); this.api.toast(`Đã thêm ${u.name} và một bàn làm việc ở văn phòng`); }) }, "Thêm")),
      h("p", { class: "muted" }, "Mỗi nhân viên có một bàn riêng ở Văn phòng; thêm người mới thì bàn mới xuất hiện (khu làm việc tự mở rộng).")) : null;
    const toggle = (label, on, set, note) => { const cb = h("input", { type: "checkbox", checked: on }); cb.addEventListener("change", () => { set(cb.checked); this.render(); });
      return h("label", { class: "toggle" }, cb, h("span", {}, h("b", {}, label), note ? h("small", { class: "muted" }, note) : null)); };
    const P = this.api.prefs;
    const display = h("div", { class: "card" }, h("b", {}, "Âm thanh và hiển thị"),
      h("div", { class: "row wrap" }, h("img", { class: "btn-ico", src: ASSET + `ui3/icon_sound_${soundPrefs.sfx ? "on" : "off"}.png`, alt: "" }), toggle("Hiệu ứng âm thanh", soundPrefs.sfx, (v) => setSound("sfx", v), "Bấm nút, mua đồ, lên cấp, thông báo")),
      toggle("Nhạc nền", soundPrefs.music, (v) => setSound("music", v), "Nhạc nhẹ, mặc định tắt"),
      toggle("Chữ lớn", P.big, (v) => this.api.setPref("big", v), "Bảng và nút to hơn, dễ đọc trên điện thoại"),
      toggle("Chấm gợi ý chỗ chạm được", P.hints, (v) => this.api.setPref("hints", v), "Chấm vàng nhấp nháy trên ghế, bàn, quầy"));
    const local = this.api.backend.mode === "local";
    const account = this.api.backend.mode === "remote" ? await this.accountCard(me) : null;
    return h("div", {}, display, account, local ? h("div", { class: "card" }, h("b", {}, "Chế độ thử (chỉ có khi chưa nối dashboard)"), h("label", { class: "field" }, "Tài khoản thử", acc),
      h("p", { class: "muted" }, "Dữ liệu lưu trên trình duyệt này. Khi nối dashboard, mỗi người vào bằng tài khoản công ty và mục đổi tài khoản này biến mất."),
      h("button", { class: "danger", onclick: () => this.api.reset() }, h("img", { class: "btn-ico", src: ASSET + "ui3/icon_replay.png", alt: "" }), "Chơi lại (xoá dữ liệu local)")) : null, local ? add : null);
  }
}
