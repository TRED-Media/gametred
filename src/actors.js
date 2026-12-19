// Layered character art V5 (assets/v5, see tools/integrate_v5.py). Default facing is LEFT; right = mirrored.
// One shared body template for all 10 actors: cell 384x448 (the export size, so characters stay sharp on dense phone screens), feet at (192, 439).
// Head and torso are pixel-locked in every pose, so each wear layer is a full cell drawn at (0,0): no per-actor offsets.
// Poses: 0 idle, 1-4 walk cycle, 5 sitting at a desk seen from behind (never mirrored, glasses and shoes hidden).
import { loadImg, getImg, getTinted } from "./art.js";
import { TIERS, COLOR_HUES, isHiddenWear } from "./catalog.js";

export const ACTORS = ["thinh", "tuyen", "hung", "hai", "dan", "xinh", "huy_tran", "muoi", "ctv", "khach"];
export const ACTOR_OF = { thinh: "thinh", tuyen: "tuyen", hung: "hung", hai: "hai", dan: "dan", xinh: "xinh", huytran: "huy_tran", muoi: "muoi", ctv: "ctv", khach: "khach" };
export const SIT = 5;
export const CELL = { w: 384, h: 448, ax: 192, ay: 439 };
// Proportion fix for art V5: its bodies are ~20% narrower and ~20% longer than the earlier (approved) chibi look while
// the heads are the same size. Every composed frame is re-proportioned below the neck line: the body is squashed
// vertically towards the feet and widened around the body axis; the head only moves down to stay attached.
// Set sx = sy = 1 if a later art pack ships stockier bodies.
export const BODY_FIX = { neck: 278, sx: 1.08, sy: 0.84, ramp: 20 };
export const HEAD_DROP = (CELL.ay - BODY_FIX.neck) * (1 - BODY_FIX.sy);   // px the head moves down inside the cell
// Visible character height as a fraction of the cell height (art top at y=34, minus the head drop).
export const VISIBLE = (CELL.ay - 34 - HEAD_DROP) / CELL.h;
// slot -> layer, frames in its strip; paint order = this order
const LAYERS = [["top", "shirt", 6], ["shoes", "shoes", 5], ["glasses", "glasses", 1], ["hat", "hat", 1]];
export const WEAR_FRAMES = Object.fromEntries(LAYERS.map(([, l, n]) => [l, n]));
// White / black art (shoes T1, T4, glasses frames T1, T2) cannot change colour by hue-rotate: it is recoloured instead (art.js colorize).
const TINT_MODE = { shoes_1: "grey", shoes_4: "grey", glasses_1: "frame", glasses_2: "frame" };
const DIR = "../v5/";   // art.js resolves paths under assets/v2/

export async function initActors() {
  await Promise.all(ACTORS.map((a) => loadImg(`${DIR}actors/${a}.png`)));
}

// appearance {top:"t2_thoatngheo:3", ...} -> [{layer, file, hue, frames}]
export function wearList(appearance = {}) {
  const out = [];
  for (const [slot, layer, frames] of LAYERS) {
    const v = appearance[slot];
    if (!v) continue;
    const [tier, c = "0"] = v.split(":"), ti = TIERS.findIndex((t) => t.id === tier);
    if (ti < 0 || isHiddenWear(slot, ti)) continue;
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
  if (w.id === HEADSET) return { file: w.file + "_back", f: 0 };   // worn from its head-on art (see headset())
  return { file: w.file, f: w.frames === 1 ? 0 : k };
}

// CTV and guest bodies carry a lanyard / badge baked into the art; with a top worn they use a copy with it painted out.
const NO_BADGE = new Set(["ctv", "khach"]);
const bodyFile = (actorId, wear) => `${DIR}actors/${actorId}${NO_BADGE.has(actorId) && wear.some((w) => w.layer === "shirt") ? "_nb" : ""}.png`;

export async function ensureActor(actorId, appearance) {
  await loadImg(bodyFile(actorId, wearList(appearance)));
  await Promise.all(wearList(appearance).flatMap((w) => [loadImg(w.file + ".png"), w.layer === "hat" ? loadImg(w.file + "_back.png") : null]));
}

const frames = new Map();
// Offscreen cell-sized composite of one pose (cached). null while images are still loading.
export function actorFrame(actorId, appearance, k) {
  const wear = wearList(appearance), key = actorId + "|" + wear.map((w) => w.id + w.hue).join(",") + "|" + k;
  let c = frames.get(key);
  if (c) return c;
  const base = getImg(bodyFile(actorId, wear));
  if (!base) return null;
  const parts = wear.map((w) => { const lf = layerFrame(w, k); return lf && { ...lf, w, img: getTinted(lf.file + ".png", w.hue, TINT_MODE[w.id]) }; }).filter(Boolean);
  if (parts.some((p) => !p.img)) return null;
  const { w: W, h: H } = CELL;
  c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(base, k * W, 0, W, H, 0, 0, W, H);
  for (const p of parts) {
    if (p.w.layer === "shirt") dress(g, p.img, p.f, SHIRT_STYLE[p.w.id] || {}, p.w.hue);
    else if (p.w.layer === "shoes") shoe(g, p.img, p.f);
    else if (p.w.id === HEADSET) (k === SIT ? headsetBack : headset)(g, p.img);
    else if (p.w.layer === "hat" && BUILT_HAT[p.w.id]) builtHat(g, BUILT_HAT[p.w.id], k === SIT, p.w.hue);
    else if (p.w.layer === "hat" && HAT_FIT[p.w.id]) hat(g, p.img, HAT_FIT[p.w.id], k === SIT);
    else if (p.w.layer === "glasses") glasses(g, p.img, CLEAR_LENS.has(p.w.id));
    else g.drawImage(p.img, p.f * W, 0, W, H, 0, 0, W, H);
  }
  c = reproportion(c);
  frames.set(key, c);
  return c;
}

// ---- Dressing. The shirt art of V5 is a free-standing garment (same mannequin shape in every pose, no arms), so pasting
// it over the body hides the swinging arm and leaves it looking stuck on. Instead the garment is used as a TEXTURE for
// the body's own T-shirt: the base tee silhouette (which already follows the pose, with the near arm drawn in front and
// the body's ink outline around it) is repainted with the garment pixels. Long-sleeved tops also recolour the arms up
// to the hands, and formal outfits turn the bare legs into trousers. Nothing is erased, so no holes can appear.
// `solid` garments (hoodie, suit, coat) have no usable loose art: they are built on the body from a base colour plus
// details (see DETAIL below) that follow the chest axis measured on each pose, so they cannot drift off the body.
const SHIRT_STYLE = { shirt_1: {}, shirt_2: {}, shirt_3: { sleeves: true, solid: "#2f6fe0", detail: "hoodie" }, shirt_4: { sleeves: true, trousers: true, solid: "#2b303c", detail: "suit" }, shirt_5: { sleeves: true, trousers: true, solid: "#1d1c24", detail: "coat" } };
const TORSO = { y0: 266, y1: 400, arm: 360, hand: 24 };   // cell rows of the clothing band; arm blobs start above `arm`; hand radius
// Connected components (4-neighbour) of mask within rows [y0, y1): returns [{ px: [index...], minY, maxY }]
function blobs(mask, W, y0, y1) {
  const seen = new Uint8Array(mask.length), out = [];
  for (let s = y0 * W; s < y1 * W; s++) {
    if (!mask[s] || seen[s]) continue;
    const px = [s]; seen[s] = 1; let minY = y1, maxY = 0;
    for (let q = 0; q < px.length; q++) {
      const i = px[q], x = i % W, y = (i - x) / W;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      for (const j of [i - 1, i + 1, i - W, i + W]) {
        const jy = (j - (j % W)) / W;
        if (jy < y0 || jy >= y1 || Math.abs((j % W) - x) > 1 || !mask[j] || seen[j]) continue;
        seen[j] = 1; px.push(j);
      }
    }
    out.push({ px, minY, maxY });
  }
  return out;
}
// Hats. The hat art is drawn as wide as the biggest hairdo and down to the eyebrows, so pasted as it is it swallows the
// head. Each hat is scaled to the skull and lifted to the hairline; hats that cover the crown also tuck the hair above
// their rim inside (hair below the rim keeps showing), the crown just sits on top of the hair.
const HAT_BOX = { x0: 56, x1: 325, y0: 17, y1: 177, yBack: 181 };                    // art bounds, same for every hat
const HAT_FIT = {
  hat_1: { s: 0.86, bottom: 168, rim: 24, dx: -6, cut: 205 },   // cap
  hat_2: { s: 0.86, bottom: 172, rim: 22, dx: -6, cut: 205 },   // beanie
  hat_3: { s: 0.86, bottom: 170, rim: 30, dx: -6, cut: 205, bdx: 1 },   // bucket hat
  hat_5: { s: 0.62, bottom: 134, dx: -6 },            // crown
};
function hat(g, img, fit, back) {
  const { w: W, h: H } = CELL, b = HAT_BOX, y1 = back ? b.yBack : b.y1, w = b.x1 - b.x0 + 1, h = y1 - b.y0 + 1;
  const t = document.createElement("canvas"); t.width = W; t.height = H;
  const tg = t.getContext("2d"), cx = (b.x0 + b.x1) / 2 + (back ? fit.bdx ?? -fit.dx : fit.dx), dw = w * fit.s, dh = h * fit.s;
  tg.imageSmoothingQuality = "high";
  tg.drawImage(img, b.x0, b.y0, w, h, cx - dw / 2, fit.bottom - dh, dw, dh);
  const head = document.createElement("canvas"); head.width = W; head.height = H; head.getContext("2d").drawImage(g.canvas, 0, 0);   // the bare head, before any hair is hidden
  if (fit.rim) {   // hair above the rim line that the hat does not cover goes inside the hat
    const A = tg.getImageData(0, 0, W, H).data, lim = fit.bottom - fit.rim;
    g.save(); g.globalCompositeOperation = "destination-out";
    for (let x = 0; x < W; x++) {
      let top = lim; for (let y = 0; y < lim; y++) if (A[(y * W + x) * 4 + 3] > 40) { top = y; break; }
      g.fillRect(x, 0, 1, top);   // erase above the hat's top edge in this column, keep hair seen through openings
    }
    g.restore();
  }
  if (back || !fit.cut) { g.drawImage(t, 0, 0); return; }
  // Side view: the rear half of the hat is behind the head, so it must not stick out past the head's outline.
  // It is clipped to the head silhouette (grown a little upwards for the volume of the dome and slightly sideways).
  const rear = document.createElement("canvas"); rear.width = W; rear.height = H;
  const rg = rear.getContext("2d"); rg.drawImage(t, 0, 0);
  const mask = document.createElement("canvas"); mask.width = W; mask.height = H;
  const mg = mask.getContext("2d");
  // Smooth skull ellipse (not the hair outline, which is spiky on some actors and would make the hat edge jagged);
  // everything above the rim band is the dome and stays whole.
  mg.fillRect(0, 0, W, fit.bottom - fit.rim);
  mg.beginPath(); mg.ellipse(181, 165, 120, 130, 0, 0, Math.PI * 2); mg.fill();
  rg.globalCompositeOperation = "destination-in"; rg.drawImage(mask, 0, 0);
  g.save(); g.beginPath(); g.rect(0, 0, fit.cut, H); g.clip(); g.drawImage(t, 0, 0); g.restore();
  g.save(); g.beginPath(); g.rect(fit.cut, 0, W - fit.cut, H); g.clip(); g.drawImage(rear, 0, 0); g.restore();
  // the back of the head overlaps the rear of the rim: hair below a line that slopes down towards the nape is drawn over the hat
  const lim = fit.bottom - fit.rim * 0.5, hairOver = document.createElement("canvas"); hairOver.width = W; hairOver.height = H;
  const hg = hairOver.getContext("2d"); hg.drawImage(head, 0, 0);
  hg.globalCompositeOperation = "destination-in"; hg.beginPath(); hg.moveTo(fit.cut, lim); hg.lineTo(W, lim + (W - fit.cut) * 0.5); hg.lineTo(W, H); hg.lineTo(fit.cut, H); hg.closePath(); hg.fill();
  g.drawImage(hairOver, 0, 0);
}
// ---- Built hats (cap, beanie, bucket). The loose hat art cannot be fitted to ten different hairdos, so these three are
// drawn on the head: the dome is the silhouette of the actor's own head and hair above the rim line (grown a little),
// so it fits every hairstyle by construction; the rim line follows the head's tilt per pose. Seen from behind the
// same dome is drawn symmetrically. Hair below the rim stays visible, hair above it is hidden inside the hat.
const BUILT_HAT = { hat_1: { kind: "cap", base: "#d9a066" }, hat_2: { kind: "beanie", base: "#3f9a4d" }, hat_3: { kind: "bucket", base: "#2f4a8a" } };
const RIM = { front: [112, 158, 292, 178], back: [90, 176, 300, 176] };
const RIM_LIFT = { cap: 0, beanie: 8, bucket: 12 };   // bucket brim and beanie cuff sit higher so they never touch the eyes or glasses   // x0, y0, x1, y1 of the rim line (side view / seen from behind)
function builtHat(g, spec, back, hue) {
  const { w: W, h: H } = CELL, A = g.getImageData(0, 0, W, H).data, [rx0, ry0, rx1, ry1] = back ? RIM.back : RIM.front;
  const rimY = (x) => { const t = Math.max(0, Math.min(1, (x - rx0) / (rx1 - rx0))); return ry0 - RIM_LIFT[spec.kind] + (ry1 - ry0) * t + (back ? 8 * Math.sin(Math.PI * t) : 5 * Math.sin(Math.PI * t)); };
  const MAXY = 200, XMIN = 76, XMAX = back ? 312 : 304;
  let top = -1; const xl = new Array(MAXY + 1).fill(null), xr = new Array(MAXY + 1).fill(null);
  for (let y = 10; y <= MAXY; y++) {
    let a = -1, b = -1;
    for (let x = XMIN; x <= XMAX; x++) if (A[(y * W + x) * 4 + 3] > 128) { if (a < 0) a = x; b = x; }
    if (b - a > 6) { xl[y] = a; xr[y] = b; if (top < 0) top = y; }
  }
  if (top < 0) return;
  for (let y = 0; y <= MAXY; y++) if (xl[y] === null) { xl[y] = 190; xr[y] = 190; }
  const sm = (arr) => arr.map((_, y) => { let s = 0, n = 0; for (let k = -7; k <= 7; k++) { const v = arr[y + k]; if (v !== undefined) { s += v; n++; } } return s / n; });
  const L0 = sm(sm(sm(xl))), R0 = sm(sm(sm(xr))), rimMid = rimY((rx0 + rx1) / 2), my = Math.round(rimMid) - 40, cl = (v, a, b) => Math.max(a, Math.min(b, v));
  // Dome = a superellipse sized from this actor's head, clamped so one odd hairdo (ponytail, tufts) cannot make a lopsided hat.
  const ex = cl((L0[my] + R0[my]) / 2, 172, 200), ea = cl((R0[my] - L0[my]) / 2 + 4, 104, 128), eb = cl(rimMid - top + 4, 108, 136) * ({ cap: 0.92, beanie: 1, bucket: 0.82 }[spec.kind]);
  const lim = (y) => { const u = (rimMid - y) / eb; return u >= 1 ? 0 : ea * Math.pow(1 - u * u * u * u, 0.5); };
  const L = L0.map((v, y) => ex - lim(y)), R = R0.map((v, y) => ex + lim(y)), m = spec.kind === "bucket" ? 4 : 7, ty = Math.round(rimMid - eb) - 2, cxm = ex, col = hueRgb(spec.base, hue);
  const t = document.createElement("canvas"); t.width = W; t.height = H;
  const c = t.getContext("2d"); c.lineJoin = "round"; c.lineCap = "round";
  const dome = () => { c.beginPath(); c.moveTo(cxm, ty); for (let y = ty + 2; y <= MAXY; y += 2) c.lineTo(Math.max(XMIN - 6, L[Math.min(y, MAXY)] - m), y); for (let y = MAXY; y >= ty + 2; y -= 2) c.lineTo(Math.min(XMAX + 4, R[Math.min(y, MAXY)] + m), y); c.closePath(); };
  const above = () => { c.beginPath(); c.moveTo(0, 0); c.lineTo(W, 0); for (let x = W; x >= 0; x -= 4) c.lineTo(x, rimY(x)); c.closePath(); };   // region above the rim line
  const left = Math.max(XMIN, L[Math.min(MAXY, Math.round(rimY(rx0)))]) - m, right = Math.min(XMAX, R[Math.min(MAXY, Math.round(rimY(rx1)))]) + m;
  const shade = (k) => rgb(col, k);
  const brim = (half) => {   // the bucket-hat brim, drawn in two halves around the head
    const cx = (left + right) / 2, cy = rimY(cx) + 2, rx = (right - left) / 2 + 38, ry = back ? 16 : 11;
    c.save(); c.beginPath(); if (half === "back") c.rect(0, 0, W, cy); else c.rect(0, cy, W, H);
    c.clip(); ell(c, cx, cy, rx, ry, shade(0.78), INK, 5); c.restore();
  };
  const bodyPass = () => {
    c.save(); dome(); c.clip(); above(); c.clip();   // dome clipped to the area above the rim
    const gr = c.createLinearGradient(left, 0, right, 0); gr.addColorStop(0, shade(1.18)); gr.addColorStop(0.55, shade(1)); gr.addColorStop(1, shade(0.78));
    c.fillStyle = gr; c.fillRect(0, 0, W, H);
    if (spec.kind === "beanie") {   // ribbed knit
      c.strokeStyle = rgb(col, 0.72); c.lineWidth = 3;
      for (let x = left + 6; x < right; x += 14) { c.beginPath(); c.moveTo(x, ty + 6); c.lineTo(x + (x - cxm) * 0.05, rimY(x) - 24); c.stroke(); }
    } else if (spec.kind === "cap" && !back) {   // panel seams meeting at the button
      c.strokeStyle = rgb(col, 0.7); c.lineWidth = 3;
      for (const f of [0.28, 0.5, 0.74]) { const x = left + (right - left) * f; c.beginPath(); c.moveTo(cxm, ty + 4); c.quadraticCurveTo((cxm + x) / 2, (ty + rimY(x)) / 2 - 10, x, rimY(x) - 2); c.stroke(); }
    } else if (spec.kind === "cap") { c.strokeStyle = rgb(col, 0.7); c.lineWidth = 3; c.beginPath(); c.moveTo(cxm, ty + 4); c.lineTo(cxm, rimY(cxm)); c.stroke(); }
    c.restore();
    c.save(); above(); c.clip(); dome(); c.strokeStyle = INK; c.lineWidth = 6; c.stroke(); c.restore();   // ink outline of the dome
  };
  {   // hair above the rim that the dome does not cover is pressed flat: erase it from the body
    const e = document.createElement("canvas"); e.width = W; e.height = H; const eg = e.getContext("2d");
    eg.fillStyle = "#000"; eg.beginPath(); eg.moveTo(0, 0); eg.lineTo(W, 0); for (let x = W; x >= 0; x -= 4) eg.lineTo(x, rimY(x) + (spec.kind === "bucket" ? 12 : 0)); eg.closePath(); eg.fill();   // the bucket brim also hides hair just below the rim
    eg.globalCompositeOperation = "destination-out"; eg.beginPath(); eg.moveTo(cxm, ty); for (let y = ty + 2; y <= MAXY; y += 2) eg.lineTo(L[Math.min(y, MAXY)] - m + 3, y); for (let y = MAXY; y >= ty + 2; y -= 2) eg.lineTo(R[Math.min(y, MAXY)] + m - 3, y); eg.closePath(); eg.fill();
    g.save(); g.globalCompositeOperation = "destination-out"; g.drawImage(e, 0, 0); g.restore();
  }
  if (spec.kind === "bucket") brim("back");
  bodyPass();
  // band / cuff along the rim
  const bandH = spec.kind === "beanie" ? 26 : spec.kind === "bucket" ? 12 : 10;
  c.save(); above(); c.clip(); c.beginPath();
  for (let x = left; x <= right; x += 4) c.lineTo(x, rimY(x) - bandH); for (let x = right; x >= left; x -= 4) c.lineTo(x, rimY(x));
  c.closePath(); c.fillStyle = shade(spec.kind === "beanie" ? 0.88 : 0.7); c.fill(); c.strokeStyle = INK; c.lineWidth = 4; c.stroke(); c.restore();
  if (spec.kind === "beanie" && !back) { const x = left + (right - left) * 0.3, y = rimY(x) - 15; poly(c, [[x - 11, y - 9], [x + 11, y - 9], [x + 11, y + 9], [x - 11, y + 9]], "#f0a43a", INK, 3); }
  if (spec.kind === "bucket") { brim("front"); if (!back) for (const f of [0.35, 0.5]) { const x = left + (right - left) * f; ell(c, x, rimY(x) - 5, 3.2, 3.2, "#e8c050", INK, 2); } }
  if (spec.kind === "cap" && !back) {   // visor pointing the way the face looks (left)
    const fx = left + 6, fy = rimY(fx);
    c.beginPath(); c.moveTo(fx + 34, fy - 8); c.quadraticCurveTo(fx - 20, fy - 20, fx - 76, fy + 8); c.quadraticCurveTo(fx - 80, fy + 24, fx - 52, fy + 28); c.quadraticCurveTo(fx - 4, fy + 30, fx + 36, fy + 10); c.closePath();
    c.fillStyle = shade(0.86); c.fill(); c.strokeStyle = INK; c.lineWidth = 5; c.stroke();
    c.strokeStyle = rgb(col, 0.62); c.lineWidth = 3; c.beginPath(); c.moveTo(fx + 30, fy + 2); c.quadraticCurveTo(fx - 16, fy + 4, fx - 66, fy + 18); c.stroke();
  }
  if (spec.kind === "cap") ell(c, cxm, ty + 4, 6, 4, shade(0.7), INK, 3);   // button
  if (spec.kind === "cap" && back) { poly(c, [[cxm - 18, rimY(cxm) - 2], [cxm + 18, rimY(cxm) - 2], [cxm + 16, rimY(cxm) + 8], [cxm - 16, rimY(cxm) + 8]], shade(0.6), INK, 3); }   // size strap
  g.drawImage(t, 0, 0);
}
// Glasses: the art is wider than the face and its clear lenses are painted solid, which hides the eyes.
// They are scaled to the face around the eye line and clear lenses are made see-through.
const CLEAR_LENS = new Set(["glasses_1", "glasses_2", "glasses_4"]), SPECS = { cx: 168, cy: 210, s: 0.86, lens: 0.1, ox: 140, mx: 106.5, kx: 0.68 };   // ox: eye x of the near lens; mx: its x in the art; kx: horizontal squash
function glasses(g, img, clear) {
  const { w: W, h: H } = CELL, t = document.createElement("canvas"); t.width = W; t.height = H;
  const tg = t.getContext("2d", { willReadFrequently: true }), { cy, s, ox, mx, kx } = SPECS;
  tg.imageSmoothingQuality = "high";
  tg.drawImage(img, 0, 0, W, H, ox - mx * kx, cy - cy * s, W * kx, H * s);
  if (clear) {
    const id = tg.getImageData(0, 0, W, H), D = id.data;
    for (let i = 0; i < D.length; i += 4) if (D[i + 3] > 0 && Math.min(D[i], D[i + 1], D[i + 2]) > 165) D[i + 3] *= SPECS.lens;
    tg.putImageData(id, 0, 0);
  }
  g.drawImage(t, 0, 0);
}
// Headphones (hat tier 4). Their side art is a loose pair of headphones lying on top of the hair, so on the walking
// poses they are built on the head instead: the ear cup from the head-on art sits over the ear and the band runs from
// it over the crown; the far half is behind the head.
const HEADSET = "hat_4", EAR = { x: 262, y: 210 }, CROWN = { x: 194, y: 34 }, CUP = [244, 90, 82, 92];   // CUP = right ear cup in the head-on art
// Top row of this actor's hair (the band of the headphones rests on it instead of a fixed height)
function hairTop(g) {
  const A = g.getImageData(150, 0, 110, 160).data;
  for (let y = 0; y < 160; y++) for (let x = 0; x < 110; x++) if (A[(y * 110 + x) * 4 + 3] > 128) return y;
  return 34;
}
function headset(g, img) {
  const t = document.createElement("canvas"); t.width = CELL.w; t.height = CELL.h;
  const tg = t.getContext("2d", { willReadFrequently: true }); tg.drawImage(img, 0, 0);
  const px = (x, y) => { const d = tg.getImageData(x, y, 1, 1).data; return `rgb(${d[0]},${d[1]},${d[2]})`; };
  const red = px(192, 26), [cx, cy, cw, ch] = CUP, k = 0.9, top = EAR.y - 24, rx = EAR.x - CROWN.x, ry = top - (hairTop(g) - 2);
  const band = (from, to) => {   // quarter ellipse through the crown, angles in turns from the right ear
    for (const [w, col] of [[20, "#1b1b2a"], [12, red]]) { g.strokeStyle = col; g.lineWidth = w; g.lineCap = "round"; g.beginPath(); g.ellipse(CROWN.x, top, rx, ry, 0, -from * Math.PI, -to * Math.PI, true); g.stroke(); }
    g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 3; g.beginPath(); g.ellipse(CROWN.x, top, rx - 3, ry - 3, 0, -from * Math.PI, -to * Math.PI, true); g.stroke();
  };
  g.save();
  g.globalCompositeOperation = "source-over"; band(0.04, 0.56);                                       // near side: over the hair
  g.drawImage(t, cx, cy, cw, ch, EAR.x - (cw * k) / 2 + 2, EAR.y - (ch * k) / 2, cw * k, ch * k);     // cup over the ear
  g.restore();
}
// Seen from behind the art's cups hang above the ears and are wider than the head: draw them lower and narrower,
// and run the band over the crown the same way as in the front view.
function headsetBack(g, img) {
  const S = 0.85, top = 95, h = 181 - top, cy = 242, HC = 196, AX = 190.5;
  const t = document.createElement("canvas"); t.width = CELL.w; t.height = CELL.h;
  const tg = t.getContext("2d", { willReadFrequently: true }); tg.drawImage(img, 0, 0);
  let red = "#d62a2a", best = 0;   // band colour = the most saturated pixel of the ear cups (follows hue variants)
  const cup = tg.getImageData(40, 100, 90, 80).data;
  for (let i = 0; i < cup.length; i += 4) { const sat = Math.max(cup[i], cup[i + 1], cup[i + 2]) - Math.min(cup[i], cup[i + 1], cup[i + 2]); if (cup[i + 3] > 250 && sat > best) { best = sat; red = `rgb(${cup[i]},${cup[i + 1]},${cup[i + 2]})`; } }
  const rx = 84, cyb = cy - h * S, ry = cyb + 6 - (hairTop(g) - 4);
  g.save();
  for (const [w, col] of [[20, "#1b1b2a"], [12, red]]) { g.strokeStyle = col; g.lineWidth = w; g.lineCap = "round"; g.beginPath(); g.ellipse(HC, cyb + 6, rx, ry, 0, Math.PI, 2 * Math.PI); g.stroke(); }
  g.drawImage(img, 0, top, CELL.w, h, HC - AX * S, cy - h * S, CELL.w * S, h * S);
  g.restore();
}
// Shoes: the shoe art is drawn bigger than the body's feet and at slightly different spots per pose,
// so each drawn shoe is fitted onto the matching foot of the body instead of being pasted at its own position.
const FEET_Y = 388;
function box(b, W) { let x0 = W, x1 = 0; for (const i of b.px) { const x = i % W; if (x < x0) x0 = x; if (x > x1) x1 = x; } return { x0, x1, y0: b.minY, y1: b.maxY, px: b.px }; }
function union(bs) { return bs.length ? [{ x0: Math.min(...bs.map((b) => b.x0)), x1: Math.max(...bs.map((b) => b.x1)), y0: Math.min(...bs.map((b) => b.y0)), y1: Math.max(...bs.map((b) => b.y1)), px: bs.flatMap((b) => b.px) }] : []; }
function shoe(g, img, f) {
  const { w: W, h: H } = CELL, N = W * H;
  const tmp = document.createElement("canvas"); tmp.width = W; tmp.height = H;
  const tg = tmp.getContext("2d", { willReadFrequently: true }); tg.drawImage(img, f * W, 0, W, H, 0, 0, W, H);
  const G = tg.getImageData(0, 0, W, H).data, id = g.getImageData(0, 0, W, H), B = id.data;
  const foot = new Uint8Array(N), art = new Uint8Array(N), solid = [];
  for (let i = FEET_Y * W; i < N; i++) {
    const r = B[i * 4], gr = B[i * 4 + 1], b = B[i * 4 + 2], mn = Math.min(r, gr, b);
    if (B[i * 4 + 3] > 128 && mn > 105 && Math.max(r, gr, b) - mn < 40) foot[i] = 1;   // the body's plain white sneakers
  }
  for (let i = 0; i < N; i++) if (G[i * 4 + 3] > 128) { art[i] = 1; if (G[i * 4 + 3] > 240) solid.push(i); }
  const big = (b) => b.px.length >= 80, byX = (a, b) => a.x0 - b.x0;
  let feet = blobs(foot, W, FEET_Y, H - 1).filter(big).map((b) => box(b, W)).sort(byX);
  let arts = blobs(art, W, 0, H - 1).filter(big).map((b) => box(b, W)).sort(byX);
  if (!feet.length || !arts.length) { g.drawImage(tmp, 0, 0); return; }
  if (feet.length !== arts.length) { feet = union(feet); arts = union(arts); }
  // hide the white sneaker under the new shoe with the shoe's main colour
  const gl = (i) => G[i * 4] * 3 + G[i * 4 + 1] * 6 + G[i * 4 + 2], mid = solid.sort((a, b) => gl(a) - gl(b))[solid.length >> 1];
  if (mid !== undefined) for (const ft of feet) for (const i of ft.px) { const k = (B[i * 4] + B[i * 4 + 1] + B[i * 4 + 2]) / 720; B[i * 4] = G[mid * 4] * k; B[i * 4 + 1] = G[mid * 4 + 1] * k; B[i * 4 + 2] = G[mid * 4 + 2] * k; }
  g.putImageData(id, 0, 0);
  const pad = 4;   // the foot box is the white fill only; the art box includes its ink outline
  feet.forEach((ft, n) => { const a = arts[n]; g.drawImage(tmp, a.x0, a.y0, a.x1 - a.x0 + 1, a.y1 - a.y0 + 1, ft.x0 - pad, ft.y0 - pad, ft.x1 - ft.x0 + 1 + pad * 2, ft.y1 - ft.y0 + 1 + pad * 2); });
}
function dress(g, img, f, style, hue = 0) {
  const { w: W, h: H } = CELL, N = W * H, { y0, y1 } = TORSO;
  const tmp = document.createElement("canvas"); tmp.width = W; tmp.height = H;
  const tg = tmp.getContext("2d", { willReadFrequently: true }); tg.drawImage(img, f * W, 0, W, H, 0, 0, W, H);
  const G = tg.getImageData(0, 0, W, H).data, id = g.getImageData(0, 0, W, H), B = id.data;
  const white = new Uint8Array(N), skin = new Uint8Array(N), cloth = new Uint8Array(N);
  for (let i = y0 * W; i < N; i++) {
    const r = B[i * 4], gr = B[i * 4 + 1], b = B[i * 4 + 2];
    if (B[i * 4 + 3] < 128) continue;
    const mx = Math.max(r, gr, b), mn = Math.min(r, gr, b);
    if (mn > 170 && mx - mn < 34) white[i] = 1;                                   // T-shirt (and shoes, lower down)
    else if (r > 185 && gr > 130 && b > 95 && r - b > 28 && r >= gr) skin[i] = 1;
  }
  // the base T-shirt = the biggest white blob in the torso band
  // (the swinging arm can split it, so smaller white blobs that start in the torso rows belong to it too)
  const whites = blobs(white, W, y0, y1).sort((a, b) => b.px.length - a.px.length), main = whites[0];
  if (!main) { g.drawImage(tmp, 0, 0); return; }
  const tee = { px: [], minY: main.minY, maxY: main.maxY };
  for (const b of whites) if (b === main || (b.px.length >= 24 && b.minY >= main.minY - 4 && b.minY <= main.maxY + 32 && b.minY < TORSO.arm + 16)) { tee.px.push(...b.px); tee.maxY = Math.max(tee.maxY, b.maxY); }
  for (const i of tee.px) cloth[i] = 1;
  tee.minX = W; tee.maxX = 0; for (const i of tee.px) { const x = i % W; if (x < tee.minX) tee.minX = x; if (x > tee.maxX) tee.maxX = x; }
  // shaded folds of the tee are grey, not white: grow the tee over light grey neighbours
  const grey = (i) => { const r = B[i * 4], gr = B[i * 4 + 1], bl = B[i * 4 + 2], mn = Math.min(r, gr, bl); return B[i * 4 + 3] > 200 && mn > 105 && Math.max(r, gr, bl) - mn < 40; };
  for (let q = tee.px.slice(), i; (i = q.pop()) !== undefined;) for (const j of [i - 1, i + 1, i - W, i + W]) {
    const y = (j / W) | 0;
    if (y >= tee.minY && y <= y1 && !cloth[j] && !skin[j] && grey(j)) { cloth[j] = 1; tee.px.push(j); q.push(j); if (y > tee.maxY) tee.maxY = y; }
  }
  // The CTV / guest bodies have a lanyard and badge baked into the art. Once a top is worn they are covered by it:
  // their pixels (red cord, navy badge frame) join the garment, and the cord stretch above the neckline gets skin colour.
  const lanyard = [], fb = { x0: W, x1: 0, y0: H, y1: 0, n: 0 };
  {
    let sr = 0, sg = 0, sb = 0, sn = 0;
    for (let y = BODY_FIX.neck + 2; y < BODY_FIX.neck + 14; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (skin[i]) { sr += B[i * 4]; sg += B[i * 4 + 1]; sb += B[i * 4 + 2]; sn++; } }
    for (let y = tee.minY - 14; y <= Math.min(tee.maxY + 30, TORSO.y1); y++) for (let x = tee.minX - 8; x <= tee.maxX + 8; x++) {
      const i = y * W + x, r = B[i * 4], gr = B[i * 4 + 1], b = B[i * 4 + 2];
      if (B[i * 4 + 3] < 128 || cloth[i]) continue;
      const cord = r > 150 && gr < 100 && b < 120 && r - gr > 70, frame = b > 85 && b > r + 55 && b > gr + 45 && r < 110;   // saturated navy only (the shorts are a greyer navy)
      if (!cord && !frame) continue;
      if (frame) { fb.x0 = Math.min(fb.x0, x); fb.x1 = Math.max(fb.x1, x); fb.y0 = Math.min(fb.y0, y); fb.y1 = Math.max(fb.y1, y); fb.n++; }
      if (y >= tee.minY - 1) { cloth[i] = 1; lanyard.push(i); } else if (sn && cord) { B[i * 4] = sr / sn; B[i * 4 + 1] = sg / sn; B[i * 4 + 2] = sb / sn; }
    }
  }
  // garment interior (its own ink outline is dropped: the body keeps its outline) and mean colour
  const ga = style.solid ? () => false : (i) => G[i * 4 + 3] > 200, inner = new Uint8Array(N), ins = [];
  if (!style.solid) for (let i = 4 * W; i < N - 4 * W; i++) if (ga(i) && ga(i - 4) && ga(i + 4) && ga(i - 4 * W) && ga(i + 4 * W)) { inner[i] = 1; ins.push(i); }
  if (!ins.length && !style.solid) return;
  // main colour = the median pixel by brightness (a mean would turn black-and-gold into olive)
  const gl = (i) => G[i * 4] * 3 + G[i * 4 + 1] * 6 + G[i * 4 + 2], mid = style.solid ? 0 : ins.sort((a, b) => gl(a) - gl(b))[ins.length >> 1];
  const col = style.solid ? hueRgb(style.solid, hue) : [G[mid * 4], G[mid * 4 + 1], G[mid * 4 + 2]], paint = (i, c, lum, ref) => { const k = Math.max(0.55, Math.min(1.15, lum / ref)); B[i * 4] = Math.min(255, c[0] * k); B[i * 4 + 1] = Math.min(255, c[1] * k); B[i * 4 + 2] = Math.min(255, c[2] * k); };
  const lum = (i) => (B[i * 4] * 3 + B[i * 4 + 1] * 6 + B[i * 4 + 2]) / 10;
  let cx = 0; for (const i of tee.px) cx += i % W; cx /= tee.px.length;
  for (const i of tee.px) {
    if (inner[i]) { B[i * 4] = G[i * 4]; B[i * 4 + 1] = G[i * 4 + 1]; B[i * 4 + 2] = G[i * 4 + 2]; }
    else paint(i, col, lum(i), 242);
  }
  if (fb.n > 40) {   // the whole badge: frame box grown by 3px, everything in it that is not skin or dark ink (white face, red square, blended edges)
    const seen = new Set(lanyard);
    for (let y = fb.y0 - 4; y <= fb.y1 + 4; y++) for (let x = fb.x0 - 4; x <= fb.x1 + 4; x++) {
      const i = y * W + x; if (seen.has(i) || skin[i] || B[i * 4 + 3] < 128) continue;
      const lm = (B[i * 4] * 3 + B[i * 4 + 1] * 6 + B[i * 4 + 2]) / 10;
      if (lm < 70 && !(B[i * 4 + 2] > B[i * 4] + 40)) continue;   // near-black body outline stays, navy badge frame goes
      cloth[i] = 1; seen.add(i); lanyard.push(i);
    }
  }
  for (const i of lanyard.slice()) for (const j of [i - 1, i + 1, i - W, i + W]) {   // anti-aliased fringe of the cord: reddish pixels touching it
    if (cloth[j] && !lanyard.includes(j) && B[j * 4] - B[j * 4 + 1] > 40 && !skin[j] && ((j / W) | 0) >= tee.minY) lanyard.push(j);
  }
  if (lanyard.length) {   // fill the covered lanyard / badge pixels from the garment around them (no shading guesses)
    const todo = new Set(lanyard);
    for (let pass = 0; pass < 14 && todo.size; pass++) {
      const done = [];
      for (const i of todo) {
        let r = 0, gg = 0, b = 0, n = 0;
        for (const j of [i - 1, i + 1, i - W, i + W, i - W - 1, i + W + 1, i - W + 1, i + W - 1]) if ((cloth[j] || pass >= 6) && !skin[j] && B[j * 4 + 3] > 128 && !todo.has(j)) { r += B[j * 4]; gg += B[j * 4 + 1]; b += B[j * 4 + 2]; n++; }
        if (n) { B[i * 4] = r / n; B[i * 4 + 1] = gg / n; B[i * 4 + 2] = b / n; done.push(i); }
      }
      for (const i of done) todo.delete(i);
    }
  }
  // collar above the tee neckline and hem below the tee: garment pixels drawn as they are, never over arms or hands
  const near = (m, i) => m[i] || m[i - 2] || m[i + 2] || m[i - 2 * W] || m[i + 2 * W] || m[i - 4] || m[i + 4];
  for (let y = BODY_FIX.neck - 6; y < tee.maxY + 28 && y < H - 2; y++) for (let x = 4; x < W - 4; x++) {
    const i = y * W + x;
    if (cloth[i] || !ga(i) || B[i * 4 + 3] < 128) continue;
    const collar = y <= tee.minY + 6 && Math.abs(x - cx) < 48 && !skin[i], hem = y >= tee.maxY - 2 && y <= tee.maxY + 10 && !near(skin, i) && !white[i];
    if (collar || hem) { B[i * 4] = G[i * 4]; B[i * 4 + 1] = G[i * 4 + 1]; B[i * 4 + 2] = G[i * 4 + 2]; }
  }
  const painted = new Uint8Array(N);   // pixels recoloured as sleeves / trousers
  if (style.sleeves || style.trousers) {
    const dark = col.map((v) => v * 0.82), hand2 = (f === SIT ? 8 : TORSO.hand) ** 2;
    const mark = (i, c, ref) => { paint(i, c, lum(i), ref); painted[i] = c === dark ? 2 : 1; };
    if (style.trousers) {   // the navy shorts become part of the trousers
      let top = tee.maxY - 4; const leg = blobs(skin, W, TORSO.arm, H).filter((b) => b.px.length > 60);
      const legTop = leg.length ? Math.min(...leg.map((b) => b.minY)) : H;
      for (let y = top; y < Math.min(H - 4, legTop + 40); y++) for (let x = 4; x < W - 4; x++) {
        const i = y * W + x, r = B[i * 4], gr = B[i * 4 + 1], b = B[i * 4 + 2];
        if (B[i * 4 + 3] > 200 && b > r + 12 && b > gr + 4 && r + gr + b < 330 && !cloth[i] && !skin[i]) mark(i, dark, 70);
      }
    }
    for (const blob of blobs(skin, W, BODY_FIX.neck, H)) {
      if (blob.minY <= BODY_FIX.neck + 2) continue;                                 // neck
      if (blob.minY > TORSO.arm) { if (style.trousers) for (const i of blob.px) mark(i, dark, 225); continue; }   // leg
      if (!style.sleeves) continue;
      // arm: everything but the hand (the part farthest from the shoulder) becomes sleeve
      let far = blob.px[0], fd = -1; const sy = BODY_FIX.neck + 18;
      for (const i of blob.px) { const d = (i % W - cx) ** 2 + (Math.floor(i / W) - sy) ** 2; if (d > fd) { fd = d; far = i; } }
      const fx = far % W, fy = Math.floor(far / W), r2 = hand2;
      for (const i of blob.px) if ((i % W - fx) ** 2 + (Math.floor(i / W) - fy) ** 2 > r2) mark(i, col, 225);
    }
    for (let pass = 0; pass < (style.trousers ? 14 : 3); pass++) {   // trousers: shaded parts of the far leg are not matched by the plain skin test, so the fill walks further   // anti-aliased skin next to the ink outline gets the same colour (no dotted fringe)
      const add = [];
      for (let y = TORSO.y0; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
        const i = y * W + x;
        if (painted[i] || B[i * 4 + 3] < 128 || (pass >= 3 && y < 385) || !(painted[i - 1] || painted[i + 1] || painted[i - W] || painted[i + W])) continue;
        const r = B[i * 4], gr = B[i * 4 + 1], b = B[i * 4 + 2];
        if (r - b > 14 && r + gr + b > (y >= 385 ? 250 : 330) && !cloth[i]) add.push([i, painted[i - 1] || painted[i + 1] || painted[i - W] || painted[i + W]]);
      }
      for (const [i, v] of add) mark(i, v === 2 ? dark : col, 225);
    }
  }
  g.putImageData(id, 0, 0);
  if (style.detail) {
    const ink = new Uint8Array(N); for (let i = 0; i < N; i++) ink[i] = cloth[i];
    drawDetail(g, DETAIL[style.detail], { W, H, cx, tee, col, f, back: f === SIT, ax: chestAxis(skin, W, cx) }, ink, skin);
  }
}

// ---- Detail painters for the built-on garments. Everything is drawn on a scratch canvas and clipped to the garment
// (tee + painted sleeves/trousers, plus the neck skin right above the tee for hoods and collars), so nothing leaves the body.
function hueRgb(hex, hue) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2;
  let h = d === 0 ? 0 : mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1)); h = (h * 60 + hue + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * sat, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2, k = Math.floor(h / 60);
  const [R, G, B] = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][k % 6];
  return [(R + m) * 255, (G + m) * 255, (B + m) * 255];
}
// chest centre line: x of the neck skin just under the head (falls back to the tee centre)
function chestAxis(skin, W, fallback) {
  let sum = 0, n = 0;
  for (let y = BODY_FIX.neck + 2; y < BODY_FIX.neck + 22; y++) for (let x = 0; x < W; x++) if (skin[y * W + x]) { sum += x; n++; }
  return n > 40 ? sum / n : fallback;
}
function drawDetail(g, fn, c, mask, skin) {
  const { W, H } = c, m = document.createElement("canvas"); m.width = W; m.height = H;
  const mg = m.getContext("2d"), id = mg.createImageData(W, H), top = c.tee.minY;
  for (let i = 0; i < W * H; i++) { const y = (i / W) | 0; if (mask[i]) id.data[i * 4 + 3] = 255; }
  mg.putImageData(id, 0, 0);
  const t = document.createElement("canvas"); t.width = W; t.height = H;
  const tg = t.getContext("2d"); tg.lineJoin = "round"; tg.lineCap = "round";
  fn(tg, { ...c, top, bot: c.tee.maxY, h: c.tee.maxY - top });
  tg.globalCompositeOperation = "destination-in"; tg.drawImage(m, 0, 0);
  g.drawImage(t, 0, 0);
}
const INK = "#1a1420", rgb = (c, k = 1) => `rgb(${Math.min(255, c[0] * k) | 0},${Math.min(255, c[1] * k) | 0},${Math.min(255, c[2] * k) | 0})`;
const poly = (g, pts, fill, stroke = INK, lw = 3) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); } };
const ell = (g, x, y, rx, ry, fill, stroke = INK, lw = 3) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); } };
const DETAIL = {
  hoodie(g, { col, ax, top, bot, h, back }) {
    g.fillStyle = rgb(col, 0.72); g.fillRect(0, bot - 12, 999, 14);                          // ribbed hem
    g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.moveTo(0, bot - 12); g.lineTo(999, bot - 12); g.stroke();
    if (back) { ell(g, ax, top + 6, 50, 24, rgb(col, 0.82)); return; }                      // hood hanging behind the neck
    const px = ax - 4;
    poly(g, [[px - 34, top + h * 0.56], [px + 34, top + h * 0.56], [px + 38, bot - 14], [px - 38, bot - 14]], rgb(col, 0.88));   // kangaroo pocket
    ell(g, ax, top + 2, 40, 16, rgb(col, 0.8));                                               // hood bunched at the neck
    ell(g, ax - 3, top, 24, 8, "#16305e", null);
    for (const dx of [-10, 9]) { g.strokeStyle = "#f2f2f2"; g.lineWidth = 3; g.beginPath(); g.moveTo(ax + dx, top + 8); g.lineTo(ax + dx - 1, top + 34); g.stroke(); ell(g, ax + dx - 1, top + 36, 3, 3, "#f2f2f2", INK, 1.5); }
  },
  suit(g, { col, ax, top, bot, h, back }) {
    const lap = rgb(col, 1.35);
    if (back) { poly(g, [[ax - 26, top - 6], [ax + 26, top - 6], [ax + 22, top + 8], [ax - 22, top + 8]], "#f1f1f1"); g.strokeStyle = rgb(col, 0.6); g.lineWidth = 3; g.beginPath(); g.moveTo(ax, top + 8); g.lineTo(ax, bot); g.stroke(); return; }
    poly(g, [[ax - 20, top - 6], [ax + 20, top - 6], [ax, top + h * 0.55]], "#f4f4f4");     // white shirt V
    poly(g, [[ax - 18, top - 6], [ax - 44, top + 10], [ax - 14, top + h * 0.62], [ax - 2, top + h * 0.34]], lap);   // lapels
    poly(g, [[ax + 18, top - 6], [ax + 44, top + 10], [ax + 14, top + h * 0.62], [ax + 2, top + h * 0.34]], lap);
    poly(g, [[ax - 6, top - 2], [ax + 6, top - 2], [ax + 5, top + 12], [ax - 5, top + 12]], "#c8202f");            // tie knot
    poly(g, [[ax - 5, top + 12], [ax + 5, top + 12], [ax + 9, top + h * 0.6], [ax, top + h * 0.72], [ax - 9, top + h * 0.6]], "#d92a39");
    poly(g, [[ax + 24, top + h * 0.3], [ax + 38, top + h * 0.3], [ax + 38, top + h * 0.3 + 6], [ax + 24, top + h * 0.3 + 6]], "#f4f4f4", INK, 1.5);   // pocket square
    ell(g, ax - 4, top + h * 0.78, 3.5, 3.5, rgb(col, 0.5), INK, 1.5);                       // button
    g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.moveTo(0, bot - 2); g.lineTo(999, bot - 2); g.stroke();
  },
  coat(g, { col, ax, top, bot, h, back, tee }) {
    const gold = "#e2b13c", gold2 = "#f6d675";
    g.strokeStyle = gold; g.lineWidth = 4; g.beginPath(); g.moveTo(0, bot - 8); g.lineTo(999, bot - 8); g.stroke();           // gold hem
    if (!back) {
      for (const dx of [-9, 9]) { g.strokeStyle = gold; g.lineWidth = 3; g.beginPath(); g.moveTo(ax + dx, top + 6); g.lineTo(ax + dx, bot - 8); g.stroke(); }   // placket
      for (let n = 0; n < 5; n++) ell(g, ax, top + 16 + n * ((h - 40) / 4), 4.5, 4.5, gold2, INK, 1.5);                    // buttons
      ell(g, ax - 26, top + 30, 10, 10, "#c8202f", gold, 3);                                                                // chest emblem
      ell(g, ax - 26, top + 30, 3.5, 3.5, gold2, null);
    } else { g.strokeStyle = gold; g.lineWidth = 3; g.beginPath(); g.moveTo(ax, top + 8); g.lineTo(ax, bot - 8); g.stroke(); }
    poly(g, [[ax - 24, top - 8], [ax + 24, top - 8], [ax + 22, top + 8], [ax - 22, top + 8]], gold, INK, 2.5);              // stand collar
    for (const x of [tee.minX + 8, tee.maxX - 8]) { ell(g, x, top + 10, 17, 7, gold, INK, 2.5); for (let k = -2; k <= 2; k++) { g.strokeStyle = gold2; g.lineWidth = 2; g.beginPath(); g.moveTo(x + k * 6, top + 15); g.lineTo(x + k * 6, top + 24); g.stroke(); } }   // epaulettes
  },
};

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

// Draw feet-anchored at (x,y), `height` px tall. right=true mirrors (art faces left); sit=true uses the seated pose.
export function drawActor(ctx, actorId, appearance, x, y, height, right, walking, ms, sit = false) {
  const k = sit ? SIT : frameIndex(walking, ms), f = actorFrame(actorId, appearance, k);
  if (!f) return;
  const s = height / CELL.h, bob = sit ? 0 : bobOf(k, ms);
  ctx.save(); ctx.translate(x, y); ctx.scale((right && !sit ? -1 : 1) * s, s); ctx.drawImage(f, -CELL.ax, -CELL.ay + bob); ctx.restore();
}
