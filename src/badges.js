// Rank badges and medal pieces, drawn with CSS/canvas (no art files needed) plus the existing UI icons as glyphs.
// Also the celebration overlay (confetti + card) for level up, rank up, new medals and the end-of-shift summary.
import { rankOf, MEDAL_TIERS } from "./achievements.js";
import { ASSET } from "./art.js";

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const TIER_CLASS = ["locked", "bronze", "silver", "gold"];

// Shield with the level number, coloured by rank.
export function rankBadge(level, size = 44) {
  const r = rankOf(level), b = el("span", "rank-badge rank-" + r.id);
  b.style.setProperty("--rk", r.color); b.style.setProperty("--rk-dark", r.dark); b.style.width = `${size}px`; b.style.height = `${Math.round(size * 1.12)}px`; b.style.fontSize = `${Math.round(size * 0.4)}px`;
  b.style.backgroundImage = `url(${ASSET}ui/rank_${r.id}.png)`; b.title = `Hạng ${r.name} · cấp ${level}`; b.append(el("b", "", String(level)));
  return b;
}
// Round medal: tier colour ring, icon in the middle, ribbon on top. Locked medals are grey; secret ones show "?".
export function medalEl(m, size = 64) {
  const secret = m.hidden && !m.tier, d = el("div", "medal " + TIER_CLASS[m.tier]);
  d.style.width = d.style.height = `${size}px`;
  d.append(el("i", "ribbon"));
  if (secret) d.append(el("b", "q", "?"));
  else { const im = el("img"); im.src = ASSET + m.icon + ".png"; im.alt = ""; d.append(im); }
  return d;
}
export function medalCard(m) {
  const secret = m.hidden && !m.tier, c = el("div", "medal-card" + (m.tier ? "" : " dim"));
  c.append(medalEl(m), el("b", "", secret ? "Huy chương bí mật" : m.name),
    el("span", "tier", m.tier ? MEDAL_TIERS[m.tier] : "Chưa đạt"),
    el("span", "muted", secret ? "Tự khám phá nhé" : m.next != null ? `${m.desc} · ${Math.min(m.value, m.next)}/${m.next}` : m.desc));
  if (!secret && m.next != null && m.steps.length > 1) { const bar = el("div", "mbar"), f = el("i"); f.style.width = `${Math.min(100, Math.round((m.value / m.next) * 100))}%`; bar.append(f); c.append(bar); }
  return c;
}
// Small level chip in front of a canvas name tag. Returns its width so the caller can make room for it.
export function drawRankChip(ctx, x, y, level) {
  const r = rankOf(level), t = String(level);
  ctx.font = "bold 11px system-ui, sans-serif"; const w = Math.max(20, ctx.measureText(t).width + 10);
  ctx.fillStyle = r.dark; ctx.beginPath(); ctx.roundRect(x, y - 19, w, 16, 8); ctx.fill();
  ctx.fillStyle = r.color; ctx.beginPath(); ctx.roundRect(x + 1.5, y - 17.5, w - 3, 13, 6.5); ctx.fill();
  ctx.fillStyle = r.dark; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(t, x + w / 2, y - 10.5);
  return w;
}

// ---- celebration overlay
let confettiRaf = 0;
function confetti(colors = ["#ffcf5a", "#ff4d5e", "#7dd3fc", "#a7f3d0", "#f0abfc"]) {
  cancelAnimationFrame(confettiRaf);
  let cv = document.getElementById("confetti");
  if (!cv) { cv = el("canvas"); cv.id = "confetti"; document.body.append(cv); }
  const dpr = Math.min(2, devicePixelRatio || 1); cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
  const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const bits = Array.from({ length: 140 }, () => ({ x: innerWidth / 2 + (Math.random() - 0.5) * 120, y: innerHeight * 0.35, vx: (Math.random() - 0.5) * 12, vy: -6 - Math.random() * 9, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.4, c: colors[Math.floor(Math.random() * colors.length)], w: 6 + Math.random() * 6 }));
  const t0 = performance.now();
  const step = (now) => {
    g.clearRect(0, 0, innerWidth, innerHeight);
    for (const b of bits) { b.vy += 0.32; b.vx *= 0.99; b.x += b.vx; b.y += b.vy; b.r += b.vr; g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.fillStyle = b.c; g.fillRect(-b.w / 2, -3, b.w, 6); g.restore(); }
    if (now - t0 < 3200) confettiRaf = requestAnimationFrame(step); else g.clearRect(0, 0, innerWidth, innerHeight);
  };
  confettiRaf = requestAnimationFrame(step);
}
// opts: { kicker, title, text, art (Element), items (Element[]), button, party }
const queue = []; let showing = false;
export function celebrate(opts) { queue.push(opts); if (!showing) next(); }
function next() {
  const o = queue.shift(); if (!o) { showing = false; return; }
  showing = true;
  const wrap = el("div", "modal celebrate"), box = el("div", "box");
  if (o.kicker) box.append(el("div", "kicker", o.kicker));
  if (o.art) { const a = el("div", "cel-art"); a.append(o.art); box.append(a); }
  box.append(el("h3", "", o.title)); if (o.text) box.append(el("p", "", o.text));
  if (o.items?.length) { const l = el("div", "cel-items"); l.append(...o.items); box.append(l); }
  // primary = just close; optional `action` = { label, run } is a second button (tapping outside never runs it)
  const btn = el("button", "primary", o.button || "Tuyệt vời"); btn.type = "button";
  const close = (act) => { wrap.remove(); o.onClose?.(); if (act) o.action.run(); next(); };
  btn.addEventListener("click", () => close(false)); wrap.addEventListener("pointerdown", (e) => { if (e.target === wrap) close(false); });
  const row = el("div", "cel-btns"); row.append(btn);
  if (o.action) { const b2 = el("button", "", o.action.label); b2.type = "button"; b2.addEventListener("click", () => close(true)); row.append(b2); }
  box.append(row); wrap.append(box); document.body.append(wrap); btn.focus();
  if (o.party !== false) confetti();
}
export const celebrating = () => showing;
