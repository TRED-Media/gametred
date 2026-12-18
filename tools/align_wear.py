"""Measure how every actor body and every wear layer moves, and write wear/offsets.json.

All 8 actors share one template body, redrawn with a few pixels of drift, and their idle/walk frames bob.
Wear layers are authored once against the reference actor's frame 0 and placed by wear/layout.json.
Most layers already contain the bob in their own frames, a few (hat_4, hat_5, glasses_4) are static.

The runtime shift of a layer on frame k is:  actor[anchor][k] - layer[k] + fit
  actor[anchor][k] = where the actor's face / torso is on frame k, relative to the reference actor's frame 0
  layer[k]         = how far the layer art itself already moved on frame k, relative to its frame 0
  fit              = optional constant nudge for a layer drawn off-centre

Anchors are found by matching skin features (eyes, neckline), never the silhouette: hair shape differs per
actor and must not move hats or glasses.
Run: python3 -I tools/align_wear.py   (needs numpy + Pillow)
"""
import json
import numpy as np
from PIL import Image

ROOT = "assets/v2/"
ACTORS = ["thinh", "tuyen", "hung", "hai", "dan", "xinh", "huy_tran", "muoi"]
REF = "hung"
CW, CH, FRAMES = 180, 192, 8
# Feature windows (y0, y1, x0, x1) in the reference actor's frame-0 cell.
FACE = (74, 98, 52, 100)     # both eyes
TORSO = (116, 150, 62, 118)  # neckline + tank top
MAX_ERR = 40                 # mean abs RGB error per channel above which a match is not trusted
# Hand-checked nudges for layers whose art is not centred in its own box (see docs/ASSET_QA.md).
FIT = {"glasses_4": [7, 0], "hat_4": [0, 5]}
RIGID = ("hat", "glasses", "shirt", "shorts")   # layers whose own frames only translate


def match(cell, tmpl, win):
    """Offset (dx, dy) of the template inside the cell, by exhaustive SAD search."""
    y0, y1, x0, x1 = win
    best = None
    for dy in range(-8, 13):
        for dx in range(-12, 13):
            err = np.abs(cell[y0 + dy:y1 + dy, x0 + dx:x1 + dx] - tmpl).mean()
            if best is None or err < best[0]:
                best = (err, dx, dy)
    return best


def main():
    sheet = np.array(Image.open(ROOT + "actors/starter.png").convert("RGB")).astype(int)
    cell = lambda r, k: sheet[r * CH:(r + 1) * CH, k * CW:(k + 1) * CW]
    ref = cell(ACTORS.index(REF), 0)
    actors = {}
    for r, name in enumerate(ACTORS):
        actors[name] = {"head": [], "torso": []}
        for key, win in (("head", FACE), ("torso", TORSO)):
            tmpl = ref[win[0]:win[1], win[2]:win[3]]
            for k in range(FRAMES):
                err, dx, dy = match(cell(r, k), tmpl, win)
                if err > MAX_ERR:
                    raise SystemExit(f"{name} frame {k}: {key} feature not found (err {err:.1f})")
                actors[name][key].append([dx, dy])
        # One x per actor per anchor: the art never sways sideways, so frame-to-frame x jitter is match noise.
        for key in ("head", "torso"):
            x = int(np.median([p[0] for p in actors[name][key]]))
            for p in actors[name][key]:
                p[0] = x

    layout = json.load(open(ROOT + "wear/layout.json"))
    layers = {}
    for lid, L in layout.items():
        a = np.array(Image.open(ROOT + f"wear/{lid}.png").convert("RGBA"))[..., 3] > 128
        if not lid.startswith(RIGID):
            layers[lid] = [[0, 0]] * FRAMES          # shoes animate the step themselves and stay on the ground
            continue
        tops = [int(np.nonzero(a[:, k * L["w"]:(k + 1) * L["w"]].any(1))[0][0]) for k in range(a.shape[1] // L["w"])]
        layers[lid] = [[0, t - tops[0]] for t in tops]

    json.dump({"ref": REF, "actors": actors, "layers": layers, "fit": FIT}, open(ROOT + "wear/offsets.json", "w"), separators=(",", ":"))
    for n in ACTORS:
        print(n, "head", actors[n]["head"][:3], "torso", actors[n]["torso"][:3])


main()
