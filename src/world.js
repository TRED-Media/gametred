// Room definitions for art V2. Logical canvas 1254x621 = map image size. Object lists come from
// assets/v2/rooms.json ([key, x, y, maxW, maxH], anchored bottom-centre); portals/sits/hotspots are ours
// (the art pack has no collision, doors or interaction data).
import { ASSET } from "./art.js";
import { GEAR_ART, COLOR_HUES, TIERS } from "./catalog.js";

export const W = 1254;
export const H = 621;
export const BOUNDS = { x0: 65, x1: 1189, y0: 405, y1: 610 };  // from art pack preview
export const PLAYER_H = { default: 153, street: 114 };

// hit = [x0,y0,x1,y1] clickable area; stand = where the player walks to before the action runs.
const door = (id, label, hit, stand, to, toSpawn) => ({ id, kind: "door", label, hit, stand, to, toSpawn });
const sit = (id, stand, dir, hit) => ({ id, kind: "sit", label: "Ngồi", hit, stand, dir });
const panel = (id, label, hit, stand, p) => ({ id, kind: "panel", label, hit, stand, panel: p });

export const ROOMS = {
  office: {
    title: "Văn phòng", spawn: [700, 540],
    hotspots: [
      door("to-street", "Ra phố", [10, 120, 175, 560], [110, 530], "street", [320, 440]),
      door("to-studio", "Xuống Studio", [1130, 585, 1254, 621], [1170, 600], "studio", [110, 560]),
      panel("checkin", "Chấm công", [275, 330, 480, 470], [375, 490], "checkin"),
      sit("chair", [1015, 515], -1, [975, 400, 1060, 520]),
    ],
  },
  studio: {
    title: "Studio", spawn: [110, 560],
    hotspots: [
      door("to-office", "Văn phòng", [0, 400, 100, 621], [105, 560], "office", [1130, 600]),
      door("to-warehouse", "Kho", [1110, 120, 1254, 400], [1170, 430], "warehouse", [110, 540]),
    ],
  },
  street: {
    title: "Đường phố", spawn: [320, 440],
    hotspots: [
      door("to-office", "Văn phòng T-RED", [30, 230, 300, 420], [165, 430], "office", [120, 530]),
      door("to-cafe", "Quán cà phê", [360, 270, 590, 420], [470, 430], "cafe", [110, 560]),
      door("to-shop", "RED Store", [620, 270, 890, 420], [754, 430], "shop", [627, 450]),
      door("to-house", "Nhà", [930, 220, 1200, 420], [1065, 430], "house", [627, 450]),
      door("to-garden", "Vườn", [1195, 405, 1254, 621], [1185, 560], "garden", [110, 540]),
      sit("bench", [238, 548], -1, [150, 470, 330, 545]),
    ],
  },
  cafe: {
    title: "Quán cà phê", spawn: [110, 560],
    hotspots: [
      door("to-street", "Ra phố", [0, 400, 90, 621], [100, 560], "street", [470, 440]),
      sit("chair-l", [806, 548], 1, [760, 440, 860, 560]),
      sit("chair-r", [1080, 548], -1, [1030, 440, 1130, 560]),
    ],
  },
  house: {
    title: "Nhà", spawn: [627, 450],
    hotspots: [
      door("to-street", "Ra phố", [470, 130, 800, 440], [627, 440], "street", [1065, 440]),
      panel("wardrobe", "Tủ đồ", [280, 180, 430, 400], [353, 420], "wardrobe"),
      sit("sofa", [930, 560], -1, [800, 450, 1060, 590]),
    ],
  },
  garden: {
    title: "Vườn", spawn: [110, 540],
    hotspots: [door("to-street", "Ra phố", [0, 405, 70, 621], [95, 540], "street", [1170, 560])],
  },
  shop: {
    title: "RED Store", spawn: [627, 450],
    hotspots: [
      door("to-street", "Ra phố", [450, 150, 800, 440], [627, 440], "street", [754, 440]),
      panel("shop", "Cửa hàng", [180, 330, 410, 500], [290, 520], "shop"),
    ],
  },
  warehouse: {
    title: "Kho", spawn: [110, 540],
    hotspots: [door("to-studio", "Studio", [0, 405, 70, 621], [95, 540], "studio", [1170, 430])],
  },
};

export async function loadRooms() {
  const res = await fetch(ASSET + "rooms.json");
  if (!res.ok) throw new Error("rooms.json: HTTP " + res.status);
  const data = await res.json();
  for (const [id, [, objects]] of Object.entries(data)) ROOMS[id].objects = objects.map(([key, x, y, w, h]) => ({ key, x, y, w, h }));
  return ROOMS;
}

// Equipped home items drawn in the house (same layout the art pack uses in the RED Store showcase).
export function homeObjects(home = {}) {
  const out = [], ox = 560;
  const put = (slot, x, y, w, h) => {
    const v = home[slot]; if (!v) return;
    const [tier, c = "0"] = v.split(":"), ti = TIERS.findIndex((t) => t.id === tier);
    if (ti < 0) return;
    const [dir, name] = GEAR_ART[slot];
    out.push({ key: `${dir}/${name}_${ti + 1}`, x, y, w, h, hue: ti >= 4 ? 0 : COLOR_HUES[Number(c)] || 0 });
  };
  put("chair", ox, 520, 90, 123);
  put("desk", ox, 600, 263, 125);
  put("monitor", ox + 2, 500, 134, 94);
  put("pcacc", ox - 20, 565, 90, 40);
  put("decor", ox + 100, 560, 60, 70);
  put("pccase", ox + 175, 585, 89, 145);
  put("cooler", ox + 175, 440, 70, 60);
  return out;
}
