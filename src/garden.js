// Garden activities drawn by the game itself: vegetable plots and the fishing spot at the pond.
// Rules live in src/economy.js (plantSeed, waterPlot, harvestPlot, catchFish); this file only draws and times the mini-game.
import { getImg, loadImg, imgFailed } from "./art.js";
import { FISH } from "./catalog.js";

const TAU = Math.PI * 2;
const fmtLeft = (ms) => { const s = Math.ceil(ms / 1000); return s >= 60 ? `${Math.ceil(s / 60)} phút` : `${s} giây`; };
export const plotLabel = (st) => ({ empty: "Gieo hạt", dry: `Tưới ${st.seed?.name || ""}`.trim(), growing: `${st.seed?.name} · còn ${fmtLeft(st.left || 0)}`, ripe: `Thu hoạch ${st.seed?.name}` }[st.state]);

// One plot: soil bed (art V5.2) at (x, y) with the crop on it. `st` = plotState(); `hot` highlights the bed under the pointer.
// Bed and crop sprites share the world anchor (README V5.2): bed anchor (128,220), crop root (128,246), both drawn at scale PK.
const PK = 0.39;
function sprite(ctx, rel, x, y, ax, ay, k) { const im = getImg(rel); if (!im) return false; ctx.drawImage(im, x - ax * k, y - ay * k, im.naturalWidth * k, im.naturalHeight * k); return true; }
export function cropStage(st) { return st.state === "ripe" ? 3 : st.state === "growing" ? (st.progress < 0.3 ? 0 : st.progress < 0.65 ? 1 : 2) : 0; }
export function drawPlot(ctx, x, y, st, now, hot) {
  const wet = st.state === "growing" || st.state === "ripe";
  ctx.save();
  if (hot) { ctx.strokeStyle = "#ffcf5a"; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(x, y - 2, 48, 15, 0, 0, TAU); ctx.stroke(); }
  sprite(ctx, wet ? "g52/plot_wet.png" : "g52/plot_dry.png", x, y - 4, 128, 220, PK);
  if (st.state !== "empty") {
    const im = getImg(st.seed.stages[cropStage(st)] + ".png");
    if (im) {
      const sway = st.state === "ripe" ? Math.sin(now / 420 + x) * 0.03 : 0;
      ctx.translate(x, y - 4); ctx.rotate(sway); ctx.drawImage(im, -128 * PK, -246 * PK, im.naturalWidth * PK, im.naturalHeight * PK);
    }
  }
  ctx.restore();
}
// Status icon above a plot: water drop (needs water), progress ring (growing), star (ready).
export function drawPlotBadge(ctx, x, y, st, now) {
  if (st.state === "empty") {   // "+" so an empty bed reads as tappable on touch screens
    ctx.save(); ctx.translate(x, y - 30 + Math.sin(now / 300 + x) * 2); ctx.fillStyle = "rgba(18,23,46,.8)"; ctx.beginPath(); ctx.arc(0, 0, 12, 0, TAU); ctx.fill();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(5, 0); ctx.moveTo(0, -5); ctx.lineTo(0, 5); ctx.stroke(); ctx.restore(); return;
  }
  const by = y - (st.state === "ripe" ? 96 : 58) + Math.sin(now / 300 + x) * 3;
  ctx.save(); ctx.translate(x, by);
  ctx.fillStyle = "rgba(18,23,46,.85)"; ctx.beginPath(); ctx.arc(0, 0, 14, 0, TAU); ctx.fill();
  if (st.state === "dry") {
    ctx.fillStyle = "#4fb7ff"; ctx.beginPath(); ctx.moveTo(0, -9); ctx.bezierCurveTo(8, 0, 7, 9, 0, 9); ctx.bezierCurveTo(-7, 9, -8, 0, 0, -9); ctx.fill();
  } else if (st.state === "growing") {
    ctx.strokeStyle = "#3a456e"; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, 8, 0, TAU); ctx.stroke();
    ctx.strokeStyle = "#6ddc5a"; ctx.beginPath(); ctx.arc(0, 0, 8, -Math.PI / 2, -Math.PI / 2 + TAU * st.progress); ctx.stroke();
  } else {
    ctx.fillStyle = "#ffcf5a"; ctx.beginPath();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 4.5 : 10, a = -Math.PI / 2 + (i * Math.PI) / 5; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

// ---- fish art: V5.2 sprites (side view, facing left). Unknown fish are drawn as a dark silhouette. ----
const sil = new Map();
function silhouette(rel, im) {
  let c = sil.get(rel);
  if (!c) { c = document.createElement("canvas"); c.width = im.naturalWidth; c.height = im.naturalHeight; const q = c.getContext("2d"); q.drawImage(im, 0, 0); q.globalCompositeOperation = "source-in"; q.fillStyle = "#39416b"; q.fillRect(0, 0, c.width, c.height); sil.set(rel, c); }
  return c;
}
// Draws the fish centred at (cx, cy); `len` = body length in px. Sprites load lazily, so a late load redraws onto the same canvas.
export function drawFish(g, fish, cx, cy, len, known = true) {
  const f = typeof fish === "string" ? FISH.find((q) => q.id === fish) : fish, rel = f.art + ".png";
  if (imgFailed(rel)) return drawFishPlain(g, f, cx, cy, len, known);
  const im = getImg(rel);
  if (!im) { const tag = g.canvas.__fish = {}; loadImg(rel).then(() => { if (g.canvas.__fish === tag) drawFish(g, f, cx, cy, len, known); }); return; }
  const k = len / 222;   // sprite body is 222 px of its 256 px cell
  g.drawImage(known ? im : silhouette(rel, im), cx - 128 * k, cy - 128 * k, im.naturalWidth * k, im.naturalHeight * k);
}
// Fallback when a sprite fails to load: procedural fish.
function drawFishPlain(g, fish, cx, cy, len, known = true) {
  const f = typeof fish === "string" ? FISH.find((q) => q.id === fish) : fish, h = len * 0.36;
  g.save(); g.translate(cx, cy);
  const body = known ? f.color : "#39416b", line = known ? "#1b2038" : "#2a3157";
  g.lineWidth = Math.max(1.5, len / 40); g.strokeStyle = line; g.lineJoin = "round";
  g.fillStyle = body;   // tail
  g.beginPath(); g.moveTo(len * 0.3, 0); g.lineTo(len * 0.52, -h * 0.75); g.lineTo(len * 0.44, 0); g.lineTo(len * 0.52, h * 0.75); g.closePath(); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(-len * 0.1, -h * 0.5); g.lineTo(len * 0.1, -h * (f.rarity >= 3 ? 1.05 : 0.85)); g.lineTo(len * 0.2, -h * 0.4); g.closePath(); g.fill(); g.stroke();   // dorsal fin
  g.beginPath(); g.ellipse(0, 0, len * 0.38, h * 0.55, 0, 0, TAU); g.fill(); g.stroke();   // body
  if (known) {
    g.save(); g.beginPath(); g.ellipse(0, 0, len * 0.38, h * 0.55, 0, 0, TAU); g.clip();
    g.fillStyle = "rgba(255,255,255,.45)"; g.beginPath(); g.ellipse(0, h * 0.42, len * 0.4, h * 0.3, 0, 0, TAU); g.fill();   // belly
    if (f.id === "koi") { g.fillStyle = "#fff"; for (const [x, y, r] of [[-0.12, -0.12, 0.1], [0.1, 0.08, 0.09], [0.24, -0.1, 0.06]]) { g.beginPath(); g.arc(len * x, h * y * 3, len * r, 0, TAU); g.fill(); } }
    if (f.rarity >= 2) { g.strokeStyle = "rgba(0,0,0,.18)"; g.lineWidth = 1; for (let i = -2; i <= 3; i++) { g.beginPath(); g.arc(len * 0.08 * i, 0, h * 0.5, -0.9, 0.9); g.stroke(); } }   // scales
    g.restore();
    g.fillStyle = "#fff"; g.beginPath(); g.arc(-len * 0.24, -h * 0.12, h * 0.15, 0, TAU); g.fill();
    g.fillStyle = "#12172e"; g.beginPath(); g.arc(-len * 0.25, -h * 0.12, h * 0.08, 0, TAU); g.fill();
    g.strokeStyle = line; g.lineWidth = Math.max(1, len / 60); g.beginPath(); g.arc(-len * 0.12, 0, h * 0.34, -1, 1); g.stroke();   // gill
    g.fillStyle = body; g.beginPath(); g.moveTo(-len * 0.04, h * 0.2); g.lineTo(len * 0.1, h * 0.62); g.lineTo(len * 0.12, h * 0.22); g.closePath(); g.fill(); g.stroke();
  }
  g.restore();
}

// ---- fishing mini-game: cast -> wait for the bite -> tap inside the window -> catch ----
export const BITE_WINDOW = 1100;   // ms to react
export function startFishing(now) { return { phase: "wait", t0: now, biteAt: now + 1600 + Math.random() * 3200 }; }
// Advance the state; returns "missed" when the bite window closed without a tap.
export function tickFishing(f, now) {
  if (f.phase === "wait" && now >= f.biteAt) { f.phase = "bite"; f.until = now + BITE_WINDOW; }
  else if (f.phase === "bite" && now > f.until) return "missed";
  return null;
}
// Rod, line and float (art V5.2). (hx, hy) = the angler's hand, (bx, by) = float position on the water.
// The rod sprite points up-left with its grip at (311,338) and tip at (57,30); the angler faces right, so it is mirrored.
const ROD = { grip: [311, 338], tip: [57, 30], k: 0.3 };
export function drawFishing(ctx, f, hx, hy, bx, by, now) {
  const { grip, tip, k } = ROD, tipX = hx + (grip[0] - tip[0]) * k, tipY = hy - (grip[1] - tip[1]) * k, bite = f.phase === "bite";
  const dip = bite ? 5 + Math.sin(now / 45) * 3 : Math.sin(now / 420) * 1.5, wy = by + dip, rod = getImg("g52/rod_bamboo.png");
  ctx.save(); ctx.lineCap = "round";
  if (rod) {
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(bite ? Math.sin(now / 50) * 0.035 : 0); ctx.scale(-k, k); ctx.translate(-grip[0], -grip[1]); ctx.drawImage(rod, 0, 0); ctx.restore();
  } else { ctx.strokeStyle = "#5a3a1c"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(tipX, tipY); ctx.stroke(); }
  ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(tipX, tipY); ctx.quadraticCurveTo((tipX + bx) / 2, tipY + 30, bx, wy - 14); ctx.stroke();
  const rip = ((now - f.t0) % 1400) / 1400, ripple = getImg("g52/water_ripple.png");   // ripple
  if (ripple) { const s = (bite ? 0.2 : 0.12) + rip * (bite ? 0.2 : 0.1); ctx.globalAlpha = 1 - rip; ctx.drawImage(ripple, bx - 192 * s, by + 2 - 192 * s, 384 * s, 384 * s); ctx.globalAlpha = 1; }
  const bob = getImg("g52/bobber_basic.png"), kb = 0.11;
  if (bob) { ctx.save(); ctx.beginPath(); ctx.rect(bx - 40, wy - 80, 80, 80); ctx.clip(); ctx.drawImage(bob, bx - 192 * kb, wy - 255 * kb, 384 * kb, 384 * kb); ctx.restore(); }
  else { ctx.fillStyle = "#fff"; ctx.strokeStyle = "#1b2038"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(bx, wy - 3, 5.5, 0, TAU); ctx.fill(); ctx.stroke(); ctx.fillStyle = "#d62839"; ctx.beginPath(); ctx.arc(bx, wy - 3, 5.5, Math.PI, TAU); ctx.fill(); ctx.stroke(); }
  if (bite) {
    const splash = getImg("g52/water_splash.png"), sig = getImg("g52/bite_effect.png"), pulse = 1 + Math.sin(now / 60) * 0.12;
    if (splash) { const s = 0.2 * pulse; ctx.drawImage(splash, bx - 192 * s, wy - 192 * s + 4, 384 * s, 384 * s); }
    if (sig) { const s = 0.2 * pulse; ctx.drawImage(sig, bx - 192 * s, wy - 38 - 192 * s, 384 * s, 384 * s); }
    ctx.translate(bx, by - 74); ctx.scale(pulse, pulse);
    ctx.fillStyle = "#d62839"; ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 17, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#fff"; ctx.font = "bold 24px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("!", 0, 1);
  }
  ctx.restore();
}
