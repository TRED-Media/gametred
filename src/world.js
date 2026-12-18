// Room definitions for art V2. Logical canvas 1254x621 = map image size. Object lists come from
// assets/v2/rooms.json ([key, x, y, maxW, maxH], anchored bottom-centre). Portals, sit spots, walk bounds and
// foot colliders are ours: the art pack has none (coordinates measured by the QA pass, see docs/ASSET_QA.md).
import { ASSET } from "./art.js";
import { GEAR_ART, COLOR_HUES, TIERS } from "./catalog.js";

export const W = 1254;
export const H = 621;
export const PLAYER_H = 153;

// hit = [x0,y0,x1,y1] clickable area; stand = where the player walks to before the action runs.
const door = (id, label, hit, stand, to, toSpawn, labelAt) => ({ id, kind: "door", label, hit, stand, to, toSpawn, labelAt });
const sit = (id, stand, sortY, dir, hit) => ({ id, kind: "sit", label: "Ngồi", hit, stand, sortY, dir });
const panel = (id, label, hit, stand, p) => ({ id, kind: "panel", label, hit, stand, panel: p });

// bounds = walkable rect [x0,y0,x1,y1] for the feet; blocks = foot colliders [x0,y0,x1,y1].
// depth = optional [yTop, heightAtTop, yBottom, heightAtBottom] character scale by depth.
export const ROOMS = {
  // Art V5 layout (tools/layout_rooms.py, approved re-layout): back row against the wall, a clear walking lane in the middle,
  // low items in front. Doors: the way back is on the left edge, the way on is on the right edge. Foot colliders for
  // furniture are derived from rooms.json in loadRooms(); `blocks` here only holds extra walls.
  office: {
    title: "Văn phòng", spawn: [600, 520], bounds: [40, 420, 1215, 612], blocks: [],
    hotspots: [
      door("to-street", "Ra phố", [20, 200, 130, 440], [80, 432], "street", [150, 440]),
      door("to-studio", "Xuống Studio", [1140, 200, 1254, 440], [1195, 432], "studio", [110, 420]),
      panel("checkin", "Chấm công", [270, 330, 400, 470], [330, 492], "checkin"),
      sit("chair", [930, 492], 492, -1, [890, 400, 970, 500]),
    ],
  },
  studio: {
    title: "Studio", spawn: [110, 420], bounds: [30, 400, 1225, 612], blocks: [],
    hotspots: [
      door("to-office", "Văn phòng", [20, 190, 130, 420], [75, 412], "office", [1195, 440]),
      door("to-warehouse", "Kho", [1140, 190, 1254, 420], [1195, 412], "warehouse", [110, 450]),
    ],
  },
  street: {
    title: "Đường phố", spawn: [150, 440], bounds: [20, 422, 2488, 610], depth: [420, 72, 610, 118], worldW: 2508, mirror: true, blocks: [],
    hotspots: [
      door("to-office", "Văn phòng T-RED", [40, 180, 260, 420], [150, 432], "office", [80, 440]),
      door("to-cafe", "Quán cà phê", [300, 180, 520, 420], [410, 432], "cafe", [110, 470]),
      door("to-shop", "RED Store", [560, 180, 780, 420], [670, 432], "shop", [110, 450]),
      door("to-house", "Nhà", [820, 180, 1040, 420], [930, 432], "house", [110, 490]),
      door("to-garden", "Vườn", [2400, 300, 2508, 440], [2450, 436], "garden", [110, 500]),
      sit("bench", [1110, 440], 440, -1, [1060, 380, 1160, 445]),
    ],
  },
  cafe: {
    title: "Quán cà phê", spawn: [110, 470], bounds: [40, 440, 1215, 612], blocks: [],
    hotspots: [
      door("to-street", "Ra phố", [20, 210, 130, 440], [80, 452], "street", [410, 440]),
      sit("chair-1", [625, 542], 542, -1, [600, 460, 650, 545]),
      sit("chair-2", [825, 602], 602, -1, [800, 520, 850, 605]),
      sit("chair-3", [1025, 542], 542, -1, [1000, 460, 1050, 545]),
      sit("loveseat", [1110, 470], 434, 1, [1050, 340, 1170, 460]),
    ],
  },
  house: {
    title: "Nhà", spawn: [110, 490], bounds: [40, 460, 1215, 612], blocks: [[689, 430, 851, 506]],   // home desk + chair
    hotspots: [
      door("to-street", "Ra phố", [20, 230, 130, 460], [80, 472], "street", [930, 440]),
      panel("wardrobe", "Tủ đồ", [320, 260, 440, 455], [380, 478], "wardrobe"),
      sit("sofa", [600, 598], 606, -1, [530, 520, 670, 606]),
      Object.assign(sit("desk-home", [770, 482], 490, -1, [690, 310, 850, 506]), { label: "Bàn máy tính", approach: [770, 518], exit: [770, 518] }),
    ],
  },
  garden: {
    title: "Vườn", spawn: [110, 500], bounds: [40, 470, 1215, 612], blocks: [],
    hotspots: [
      door("to-street", "Ra phố", [20, 240, 130, 470], [80, 482], "street", [2400, 440]),
      sit("bench", [270, 528], 532, -1, [220, 470, 320, 535]),
    ],
  },
  shop: {
    title: "RED Store", spawn: [110, 450], bounds: [40, 420, 1215, 612], blocks: [],
    hotspots: [
      door("to-street", "Ra phố", [20, 190, 130, 420], [80, 432], "street", [670, 440]),
      panel("shop", "Cửa hàng", [160, 330, 290, 450], [220, 470], "shop"),
    ],
  },
  warehouse: {
    title: "Kho", spawn: [110, 450], bounds: [40, 450, 1215, 612], blocks: [],
    hotspots: [door("to-studio", "Studio", [20, 220, 130, 450], [80, 462], "studio", [1195, 430])],
  },
};

// Door art V5 (assets/v2/doors/d<N>.png): [art, x, bottomY, height]. Doors stand on the back wall at the room edges.
const DOOR_ART = {
  "office:to-street": [0, 75, 412, 200], "office:to-studio": [0, 1195, 412, 200],
  "studio:to-office": [1, 75, 392, 200], "studio:to-warehouse": [2, 1195, 392, 200],
  "warehouse:to-studio": [8, 75, 442, 200], "cafe:to-street": [3, 75, 432, 205],
  "house:to-street": [6, 75, 452, 200], "garden:to-street": [7, 75, 462, 215],
  "shop:to-street": [5, 75, 412, 200], "street:to-garden": [4, 2450, 434, 230],
};
for (const [k, [n, x, y, ht]] of Object.entries(DOOR_ART)) { const [r, id] = k.split(":"); const h = ROOMS[r].hotspots.find((q) => q.id === id); if (h) { h.art = n; h.at = [x, y]; h.artH = ht; } }

export async function loadRooms() {
  const res = await fetch(ASSET + "rooms.json");
  if (!res.ok) throw new Error("rooms.json: HTTP " + res.status);
  const data = await res.json();
  for (const [id, [, objects]] of Object.entries(data)) {
    const R = ROOMS[id];
    R.objects = objects.map(([key, x, y, w, h, flags = ""]) => {
      const z = /z=(\d+)/.exec(flags);
      return { key, x, y, w, h, z: z ? Number(z[1]) : y, nb: /\bnb\b/.test(flags) };
    });
    R.blocks = [...(R.blocks || []), ...R.objects.filter((o) => !o.nb).map(footprint)];
  }
  return ROOMS;
}
// Foot collider of a floor object: a band along its base, a little narrower than the art.
export const footprint = (o) => { const d = Math.min(36, Math.max(10, o.h * 0.2)); return [o.x - o.w * 0.42, o.y - d, o.x + o.w * 0.42, o.y + 3]; };

// Personal desk: chair tucked behind the desk (the seated person faces the viewer), monitor and PC case ON the desk top.
// All sizes in px at DESK_SCALE; `by` = desk front-bottom line. Missing items fall back to tier 1.
export function deskObjects(home = {}, cx, by, k) {
  const out = [], tier = (slot) => { const v = home[slot] || (["chair", "desk", "monitor", "pccase"].includes(slot) ? TIERS[0].id : null); if (!v) return null; const [id, c = "0"] = v.split(":"), ti = TIERS.findIndex((t) => t.id === id); return ti < 0 ? null : { ti, hue: ti >= 4 ? 0 : COLOR_HUES[Number(c)] || 0 }; };
  const put = (slot, x, bottom, w, h, z) => { const t = tier(slot); if (!t) return; const [dir, name] = GEAR_ART[slot]; out.push({ key: `${dir}/${name}_${t.ti + 1}`, x, y: bottom, w, h, z, hue: t.hue }); };
  // Art V5: the desk faces the wall (12 o'clock); the player sits in front of it seen from behind, the chair back is drawn last.
  const top = by - 128 * k;                                                     // desk surface line
  put("desk", cx, by, 267 * k, 133 * k, by - 40);
  put("monitor", cx - 8, top + 6, 120 * k, 93 * k, by - 39);                    // behind the player's head, visible above it
  put("pccase", cx + 78 * k, top + 6, 70 * k, 74 * k, by - 38);
  put("pcacc", cx - 82 * k, top + 6, 50 * k, 50 * k, by - 37);
  put("decor", cx + 120 * k, top + 6, 44 * k, 50 * k, by - 37);
  put("chair", cx, by + 30, 80 * k, 66 * k, by + 36);                            // in front of the seated player
  return out;
}

// ---- Office: lobby (original map) + one 880 px work bay per 4 staff (one desk row against the window) + a meeting bay at the end.
// Each staff member has a personal desk; adding a user adds a desk.
export const OFFICE_SPLIT = 1180, BAY = 880, BAY_SRC = 300, BAY_CAP = 4, DESK_SCALE = 0.75;   // bay = 4 window panes (mullion x=300..1180 of the V5 map)
let officeBase = null;
export const NO_DESK = new Set(["khach"]);   // guests do not get a personal desk
export function layoutOffice(all) {
  const R = ROOMS.office, users = all.filter((u) => !NO_DESK.has(u.id));
  if (!officeBase) officeBase = { objects: R.objects, blocks: R.blocks, hotspots: R.hotspots, bounds: R.bounds };
  const B = officeBase, staffBays = Math.max(1, Math.ceil(users.length / BAY_CAP)), bays = staffBays + 1, ext = BAY * bays;
  const sx = (x) => (x >= OFFICE_SPLIT ? x + ext : x);
  R.ext = ext; R.bays = bays; R.worldW = W + ext;
  R.bounds = [B.bounds[0], B.bounds[1], B.bounds[2] + ext, B.bounds[3]];
  R.objects = B.objects.map((o) => ({ ...o, x: sx(o.x) }));
  const rect = ([a, b, c, d]) => (a < OFFICE_SPLIT && c >= OFFICE_SPLIT ? [[a, b, OFFICE_SPLIT, d], [OFFICE_SPLIT + ext, b, c + ext, d]] : [[sx(a), b, sx(c), d]]);
  R.blocks = B.blocks.flatMap(rect);
  // generated furniture: a plant between desks 2 and 3 of each bay, and the meeting bay (whiteboard, screen, meeting table)
  const extra = [];
  const put = (key, x, y, w, h, nb = false) => extra.push({ key, x, y, w, h, z: y, nb });
  for (let b = 0; b < staffBays; b++) put("decor/plant", OFFICE_SPLIT + b * BAY + BAY / 2, 432, 64, 60);
  const mb = OFFICE_SPLIT + staffBays * BAY;
  put("hq/board", mb + 150, 412, 121, 120); put("hq/screen", mb + 440, 412, 126, 130); put("hq/meeting_table", mb + 440, 560, 120, 110);
  put("hq/cabinet", mb + 680, 412, 143, 150); put("hq/ficus", mb + 800, 412, 117, 150);
  R.objects.push(...extra);
  R.blocks.push(...extra.filter((o) => !o.nb).map(footprint));
  R.hotspots = B.hotspots.map((h) => ({ ...h, hit: [sx(h.hit[0]), h.hit[1], sx(h.hit[2]), h.hit[3]], stand: [sx(h.stand[0]), h.stand[1]], labelAt: h.labelAt && [sx(h.labelAt[0]), h.labelAt[1]], ...(h.art != null ? { at: [sx(h.at[0]), h.at[1]] } : {}) }));
  R.desks = users.map((u, i) => {
    const bay = Math.floor(i / BAY_CAP), slot = i % BAY_CAP;
    const cx = Math.round(OFFICE_SPLIT + bay * BAY + slot * (BAY / BAY_CAP) + BAY / BAY_CAP / 2), by = 440, k = DESK_SCALE, hw = 108 * k;
    R.blocks.push([cx - hw, by - 40, cx + hw, by + 36]);                                  // desk + the chair in front of it
    R.hotspots.push(Object.assign(sit("desk-" + u.id, [cx, by + 12], by + 20, -1, [cx - hw, by - 160, cx + hw, by + 36]),
      { label: "Bàn của " + u.name, approach: [cx, by + 48], exit: [cx, by + 48] }));
    return { uid: u.id, name: u.name, cx, by };
  });
  return R;
}

// A door fires automatically when walked into only if it is at the room edge or is the room's single exit (street doors need a click or E).
export function autoDoors(roomId) {
  const R = ROOMS[roomId], doors = R.hotspots.filter((h) => h.kind === "door"), [x0, , x1] = R.bounds;
  return doors.filter((d) => doors.length === 1 || d.stand[0] <= x0 + 110 || d.stand[0] >= x1 - 110);
}

export const charHeight = (room, y) => {
  const d = ROOMS[room].depth;
  if (!d) return PLAYER_H;
  const t = Math.max(0, Math.min(1, (y - d[0]) / (d[2] - d[0])));
  return d[1] + t * (d[3] - d[1]);
};
export const isFree = (room, x, y) => {
  const R = ROOMS[room], [x0, y0, x1, y1] = R.bounds;
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  return !R.blocks.some(([a, b, c, d]) => x >= a && x <= c && y >= b && y <= d);
};

// Equipped home items in the house. `home[slot]` = "<tierId>[:colour]". z = optional sort override.
// The player's own desk at home (house map): same wall-facing desk as the office, plus the cooler on top of the case.
export const HOME_DESK = { cx: 770, by: 470, k: DESK_SCALE };
export function homeObjects(home = {}, cx = HOME_DESK.cx, by = HOME_DESK.by, k = HOME_DESK.k) {
  const out = deskObjects(home, cx, by, k), v = home.cooler;
  if (v) {
    const [tier, c = "0"] = v.split(":"), ti = TIERS.findIndex((t) => t.id === tier);
    if (ti >= 0) out.push({ key: `pc/cooling_${ti + 1}`, x: cx + 78 * k, y: by - 128 * k - 40 * k, w: 40 * k, h: 40 * k, z: by - 36, hue: ti >= 4 ? 0 : COLOR_HUES[Number(c)] || 0 });
  }
  return out;
}
