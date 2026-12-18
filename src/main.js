import { W, H, FLOOR, SCENES } from "./world.js";
import { loadManifest, SpriteSheet, FRAMES } from "./sprites.js";
import { levelInfo, vnDay, CHECKIN_XP, CHECKIN_RC } from "./progress.js";

const SAVE_KEY = "tred-world-v0";
const WALK_SPEED = 55;   // px / second
const FRAME_MS = 140;

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const $ = (id) => document.getElementById(id);

let sheet;            // SpriteSheet
let manifest;
let scale = 2;        // integer pixel scale

// ---------------------------------------------------------------- state
const DEFAULT_OUTFIT = { body: "skin_a", hair: "short", top: "t1_khorach", bottom: "b1_pants", shoes: "t1_khorach", glasses: null, hat: null };

function loadSave() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (raw && typeof raw === "object") return {
      xp: Number.isFinite(raw.xp) ? raw.xp : 0, rc: Number.isFinite(raw.rc) ? raw.rc : 0,
      lastCheckin: typeof raw.lastCheckin === "string" ? raw.lastCheckin : null,
      outfit: { ...DEFAULT_OUTFIT, ...(raw.outfit || {}) },
    };
  } catch { /* corrupt save: start fresh */ }
  return { xp: 0, rc: 0, lastCheckin: null, outfit: { ...DEFAULT_OUTFIT } };
}
const save = loadSave();
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* storage unavailable */ } };

// ---------------------------------------------------------------- entities
function makeChar(name, outfit, x, y, npc = false) {
  return { name, outfit, x, y, tx: null, ty: null, dir: 1, state: "idle", t: 0, npc, say: null, sayUntil: 0, wait: 1 + Math.random() * 3, onArrive: null };
}
const player = makeChar("Bạn", save.outfit, SCENES.office.spawn.x, SCENES.office.spawn.y);
const npcs = {
  office: [
    makeChar("Hưng", { body: "skin_b", hair: "spiky", top: "t3_chomgiau", bottom: "b1_pants", shoes: "t2_thoatngheo", glasses: "t2_thoatngheo", hat: null }, 120, 238, true),
    makeChar("Muội", { body: "skin_c", hair: "long", top: "t4_giaunucvach", bottom: "b2_shorts", shoes: "t1_khorach", glasses: null, hat: null }, 300, 242, true),
  ],
  street: [
    makeChar("Xinh", { body: "skin_a", hair: "bob", top: "t2_thoatngheo", bottom: "b1_pants", shoes: "t3_chomgiau", glasses: null, hat: "t1_khorach" }, 220, 240, true),
  ],
};
const NPC_LINES = ["Chào nha!", "Sắp có show rồi.", "Cà phê không?", "Hôm nay nắng đẹp ghê.", "Nhớ check-in nhé!"];

let sceneId = "office";
const scene = () => SCENES[sceneId];
let fade = 0, fadeDir = 0, pendingScene = null;
let toast = null, toastUntil = 0;
const showToast = (msg, ms = 2200) => { toast = msg; toastUntil = performance.now() + ms; };

// ---------------------------------------------------------------- helpers
const clampX = (x) => Math.max(14, Math.min(W - 14, x));
const clampY = (y) => Math.max(FLOOR.top, Math.min(FLOOR.bottom, y));

function walkTo(c, x, y, onArrive = null) {
  c.tx = clampX(x); c.ty = clampY(y); c.onArrive = onArrive;
  if (c.state === "sit") c.state = "idle";
}

function changeScene(id, spawn) {
  pendingScene = { id, spawn }; fadeDir = 1;
}

function doInteract(it) {
  if (it.kind === "door") return changeScene(it.to, it.toSpawn);
  if (it.kind === "checkin") return openCheckin();
  if (it.kind === "sit") { player.state = "sit"; player.x = it.x; player.y = it.y; player.dir = -1; player.tx = null; return; }
  if (it.kind === "soon") return showToast(`${it.label}: sắp mở`);
}

// ---------------------------------------------------------------- check-in dialog
function openCheckin() {
  const today = vnDay();
  const done = save.lastCheckin === today;
  $("checkin-msg").textContent = done
    ? "Hôm nay bạn đã check-in rồi."
    : `Chọn nơi làm việc để vào ca (+${CHECKIN_XP} XP, +${CHECKIN_RC} RC, mỗi ngày một lần).`;
  $("btn-office").disabled = done; $("btn-onsite").disabled = done;
  $("checkin").hidden = false;
}
function doCheckin(mode) {
  const today = vnDay();
  if (save.lastCheckin === today) return;
  save.lastCheckin = today; save.xp += CHECKIN_XP; save.rc += CHECKIN_RC;
  persist(); updateHud();
  $("checkin").hidden = true;
  showToast(`Vào ca (${mode === "onsite" ? "Onsite" : "At Office"}): +${CHECKIN_XP} XP`);
}

// ---------------------------------------------------------------- HUD + wardrobe
function updateHud() {
  const li = levelInfo(save.xp);
  $("hud-level").textContent = `Cấp ${li.level} · ${li.title}`;
  $("hud-xp").textContent = `${save.xp} / ${li.next} XP`;
  $("hud-rc").textContent = `${save.rc} RC`;
  $("hud-bar").style.width = `${Math.round(((save.xp - li.floor) / (li.next - li.floor)) * 100)}%`;
}

const WARDROBE = [
  ["body", "Da", "body", false], ["hair", "Tóc", "hair_front", false], ["top", "Áo", "top", false],
  ["bottom", "Quần", "bottom", false], ["shoes", "Giày", "shoes", false],
  ["glasses", "Kính", "glasses", true], ["hat", "Mũ", "hat", true],
];
function buildWardrobe() {
  const box = $("wardrobe-fields"); box.textContent = "";
  for (const [key, label, layer, optional] of WARDROBE) {
    const wrap = document.createElement("label"); wrap.textContent = label;
    const sel = document.createElement("select");
    if (optional) sel.add(new Option("(không)", ""));
    for (const item of manifest.items[layer]) sel.add(new Option(item, item));
    sel.value = save.outfit[key] || "";
    sel.addEventListener("change", async () => {
      save.outfit[key] = sel.value || null;
      player.outfit = { ...save.outfit };
      await sheet.preload(player.outfit);
      persist();
    });
    wrap.append(sel); box.append(wrap);
  }
}

// ---------------------------------------------------------------- update
function updateChar(c, dt, now) {
  if (c.state === "sit") { c.t += dt; return; }
  if (c.tx !== null) {
    const dx = c.tx - c.x, dy = c.ty - c.y, d = Math.hypot(dx, dy);
    const step = WALK_SPEED * dt;
    if (d <= step) {
      c.x = c.tx; c.y = c.ty; c.tx = c.ty = null; c.state = "idle";
      const cb = c.onArrive; c.onArrive = null; if (cb) cb();
    } else {
      c.x += (dx / d) * step; c.y += (dy / d) * step;
      if (Math.abs(dx) > 0.5) c.dir = dx > 0 ? 1 : -1;
      c.state = "walk";
    }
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
}

function currentFrame(c) {
  const list = FRAMES[c.state] || FRAMES.idle;
  const per = c.state === "walk" ? FRAME_MS : 450;
  return list[Math.floor((c.t * 1000) / per) % list.length];
}

// ---------------------------------------------------------------- render
function drawChar(c, now) {
  const spr = sheet.get(c.outfit, currentFrame(c));
  if (!spr) return;
  const [ax, ay] = sheet.anchor;
  const x = Math.round(c.x), y = Math.round(c.y);
  // contact shadow
  ctx.fillStyle = "rgba(0,0,0,0.22)"; ctx.beginPath(); ctx.ellipse(x, y, 13, 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.translate(x, y);
  if (c.dir < 0) ctx.scale(-1, 1);
  ctx.drawImage(spr, -ax, -ay);
  ctx.restore();
  // name tag
  ctx.font = "bold 8px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  const top = y - ay - 2 + (c.state === "sit" ? 6 : 0);
  ctx.lineWidth = 2.5; ctx.strokeStyle = "rgba(0,0,0,.55)"; ctx.strokeText(c.name, x, top);
  ctx.fillStyle = c.npc ? "#fff" : "#ffe07a"; ctx.fillText(c.name, x, top);
  if (c.say && now < c.sayUntil) drawBubble(c.say, x, top - 8);
}

function drawBubble(text, x, y) {
  ctx.font = "8px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const w = Math.ceil(ctx.measureText(text).width) + 10;
  ctx.fillStyle = "#fff"; ctx.fillRect(Math.round(x - w / 2), y - 14, w, 14);
  ctx.fillRect(x - 2, y, 4, 3);
  ctx.strokeStyle = "#333"; ctx.lineWidth = 1; ctx.strokeRect(Math.round(x - w / 2) + .5, y - 13.5, w - 1, 13);
  ctx.fillStyle = "#222"; ctx.fillText(text, x, y - 7);
}

let hover = null;
function render(now) {
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.imageSmoothingEnabled = false;
  scene().draw(ctx, now / 1000);

  const items = [];
  for (const p of scene().props) items.push({ y: p.baseY, draw: () => { ctx.save(); ctx.translate(p.x, p.y); p.draw(ctx); ctx.restore(); } });
  for (const c of [...npcs[sceneId], player]) items.push({ y: c.y, draw: () => drawChar(c, now) });
  items.sort((a, b) => a.y - b.y).forEach((i) => i.draw());

  // interaction labels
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
    ctx.fillStyle = "rgba(0,0,0,.75)"; ctx.fillRect(Math.round(W / 2 - tw / 2), 24, tw, 18);
    ctx.fillStyle = "#fff"; ctx.fillText(toast, W / 2, 33);
  }
  if (fade > 0) { ctx.fillStyle = `rgba(0,0,0,${fade})`; ctx.fillRect(0, 0, W, H); }
}

// ---------------------------------------------------------------- loop
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;

  updateKeys(dt);
  for (const c of [...npcs[sceneId], player]) updateChar(c, dt, now);
  if (fadeDir) {
    fade += fadeDir * dt * 4;
    if (fadeDir > 0 && fade >= 1) {
      fade = 1; fadeDir = -1;
      sceneId = pendingScene.id; player.x = pendingScene.spawn.x; player.y = pendingScene.spawn.y; player.tx = player.ty = null; player.state = "idle";
      hover = null;
    } else if (fadeDir < 0 && fade <= 0) { fade = 0; fadeDir = 0; }
  }
  render(now);
  requestAnimationFrame(frame);
}
const modalOpen = () => !$("checkin").hidden;

// ---------------------------------------------------------------- input
const keys = new Set();
function updateKeys(dt) {
  if (modalOpen() || fadeDir) return;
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
  if (e.target instanceof HTMLSelectElement) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(k)) e.preventDefault();
  keys.add(k);
  if (k === "e" || k === "Enter") { const it = nearIt(); if (it && !modalOpen()) doInteract(it); }
});
addEventListener("keyup", (e) => keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key));
addEventListener("blur", () => keys.clear());

function nearIt() {
  return scene().interactables.find((i) => Math.abs(player.x - i.x) < i.w / 2 + 14 && Math.abs(player.y - i.y) < 20) || null;
}
function toLogical(ev) {
  const r = canvas.getBoundingClientRect();
  return { x: ((ev.clientX - r.left) / r.width) * W, y: ((ev.clientY - r.top) / r.height) * H };
}
function itemAt(p) {
  return scene().interactables.find((i) => Math.abs(p.x - i.x) < i.w / 2 && p.y > 90 && p.y < 262) || null;
}
canvas.addEventListener("pointermove", (e) => { hover = itemAt(toLogical(e)); });
canvas.addEventListener("pointerleave", () => { hover = null; });
canvas.addEventListener("pointerdown", (e) => {
  if (modalOpen() || fadeDir) return;
  const p = toLogical(e), it = itemAt(p);
  if (it) walkTo(player, it.x, it.y, () => doInteract(it));
  else walkTo(player, p.x, p.y);
});

// ---------------------------------------------------------------- boot
function resize() {
  const s = Math.max(1, Math.floor(Math.min(innerWidth / W, (innerHeight - 8) / H)));
  scale = s;
  canvas.width = W * s; canvas.height = H * s;
  canvas.style.width = W * s + "px"; canvas.style.height = H * s + "px";
}
addEventListener("resize", resize);

async function boot() {
  try {
    manifest = await loadManifest();
    sheet = new SpriteSheet(manifest);
    await Promise.all([player, ...npcs.office, ...npcs.street].map((c) => sheet.preload(c.outfit)));
  } catch (err) {
    $("error").textContent = "Không tải được asset: " + err.message; $("error").hidden = false;
    console.error(err); return;
  }
  resize(); updateHud(); buildWardrobe();
  $("btn-office").addEventListener("click", () => doCheckin("office"));
  $("btn-onsite").addEventListener("click", () => doCheckin("onsite"));
  $("btn-cancel").addEventListener("click", () => { $("checkin").hidden = true; });
  $("btn-wardrobe").addEventListener("click", () => { $("wardrobe").hidden = !$("wardrobe").hidden; });
  $("btn-reset").addEventListener("click", () => { if (confirm("Xoá dữ liệu local và chơi lại?")) { localStorage.removeItem(SAVE_KEY); location.reload(); } });
  $("loading").hidden = true;
  requestAnimationFrame(frame);
  window.__game = { player, save, get sceneId() { return sceneId; } }; // debug hook for tests
}
boot();
