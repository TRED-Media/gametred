"""Remove the faint full-cell haze left by background removal on object art, then trim to the solid pixels.
Usage: python3 -I tools/clean_alpha.py      (needs numpy + Pillow; run from the repo root; safe to re-run)

Why: most V5 object cells carry alpha 1-40 over the whole rectangle (and a few a brighter frame). In game that shows
as a pale box around the object and, once trimmed away, lets every object stand exactly on its base line.
"""
import glob
import numpy as np
from PIL import Image

DIRS = ["home", "hq", "studio", "garden", "decor", "pc", "fashion2", "vehicles"]
CUT = 48                                                   # alpha below this is haze
CUT_KEY = {"home/lamp": 150, "home/kitchen": 150}          # cells with a brighter rectangular frame

n = 0
for d in DIRS:
    for f in sorted(glob.glob(f"assets/v2/{d}/*.png")):
        im = Image.open(f).convert("RGBA")
        px = np.array(im)
        a = px[..., 3]
        cut = CUT_KEY.get(f"{d}/{f.split('/')[-1][:-4]}", CUT)
        keep = a >= cut
        if keep.all() or not keep.any():
            continue
        hazy = bool((a[~keep] > 0).any())
        px[~keep] = 0
        ys, xs = np.nonzero(keep)
        out = Image.fromarray(px).crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
        if hazy or out.size != im.size:
            out.save(f)
            n += 1
print("cleaned", n, "files")
