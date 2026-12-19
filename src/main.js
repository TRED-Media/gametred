import { W, H, ROOMS, loadRooms, homeObjects, charHeight, isFree, layoutOffice, OFFICE_SPLIT, BAY, BAY_SRC, DESK_SCALE, deskObjects, autoDoors, PLAYER_H, FLOOR, POND_FLOAT } from "./world.js";
import { initActors, ensureActor, drawActor, actorFrame, ACTOR_OF, ACTORS, LOOKS, VISIBLE, SIT_SIDE, SIT_SEAT } from "./actors.js";
import { getImg, getTinted, loadImg } from "./art.js";
import { levelInfo } from "./progress.js";
import { createBackend } from "./backend.js";
import { SUPABASE_URL } from "./config.js";
import { runGate } from "./gate.js";
import { signOut } from "./auth.js";
import { STAFF, CHECKIN, PETS, VEHICLES, FISH, RARITY, SEEDS } from "./catalog.js";
import { plotState } from "./economy.js";
import { drawPlot, drawPlotBadge, plotLabel, drawFish, startFishing, tickFishing, drawFishing } from "./garden.js";
import { setTourFlag, Panels, pendingTasks } from "./ui.js";
import { medalsOf, medalKeys, rankInfo, rankOf, daySummary, MEDAL_TIERS } from "./achievements.js";
import { rankBadge, medalEl, drawRankChip, celebrate } from "./badges.js";
import { sfx, unlockAudio } from "./sound.js";
import { vnHour, vnDay } from "./progress.js";
import { activeEvent, drawEventBack, drawEventFront } from "./events.js";
import { Chat, cleanText, roomLog } from "./chat.js";
import { drawAmbient, weatherOf, drawEmote, EMOTES } from "./ambient.js";

const ME_KEY = "tred-world-me";
const WALK_SPEED = 210;   // logical px / second

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
let VW = W, SC = 1;   // visible logical width (whole map on desktop, a scrolling window on portrait phones) and backing-store scale
// Portrait phones: the play field takes the full width and all the height the dock leaves, so nothing is left empty
// below it. Very tall screens get a two-row dock with bigger buttons instead of an ever narrower view.
function fitView() {
  const narrow = innerWidth < 720 && innerHeight > innerWidth, dock = document.getElementById("dock");
  let next = W, rows2 = false;
  if (narrow) {
    const w = innerWidth - 12, avail = innerHeight - 20, vw = (dockH) => (H * w) / Math.max(200, avail - dockH);
    next = vw(60); if (next < 470) { rows2 = true; next = vw(152); }
    next = Math.round(Math.max(440, Math.min(640, next)));
  }
  dock.classList.toggle("rows2", rows2);
  const land = innerHeight <= 480 && innerWidth > innerHeight, cssW = narrow ? innerWidth - 12 : Math.min(innerWidth - 16, (innerHeight - (land ? 8 : 120)) * 2.019), sc = Math.min(2.5, Math.max(1, (cssW * (devicePixelRatio || 1)) / next));   // sharp on retina screens
  if (next === VW && sc === SC && canvas.width === Math.round(VW * SC)) return;
  VW = next; SC = sc; canvas.width = Math.round(VW * SC); canvas.height = Math.round(H * SC); canvas.style.aspectRatio = `${VW} / ${H}`;
}
fitView(); addEventListener("resize", fitView);
const $ = (id) => document.getElementById(id);
const COARSE = matchMedia("(pointer: coarse)");

let backend, panels, me = null, users = [];
// Display preferences kept per browser: big text, tap hints.
const PREFS_KEY = "tred-world-prefs";
export const prefs = (() => { const d = { big: false, hints: true }; try { return { ...d, ...JSON.parse(localStorage.getItem(PREFS_KEY) || "{}") }; } catch { return d; } })();
function setPref(k, v) { prefs[k] = v; try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* ignore */ } document.body.classList.toggle("big", !!prefs.big); }
document.body.classList.toggle("big", !!prefs.big);
const season = activeEvent(Date.now(), new URLSearchParams(location.search).get("event"));
// Local usage counter (opens per VN day) so managers can see whether the game is used. Stays in this browser.
(function countOpen() { try { const k = "tred-world-metrics", m = JSON.parse(localStorage.getItem(k) || "{}"), d = vnDay(); m[d] = (m[d] || 0) + 1; localStorage.setItem(k, JSON.stringify(m)); } catch { /* ignore */ } })();

// ---------------------------------------------------------------- entities
const actorOf = (u) => (LOOKS.includes(u.actor) ? u.actor : ACTOR_OF[u.id]) || ACTORS[[...u.id].reduce((a, c) => a + c.charCodeAt(0), 0) % ACTORS.length];   // new staff borrow one of the 8 looks
function makeChar(user, x, y, npc) {
  return { id: user.id, name: user.name, xp: user.xp, actor: actorOf(user), look: user.appearance, pet: user.equipped.pet, x, y, tx: null, ty: null, right: false, walking: false, moving: false, sitting: false,
    npc, say: null, sayUntil: 0, wait: 1 + Math.random() * 3, onArrive: null, petX: x + 60, petY: y, t0: Math.random() * 1000 };
}
let player = null, npcs = {};
let garden = null, fishing = null;
let showcase = [];                                      // featured projects played on the office screen
const showImgs = new Map();                             // id -> Image (data URLs from the backend)
async function loadShowcase() {
  try { showcase = (await backend.listShowcase?.()) || []; } catch { showcase = []; }
  for (const p of showcase) if (p.image && !showImgs.has(p.id)) { const im = new Image(); im.src = p.image; showImgs.set(p.id, im); }
}                     // my garden state (plots, collection) and the running fishing mini-game
let parked = null, armed = false;                       // parked vehicle {room,x,y,right}; auto-door is armed once the player has left the arrival spot
const DRIVE_ROOMS = new Set(["street", "garden"]);   // vehicles stay outdoors
const SPEED_MULT = { bike: 1.5, scooter: 2, moto: 2.4, car: 2.8 };
const myVehicle = () => VEHICLES.find((v) => v.id === me?.equipped.vehicle) || null;
const speedOf = (c) => WALK_SPEED * (c.driving ? SPEED_MULT[myVehicle()?.group] || 1 : 1);
function standUp(c) { if (!c.sitting) return; c.sitting = false; if (c.exit) { [c.x, c.y] = c.exit; c.exit = null; } }
function toggleDrive() {
  if (!player || fadeDir) return;
  if (fishing) stopFishing();
  if (player.driving) { parked = { room: roomId, x: player.x, y: player.y, right: player.right }; player.driving = false; showToast("Đã xuống xe. Bấm V gần xe để lái tiếp"); return; }
  if (!myVehicle()) return showToast("Chưa có xe. Mua ở Cửa hàng, rồi trang bị trong Tủ đồ", true);
  if (!DRIVE_ROOMS.has(roomId)) return showToast("Chỉ lái xe ngoài phố và trong vườn", true);
  if (parked && (parked.room !== roomId || Math.hypot(parked.x - player.x, parked.y - player.y) > 220)) { parked = null; }   // too far: the car is brought to you
  standUp(player); player.driving = true; parked = null; showToast("Đang lái xe: đi nhanh hơn, xe tự gửi ngoài cửa khi vào nhà");
}
const NPC_LINES = ["Chào nha!", "Sắp có show rồi.", "Cà phê không?", "Hôm nay nắng đẹp ghê.", "Nhớ check-in nhé!"];
const NPC_ROOMS = ["office", "office", "street", "cafe", "studio", "garden", "street", "office", "cafe"];

let roomId = "office";
const room = () => ROOMS[roomId];
let fade = 0, fadeDir = 0, pending = null, camX = 0;
const worldW = () => room().worldW || W;
let toast = null, toastUntil = 0, toastBad = false;
let toastTimer = null, toastShownAt = 0;
const toastQueue = [];
// Toasts never cut each other off: a new one waits until the current one has been up for 1.8 s (errors go first).
const showToast = (msg, bad = false, ms = 2800) => {
  const busy = !$("toast").hidden && performance.now() - toastShownAt < 1800;
  if (busy && !bad) { if (toastQueue.length < 3 && !toastQueue.some((q) => q[0] === msg) && msg !== toast) toastQueue.push([msg, bad, ms]); return; }
  toast = msg; toastBad = bad; toastUntil = performance.now() + ms; toastShownAt = performance.now(); if (bad) sfx("error");
  const el = $("toast"); el.style.top = `${Math.round($("hud").getBoundingClientRect().bottom + 8)}px`; el.textContent = msg; el.className = (bad ? "bad" : "") + (modalOpen() ? " over-panel" : ""); el.hidden = false;   // over an open panel it moves to the bottom
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; const n = toastQueue.shift(); if (n) setTimeout(() => showToast(...n), 150); }, toastQueue.length ? Math.min(ms, 2000) : ms);
};

function randomFree(r, seed = 0) {
  const [x0, y0, x1, y1] = ROOMS[r].bounds;
  for (let k = 0; k < 60; k++) {
    const x = x0 + Math.random() * (x1 - x0), y = y0 + Math.random() * (y1 - y0);
    if (isFree(r, x, y)) return [x, y];
  }
  return ROOMS[r].spawn;
}

async function loadChars() {
  parked = null;
  layoutOffice(users);
  const base = player;
  player = makeChar(me, base ? base.x : ROOMS.office.spawn[0], base ? base.y : ROOMS.office.spawn[1], false);
  if (base) { Object.assign(player, { right: base.right }); }
  const others = users.filter((u) => u.id !== me.id);
  npcs = Object.fromEntries(Object.keys(ROOMS).map((k) => [k, []]));
  others.forEach((u, i) => {
    const r = NPC_ROOMS[i % NPC_ROOMS.length];
    const [x, y] = randomFree(r, i);
    npcs[r].push(makeChar(u, x, y, true));
  });
  await Promise.all([player, ...Object.values(npcs).flat()].map((c) => ensureActor(c.actor, c.look)));
}

async function refresh() {
  const before = users.length;
  users = await backend.listUsers(); layoutOffice(users);
  if (users.length !== before) await loadChars();   // staff added: spawn them and give them a desk
  me = users.find((u) => u.id === me.id) || me;
  if (player?.driving && !myVehicle()) player.driving = false;
  if (player) { player.look = me.appearance; player.pet = me.equipped.pet; player.name = me.name; player.xp = me.xp; await ensureActor(player.actor, player.look); }
  for (const c of Object.values(npcs).flat()) { const u = users.find((q) => q.id === c.id); if (u) c.xp = u.xp; }
  await Promise.all([loadGarden(), loadShowcase(), taskBadge()]);   // independent reads: run together, not one after another
  updateHud(); notifyChanges();
  const home = homeObjects(me.equipped.home);
  home.forEach((o) => loadImg(o.key + ".png"));
}
async function taskBadge() {   // red counter on the dock: tasks waiting for me
  let n = 0; try { n = pendingTasks(me, await backend.listTasks()); } catch { /* offline */ }
  let dot = $("btn-tasks").querySelector(".dot");
  if (!dot) { dot = document.createElement("b"); dot.className = "dot"; $("btn-tasks").append(dot); }
  dot.textContent = String(n); dot.hidden = !n;
}
async function loadGarden() { try { garden = await backend.garden(me.id); } catch { garden = null; } for (const k of ["rod_bamboo", "bobber_basic", "water_ripple", "water_splash", "bite_effect", "plot_dry", "plot_wet"]) loadImg(`g52/${k}.png`); }
const plotSt = (i) => plotState(garden?.plots?.[i], Date.now());
async function plotAction(i) {
  const st = plotSt(i);
  try {
    if (st.state === "empty") { panels.tab.garden = "plots"; panels.plot = i; return panels.open("garden"); }
    if (st.state === "dry") { await backend.waterPlot(me.id, i); showToast(`Đã tưới ${st.seed.name}. Cây lớn sau ${st.seed.growMin} phút`); }
    else if (st.state === "growing") return showToast(`${st.seed.name} đang lớn, ${plotLabel(st).split("· ")[1]}`);
    else { const r = await backend.harvestPlot(me.id, i); showToast(`Thu hoạch ${st.seed.name}! Tổng cộng ${r.total} lần trong sổ tay`); }
  } catch (e) { showToast(e.message || "Có lỗi xảy ra", true); }
  await loadGarden();
}
// ---- fishing
function castLine() {
  if (player.driving) return showToast("Xuống xe trước khi câu cá (bấm V)", true);
  standUp(player); player.tx = player.ty = null; player.right = true; player.walking = false;
  fishing = startFishing(performance.now());
}
function stopFishing(msg, bad) { fishing = null; if (msg) showToast(msg, bad); }
async function pullLine() {
  if (!fishing) return;
  if (fishing.phase === "wait") return stopFishing("Kéo sớm quá, cá chưa cắn câu. Thả lại nhé", true);
  if (fishing.phase !== "bite") return;
  fishing.phase = "reel";
  try {
    const r = await backend.catchFish(me.id), f = FISH.find((q) => q.id === r.fish);
    garden = r.garden; fishing = null; showCatch(f, r);
  } catch (e) { stopFishing(e.message || "Có lỗi xảy ra", true); }
}
function showCatch(f, r) {
  $("catch-title").textContent = f.name;
  const cv = $("catch-art"), g = cv.getContext("2d"); g.clearRect(0, 0, cv.width, cv.height); drawFish(g, f, cv.width / 2, cv.height / 2, 230);
  $("catch-msg").textContent = `Dài ${r.size} cm · ${RARITY[f.rarity]}`;
  const tags = $("catch-tags"); tags.textContent = "";
  for (const [on, text] of [[r.isNew, "Loài mới"], [!r.isNew && r.isBest, "Kỷ lục mới"]]) if (on) { const t = document.createElement("span"); t.className = "tag approved"; t.textContent = text; tags.append(t); }
  $("catch").hidden = false;
}
async function switchAccount(id) {
  try { localStorage.setItem(ME_KEY, id); } catch { /* ignore */ }
  users = await backend.listUsers();
  me = users.find((u) => u.id === id) || users[0];
  fishing = null; await loadChars(); await loadGarden(); await taskBadge(); updateHud(); applyRole();
  panels.close(); $("checkin").hidden = true;
  showToast(`Đang chơi với tài khoản ${me.name}`); reminded = new Set(); await notifyChanges();
}

const ROOM_LABEL = { office: "Văn phòng", studio: "Studio", street: "Phố", cafe: "Quán cà phê", house: "Nhà", garden: "Vườn", shop: "Cửa hàng", warehouse: "Kho" };
function drawHudAvatar() {
  const cv = $("hud-avatar"), g = cv.getContext("2d"), f = actorFrame(actorOf(me), me.appearance, 0);
  g.clearRect(0, 0, cv.width, cv.height);
  if (f) g.drawImage(f, 64, 30, 256, 299, 0, 0, cv.width, cv.height);   // head and shoulders, same aspect as the canvas (no stretch)
}
function travel(id) {
  if (!ROOMS[id] || fadeDir !== 0 || pending) return;
  if (id === roomId) { showToast("Bạn đang ở đây rồi"); return; }
  sfx("door"); pending = { id, spawn: ROOMS[id].spawn, ready: preloadRoom(id) }; fadeDir = 1;
}
function updateHud() {
  const li = levelInfo(me.xp);
  $("hud-name").textContent = me.name; $("hud-job").textContent = me.job || "";
  $("hud-test").hidden = !(me.testFunds && backend.testGrant);
  updateWeather();
  drawHudAvatar();
  $("hud-level").textContent = `Cấp ${li.level} · ${li.title}`;
  $("hud-rank").textContent = ""; $("hud-rank").append(rankBadge(li.level, 18));
  $("hud-xp").textContent = `${me.xp} / ${li.next} XP`;
  $("hud-rc").textContent = me.rc.toLocaleString("vi-VN");
  $("hud-bar").style.width = `${Math.round(((me.xp - li.floor) / (li.next - li.floor)) * 100)}%`;
  $("hud-shift").textContent = me.shift ? `Đang trong ca (${me.shift.mode === "onsite" ? "Onsite" : "At Office"})` : "Chưa vào ca";
}

// ---------------------------------------------------------------- notifications, level up, medals
// What this browser last showed to each account (task statuses, level, medals). Only differences are announced,
// so a fresh account starts quiet and nothing is announced twice.
const SEEN_KEY = (id) => `tred-world-seen-${id}`;
let reminded = new Set();
const tplName = (t) => panels?.taskName?.(t) || t.templateId;
// Kiosk bulletin: unread count on the map/building label and one toast per new item.
let newsUnread = 0;
async function notifyNews(toast = false) {
  let list = []; try { list = await backend.listNews?.() || []; } catch { return; }
  const unread = list.filter((n) => !n.reads.includes(me.id));
  if (toast && unread.length > newsUnread) { sfx("notify"); showToast(`Bảng tin có ${unread.length} tin mới: ${unread[0].title}. Xem ở Ki-ốt ngoài phố hoặc Bản đồ`, false, 4200); }
  newsUnread = unread.length;
}
async function notifyChanges() {
  notifyNews(true);
  if (!me || !backend) return;
  let tasks = [], led = [];
  try { [tasks, led] = await Promise.all([backend.listTasks(), backend.ledger(me.id)]); } catch { return; }
  const medals = medalsOf({ user: me, tasks, ledger: led, garden }), li = levelInfo(me.xp);
  const snap = { level: li.level, medals: medalKeys(medals), tasks: Object.fromEntries(tasks.map((t) => [t.id, t.status])) };
  let seen = null; try { seen = JSON.parse(localStorage.getItem(SEEN_KEY(me.id))); } catch { /* ignore */ }
  try { localStorage.setItem(SEEN_KEY(me.id), JSON.stringify(snap)); } catch { /* ignore */ }
  const name = (id) => users.find((u) => u.id === id)?.name || id, notes = [];
  if (seen) {
    for (const t of tasks) {
      const prev = seen.tasks?.[t.id];
      if (prev === t.status) continue;
      if (t.assigneeId === me.id) {
        if (!prev && t.status === "assigned") notes.push(`Việc mới từ ${name(t.assignerId)}: ${tplName(t)}`);
        else if (t.status === "approved") notes.push(`Được duyệt ${tplName(t)}: +${t.reward.xp} XP, +${t.reward.rc} RC`);
        else if (t.status === "rejected") notes.push(`Bị trả lại: ${tplName(t)}. Xem lý do ở Nhiệm vụ`);
        else if (t.status === "revoked") notes.push(`Thưởng ${tplName(t)} đã bị hủy`);
      } else if (me.canReview && t.status === "submitted") notes.push(`${name(t.assigneeId)} đã nộp ${tplName(t)}, chờ duyệt`);
    }
    if (notes.length) { sfx("notify"); showToast(notes[0] + (notes.length > 1 ? ` (và ${notes.length - 1} thông báo khác)` : ""), false, 4200); }
    if (li.level > (seen.level || 1)) {
      const before = rankOf(seen.level || 1), now = rankOf(li.level), up = now !== before;
      sfx("levelup");
      celebrate({ kicker: up ? "Thăng hạng" : "Lên cấp", title: up ? `Hạng ${now.name}!` : `Cấp ${li.level}!`, art: rankBadge(li.level, 96),
        text: `${me.name} đạt cấp ${li.level} · ${li.title}.` + (up ? ` Huy hiệu đổi sang màu ${now.name}.` : "") + " Danh hiệu chỉ để ghi nhận, không cộng RC." });
    }
    const had = new Set(seen.medals || []), fresh = medals.filter((m) => m.tier && !had.has(`${m.id}:${m.tier}`));
    if (fresh.length) {
      sfx("medal");
      celebrate({ kicker: "Huy chương mới", title: fresh.length > 1 ? `${fresh.length} huy chương mới` : fresh[0].name, action: { label: "Xem tủ huy chương", run: () => { panels.tab.profile = "medals"; panels.open("profile"); } },
        items: fresh.slice(0, 6).map((m) => { const r = document.createElement("div"); r.className = "cel-medal"; const b = document.createElement("b"); b.textContent = `${m.name} · ${MEDAL_TIERS[m.tier]}`; r.append(medalEl(m, 48), b); return r; }),
      });
    }
  }
  // reminders, once per session: deadlines within 3 hours, and an open shift late in the day
  const now = Date.now();
  for (const t of tasks) if (t.assigneeId === me.id && (t.status === "assigned" || t.status === "rejected") && t.due > now && t.due - now < 3 * 3600e3 && !reminded.has(t.id)) {
    reminded.add(t.id); showToast(`Sắp tới hạn (${Math.ceil((t.due - now) / 60e3)} phút): ${tplName(t)}`, false, 4200); break;
  }
  if (me.shift && vnHour(now) >= 18 && !reminded.has("shift")) { reminded.add("shift"); showToast("Nhớ đóng ca trước khi về. Ca chưa đóng sẽ tự đóng lúc 22:00", false, 4200); }
}
async function showDaySummary() {
  let tasks = [], led = [];
  try { [tasks, led] = await Promise.all([backend.listTasks(), backend.ledger(me.id)]); } catch { return; }
  const s = daySummary({ user: me, tasks, ledger: led }, Date.now()), li = rankInfo(me.xp);
  const line = (k, v) => { const r = document.createElement("div"); r.className = "sum-row"; const a = document.createElement("span"); a.textContent = k; const b = document.createElement("b"); b.textContent = v; r.append(a, b); return r; };
  celebrate({ kicker: "Tổng kết ca", title: `Hôm nay của ${me.name}`, party: false, button: "Về nghỉ thôi", art: rankBadge(li.level, 64),
    items: [line("XP nhận hôm nay", `+${s.xp}`), line("RC nhận hôm nay", `${s.rc >= 0 ? "+" : ""}${s.rc}`), line("Việc được duyệt", String(s.approved)), line("Việc đã nộp", String(s.submitted)), line("Việc còn mở", String(s.open)),
      line("Tới cấp kế tiếp", `${Math.max(0, li.next - me.xp)} XP`)] });
}
// Guest = view only: chat uses ready-made phrases, shop and shifts are read-only (rules also refuse on the backend).
const GUEST_LINES = ["Xin chào mọi người!", "Văn phòng đẹp quá!", "Cảm ơn đã đón tiếp.", "Chúc cả nhà làm việc vui!", "Hẹn gặp lại nhé!"];
const isGuestMe = () => !!(me?.guest || STAFF.find((s) => s.id === me?.id)?.guest);
const chat = new Chat(() => renderChat());
function renderChat() {   // last messages of the room the player is in; text goes in via textContent only
  const box = $("chat-log"), list = roomLog(chat.log, roomId, 5).filter((m) => Date.now() - m.t < 10 * 60e3);   // older lines drop out of view
  box.replaceChildren(...list.map((m) => { const d = document.createElement("div"), n = document.createElement("b"); n.textContent = m.name + ": "; d.append(n, document.createTextNode(m.text)); return d; }));
  box.hidden = !list.length;
}
function applyRole() {
  $("chat").hidden = false; renderChat();
  const g = isGuestMe(), sel = $("chat-preset");
  $("chat-input").hidden = g; sel.hidden = !g;
  if (g && !sel.options.length) for (const l of GUEST_LINES) sel.append(new Option(l, l));
  document.body.classList.toggle("guest", g);
}

// ---------------------------------------------------------------- check-in dialog
function openCheckin() {
  const open = !!me.shift;
  $("checkin-msg").textContent = open ? "Bạn đang trong ca. Đóng ca khi xong việc."
    : `Chọn nơi làm việc để vào ca (+${CHECKIN.xp} XP, +${CHECKIN.rc} RC, mỗi ngày một lần).`;
  $("btn-office").hidden = open; $("btn-onsite").hidden = open; $("btn-checkout").hidden = !open;
  if (isGuestMe()) { $("checkin-msg").textContent = "Tài khoản Khách chỉ tham quan, không vào ca."; $("btn-office").hidden = $("btn-onsite").hidden = $("btn-checkout").hidden = true; }
  $("checkin").hidden = false;
}
async function runAction(fn, okMsg) {
  try { await fn(); sfx("ok"); showToast(okMsg); } catch (e) { showToast(e.message || "Có lỗi xảy ra", true); }
  $("checkin").hidden = true; await refresh();
}

// ---------------------------------------------------------------- interactions
// Nearest free point to a clicked target (clamped to the room bounds, pushed out of furniture colliders).
function nearestFree(r, x, y) {
  const [x0, y0, x1, y1] = ROOMS[r].bounds;
  x = Math.max(x0, Math.min(x1, x)); y = Math.max(y0, Math.min(y1, y));
  if (isFree(r, x, y)) return [x, y];
  for (let d = 6; d < 400; d += 6) for (const [dx, dy] of [[0, d], [0, -d], [d, 0], [-d, 0], [d, d], [-d, d], [d, -d], [-d, -d]]) {
    if (isFree(r, x + dx, y + dy)) return [x + dx, y + dy];
  }
  return [x, y];
}
// Move with axis sliding so characters never enter furniture colliders.
function moveBy(c, dx, dy) {
  if (isFree(roomId, c.x + dx, c.y + dy)) { c.x += dx; c.y += dy; return true; }
  if (dx && isFree(roomId, c.x + dx, c.y)) { c.x += dx; return true; }
  if (dy && isFree(roomId, c.x, c.y + dy)) { c.y += dy; return true; }
  return false;
}
// Which way round an obstacle: the nearest row (up or down) where the way ahead is open. 0 = no way round.
function pickDetour(c, sgn) {
  let up = true, down = true;
  for (let k = 6; k <= 260; k += 6) {
    if (up && !isFree(roomId, c.x, c.y - k)) up = false;
    if (down && !isFree(roomId, c.x, c.y + k)) down = false;
    if (up && isFree(roomId, c.x + sgn * 8, c.y - k)) return -1;
    if (down && isFree(roomId, c.x + sgn * 8, c.y + k)) return 1;
    if (!up && !down) break;
  }
  return 0;
}
const emote = (c, e, now = performance.now()) => { c.emote = e; c.emoteUntil = now + 2600; c.say = null; };
// weather / time of day, refreshed once a minute (the HUD room pill shows it outdoors)
let wx = weatherOf(Date.now());
function updateWeather() {
  wx = weatherOf(Date.now());
  const out = roomId === "street" || roomId === "garden", icon = !out ? "" : wx.rain ? " · 🌧" : wx.night >= 1 ? " · 🌙" : wx.night > 0 ? " · 🌇" : " · ☀️";
  $("hud-room").textContent = (ROOM_LABEL[roomId] || "") + icon;
}
function walkTo(c, x, y, onArrive = null) { standUp(c); [c.tx, c.ty] = nearestFree(roomId, x, y); c.onArrive = onArrive; c.stuck = 0; c.detour = 0; }
function doInteract(it) {
  if (it.kind === "door") { if (fadeDir) return; sfx("door"); pending = { id: it.to, spawn: it.toSpawn, ready: preloadRoom(it.to) }; fadeDir = 1; return; }
  if (it.kind === "panel") { if (it.panel === "checkin") return openCheckin(); return panels.open(it.panel); }
  if (it.kind === "plot") return plotAction(it.idx);
  if (it.kind === "fish") return castLine();
  if (it.kind === "sit") {
    if (player.driving) return showToast("Xuống xe trước khi ngồi (bấm V)", true);
    player.sitting = true; player.atDesk = it.id.startsWith("desk-"); player.x = it.stand[0]; player.y = it.stand[1]; player.sortY = it.sortY; player.right = it.dir > 0; player.tx = player.ty = null; player.exit = it.exit || null;
  }
}

// ---------------------------------------------------------------- update
function updateChar(c, dt, now) {
  if (c.sitting || (c === player && fishing)) return;
  if (c.tx !== null) {
    const dx = c.tx - c.x, dy = c.ty - c.y, d = Math.hypot(dx, dy), step = speedOf(c) * dt;
    if (d <= step) { c.x = c.tx; c.y = c.ty; c.tx = c.ty = null; c.walking = false; const cb = c.onArrive; c.onArrive = null; if (cb) cb(); }
    else {
      // Furniture in the way: step round it (up or down, whichever side opens first), then carry on.
      const sgn = Math.sign(dx), ahead = () => isFree(roomId, c.x + sgn * Math.max(step, 2), c.y);
      if (!c.detour && Math.abs(dx) > 6 && !ahead()) c.detour = pickDetour(c, sgn);
      else if (c.detour && ahead()) c.detour = 0;
      const moved = c.detour ? moveBy(c, 0, c.detour * step) : moveBy(c, (dx / d) * step, (dy / d) * step);
      if (c.detour && !moved) c.detour = 0;
      if (Math.abs(dx) > 1) c.right = dx > 0;
      c.walking = moved; c.stuck = moved ? 0 : (c.stuck || 0) + 1;
      if (c.stuck > 20) { c.tx = c.ty = null; c.walking = false; c.detour = 0; const cb = c.onArrive; c.onArrive = null; c.stuck = 0; if (!c.npc && cb && d < 90) cb(); }
    }
  } else c.walking = c.moving;
  c.moving = false;
  if (c.npc) {
    c.wait -= dt;
    if (c.wait <= 0 && c.tx === null) {
      c.wait = 2 + Math.random() * 5;
      if (Math.random() < 0.7) walkTo(c, ...randomFree(roomId));
      else if (Math.random() < 0.4) emote(c, EMOTES[Math.floor(Math.random() * 6)], now);
      else { c.say = NPC_LINES[Math.floor(Math.random() * NPC_LINES.length)]; c.sayUntil = now + 2400; }
    }
  }
  const off = c.driving ? (myVehicle()?.group === "car" ? 215 : 140) : 78, gx = c.x + (c.right ? -off : off), gy = c.y;
  c.petX += (gx - c.petX) * Math.min(1, dt * 4); c.petY += (gy - c.petY) * Math.min(1, dt * 4);
}

// ---------------------------------------------------------------- render
const charH = (c) => charHeight(roomId, c.y);
function nameTag(text, x, y, color, size = 14, level = 0) {
  ctx.font = `bold ${size}px system-ui, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const tw = Math.ceil(ctx.measureText(text).width), chip = level ? 24 : 0, w = tw + 16 + chip, bx = Math.round(x - w / 2);
  ctx.fillStyle = "rgba(18,23,46,.78)"; ctx.beginPath(); ctx.roundRect(bx, y - 22, w, 22, 11); ctx.fill();
  ctx.fillStyle = color; ctx.fillText(text, bx + chip + 8 + tw / 2, y - 10.5);
  if (level) { ctx.font = `bold ${size}px system-ui, sans-serif`; drawRankChip(ctx, bx + 3, y - 1, level); }   // rank colour + level in front of the name
}
function bubble(text, x, y) {
  ctx.font = "15px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const w = Math.ceil(ctx.measureText(text).width) + 24, bx = Math.round(x - w / 2), by = y - 34;
  ctx.fillStyle = "#fff"; ctx.strokeStyle = "#d62839"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(bx, by, w, 30, 12); ctx.moveTo(x - 7, by + 30); ctx.lineTo(x, by + 40); ctx.lineTo(x + 7, by + 30); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#fff"; ctx.fillRect(x - 6, by + 28, 12, 4);
  ctx.fillStyle = "#1b2038"; ctx.fillText(text, x, by + 15);
}
// Vehicle height as a share of the visible character height (the sprites come in mixed pixel sizes).
const VEH_H = { bike: 0.7, scooter: 0.68, moto: 0.72, car: 0.86 }, VEH_LINE_H = { "mercedes-benz": 1.02 };
// Open-top cars (art V7): two layers per car in a 576x256 cell drawn at half the character scale (character cell = 224 car px).
// gy = ground line, top = highest pixel, seat = where the hips of the seated driver go; the driver is drawn between the layers.
const CARS = { toyota: { gy: 242, top: 42, seat: [292, 170] }, mercedes: { gy: 242, top: 42, seat: [292, 170] }, porsche: { gy: 210, top: 49, seat: [300, 150] } };
const carOf = (v) => (v.group === "car" ? CARS[v.art.replace(/_\d+$/, "")] : null);
const DRV = 0.8;   // a car is drawn this much smaller than the character scale would make it
const vehScale = (v, im, cellH) => (carOf(v) ? (DRV * cellH) / 224 : ((VEH_LINE_H[v.line] || VEH_H[v.group] || 0.7) * cellH * VISIBLE) / im.naturalHeight);
// Saddle of a two-wheeler in its art (which faces left): [height above the ground, distance from the front], as shares of the sprite.
const SADDLE = { bike: [0.52, 0.72], scooter: [0.5, 0.66], moto: [0.66, 0.6] }, HIPS = 0.17;   // HIPS = hip line of the character cell above its feet
function drawVehicle(v, x, y, right, sc, driver) {
  const car = carOf(v);
  if (car) {
    const back = getImg(`vehicles/${v.art}_back.png`), front = getImg(`vehicles/${v.art}_front.png`); if (!back || !front) return null;
    ctx.save(); ctx.translate(x, y); if (right) ctx.scale(-1, 1); ctx.scale(sc, sc); ctx.translate(-288, -car.gy);
    ctx.drawImage(back, 0, 0);
    const f = driver && actorFrame(driver.actor, driver.look, SIT_SIDE);
    if (f) { ctx.save(); ctx.translate(car.seat[0], car.seat[1]); ctx.scale(0.5, 0.5); ctx.drawImage(f, -SIT_SEAT.x, -SIT_SEAT.y); ctx.restore(); }
    ctx.drawImage(front, 0, 0); ctx.restore();
    return null;
  }
  const im = getImg(`vehicles/${v.art}.png`); if (!im) return null;
  const w = im.naturalWidth * sc, h = im.naturalHeight * sc;
  ctx.save(); ctx.translate(x, y); if (right) ctx.scale(-1, 1); ctx.drawImage(im, -w / 2, -h, w, h); ctx.restore();
  return { w, h };
}
// Draw only the upper `frac` of the actor (the rest is hidden behind a seat, desk or car body).
function drawActorPart(c, x, feetY, hh, frac, now) {
  ctx.save(); ctx.beginPath(); ctx.rect(x - 300, feetY - hh - 40, 600, hh * frac + 40); ctx.clip();
  drawActor(ctx, c.actor, c.look, x, feetY, hh, c.right, false, now + c.t0); ctx.restore();
}
function drawChar(c, now) {
  const h = charH(c), x = Math.round(c.x), y = Math.round(c.y), v = c.driving ? myVehicle() : null;
  let top = y - h * VISIBLE;
  if (v) {
    const vi = getImg(`vehicles/${v.art}.png`), sc = vi ? vehScale(v, vi, h) : 1;
    if (vi) {
      const cm = carOf(v), vw = vi.naturalWidth * sc, vh = cm ? (cm.gy + 10) * sc : vi.naturalHeight * sc, car = v.group === "car";
      ctx.fillStyle = "rgba(0,0,0,.22)"; ctx.beginPath(); ctx.ellipse(x, y, vw * 0.45, 7, 0, 0, Math.PI * 2); ctx.fill();
      // Two-wheelers: the whole rider is drawn with the hips on the saddle and the bike is drawn over them, so the legs
      // sit behind the body work instead of being cut off. Cars (open-top, art V7): the seated driver goes between the
      // car's back and front layers.
      const [sy, sx] = SADDLE[v.group] || SADDLE.scooter, dir = c.right ? 1 : -1, feet = y - vh * sy + h * HIPS, rx = x + dir * vw * (0.5 - sx);
      if (!car) drawActor(ctx, c.actor, c.look, rx, feet, h, c.right, false, now + c.t0);
      drawVehicle(v, x, y, c.right, sc, { actor: c.actor, look: c.look });
      if (!car) drawActorPart(c, rx, feet, h, 1 - HIPS - 0.02, now);   // upper body again, in front of the tank and tail
      top = (car ? y - vh : Math.min(y - vh, feet - h * VISIBLE)) - 2;
    }
  } else if (c.sitting && c.atDesk) {
    // seated at a desk, seen from behind (art V5 pose 5); the chair back is a separate object drawn in front
    drawActor(ctx, c.actor, c.look, x, y, h, false, false, now + c.t0, true);
    if (!c.say || now >= c.sayUntil) return;   // the desk name plate already names them
    top = y - h * VISIBLE;
  } else if (c.sitting) {
    // sofa / bench / cafe chair: seated sideways (art V7 pose 6), drawn whole in front of the furniture
    drawActor(ctx, c.actor, c.look, x, y, h, c.right, false, now + c.t0, false, true);
    top = y - h * VISIBLE;
  } else {
    ctx.fillStyle = "rgba(0,0,0,.2)"; ctx.beginPath(); ctx.ellipse(x, y, h * 0.2, h * 0.05, 0, 0, Math.PI * 2); ctx.fill();
    drawActor(ctx, c.actor, c.look, x, y, h, c.right, c.walking, now + c.t0);
  }
  nameTag(c.name, x, top - 4, c.npc ? "#fff" : "#ffcf5a", 14, levelInfo(c.xp || 0).level);
  if (c.say && now < c.sayUntil) bubble(c.say, x, top - 30);
  else drawEmote(ctx, c, x, top - 6, now);
}
const PET_WALK = [0, 1, 0, 2];   // art V3: frame 0 = stand, 1 and 2 = walk poses
function drawPetOf(c, now) {
  const p = PETS.find((q) => q.id === c.pet); if (!p) return;
  const k = c.walking ? PET_WALK[Math.floor(now / 140) % 4] : 0;
  const img = getImg(`pets/${p.art}_${k}.png`), ref = getImg(`pets/${p.art}_0.png`); if (!img || !ref) return;
  const sc = (p.h * charH(c) / 160) / ref.naturalHeight, ph = img.naturalHeight * sc, pw = img.naturalWidth * sc;   // size from the catalogue height, same scale for all frames
  const x = Math.round(c.petX), y = Math.round(c.petY);
  ctx.fillStyle = "rgba(0,0,0,.2)"; ctx.beginPath(); ctx.ellipse(x, y, ref.naturalWidth * sc * 0.35, 6, 0, 0, Math.PI * 2); ctx.fill();
  // art faces left unless facesRight
  ctx.save(); ctx.translate(x, y); if (c.right !== p.facesRight) ctx.scale(-1, 1);
  ctx.drawImage(img, -pw / 2, -ph, pw, ph); ctx.restore();
}
function drawObject(o) {
  const img = o.hue ? getTinted(o.key + ".png", o.hue) : getImg(o.key + ".png");
  if (!img) return;
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, r = Math.min(o.w / iw, o.h / ih), w = iw * r, h = ih * r;
  if (o.ground) {   // contact shadow so floor objects read as standing on the floor
    ctx.fillStyle = "rgba(0,0,0,.2)"; ctx.beginPath(); ctx.ellipse(o.x, o.y - 2, w * 0.46, Math.min(9, 3 + w * 0.035), 0, 0, Math.PI * 2); ctx.fill();
  }
  if (o.flip) { ctx.save(); ctx.translate(o.x, 0); ctx.scale(-1, 1); ctx.drawImage(img, -w / 2, o.y - h, w, h); ctx.restore(); }
  else ctx.drawImage(img, o.x - w / 2, o.y - h, w, h);
  if (o.key === "hq/screen") drawScreen(o.x - w / 2, o.y - h, w / iw, performance.now());
}
// Featured-project slideshow inside the screen's display (art hq/screen.png: display at x 12..218, y 29..136 of 231x240).
const SLIDE_MS = 6000;
function drawScreen(left, top, k, now) {
  const x = left + 12 * k, y = top + 29 * k, w = 206 * k, h = 107 * k;
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.fillStyle = "#0d1430"; ctx.fillRect(x, y, w, h);
  if (!showcase.length) {
    ctx.fillStyle = "#d62839"; ctx.fillRect(x, y, w, 4);
    ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = "bold 13px system-ui, sans-serif"; ctx.fillText("T-RED MEDIA", x + w / 2, y + h / 2 - 10);
    ctx.font = "10px system-ui, sans-serif"; ctx.fillStyle = "#9aa5cf"; ctx.fillText("Dự án nổi bật", x + w / 2, y + h / 2 + 8);
    ctx.restore(); return;
  }
  const n = showcase.length, i = Math.floor(now / SLIDE_MS) % n, t = (now % SLIDE_MS) / SLIDE_MS;
  const slide = (p, alpha) => {
    ctx.globalAlpha = alpha; const im = showImgs.get(p.id);
    if (im?.complete && im.naturalWidth) {   // cover-fit with a slow zoom
      const z = 1.04 + t * 0.06, s = Math.max(w / im.naturalWidth, h / im.naturalHeight) * z, iw = im.naturalWidth * s, ih = im.naturalHeight * s;
      ctx.drawImage(im, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
    } else { const g = ctx.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, "#d62839"); g.addColorStop(1, "#2b3a8c"); ctx.fillStyle = g; ctx.fillRect(x, y, w, h); }
    ctx.fillStyle = "rgba(8,10,24,.72)"; ctx.fillRect(x, y + h - 28, w, 28);
    ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.font = "bold 11px system-ui, sans-serif";
    ctx.fillText(p.title.length > 30 ? p.title.slice(0, 29) + "…" : p.title, x + 6, y + h - 19);
    ctx.fillStyle = "#ffcf5a"; ctx.font = "9px system-ui, sans-serif"; ctx.fillText([p.client, p.when].filter(Boolean).join(" · ").slice(0, 40), x + 6, y + h - 7);
  };
  slide(showcase[i], 1);
  if (n > 1 && t > 0.9) slide(showcase[(i + 1) % n], (t - 0.9) / 0.1);   // crossfade into the next one
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#d62839"; ctx.font = "bold 8px system-ui, sans-serif"; ctx.textAlign = "right"; ctx.textBaseline = "top"; ctx.fillText(`● NỔI BẬT ${i + 1}/${n}`, x + w - 4, y + 4);
  ctx.restore();
}

let hover = null;
const deskItems = (R) => (R.desks || []).flatMap((d) => {
  const u = users.find((q) => q.id === d.uid); if (!u) return [];
  return deskObjects(u.equipped.home || {}, d.cx, d.by, DESK_SCALE).map((o) => ({ y: o.z, draw: () => drawObject(o) }));
});
// Name plates sit on the desk front and are drawn after everything else so nothing covers them.
function drawDeskPlates(R) { for (const d of R.desks || []) nameTag(d.name, d.cx, d.by + (d.front ? 64 : 78), d.uid === me.id ? "#ffcf5a" : "#fff", 12); }
// Draw map columns [a, b) at dx; mirrored when `flip` (the strip then starts with column b).
function drawStrip(map, a, b, dx, flip) {
  const w = b - a, m = map.naturalWidth / W, mh = map.naturalHeight;   // map files are 2x the logical canvas
  if (!flip) { ctx.drawImage(map, a * m, 0, w * m, mh, dx, 0, w, H); return; }
  ctx.save(); ctx.translate(dx + w, 0); ctx.scale(-1, 1); ctx.drawImage(map, a * m, 0, w * m, mh, 0, 0, w, H); ctx.restore();
}
function drawOfficeBg(map) {
  const R = room(), bays = R.bays || 1, end = BAY_SRC + BAY, mid = BAY_SRC + BAY / 2;
  drawStrip(map, 0, OFFICE_SPLIT, 0, false);                                                          // lobby
  // Window bays alternate mirrored / normal so every joint shows the same map column on both sides (no seam in the
  // floor and ceiling lines). With an odd count the last bay is two mirrored halves so it still ends on the wall column.
  for (let k = 0; k < bays; k++) {
    const dx = OFFICE_SPLIT + k * BAY;
    if (k === bays - 1 && bays % 2) { drawStrip(map, mid, end, dx, true); drawStrip(map, mid, end, dx + BAY / 2, false); }
    else drawStrip(map, BAY_SRC, end, dx, k % 2 === 0);
  }
  drawStrip(map, OFFICE_SPLIT, W, OFFICE_SPLIT + R.ext, false);                                       // right end wall
}
function render(now) {
  const R = room(), map = getImg(`maps/${roomId}.webp`), mapR = R.mapRight && getImg(`maps/${R.mapRight}.webp`);
  const ww = worldW();
  ctx.setTransform(SC, 0, 0, SC, 0, 0);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
  camX += (Math.max(0, Math.min(ww - VW, player.x - VW / 2)) - camX) * 0.15;
  if (ww <= VW) camX = 0;
  ctx.save(); ctx.translate(-Math.round(camX), 0);
  if (map && roomId === "office") drawOfficeBg(map);
  else if (map && R.mapRight) { ctx.drawImage(map, 0, 0, W, H); if (mapR) ctx.drawImage(mapR, W, 0, W, H); }   // 2-screen street: left half + its own right half (art V7)
  else if (map) ctx.drawImage(map, 0, 0, W, H); else { ctx.fillStyle = "#223"; ctx.fillRect(0, 0, W, H); }
  if (season) drawEventBack(ctx, season, roomId, ww, now);

  const items = R.objects.map((o) => ({ y: o.z ?? o.y, draw: () => drawObject(o) }));
  if (roomId === "office") items.push(...deskItems(R));
  for (const h of R.hotspots) if (h.art != null) {
    const im = getImg(`doors/d${h.art}.png`);
    if (im) { const sc = h.artH / im.naturalHeight, w = im.naturalWidth * sc; items.push({ y: h.at[1] - 1, draw: () => ctx.drawImage(im, h.at[0] - w / 2, h.at[1] - h.artH, w, h.artH) }); }
  }
  if (roomId === "garden") for (const h of R.hotspots) if (h.kind === "plot") { const st = plotSt(h.idx); h.label = plotLabel(st); items.push({ y: h.at[1] - 6, draw: () => drawPlot(ctx, h.at[0], h.at[1], st, now, h === hover) }); }
  if (roomId === "house") homeObjects(me.equipped.home).forEach((o) => items.push({ y: o.z, draw: () => drawObject(o) }));
  if (parked && parked.room === roomId && myVehicle()) {
    const v = myVehicle(); items.push({ y: parked.y, draw: () => { const vi = getImg(`vehicles/${v.art}.png`); if (!vi) return; const sc = vehScale(v, vi, charH({ y: parked.y })); ctx.fillStyle = "rgba(0,0,0,.22)"; ctx.beginPath(); ctx.ellipse(parked.x, parked.y, vi.naturalWidth * sc * 0.45, 6, 0, 0, Math.PI * 2); ctx.fill(); drawVehicle(v, parked.x, parked.y, parked.right, sc); } });
  }
  for (const c of [...(npcs[roomId] || []), player]) {
    items.push({ y: c.sitting && c.sortY ? c.sortY : c.y, draw: () => drawChar(c, now) });
    if (c.pet) items.push({ y: c.petY, draw: () => drawPetOf(c, now) });
  }
  items.sort((a, b) => a.y - b.y).forEach((i) => i.draw());

  drawDeskPlates(R);
  if (roomId === "garden") {
    const folks = [...(npcs[roomId] || []), player];
    for (const h of R.hotspots) if (h.kind === "plot" && !folks.some((c) => Math.abs(c.x - h.at[0]) < 55 && c.y > h.at[1] - 20 && c.y < h.at[1] + 90)) drawPlotBadge(ctx, h.at[0], h.at[1], plotSt(h.idx), now);
    if (fishing) drawFishing(ctx, fishing, player.x + 16, player.y - charH(player) * 0.3, POND_FLOAT[0], POND_FLOAT[1], now);
  }
  // portal markers + hover label. The pill sits right above the door art and is itself clickable (h._lbl).
  ctx.font = "bold 15px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const drawn = [];
  for (const h of R.hotspots) {
    h._lbl = null;
    if (h.kind !== "door" && h.labelY == null && h !== hover) continue;
    const cx = h.art != null ? h.at[0] : (h.hit[0] + h.hit[2]) / 2;
    if (cx < camX - 150 || cx > camX + VW + 150) continue;
    const cy = h.labelY != null ? h.labelY : h.art != null ? h.at[1] - h.artH - 16 : Math.min(h.stand[1] - 150, (h.hit[1] + h.hit[3]) / 2);
    const tw = ctx.measureText(h.label).width + 18, bob = Math.sin(now / 300) * 3, ly = Math.max(60, cy) + bob;
    const lx = Math.max(camX + tw / 2 + 4, Math.min(camX + VW - tw / 2 - 4, cx));
    if (h !== hover && drawn.some((d) => lx - tw / 2 < d[2] + 4 && lx + tw / 2 > d[0] - 4 && Math.abs(ly - d[4]) < 30)) continue;   // two door labels never overlap
    drawn.push([lx - tw / 2, 0, lx + tw / 2, 0, ly]);
    ctx.fillStyle = h === hover ? "rgba(214,40,57,.95)" : "rgba(18,23,46,.8)"; ctx.beginPath(); ctx.roundRect(lx - tw / 2, ly - 14, tw, 28, 8); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.fillText(h.label, lx, ly);
    h._lbl = [lx - tw / 2, ly - 14, lx + tw / 2, ly + 14];
  }
  if (prefs.hints && !fadeDir) drawHints(R, now);
  ctx.restore();
  if (season) drawEventFront(ctx, season, roomId, VW, now);
  drawAmbient(ctx, roomId, VW, H, Math.round(camX), (R.lamps ||= [...R.objects.filter((o) => o.key === "garden/lamp").map((o) => [o.x, o.y - o.h * 0.88]), ...R.objects.filter((o) => o.key.startsWith("city/")).map((o) => [o.x, o.y - o.h * 0.3, 85, 0.32])]), wx, now);
  if (fade > 0) { ctx.fillStyle = `rgba(0,0,0,${fade})`; ctx.fillRect(0, 0, VW, H); }
}
const vehicleArt = (id) => VEHICLES.find((v) => v.id === id);
// Pulsing dots on everything that can be tapped (seats, desks, panels, the pond) so touch players see what is interactive.
function drawHints(R, now) {
  const k = (Math.sin(now / 380) + 1) / 2;
  for (const h of R.hotspots) {
    if (h === hover || h.kind === "door" || h.kind === "plot" || h.labelY != null) continue;
    if (h.kind === "sit" && h.id.startsWith("desk-") && h.id !== "desk-" + me.id) continue;   // only my own desk
    // screens: dot on the corner so it never covers the slide
    const x = h.panel === "showcase" ? h.hit[2] - 6 : (h.hit[0] + h.hit[2]) / 2, y = h.panel === "showcase" ? h.hit[1] + 6 : h.hit[1] + (h.hit[3] - h.hit[1]) * 0.42;
    if (x < camX - 20 || x > camX + VW + 20) continue;
    if (Math.hypot(player.x - x, player.y - y) < 60) continue;
    ctx.fillStyle = `rgba(255,207,90,${0.45 * (1 - k)})`; ctx.beginPath(); ctx.arc(x, y, 10 + k * 16, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffcf5a"; ctx.strokeStyle = "rgba(18,23,46,.85)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
}

// ---------------------------------------------------------------- loop
const modalOpen = () => !$("checkin").hidden || !$("panels").hidden || !$("catch").hidden || !$("welcome").hidden;
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  updateKeys(dt);
  for (const c of [...(npcs[roomId] || []), player]) updateChar(c, dt, now);
  if (fadeDir) {
    if (!(fadeDir > 0 && fade >= 1 && !pending.loaded)) fade += fadeDir * dt * 4;
    if (fadeDir > 0 && fade >= 1 && !pending.loaded) pending.ready.then(() => { pending.loaded = true; });   // stay black until the next room is downloaded
    if (fadeDir > 0 && fade >= 1 && pending.loaded) {
      fade = 1; fadeDir = -1; roomId = pending.id;
      const sp = pending.id === "office" && pending.spawn[0] >= OFFICE_SPLIT ? [pending.spawn[0] + ROOMS.office.ext, pending.spawn[1]] : pending.spawn;   // spawn on the lobby side of the studio door
      player.x = sp[0]; player.y = sp[1]; camX = Math.max(0, Math.min((ROOMS[pending.id].worldW || W) - VW, player.x - VW / 2)); player.tx = player.ty = null; player.walking = false; player.sitting = false; player.petX = player.x + 60; player.petY = player.y;
      if (player.driving && !DRIVE_ROOMS.has(roomId)) { player.driving = false; parked = null; showToast("Đã gửi xe ngoài cửa"); }
      armed = false; hover = null; fishing = null; $("chat").hidden = false; renderChat(); chat.poll(roomId); updateWeather(); if (me) setTourFlag(me.id, "room", roomId);
    } else if (fadeDir < 0 && fade <= 0) { fade = 0; fadeDir = 0; pending = null; }
  }
  if (!fadeDir && !modalOpen() && !player.sitting) {   // walking up to a door takes you through it
    let best = null, bd = 1e9;
    for (const d of autoDoors(roomId)) { const dd = Math.hypot(player.x - d.stand[0], player.y - d.stand[1]); if (dd < bd) { bd = dd; best = d; } }
    if (!armed) { if (bd > 130) armed = true; } else if (best && bd < 40 && (player.walking || player.moving)) doInteract(best);
  }
  if (fishing && tickFishing(fishing, now) === "missed") stopFishing("Cá chạy mất rồi. Thả câu lại nhé", true);
  const near = !fadeDir && !modalOpen() && !fishing ? nearIt() : null, hintEl = $("hint");
  const txt = fishing ? (fishing.phase === "bite" ? (COARSE.matches ? "Kéo! Chạm màn hình" : "Kéo! Bấm E hoặc nhấp chuột") : "Chờ phao chìm rồi chạm để kéo…") : player.sitting && !fadeDir && !modalOpen() ? "Đứng dậy" : near ? near.label : "";
  if (hintEl.textContent !== txt) { hintEl.textContent = txt; hintEl.hidden = !txt; }
  hintEl.classList.toggle("fishing", !!fishing);
  $("toast").classList.toggle("over-panel", modalOpen());   // a toast never covers a dialog title   // keep the hint off the pond while fishing
  render(now);
  requestAnimationFrame(frame);
}
function preloadRoom(id) { return Promise.all([loadImg(`maps/${id}.webp`), ROOMS[id].mapRight ? loadImg(`maps/${ROOMS[id].mapRight}.webp`) : null, ...ROOMS[id].objects.map((o) => loadImg(o.key + ".png")), ...(id === "house" ? homeObjects(me.equipped.home).map((o) => loadImg(o.key + ".png")) : []),
    ...ROOMS[id].hotspots.filter((h) => h.art != null).map((h) => loadImg(`doors/d${h.art}.png`)),
    ...(id === "office" ? users.flatMap((u) => deskObjects(u.equipped.home || {}, 0, FLOOR.office + 8, DESK_SCALE).map((o) => loadImg(o.key + ".png"))) : [])]); }

// ---------------------------------------------------------------- input
const keys = new Set();
function updateKeys(dt) {
  if (modalOpen() || fadeDir || document.activeElement === $("chat-input")) return;
  let dx = 0, dy = 0;
  if (keys.has("ArrowLeft") || keys.has("a")) dx -= 1;
  if (keys.has("ArrowRight") || keys.has("d")) dx += 1;
  if (keys.has("ArrowUp") || keys.has("w")) dy -= 1;
  if (keys.has("ArrowDown") || keys.has("s")) dy += 1;
  if (!dx && !dy) return;
  if (fishing) stopFishing("Đã thu cần");
  standUp(player); player.tx = player.ty = null; player.onArrive = null;
  const n = Math.hypot(dx, dy), step = speedOf(player) * dt;
  moveBy(player, (dx / n) * step, (dy / n) * step);
  if (dx) player.right = dx > 0;
  player.moving = true;
}
const showSeason = () => season && setTimeout(() => showToast(`Sự kiện: ${season.name}. Phố và văn phòng được trang trí`, false, 3600), 900);
const closeWelcome = () => { $("welcome").hidden = true; try { localStorage.setItem("tred-world-welcomed", "1"); } catch { /* ignore */ } showSeason(); };
addEventListener("keydown", (e) => {
  if (!$("welcome").hidden) { if (e.key === "Enter" || e.key === "Escape") { e.preventDefault(); closeWelcome(); } return; }
  if (e.key === "Escape" && e.target instanceof HTMLElement && e.target.matches("select, input, textarea")) { e.target.blur(); panels.close(); $("checkin").hidden = true; $("catch").hidden = true; return; }
  if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(k)) e.preventDefault();
  if (k === "Escape") { panels.close(); $("checkin").hidden = true; $("catch").hidden = true; if (fishing) stopFishing("Đã thu cần"); }
  if (k === "v" && !e.repeat && !modalOpen()) toggleDrive();
  keys.add(k);
  if ((k === "e" || k === "Enter" || k === " ") && !modalOpen() && fishing) { e.preventDefault(); if (!e.repeat) pullLine(); return; }
  if ((k === "e" || k === "Enter") && !modalOpen()) { const it = nearIt(); if (it) doInteract(it); }
});
addEventListener("keyup", (e) => keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key));
addEventListener("blur", () => keys.clear());

function nearIt() { return room().hotspots.find((h) => { const a = h.approach || h.stand; return Math.hypot(player.x - a[0], player.y - a[1]) < 70; }) || null; }
function toLogical(ev) { const r = canvas.getBoundingClientRect(); return { x: ((ev.clientX - r.left) / r.width) * VW + camX, y: ((ev.clientY - r.top) / r.height) * H }; }
const inHit = (h, p) => p.x >= h.hit[0] && p.x <= h.hit[2] && p.y >= h.hit[1] && p.y <= h.hit[3];
const inLbl = (h, p) => h._lbl && p.x >= h._lbl[0] && p.x <= h._lbl[2] && p.y >= h._lbl[1] && p.y <= h._lbl[3];
const itemAt = (p) => room().hotspots.find((h) => inLbl(h, p)) || room().hotspots.find((h) => inHit(h, p)) || null;
canvas.addEventListener("pointermove", (e) => { hover = itemAt(toLogical(e)); });
canvas.addEventListener("pointerleave", () => { hover = null; });
canvas.addEventListener("pointerdown", (e) => {
  if (modalOpen() || fadeDir) return;
  if (fishing) return pullLine();
  const p = toLogical(e), it = itemAt(p);
  if (it) { const a = it.approach || it.stand; walkTo(player, a[0], a[1], () => doInteract(it)); } else walkTo(player, p.x, p.y);
});

// ---------------------------------------------------------------- boot
// Online build (sign-in + server) unless the page is opened with ?local=1 for the offline localStorage prototype.
const ONLINE = !!SUPABASE_URL && !new URLSearchParams(location.search).has("local");
function previewActor(cv, look, actorId) {
  const g = cv.getContext("2d"); const f = actorFrame(actorId, look, 0);
  g.clearRect(0, 0, cv.width, cv.height); if (f) g.drawImage(f, 0, 0, cv.width, cv.height);
}
// Director: toast when account requests are waiting (approve in Settings).
async function checkPending() {
  if (!me?.testFunds || typeof backend.accounts !== "function") return;
  try { const n = (await backend.accounts()).pending.length; if (n) showToast(`Có ${n} tài khoản chờ duyệt (Cài đặt)`); } catch { /* not director / offline */ }
}
async function boot() {
  try {
    await Promise.all([loadRooms(), initActors()]);
    let remoteUid = null;
    if (ONLINE) {   // sign in, wait for the director's approval and create the character before the world loads
      $("loading").hidden = true;
      ({ backend, uid: remoteUid } = await runGate($("gate"), { preview: previewActor }));
      $("loading").hidden = false;
    } else backend = createBackend({});
    users = await backend.listUsers();
    let id = null; try { id = localStorage.getItem(ME_KEY); } catch { /* ignore */ }
    me = remoteUid ? users.find((u) => u.id === remoteUid) : users.find((u) => u.id === id) || users.find((u) => u.id === "thinh") || users[0];
    if (!me) throw new Error("Không tìm thấy nhân vật của bạn trên máy chủ");
    panels = new Panels($("panels"), {
      backend, me: () => me, refresh, toast: showToast,
      preview: previewActor, logout: () => { signOut(); location.reload(); },
      openCheckin: () => { panels.close(); openCheckin(); },
      actorOf: () => actorOf(me), frame: (id, look, k) => actorFrame(id, look, k), refreshNews: () => notifyNews(),
      currentRoom: () => roomId, travel, switchAccount, prefs, setPref, garden: () => garden, sfx,
      reset: () => { if (confirm("Xoá toàn bộ dữ liệu local và chơi lại?")) { backend.reset?.(); try { localStorage.removeItem(ME_KEY); localStorage.removeItem("tred-world-welcomed"); } catch { /* ignore */ } location.reload(); } },
    });
    if (ONLINE && typeof backend.chatList === "function") { chat.useRemote(backend); chat.poll(roomId); }
    await Promise.all([loadChars(), loadGarden(), loadShowcase()]); updateHud();
    taskBadge();
    await Promise.all([loadImg("maps/office.webp"), ...ROOMS.office.objects.map((o) => loadImg(o.key + ".png"))]);
  } catch (err) {
    $("error").textContent = "Không tải được game: " + err.message; $("error").hidden = false; console.error(err); return;
  }
  for (const [btn, name] of [["btn-tasks", "tasks"], ["btn-shop", "shop"], ["btn-wardrobe", "wardrobe"], ["btn-profile", "profile"], ["btn-map", "map"], ["btn-settings", "settings"], ["hud-me", "profile"], ["hud-wallet", "wallet"]]) {
    $(btn).addEventListener("click", () => { sfx("click"); panels.open(name); });
    $(btn).addEventListener("keydown", (e) => { if (e.key === "Enter" && e.currentTarget.tagName !== "BUTTON") panels.open(name); });
  }
  addEventListener("pointerdown", unlockAudio, { once: true }); addEventListener("keydown", unlockAudio, { once: true });
  $("btn-checkin").addEventListener("click", openCheckin);
  $("btn-drive").addEventListener("click", toggleDrive);
  $("btn-office").addEventListener("click", () => runAction(() => backend.checkIn(me.id, "office"), `Vào ca At Office: +${CHECKIN.xp} XP`));
  $("btn-onsite").addEventListener("click", () => runAction(() => backend.checkIn(me.id, "onsite"), `Vào ca Onsite: +${CHECKIN.xp} XP`));
  $("btn-checkout").addEventListener("click", async () => { await runAction(() => backend.checkOut(me.id), "Đã đóng ca"); if (!me.shift) showDaySummary(); });
  $("btn-cancel").addEventListener("click", () => { $("checkin").hidden = true; });
  $("btn-fish-again").addEventListener("click", () => { $("catch").hidden = true; castLine(); });
  $("btn-fish-done").addEventListener("click", () => { $("catch").hidden = true; });
  $("panels").addEventListener("click", (e) => { if (e.target === $("panels")) panels.close(); });
  window.addEventListener("keydown", (e) => {
    if (e.target.matches?.("input, textarea, select") || !$("welcome").hidden) return;
    if (e.key === "Escape") { panels.close(); $("checkin").hidden = true; }
    else if (e.key.toLowerCase() === "m") (panels.current === "map" ? panels.close() : panels.open("map"));
  });
  let welcomed = false; try { welcomed = !!localStorage.getItem("tred-world-welcomed"); } catch { /* ignore */ }
  if (!welcomed) { $("welcome").hidden = false; $("btn-welcome").addEventListener("click", closeWelcome); $("btn-welcome").focus(); }
  for (const id of ["checkin", "catch"]) $(id).addEventListener("pointerdown", (e) => { if (e.target === $(id)) $(id).hidden = true; });
  $("hint").addEventListener("click", () => { if (fishing) pullLine(); else if (player.sitting) standUp(player); else { const it = nearIt(); if (it) doInteract(it); } });
  $("chat").addEventListener("submit", (e) => {
    e.preventDefault(); const raw = isGuestMe() ? $("chat-preset").value : $("chat-input").value, v = cleanText(raw);
    if (v && me && chat.send(roomId, me, v)) { player.say = v.length > 40 ? v.slice(0, 40) + "…" : v; player.sayUntil = performance.now() + 4000; }
    $("chat-input").value = ""; $("chat-input").blur();
  });
  $("btn-emote").addEventListener("click", () => { $("emotes").hidden = !$("emotes").hidden; });
  $("emotes").append(...EMOTES.map((e) => { const b = document.createElement("button"); b.type = "button"; b.textContent = e; b.setAttribute("aria-label", "Biểu cảm " + e);
    b.addEventListener("click", () => { emote(player, e); $("emotes").hidden = true; sfx("click"); }); return b; }));
  setInterval(updateWeather, 60e3); setInterval(renderChat, 30e3); setInterval(() => { if (!document.hidden) chat.poll(roomId); }, 4000);
  $("loading").hidden = true;
  applyRole(); await notifyChanges(); setInterval(notifyChanges, 60e3);
  checkPending(); setInterval(checkPending, 120e3);
  if (welcomed) showSeason();
  setTourFlag(me.id, "room", roomId);   // first visit: after the welcome card, not on top of it
  requestAnimationFrame(frame);
  window.__game = { travel, refresh, interact: (id) => doInteract(room().hotspots.find((h) => h.id === id)), get player() { return player; }, get me() { return me; }, get roomId() { return roomId; }, backend, panels, ROOMS }; // debug hook for tests
}
boot();
