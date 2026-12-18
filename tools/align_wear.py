"""Measure per-actor, per-frame body anchors in assets/v2/actors/starter.png and write wear/offsets.json.

Wear layers use one fixed layout for all actors, but the bodies differ by a few pixels per actor and the idle
frames bob. The runtime shifts each layer by (anchor - reference) so shirts meet the neck, hats sit on the hair, etc.
Run: python3 -I tools/align_wear.py   (needs numpy + Pillow)
"""
import json
import numpy as np
from PIL import Image

ROOT = "assets/v2/"
ACTORS = ["thinh", "tuyen", "hung", "hai", "dan", "xinh", "huy_tran", "muoi"]
CW, CH, OX, OY = 180, 192, 6, 29   # starter cell and its offset inside the 192x224 composite


def anchors(cell):
    a = cell[..., 3] > 128
    white = (cell[..., 0] > 205) & (cell[..., 1] > 205) & (cell[..., 2] > 205) & a
    rows = white.sum(1)
    tank = [y for y in range(105, 175) if rows[y] >= 12]          # below the eyes' whites
    top, bottom = tank[0], tank[-1]
    cols = np.nonzero(white[top:top + 25].any(0))[0]
    ys, xs = np.nonzero(a)
    head = np.nonzero(a[ys.min():ys.min() + 15].any(0))[0]
    return {"tank_top": OY + top, "tank_bottom": OY + bottom, "torso_x": OX + (cols.min() + cols.max()) / 2,
            "head_top": OY + ys.min(), "head_x": OX + ys.min() * 0 + (head.min() + head.max()) / 2, "feet": OY + ys.max()}


def main():
    st = np.array(Image.open(ROOT + "actors/starter.png").convert("RGBA"))
    table = {n: [anchors(st[r * CH:(r + 1) * CH, f * CW:(f + 1) * CW]) for f in range(8)] for r, n in enumerate(ACTORS)}
    ref = {k: float(np.mean([table[n][f][k] for n in ACTORS for f in (0, 4)])) for k in table["thinh"][0]}
    out = {}
    for n in ACTORS:
        d = lambda k, f: round(table[n][f][k] - ref[k])
        out[n] = {
            "torso": [[d("torso_x", f), d("tank_top", f)] for f in range(8)],
            "head": [[d("head_x", f), d("head_top", f)] for f in range(8)],
            "feet": [[d("torso_x", f), d("feet", f)] for f in range(8)],
            "waist": [[d("torso_x", f), d("tank_bottom", f)] for f in range(8)],
        }
    json.dump(out, open(ROOT + "wear/offsets.json", "w"), separators=(",", ":"))
    print({n: out[n]["torso"][:3] for n in ACTORS})


main()
