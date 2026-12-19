#!/usr/bin/env python3
"""Clean-up of the V5 actor sheets (assets/v5/actors/<id>.png, 6 poses of 384x448).

Run from the repo root on the ORIGINAL sheets:  python3 tools/fix_actor_art.py <src_dir> <out_dir>
  1. Seam: the head sprite ends at row 278 and the body starts there. Thin dark bars of the head sprite hang beside the
     nape (seen from behind) and some heads (muoi, hai) end in a flat-coloured, hard-edged neck stub. Bars are removed;
     the stub is narrowed to a neck width and shaded.
  2. ctv / khach carry a lanyard / badge baked in at a fixed spot of the shared body. The bodies of all actors are
     pixel-identical below the seam (hai is the reference), so <id>_nb.png = the sheet with exactly those pixels
     restored from hai. The game uses _nb whenever a top is worn (src/actors.js bodyFile()).
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image

S, CW = 278, 384
STUB_ACTORS = ("muoi",)   # only this head sprite has the flat neck stub; auto-detecting it elsewhere eats face pixels
NAMES = ["thinh", "tuyen", "hung", "hai", "dan", "xinh", "huy_tran", "muoi", "ctv", "khach"]

def load(p): return np.array(Image.open(p).convert("RGBA")).astype(int)

def remove_bars(blk, back=False):
    al = blk[..., 3] > 128
    lum = (blk[..., 0] * 3 + blk[..., 1] * 6 + blk[..., 2]) / 10
    for x in range(CW):
        col = al[:, x]
        y = 0
        while y < col.size:
            if not col[y]: y += 1; continue
            y0 = y
            while y < col.size and col[y]: y += 1
            if y - y0 < 7 and 266 <= y0 and y <= S and lum[y0:y, x].max() < 110:   # short dark run right above the seam
                blk[y0:y, x, 3] = 0
    cols = np.where(blk[S + 2, :, 3] > 128)[0]       # faint, wide anti-aliased bars sit on the seam row itself
    if cols.size:
        for y in range(274, S + 3):
            for x in range(CW):
                if (x < cols.min() - 3 or x > cols.max() + 3) and 0 < blk[y, x, 3] <= 128 and lum[y, x] < 120: blk[y, x, 3] = 0
    if back:   # seen from behind the bars also touch the shoulder line: cut dark pixels beside the nape just above the seam
        cols = np.where(blk[S, :, 3] > 128)[0]
        if cols.size:
            cx = (cols.min() + cols.max()) / 2
            for y in range(272, S + 12):   # the body sprite's first rows carry a spiky hair-shadow zigzag that sticks out sideways
                for x in range(CW):
                    if abs(x - cx) > (18 if y < S else 24) and blk[y, x, 3] > 0 and lum[y, x] < 110 and (y < S or blk[y + 6, x, 3] == 0 or lum[y + 6, x] < 110 and y < S + 8): blk[y, x, 3] = 0

def shade_stub(blk):
    """Narrow and shade the flat-coloured neck stub of the head sprite (muoi, hai). The stub is a uniform colour with
    only faint noise, so it is found as the dominant colour bin of the rows just above the seam."""
    al = blk[..., 3]
    reg = blk[262:S, :, :3]; m = al[262:S] > 200
    if m.sum() < 50: return
    q = (reg // 6).astype(int); key = q[..., 0] * 10000 + q[..., 1] * 100 + q[..., 2]
    vals, cnt = np.unique(key[m], return_counts=True)
    j = cnt.argmax()
    if cnt[j] < 150: return
    flat = reg[m & (key == vals[j])].mean(0)
    near = (np.abs(blk[:, :, :3] - flat) <= 9).all(2) & (al > 200)
    ys, xs = np.where(near); sel = (ys >= 250) & (ys < S); ys, xs = ys[sel], xs[sel]
    if xs.size < 150: return
    low = xs[(ys >= 268)]
    if low.size < 60 or low.max() - low.min() > 64: return   # a stub is neck-wide; a wider match is the face, leave it alone
    cx = np.median(low)
    for y in range(250, S):
        row = np.where(near[y])[0]
        if row.size == 0: continue
        runs = np.split(row, np.where(np.diff(row) > 1)[0] + 1)
        for r in runs:
            if len(r) > 56 or abs(r.mean() - cx) > 30: continue      # wider than a neck = face skin, never touch
            for x in r:
                if abs(x - cx) > 13: blk[y, x, 3] = 0               # neck width, not a block
                else:
                    t = (y - 250) / (S - 250); blk[y, x, :3] = flat * (0.9 - 0.16 * t)

def main(src, out):
    src, out = Path(src), Path(out); out.mkdir(parents=True, exist_ok=True)
    ref = load(src / "hai.png")
    for a in NAMES:
        im = load(src / f"{a}.png")
        for k in range(6):
            blk = im[:, k * CW:(k + 1) * CW]
            remove_bars(blk, k == 5)
            if a in STUB_ACTORS: shade_stub(blk)
        Image.fromarray(im.astype(np.uint8), "RGBA").save(out / f"{a}.png")
        if a in ("ctv", "khach"):
            nb = load(src / f"{a}.png")
            for k in range(6):
                b, r = nb[:, k * CW:(k + 1) * CW], ref[:, k * CW:(k + 1) * CW]
                d = np.abs(b - r).sum(2) > 12; d[:S + 1] = False
                b[d] = r[d]
                remove_bars(b, k == 5)
            Image.fromarray(nb.astype(np.uint8), "RGBA").save(out / f"{a}_nb.png")
        print(a, "ok")

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
