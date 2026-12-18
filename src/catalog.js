// Official defaults from TRED_WORLD_CLAUDE_ART_BRIEF_V2 (sections 3, 5, 6, 7).
// Admin overrides belong to the backend; these are the defaults.

export const TIERS = [
  { id: "t1_khorach", name: "Khố rách áo ôm" },
  { id: "t2_thoatngheo", name: "Thoát Nghèo" },
  { id: "t3_chomgiau", name: "Chớm Giàu" },
  { id: "t4_giaunucvach", name: "Giàu nức vách" },
  { id: "t5_huyenthoai", name: "Huyền thoại" },
];

// Price per tier (RC). Last tier = 1.5x previous, rounded up (already applied in the brief table).
export const GEAR = {
  top:       { name: "Áo",        sprite: true,  prices: [60, 180, 550, 1600, 2400] },
  glasses:   { name: "Kính",      sprite: true,  prices: [40, 120, 400, 1200, 1800] },
  hat:       { name: "Mũ",        sprite: true,  prices: [50, 150, 450, 1400, 2100] },
  shoes:     { name: "Giày",      sprite: true,  prices: [70, 200, 600, 1800, 2700] },
  pccase:    { name: "Vỏ máy tính", home: true,  prices: [150, 350, 850, 2200, 3300] },
  monitor:   { name: "Màn hình",  home: true,    prices: [100, 250, 700, 1800, 2700] },
  cooler:    { name: "Tản nhiệt", home: true,    prices: [80, 220, 650, 1700, 2550] },
  desk:      { name: "Bàn",       home: true,    prices: [100, 280, 750, 2000, 3000] },
  chair:     { name: "Ghế",       home: true,    prices: [100, 300, 800, 2100, 3150] },
  decor:     { name: "Trang trí", home: true,    prices: [30, 100, 350, 1000, 1500] },
  pcacc:     { name: "Phụ kiện PC", home: true,  prices: [50, 150, 450, 1300, 1950] },
};

// Art V2: colour variants are hue rotations (tiers 1-4 have 5 colours, the top tier is a single "mythic" look).
export const COLOR_HUES = [0, 48, 130, 210, 290];
export const VEHICLE_HUES = [0, 45, 145, 250];
// slot -> art file prefix under assets/v2 (file = `${dir}/${name}_${tierNumber}.png`)
export const GEAR_ART = {
  top: ["fashion2", "shirt"], glasses: ["fashion2", "glasses"], hat: ["fashion2", "hat"], shoes: ["fashion2", "shoes"],
  pccase: ["pc", "case"], monitor: ["pc", "monitor"], cooler: ["pc", "cooling"], desk: ["pc", "desk"], chair: ["pc", "chair"],
  decor: ["decor", "decor"], pcacc: ["decor", "accessory"],
};
export const colorsOf = (tierIdx) => (tierIdx >= 4 ? 1 : 5);

export const VEHICLE_VERSIONS = [
  { id: "classic", name: "Classic", mult: 1 },
  { id: "touring", name: "Touring", mult: 1.3 },
  { id: "sport", name: "Sport", mult: 1.8 },
  { id: "signature", name: "Signature", mult: 2.5 },
];
export const VEHICLE_LINES = [
  { group: "bike", groupName: "Xe đạp", name: "Asama", base: 300 },
  { group: "bike", groupName: "Xe đạp", name: "Giant", base: 550 },
  { group: "bike", groupName: "Xe đạp", name: "Trek", base: 900 },
  { group: "scooter", groupName: "Xe tay ga", name: "Honda", base: 900 },
  { group: "scooter", groupName: "Xe tay ga", name: "Yamaha", base: 1300 },
  { group: "scooter", groupName: "Xe tay ga", name: "Vespa", base: 1800 },
  { group: "moto", groupName: "Mô tô", name: "Kawasaki", base: 2400 },
  { group: "moto", groupName: "Mô tô", name: "Ducati", base: 3000 },
  { group: "moto", groupName: "Mô tô", name: "BMW", base: 3700 },
  { group: "car", groupName: "Ô tô", name: "Toyota", base: 4500 },
  { group: "car", groupName: "Ô tô", name: "Mercedes-Benz", base: 6800 },
  { group: "car", groupName: "Ô tô", name: "Porsche", base: 9500 },
];
export const vehiclePrice = (base, mult) => Math.round((base * mult) / 10) * 10;

export const VEHICLES = VEHICLE_LINES.flatMap((l) =>
  VEHICLE_VERSIONS.map((v) => ({
    id: `veh:${l.name.toLowerCase()}:${v.id}`, line: l.name.toLowerCase(), versionIdx: VEHICLE_VERSIONS.indexOf(v), group: l.group, groupName: l.groupName,
    art: `${l.name === "Mercedes-Benz" ? "mercedes" : l.name.toLowerCase()}_${VEHICLE_VERSIONS.indexOf(v)}`, hue: 0,   // art V3: each version is its own side-view sprite
    name: `${l.name} ${v.name}`, price: vehiclePrice(l.base, v.mult),
  })));

const PET_ROWS = [
  [["Cún Vện Giữ Cửa", 120], ["Mèo Mun Bàn Phím", 130], ["Thằn Lằn Bé Xíu", 140], ["Cún Đốm Quấn Chủ", 160], ["Mèo Mướp Lười", 180]],
  [["Corgi Tập Sự", 260], ["Shiba Cười Nhếch", 320], ["Mèo Xiêm Công Sở", 300], ["Mèo Cam Nghịch Ngợm", 340], ["Rồng Nam Mỹ Mini", 480]],
  [["Husky Office Boy", 650], ["Poodle Nơ Đỏ", 780], ["Mèo Ba Tư Bồng Bềnh", 820], ["Mèo Ragdoll Dịu Dàng", 900], ["Tắc Kè Cầu Vồng", 1200]],
  [["Akita Đại Ca", 1600], ["Samoyed Mây Trắng", 2000], ["Mèo Hoàng Kim", 2200], ["Mèo Galaxy", 2800], ["Kỳ Nhông Neon Vương Giả", 3200]],
];
const PET_ART = ["dog_brown", "black_cat", "iguana", "dalmatian", "tabby", "corgi", "shiba", "siamese", "orange_cat", "gecko",   // art names are swapped on purpose: the "gecko" file is a big spiky iguana and the "iguana" file a small lizard

  "husky", "poodle", "persian", "ragdoll", "chameleon", "akita", "samoyed", "golden_cat", "galaxy_cat", "neon_lizard"];
// Drawn height (px, human = 153) per pet and the 4 reptiles whose art faces RIGHT (everything else faces left / front).
const PET_H = { iguana: 30, chameleon: 38, gecko: 44, neon_lizard: 46, tabby: 54, corgi: 56, orange_cat: 58, dog_brown: 60, black_cat: 60, siamese: 60, shiba: 62, persian: 62, ragdoll: 62, galaxy_cat: 64, dalmatian: 66, poodle: 66, golden_cat: 66, husky: 72, akita: 80, samoyed: 80 };
const PET_FACES_RIGHT = new Set([]);   // art V3: every pet faces left
export const PETS = PET_ROWS.flatMap((row, t) => row.map(([name, price], i) => {
  const art = PET_ART[t * 5 + i];
  return { id: `pet:${t + 1}-${i + 1}`, tier: t + 1, name, price, art, h: PET_H[art] || 60, facesRight: PET_FACES_RIGHT.has(art) };
}));

// Staff roster (brief section 3). `canReview` is an ASSUMPTION until checked against dashboard permissions.
// `testFunds`: the director may top up the wallet in the LOCAL test build only (never in the remote backend).
export const STAFF = [
  { id: "thinh", name: "Thịnh", job: "Giám đốc", canReview: true, testFunds: true },
  { id: "tuyen", name: "Tuyền", job: "Kế toán", canReview: false },
  { id: "hung", name: "Hưng", job: "Trưởng nhóm kỹ thuật", canReview: true },
  { id: "hai", name: "Hải", job: "Quản lý Media", canReview: true },
  { id: "dan", name: "Dân", job: "Fotobooth Lead tập sự", canReview: false },
  { id: "xinh", name: "Xinh", job: "Kỹ thuật Fotobooth", canReview: false },
  { id: "huytran", name: "Huy Trần", job: "Chụp ảnh và retouch", canReview: false },
  { id: "muoi", name: "Muội", job: "Dựng phim và nội dung", canReview: false },
  { id: "ctv", name: "Cộng tác viên", job: "Tham gia theo công việc", canReview: false },
  { id: "khach", name: "Khách", job: "Tham quan văn phòng", canReview: false },
];

// Task templates (brief section 5). secondary = counts toward the 60 RC/day cap.
export const TASKS = {
  care:         { name: "Chăm sóc không gian sáng tạo", group: "Daily", xp: 10, rc: 20, secondary: true },
  organize:     { name: "Sắp xếp thiết bị", group: "Daily", xp: 15, rc: 20, secondary: true },
  inspect:      { name: "Kiểm tra thiết bị theo checklist", group: "Daily", xp: 25, rc: 35, secondary: true },
  small:        { name: "Hoàn thành nhiệm vụ nhỏ", group: "Daily", xp: 25, rc: 25, secondary: true },
  professional: { name: "Bàn giao bộ ảnh dự án", group: "Main", xp: 40, rc: 40, secondary: false },
  complex:      { name: "Hậu kỳ dự án phức tạp", group: "Main", xp: 80, rc: 75, secondary: false },
  show:         { name: "Hoàn thành nhiệm vụ chính trong show", group: "Main", xp: 100, rc: 80, secondary: false },
  team:         { name: "Hoàn thành nhiệm vụ tập thể", group: "Team", xp: 30, rc: 30, secondary: false },
  skill:        { name: "Chứng nhận kỹ năng", group: "Skill", xp: 150, rc: 100, secondary: false },
};
export const DEFAULT_CHECKLIST = ["Hoàn thành yêu cầu đã giao", "Kiểm tra chất lượng, bàn giao"];
export const SECONDARY_DAILY_CAP_RC = 60;
export const TASK_RULES = { perDay: 1, cooldownHours: 24 };
export const CHECKIN = { xp: 2, rc: 0 };

// Gear id: `${slot}:${tierId}` (colour 0) or `${slot}:${tierId}:${colour}` (colour 1-4). Top tier has one colour.
export const gearId = (slot, tierIdx, colour = 0) => `${slot}:${TIERS[tierIdx].id}` + (colour ? `:${colour}` : "");
// Resolve any purchasable item id -> { id, kind, name, price, ... } or null
export function findItem(id) {
  if (typeof id !== "string") return null;
  if (id.startsWith("veh:")) { const v = VEHICLES.find((x) => x.id === id); return v && { ...v, kind: "vehicle" }; }
  if (id.startsWith("pet:")) { const p = PETS.find((x) => x.id === id); return p && { ...p, kind: "pet" }; }
  const [slot, tier, c = "0"] = id.split(":");
  const g = GEAR[slot], ti = TIERS.findIndex((t) => t.id === tier), ci = Number(c);
  if (!g || ti < 0 || !Number.isInteger(ci) || ci < 0 || ci >= colorsOf(ti) || gearId(slot, ti, ci) !== id) return null;
  return { id, kind: "gear", slot, tier, tierIdx: ti, colour: ci, name: `${g.name} ${TIERS[ti].name}` + (colorsOf(ti) > 1 ? ` (màu ${ci + 1})` : ""), price: g.prices[ti] };
}
// Free starter items: none (default outfit comes with the actor art).
export const STARTER_ITEMS = []; // art README: new staff get no accessories; the default outfit is baked into the actor sprite

// ---- Garden (after-hours activity). Brief rule: new activities add NO XP/RC source and no price, so seeds are free,
// harvests and catches only fill the personal collection book.
export const GARDEN_PLOTS = 4;
export const SEEDS = [
  { id: "daisy", name: "Hoa cúc", art: "garden/flowers", growMin: 2 },
  { id: "rose", name: "Hoa hồng", art: "garden/roses", growMin: 5 },
  { id: "tomato", name: "Cà chua", art: "garden/tomatoes", growMin: 10 },
];
// weight = how often it bites; size in cm; rarity 1 common .. 4 legendary
export const FISH = [
  { id: "ro", name: "Cá rô đồng", rarity: 1, weight: 26, size: [8, 18], color: "#8a9a5b" },
  { id: "diec", name: "Cá diếc", rarity: 1, weight: 22, size: [10, 22], color: "#b8c4cc" },
  { id: "tre", name: "Cá trê", rarity: 1, weight: 16, size: [20, 45], color: "#5b5348" },
  { id: "chep", name: "Cá chép", rarity: 2, weight: 12, size: [25, 60], color: "#c98b3a" },
  { id: "loc", name: "Cá lóc", rarity: 2, weight: 9, size: [30, 70], color: "#4f6b4a" },
  { id: "tram", name: "Cá trắm cỏ", rarity: 2, weight: 7, size: [40, 90], color: "#7d8f97" },
  { id: "koi", name: "Cá koi", rarity: 3, weight: 5, size: [30, 75], color: "#f26a3d" },
  { id: "vang", name: "Cá chép vàng", rarity: 3, weight: 2.2, size: [25, 55], color: "#f5c33b" },
  { id: "rong", name: "Cá rồng đỏ", rarity: 4, weight: 0.8, size: [50, 95], color: "#d62839" },
];
export const RARITY = ["", "Thường", "Hiếm", "Quý", "Huyền thoại"];
export const FISH_COOLDOWN_MS = 1500;
