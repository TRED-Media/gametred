// Day / night and weather for the outdoor rooms (cosmetic only). Time follows the VN clock; the weather is the same
// for everyone in the same 3-hour block (a hash of the VN date + block), rain about one block in five.
// URL overrides for testing: ?hour=0..23, ?weather=rain|clear.
const OUTDOOR = new Set(["street", "garden"]);
const q = new URLSearchParams(globalThis.location?.search || "");
const FORCE_H = q.has("hour") ? Number(q.get("hour")) : null, FORCE_W = q.get("weather");
export const vnClock = (ms) => { const d = new Date(ms + 7 * 3600e3); return d.getUTCHours() + d.getUTCMinutes() / 60; };
// 0 = full day, 1 = full night; dusk 17:00-19:00, dawn 5:00-6:30.
export function nightness(ms) {
  const h = FORCE_H ?? vnClock(ms);
  if (h >= 19 || h < 5) return 1;
  if (h >= 17) return (h - 17) / 2;
  if (h < 6.5) return 1 - (h - 5) / 1.5;
  return 0;
}
export function isRaining(ms) {
  if (FORCE_W) return FORCE_W === "rain";
  const d = new Date(ms + 7 * 3600e3), key = `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}-${Math.floor(d.getUTCHours() / 3)}`;
  let x = 2166136261; for (const c of key) { x ^= c.charCodeAt(0); x = Math.imul(x, 16777619) >>> 0; }
  return x % 5 === 0;
}
export const weatherOf = (ms) => ({ night: nightness(ms), rain: isRaining(ms) });
// Screen space, drawn over the world: sunset / night tint, glow around street lamps (world x list), rain.
export function drawAmbient(ctx, room, w, h, camX, lamps, wx, now) {
  if (!OUTDOOR.has(room)) return;
  const n = wx.night, warm = n > 0 && n < 1 ? Math.sin(n * Math.PI) : 0;
  if (warm) { ctx.fillStyle = `rgba(255,120,40,${0.16 * warm})`; ctx.fillRect(0, 0, w, h); }
  if (n > 0) {   // the painted sky is bright blue: darken it more than the street, then a few stars
    const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, `rgba(6,10,36,${0.8 * n})`); g.addColorStop(0.42, `rgba(10,16,48,${0.66 * n})`); g.addColorStop(1, `rgba(14,22,58,${0.5 * n})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    if (n > 0.6 && !wx.rain) { ctx.fillStyle = `rgba(255,255,240,${(n - 0.6) * 2})`; for (let i = 0; i < 40; i++) { const sx = ((i * 7919 + 13) % 997) / 997 * w, sy = 14 + ((i * 3571) % 541) / 541 * 160, tw = 0.6 + 0.4 * Math.sin(now / 600 + i); ctx.globalAlpha = tw; ctx.fillRect(sx, sy, 2, 2); } ctx.globalAlpha = 1; }
  }
  if (wx.rain) { ctx.fillStyle = "rgba(40,55,80,.22)"; ctx.fillRect(0, 0, w, h); }
  if (n > 0.3) {
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    for (const [x, y, r = 110, a = 0.55] of lamps) {   // street lamps, and lit shop windows (bigger, softer)
      const sx = x - camX; if (sx < -r || sx > w + r) continue;
      const g = ctx.createRadialGradient(sx, y, 4, sx, y, r); g.addColorStop(0, `rgba(255,214,120,${a * n})`); g.addColorStop(1, "rgba(255,214,120,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, y, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  if (wx.rain) {
    const t = now / 1000; ctx.strokeStyle = "rgba(200,220,255,.55)"; ctx.lineWidth = 1.5; ctx.beginPath();
    for (let i = 0; i < 140; i++) {
      const s = ((i * 7919) % 1000) / 1000, x = (s * (w + 80) + t * 60) % (w + 80) - 40, y = ((t * (520 + s * 260) + s * 900) % (h + 40)) - 20;
      ctx.moveTo(x, y); ctx.lineTo(x - 5, y + 16);
    }
    ctx.stroke();
    ctx.fillStyle = "rgba(220,235,255,.35)";   // splashes on the road
    for (let i = 0; i < 18; i++) { const s = ((i * 4271) % 1000) / 1000, k = (t * 2 + s * 5) % 1; ctx.beginPath(); ctx.ellipse(s * w, 440 + ((i * 37) % 160), 2 + k * 8, 1 + k * 2, 0, 0, Math.PI * 2); ctx.globalAlpha = 1 - k; ctx.fill(); }
    ctx.globalAlpha = 1;
  }
}
// Emotes: a big emoji that pops above the head with a little hop (local, cosmetic).
export const EMOTES = ["👋", "❤️", "😂", "👍", "🎉", "😮", "💃", "☕"];
export function emoteOffset(c, now) { if (!c.emote || now > c.emoteUntil) return 0; const t = (c.emoteUntil - now) / 2600; return c.emote === "💃" ? Math.abs(Math.sin(now / 120)) * 10 : t > 0.8 ? Math.sin((1 - t) / 0.2 * Math.PI) * 14 : 0; }
export function drawEmote(ctx, c, x, top, now) {
  if (!c.emote || now > c.emoteUntil) return;
  const t = 1 - (c.emoteUntil - now) / 2600, s = t < 0.12 ? t / 0.12 * 1.2 : t < 0.2 ? 1.2 - (t - 0.12) / 0.08 * 0.2 : 1, a = t > 0.85 ? (1 - t) / 0.15 : 1;
  ctx.save(); ctx.globalAlpha = a; ctx.translate(x, top - 34 - t * 14); ctx.scale(s, s);
  ctx.fillStyle = "rgba(255,255,255,.92)"; ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.fill();
  ctx.font = "30px system-ui, 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(c.emote, 0, 2);
  ctx.restore();
}
