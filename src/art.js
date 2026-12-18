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
export function getTinted(rel, hue) {
  const img = getImg(rel);
  if (!img || !hue || !hasFilter) return img;
  const key = rel + "|" + hue;
  let c = tinted.get(key);
  if (!c) {
    c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const g = c.getContext("2d"); g.filter = `hue-rotate(${hue}deg)`; g.drawImage(img, 0, 0);
    tinted.set(key, c);
  }
  return c;
}
