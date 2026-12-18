"""Slice the art V5 pack (TRED_WORLD_V5.zip, 64 sheets / 449 cells, see /mnt/project-files/art/TRED_WORLD_MASTER_REGEN_V5.md).
Usage: python3 -I tools/integrate_v5.py <unzipped V5 dir>      (needs numpy + Pillow)

Characters + wear go to assets/v5 (new standard: one shared 384x448 body template, head and torso locked in all
6 poses, so every wear layer is a full cell drawn at (0,0) with no per-actor offsets). Everything else overwrites
the same paths under assets/v2 so the rest of the game keeps working unchanged.
"""
import json, os, sys
import numpy as np
from PIL import Image

SRC = sys.argv[1].rstrip("/") + "/"
V2, V5 = "assets/v2/", "assets/v5/"


def load(p):
    return Image.open(SRC + p).convert("RGBA")


def cells(im, cw, ch, cols, rows):
    return [im.crop((c * cw, r * ch, c * cw + cw, r * ch + ch)) for r in range(rows) for c in range(cols)]


def bbox_crop(im, pad=0):
    a = np.array(im)[..., 3] > 24
    ys, xs = np.nonzero(a)
    if not len(xs):
        raise ValueError("empty cell")
    return im.crop((max(0, xs.min() - pad), max(0, ys.min() - pad), min(im.width, xs.max() + 1 + pad), min(im.height, ys.max() + 1 + pad)))


def scaled(im, k):
    return im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)


def save(im, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path)


def old_h(path):
    try:
        return Image.open(path).height
    except OSError:
        return None


def strip(frames):
    out = Image.new("RGBA", (frames[0].width * len(frames), frames[0].height))
    for i, f in enumerate(frames):
        out.paste(f, (i * f.width, 0))
    return out


HALF = 0.5
FULL = 1.0   # everything drawn in the world keeps the source resolution: it is drawn up to 2.5x on phone screens
WORLD_ONLY = "--world-only" in sys.argv   # redo vehicles, pets, maps and room objects only (characters, wear, doors, UI untouched)
CHARS_ONLY = "--chars-only" in sys.argv   # redo characters and wear only
CW, CH = 384, 448

# ---- A: 10 actors x 6 poses (P0 idle, P1-4 walk, P5 sit-type seen from behind) -> 384x448 per frame (source size)
ACTORS = ["thinh", "tuyen", "hung", "hai", "dan", "xinh", "huy_tran", "muoi", "ctv", "khach"]
for a in ([] if WORLD_ONLY else ACTORS):
    fr = [scaled(c, FULL) for c in cells(load(f"A/actor_{a}.png"), CW, CH, 6, 1)]
    save(strip(fr), f"{V5}actors/{a}.png")
    # Base T-shirt mask (near-white, low-saturation pixels in the torso band): hidden by code wherever a worn
    # shirt does not cover it, so the white tee never peeks out behind a jacket's back or sleeve.
    m = []
    for f in fr:
        px = np.array(f).astype(int)
        r, g, b, al = px[..., 0], px[..., 1], px[..., 2], px[..., 3]
        mx, mn = np.maximum(np.maximum(r, g), b), np.minimum(np.minimum(r, g), b)
        tee = (mn > 200) & (mx - mn < 30) & (al > 0)
        band = np.zeros_like(tee)
        band[int(270 * FULL):int(392 * FULL), :] = True
        mask = np.zeros(px.shape, np.uint8)
        tee &= band
        # grow 2 px into the dark outline around the tee so no stray contour is left behind
        lum = (r * 3 + g * 6 + b) // 10
        grown = tee.copy()
        for _ in range(2):
            n = grown.copy()
            n[1:] |= grown[:-1]; n[:-1] |= grown[1:]; n[:, 1:] |= grown[:, :-1]; n[:, :-1] |= grown[:, 1:]
            grown = n
        tee |= grown & band & (lum < 90) & (al > 0)
        mask[..., 3] = np.where(tee, 255, 0)
        m.append(Image.fromarray(mask, "RGBA"))
    save(strip(m), f"{V5}actors/{a}_tee.png")

# ---- B: wear (full cells; shirt 6 frames, shoes 5, glasses 1, hat 1 + hat back view for P5)
for n in ([] if WORLD_ONLY else range(1, 6)):
    for layer, k in (("shirt", 6), ("shoes", 5), ("glasses", 1), ("hat", 1)):
        fr = [scaled(c, FULL) for c in cells(load(f"B/{layer}_{n}.png"), CW, CH, k, 1)]
        save(strip(fr), f"{V5}wear/{layer}_{n}.png")
        # shop / wardrobe thumbnail = frame 0 cropped
        save(bbox_crop(fr[0], 4), f"{V2}fashion2/{layer}_{n}.png")
    save(scaled(load(f"P5/hat_{n}_back.png"), FULL), f"{V5}wear/hat_{n}_back.png")

# ---- C: vehicles, 4 versions per line, cell 460x190; keep each file's current drawn height
for line in ([] if CHARS_ONLY else ["asama", "giant", "trek", "honda", "yamaha", "vespa", "kawasaki", "ducati", "bmw", "toyota", "mercedes", "porsche"]):
    for i, c in enumerate(cells(load(f"C/{line}.png"), 460, 190, 4, 1)):
        im, dst = bbox_crop(c), f"{V2}vehicles/{line}_{i}.png"
        save(scaled(im, FULL), dst)

# ---- D: pets, 4 sheets x 5 rows x 3 frames (stand, walk A, walk B), cell 320x196. Order = catalog PET_ART.
PET_ART = ["dog_brown", "black_cat", "gecko", "dalmatian", "tabby", "corgi", "shiba", "siamese", "orange_cat", "iguana",
           "husky", "poodle", "persian", "ragdoll", "chameleon", "akita", "samoyed", "golden_cat", "galaxy_cat", "neon_lizard"]
for s in ([] if CHARS_ONLY else range(4)):
    cs = cells(load(f"D/pets_{s + 1}.png"), 320, 196, 3, 5)
    for r in range(5):
        for f in range(3):
            save(scaled(bbox_crop(cs[r * 3 + f]), FULL), f"{V2}pets/{PET_ART[s * 5 + r]}_{f}.png")

# ---- E: doors 5x2, cell 240x460, full resolution (the game scales them to a target height)
for i, c in ([] if WORLD_ONLY or CHARS_ONLY else enumerate(cells(load("E/doors.png"), 240, 460, 5, 2))):
    save(bbox_crop(c), f"{V2}doors/d{i}.png")

# ---- F: maps stay 2508x1242 (2x the logical canvas)
for m in ([] if CHARS_ONLY else ["office", "studio", "street", "cafe", "house", "garden", "shop", "warehouse"]):
    load(f"F/{m}.png").convert("RGB").resize((2508, 1242), Image.LANCZOS).save(f"{V2}maps/{m}.webp", quality=86)

# ---- G: room objects (cell 256, city 512), half size, cropped
G = {
    "hq": (4, 4, 256, "board cabinet coffee_table director_desk doors executive_chair ficus glass_partition meeting_table reception screen shelf sofa vending water window"),
    "studio": (4, 4, 256, "backdrop barrier booth360 camera camera_case editing gear_shelf glambot led lens mirror photobooth printer road_case softbox tripod"),
    "home": (4, 4, 256, "bed bookshelf cafe_chair cafe_table counter espresso_machine fridge hanging_plant kitchen lamp loveseat menu_sign pastries sofa television wardrobe"),
    "garden": (4, 4, 256, "bench bike_rack bin bus_stop cart fence flowers hedge lamp palm pond roses tomatoes tree watering_can wheelbarrow"),
    "city": (3, 3, 512, "cafe fashion_store garage greenhouse house hq kiosk studio tech_store"),
    "pc": (5, 5, 256, " ".join(f"{k}_{n}" for k in ["case", "chair", "cooling", "desk", "monitor"] for n in range(1, 6))),
    "decor": (6, 5, 256, "ac ac_vertical accessory_1 accessory_2 accessory_3 accessory_4 accessory_5 bone bowl boxes clock decor_1 decor_2 decor_3 decor_4 decor_5 desk_lamp fan food laptop pet_bed phone plant printer rug yarn"),
}
for d, (cols, rows, cs, names) in ([] if CHARS_ONLY else G.items()):
    sheet = cells(load(f"G/{d}.png"), cs, cs, cols, rows)
    for name, c in zip(names.split(), sheet):
        save(scaled(bbox_crop(c), FULL), f"{V2}{d}/{name}.png")

# ---- H: UI kit (9-slice frames, kept at 2x like V3) and icons (128 cells)
UI = "panel map_panel dock toast speech name portrait level rc progress fill primary secondary pressed danger tab tab_active key pin you arrow wd_cell wd_cell_selected wd_cell_locked wd_stage wd_badge_equipped wd_divider shop_card".split()
for name, c in ([] if WORLD_ONLY or CHARS_ONLY else zip(UI, cells(load("H/ui_kit.png"), 256, 256, 6, 5))):
    save(bbox_crop(c), f"{V2}ui3/{name}.png")
ICONS = ("bag bell box calendar camera chat check clock close gem gift heart id mail map office photo pin profile quests rc settings star store trophy".split()
         + ["ui3:icon_" + n for n in "at_office onsite checkout replay map2 help sound_on sound_off".split()]
         + ["slot_" + n for n in "top shoes glasses hat vehicle pet pccase monitor cooler desk chair decor pcacc".split()])
for name, c in ([] if WORLD_ONLY or CHARS_ONLY else zip(ICONS, cells(load("H/icons.png"), 128, 128, 8, 6))):
    im = bbox_crop(c, 2)
    if name.startswith("ui3:"):
        save(scaled(im, HALF), f"{V2}ui3/{name[4:]}.png")
    else:
        save(im, f"{V2}ui/{name}.png")

print("V5 integrated")
