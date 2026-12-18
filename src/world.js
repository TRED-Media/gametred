import { TIER_COLORS } from "./extras.js";
// Scene definitions + procedural placeholder backgrounds (480x270 logical pixels).
// Real art will replace the draw functions; scene data (floor band, doors, props) stays.
export const W = 480;
export const H = 270;
export const FLOOR = { top: 214, bottom: 258 }; // feet y range walkable by characters

const rect = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };

function drawOffice(g, t, env) {
  rect(g, "#f3e6d0", 0, 0, W, 190);                  // back wall
  rect(g, "#e4d2b4", 0, 180, W, 10);                 // skirting
  rect(g, "#b98a5e", 0, 190, W, H - 190);            // floor
  for (let x = 0; x < W; x += 32) rect(g, "#a97b52", x, 190, 2, H - 190);
  rect(g, "#e8b4a8", 0, 0, W, 6);
  // window to the city
  rect(g, "#5b4636", 150, 28, 156, 92);
  rect(g, "#9fd8f2", 154, 32, 148, 84);
  rect(g, "#cfeefa", 154, 32, 148, 30);
  [[160, 70, 22, 46], [188, 56, 26, 60], [220, 76, 20, 40], [246, 62, 28, 54], [280, 80, 18, 36]].forEach(([x, y, w, h], i) => rect(g, i % 2 ? "#8aa9c0" : "#7b98ae", x, y, w, h));
  rect(g, "#5b4636", 227, 32, 3, 84);
  // T-RED sign
  rect(g, "#d62839", 20, 30, 96, 30);
  rect(g, "#fff", 24, 34, 88, 22);
  g.fillStyle = "#d62839"; g.font = "bold 16px sans-serif"; g.textBaseline = "middle"; g.textAlign = "center";
  g.fillText("T-RED", 68, 46);
  // shelf with equipment boxes
  rect(g, "#6e5339", 20, 110, 96, 5);
  rect(g, "#3a3f4b", 26, 92, 22, 18); rect(g, "#d62839", 26, 92, 22, 4);
  rect(g, "#4b5163", 52, 98, 18, 12);
  rect(g, "#3a3f4b", 76, 88, 30, 22); rect(g, "#d62839", 76, 88, 30, 4);
  // photo prints on the wall
  [[330, 40], [362, 44], [394, 38]].forEach(([x, y], i) => { rect(g, "#fff", x, y, 26, 32); rect(g, ["#f4a261", "#8ecae6", "#a7c957"][i], x + 3, y + 3, 20, 22); });
  // door to the street (right)
  rect(g, "#6e5339", 436, 96, 44, 94);
  rect(g, "#8a6a49", 440, 100, 40, 90);
  rect(g, "#f4d35e", 446, 148, 4, 4);
  rect(g, "#d62839", 440, 84, 40, 12);
}

function drawStreet(g, t, env) {
  rect(g, "#8fd3f4", 0, 0, W, 140);
  rect(g, "#c9ecfb", 0, 90, W, 50);
  rect(g, "#d8ead2", 0, 140, W, 54);                 // backdrop behind shop row
  // far skyline
  [[0, 90, 40, 60], [44, 70, 34, 80], [84, 100, 50, 50], [330, 80, 40, 70], [376, 60, 44, 90], [424, 96, 56, 54]].forEach(([x, y, w, h], i) => rect(g, i % 2 ? "#a9c4d8" : "#b6cfe0", x, y, w, h));
  // shop row
  const shops = [
    { x: 40, w: 90, c: "#f2a65a", label: "Nhà" },
    { x: 140, w: 90, c: "#8cc084", label: "Vườn" },
    { x: 240, w: 90, c: "#e76f8a", label: "Mua sắm" },
    { x: 340, w: 90, c: "#c08552", label: "Cà phê" },
  ];
  shops.forEach((s) => {
    rect(g, s.c, s.x, 120, s.w, 74);
    rect(g, "#fff", s.x, 114, s.w, 8);
    rect(g, "#4a5568", s.x + 8, 146, 34, 48);               // door
    rect(g, "#bfe6f5", s.x + 50, 140, 32, 30);              // window
    g.fillStyle = "#fff"; g.font = "bold 10px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(s.label, s.x + s.w / 2, 132);
  });
  // office entrance (left)
  rect(g, "#d62839", 0, 100, 36, 94);
  rect(g, "#fff", 4, 104, 28, 20);
  g.fillStyle = "#d62839"; g.font = "bold 9px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText("T-RED", 18, 114);
  rect(g, "#6e5339", 8, 140, 20, 54);
  // sidewalk + road
  rect(g, "#d9d4c7", 0, 194, W, 20);
  rect(g, "#c9c3b4", 0, 212, W, 2);
  rect(g, "#c8b89a", 0, 214, W, 44);
  rect(g, "#6b7280", 0, 258, W, H - 258);
  for (let x = 0; x < W; x += 40) rect(g, "#f4f1de", x + 10, 264, 22, 3);
  // trees
  [[132, 0], [332, 0]].forEach(([x]) => { rect(g, "#6e4b2a", x, 168, 6, 28); rect(g, "#4f9d5d", x - 14, 140, 34, 34); rect(g, "#5fb36e", x - 8, 134, 22, 20); });
}


const tierColor = (id) => (id ? TIER_COLORS[Math.max(0, ["t1_khorach", "t2_thoatngheo", "t3_chomgiau", "t4_giaunucvach", "t5_huyenthoai"].indexOf(id.split(":")[1]))] : null);

// Home: 8 slots driven by user.equipped.home (drawn as tier-coloured placeholders; empty slot = dashed box).
function drawHome(g, t, env) {
  const hm = (env && env.home) || {};
  rect(g, "#e9dcc3", 0, 0, W, 190); rect(g, "#d2bf9c", 0, 180, W, 10); rect(g, "#a47a52", 0, 190, W, H - 190);
  for (let x = 0; x < W; x += 40) rect(g, "#946b45", x, 190, 2, H - 190);
  rect(g, "#9fd8f2", 330, 40, 90, 70); rect(g, "#5b4636", 326, 36, 98, 4); rect(g, "#5b4636", 326, 110, 98, 4); rect(g, "#5b4636", 373, 40, 3, 70);
  rect(g, "#6e5339", 0, 100, 40, 90); rect(g, "#8a6a49", 4, 104, 32, 86);                      // front door
  const slot = (key, x, y, w, h, draw) => {
    const col = tierColor(hm[key]);
    if (!col) { g.strokeStyle = "rgba(0,0,0,.35)"; g.setLineDash([3, 3]); g.strokeRect(x + .5, y + .5, w, h); g.setLineDash([]); return; }
    draw(col, x, y, w, h);
  };
  slot("decor", 60, 70, 36, 40, (c, x, y) => { rect(g, "#7a5a3a", x + 8, y + 26, 20, 14); rect(g, c, x + 4, y, 28, 28); rect(g, "#2f6b3a", x + 14, y + 6, 8, 14); });
  slot("desk", 150, 160, 130, 30, (c, x, y) => { rect(g, c, x, y, 130, 8); rect(g, "#4b5563", x + 6, y + 8, 6, 22); rect(g, "#4b5563", x + 118, y + 8, 6, 22); });
  slot("monitor", 178, 112, 44, 36, (c, x, y) => { rect(g, "#111827", x, y, 44, 32); rect(g, c, x + 3, y + 3, 38, 26); rect(g, "#111827", x + 18, y + 32, 8, 8); });
  slot("pcacc", 232, 142, 40, 18, (c, x, y) => { rect(g, c, x, y + 8, 28, 6); rect(g, "#fff", x + 30, y, 8, 12); });
  slot("pccase", 290, 126, 36, 64, (c, x, y) => { rect(g, "#1f2937", x, y, 36, 64); rect(g, c, x + 4, y + 6, 28, 4); rect(g, c, x + 12, y + 30, 12, 12); });
  slot("cooler", 296, 104, 24, 20, (c, x, y) => { rect(g, "#374151", x, y, 24, 20); rect(g, c, x + 8, y + 6, 8, 8); });
  slot("chair", 190, 170, 30, 40, (c, x, y) => { rect(g, c, x, y, 10, 24); rect(g, c, x, y + 20, 28, 8); rect(g, "#374151", x + 12, y + 28, 4, 10); });
  // wardrobe (opens the Tủ đồ panel)
  rect(g, "#8b5e3c", 410, 100, 60, 90); rect(g, "#6e4a2f", 438, 104, 2, 82); rect(g, "#f4d35e", 432, 144, 4, 6); rect(g, "#f4d35e", 442, 144, 4, 6);
}

function drawGarden(g, t, env) {
  rect(g, "#9fdcf5", 0, 0, W, 120); rect(g, "#d9f2fb", 0, 80, W, 40);
  rect(g, "#79b36b", 0, 120, W, 40); rect(g, "#5fa35a", 0, 160, W, H - 160);
  [[40, 100], [120, 90], [410, 96]].forEach(([x, y]) => { rect(g, "#6e4b2a", x, y + 40, 8, 40); rect(g, "#3f8f4f", x - 18, y, 44, 46); rect(g, "#58a864", x - 10, y - 10, 28, 20); });
  rect(g, "#c8a76a", 0, 150, W, 5); for (let x = 0; x < W; x += 16) rect(g, "#b8975a", x, 140, 4, 24); // fence
  rect(g, "#c9b38a", 0, 190, W, 20);                                    // path
  rect(g, "#4aa3d9", 330, 205, 120, 40); rect(g, "#7cc5ee", 336, 209, 108, 6); rect(g, "#3c8bbd", 330, 245, 120, 3); // pond
  for (let i = 0; i < 12; i++) { const x = 60 + i * 28; rect(g, ["#f472b6", "#fbbf24", "#fff"][i % 3], x, 172 + (i % 2) * 6, 5, 5); rect(g, "#2f7d3c", x + 2, 177 + (i % 2) * 6, 1, 5); }
  rect(g, "#7b5a3a", 210, 218, 70, 5); rect(g, "#7b5a3a", 214, 223, 5, 12); rect(g, "#7b5a3a", 271, 223, 5, 12); rect(g, "#7b5a3a", 210, 202, 70, 4); // bench
  rect(g, "#6e5339", 0, 112, 30, 78); rect(g, "#8a6a49", 4, 116, 22, 74);
}

function drawCafe(g, t, env) {
  rect(g, "#f2d9b3", 0, 0, W, 190); rect(g, "#7a4b2a", 0, 0, W, 8); rect(g, "#6b4a35", 0, 190, W, H - 190);
  for (let x = 0; x < W; x += 24) for (let y = 190; y < H; y += 24) if (((x + y) / 24) % 2 === 0) rect(g, "#5d3f2c", x, y, 24, 24);
  rect(g, "#6e5339", 0, 104, 34, 86); rect(g, "#8a6a49", 4, 108, 26, 82);
  // lamps (warm light)
  [100, 240, 380].forEach((x) => { rect(g, "#333", x, 8, 2, 26); rect(g, "#ffd37a", x - 8, 34, 18, 8); g.fillStyle = "rgba(255,210,120,.18)"; g.beginPath(); g.moveTo(x - 8, 42); g.lineTo(x + 10, 42); g.lineTo(x + 36, 130); g.lineTo(x - 34, 130); g.fill(); });
  // counter + coffee machine
  rect(g, "#8b5e3c", 392, 130, 88, 60); rect(g, "#a8774f", 392, 126, 88, 6); rect(g, "#374151", 408, 100, 30, 26); rect(g, "#d62839", 412, 104, 8, 6);
  rect(g, "#fff", 8, 40, 100, 26); g.fillStyle = "#7a4b2a"; g.font = "bold 12px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("Quán cà phê", 58, 53);
  [160, 300].forEach((x) => { rect(g, "#8b5e3c", x - 18, 208, 36, 5); rect(g, "#6b452c", x - 3, 213, 6, 18); rect(g, "#fff", x - 5, 200, 6, 8); rect(g, "#6b4226", x - 4, 201, 4, 3); });
  g.fillStyle = "rgba(0,0,0,.4)"; g.font = "8px sans-serif"; g.textAlign = "right"; g.textBaseline = "top";
  g.fillText("Chat ở đây chỉ hiển thị trên máy bạn (bản thử)", W - 6, 6);
}

export const SCENES = {
  office: {
    name: "Văn phòng T-RED",
    draw: drawOffice,
    spawn: { x: 400, y: 236 },
    interactables: [
      { id: "door", kind: "door", x: 458, y: 232, w: 40, label: "Ra phố", to: "street", toSpawn: { x: 30, y: 236 } },
      { id: "terminal", kind: "checkin", x: 190, y: 224, w: 36, label: "Chấm công" },
      { id: "chair", kind: "sit", x: 256, y: 232, w: 30, label: "Ngồi" },
    ],
    // props are depth-sorted with characters by baseY
    props: [
      { x: 168, y: 150, w: 60, h: 40, baseY: 214, draw: (g) => { // desk + monitor
        rect(g, "#6e5339", 0, 24, 60, 6); rect(g, "#5b4636", 4, 30, 4, 10); rect(g, "#5b4636", 52, 30, 4, 10);
        rect(g, "#1f2937", 14, 2, 32, 22); rect(g, "#3b82f6", 16, 4, 28, 18); rect(g, "#d62839", 16, 4, 8, 3); rect(g, "#1f2937", 27, 24, 6, 3);
      } },
      { x: 244, y: 164, w: 26, h: 34, baseY: 226, draw: (g) => { // chair
        rect(g, "#374151", 0, 0, 8, 22); rect(g, "#374151", 0, 18, 24, 6); rect(g, "#4b5563", 10, 24, 4, 8); rect(g, "#374151", 4, 32, 16, 2);
      } },
      { x: 330, y: 120, w: 70, h: 94, baseY: 214, draw: (g) => { // Glambot arm (placeholder)
        rect(g, "#e5e7eb", 24, 80, 24, 14); rect(g, "#9ca3af", 32, 20, 8, 62);
        rect(g, "#d62839", 14, 10, 40, 8); rect(g, "#9ca3af", 8, 4, 10, 14); rect(g, "#1f2937", 2, 0, 12, 10);
      } },
    ],
  },
  street: {
    name: "Phố T-RED",
    draw: drawStreet,
    spawn: { x: 40, y: 236 },
    interactables: [
      { id: "door", kind: "door", x: 18, y: 232, w: 36, label: "Vào văn phòng", to: "office", toSpawn: { x: 410, y: 236 } },
      { id: "home", kind: "door", x: 65, y: 234, w: 36, label: "Nhà", to: "home", toSpawn: { x: 60, y: 236 } },
      { id: "garden", kind: "door", x: 165, y: 234, w: 36, label: "Vườn", to: "garden", toSpawn: { x: 50, y: 236 } },
      { id: "shop", kind: "panel", panel: "shop", x: 265, y: 234, w: 36, label: "Cửa hàng" },
      { id: "cafe", kind: "door", x: 365, y: 234, w: 36, label: "Quán cà phê", to: "cafe", toSpawn: { x: 60, y: 236 } },
    ],
    props: [],
  },
  home: {
    name: "Nhà", draw: drawHome, spawn: { x: 60, y: 236 }, props: [],
    interactables: [
      { id: "door", kind: "door", x: 20, y: 232, w: 36, label: "Ra phố", to: "street", toSpawn: { x: 65, y: 236 } },
      { id: "closet", kind: "panel", panel: "wardrobe", x: 440, y: 232, w: 60, label: "Tủ đồ" },
      { id: "seat", kind: "sit", x: 205, y: 234, w: 30, label: "Ngồi", dir: 1 },
    ],
  },
  garden: {
    name: "Vườn", draw: drawGarden, spawn: { x: 50, y: 236 }, props: [],
    interactables: [
      { id: "door", kind: "door", x: 16, y: 232, w: 30, label: "Ra phố", to: "street", toSpawn: { x: 165, y: 236 } },
      { id: "bench1", kind: "sit", x: 228, y: 236, w: 26, label: "Ngồi", dir: 1 },
      { id: "bench2", kind: "sit", x: 262, y: 236, w: 26, label: "Ngồi", dir: -1 },
    ],
  },
  cafe: {
    name: "Quán cà phê", draw: drawCafe, spawn: { x: 60, y: 236 }, props: [],
    interactables: [
      { id: "door", kind: "door", x: 18, y: 232, w: 34, label: "Ra phố", to: "street", toSpawn: { x: 365, y: 236 } },
      { id: "t1a", kind: "sit", x: 138, y: 238, w: 24, label: "Ngồi", dir: 1 },
      { id: "t1b", kind: "sit", x: 182, y: 238, w: 24, label: "Ngồi", dir: -1 },
      { id: "t2a", kind: "sit", x: 278, y: 238, w: 24, label: "Ngồi", dir: 1 },
      { id: "t2b", kind: "sit", x: 322, y: 238, w: 24, label: "Ngồi", dir: -1 },
    ],
  },
};
