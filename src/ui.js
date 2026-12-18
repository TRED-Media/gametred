// DOM panels (tasks, shop, wardrobe, wallet). All text is set via textContent (no innerHTML).
import { TASKS, TIERS, GEAR, VEHICLES, VEHICLE_LINES, PETS, GEAR_ART, COLOR_HUES, colorsOf, gearId, findItem, isHiddenWear, SECONDARY_DAILY_CAP_RC, STAFF, SEEDS, FISH, RARITY } from "./catalog.js";
import { plotState } from "./economy.js";
import { drawFish, plotLabel } from "./garden.js";
import { ASSET } from "./art.js";
import { levelInfo } from "./progress.js";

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
const TITLE_ICON = { tasks: "quests", shop: "store", wardrobe: "profile", wallet: "rc", map: "map", settings: "settings", garden: "heart" };
const nameOf = (users, id) => (users.find((u) => u.id === id) || { name: id }).name;

// Photo proof: only data URLs the rules accepted are ever shown.
const LEDGER_VN = { purchase: "Mua", upgrade: "Nâng cấp", checkin: "Chấm công", checkout: "Kết thúc ca", task_reward: "Thưởng nhiệm vụ", revoke: "Thu hồi thưởng", test_grant: "Nạp ví thử", add_staff: "Thêm nhân sự" };
const proofImg = (t) => (typeof t.image === "string" && /^data:image\/(jpeg|png|webp);base64,/.test(t.image) ? h("img", { class: "proof-img", src: t.image, alt: "Ảnh minh chứng" }) : null);
// Downscale a picked photo to a small JPEG so it fits in storage (longest side 640 px).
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

  open(name) { this.current = name; this.render(); }
  close() { this.current = null; this.root.hidden = true; this.root.textContent = ""; }

  async run(fn) {
    try { await fn(); } catch (e) { this.api.toast(e.message || "Có lỗi xảy ra", true); return; }   // keep the form as typed
    await this.api.refresh(); this.render();
  }

  async render() {
    if (!this.current) return;
    const me = this.api.me(), users = await this.api.backend.listUsers();
    const body = await ({ tasks: () => this.tasks(me, users), shop: () => this.shop(me), wardrobe: () => this.wardrobe(me), wallet: () => this.wallet(me), map: () => this.map(me), settings: () => this.settings(me), garden: () => this.garden(me) }[this.current])();
    const titles = { tasks: "Nhiệm vụ", shop: "Cửa hàng", wardrobe: "Tủ đồ", wallet: "Ví và lịch sử", map: "Bản đồ", settings: "Cài đặt", garden: "Sổ tay vườn" };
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
      const photo = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp" });
      card.append(...t.checklist.map((c, i) => h("label", { class: "chk" }, boxes[i], c.text)), proof, h("label", { class: "chk" }, "Ảnh minh chứng (không bắt buộc)", photo),
        h("button", { class: "primary", disabled: late, onclick: () => this.run(async () => this.api.backend.submitTask(this.api.me().id, t.id, { checklist: boxes.map((b) => b.checked), proof: proof.value, image: await shrinkImage(photo.files[0]) })) }, "Nộp"));
    } else if (t.status === "submitted") card.append(h("div", { class: "muted" }, `Đã nộp lúc ${fmt(t.submittedAt)}: ${t.proof}`), proofImg(t));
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
      h("div", { class: "muted" }, `hạn ${fmt(t.due)}` + (t.proof ? ` · minh chứng: ${t.proof}` : "")), proofImg(t));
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
    const out = [];
    let grid = null;
    const section = (title) => { out.push(h("h4", {}, title)); grid = h("div", { class: "grid" }); out.push(grid); };
    const pic = (file, hue) => h("div", { class: "pic" }, h("img", { src: ASSET + file, style: hue ? `filter:hue-rotate(${hue}deg)` : null, alt: "", loading: "lazy" }));
    const buyBtn = (item, owned) => (owned ? h("span", { class: "tag approved" }, "Đã có")
      : h("button", { class: "primary", disabled: me.rc < item.price, onclick: () => this.run(() => this.api.backend.buy(me.id, item.id)) }, "Mua"));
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
          const draw = (c) => {
            const item = findItem(gearId(slot, ti, c));
            holder.textContent = "";
            holder.append(...[pic(file, ti >= 4 ? 0 : COLOR_HUES[c]), h("div", {}, t.name),
              n > 1 ? h("select", { onchange: (e) => draw(Number(e.target.value)) }, Array.from({ length: n }, (_, i) => { const o = new Option(`Màu ${i + 1}`, i); o.selected = i === c; return o; })) : null,
              price(item), buyBtn(item, me.inventory.includes(item.id))].filter(Boolean));
          };
          draw(0); grid.append(holder);
        });
      }
    } else if (tab === "veh") {
      let last = "";
      for (const l of VEHICLE_LINES) {
        if (l.groupName !== last) { section(l.groupName); last = l.groupName; }
        const id = l.name.toLowerCase(), vs = VEHICLES.filter((v) => v.line === id), ownedId = me.inventory.find((x) => x.startsWith(`veh:${id}:`));
        const cur = ownedId ? vs.find((v) => v.id === ownedId) : vs[0], next = ownedId ? vs[cur.versionIdx + 1] : null, diff = next ? next.price - cur.price : 0;
        const action = !ownedId ? h("button", { class: "primary", disabled: me.rc < cur.price, onclick: () => this.run(() => this.api.backend.buy(me.id, cur.id)) }, "Mua")
          : next ? h("button", { class: "primary", disabled: me.rc < diff, onclick: () => this.run(() => this.api.backend.upgradeVehicle(me.id, id)) }, `Nâng cấp ${next.name} (+${diff})`)
          : h("span", { class: "tag approved" }, "Tối đa");
        grid.append(h("div", { class: "shop-card" }, pic(`vehicles/${cur.art}.png`, 0), h("div", {}, l.name), h("div", { class: "muted" }, ownedId ? `Bản ${cur.name}` : "Chưa có"), !ownedId ? price(cur) : null, action));
      }
    } else {
      for (let t = 1; t <= 4; t++) { section(`Bậc ${t}`); PETS.filter((p) => p.tier === t).forEach((p) => card(p, `pets/${p.art}_0.png`, 0)); }
    }
    return h("div", {}, tabs, h("p", { class: "muted" }, tab === "veh" ? "Mỗi dòng xe chỉ mua một lần (bản Classic), sau đó nâng cấp dần lên Touring, Sport, Signature. Tổng RC bằng mua thẳng bản đó." : "Mua bằng RC. XP không bị trừ. Trang bị không tăng XP/RC." + (tab === "gear" ? " Một số mũ và áo đang được vẽ lại nên tạm ẩn." : "")), out);
  }

  // ------------------------------------------------------------------ wardrobe
  async wardrobe(me) {
    const SLOTS = [["top", "Áo", "slot_top"], ["shoes", "Giày", "slot_shoes"], ["glasses", "Kính", "slot_glasses"], ["hat", "Mũ", "slot_hat"], ["vehicle", "Xe", "slot_vehicle"], ["pet", "Thú cưng", "slot_pet"],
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
      if (st.state === "empty") card.append(h("div", { class: "row wrap" }, SEEDS.map((s) => h("button", { class: "seed", onclick: () => act(() => this.api.backend.plantSeed(me.id, i, s.id)) },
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
        h("img", { src: ASSET + `maps/${id}.webp`, alt: "", loading: "lazy" }), h("span", {}, ROOM_NAMES[id])))));
  }

  // ------------------------------------------------------------------ settings
  async settings(me) {
    const acc = h("select", {}, (await this.api.backend.listUsers()).map((s) => h("option", { value: s.id }, `${s.name} (${s.job})`)));
    acc.value = me.id; acc.addEventListener("change", () => this.api.switchAccount(acc.value));
    const nm = h("input", { type: "text", placeholder: "Tên nhân viên mới" }), jb = h("input", { type: "text", placeholder: "Chức danh" });
    const add = me.testFunds && typeof this.api.backend.addStaff === "function" ? h("div", { class: "card" }, h("b", {}, "Thêm nhân viên (bản thử)"),
      h("div", { class: "row wrap" }, nm, jb, h("button", { class: "primary", onclick: () => this.run(async () => { const u = await this.api.backend.addStaff(me.id, { name: nm.value, job: jb.value }); this.api.toast(`Đã thêm ${u.name} và một bàn làm việc ở văn phòng`); }) }, "Thêm")),
      h("p", { class: "muted" }, "Mỗi nhân viên có một bàn riêng ở Văn phòng; thêm người mới thì bàn mới xuất hiện (khu làm việc tự mở rộng).")) : null;
    return h("div", {}, h("div", { class: "card" }, h("label", { class: "field" }, "Tài khoản thử", acc),
      h("p", { class: "muted" }, "Bản thử: dữ liệu lưu trên trình duyệt này. Giám đốc (Thịnh) có chế độ nạp đầy ví để test."),
      h("button", { class: "danger", onclick: () => this.api.reset() }, h("img", { class: "btn-ico", src: ASSET + "ui3/icon_replay.png", alt: "" }), "Chơi lại (xoá dữ liệu local)")), add);
  }
}
