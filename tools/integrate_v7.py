"""Slice the art V7 pack (TRED_WORLD_V7_MASTER.zip, normalized/ sheets) into the game.
Usage: python3 -I tools/integrate_v7.py <unzipped TRED_WORLD_V7_MASTER dir> [group ...]   (needs numpy + Pillow)
Groups: wear sit (default: all implemented groups). Sheets are copied as strips (cell widths are fixed by the code);
only the seated body gets processed: the head is removed (the game puts the actor's own head on it) and, for the
pink-haired source, the ponytail that hangs over the shoulder is erased.
"""
import os, sys
import numpy as np
from PIL import Image

SRC = sys.argv[1].rstrip("/") + "/normalized/"
GROUPS = set(sys.argv[2:]) or {"wear", "sit"}
V5 = "assets/v5/"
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
