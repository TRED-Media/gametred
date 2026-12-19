// Room definitions for art V2. Logical canvas 1254x621 = map image size. Object lists come from
// assets/v2/rooms.json ([key, x, y, maxW, maxH], anchored bottom-centre). Portals, sit spots, walk bounds and
// foot colliders are ours: the art pack has none (coordinates measured by the QA pass, see docs/ASSET_QA.md).
import { ASSET } from "./art.js";
import { GEAR_ART, COLOR_HUES, TIERS } from "./catalog.js";

export const W = 1254;
export const H = 621;
// Character cell height in px indoors. The visible figure is PLAYER_H * VISIBLE (src/actors.js) = 148 px = "P", the unit
// every object size in tools/layout_rooms.py is derived from.
export const PLAYER_H = 175;
export const FLOOR = { office: 402, studio: 420, street: 402, cafe: 420, house: 446, garden: 458, shop: 404, warehouse: 426 };   // wall base line per map

// hit = [x0,y0,x1,y1] clickable area; stand = where the player walks to before the action runs.
const door = (id, label, hit, stand, to, toSpawn, labelAt) => ({ id, kind: "door", label, hit, stand, to, toSpawn, labelAt });
// Seat: `stand` = where the seated figure is drawn (may be inside furniture), `approach` = free spot to walk to and to get up at.
const sit = (id, stand, sortY, dir, hit, approach) => ({ id, kind: "sit", label: "Ngồi", hit, stand, sortY, dir, approach, exit: approach });
const panel = (id, label, hit, stand, p) => ({ id, kind: "panel", label, hit, stand, panel: p });
// Seat on a piece of furniture standing at (x, base) and `fh` px tall: hips rest on the seat line (~42% up the art).
const SEAT_HIPS = 0.11;   // share of the character cell below the seat line when seated sideways (pose 6: the lower legs hang down to the feet)
const seatOn = (id, x, base, fh, dir, approach, k = PLAYER_H) => sit(id, [x, Math.round(base - fh * 0.42 + k * SEAT_HIPS)], base + 1, dir, [x - 40, base - fh, x + 40, base], approach);

// bounds = walkable rect [x0,y0,x1,y1] for the feet; blocks = foot colliders [x0,y0,x1,y1].
// depth = optional [yTop, heightAtTop, yBottom, heightAtBottom] character scale by depth.
// Layout (tools/layout_rooms.py): back row against the wall, a clear walking lane, low items in the front row.
// Doors: the way back is on the left edge, the way on is on the right edge. Foot colliders for furniture are derived
// from rooms.json in loadRooms(); `blocks` here only holds extra walls.
export const ROOMS = {
  office: {
    title: "Văn phòng", spawn: [150, 470], bounds: [40, 420, 1215, 612], blocks: [],
    hotspots: [
      door("to-street", "Ra phố", [0, 200, 150, 415], [98, 426], "street", [150, 440]),
      Object.assign(door("to-studio", "Xuống Studio", [1075, 200, 1240, 415], [1156, 426], "studio", [150, 470]), { end: true }),
      panel("checkin", "Chấm công", [260, 300, 390, 420], [325, 440], "checkin"),
      seatOn("sofa-l", 512, 410, 104, 1, [512, 428]), seatOn("sofa-r", 590, 410, 104, -1, [590, 428]),
    ],
  },
  studio: {
    title: "Studio", spawn: [150, 470], bounds: [30, 438, 1225, 612], blocks: [],
    hotspots: [
      door("to-office", "Văn phòng", [0, 215, 150, 432], [98, 444], "office", [1185, 470]),
      door("to-warehouse", "Kho", [1075, 215, 1240, 432], [1156, 444], "warehouse", [150, 480]),
    ],
  },
  street: {
    title: "Đường phố", spawn: [150, 440], bounds: [20, 420, 2488, 610], depth: [420, 100, 610, 165], worldW: 2508, mirror: true, blocks: [],
    hotspots: [
      door("to-office", "Văn phòng T-RED", [55, 237, 245, 420], [150, 430], "office", [150, 470]),
      door("to-cafe", "Quán cà phê", [320, 237, 500, 420], [410, 430], "cafe", [150, 480]),
      door("to-shop", "RED Store", [580, 237, 760, 420], [670, 430], "shop", [150, 470]),
      door("to-house", "Nhà", [840, 237, 1020, 420], [930, 430], "house", [150, 500]),
      door("to-garden", "Vườn", [2390, 250, 2508, 440], [2425, 436], "garden", [150, 520]),
      seatOn("bench", 540, 416, 56, -1, [540, 428], 100),
      // street buildings without an interior open a panel straight away
      ...[["garage", "Gara", 1190], ["tech", "Cửa hàng công nghệ", 1450], ["photo", "Studio ảnh", 1710], ["news", "Ki-ốt bảng tin", 1970], ["greenhouse", "Nhà kính", 2230]]
        .map(([p, n, x]) => panel("bld-" + p, n, [x - 90, 237, x + 90, 420], [x, 432], p)),
    ].map((h) => (h.hit[1] === 237 ? Object.assign(h, { labelY: 222 }) : h)),
  },
  cafe: {
    title: "Quán cà phê", spawn: [150, 480], bounds: [40, 438, 1215, 612], blocks: [],
    hotspots: [
      door("to-street", "Ra phố", [0, 215, 150, 432], [98, 444], "street", [410, 440]),
      seatOn("chair-1", 612, 494, 104, 1, [612, 522]), seatOn("chair-2", 758, 494, 104, -1, [758, 522]),
      seatOn("chair-3", 872, 494, 104, 1, [872, 522]), seatOn("chair-4", 1018, 494, 104, -1, [1018, 522]),
      seatOn("chair-5", 707, 584, 104, 1, [707, 608]), seatOn("chair-6", 853, 584, 104, -1, [853, 608]),
      seatOn("loveseat-l", 1038, 428, 106, 1, [1038, 446]), seatOn("loveseat-r", 1092, 428, 106, -1, [1092, 446]),
    ],
  },
  house: {
    title: "Nhà", spawn: [150, 500], bounds: [40, 464, 1215, 612], blocks: [],
    hotspots: [
      door("to-street", "Ra phố", [0, 240, 150, 458], [98, 470], "street", [930, 440]),
      panel("wardrobe", "Tủ đồ", [375, 262, 505, 456], [440, 476], "wardrobe"),
      seatOn("sofa-l", 564, 598, 108, 1, [564, 566]), seatOn("sofa-r", 636, 598, 108, -1, [636, 566]),
    ],
  },
  garden: {
    title: "Vườn", spawn: [150, 520], bounds: [40, 476, 1215, 612], blocks: [],
    hotspots: [
      door("to-street", "Ra phố", [0, 250, 150, 470], [98, 482], "street", [2360, 440]),
      seatOn("bench", 275, 512, 90, 1, [275, 530]),
      { id: "fish", kind: "fish", label: "Câu cá", hit: [636, 478, 804, 594], stand: [604, 584] },
      panel("garden-book", "Sổ tay vườn", [1160, 552, 1240, 616], [1150, 588], "garden"),
      ...[850, 950, 1050, 1150].map((x, i) => ({ id: "plot-" + i, kind: "plot", idx: i, label: "Ô đất", at: [x, 536], hit: [x - 42, 450, x + 42, 548], stand: [x, 556] })),
    ],
  },
  shop: {
    title: "RED Store", spawn: [150, 470], bounds: [40, 422, 1215, 612], blocks: [],
    hotspots: [
      door("to-street", "Ra phố", [0, 200, 150, 416], [98, 428], "street", [670, 440]),
      panel("shop", "Cửa hàng", [195, 300, 325, 422], [260, 442], "shop"),
    ],
  },
  warehouse: {
    title: "Kho", spawn: [150, 480], bounds: [40, 444, 1215, 612], blocks: [],
    hotspots: [door("to-studio", "Studio", [0, 220, 150, 438], [98, 450], "studio", [1090, 470])],
  },
};

// Door art V5 (assets/v2/doors/d<N>.png): [art, x, bottomY, height]. Doors stand on the floor line at the room edges
// and are 1.35 P tall (a character walks through with headroom).
export const POND_FLOAT = [716, 546];   // where the fishing float lands on the garden pond
const DOOR_H = 200;
const DOOR_ART = {
  "office:to-street": [0, 98, FLOOR.office + 3], "office:to-studio": [1, 1156, FLOOR.office + 3],
  "studio:to-office": [0, 98, FLOOR.studio + 3], "studio:to-warehouse": [2, 1156, FLOOR.studio + 3],
  "warehouse:to-studio": [8, 98, FLOOR.warehouse + 3], "cafe:to-street": [3, 98, FLOOR.cafe + 3],
  "house:to-street": [6, 98, FLOOR.house + 3], "garden:to-street": [7, 98, FLOOR.garden + 4],
  "shop:to-street": [5, 98, FLOOR.shop + 3], "street:to-garden": [4, 2425, 420, 150],
};
for (const [k, [n, x, y, ht = DOOR_H]] of Object.entries(DOOR_ART)) { const [r, id] = k.split(":"); const h = ROOMS[r].hotspots.find((q) => q.id === id); if (h) { h.art = n; h.at = [x, y]; h.artH = ht; } }

let SIZES = {};
// [w, h] of an object type at the shared scale (tools/layout_rooms.py); k scales both.
export const sizeOf = (key, k = 1) => { const s = SIZES[key] || [80, 80]; return [s[0] * k, s[1] * k]; };
const parseObject = ([key, x, y, w, h, flags = ""]) => {
  const z = /z=(\d+)/.exec(flags), f = new Set(flags.split(" "));
  // ground = stands on the floor (gets a contact shadow); nb = no foot collider
  return { key, x, y, w, h, z: z ? Number(z[1]) : y, flip: f.has("flip"), ground: !f.has("wall") && !f.has("top"), nb: f.has("nb") || f.has("wall") || f.has("top") };
};
export function applyRooms(data) {
  SIZES = data.sizes || {};
  for (const [id, [, objects]] of Object.entries(data.rooms)) {
    const R = ROOMS[id];
    R.objects = objects.map(parseObject);
    R.blocks = [...(R.blocks || []), ...R.objects.filter((o) => !o.nb).map(footprint)];
  }
  const hs = ROOMS.house.hotspots.filter((h) => h.id !== "desk-home");
  hs.push(deskSeat("desk-home", "Bàn máy tính", HOME_DESK.cx, HOME_DESK.by, HOME_DESK.k, ROOMS.house.blocks));
  ROOMS.house.hotspots = hs;
  return ROOMS;
}
export async function loadRooms() {
  const res = await fetch(ASSET + "rooms.json");
  if (!res.ok) throw new Error("rooms.json: HTTP " + res.status);
  return applyRooms(await res.json());
}
// Foot collider of a floor object: a band along its base, a little narrower than the art.
const FLAT = { "garden/pond": 0.8, "hq/meeting_table": 0.75 };   // top-down objects: the whole footprint is blocked, not just a base band
export const footprint = (o) => { const d = FLAT[o.key] ? o.h * FLAT[o.key] : Math.min(30, Math.max(10, o.h * 0.2)); return [o.x - o.w * 0.42, o.y - d, o.x + o.w * 0.42, o.y + 3]; };

// Personal desk (art V5): the desk stands against the wall, monitor / case / small items ON the desk top; the player sits
// in front of it seen from behind and the chair is drawn last. `by` = desk base line on the floor. Missing items fall back to tier 1.
export const DESK = { seat: 16, chair: 30, top: 0.9 };   // seated feet / chair base below `by`; desk top at `top` of its height
export function deskObjects(home = {}, cx, by, k = 1) {
  const out = [], tier = (slot) => { const v = home[slot] || (["chair", "desk", "monitor", "pccase"].includes(slot) ? TIERS[0].id : null); if (!v) return null; const [id, c = "0"] = v.split(":"), ti = TIERS.findIndex((t) => t.id === id); return ti < 0 ? null : { ti, hue: ti >= 4 ? 0 : COLOR_HUES[Number(c)] || 0 }; };
  const put = (slot, x, bottom, z, ground = false) => {
    const t = tier(slot); if (!t) return null;
    const [dir, name] = GEAR_ART[slot], key = `${dir}/${name}_${t.ti + 1}`, [w, h] = sizeOf(key, k);
    out.push({ key, x, y: bottom, w, h, z, hue: t.hue, ground }); return h;
  };
  const dh = put("desk", cx, by, by, true) || sizeOf("pc/desk_1", k)[1], top = by - dh * DESK.top;   // desk surface line
  put("monitor", cx - 20 * k, top, by + 1);
  put("pccase", cx + 41 * k, top, by + 2);
  put("decor", cx - 48 * k, top + 2, by + 3);     // small items stand in front of the monitor, on the desk's front edge
  put("pcacc", cx - 8 * k, top + 3, by + 4);
  put("chair", cx, by + DESK.chair * k, by + DESK.chair * k + 4, true);   // in front of the seated player
  return out;
}

// ---- Office: lobby (original map) + one 880 px work bay per 4 staff (one desk row against the window) + a meeting bay at the end.
// Each staff member has a personal desk; adding a user adds a desk.
// Two parallel desk rows per bay: 4 against the window and 3 in front, shifted half a desk so no screen or seated
// person covers another (front-row monitors fall in the gaps between the back-row chairs).
export const OFFICE_SPLIT = 1180, BAY = 880, BAY_SRC = 300, BAY_BACK = 4, BAY_CAP = 7, DESK_SCALE = 1;
const FRONT_ROW = 140;   // front row base line below the back row
// Desk slot i -> { cx, by, front } (slots 0-3 back row, 4-6 front row of each bay)
export function deskSlot(i, back) {
  const bay = Math.floor(i / BAY_CAP), s = i % BAY_CAP, pitch = BAY / BAY_BACK, x0 = OFFICE_SPLIT + bay * BAY;
  return s < BAY_BACK ? { cx: Math.round(x0 + s * pitch + pitch / 2), by: back, front: false } : { cx: Math.round(x0 + (s - BAY_BACK + 1) * pitch), by: back + FRONT_ROW, front: true };
}   // bay = 4 window panes (mullion x=300..1180 of the V5 map)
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
  const extra = [], back = FLOOR.office + 8;
  const put = (key, x, y, k = 1) => { const [w, h] = sizeOf(key, k); extra.push({ key, x, y, w, h, z: y, ground: true, nb: false }); };
  for (let b = 0; b < staffBays; b++) put("decor/plant", OFFICE_SPLIT + b * BAY + BAY - 6, back);   // at the bay joint, clear of the front row
  const mb = OFFICE_SPLIT + staffBays * BAY;
  put("hq/board", mb + 190, back); put("hq/screen", mb + 440, back); put("hq/meeting_table", mb + 440, 592);
  R.showcaseAt = mb + 440;   // the meeting-bay screen plays the featured projects (main.js drawScreen)
  put("hq/cabinet", mb + 660, back);
  R.objects.push(...extra);
  R.blocks.push(...extra.filter((o) => !o.nb).map(footprint));
  const hx = (h, x) => (h.end ? x + ext : sx(x));   // `end` hotspots (the studio door) belong to the right end wall
  R.hotspots = B.hotspots.map((h) => ({ ...h, hit: [hx(h, h.hit[0]), h.hit[1], hx(h, h.hit[2]), h.hit[3]], stand: [hx(h, h.stand[0]), h.stand[1]], labelAt: h.labelAt && [hx(h, h.labelAt[0]), h.labelAt[1]], ...(h.art != null ? { at: [hx(h, h.at[0]), h.at[1]] } : {}) }));
  for (let i = users.length; i < staffBays * BAY_CAP; i++) {   // spare desks fill the window row so the last bay is never half empty
    const { cx, by, front } = deskSlot(i, back), hw = sizeOf("pc/desk_1")[0] / 2;
    if (front) continue;
    R.objects.push(...deskObjects({}, cx, by, DESK_SCALE).map((o) => ({ ...o, nb: true })));
    R.blocks.push([cx - hw, by - 30, cx + hw, by + DESK.chair + 6]);
  }
  R.desks = users.map((u, i) => ({ uid: u.id, name: u.name, ...deskSlot(i, back) }));
  // front-row desks first: where two click areas overlap, the desk drawn in front wins
  R.hotspots.push(panel("showcase", "Dự án nổi bật", [mb + 440 - 76, back - 150, mb + 440 + 76, back - 30], [mb + 440 - 120, back + 40], "showcase"));
  for (const d of [...R.desks].sort((a, b) => b.by - a.by)) R.hotspots.push(deskSeat("desk-" + d.uid, "Bàn của " + d.name, d.cx, d.by, DESK_SCALE, R.blocks, d.front ? 150 : 170));
  return R;
}
// Sit hotspot + collider for a personal desk at (cx, by).
function deskSeat(id, label, cx, by, k, blocks, reach = 170) {
  const hw = sizeOf("pc/desk_1", k)[0] / 2, front = by + DESK.chair * k + 6;
  blocks.push([cx - hw, by - 30, cx + hw, front]);                                  // desk + the chair in front of it
  return Object.assign(sit(id, [cx, by + DESK.seat * k], by + DESK.seat * k, -1, [cx - hw, by - reach, cx + hw, front], [cx, front + 14]), { label });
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

// Equipped home items in the house: the player's own desk (same wall-facing desk as the office) with the CPU cooler
// standing on top of the case. `home[slot]` = "<tierId>[:colour]".
export const HOME_DESK = { cx: 800, by: FLOOR.house + 8, k: DESK_SCALE };
export function homeObjects(home = {}, cx = HOME_DESK.cx, by = HOME_DESK.by, k = HOME_DESK.k) {
  const out = deskObjects(home, cx, by, k), v = home.cooler, pc = out.find((o) => o.key.startsWith("pc/case"));
  if (v && pc) {
    const [tier, c = "0"] = v.split(":"), ti = TIERS.findIndex((t) => t.id === tier);
    if (ti >= 0) { const key = `pc/cooling_${ti + 1}`, [w, h] = sizeOf(key, k); out.push({ key, x: pc.x, y: pc.y - pc.h * 0.94, w, h, z: pc.z + 1, hue: ti >= 4 ? 0 : COLOR_HUES[Number(c)] || 0 }); }
  }
  return out;
}
