// Layered character art V5 body + V7 wear (assets/v5, see tools/integrate_v5.py and tools/integrate_v7.py). Default facing is LEFT; right = mirrored.
// One shared body template for all actors: cell 384x448 (the export size, so characters stay sharp on dense phone screens), feet at (192, 439).
// Head and torso are pixel-locked in every pose, and every wear layer is painted ON that body, so each layer is a full cell drawn at (0,0).
// Poses: 0 idle, 1-4 walk cycle, 5 sitting at a desk seen from behind (never mirrored, glasses and shoes hidden),
// 6 sitting sideways on a sofa / bench / chair (head of pose 0 on a seated body, see sitSide()).
import { loadImg, getImg, getTinted } from "./art.js";
import { TIERS, COLOR_HUES, isHiddenWear } from "./catalog.js";

export const ACTORS = ["thinh", "tuyen", "hung", "hai", "dan", "xinh", "huy_tran", "muoi", "ctv", "khach"];
// Extra female starter looks (art V7). Drawable everywhere, but not yet offered at character creation: STARTER_CHARS is validated by the
// deployed edge function, so they are added there together with a redeploy of supabase/functions/tred-api.
export const NEW_LOOKS = ["f1", "f2", "f3", "f4"];
export const LOOKS = [...ACTORS, ...NEW_LOOKS];
export const ACTOR_OF = { thinh: "thinh", tuyen: "tuyen", hung: "hung", hai: "hai", dan: "dan", xinh: "xinh", huytran: "huy_tran", muoi: "muoi", ctv: "ctv", khach: "khach" };
export const SIT = 5, SIT_SIDE = 6;
export const CELL = { w: 384, h: 448, ax: 192, ay: 439 };
// Proportion fix for art V5: its bodies are ~20% narrower and ~20% longer than the earlier (approved) chibi look while
// the heads are the same size. Every composed frame is re-proportioned below the neck line: the body is squashed
// vertically towards the feet and widened around the body axis; the head only moves down to stay attached.
// Set sx = sy = 1 if a later art pack ships stockier bodies.
export const BODY_FIX = { neck: 278, sx: 1.08, sy: 0.84, ramp: 20 };
export const HEAD_DROP = (CELL.ay - BODY_FIX.neck) * (1 - BODY_FIX.sy);   // px the head moves down inside the cell
// Visible character height as a fraction of the cell height (art top at y=34, minus the head drop).
export const VISIBLE = (CELL.ay - 34 - HEAD_DROP) / CELL.h;
// Seated-sideways body (V7 sit art): its torso starts at `collar`, is squashed like the standing body, and the actor's own
// head (pose 0, rows above BODY_FIX.neck) is set on it. `neckAt` = where the squashed collar lands, `dx` = head offset.
export const SIT_FIT = { collar: 256, sy: 0.8, sx: 1.08, dx: -6, skin: { thinh: "thinh", f3: "thinh", f4: "thinh" } };
// Where the hips of the seated-sideways figure rest in its cell (after the squash): used to put a driver on a car seat.
export const SIT_SEAT = { x: 200, y: Math.round(CELL.ay - (CELL.ay - 378) * SIT_FIT.sy) };
// slot -> layer, frames in its strip; paint order = this order (hat is two parts: behind the head, in front of it)
const LAYERS = [["bottom", "pants", 5], ["top", "shirt", 6], ["shoes", "shoes", 5], ["glasses", "glasses", 1], ["hat", "hat2", 3]];
export const WEAR_FRAMES = Object.fromEntries(LAYERS.map(([, l, n]) => [l, n]));
// Art that is mostly dark/grey cannot change colour by hue-rotate (no hue to rotate): it is recoloured instead (art.js colorize).
const TINT_MODE = { shirt_4: "frame", pants_4: "frame", shoes_4: "grey" };
const DIR = "../v5/";   // art.js resolves paths under assets/v2/

export async function initActors() {
  await Promise.all(ACTORS.map((a) => loadImg(`${DIR}actors/${a}.png`)));
}

// appearance {top:"t2_thoatngheo:3", ...} -> [{id, layer, file, frames, ti, hue}]. Tiers 4 and 5 of top/bottom wear are long
// trousers: a "pants" layer follows the shirt tier (suit trousers, legendary trousers).
export function wearList(appearance = {}) {
  const out = [];
  for (const [slot, layer, frames] of LAYERS) {
    if (slot === "bottom") continue;
    const v = appearance[slot];
    if (!v) continue;
    const [tier, c = "0"] = v.split(":"), ti = TIERS.findIndex((t) => t.id === tier);
    if (ti < 0 || isHiddenWear(slot, ti)) continue;
    const hue = ti >= 4 ? 0 : COLOR_HUES[Number(c)] || 0;
    out.push({ id: `${layer}_${ti + 1}`, layer, frames, ti, hue, file: `${DIR}wear/${layer}_${ti + 1}` });
    if (layer === "shirt" && ti >= 3) out.unshift({ id: `pants_${ti + 1}`, layer: "pants", frames: 5, ti, hue, file: `${DIR}wear/pants_${ti + 1}` });
  }
  return out;
}

// Which cell of a layer's strip pose k uses, or null when the layer is hidden on that pose.
export function layerFrame(w, k) {
  if (k === SIT) return w.layer === "shoes" || w.layer === "glasses" || w.layer === "pants" ? null : { file: w.file, f: w.layer === "hat2" ? 2 : w.layer === "shirt" ? SIT : 0 };
  if (w.layer === "hat2") return { file: w.file, f: 1 };       // the front part; the behind-the-head part is cell 0
  return { file: w.file, f: w.frames === 1 ? 0 : k };
}

// CTV and guest bodies carry a lanyard / badge baked into the art; with a top worn they use a copy with it painted out.
const NO_BADGE = new Set(["ctv", "khach"]);
const bodyFile = (actorId, wear) => `${DIR}actors/${actorId}${NO_BADGE.has(actorId) && wear.some((w) => w.layer === "shirt") ? "_nb" : ""}.png`;
const sitSkin = (actorId) => SIT_FIT.skin[actorId] || "default";
const SIT_FILES = (actorId, wear) => [`${DIR}sit/body_${sitSkin(actorId)}`, `${DIR}sit/shirt`, `${DIR}sit/shoes`, `${DIR}sit/pants`];

export async function ensureActor(actorId, appearance) {
  const wear = wearList(appearance);
  await Promise.all([bodyFile(actorId, wear), ...SIT_FILES(actorId, wear).map((f) => f + ".png"), ...wear.map((w) => w.file + ".png")].map((f) => loadImg(f)));
}

const cellImg = (img, k, W, H) => [img, k * W, 0, W, H, 0, 0, W, H];
const frames = new Map();
// Offscreen cell-sized composite of one pose (cached). null while images are still loading.
export function actorFrame(actorId, appearance, k) {
  const wear = wearList(appearance), key = actorId + "|" + wear.map((w) => w.id + w.hue).join(",") + "|" + k;
  let c = frames.get(key);
  if (c) return c;
  c = k === SIT_SIDE ? sitSide(actorId, wear) : standard(actorId, wear, k);
  if (c) frames.set(key, c);
  return c;
}

const part = (w, k, f) => { const img = getTinted(w.file + ".png", w.hue, TINT_MODE[w.id]); return img && { img, f }; };
// Paint the layers of one pose onto g: behind-hat, body, trousers, shirt, shoes, glasses, front hat. `clothes` = false keeps only the head gear.
function paint(g, actorId, wear, k, clothes) {
  const { w: W, h: H } = CELL, base = getImg(bodyFile(actorId, wear));
  if (!base) return false;
  const todo = [];
  for (const w of wear) {
    if (!clothes && w.layer !== "hat2" && w.layer !== "glasses") continue;
    const lf = layerFrame(w, k); if (!lf) continue;
    const p = part(w, k, lf.f); if (!p) return false;
    todo.push({ w, ...p });
  }
  for (const p of todo) if (p.w.layer === "hat2" && k !== SIT) g.drawImage(...cellImg(p.img, 0, W, H));          // behind the head
  g.drawImage(...cellImg(base, k, W, H));
  for (const p of todo) { if (p.w.layer === "hat2") continue; g.drawImage(...cellImg(p.img, p.f, W, H)); }
  for (const p of todo) if (p.w.layer === "hat2") g.drawImage(...cellImg(p.img, p.f, W, H));                    // in front
  return true;
}
function standard(actorId, wear, k) {
  const { w: W, h: H } = CELL, c = document.createElement("canvas"); c.width = W; c.height = H;
  if (!paint(c.getContext("2d"), actorId, wear, k, true)) return null;
  return reproportion(c);
}
// Seated sideways: V7 body (head removed) + its sit trousers / shirt / shoes, squashed like the standing body, then the
// actor's own head from pose 0 (with hat and glasses) set on the collar.
function sitSide(actorId, wear) {
  const { w: W, h: H, ay } = CELL, F = SIT_FIT, body = getImg(`${DIR}sit/body_${sitSkin(actorId)}.png`);
  if (!body) return null;
  const low = document.createElement("canvas"); low.width = W; low.height = H;
  const lg = low.getContext("2d");
  lg.drawImage(body, 0, 0);
  const shirt = wear.find((w) => w.layer === "shirt"), pants = wear.find((w) => w.layer === "pants"), shoes = wear.find((w) => w.layer === "shoes");
  const layer = (file, w, cell) => { const img = getTinted(file + ".png", w.hue, TINT_MODE[w.id]); if (!img) return false; lg.drawImage(img, cell * W, 0, W, H, 0, 0, W, H); return true; };
  if (pants && !layer(`${DIR}sit/pants`, pants, pants.ti - 3)) return null;
  if (shirt && !layer(`${DIR}sit/shirt`, shirt, shirt.ti)) return null;
  if (shoes && !layer(`${DIR}sit/shoes`, shoes, shoes.ti)) return null;
  const head = document.createElement("canvas"); head.width = W; head.height = H;
  if (!paint(head.getContext("2d"), actorId, wear, 0, false)) return null;
  const out = document.createElement("canvas"); out.width = W; out.height = H;
  const g = out.getContext("2d"), seam = ay - (ay - F.collar) * F.sy;                      // collar row after the squash
  for (let y = Math.floor(seam); y < H; y++) {
    const srcY = ay - (ay - y) / F.sy;
    if (srcY >= H) break;
    const k = 1 + (F.sx - 1) * Math.min(1, Math.max(0, (y - seam) / 20)), dw = W * k;
    g.drawImage(low, 0, Math.max(F.collar, srcY), W, 1 / F.sy, CELL.ax - dw / 2, y, dw, 1);
  }
  g.drawImage(head, 0, 0, W, BODY_FIX.neck, F.dx, seam - BODY_FIX.neck, W, BODY_FIX.neck);   // head + neck over the collar
  return out;
}

// Apply BODY_FIX to a composed cell (see above). Row-by-row so the widening can ramp in below the neck without a seam.
function reproportion(src) {
  const { neck, sx, sy, ramp } = BODY_FIX;
  if (sx === 1 && sy === 1) return src;
  const { w: W, h: H, ax, ay } = CELL, out = document.createElement("canvas"); out.width = W; out.height = H;
  const g = out.getContext("2d"), seam = ay - (ay - neck) * sy;     // neck line after the squash
  g.drawImage(src, 0, 0, W, neck, 0, seam - neck, W, neck);          // head: moved down, untouched
  for (let y = Math.floor(seam); y < H; y++) {
    const srcY = ay - (ay - y) / sy;
    if (srcY >= H) break;
    const k = 1 + (sx - 1) * Math.min(1, Math.max(0, (y - seam) / ramp)), dw = W * k;
    g.drawImage(src, 0, Math.max(neck, srcY), W, 1 / sy, ax - dw / 2, y, dw, 1);
  }
  return out;
}

// Pose for the moment: walk cycle 1-4 at 125 ms, else idle. Bob (px in cell space) is added in code because the art is locked.
export const frameIndex = (walking, ms) => (walking ? 1 + (Math.floor(ms / 125) % 4) : 0);
export const bobOf = (k, ms) => (k === 0 ? Math.round(Math.sin(ms / 430) * 3) : k === 2 || k === 4 ? -4 : 0);

// Draw feet-anchored at (x,y), `height` px tall. right=true mirrors (art faces left); sit=true uses the desk pose (seen from
// behind, never mirrored); side=true the seated-sideways pose (mirrored like standing ones).
export function drawActor(ctx, actorId, appearance, x, y, height, right, walking, ms, sit = false, side = false) {
  const k = sit ? SIT : side ? SIT_SIDE : frameIndex(walking, ms), f = actorFrame(actorId, appearance, k);
  if (!f) return;
  const s = height / CELL.h, bob = sit || side ? 0 : bobOf(k, ms);
  ctx.save(); ctx.translate(x, y); ctx.scale((right && !sit ? -1 : 1) * s, s); ctx.drawImage(f, -CELL.ax, -CELL.ay + bob); ctx.restore();
}
