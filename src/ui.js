// DOM panels (tasks, shop, wardrobe, wallet). All text is set via textContent (no innerHTML).
import { TASKS, TIERS, GEAR, VEHICLES, PETS, findItem, SECONDARY_DAILY_CAP_RC, STAFF } from "./catalog.js";
import { levelInfo } from "./progress.js";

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
const nameOf = (users, id) => (users.find((u) => u.id === id) || { name: id }).name;

export class Panels {
  // api: { backend, me(), refresh(), toast(msg, bad), preview(canvas) }
  constructor(root, api) { this.root = root; this.api = api; this.tab = {}; }

  open(name) { this.current = name; this.render(); }
  close() { this.current = null; this.root.hidden = true; this.root.textContent = ""; }

  async run(fn) {
    try { await fn(); } catch (e) { this.api.toast(e.message || "Có lỗi xảy ra", true); }
    await this.api.refresh(); this.render();
  }

  async render() {
    if (!this.current) return;
    const me = this.api.me(), users = await this.api.backend.listUsers();
    const body = await ({ tasks: () => this.tasks(me, users), shop: () => this.shop(me), wardrobe: () => this.wardrobe(me), wallet: () => this.wallet(me) }[this.current])();
    const titles = { tasks: "Nhiệm vụ", shop: "Cửa hàng", wardrobe: "Tủ đồ", wallet: "Ví và lịch sử" };
    this.root.textContent = "";
    this.root.append(h("div", { class: "panel" },
      h("div", { class: "panel-head" }, h("b", {}, titles[this.current]), h("span", { class: "grow" }),
        h("span", { class: "chip" }, `${me.name} · ${me.xp} XP · ${me.rc} RC`), h("button", { onclick: () => this.close() }, "Đóng")),
      body));
    this.root.hidden = false;
  }

  tabs(key, names, current, rerender = true) {
    return h("div", { class: "tabs" }, names.map(([id, label]) => h("button", { class: id === current ? "on" : "", onclick: () => { this.tab[key] = id; this.render(); } }, label)));
  }

  // ------------------------------------------------------------------ tasks
  async tasks(me, users) {
    const tasks = await this.api.backend.listTasks();
    const tab = this.tab.tasks || "mine";
    const names = [["mine", "Của tôi"]]; if (me.canReview) names.push(["manage", "Giao việc và duyệt"]);
    const tabBar = this.tabs("tasks", names, tab);
    if (tab === "manage" && me.canReview) return h("div", {}, tabBar, this.manage(me, users, tasks));
    const mine = tasks.filter((t) => t.assigneeId === me.id).reverse();
    return h("div", {}, tabBar, mine.length ? mine.map((t) => this.myTask(t, users)) : h("p", { class: "muted" }, "Chưa có nhiệm vụ nào được giao cho bạn."));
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
      card.append(...t.checklist.map((c, i) => h("label", { class: "chk" }, boxes[i], c.text)), proof,
        h("button", { disabled: late, onclick: () => this.run(() => this.api.backend.submitTask(this.api.me().id, t.id, { checklist: boxes.map((b) => b.checked), proof: proof.value })) }, "Nộp"));
    } else if (t.status === "submitted") card.append(h("div", { class: "muted" }, `Đã nộp lúc ${fmt(t.submittedAt)}: ${t.proof}`));
    return card;
  }

  manage(me, users, tasks) {
    const tpl = h("select", {}, Object.entries(TASKS).map(([id, t]) => h("option", { value: id }, `${t.name} (${t.xp} XP/${t.rc} RC)`)));
    const who = h("select", {}, users.map((u) => h("option", { value: u.id }, u.name)));
    const dueDefault = new Date(Date.now() + 86400e3 - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    const due = h("input", { type: "datetime-local", value: dueDefault });
    const form = h("div", { class: "card" }, h("b", {}, "Giao việc mới"), h("div", { class: "row wrap" }, tpl, who, due,
      h("button", { onclick: () => this.run(() => this.api.backend.assignTask(me.id, { templateId: tpl.value, assigneeId: who.value, due: new Date(due.value).getTime() })) }, "Giao")));
    const list = tasks.slice().reverse().map((t) => this.manageRow(me, users, t));
    return h("div", {}, form, list.length ? list : h("p", { class: "muted" }, "Chưa có nhiệm vụ."));
  }

  manageRow(me, users, t) {
    const tpl = TASKS[t.templateId];
    const card = h("div", { class: "card" }, h("div", { class: "row" }, h("b", {}, `${tpl.name} → ${nameOf(users, t.assigneeId)}`), h("span", { class: "grow" }), h("span", { class: "tag " + t.status }, STATUS[t.status])),
      h("div", { class: "muted" }, `hạn ${fmt(t.due)}` + (t.proof ? ` · minh chứng: ${t.proof}` : "")));
    if (t.status === "submitted") {
      if (t.assigneeId === me.id) { card.append(h("div", { class: "muted" }, "Việc của bạn: cần người khác duyệt.")); return card; }
      const factor = h("select", {}, [["1", "100% (chuẩn)"], ["1.2", "120% (vượt tiêu chí)"], ["0", "0% (trả lại)"]].map(([v, l]) => h("option", { value: v }, l)));
      const reason = h("input", { type: "text", placeholder: "Lý do (bắt buộc)" });
      const ex = h("input", { type: "checkbox" }), sc = h("input", { type: "checkbox" });
      card.append(h("div", { class: "row wrap" }, factor, reason),
        h("label", { class: "chk" }, ex, "Có bằng chứng vượt tiêu chí (cho 120%)"), h("label", { class: "chk" }, sc, "Sửa lỗi do chính người nhận gây ra (không thưởng)"),
        h("button", { onclick: () => this.run(() => this.api.backend.reviewTask(me.id, t.id, { factor: Number(factor.value), reason: reason.value, exceedsEvidence: ex.checked, selfCausedFix: sc.checked })) }, "Xử lý"));
    } else if (t.status === "approved") {
      const reason = h("input", { type: "text", placeholder: "Lý do hủy" });
      card.append(h("div", {}, `Đã thưởng +${t.reward.xp} XP, +${t.reward.rc} RC`), h("div", { class: "row" }, reason,
        h("button", { class: "danger", onclick: () => this.run(() => this.api.backend.revokeTask(me.id, t.id, reason.value)) }, "Hủy sau duyệt (thu hồi RC)")));
    } else if ((t.status === "assigned" || t.status === "rejected") && Date.now() > t.due) {
      card.append(h("button", { onclick: () => this.run(() => this.api.backend.extendTask(me.id, t.id, Date.now() + 86400e3)) }, "Gia hạn 24 giờ"));
    }
    return card;
  }

  // ------------------------------------------------------------------ shop
  async shop(me) {
    const tab = this.tab.shop || "gear";
    const tabs = this.tabs("shop", [["gear", "Quần áo"], ["home", "Nhà"], ["veh", "Xe"], ["pet", "Thú cưng"]], tab);
    const rows = [];
    const row = (item, extra = "") => {
      const owned = me.inventory.includes(item.id);
      rows.push(h("div", { class: "item" }, h("span", { class: "grow" }, item.name + extra), h("span", { class: "price" }, `${item.price} RC`),
        owned ? h("span", { class: "tag approved" }, "Đã có") : h("button", { disabled: me.rc < item.price, onclick: () => this.run(() => this.api.backend.buy(me.id, item.id)) }, "Mua")));
    };
    if (tab === "gear" || tab === "home") {
      for (const [slot, g] of Object.entries(GEAR)) {
        if (!!g.home !== (tab === "home")) continue;
        rows.push(h("h4", {}, g.name));
        TIERS.forEach((t) => row(findItem(`${slot}:${t.id}`), ""));
      }
    } else if (tab === "veh") {
      let last = "";
      for (const v of VEHICLES) { if (v.groupName !== last) { rows.push(h("h4", {}, v.groupName)); last = v.groupName; } row(v); }
    } else {
      for (let t = 1; t <= 4; t++) { rows.push(h("h4", {}, `Bậc ${t}`)); PETS.filter((p) => p.tier === t).forEach((p) => row(p)); }
    }
    return h("div", {}, tabs, h("p", { class: "muted" }, "Mua bằng RC. XP không bị trừ. Trang bị không tăng XP/RC."), rows);
  }

  // ------------------------------------------------------------------ wardrobe
  async wardrobe(me) {
    const sel = (label, slot, options, current) => {
      const s = h("select", {}, options.map(([v, l]) => h("option", { value: v ?? "" }, l)));
      s.value = current ?? "";
      s.addEventListener("change", () => this.run(() => this.api.backend.equip(me.id, slot, s.value || null)));
      return h("label", { class: "field" }, label, s);
    };
    const owned = (pred, none = true) => [...(none ? [[null, "(không)"]] : []), ...me.inventory.filter(pred).map((id) => [id, findItem(id).name])];
    const a = me.appearance, man = this.api.manifest.items;
    const free = (key, layer) => man[layer].map((v) => [v, v]);
    const prev = h("canvas", { width: 96, height: 128, class: "preview" });
    this.api.preview(prev, me.appearance);
    const gear = (slot) => owned((id) => id.startsWith(slot + ":"), slot === "glasses" || slot === "hat").map(([v, l]) => [v, l]);
    const cur = (slot) => (a[slot] ? `${slot}:${a[slot]}` : null);
    return h("div", { class: "wardrobe" }, prev, h("div", {},
      sel("Da", "body", free("body", "body"), a.body), sel("Tóc", "hair", free("hair", "hair_front"), a.hair), sel("Quần", "bottom", free("bottom", "bottom"), a.bottom),
      sel("Áo", "top", gear("top"), cur("top")), sel("Giày", "shoes", gear("shoes"), cur("shoes")),
      sel("Kính", "glasses", gear("glasses"), cur("glasses")), sel("Mũ", "hat", gear("hat"), cur("hat")),
      sel("Xe", "vehicle", owned((id) => id.startsWith("veh:")), me.equipped.vehicle),
      sel("Thú cưng", "pet", owned((id) => id.startsWith("pet:")), me.equipped.pet),
      h("h4", {}, "Đồ trong nhà (hiện ở Nhà)"),
      Object.entries(GEAR).filter(([, g]) => g.home).map(([k, g]) => sel(g.name, "home." + k, owned((id) => id.startsWith(k + ":")), me.equipped.home[k]))));
  }

  // ------------------------------------------------------------------ wallet
  async wallet(me) {
    const li = levelInfo(me.xp), led = await this.api.backend.ledger(me.id);
    return h("div", {}, h("div", { class: "card" }, h("b", {}, `Cấp ${li.level} · ${li.title}`), h("div", {}, `${me.xp} / ${li.next} XP · ${me.rc} RC`),
      h("div", { class: "muted" }, "RC là tiền nội bộ, không rút/chuyển, không dùng tính lương.")),
      led.length ? led.slice(0, 60).map((e) => h("div", { class: "item" }, h("span", { class: "muted" }, fmt(e.at)), h("span", { class: "grow" }, `${e.type}: ${e.note || ""}`),
        h("span", {}, `${e.xp ? (e.xp > 0 ? "+" : "") + e.xp + " XP " : ""}${e.rc ? (e.rc > 0 ? "+" : "") + e.rc + " RC" : ""}`))) : h("p", { class: "muted" }, "Chưa có giao dịch."));
  }
}
