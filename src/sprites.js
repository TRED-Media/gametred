// Layered character sprites. All layers share one 48x64 canvas and the same foot anchor,
// so any outfit combination lines up. Sprites face RIGHT; facing LEFT is a horizontal flip.
const BASE = "assets/sprites/";

export const FRAMES = {
  idle: ["idle_0", "idle_1"],
  walk: ["walk_0", "walk_1", "walk_2", "walk_3"],
  sit: ["sit_0", "sit_1"],
};
// Vertical body offset per frame (mirrors pose() in tools/gen_sprites.py); needed for hat/hair clipping.
const FRAME_DY = { idle_0: 0, idle_1: 1, walk_0: 0, walk_1: -1, walk_2: 0, walk_3: -1, sit_0: 5, sit_1: 6 };

const imgCache = new Map();
function loadImage(src) {
  if (!imgCache.has(src)) {
    imgCache.set(src, new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Failed to load " + src));
      img.src = (globalThis.__ASSETS && globalThis.__ASSETS[src]) || src; // single-file build inlines assets
    }));
  }
  return imgCache.get(src);
}

export async function loadManifest() {
  if (globalThis.__MANIFEST) return globalThis.__MANIFEST;
  const res = await fetch(BASE + "manifest.json");
  if (!res.ok) throw new Error("manifest.json: HTTP " + res.status);
  return res.json();
}

export class SpriteSheet {
  constructor(manifest) {
    this.m = manifest;
    this.w = manifest.canvas[0];
    this.h = manifest.canvas[1];
    this.anchor = manifest.anchor;
    this.composed = new Map();
  }

  // outfit: { body, hair, top, bottom, shoes, glasses, hat } - any of glasses/hat may be null.
  layerPaths(outfit, frame) {
    const o = outfit;
    const path = (layer, item) => `${BASE}layers/${layer}/${item}/${frame}.png`;
    return this.m.z_order.map((layer) => {
      if (layer === "hair_back" || layer === "hair_front") return { layer, src: o.hair ? path(layer, o.hair) : null };
      return { layer, src: o[layer] ? path(layer, o[layer]) : null };
    });
  }

  async compose(outfit, frame) {
    const key = JSON.stringify(outfit) + "|" + frame;
    if (this.composed.has(key)) return this.composed.get(key);
    const c = document.createElement("canvas");
    c.width = this.w; c.height = this.h;
    const g = c.getContext("2d");
    g.imageSmoothingEnabled = false;
    const parts = this.layerPaths(outfit, frame);
    const strips = globalThis.__STRIPS; // single-file build: 8 frames per layer item in one strip
    const loadPart = (src) => {
      if (!src) return null;
      if (!strips) return loadImage(src);
      const m = /layers\/([^/]+)\/([^/]+)\/([^/]+)\.png$/.exec(src);
      return loadImage(strips[`${m[1]}/${m[2]}`]);
    };
    const imgs = await Promise.all(parts.map((p) => loadPart(p.src)));
    const fi = strips ? this.m.frames.indexOf(frame) : 0, sx = fi * this.w;
    parts.forEach((p, i) => {
      if (!imgs[i]) return;
      if (p.layer === "hair_front" && outfit.hat) {
        // Hair must not poke through the hat: skip rows above the hat's lower edge.
        const clip = Math.max(0, this.m.hat_hair_clip_y[outfit.hat] + FRAME_DY[frame]);
        g.drawImage(imgs[i], sx, clip, this.w, this.h - clip, 0, clip, this.w, this.h - clip);
      } else {
        g.drawImage(imgs[i], sx, 0, this.w, this.h, 0, 0, this.w, this.h);
      }
    });
    this.composed.set(key, c);
    return c;
  }

  async preload(outfit) {
    const all = Object.values(FRAMES).flat();
    await Promise.all(all.map((f) => this.compose(outfit, f)));
  }

  // Synchronous lookup after preload().
  get(outfit, frame) {
    return this.composed.get(JSON.stringify(outfit) + "|" + frame) || null;
  }
}
