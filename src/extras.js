// Procedural placeholder art for pets and vehicles (replace with real sprites later).
export const TIER_COLORS = ["#9ca3af", "#60a5fa", "#34d399", "#f59e0b", "#a855f7"];

function hash(str) { let h = 0; for (const c of str) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }

// Pet follows the owner; colour derives from its id, size from its tier.
export function drawPet(g, pet, x, y, t, dir) {
  if (!pet) return;
  const tier = Number(pet.split(":")[1][0]) || 1, hue = hash(pet) % 360, s = 5 + tier;
  const bob = Math.round(Math.sin(t * 8) * 1);
  g.fillStyle = "rgba(0,0,0,.2)"; g.beginPath(); g.ellipse(x, y, s + 3, 2.5, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = `hsl(${hue} 55% 60%)`;
  g.fillRect(x - s, y - s - 4 + bob, s * 2, s + 2);                       // body
  g.fillRect(x + dir * s - (dir < 0 ? s - 1 : 0), y - s * 2 - 3 + bob, s, s);   // head
  g.fillRect(x + dir * (s + 1) - 1, y - s * 2 - 6 + bob, 3, 3);           // ear
  g.fillStyle = "#222"; g.fillRect(x + dir * (s + 3), y - s * 2 + bob, 2, 2); // eye
}

// Parked vehicle (street only). version colour from tier palette.
export function drawVehicle(g, id, x, y) {
  if (!id) return;
  const [, line, ver] = id.split(":");
  const col = TIER_COLORS[["classic", "touring", "sport", "signature"].indexOf(ver) + 0] || "#9ca3af";
  const car = ["toyota", "mercedes-benz", "porsche"].includes(line);
  const moto = ["kawasaki", "ducati", "bmw", "honda", "yamaha", "vespa"].includes(line);
  g.fillStyle = "rgba(0,0,0,.2)"; g.beginPath(); g.ellipse(x, y, car ? 34 : 18, 4, 0, 0, Math.PI * 2); g.fill();
  const wheel = (wx, r) => { g.fillStyle = "#111"; g.beginPath(); g.arc(wx, y - r, r, 0, Math.PI * 2); g.fill(); g.fillStyle = "#9ca3af"; g.fillRect(wx - 1, y - r - 1, 2, 2); };
  if (car) {
    g.fillStyle = col; g.fillRect(x - 32, y - 18, 64, 12); g.fillRect(x - 18, y - 28, 34, 12);
    g.fillStyle = "#bfe6f5"; g.fillRect(x - 15, y - 26, 12, 9); g.fillRect(x + 1, y - 26, 12, 9);
    wheel(x - 20, 6); wheel(x + 20, 6);
  } else {
    wheel(x - 14, 6); wheel(x + 14, 6);
    g.fillStyle = col;
    if (moto) { g.fillRect(x - 12, y - 16, 24, 8); g.fillRect(x + 8, y - 22, 4, 10); g.fillStyle = "#333"; g.fillRect(x - 8, y - 20, 12, 4); }
    else { g.fillRect(x - 14, y - 7, 28, 2); g.fillRect(x - 2, y - 20, 2, 14); g.fillRect(x + 10, y - 22, 2, 15); g.fillRect(x - 6, y - 22, 8, 2); }
  }
}
