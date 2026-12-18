import { W, H, BOUNDS, PLAYER_H, ROOMS, loadRooms, homeObjects } from "./world.js";
import { initActors, ensureActor, drawActor, actorFrame, ACTOR_OF, CELL } from "./actors.js";
import { getImg, getTinted, loadImg } from "./art.js";
import { levelInfo } from "./progress.js";
import { createBackend } from "./backend.js";
import { STAFF, CHECKIN, PETS } from "./catalog.js";
import { Panels } from "./ui.js";

const ME_KEY = "tred-world-me";
const WALK_SPEED = 210;   // logical px / second

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
canvas.width = W; canvas.height = H;
const $ = (id) => document.getElementById(id);

let backend, panels, me = null, users = [];

// ---------------------------------------------------------------- entities
const actorOf = (u) => ACTOR_OF[u.id] || "thinh";
function makeChar(user, x, y, npc) {
  return { id: user.id, name: user.name, actor: actorOf(user), look: user.appearance, pet: user.equipped.pet, x, y, tx: null, ty: null, right: false, walking: false, moving: false, sitting: false,
    npc, say: null, sayUntil: 0, wait: 1 + Math.random() * 3, onArrive: null, petX: x + 60, petY: y, t0: Math.random() * 1000 };
}
let player = null, npcs = {};
const NPC_LINES = ["Chào nha!", "Sắp có show rồi.", "Cà phê không?", "Hôm nay nắng đẹp ghê.", "Nhớ check-in nhé!"];
const NPC_ROOMS = ["office", "office", "street", "cafe", "studio", "garden", "street", "office", "cafe"];

let roomId = "office";
const room = () => ROOMS[roomId];
let fade = 0, fadeDir = 0, pending = null;
let toast = null, toastUntil = 0, toastBad = false;
const showToast = (msg, bad = false, ms = 2800) => { toast = msg; toastBad = bad; toastUntil = performance.now() + ms; };

async function loadChars() {
  const base = player;
  player = makeChar(me, base ? base.x : ROOMS.office.spawn[0], base ? base.y : ROOMS.office.spawn[1], false);
  if (base) { Object.assign(player, { right: base.right }); }
  const others = users.filter((u) => u.id !== me.id);
  npcs = Object.fromEntries(Object.keys(ROOMS).map((k) => [k, []]));
  others.forEach((u, i) => {
    const r = NPC_ROOMS[i % NPC_ROOMS.length];
    npcs[r].push(makeChar(u, 300 + ((i * 211) % 700), BOUNDS.y0 + 40 + ((i * 47) % 140), true));
  });
  await Promise.all([player, ...Object.values(npcs).flat()].map((c) => ensureActor(c.actor, c.look)));
}

async function refresh() {
  users = await backend.listUsers();
  me = users.find((u) => u.id === me.id) || me;
  if (player) { player.look = me.appearance; player.pet = me.equipped.pet; player.name = me.name; await ensureActor(player.actor, player.look); }
  updateHud();
  const home = homeObjects(me.equipped.home);
  home.forEach((o) => loadImg(o.key + ".png"));
}
async function switchAccount(id) {
  try { localStorage.setItem(ME_KEY, id); } catch { /* ignore */ }
  users = await backend.listUsers();
  me = users.find((u) => u.id === id) || users[0];
  await loadChars(); updateHud();
  panels.close(); $("checkin").hidden = true;
  showToast(`Đang chơi với tài khoản ${me.name}`);
}

function updateHud() {
  const li = levelInfo(me.xp);
  $("hud-level").textContent = `${me.name} · Cấp ${li.level} · ${li.title}`;
  $("hud-xp").textContent = `${me.xp} / ${li.next} XP`;
  $("hud-rc").textContent = `${me.rc} RC`;
  $("hud-bar").style.width = `${Math.round(((me.xp - li.floor) / (li.next - li.floor)) * 100)}%`;
  $("hud-shift").textContent = me.shift ? `Đang trong ca (${me.shift.mode === "onsite" ? "Onsite" : "At Office"})` : "Chưa vào ca";
}

// ---------------------------------------------------------------- check-in dialog
function openCheckin() {
  const open = !!me.shift;
  $("checkin-msg").textContent = open ? "Bạn đang trong ca. Đóng ca khi xong việc."
    : `Chọn nơi làm việc để vào ca (+${CHECKIN.xp} XP, +${CHECKIN.rc} RC, mỗi ngày một lần).`;
  $("btn-office").hidden = open; $("btn-onsite").hidden = open; $("btn-checkout").hidden = !open;
  $("checkin").hidden = false;
}
async function runAction(fn, okMsg) {
  try { await fn(); showToast(okMsg); } catch (e) { showToast(e.message || "Có lỗi xảy ra", true); }
  $("checkin").hidden = true; await refresh();
}

// ---------------------------------------------------------------- interactions
const clampX = (x) => Math.max(BOUNDS.x0, Math.min(BOUNDS.x1, x));
const clampY = (y) => Math.max(BOUNDS.y0, Math.min(BOUNDS.y1, y));
function walkTo(c, x, y, onArrive = null) { c.tx = clampX(x); c.ty = clampY(y); c.onArrive = onArrive; c.sitting = false; }
function doInteract(it) {
  if (it.kind === "door") { pending = { id: it.to, spawn: it.toSpawn }; fadeDir = 1; return; }
  if (it.kind === "panel") { if (it.panel === "checkin") return openCheckin(); return panels.open(it.panel); }
  if (it.kind === "sit") { player.sitting = true; player.x = it.stand[0]; player.y = it.stand[1]; player.right = it.dir > 0; player.tx = null; }
}

// ---------------------------------------------------------------- update
function updateChar(c, dt, now) {
  if (c.sitting) return;
  if (c.tx !== null) {
    const dx = c.tx - c.x, dy = c.ty - c.y, d = Math.hypot(dx, dy), step = WALK_SPEED * dt;
    if (d <= step) { c.x = c.tx; c.y = c.ty; c.tx = c.ty = null; c.walking = false; const cb = c.onArrive; c.onArrive = null; if (cb) cb(); }
    else { c.x += (dx / d) * step; c.y += (dy / d) * step; if (Math.abs(dx) > 1) c.right = dx > 0; c.walking = true; }
  } else c.walking = c.moving;
  c.moving = false;
  if (c.npc) {
    c.wait -= dt;
    if (c.wait <= 0 && c.tx === null) {
      c.wait = 2 + Math.random() * 5;
      if (Math.random() < 0.7) walkTo(c, BOUNDS.x0 + Math.random() * (BOUNDS.x1 - BOUNDS.x0), BOUNDS.y0 + Math.random() * (BOUNDS.y1 - BOUNDS.y0));
      else { c.say = NPC_LINES[Math.floor(Math.random() * NPC_LINES.length)]; c.sayUntil = now + 2400; }
    }
  }
  const gx = c.x + (c.right ? -70 : 70), gy = c.y;
  c.petX += (gx - c.petX) * Math.min(1, dt * 4); c.petY += (gy - c.petY) * Math.min(1, dt * 4);
}

// ---------------------------------------------------------------- render
const charH = () => (roomId === "street" ? PLAYER_H.street : PLAYER_H.default);
function nameTag(text, x, y, color) {
  ctx.font = "bold 15px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  ctx.lineWidth = 4; ctx.strokeStyle = "rgba(0,0,0,.6)"; ctx.strokeText(text, x, y); ctx.fillStyle = color; ctx.fillText(text, x, y);
}
function bubble(text, x, y) {
  ctx.font = "15px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const w = Math.ceil(ctx.measureText(text).width) + 20;
  ctx.fillStyle = "#fff"; ctx.strokeStyle = "#333"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(Math.round(x - w / 2), y - 28, w, 28, 8); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#222"; ctx.fillText(text, x, y - 13);
}
function drawChar(c, now) {
  const h = charH(), x = Math.round(c.x), y = Math.round(c.y), sit = c.sitting ? h * 0.1 : 0;
  ctx.fillStyle = "rgba(0,0,0,.2)"; ctx.beginPath(); ctx.ellipse(x, y, h * 0.2, h * 0.05, 0, 0, Math.PI * 2); ctx.fill();
  drawActor(ctx, c.actor, c.look, x, y + sit, h, c.right, c.walking && !c.sitting, now + c.t0);
  const top = y - h * 0.9 + sit;
  nameTag(c.name, x, top - 4, c.npc ? "#fff" : "#ffe07a");
  if (c.say && now < c.sayUntil) bubble(c.say, x, top - 22);
}
function drawPetOf(c, now) {
  const p = PETS.find((q) => q.id === c.pet); if (!p) return;
  const img = getImg(`pets/${p.art}.png`); if (!img) return;
  const ph = 72, pw = (img.naturalWidth / img.naturalHeight) * ph, bob = c.walking ? Math.abs(Math.sin(now / 110)) * 4 : 0;
  const x = Math.round(c.petX), y = Math.round(c.petY);
  ctx.fillStyle = "rgba(0,0,0,.2)"; ctx.beginPath(); ctx.ellipse(x, y, pw * 0.35, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.translate(x, y - bob); if (c.right) ctx.scale(-1, 1); ctx.drawImage(img, -pw / 2, -ph, pw, ph); ctx.restore();
}
function drawObject(o) {
  const img = o.hue ? getTinted(o.key + ".png", o.hue) : getImg(o.key + ".png");
  if (!img) return;
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, r = Math.min(o.w / iw, o.h / ih);
  ctx.drawImage(img, o.x - (r * iw) / 2, o.y - r * ih, iw * r, ih * r);
}

let hover = null;
function render(now) {
  const R = room(), map = getImg(`maps/${roomId === "house" ? "house" : roomId}.png`);
  if (map) ctx.drawImage(map, 0, 0, W, H); else { ctx.fillStyle = "#223"; ctx.fillRect(0, 0, W, H); }

  const items = R.objects.map((o) => ({ y: o.y, draw: () => drawObject(o) }));
  if (roomId === "house") homeObjects(me.equipped.home).forEach((o) => items.push({ y: o.y, draw: () => drawObject(o) }));
  if (roomId === "street" && me.equipped.vehicle) {
    const v = vehicleArt(me.equipped.vehicle);
    if (v) items.push({ y: 600, draw: () => drawObject({ key: `vehicles/${v.art}`, x: 620, y: 600, w: 120, h: 190, hue: v.hue }) });
  }
  for (const c of [...(npcs[roomId] || []), player]) {
    items.push({ y: c.y, draw: () => drawChar(c, now) });
    if (c.pet) items.push({ y: c.petY, draw: () => drawPetOf(c, now) });
  }
  items.sort((a, b) => a.y - b.y).forEach((i) => i.draw());

  // portal markers + hover label
  ctx.font = "bold 15px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  for (const h of R.hotspots) {
    if (h.kind !== "door" && h !== hover) continue;
    const cx = (h.hit[0] + h.hit[2]) / 2, cy = Math.min(h.stand[1] - 150, (h.hit[1] + h.hit[3]) / 2);
    const label = h.label, tw = ctx.measureText(label).width + 18, bob = Math.sin(now / 300) * 3, ly = Math.max(40, cy) + bob;
    const lx = Math.max(tw / 2 + 4, Math.min(W - tw / 2 - 4, cx));
    ctx.fillStyle = h === hover ? "rgba(214,40,57,.95)" : "rgba(0,0,0,.55)"; ctx.beginPath(); ctx.roundRect(lx - tw / 2, ly - 14, tw, 28, 8); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.fillText(label, lx, ly);
  }
  ctx.font = "bold 18px system-ui, sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "top";
  const tw = ctx.measureText(R.title).width + 20;
  ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.fillRect(10, 10, tw, 30); ctx.fillStyle = "#fff"; ctx.fillText(R.title, 20, 15);
  if (toast && now < toastUntil) {
    ctx.font = "bold 20px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const w = ctx.measureText(toast).width + 36;
    ctx.fillStyle = toastBad ? "rgba(160,30,40,.92)" : "rgba(0,0,0,.78)"; ctx.fillRect(Math.round(W / 2 - w / 2), 52, w, 40);
    ctx.fillStyle = "#fff"; ctx.fillText(toast, W / 2, 72);
  }
  if (fade > 0) { ctx.fillStyle = `rgba(0,0,0,${fade})`; ctx.fillRect(0, 0, W, H); }
}
import { VEHICLES } from "./catalog.js";
const vehicleArt = (id) => VEHICLES.find((v) => v.id === id);

// ---------------------------------------------------------------- loop
const modalOpen = () => !$("checkin").hidden || !$("panels").hidden;
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  updateKeys(dt);
  for (const c of [...(npcs[roomId] || []), player]) updateChar(c, dt, now);
  if (fadeDir) {
    fade += fadeDir * dt * 4;
    if (fadeDir > 0 && fade >= 1) {
      fade = 1; fadeDir = -1; roomId = pending.id;
      player.x = pending.spawn[0]; player.y = pending.spawn[1]; player.tx = player.ty = null; player.walking = false; player.sitting = false; player.petX = player.x + 60; player.petY = player.y;
      hover = null; $("chat").hidden = roomId !== "cafe";
      preloadRoom(roomId);
    } else if (fadeDir < 0 && fade <= 0) { fade = 0; fadeDir = 0; }
  }
  render(now);
  requestAnimationFrame(frame);
}
function preloadRoom(id) { loadImg(`maps/${id}.png`); ROOMS[id].objects.forEach((o) => loadImg(o.key + ".png")); }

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
  player.sitting = false; player.tx = player.ty = null; player.onArrive = null;
  const n = Math.hypot(dx, dy), step = WALK_SPEED * dt;
  player.x = clampX(player.x + (dx / n) * step); player.y = clampY(player.y + (dy / n) * step);
  if (dx) player.right = dx > 0;
  player.moving = true;
}
addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(k)) e.preventDefault();
  if (k === "Escape") { panels.close(); $("checkin").hidden = true; }
  keys.add(k);
  if ((k === "e" || k === "Enter") && !modalOpen()) { const it = nearIt(); if (it) doInteract(it); }
});
addEventListener("keyup", (e) => keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key));
addEventListener("blur", () => keys.clear());

function nearIt() { return room().hotspots.find((h) => Math.hypot(player.x - h.stand[0], player.y - h.stand[1]) < 70) || null; }
function toLogical(ev) { const r = canvas.getBoundingClientRect(); return { x: ((ev.clientX - r.left) / r.width) * W, y: ((ev.clientY - r.top) / r.height) * H }; }
const inHit = (h, p) => p.x >= h.hit[0] && p.x <= h.hit[2] && p.y >= h.hit[1] && p.y <= h.hit[3];
const itemAt = (p) => room().hotspots.find((h) => inHit(h, p)) || null;
canvas.addEventListener("pointermove", (e) => { hover = itemAt(toLogical(e)); });
canvas.addEventListener("pointerleave", () => { hover = null; });
canvas.addEventListener("pointerdown", (e) => {
  if (modalOpen() || fadeDir) return;
  const p = toLogical(e), it = itemAt(p);
  if (it) walkTo(player, it.stand[0], it.stand[1], () => doInteract(it)); else walkTo(player, p.x, p.y);
});

// ---------------------------------------------------------------- boot
async function boot() {
  try {
    await Promise.all([loadRooms(), initActors()]);
    backend = createBackend({});
    users = await backend.listUsers();
    let id = null; try { id = localStorage.getItem(ME_KEY); } catch { /* ignore */ }
    me = users.find((u) => u.id === id) || users.find((u) => u.id === "xinh") || users[0];
    panels = new Panels($("panels"), {
      backend, me: () => me, refresh, toast: showToast,
      preview: (cv, look, actorId) => {
        const g = cv.getContext("2d"); const f = actorFrame(actorId, look, 0);
        g.clearRect(0, 0, cv.width, cv.height); if (f) g.drawImage(f, 0, 0, cv.width, cv.height);
      },
      actorOf: () => actorOf(me),
    });
    await loadChars(); updateHud();
    await Promise.all([loadImg("maps/office.png"), ...ROOMS.office.objects.map((o) => loadImg(o.key + ".png"))]);
  } catch (err) {
    $("error").textContent = "Không tải được game: " + err.message; $("error").hidden = false; console.error(err); return;
  }
  const sel = $("account");
  STAFF.forEach((s) => sel.add(new Option(`${s.name} (${s.job})`, s.id)));
  sel.value = me.id; sel.addEventListener("change", () => switchAccount(sel.value));
  for (const [btn, name] of [["btn-tasks", "tasks"], ["btn-shop", "shop"], ["btn-wardrobe", "wardrobe"], ["btn-wallet", "wallet"]]) $(btn).addEventListener("click", () => panels.open(name));
  $("btn-checkin").addEventListener("click", openCheckin);
  $("btn-office").addEventListener("click", () => runAction(() => backend.checkIn(me.id, "office"), `Vào ca At Office: +${CHECKIN.xp} XP`));
  $("btn-onsite").addEventListener("click", () => runAction(() => backend.checkIn(me.id, "onsite"), `Vào ca Onsite: +${CHECKIN.xp} XP`));
  $("btn-checkout").addEventListener("click", () => runAction(() => backend.checkOut(me.id), "Đã đóng ca"));
  $("btn-cancel").addEventListener("click", () => { $("checkin").hidden = true; });
  $("btn-reset").addEventListener("click", () => { if (confirm("Xoá toàn bộ dữ liệu local và chơi lại?")) { backend.reset?.(); try { localStorage.removeItem(ME_KEY); } catch { /* ignore */ } location.reload(); } });
  $("chat").addEventListener("submit", (e) => {
    e.preventDefault(); const v = $("chat-input").value.trim().slice(0, 80);
    if (v) { player.say = v; player.sayUntil = performance.now() + 4000; } $("chat-input").value = "";
  });
  $("loading").hidden = true;
  requestAnimationFrame(frame);
  window.__game = { get player() { return player; }, get me() { return me; }, get roomId() { return roomId; }, backend, panels, ROOMS }; // debug hook for tests
}
boot();
