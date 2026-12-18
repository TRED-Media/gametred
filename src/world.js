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
  office: {
    title: "Văn phòng", spawn: [700, 540], bounds: [40, 400, 1215, 612],
    blocks: [[217, 385, 262, 412], [285, 400, 466, 442], [40, 540, 232, 575], [255, 580, 330, 595], [540, 385, 725, 425], [770, 385, 960, 425], [1052, 385, 1238, 425], [920, 530, 1110, 562], [1158, 520, 1222, 563]],
    hotspots: [
      door("to-street", "Ra phố", [40, 100, 205, 440], [125, 425], "street", [165, 420]),
      door("to-studio", "Xuống Studio", [1190, 420, 1254, 621], [1180, 590], "studio", [90, 450], [1195, 600]),
      panel("checkin", "Chấm công", [275, 330, 480, 470], [375, 490], "checkin"),
      sit("chair", [1015, 515], 520, -1, [975, 400, 1060, 520]),
    ],
  },
  studio: {
    title: "Studio", spawn: [90, 450], bounds: [25, 358, 1235, 612],
    blocks: [[350, 385, 680, 402], [180, 450, 350, 489], [725, 395, 810, 419], [925, 495, 1033, 526], [1070, 520, 1210, 550], [55, 540, 200, 592]],
    hotspots: [
      door("to-office", "Văn phòng", [0, 380, 60, 621], [70, 450], "office", [1170, 595], [40, 440]),
      door("to-warehouse", "Kho", [1030, 150, 1155, 365], [1092, 372], "warehouse", [632, 420]),
    ],
  },
  street: {
    title: "Đường phố", spawn: [165, 420], bounds: [40, 380, 1215, 610], depth: [380, 60, 610, 114],
    blocks: [[312, 395, 342, 408], [897, 395, 927, 408], [150, 500, 326, 537], [25, 525, 90, 548], [1030, 520, 1096, 536], [1125, 520, 1190, 536]],
    hotspots: [
      door("to-office", "Văn phòng T-RED", [30, 230, 300, 420], [165, 430], "office", [125, 430]),
      door("to-cafe", "Quán cà phê", [360, 270, 590, 420], [470, 430], "cafe", [100, 600]),
      door("to-shop", "RED Store", [620, 270, 890, 420], [754, 430], "shop", [627, 450]),
      door("to-house", "Nhà", [930, 220, 1200, 420], [1065, 430], "house", [627, 450]),
      door("to-garden", "Vườn", [1195, 405, 1254, 621], [1200, 560], "garden", [110, 520]),
      sit("bench", [238, 528], 537, -1, [150, 470, 330, 545]),
    ],
  },
  cafe: {
    title: "Quán cà phê", spawn: [100, 600], bounds: [55, 400, 1200, 612],
    blocks: [[105, 400, 370, 425], [360, 405, 500, 425], [895, 515, 975, 540], [770, 525, 842, 556], [1042, 525, 1118, 556], [73, 545, 178, 572]],
    hotspots: [
      door("to-street", "Ra phố", [0, 400, 90, 621], [100, 600], "street", [470, 420]),
      sit("chair-l", [806, 552], 556, 1, [760, 440, 860, 560]),
      sit("chair-r", [1080, 552], 556, -1, [1030, 440, 1130, 560]),
    ],
  },
  house: {
    title: "Nhà", spawn: [627, 450], bounds: [65, 345, 1189, 610],
    blocks: [[60, 430, 255, 468], [283, 375, 423, 388], [810, 378, 975, 392], [1075, 370, 1200, 385], [826, 555, 1034, 590], [1145, 575, 1195, 595]],
    hotspots: [
      door("to-street", "Ra phố", [470, 130, 800, 440], [627, 440], "street", [1065, 420]),
      panel("wardrobe", "Tủ đồ", [280, 180, 430, 400], [353, 420], "wardrobe"),
      sit("sofa", [930, 562], 590, -1, [800, 450, 1060, 590]),
    ],
  },
  garden: {
    title: "Vườn", spawn: [110, 520], bounds: [65, 340, 1189, 610],
    blocks: [[138, 445, 312, 474], [120, 560, 330, 594], [365, 548, 475, 565], [100, 320, 150, 342], [1135, 325, 1195, 346], [770, 340, 1115, 470]],
    hotspots: [door("to-street", "Ra phố", [0, 405, 70, 621], [95, 530], "street", [1180, 560])],
  },
  shop: {
    title: "RED Store", spawn: [627, 450], bounds: [65, 405, 1189, 610],
    blocks: [[185, 455, 395, 487], [840, 395, 1015, 428], [905, 520, 1105, 568], [1138, 505, 1189, 544]],
    hotspots: [
      door("to-street", "Ra phố", [450, 150, 800, 440], [627, 440], "street", [754, 420]),
      panel("shop", "Cửa hàng", [180, 330, 410, 500], [290, 520], "shop"),
    ],
  },
  warehouse: {
    title: "Kho", spawn: [632, 420], bounds: [30, 380, 1225, 612],
    blocks: [[90, 400, 290, 427], [320, 400, 510, 427], [250, 530, 420, 568], [45, 540, 172, 571], [795, 425, 910, 451], [925, 415, 1030, 442], [1000, 520, 1220, 560]],
    hotspots: [door("to-studio", "Studio", [490, 150, 775, 368], [632, 385], "studio", [1092, 380])],
  },
};

// Door art from pack V3 (assets/v2/doors/d<N>.png, 120x230, drawn bottom-centre at `at`). Doors already painted into the maps get none.
const DOOR_ART = { "office:to-studio": [0, 1150, 612, 205], "studio:to-office": [1, 100, 612, 205], "street:to-garden": [4, 1135, 612, 235], "garden:to-street": [7, 120, 612, 235] };
// (studio->warehouse, warehouse->studio and house->street are already painted into their maps: d2/d8/d6 stay unused.)
// Door height ~ 1.4x the character (153 px) so a door reads as a door; the width follows the artwork's aspect.
for (const [k, [n, x, y, ht]] of Object.entries(DOOR_ART)) { const [r, id] = k.split(":"); const h = ROOMS[r].hotspots.find((q) => q.id === id); if (h) { h.art = n; h.at = [x, y]; h.artH = ht; } }

export async function loadRooms() {
  const res = await fetch(ASSET + "rooms.json");
  if (!res.ok) throw new Error("rooms.json: HTTP " + res.status);
  const data = await res.json();
  for (const [id, [, objects]] of Object.entries(data)) ROOMS[id].objects = objects.map(([key, x, y, w, h]) => ({ key, x, y, w, h }));
  return ROOMS;
}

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

// ---- Office: lobby (original map) + one 880 px work bay per 4 staff (one desk row against the window), each with a personal desk. Adding a user adds a desk.
export const OFFICE_SPLIT = 1142, BAY = 880, BAY_CAP = 4, DESK_SCALE = 0.75;   // art V5: one row of desks against the window wall
let officeBase = null;
export const NO_DESK = new Set(["khach"]);   // guests do not get a personal desk
export function layoutOffice(all) {
  const R = ROOMS.office, users = all.filter((u) => !NO_DESK.has(u.id));
  if (!officeBase) officeBase = { objects: R.objects, blocks: R.blocks, hotspots: R.hotspots, bounds: R.bounds };
  const B = officeBase, bays = Math.max(1, Math.ceil(users.length / BAY_CAP)), ext = BAY * bays;
  const sx = (x) => (x >= OFFICE_SPLIT ? x + ext : x);
  R.ext = ext; R.bays = bays; R.worldW = W + ext;
  R.bounds = [B.bounds[0], B.bounds[1], B.bounds[2] + ext, B.bounds[3]];
  R.objects = B.objects.map((o) => ({ ...o, x: sx(o.x) }));
  const rect = ([a, b, c, d]) => (a < OFFICE_SPLIT && c >= OFFICE_SPLIT ? [[a, b, OFFICE_SPLIT, d], [OFFICE_SPLIT + ext, b, c + ext, d]] : [[sx(a), b, sx(c), d]]);
  R.blocks = B.blocks.flatMap(rect);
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
export function homeObjects(home = {}, ox = 560, dy = 0, k = 1, defaults = false) {
  const out = [];
  const put = (slot, x, y, w, h, z) => {
    const v = home[slot] || (defaults && ["chair", "desk", "monitor", "pccase"].includes(slot) ? TIERS[0].id : null); if (!v) return;
    x = ox + (x - 560) * k; y = dy + (y - 600) * k; w *= k; h *= k; if (z != null) z = dy + (z - 600) * k;
    const [tier, c = "0"] = v.split(":"), ti = TIERS.findIndex((t) => t.id === tier);
    if (ti < 0) return;
    const [dir, name] = GEAR_ART[slot];
    out.push({ key: `${dir}/${name}_${ti + 1}`, x, y, w, h, z: z ?? y, hue: ti >= 4 ? 0 : COLOR_HUES[Number(c)] || 0 });
  };
  put("chair", 560 - 150, 603, 90, 123);
  put("desk", 560, 600, 263, 125);
  put("monitor", 560 + 2, 498, 134, 94);
  put("pcacc", 560 + 5, 514, 70, 40, 700);
  put("decor", 560 - 76, 486, 48, 56, 700);
  put("pccase", 560 + 175, 585, 89, 145);
  put("cooler", 560 + 175, 442, 70, 60);
  return out;
}
