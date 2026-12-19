// Image loading for art V2 (assets/v2). Sync getters kick off a lazy load and return null until ready.
export const ASSET = "assets/v2/";
const cache = new Map();
const hasFilter = typeof CanvasRenderingContext2D !== "undefined" && "filter" in CanvasRenderingContext2D.prototype;
export const supportsHue = hasFilter;

export function loadImg(rel) {
  let e = cache.get(rel);
  if (!e) {
    e = { img: new Image(), ok: false, promise: null };
    e.promise = new Promise((resolve) => {
      e.img.onload = () => { e.ok = true; resolve(e.img); };
      e.img.onerror = () => { e.failed = true; console.warn("asset failed:", rel); resolve(null); };
    });
    e.img.src = ASSET + rel;
    cache.set(rel, e);
  }
  return e.promise;
}
export function imgFailed(rel) { return !!cache.get(rel)?.failed; }
export function getImg(rel) { loadImg(rel); const e = cache.get(rel); return e.ok ? e.img : null; }

const tinted = new Map();
// Hue-rotated copy of an image (cached). Without canvas filter support (old Safari) the original is returned.
export function getTinted(rel, hue, mode = "hue") {
  const img = getImg(rel);
  if (!img || !hue || !hasFilter) return img;
  const key = rel + "|" + hue + "|" + mode;
  let c = tinted.get(key);
  if (!c) {
    c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const g = c.getContext("2d");
    if (mode === "hue") { g.filter = `hue-rotate(${hue}deg)`; g.drawImage(img, 0, 0); }
    else { g.drawImage(img, 0, 0); colorize(g, c.width, c.height, hue, mode === "frame"); }
    tinted.set(key, c);
  }
  return c;
}

// Art that is white / black / grey cannot be recoloured by hue-rotate (no hue to rotate). colorize() gives its low-saturation
// pixels the target hue instead, keeping their light/dark. mode "frame" recolours only the dark parts (glasses frames, so
// the white lenses stay clear); otherwise every grey pixel (shoes).
function colorize(g, w, h, hue, darkOnly) {
  const id = g.getImageData(0, 0, w, h), d = id.data, S = 0.62;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = (mx + mn) / 2;
    if ((mx - mn) / (1 - Math.abs(2 * l - 1) + 1e-6) > 0.3 || (darkOnly && l > 0.45)) continue;
    const L = darkOnly ? 0.14 + l * 0.7 : 0.18 + l * 0.62, c = (1 - Math.abs(2 * L - 1)) * S, hp = (hue % 360) / 60, x = c * (1 - Math.abs((hp % 2) - 1)), m = L - c / 2;
    const [R, G, B] = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][Math.floor(hp) % 6];
    d[i] = (R + m) * 255; d[i + 1] = (G + m) * 255; d[i + 2] = (B + m) * 255;
  }
  g.putImageData(id, 0, 0);
}
