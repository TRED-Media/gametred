// Layered 8-person character art (art V2). Default facing is LEFT; right = mirrored.
// Cell 180x192 (after x0.5 downscale; originally 360x384) in assets/v2/actors/starter.png, rows = ACTORS, columns 0-3 idle (270 ms), 4-7 walk (125 ms).
// Wear layers: assets/v2/wear/<layer>_<n>.png, 8 frames side by side, placed by wear/layout.json.
import { loadImg, getImg, getTinted, ASSET } from "./art.js";
import { TIERS, COLOR_HUES } from "./catalog.js";

export const ACTORS = ["thinh", "tuyen", "hung", "hai", "dan", "xinh", "huy_tran", "muoi"];
// Art exists for 8 people; staff without art reuse a look (ctv, khach) - flagged as a gap in the QA report.
export const ACTOR_OF = { thinh: "thinh", tuyen: "tuyen", hung: "hung", hai: "hai", dan: "dan", xinh: "xinh", huytran: "huy_tran", muoi: "muoi", ctv: "dan", khach: "xinh" };
const SLOT_LAYER = { top: "shirt", shoes: "shoes", glasses: "glasses", hat: "hat" };   // paint order below
const ORDER = ["shirt", "shoes", "glasses", "hat"];                                   // shorts: no RC price yet, not equippable
// assets/v2 was downscaled by SCALE (tools/optimize_assets.py): original cell 360x384, composite 384x448, anchor (192,439).
export const SCALE = 0.5;
export const CELL = { w: 384 * SCALE, h: 448 * SCALE, ax: 192 * SCALE, ay: 439 * SCALE, cw: 360 * SCALE, ch: 384 * SCALE, ox: 12 * SCALE, oy: 58 * SCALE };

let layout = null, offsets = null;
export async function initActors() {
  const [res, res2] = await Promise.all([fetch(ASSET + "wear/layout.json"), fetch(ASSET + "wear/offsets.json"), loadImg("actors/starter.png")]);
  if (!res.ok) throw new Error("wear/layout.json: HTTP " + res.status);
  layout = await res.json();
  offsets = res2.ok ? await res2.json() : {};   // actor anchors + layer motion from tools/align_wear.py (optional)
}
// Layer -> the skin feature it follows. Hats and glasses follow the face (eyes), never the hair silhouette;
// shirts follow the neckline; shoes stay on the ground and only follow the body sideways.
const ANCHOR = { shirt: "torso", shorts: "torso", shoes: "torso", glasses: "head", hat: "head" };
// Pixel shift of wear layer `id` on frame k for an actor: where the actor's anchor is, minus the motion the
// layer art already contains in its own frames, plus the layer's constant fit nudge. Data: tools/align_wear.py.
export function wearShift(table, actorId, layer, id, k) {
  const a = table && table.actors && table.actors[actorId];
  if (!a) return [0, 0];
  const [ax, ay] = a[ANCHOR[layer]][k];
  if (layer === "shoes") return [ax, 0];
  const [mx, my] = (table.layers && table.layers[id] && table.layers[id][k]) || [0, 0];
  const [fx, fy] = (table.fit && table.fit[id]) || [0, 0];
  return [ax - mx + fx, ay - my + fy];
}

// appearance {top:"t2_thoatngheo:3", ...} -> [{layer, file, hue}]
export function wearList(appearance = {}) {
  const out = [];
  for (const layer of ORDER) {
    const slot = Object.keys(SLOT_LAYER).find((k) => SLOT_LAYER[k] === layer), v = appearance[slot];
    if (!v) continue;
    const [tier, c = "0"] = v.split(":"), ti = TIERS.findIndex((t) => t.id === tier);
    if (ti < 0) continue;
    const id = `${layer}_${ti + 1}`;
    if (layout && layout[id]) out.push({ id, layer, file: `wear/${id}`, hue: ti >= 4 ? 0 : COLOR_HUES[Number(c)] || 0 });
  }
  return out;
}

export async function ensureActor(actorId, appearance) {
  await Promise.all(wearList(appearance).map((w) => loadImg(w.file + ".png")));
}

const frames = new Map();
// Offscreen 384x448 composite of one frame (cached). null while images are still loading.
export function actorFrame(actorId, appearance, k) {
  const wear = wearList(appearance), key = actorId + "|" + wear.map((w) => w.id + w.hue).join(",") + "|" + k;
  let c = frames.get(key);
  if (c) return c;
  const base = getImg("actors/starter.png");
  if (!base) return null;
  const imgs = wear.map((w) => getTinted(w.file + ".png", w.hue));
  if (imgs.some((i) => !i)) return null;
  c = document.createElement("canvas"); c.width = CELL.w; c.height = CELL.h;
  const g = c.getContext("2d"), row = ACTORS.indexOf(actorId);
  g.drawImage(base, k * CELL.cw, row * CELL.ch, CELL.cw, CELL.ch, CELL.ox, CELL.oy, CELL.cw, CELL.ch);
  wear.forEach((w, i) => { const L = layout[w.id], [dx, dy] = wearShift(offsets, actorId, w.layer, w.id, k); g.drawImage(imgs[i], k * L.w, 0, L.w, L.h, L.x + dx, L.y + dy, L.w, L.h); });
  frames.set(key, c);
  return c;
}

export const frameIndex = (walking, ms) => (walking ? 4 + (Math.floor(ms / 125) % 4) : Math.floor(ms / 270) % 4);

// Draw feet-anchored at (x,y), `height` px tall. right=true mirrors (art faces left).
export function drawActor(ctx, actorId, appearance, x, y, height, right, walking, ms) {
  const f = actorFrame(actorId, appearance, frameIndex(walking, ms));
  if (!f) return;
  const s = height / CELL.h;
  ctx.save(); ctx.translate(x, y); ctx.scale((right ? -1 : 1) * s, s); ctx.drawImage(f, -CELL.ax, -CELL.ay); ctx.restore();
}
