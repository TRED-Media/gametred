import { W, H, FLOOR, SCENES } from "./world.js";
import { loadManifest, SpriteSheet, FRAMES } from "./sprites.js";
import { levelInfo } from "./progress.js";
import { createBackend } from "./backend.js";
import { STAFF, CHECKIN } from "./catalog.js";
import { Panels } from "./ui.js";
import { drawPet, drawVehicle } from "./extras.js";

const ME_KEY = "tred-world-me";
const WALK_SPEED = 55;   // px / second
const FRAME_MS = 140;

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const $ = (id) => document.getElementById(id);

let sheet, manifest, backend, panels;
let scale = 2;
let me = null, users = [];

// ---------------------------------------------------------------- default look per staff (starter gear only)
function defaultAppearance(i) {
  return { body: ["skin_a", "skin_b", "skin_c"][i % 3], hair: ["short", "spiky", "long", "bob"][(i * 3) % 4], top: "t1_khorach",
    bottom: i % 3 === 1 ? "b2_shorts" : "b1_pants", shoes: "t1_khorach", glasses: null, hat: null };
}
const DEFAULTS = Object.fromEntries(STAFF.map((s, i) => [s.id, defaultAppearance(i)]));

// ---------------------------------------------------------------- entities
function makeChar(name, outfit, x, y, npc = false) {
  return { name, outfit, x, y, tx: null, ty: null, dir: 1, state: "idle", t: 0, npc, say: null, sayUntil: 0, wait: 1 + Math.random() * 3, onArrive: null, moving: false, pet: null, petX: x - 20, petY: y };
}
const player = makeChar("Bạn", DEFAULTS.thinh, 400, 236);
let npcs = {};
const NPC_LINES = ["Chào nha!", "Sắp có show rồi.", "Cà phê không?", "Hôm nay nắng đẹp ghê.", "Nhớ check-in nhé!"];
const NPC_SCENES = ["office", "office", "office", "street", "street", "cafe", "cafe", "garden"];

async function rebuildNpcs() {
  const others = users.filter((u) => u.id !== me.id);
  npcs = { office: [], street: [], home: [], garden: [], cafe: [] };
  others.forEach((u, i) => {
    const sc = NPC_SCENES[i % NPC_SCENES.length], sp = SCENES[sc].spawn;
    const c = makeChar(u.name, u.appearance, 80 + ((i * 97) % 340), FLOOR.top + ((i * 13) % 40), true);
    c.pet = u.equipped.pet; c.petX = c.x - 20; c.petY = c.y;
    npcs[sc].push(c);
  });
  await Promise.all(Object.values(npcs).flat().map((c) => sheet.preload(c.outfit)));
}

let sceneId = "office";
const scene = () => SCENES[sceneId];
let fade = 0, fadeDir = 0, pendingScene = null;
let toast = null, toastUntil = 0, toastBad = false;
const showToast = (msg, bad = false, ms = 2600) => { toast = msg; toastBad = bad; toastUntil = performance.now() + ms; };

// ---------------------------------------------------------------- account / refresh
async function refresh() {
  users = await backend.listUsers();
  me = users.find((u) => u.id === me.id) || me;
  player.name = me.name; player.outfit = me.appearance; player.pet = me.equipped.pet;
  await sheet.preload(player.outfit);
  updateHud();
}
async function switchAccount(id) {
  try { localStorage.setItem(ME_KEY, id); } catch { /* ignore */ }
  users = await backend.listUsers();
  me = users.find((u) => u.id === id) || users[0];
  await refresh(); await rebuildNpcs();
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
  $("checkin-msg").textContent = open
    ? "Bạn đang trong ca. Đóng ca khi xong việc."
    : `Chọn nơi làm việc để vào ca (+${CHECKIN.xp} XP, +${CHECKIN.rc} RC, mỗi ngày một lần).`;
  $("btn-office").hidden = open; $("btn-onsite").hidden = open; $("btn-checkout").hidden = !open;
  $("checkin").hidden = false;
}
async function runAction(fn, okMsg) {
  try { await fn(); showToast(okMsg); } catch (e) { showToast(e.message || "Có lỗi xảy ra", true); }
  $("checkin").hidden = true; await refresh();
}

// ---------------------------------------------------------------- interactions
const clampX = (x) => Math.max(14, Math.min(W - 14, x));
const clampY = (y) => Math.max(FLOOR.top, Math.min(FLOOR.bottom, y));
function walkTo(c, x, y, onArrive = null) {
  c.tx = clampX(x); c.ty = clampY(y); c.onArrive = onArrive;
  if (c.state === "sit") c.state = "idle";
}
function doInteract(it) {
  if (it.kind === "door") { pendingScene = { id: it.to, spawn: it.toSpawn }; fadeDir = 1; return; }
  if (it.kind === "checkin") return openCheckin();
  if (it.kind === "panel") return panels.open(it.panel);
  if (it.kind === "sit") { player.state = "sit"; player.x = it.x; player.y = it.y; player.dir = it.dir || -1; player.tx = null; return; }
}

// ---------------------------------------------------------------- update
function updateChar(c, dt, now) {
  if (c.state === "sit") { c.t += dt; return; }
  if (c.tx !== null) {
    const dx = c.tx - c.x, dy = c.ty - c.y, d = Math.hypot(dx, dy), step = WALK_SPEED * dt;
    if (d <= step) { c.x = c.tx; c.y = c.ty; c.tx = c.ty = null; c.state = "idle"; const cb = c.onArrive; c.onArrive = null; if (cb) cb(); }
    else { c.x += (dx / d) * step; c.y += (dy / d) * step; if (Math.abs(dx) > 0.5) c.dir = dx > 0 ? 1 : -1; c.state = "walk"; }
  } else c.state = c.moving ? "walk" : "idle";
  c.moving = false;
  c.t += dt;
  if (c.npc) {
    c.wait -= dt;
    if (c.wait <= 0 && c.tx === null) {
      c.wait = 2 + Math.random() * 5;
      if (Math.random() < 0.7) walkTo(c, 30 + Math.random() * (W - 60), FLOOR.top + Math.random() * (FLOOR.bottom - FLOOR.top));
      else { c.say = NPC_LINES[Math.floor(Math.random() * NPC_LINES.length)]; c.sayUntil = now + 2200; }
    }
  }
  // pet trails behind its owner
  const gx = c.x - c.dir * 22, gy = c.y;
  c.petX += (gx - c.petX) * Math.min(1, dt * 4); c.petY += (gy - c.petY) * Math.min(1, dt * 4);
}
function currentFrame(c) {
  const list = FRAMES[c.state] || FRAMES.idle, per = c.state === "walk" ? FRAME_MS : 450;
  return list[Math.floor((c.t * 1000) / per) % list.length];
}

// ---------------------------------------------------------------- render
function drawChar(c, now) {
  const spr = sheet.get(c.outfit, currentFrame(c));
  if (!spr) return;
  const [ax, ay] = sheet.anchor, x = Math.round(c.x), y = Math.round(c.y);
  ctx.fillStyle = "rgba(0,0,0,0.22)"; ctx.beginPath(); ctx.ellipse(x, y, 13, 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.translate(x, y); if (c.dir < 0) ctx.scale(-1, 1); ctx.drawImage(spr, -ax, -ay); ctx.restore();
  ctx.font = "bold 8px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  const top = y - ay - 2 + (c.state === "sit" ? 6 : 0);
  ctx.lineWidth = 2.5; ctx.strokeStyle = "rgba(0,0,0,.55)"; ctx.strokeText(c.name, x, top);
  ctx.fillStyle = c.npc ? "#fff" : "#ffe07a"; ctx.fillText(c.name, x, top);
  if (c.say && now < c.sayUntil) drawBubble(c.say, x, top - 8);
}
function drawBubble(text, x, y) {
  ctx.font = "8px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const w = Math.ceil(ctx.measureText(text).width) + 10;
  ctx.fillStyle = "#fff"; ctx.fillRect(Math.round(x - w / 2), y - 14, w, 14); ctx.fillRect(x - 2, y, 4, 3);
  ctx.strokeStyle = "#333"; ctx.lineWidth = 1; ctx.strokeRect(Math.round(x - w / 2) + .5, y - 13.5, w - 1, 13);
  ctx.fillStyle = "#222"; ctx.fillText(text, x, y - 7);
}

let hover = null;
function render(now) {
  ctx.setTransform(scale, 0, 0, scale, 0, 0); ctx.imageSmoothingEnabled = false;
  scene().draw(ctx, now / 1000, { home: me.equipped.home });

  const items = [];
  for (const p of scene().props) items.push({ y: p.baseY, draw: () => { ctx.save(); ctx.translate(p.x, p.y); p.draw(ctx); ctx.restore(); } });
  if (sceneId === "street" && me.equipped.vehicle) items.push({ y: 250, draw: () => drawVehicle(ctx, me.equipped.vehicle, 440, 250) });
  for (const c of [...(npcs[sceneId] || []), player]) {
    items.push({ y: c.y, draw: () => drawChar(c, now) });
    if (c.pet) items.push({ y: c.petY, draw: () => drawPet(ctx, c.pet, Math.round(c.petX), Math.round(c.petY), now / 1000, c.dir) });
  }
  items.sort((a, b) => a.y - b.y).forEach((i) => i.draw());

  if (hover) {
    ctx.font = "bold 9px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const tw = ctx.measureText(hover.label).width + 10;
    ctx.fillStyle = "rgba(0,0,0,.7)"; ctx.fillRect(Math.round(hover.x - tw / 2), 190, tw, 14);
    ctx.fillStyle = "#fff"; ctx.fillText(hover.label, hover.x, 197);
  }
  ctx.font = "bold 9px sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "top";
  ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.fillRect(4, 4, ctx.measureText(scene().name).width + 10, 14);
  ctx.fillStyle = "#fff"; ctx.fillText(scene().name, 9, 8);
  if (toast && now < toastUntil) {
    ctx.font = "bold 10px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const tw = ctx.measureText(toast).width + 16;
    ctx.fillStyle = toastBad ? "rgba(160,30,40,.9)" : "rgba(0,0,0,.75)"; ctx.fillRect(Math.round(W / 2 - tw / 2), 24, tw, 18);
    ctx.fillStyle = "#fff"; ctx.fillText(toast, W / 2, 33);
  }
  if (fade > 0) { ctx.fillStyle = `rgba(0,0,0,${fade})`; ctx.fillRect(0, 0, W, H); }
}

// ---------------------------------------------------------------- loop
const modalOpen = () => !$("checkin").hidden || !$("panels").hidden;
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  updateKeys(dt);
  for (const c of [...(npcs[sceneId] || []), player]) updateChar(c, dt, now);
  if (fadeDir) {
    fade += fadeDir * dt * 4;
    if (fadeDir > 0 && fade >= 1) {
      fade = 1; fadeDir = -1; sceneId = pendingScene.id;
      player.x = pendingScene.spawn.x; player.y = pendingScene.spawn.y; player.tx = player.ty = null; player.state = "idle"; player.petX = player.x - 20; player.petY = player.y;
      hover = null; $("chat").hidden = sceneId !== "cafe";
    } else if (fadeDir < 0 && fade <= 0) { fade = 0; fadeDir = 0; }
  }
  render(now);
  requestAnimationFrame(frame);
}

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
  if (player.state === "sit") player.state = "idle";
  player.tx = player.ty = null; player.onArrive = null;
  const n = Math.hypot(dx, dy), step = WALK_SPEED * dt;
  player.x = clampX(player.x + (dx / n) * step); player.y = clampY(player.y + (dy / n) * step);
  if (dx) player.dir = dx > 0 ? 1 : -1;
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

function nearIt() { return scene().interactables.find((i) => Math.abs(player.x - i.x) < i.w / 2 + 14 && Math.abs(player.y - i.y) < 20) || null; }
function toLogical(ev) { const r = canvas.getBoundingClientRect(); return { x: ((ev.clientX - r.left) / r.width) * W, y: ((ev.clientY - r.top) / r.height) * H }; }
function itemAt(p) { return scene().interactables.find((i) => Math.abs(p.x - i.x) < i.w / 2 && p.y > 90 && p.y < 262) || null; }
canvas.addEventListener("pointermove", (e) => { hover = itemAt(toLogical(e)); });
canvas.addEventListener("pointerleave", () => { hover = null; });
canvas.addEventListener("pointerdown", (e) => {
  if (modalOpen() || fadeDir) return;
  const p = toLogical(e), it = itemAt(p);
  if (it) walkTo(player, it.x, it.y, () => doInteract(it)); else walkTo(player, p.x, p.y);
});

// ---------------------------------------------------------------- boot
function resize() {
  scale = Math.max(1, Math.floor(Math.min(innerWidth / W, (innerHeight - 120) / H)));
  canvas.width = W * scale; canvas.height = H * scale;
  canvas.style.width = W * scale + "px"; canvas.style.height = H * scale + "px";
}
addEventListener("resize", resize);

async function boot() {
  try {
    manifest = await loadManifest();
    sheet = new SpriteSheet(manifest);
    backend = createBackend(DEFAULTS);
    users = await backend.listUsers();
    let id = null; try { id = localStorage.getItem(ME_KEY); } catch { /* ignore */ }
    me = users.find((u) => u.id === id) || users.find((u) => u.id === "xinh") || users[0];
    panels = new Panels($("panels"), {
      backend, me: () => me, refresh, manifest,
      toast: showToast,
      preview: async (cv, outfit) => { const f = await sheet.compose(outfit, "idle_0"); const g = cv.getContext("2d"); g.imageSmoothingEnabled = false; g.clearRect(0, 0, cv.width, cv.height); g.drawImage(f, 0, 0, cv.width, cv.height); },
    });
    await refresh(); await rebuildNpcs();
  } catch (err) {
    $("error").textContent = "Không tải được game: " + err.message; $("error").hidden = false; console.error(err); return;
  }
  resize();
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
  window.__game = { player, get me() { return me; }, get sceneId() { return sceneId; }, backend, panels }; // debug hook for tests
}
boot();
