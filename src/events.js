// Seasonal decoration (cosmetic only: no reward, no price). Dates are VN calendar days; lunar festivals are listed per year.
// `?event=xmas|tet|trungthu` in the URL forces one for testing.
import { vnDay } from "./progress.js";

export const EVENTS = [
  { id: "xmas", name: "Giáng sinh và năm mới", yearly: ["12-15", "01-05"], lights: ["#ff4d5e", "#ffcf5a", "#58d68d", "#7dd3fc"], fall: "snow" },
  { id: "tet", name: "Tết Nguyên đán", dates: { 2027: ["01-30", "02-14"], 2028: ["01-19", "02-03"], 2029: ["02-06", "02-20"] }, lantern: "#d62839", fall: "mai" },
  { id: "trungthu", name: "Trung thu", dates: { 2027: ["09-08", "09-16"], 2028: ["09-26", "10-04"], 2029: ["09-15", "09-23"] }, lantern: "#ffb703", fall: null },
];
const OUTDOOR = new Set(["street", "garden"]);
export function activeEvent(now, force) {
  if (force) return EVENTS.find((e) => e.id === force) || null;
  const day = vnDay(new Date(now)), y = Number(day.slice(0, 4)), md = day.slice(5);
  for (const e of EVENTS) {
    if (e.yearly) { const [a, b] = e.yearly; if (a <= b ? md >= a && md <= b : md >= a || md <= b) return e; }
    const r = e.dates?.[y]; if (r && md >= r[0] && md <= r[1]) return e;
  }
  return null;
}
// World space, behind characters: string lights or lanterns along the top of the room.
export function drawEventBack(ctx, e, room, worldW, now) {
  if (e.lights) {
    const y0 = 70, sag = 26;
    ctx.strokeStyle = "rgba(30,40,30,.8)"; ctx.lineWidth = 2; ctx.beginPath();
    for (let x = 0; x <= worldW; x += 8) { const t = (x % 240) / 240; ctx.lineTo(x, y0 + Math.sin(t * Math.PI) * sag); } ctx.stroke();
    for (let x = 20, i = 0; x < worldW; x += 40, i++) {
      const t = (x % 240) / 240, y = y0 + Math.sin(t * Math.PI) * sag + 6, on = (Math.floor(now / 500) + i) % 3 !== 0, c = e.lights[i % e.lights.length];
      if (on) { ctx.fillStyle = c + "55"; ctx.beginPath(); ctx.arc(x, y + 4, 11, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = on ? c : "#555"; ctx.beginPath(); ctx.ellipse(x, y + 4, 4.5, 6.5, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (e.lantern) {
    for (let x = 120, i = 0; x < worldW; x += 260, i++) {
      const sway = Math.sin(now / 700 + i) * 0.06, y = 60 + (i % 2) * 16;
      ctx.save(); ctx.translate(x, 0); ctx.rotate(sway);
      ctx.strokeStyle = "#5a3b1a"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, y); ctx.stroke();
      ctx.fillStyle = e.lantern + "40"; ctx.beginPath(); ctx.arc(0, y + 24, 34, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = e.lantern; ctx.beginPath(); ctx.ellipse(0, y + 24, 20, 24, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#f6c453"; ctx.fillRect(-10, y - 2, 20, 6); ctx.fillRect(-10, y + 46, 20, 6);
      ctx.strokeStyle = "rgba(0,0,0,.25)"; ctx.lineWidth = 1.5; for (const k of [-10, 0, 10]) { ctx.beginPath(); ctx.ellipse(0, y + 24, Math.abs(k) || 1, 23, 0, 0, Math.PI * 2); ctx.stroke(); }
      ctx.strokeStyle = "#f6c453"; ctx.beginPath(); ctx.moveTo(0, y + 52); ctx.lineTo(0, y + 70); ctx.stroke();
      ctx.restore();
    }
  }
}
// Screen space, in front: falling snow or apricot-blossom petals, outdoors only.
export function drawEventFront(ctx, e, room, viewW, now) {
  if (!e.fall || !OUTDOOR.has(room)) return;
  const n = 46, t = now / 1000;
  for (let i = 0; i < n; i++) {
    const seed = (i * 9301 + 49297) % 233280 / 233280, sp = 30 + seed * 40;
    const x = ((seed * viewW * 1.3 + Math.sin(t * 0.8 + i) * 30 + t * 12) % (viewW + 40)) - 20, y = ((t * sp + seed * 700) % 660) - 20;
    if (e.fall === "snow") { ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.beginPath(); ctx.arc(x, y, 2 + seed * 2.5, 0, Math.PI * 2); ctx.fill(); }
    else { ctx.save(); ctx.translate(x, y); ctx.rotate(t + i); ctx.fillStyle = "#ffd23f"; for (let k = 0; k < 5; k++) { ctx.rotate(Math.PI * 0.4); ctx.beginPath(); ctx.ellipse(0, -4, 2.4, 4, 0, 0, Math.PI * 2); ctx.fill(); } ctx.fillStyle = "#c0392b"; ctx.beginPath(); ctx.arc(0, 0, 1.6, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
  }
}
