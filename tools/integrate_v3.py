"""Slice the art V3 pack (TRED_WORLD_ART_V3.zip, use its alpha/ folder) into game assets.
Usage: python3 -I tools/integrate_v3.py <unzipped V3 dir>      (needs numpy + Pillow)
Writes into assets/v2 (vehicles, pets, doors, ui, pc tier-1, wear fixes, rooms.json) at the game's drawn scale (0.5 of the 2x export).
Characters/sit/walk frames of V3 are side-profile and are NOT used: the V2 wear layers are front-facing (see docs/ASSET_QA.md).
"""
import json, os, sys
import numpy as np
from PIL import Image

SRC = sys.argv[1].rstrip("/") + "/alpha/"
OUT = "assets/v2/"
os.makedirs(OUT, exist_ok=True)


def load(name):
    return Image.open(SRC + name).convert("RGBA")


def bbox_crop(im, pad=0):
    a = np.array(im)[..., 3] > 24
    ys, xs = np.nonzero(a)
    return im.crop((max(0, xs.min() - pad), max(0, ys.min() - pad), xs.max() + 1 + pad, ys.max() + 1 + pad))


def half(im):
    return im.resize((max(1, round(im.width / 2)), max(1, round(im.height / 2))), Image.LANCZOS)


def save(im, path):
    os.makedirs(os.path.dirname(OUT + path), exist_ok=True)
    im.save(OUT + path)


# vehicles: 12 lines x 4 versions, cell 460x190 (2x)
LINES = ["asama", "giant", "trek", "honda", "yamaha", "vespa", "kawasaki", "ducati", "bmw", "toyota", "mercedes", "porsche"]
v = load("vehicles_v3.png")
for r, name in enumerate(LINES):
    for c in range(4):
        save(half(bbox_crop(v.crop((c * 460, r * 190, c * 460 + 460, r * 190 + 190)))), f"vehicles/{name}_{c}.png")

# pets: 20 rows x 3 columns, cell 320x196 (2x). Some cells hold two copies side by side: keep the left one.
PETS = ["dog_brown", "black_cat", "gecko", "dalmatian", "tabby", "corgi", "shiba", "siamese", "orange_cat", "iguana",
        "husky", "poodle", "persian", "ragdoll", "chameleon", "akita", "samoyed", "golden_cat", "galaxy_cat", "neon_lizard"]
p = load("pets_v3.png")
for r, name in enumerate(PETS):
    for c in range(3):
        cell = p.crop((c * 320, r * 196, c * 320 + 320, r * 196 + 196))
        a = np.array(cell)[..., 3] > 24
        cols = a.any(0)
        xs = np.nonzero(cols)[0]
        # split at the first empty gap >= 8 px wider than 40% of the content (two pets side by side)
        end = xs.max() + 1
        run = 0
        for x in range(xs.min(), xs.max() + 1):
            run = run + 1 if not cols[x] else 0
            if run >= 8 and (x - run - xs.min()) > 30:
                end = x - run + 1
                break
        save(half(bbox_crop(cell.crop((0, 0, end, cell.height)))), f"pets/{name}_{c}.png")

# doors: 5x2 cells 240x460 (2x). Cropped to the artwork at full resolution; the game scales each door to a target height.
d = load("doors_v3.png")
for i in range(10):
    r, c = divmod(i, 5)
    save(bbox_crop(d.crop((c * 240, r * 460, c * 240 + 240, r * 460 + 460))), f"doors/d{i}.png")

# UI kit
for f in sorted(os.listdir(SRC)):
    if f.startswith("ui_") and f != "ui_kit_v3.png":
        im = load(f)
        if f != "ui_icons.png":
            save(im, "ui3/" + f[3:])
icons = load("ui_icons.png")
for i, n in enumerate(["at_office", "onsite", "checkout", "replay", "map2", "help", "sound_on", "sound_off"]):
    r, c = divmod(i, 4)
    save(icons.crop((c * 128, r * 128, c * 128 + 128, r * 128 + 128)).resize((64, 64), Image.LANCZOS), f"ui3/icon_{n}.png")

# tier-1 PC items (V2 grey -> beige so hue variants are visible)
t1 = load("fix_tier1.png")
for i, n in enumerate(["case", "monitor", "cooling", "desk", "chair"]):
    save(bbox_crop(t1.crop((i * 256, 0, i * 256 + 256, 256))), f"pc/{n}_1.png")

# wear fixes (front view, same frame size as wear/layout.json), repeated over the 8 frames
L = json.load(open(OUT + "wear/layout.json"))
for src, name in [("fix_glasses_4.png", "glasses_4"), ("fix_hat_4.png", "hat_4"), ("fix_hat_5.png", "hat_5")]:
    w, h = L[name]["w"], L[name]["h"]
    fr = load(src).resize((w, h), Image.LANCZOS)
    sheet = Image.new("RGBA", (w * 8, h))
    for k in range(8):
        sheet.paste(fr, (k * w, 0))
    save(sheet, f"wear/{name}.png")
L["hat_4"]["y"] = 2 if L["hat_4"]["y"] > 2 else L["hat_4"]["y"]   # V3 note: headphones sit 12 px (2x) higher than the V2 hat; idempotent
json.dump(L, open(OUT + "wear/layout.json", "w"), separators=(",", ":"))

# object lists (V3 rescales warehouse items, aligns street facades, separates roses/tomatoes)
json.dump(json.load(open(sys.argv[1].rstrip("/") + "/rooms.json")), open(OUT + "rooms.json", "w"), ensure_ascii=False, separators=(",", ":"))
print("ok")
