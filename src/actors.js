// Layered character art V5 (assets/v5, see tools/integrate_v5.py). Default facing is LEFT; right = mirrored.
// One shared body template for all 10 actors: cell 192x224 (half of the 384x448 export), feet at (96, 219.5).
// Head and torso are pixel-locked in every pose, so each wear layer is a full cell drawn at (0,0): no per-actor offsets.
// Poses: 0 idle, 1-4 walk cycle, 5 sitting at a desk seen from behind (never mirrored, glasses and shoes hidden).
import { loadImg, getImg, getTinted } from "./art.js";
import { TIERS, COLOR_HUES } from "./catalog.js";

export const ACTORS = ["thinh", "tuyen", "hung", "hai", "dan", "xinh", "huy_tran", "muoi", "ctv", "khach"];
export const ACTOR_OF = { thinh: "thinh", tuyen: "tuyen", hung: "hung", hai: "hai", dan: "dan", xinh: "xinh", huytran: "huy_tran", muoi: "muoi", ctv: "ctv", khach: "khach" };
export const SIT = 5;
export const CELL = { w: 192, h: 224, ax: 96, ay: 219.5 };
// slot -> layer, frames in its strip; paint order = this order
const LAYERS = [["shoes", "shoes", 5], ["top", "shirt", 6], ["glasses", "glasses", 1], ["hat", "hat", 1]];
export const WEAR_FRAMES = Object.fromEntries(LAYERS.map(([, l, n]) => [l, n]));
const DIR = "../v5/";   // art.js resolves paths under assets/v2/

export async function initActors() {
  await Promise.all(ACTORS.map((a) => Promise.all([loadImg(`${DIR}actors/${a}.png`), loadImg(`${DIR}actors/${a}_tee.png`)])));
}

// appearance {top:"t2_thoatngheo:3", ...} -> [{layer, file, hue, frames}]
export function wearList(appearance = {}) {
  const out = [];
  for (const [slot, layer, frames] of LAYERS) {
    const v = appearance[slot];
    if (!v) continue;
    const [tier, c = "0"] = v.split(":"), ti = TIERS.findIndex((t) => t.id === tier);
    if (ti < 0) continue;
    out.push({ id: `${layer}_${ti + 1}`, layer, frames, file: `${DIR}wear/${layer}_${ti + 1}`, hue: ti >= 4 ? 0 : COLOR_HUES[Number(c)] || 0 });
  }
  return out;
}

// Which strip + frame a layer uses on pose k, or null when the layer is hidden on that pose.
export function layerFrame(w, k) {
  if (k === SIT) {
    if (w.layer === "shoes" || w.layer === "glasses") return null;
    if (w.layer === "hat") return { file: w.file + "_back", f: 0 };
  }
  return { file: w.file, f: w.frames === 1 ? 0 : k };
}

export async function ensureActor(actorId, appearance) {
  await Promise.all(wearList(appearance).flatMap((w) => [loadImg(w.file + ".png"), w.layer === "hat" ? loadImg(w.file + "_back.png") : null]));
}

const frames = new Map();
// Offscreen 192x224 composite of one pose (cached). null while images are still loading.
export function actorFrame(actorId, appearance, k) {
  const wear = wearList(appearance), key = actorId + "|" + wear.map((w) => w.id + w.hue).join(",") + "|" + k;
  let c = frames.get(key);
  if (c) return c;
  const base = getImg(`${DIR}actors/${actorId}.png`), tee = getImg(`${DIR}actors/${actorId}_tee.png`);
  if (!base || !tee) return null;
  const parts = wear.map((w) => { const lf = layerFrame(w, k); return lf && { ...lf, w, img: getTinted(lf.file + ".png", w.hue) }; }).filter(Boolean);
  if (parts.some((p) => !p.img)) return null;
  const { w: W, h: H } = CELL;
  c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d");
  g.drawImage(base, k * W, 0, W, H, 0, 0, W, H);
  const shirt = parts.find((p) => p.w.layer === "shirt");
  if (shirt) {
    // hide the base white tee wherever the worn shirt does not cover it (e.g. behind a swinging arm)
    const m = document.createElement("canvas"); m.width = W; m.height = H;
    const mg = m.getContext("2d");
    mg.drawImage(tee, k * W, 0, W, H, 0, 0, W, H);
    mg.globalCompositeOperation = "destination-out"; mg.drawImage(shirt.img, shirt.f * W, 0, W, H, 0, 0, W, H);
    g.globalCompositeOperation = "destination-out"; g.drawImage(m, 0, 0); g.globalCompositeOperation = "source-over";
  }
  for (const p of parts) g.drawImage(p.img, p.f * W, 0, W, H, 0, 0, W, H);
  frames.set(key, c);
  return c;
}

// Pose for the moment: walk cycle 1-4 at 125 ms, else idle. Bob (px in cell space) is added in code because the art is locked.
export const frameIndex = (walking, ms) => (walking ? 1 + (Math.floor(ms / 125) % 4) : 0);
export const bobOf = (k, ms) => (k === 0 ? Math.round(Math.sin(ms / 430) * 1.5) : k === 2 || k === 4 ? -2 : 0);

// Draw feet-anchored at (x,y), `height` px tall. right=true mirrors (art faces left); sit=true uses the seated pose.
export function drawActor(ctx, actorId, appearance, x, y, height, right, walking, ms, sit = false) {
  const k = sit ? SIT : frameIndex(walking, ms), f = actorFrame(actorId, appearance, k);
  if (!f) return;
  const s = height / CELL.h, bob = sit ? 0 : bobOf(k, ms);
  ctx.save(); ctx.translate(x, y); ctx.scale((right && !sit ? -1 : 1) * s, s); ctx.drawImage(f, -CELL.ax, -CELL.ay + bob); ctx.restore();
}
