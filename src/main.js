import { W, H, ROOMS, loadRooms, homeObjects, charHeight, isFree, layoutOffice, OFFICE_SPLIT, BAY, BAY_SRC, DESK_SCALE, deskObjects, autoDoors, PLAYER_H, FLOOR, POND_FLOAT } from "./world.js";
import { initActors, ensureActor, drawActor, actorFrame, ACTOR_OF, ACTORS, VISIBLE } from "./actors.js";
import { getImg, getTinted, loadImg } from "./art.js";
import { levelInfo } from "./progress.js";
import { createBackend } from "./backend.js";
import { STAFF, CHECKIN, PETS, VEHICLES, FISH, RARITY, SEEDS } from "./catalog.js";
import { plotState } from "./economy.js";
import { drawPlot, drawPlotBadge, plotLabel, drawFish, startFishing, tickFishing, drawFishing } from "./garden.js";
import { Panels, pendingTasks } from "./ui.js";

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

let backend, panels, me = null, users = [];

// ---------------------------------------------------------------- entities
const actorOf = (u) => ACTOR_OF[u.id] || ACTORS[[...u.id].reduce((a, c) => a + c.charCodeAt(0), 0) % ACTORS.length];   // new staff borrow one of the 8 looks
function makeChar(user, x, y, npc) {
  return { id: user.id, name: user.name, actor: actorOf(user), look: user.appearance, pet: user.equipped.pet, x, y, tx: null, ty: null, right: false, walking: false, moving: false, sitting: false,
    npc, say: null, sayUntil: 0, wait: 1 + Math.random() * 3, onArrive: null, petX: x + 60, petY: y, t0: Math.random() * 1000 };
}
let player = null, npcs = {};
let garden = null, fishing = null;                     // my garden state (plots, collection) and the running fishing mini-game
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
let toastTimer = null;
const showToast = (msg, bad = false, ms = 2800) => {
  toast = msg; toastBad = bad; toastUntil = performance.now() + ms;
  const el = $("toast"); el.style.top = `${Math.round($("hud").getBoundingClientRect().bottom + 8)}px`; el.textContent = msg; el.className = bad ? "bad" : ""; el.hidden = false;   // DOM copy stays visible above panels
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, ms);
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
  if (player) { player.look = me.appearance; player.pet = me.equipped.pet; player.name = me.name; await ensureActor(player.actor, player.look); }
  await loadGarden(); await taskBadge();
  updateHud();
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
  fishing = null; await loadChars(); await loadGarden(); await taskBadge(); updateHud();
  panels.close(); $("checkin").hidden = true;
  showToast(`Đang chơi với tài khoản ${me.name}`);
}

const ROOM_LABEL = { office: "Văn phòng", studio: "Studio", street: "Phố", cafe: "Quán cà phê", house: "Nhà", garden: "Vườn", shop: "Cửa hàng", warehouse: "Kho" };
function drawHudAvatar() {
  const cv = $("hud-avatar"), g = cv.getContext("2d"), f = actorFrame(actorOf(me), me.appearance, 0);
  g.clearRect(0, 0, cv.width, cv.height);
  if (f) g.drawImage(f, 0, 0, f.width, f.height * 0.62, 0, 0, cv.width, cv.height); // head and shoulders
}
function travel(id) {
  if (!ROOMS[id] || fadeDir !== 0 || pending) return;
  if (id === roomId) { showToast("Bạn đang ở đây rồi"); return; }
  pending = { id, spawn: ROOMS[id].spawn, ready: preloadRoom(id) }; fadeDir = 1;
}
function updateHud() {
  const li = levelInfo(me.xp);
  $("hud-name").textContent = me.name; $("hud-job").textContent = me.job || "";
  $("hud-test").hidden = !(me.testFunds && backend.testGrant);
  $("hud-room").textContent = ROOM_LABEL[roomId] || "";
  drawHudAvatar();
  $("hud-level").textContent = `Cấp ${li.level} · ${li.title}`;
  $("hud-xp").textContent = `${me.xp} / ${li.next} XP`;
  $("hud-rc").textContent = me.rc.toLocaleString("vi-VN");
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
function walkTo(c, x, y, onArrive = null) { standUp(c); [c.tx, c.ty] = nearestFree(roomId, x, y); c.onArrive = onArrive; c.stuck = 0; c.detour = 0; }
function doInteract(it) {
  if (it.kind === "door") { if (fadeDir) return; pending = { id: it.to, spawn: it.toSpawn, ready: preloadRoom(it.to) }; fadeDir = 1; return; }
  if (it.kind === "panel") { if (it.panel === "checkin") return openCheckin(); return panels.open(it.panel); }
  if (it.kind === "closed") return showToast("Chỗ này chưa mở cửa, sẽ có ở bản sau", true);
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
      else { c.say = NPC_LINES[Math.floor(Math.random() * NPC_LINES.length)]; c.sayUntil = now + 2400; }
    }
  }
  const off = c.driving ? (myVehicle()?.group === "car" ? 215 : 140) : 78, gx = c.x + (c.right ? -off : off), gy = c.y;
  c.petX += (gx - c.petX) * Math.min(1, dt * 4); c.petY += (gy - c.petY) * Math.min(1, dt * 4);
}

// ---------------------------------------------------------------- render
const charH = (c) => charHeight(roomId, c.y);
function nameTag(text, x, y, color, size = 14) {
  ctx.font = `bold ${size}px system-ui, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const w = Math.ceil(ctx.measureText(text).width) + 16;
  ctx.fillStyle = "rgba(18,23,46,.78)"; ctx.beginPath(); ctx.roundRect(Math.round(x - w / 2), y - 22, w, 22, 11); ctx.fill();
  ctx.fillStyle = color; ctx.fillText(text, x, y - 10.5);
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
const vehScale = (v, im, cellH) => ((VEH_LINE_H[v.line] || VEH_H[v.group] || 0.7) * cellH * VISIBLE) / im.naturalHeight;
// Saddle of a two-wheeler in its art (which faces left): [height above the ground, distance from the front], as shares of the sprite.
const SADDLE = { bike: [0.52, 0.72], scooter: [0.5, 0.66], moto: [0.66, 0.6] }, HIPS = 0.17;   // HIPS = hip line of the character cell above its feet
const SEAT_FRAC = 0.82;   // seated on a sofa / bench / chair: the figure is cut at the hips (legs hidden by the seat)
function drawVehicle(v, x, y, right, sc) {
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
      const vw = vi.naturalWidth * sc, vh = vi.naturalHeight * sc, car = v.group === "car";
      ctx.fillStyle = "rgba(0,0,0,.22)"; ctx.beginPath(); ctx.ellipse(x, y, vw * 0.45, 7, 0, 0, Math.PI * 2); ctx.fill();
      // Two-wheelers: the whole rider is drawn with the hips on the saddle and the bike is drawn over them, so the legs
      // sit behind the body work instead of being cut off. Cars: the driver is inside (a chibi head is as tall as the
      // whole car body, so it is not drawn through the window).
      const [sy, sx] = SADDLE[v.group] || SADDLE.scooter, dir = c.right ? 1 : -1, feet = y - vh * sy + h * HIPS, rx = x + dir * vw * (0.5 - sx);
      if (!car) drawActor(ctx, c.actor, c.look, rx, feet, h, c.right, false, now + c.t0);
      drawVehicle(v, x, y, c.right, sc);
      if (!car) drawActorPart(c, rx, feet, h, 1 - HIPS - 0.02, now);   // upper body again, in front of the tank and tail
      top = (car ? y - vh : Math.min(y - vh, feet - h * VISIBLE)) - 2;
    }
  } else if (c.sitting && c.atDesk) {
    // seated at a desk, seen from behind (art V5 pose 5); the chair back is a separate object drawn in front
    drawActor(ctx, c.actor, c.look, x, y, h, false, false, now + c.t0, true);
    if (!c.say || now >= c.sayUntil) return;   // the desk name plate already names them
    top = y - h * VISIBLE;
  } else if (c.sitting) {
    // sofa / bench / cafe chair: waist-up, lowered into the seat
    drawActorPart(c, x, y, h, SEAT_FRAC, now);
    top = y - h * VISIBLE;
  } else {
    ctx.fillStyle = "rgba(0,0,0,.2)"; ctx.beginPath(); ctx.ellipse(x, y, h * 0.2, h * 0.05, 0, 0, Math.PI * 2); ctx.fill();
    drawActor(ctx, c.actor, c.look, x, y, h, c.right, c.walking, now + c.t0);
  }
  nameTag(c.name, x, top - 4, c.npc ? "#fff" : "#ffcf5a");
  if (c.say && now < c.sayUntil) bubble(c.say, x, top - 30);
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
  const R = room(), map = getImg(`maps/${roomId}.webp`);
  const ww = worldW();
  ctx.setTransform(SC, 0, 0, SC, 0, 0);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
  camX += (Math.max(0, Math.min(ww - VW, player.x - VW / 2)) - camX) * 0.15;
  if (ww <= VW) camX = 0;
  ctx.save(); ctx.translate(-Math.round(camX), 0);
  if (map && roomId === "office") drawOfficeBg(map);
  else if (map && R.mirror) { ctx.drawImage(map, 0, 0, W, H); ctx.save(); ctx.translate(2 * W, 0); ctx.scale(-1, 1); ctx.drawImage(map, 0, 0, W, H); ctx.restore(); }   // 2-screen street: mirrored copy joins seamlessly
  else if (map) ctx.drawImage(map, 0, 0, W, H); else { ctx.fillStyle = "#223"; ctx.fillRect(0, 0, W, H); }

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
    if (h.kind !== "door" && h !== hover) continue;
    const cx = h.art != null ? h.at[0] : (h.hit[0] + h.hit[2]) / 2;
    if (cx < camX - 150 || cx > camX + VW + 150) continue;
    const cy = h.art != null ? h.at[1] - h.artH - 16 : Math.min(h.stand[1] - 150, (h.hit[1] + h.hit[3]) / 2);
    const tw = ctx.measureText(h.label).width + 18, bob = Math.sin(now / 300) * 3, ly = Math.max(60, cy) + bob;
    const lx = Math.max(camX + tw / 2 + 4, Math.min(camX + VW - tw / 2 - 4, cx));
    if (h !== hover && drawn.some((d) => lx - tw / 2 < d[2] + 4 && lx + tw / 2 > d[0] - 4 && Math.abs(ly - d[4]) < 30)) continue;   // two door labels never overlap
    drawn.push([lx - tw / 2, 0, lx + tw / 2, 0, ly]);
    ctx.fillStyle = h === hover ? "rgba(214,40,57,.95)" : "rgba(18,23,46,.8)"; ctx.beginPath(); ctx.roundRect(lx - tw / 2, ly - 14, tw, 28, 8); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.fillText(h.label, lx, ly);
    h._lbl = [lx - tw / 2, ly - 14, lx + tw / 2, ly + 14];
  }
  ctx.restore();
  if (fade > 0) { ctx.fillStyle = `rgba(0,0,0,${fade})`; ctx.fillRect(0, 0, VW, H); }
}
const vehicleArt = (id) => VEHICLES.find((v) => v.id === id);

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
      armed = false; hover = null; fishing = null; $("chat").hidden = roomId !== "cafe"; $("hud-room").textContent = ROOM_LABEL[roomId] || "";
    } else if (fadeDir < 0 && fade <= 0) { fade = 0; fadeDir = 0; pending = null; }
  }
  if (!fadeDir && !modalOpen() && !player.sitting) {   // walking up to a door takes you through it
    let best = null, bd = 1e9;
    for (const d of autoDoors(roomId)) { const dd = Math.hypot(player.x - d.stand[0], player.y - d.stand[1]); if (dd < bd) { bd = dd; best = d; } }
    if (!armed) { if (bd > 130) armed = true; } else if (best && bd < 40 && (player.walking || player.moving)) doInteract(best);
  }
  if (fishing && tickFishing(fishing, now) === "missed") stopFishing("Cá chạy mất rồi. Thả câu lại nhé", true);
  const near = !fadeDir && !modalOpen() && !fishing ? nearIt() : null, hintEl = $("hint");
  const txt = fishing ? (fishing.phase === "bite" ? "Kéo! Chạm màn hình hoặc bấm E" : "Chờ phao chìm rồi chạm để kéo…") : player.sitting && !fadeDir && !modalOpen() ? "Đứng dậy" : near ? near.label : "";
  if (hintEl.textContent !== txt) { hintEl.textContent = txt; hintEl.hidden = !txt; }
  hintEl.classList.toggle("fishing", !!fishing);   // keep the hint off the pond while fishing
  render(now);
  requestAnimationFrame(frame);
}
function preloadRoom(id) { return Promise.all([loadImg(`maps/${id}.webp`), ...ROOMS[id].objects.map((o) => loadImg(o.key + ".png")), ...(id === "house" ? homeObjects(me.equipped.home).map((o) => loadImg(o.key + ".png")) : []),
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
const closeWelcome = () => { $("welcome").hidden = true; try { localStorage.setItem("tred-world-welcomed", "1"); } catch { /* ignore */ } };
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
async function boot() {
  try {
    await Promise.all([loadRooms(), initActors()]);
    backend = createBackend({});
    users = await backend.listUsers();
    let id = null; try { id = localStorage.getItem(ME_KEY); } catch { /* ignore */ }
    me = users.find((u) => u.id === id) || users.find((u) => u.id === "thinh") || users[0];
    panels = new Panels($("panels"), {
      backend, me: () => me, refresh, toast: showToast,
      preview: (cv, look, actorId) => {
        const g = cv.getContext("2d"); const f = actorFrame(actorId, look, 0);
        g.clearRect(0, 0, cv.width, cv.height); if (f) g.drawImage(f, 0, 0, cv.width, cv.height);
      },
      actorOf: () => actorOf(me),
      currentRoom: () => roomId, travel, switchAccount,
      reset: () => { if (confirm("Xoá toàn bộ dữ liệu local và chơi lại?")) { backend.reset?.(); try { localStorage.removeItem(ME_KEY); localStorage.removeItem("tred-world-welcomed"); } catch { /* ignore */ } location.reload(); } },
    });
    await loadChars(); await loadGarden(); updateHud();
    taskBadge();
    await Promise.all([loadImg("maps/office.webp"), ...ROOMS.office.objects.map((o) => loadImg(o.key + ".png"))]);
  } catch (err) {
    $("error").textContent = "Không tải được game: " + err.message; $("error").hidden = false; console.error(err); return;
  }
  for (const [btn, name] of [["btn-tasks", "tasks"], ["btn-shop", "shop"], ["btn-wardrobe", "wardrobe"], ["btn-wallet", "wallet"], ["btn-map", "map"], ["btn-settings", "settings"]]) $(btn).addEventListener("click", () => panels.open(name));
  $("btn-checkin").addEventListener("click", openCheckin);
  $("btn-drive").addEventListener("click", toggleDrive);
  $("btn-office").addEventListener("click", () => runAction(() => backend.checkIn(me.id, "office"), `Vào ca At Office: +${CHECKIN.xp} XP`));
  $("btn-onsite").addEventListener("click", () => runAction(() => backend.checkIn(me.id, "onsite"), `Vào ca Onsite: +${CHECKIN.xp} XP`));
  $("btn-checkout").addEventListener("click", () => runAction(() => backend.checkOut(me.id), "Đã đóng ca"));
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
    e.preventDefault(); const v = $("chat-input").value.trim().slice(0, 80);
    if (v) { player.say = v.length > 40 ? v.slice(0, 40) + "…" : v; player.sayUntil = performance.now() + 4000; } $("chat-input").value = ""; $("chat-input").blur();
  });
  $("loading").hidden = true;
  requestAnimationFrame(frame);
  window.__game = { travel, refresh, interact: (id) => doInteract(room().hotspots.find((h) => h.id === id)), get player() { return player; }, get me() { return me; }, get roomId() { return roomId; }, backend, panels, ROOMS }; // debug hook for tests
}
boot();
