"""Slice the art V7 pack (TRED_WORLD_V7_MASTER.zip, normalized/ sheets) into the game.
Usage: python3 -I tools/integrate_v7.py <unzipped TRED_WORLD_V7_MASTER dir> [group ...]   (needs numpy + Pillow)
Groups: wear sit maps objects cars ui pets actors (default: all implemented groups). Sheets are copied as strips (cell widths are fixed by the code);
only the seated body gets processed: the head is removed (the game puts the actor's own head on it) and, for the
pink-haired source, the ponytail that hangs over the shoulder is erased.
"""
import os, re, sys
import numpy as np
from PIL import Image

SRC = sys.argv[1].rstrip("/") + "/normalized/"
GROUPS = set(sys.argv[2:]) or {"wear", "sit", "maps", "objects", "cars", "ui", "pets", "actors"}
V5 = "assets/v5/"
V2c = "assets/v2/vehicles/"
SIT_CUT = 252          # rows above this belong to the head of the source figure


def load(n):
    return Image.open(SRC + n + ".png").convert("RGBA")


def save(im, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path)
    print("wrote", path, im.size)


def drop_hair(a):
    """Erase pink hair (blue >= green, unlike skin) and the ink pixels right next to it, left of nothing else."""
    r, g, b, al = (a[..., i].astype(int) for i in range(4))
    hair = (al > 0) & (r > 180) & (b - g > -6) & (r - g > 40)
    near = hair.copy()
    for _ in range(3):
        n = near.copy()
        n[1:] |= near[:-1]; n[:-1] |= near[1:]; n[:, 1:] |= near[:, :-1]; n[:, :-1] |= near[:, 1:]
        near = n
    dark = (al > 0) & (r + g + b < 200)
    a[hair | (near & dark), 3] = 0
    return a


if "wear" in GROUPS:
    for f in [f"hat2_{i}" for i in range(1, 6)] + [f"glasses_{i}" for i in range(1, 6)] + [f"shirt_{i}" for i in range(1, 6)] \
            + [f"shoes_{i}" for i in range(1, 6)] + ["pants_4", "pants_5"]:
        save(load(f), V5 + f"wear/{f}.png")
    for old in [f"hat_{i}{s}.png" for i in range(1, 6) for s in ("", "_back")]:
        if os.path.exists(V5 + "wear/" + old):
            os.remove(V5 + "wear/" + old)
    for a in os.listdir(V5 + "actors"):
        if a.endswith("_tee.png"):
            os.remove(V5 + "actors/" + a)

if "sit" in GROUPS:
    for name in ("default", "thinh"):
        a = np.array(load(f"sit_body_{name}"))
        a[:SIT_CUT] = 0
        if name == "default":
            a[:SIT_CUT + 40] = drop_hair(a[:SIT_CUT + 40].copy())
        a[:285, :166] = 0       # beside the shoulders (hair strands, chin of the source head)
        a[:285, 231:] = 0
        save(Image.fromarray(a), V5 + f"sit/body_{name}.png")
    for f in ("sit_shirt", "sit_shoes", "sit_pants"):
        save(load(f), V5 + f"sit/{f[4:]}.png")

if "maps" in GROUPS:
    V2 = "assets/v2/"
    house = Image.open(SRC + "house.png").convert("RGB")
    house.save(V2 + "maps/house.webp", quality=88, method=6)
    # The right half of the street continues the left one (assets/v2/maps/street.webp): its sidewalk edge and rail sit ~15 px lower,
    # so the image is shifted up by that much (bottom rows repeated) to make the lane lines meet.
    right = np.array(Image.open(SRC + "street_right.png").convert("RGB"))
    SHIFT = 15
    right = np.concatenate([right[SHIFT:], np.repeat(right[-1:], SHIFT, axis=0)])
    Image.fromarray(right).save(V2 + "maps/street_right.webp", quality=88, method=6)
    print("wrote maps house + street_right")


def largest_part(im, keep=0.02):
    """Drop stray specks: keep 8-connected parts whose area is at least `keep` of the biggest part (cells are small)."""
    a = np.array(im)
    solid = a[..., 3] > 24
    seen = np.zeros(solid.shape, bool)
    parts = []
    for sy, sx in zip(*np.nonzero(solid)):
        if seen[sy, sx]:
            continue
        stack, px = [(sy, sx)], []
        seen[sy, sx] = True
        while stack:
            y, x = stack.pop()
            px.append((y, x))
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    yy, xx = y + dy, x + dx
                    if 0 <= yy < solid.shape[0] and 0 <= xx < solid.shape[1] and solid[yy, xx] and not seen[yy, xx]:
                        seen[yy, xx] = True
                        stack.append((yy, xx))
        parts.append(px)
    biggest = max(len(p) for p in parts)
    for px in parts:
        if len(px) < keep * biggest:
            for y, x in px:
                a[y, x, 3] = 0
    return Image.fromarray(a)


def trim(im):
    box = Image.fromarray(np.array(im)[..., 3] > 24).getbbox()
    return im.crop(box)


if "objects" in GROUPS:
    V2 = "assets/v2/"
    chairs = load("pc_chair_back")
    for n in range(5):
        save(trim(largest_part(chairs.crop((n * 256, 0, n * 256 + 256, 256)))), V2 + f"pc/chair_{n + 1}.png")
    fix = load("fix_objects")
    for n, rel in enumerate(["hq/meeting_table", "studio/editing", "home/cafe_chair_side"]):
        save(trim(largest_part(fix.crop((n * 256, 0, n * 256 + 256, 256)), 0.15)), V2 + rel + ".png")


if "cars" in GROUPS:
    # 3 open-top cars x 4 versions, each cell 576x256: row 0 = behind the driver, row 1 = in front of the driver.
    # <car>_<n>_back.png / _front.png keep the full cell (the game anchors the driver in cell coordinates, see CARS in
    # src/main.js); the front layer is moved so both layers share the ground line. <car>_<n>.png = both layers merged
    # and trimmed, used as the picture in shop cards.
    def bottom(im):
        return Image.fromarray(np.array(im)[..., 3] > 24).getbbox()[3]

    for car in ("toyota", "mercedes", "porsche"):
        sheet = load(f"{car}_drv")
        for n in range(4):
            back = sheet.crop((n * 576, 0, n * 576 + 576, 256))
            front = sheet.crop((n * 576, 256, n * 576 + 576, 512))
            dy = bottom(back) - bottom(front)
            moved = Image.new("RGBA", front.size)
            moved.paste(front, (0, dy))
            save(back, V2c + f"{car}_{n}_back.png")
            save(moved, V2c + f"{car}_{n}_front.png")
            both = Image.new("RGBA", back.size)
            both.alpha_composite(back)
            both.alpha_composite(moved)
            save(trim(both), V2c + f"{car}_{n}.png")
            print(car, n, "ground", bottom(back), "front shift", dy)


if "ui" in GROUPS:
    V2 = "assets/v2/"
    # medal glyphs: the sheet is filled in the order of MEDALS in src/achievements.js, 6 columns x 5 rows of 128 px
    ids = re.findall(r'^  M\("([^"]+)"', open("src/achievements.js", encoding="utf-8").read(), re.M)
    sheet = load("medal_icons")
    for n, mid in enumerate(ids):
        c, r = n % 6, n // 6
        save(largest_part(sheet.crop((c * 128, r * 128, c * 128 + 128, r * 128 + 128)), 0.1), V2 + f"medals/{mid}.png")
    # rank shields: 3 columns x 2 rows of 256x288, in the order of RANKS (the level number is drawn in the empty centre by CSS)
    ranks = re.findall(r'id: "([^"]+)", name:', open("src/achievements.js", encoding="utf-8").read())
    sheet = load("rank_emblems")
    for n, rid in enumerate(ranks):
        c, r = n % 3, n // 3
        save(largest_part(sheet.crop((c * 256, r * 288, c * 256 + 256, r * 288 + 288)), 0.1), V2 + f"ui/rank_{rid}.png")
    Image.open(SRC + "aquarium_bg.png").convert("RGB").save(V2 + "ui/aquarium.webp", quality=88, method=6)
    Image.open(SRC + "login_bg.png").convert("RGB").save(V2 + "ui/login_bg.webp", quality=84, method=6)
    save(trim(load("logo")), V2 + "ui/logo.png")

if "pets" in GROUPS:
    sheet = load("akita")
    cells = [sheet.crop((n * 320, 0, n * 320 + 320, 196)) for n in range(3)]
    boxes = [Image.fromarray(np.array(c)[..., 3] > 24).getbbox() for c in cells]
    box = (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))   # one box for all frames keeps their relative positions
    for n, c in enumerate(cells):
        save(c.crop(box), f"assets/v2/pets/akita_{n}.png")


if "actors" in GROUPS:
    # New female starter looks f1..f4: the head (rows above the neck line 278) comes from the new sheet, everything below it from the
    # shared body template (muoi = default skin, thinh = darker skin), so shirts, trousers and shoes fit exactly like on the other actors.
    NECK = 278
    for name, skin in (("f1", "muoi"), ("f2", "muoi"), ("f3", "thinh"), ("f4", "thinh")):
        new = np.array(load(f"starter_{name}"))
        out = np.array(Image.open(V5 + f"actors/{skin}.png").convert("RGBA"))
        out[:NECK] = new[:NECK]
        save(Image.fromarray(out), V5 + f"actors/{name}.png")
