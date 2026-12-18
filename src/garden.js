// Garden activities drawn by the game itself: vegetable plots and the fishing spot at the pond.
// Rules live in src/economy.js (plantSeed, waterPlot, harvestPlot, catchFish); this file only draws and times the mini-game.
import { getImg } from "./art.js";
import { sizeOf } from "./world.js";
import { FISH } from "./catalog.js";

const TAU = Math.PI * 2;
const fmtLeft = (ms) => { const s = Math.ceil(ms / 1000); return s >= 60 ? `${Math.ceil(s / 60)} phút` : `${s} giây`; };
export const plotLabel = (st) => ({ empty: "Gieo hạt", dry: `Tưới ${st.seed?.name || ""}`.trim(), growing: `${st.seed?.name} · còn ${fmtLeft(st.left || 0)}`, ripe: `Thu hoạch ${st.seed?.name}` }[st.state]);

// One plot: a soil bed at (x, y) with the crop on it. `st` = plotState(); `hot` highlights the bed under the pointer.
export function drawPlot(ctx, x, y, st, now, hot) {
  const wet = st.state === "growing" || st.state === "ripe";
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,.18)"; ctx.beginPath(); ctx.ellipse(x, y + 3, 46, 13, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = wet ? "#4a2f1c" : "#7a5334"; ctx.strokeStyle = hot ? "#ffcf5a" : "#33200f"; ctx.lineWidth = hot ? 3 : 2;
  ctx.beginPath(); ctx.ellipse(x, y - 4, 42, 13, 0, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = wet ? "#35200f" : "#5d3d24"; ctx.lineWidth = 2;   // furrows
  for (const dx of [-20, 0, 20]) { ctx.beginPath(); ctx.ellipse(x + dx, y - 4, 7, 9, 0, 0.2, Math.PI - 0.2); ctx.stroke(); }
  if (st.state === "empty") { ctx.restore(); return; }
  const p = st.state === "ripe" ? 1 : st.state === "dry" ? 0 : st.progress, img = getImg(st.seed.art + ".png");
  if (p < 0.25 || !img) {   // sprout
    const k = 0.7 + p * 2;
    ctx.strokeStyle = "#2f7d32"; ctx.lineWidth = 3; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(x, y - 6); ctx.lineTo(x, y - 6 - 12 * k); ctx.stroke();
    ctx.fillStyle = "#58b947"; ctx.strokeStyle = "#1f5a24"; ctx.lineWidth = 1.5;
    for (const d of [-1, 1]) { ctx.beginPath(); ctx.ellipse(x + d * 7 * k, y - 8 - 12 * k, 7 * k, 3.6 * k, d * -0.5, 0, TAU); ctx.fill(); ctx.stroke(); }
  } else {
    const [w, h] = sizeOf(st.seed.art, 0.8 * (0.35 + 0.65 * p)), sway = st.state === "ripe" ? Math.sin(now / 420 + x) * 0.03 : 0;
    ctx.translate(x, y - 2); ctx.rotate(sway); ctx.drawImage(img, -w / 2, -h, w, h);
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

// ---- fish art (procedural, so every fish has a picture without new asset files) ----
export function drawFish(g, fish, cx, cy, len, known = true) {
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
// Rod, line and float. (hx, hy) = the angler's hand, (bx, by) = float position on the water.
export function drawFishing(ctx, f, hx, hy, bx, by, now) {
  const tipX = hx + 58, tipY = hy - 64, bite = f.phase === "bite";
  const dip = bite ? 5 + Math.sin(now / 45) * 3 : Math.sin(now / 420) * 1.5;
  ctx.save(); ctx.lineCap = "round";
  ctx.strokeStyle = "#5a3a1c"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(tipX, tipY); ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(tipX, tipY); ctx.quadraticCurveTo((tipX + bx) / 2, tipY + 30, bx, by + dip - 8); ctx.stroke();
  const rip = ((now - f.t0) % 1400) / 1400;   // ripple
  ctx.strokeStyle = `rgba(255,255,255,${0.6 * (1 - rip)})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(bx, by + 2, 6 + rip * (bite ? 22 : 12), 2 + rip * (bite ? 7 : 4), 0, 0, TAU); ctx.stroke();
  ctx.fillStyle = "#fff"; ctx.strokeStyle = "#1b2038"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(bx, by + dip - 3, 5.5, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#d62839"; ctx.beginPath(); ctx.arc(bx, by + dip - 3, 5.5, Math.PI, TAU); ctx.fill(); ctx.stroke();
  if (bite) {
    const s = 1 + Math.sin(now / 60) * 0.12;
    ctx.translate(bx, by - 44); ctx.scale(s, s);
    ctx.fillStyle = "#d62839"; ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 17, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#fff"; ctx.font = "bold 24px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("!", 0, 1);
  }
  ctx.restore();
}
