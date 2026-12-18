"""One-time downscale of the art V2 pack to the game's real scale (logical canvas 1254x621, character 153px tall).
Originals: TRED_WORLD_V2.zip in the project files. Run once from the repo root: python3 -I tools/optimize_assets.py
Guarded by assets/v2/.optimized so it cannot shrink twice."""
import json, os, sys
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "v2")
MARK = os.path.join(ROOT, ".optimized")
if os.path.exists(MARK):
    sys.exit("already optimized")
P = lambda *a: os.path.join(ROOT, *a)
before = sum(os.path.getsize(os.path.join(d, f)) for d, _, fs in os.walk(ROOT) for f in fs)

def fit(path, max_w, max_h):
    im = Image.open(path).convert("RGBA")
    r = min(1.0, max_w / im.width, max_h / im.height)
    if r < 0.98:
        im = im.resize((max(1, round(im.width * r)), max(1, round(im.height * r))), Image.LANCZOS)
        im.save(path)

# 1) Actors + wear layers: x0.5 (drawn at ~0.34x). Frame-wise so 8-frame sheets stay aligned.
S = 0.5
a = Image.open(P("actors", "starter.png")).convert("RGBA")
a.resize((round(a.width * S), round(a.height * S)), Image.LANCZOS).save(P("actors", "starter.png"))
lay = json.load(open(P("wear", "layout.json")))
for key, L in lay.items():
    sheet = Image.open(P("wear", key + ".png")).convert("RGBA")
    nw, nh = max(1, round(L["w"] * S)), max(1, round(L["h"] * S))
    out = Image.new("RGBA", (nw * 8, nh))
    for k in range(8):
        out.paste(sheet.crop((k * L["w"], 0, (k + 1) * L["w"], L["h"])).resize((nw, nh), Image.LANCZOS), (k * nw, 0))
    out.save(P("wear", key + ".png"))
    lay[key] = {"x": round(L["x"] * S), "y": round(L["y"] * S), "w": nw, "h": nh}
json.dump(lay, open(P("wear", "layout.json"), "w"))

# 2) Maps -> WebP q90 (same 1254x621 pixels)
for f in os.listdir(P("maps")):
    if f.endswith(".png"):
        Image.open(P("maps", f)).convert("RGB").save(P("maps", f[:-4] + ".webp"), "WEBP", quality=90, method=6)
        os.remove(P("maps", f))

# 3) Pets: 2x their in-game drawn height (src/catalog.js PET_H)
PET_H = dict(gecko=30, chameleon=38, iguana=40, neon_lizard=46, tabby=54, corgi=56, orange_cat=58, dog_brown=60, black_cat=60, siamese=60,
             shiba=62, persian=62, ragdoll=62, galaxy_cat=64, dalmatian=66, poodle=66, golden_cat=66, husky=72, akita=80, samoyed=80)
for name, h in PET_H.items():
    fit(P("pets", name + ".png"), 10000, 2 * h)

# 4) Room objects: 1.5x of drawn size (aspect-fit into rooms.json maxW x maxH); skip files shared by several rooms' larger use
rooms = json.load(open(P("rooms.json")))
need = {}
for _, (_, objs) in rooms.items():
    for key, x, y, w, h in objs:
        need[key] = (max(need.get(key, (0, 0))[0], w), max(need.get(key, (0, 0))[1], h))
HOME = {"pc/chair": (90, 123), "pc/desk": (263, 125), "pc/monitor": (134, 94), "pc/case": (89, 145), "pc/cooling": (70, 60),
        "decor/decor": (48, 56), "decor/accessory": (70, 40)}
for key, (w, h) in need.items():
    if key.startswith(("pets/", "vehicles/")):
        continue
    p = P(key + ".png")
    if os.path.exists(p):
        im = Image.open(p); r = min(w / im.width, h / im.height); im.close()
        fit(p, 1.5 * r * Image.open(p).width + 1, 1.5 * r * Image.open(p).height + 1)

# 5) Shop icons / home items (also thumbnails at 44px): home items 2x of home layout size, fashion2 long side 200
for d, prefix in (("pc", None), ("decor", None), ("fashion2", None)):
    for f in sorted(os.listdir(P(d))):
        if not f.endswith(".png"):
            continue
        stem = f[:-4].rsplit("_", 1)[0]
        key = f"{d}/{stem}"
        if d == "fashion2":
            fit(P(d, f), 200, 200)
        elif key in HOME:
            fit(P(d, f), 2 * HOME[key][0], 2 * HOME[key][1])

# 6) UI icons (unused so far): 128px max
for f in os.listdir(P("ui")):
    if f.endswith(".png"):
        fit(P("ui", f), 128, 128)

open(MARK, "w").write("v1")
after = sum(os.path.getsize(os.path.join(d, f)) for d, _, fs in os.walk(ROOT) for f in fs)
print(f"{before/1e6:.1f} MB -> {after/1e6:.1f} MB")
