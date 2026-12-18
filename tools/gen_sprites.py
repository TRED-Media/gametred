"""T-RED World layered side-view sprite generator.

Every layer (body, hair, top, bottom, shoes, glasses, hat) is derived from ONE shared
skeleton (pose()), so layers cannot drift apart. Canvas 48x64, anchor (24, 60) = feet centre.
All sprites face RIGHT; the engine mirrors them for LEFT.

Usage: python3 -I gen_sprites.py <out_dir>
"""
import json, os, sys
from PIL import Image, ImageDraw

W, H = 48, 64
ANCHOR = (24, 60)
OL = (42, 36, 56, 255)
FRAMES = ["idle_0", "idle_1", "walk_0", "walk_1", "walk_2", "walk_3", "sit_0", "sit_1"]


def hx(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)) + (255,)


# ------------------------------------------------------------------ skeleton
def pose(frame):
    """Single source of truth for all layers."""
    kind, idx = frame.split("_"); idx = int(idx)
    p = {"kind": kind, "dy": 0}
    if kind == "idle":
        p["dy"] = idx  # breathing: upper body 1px down on frame 1
        legs = [("back", 22, 0, False), ("front", 26, 0, False)]
        arm = 0
    elif kind == "walk":
        d = [4, 0, -4, 0][idx]
        lift = idx in (1, 3)
        p["dy"] = -1 if lift else 0
        legs = [("back", 24 - d, 0, lift and idx == 1), ("front", 24 + d, 0, lift and idx == 3)]
        arm = -d
    else:  # sit
        p["dy"] = 5 + idx  # sitting height + tiny bob
        legs = []
        arm = 0
    p["arm"] = arm
    p["legs"] = {}
    if kind != "sit":
        for name, lx, _, lifted in legs:
            ly1 = 55 if lifted else 57
            seg = (lx - 2, 46, lx + 2, ly1)
            foot = (lx - 2, ly1, lx + 4, ly1 + 3 if not lifted else ly1 + 3)
            p["legs"][name] = {"segs": [seg], "foot": foot, "thigh": (lx - 2, 46, lx + 2, 52)}
    else:
        dy = p["dy"]
        for name, ox in (("back", -1), ("front", 1)):
            thigh = (21 + ox, 44 + dy, 34 + ox, 49 + dy)
            shin = (30 + ox, 49 + dy, 34 + ox, 58)
            foot = (30 + ox, 58, 37 + ox, 60)
            p["legs"][name] = {"segs": [thigh, shin], "foot": foot, "thigh": thigh}
    return p


def head_rect(p): return (13, 10 + p["dy"], 35, 31 + p["dy"])
def torso_rect(p): return (17, 32 + p["dy"], 31, 47 + p["dy"])


def arm_rects(p):
    dy = p["dy"]
    if p["kind"] == "sit":  # hands resting on the lap, forearm pointing forward
        return {"back": ((22, 40 + dy, 28, 44 + dy), (28, 41 + dy, 31, 44 + dy)),
                "front": ((24, 39 + dy, 31, 43 + dy), (31, 40 + dy, 34, 43 + dy))}
    a = p["arm"]
    return {"back": ((22 - a // 2, 34 + dy, 26 - a // 2, 41 + dy), (22 - a // 2, 41 + dy, 26 - a // 2, 45 + dy)),
            "front": ((22 + a // 2, 34 + dy, 26 + a // 2, 41 + dy), (22 + a // 2, 41 + dy, 26 + a // 2, 45 + dy))}


# ------------------------------------------------------------------ drawing helpers
class Cv:
    def __init__(self):
        self.im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); self.d = ImageDraw.Draw(self.im)

    def box(self, b, fill, r=0, outline=True):
        x0, y0, x1, y1 = b
        if outline: self.d.rounded_rectangle((x0 - 1, y0 - 1, x1, y1), r + 1, fill=OL)
        self.d.rounded_rectangle((x0, y0, x1 - 1, y1 - 1), r, fill=fill)

    def rect(self, b, fill): self.d.rectangle((b[0], b[1], b[2] - 1, b[3] - 1), fill=fill)
    def poly(self, pts, fill, outline=OL): self.d.polygon(pts, fill=fill, outline=outline)


# ------------------------------------------------------------------ catalogue
SKINS = {"skin_a": hx("#F2C9A0"), "skin_b": hx("#D9A06F"), "skin_c": hx("#B97F52")}
HAIR_COL = hx("#2A2438")
TIERS = ["t1_khorach", "t2_thoatngheo", "t3_chomgiau", "t4_giaunucvach", "t5_huyenthoai"]
TOP_COL = [hx("#9AA0A6"), hx("#3E9E5F"), hx("#4F8FD8"), hx("#D7263D"), hx("#26222F")]
SHOE_COL = [hx("#8A8A8A"), hx("#3E9E5F"), hx("#4F8FD8"), hx("#D7263D"), hx("#F2C94C")]
GLASS_COL = [hx("#555555"), hx("#3E9E5F"), hx("#4F8FD8"), hx("#D7263D"), hx("#F2C94C")]
HAT_COL = [hx("#8A8A8A"), hx("#3E9E5F"), hx("#4FB0F0"), hx("#D7263D"), hx("#F2C94C")]
BOTTOM = {"b1_pants": (hx("#3B4A6B"), False), "b2_shorts": (hx("#B8996A"), True)}
HAIR_STYLES = ["short", "spiky", "long", "bob"]
HAT_CLIP = [13, 13, 14, 13, 10]  # hair_front is clipped above this y (+dy) when a hat is worn


def layer_body(skin, p):
    c = Cv(); a = arm_rects(p); L = p["legs"]
    for side in ("back",):
        for s in L[side]["segs"]: c.box(s, skin)
        c.box(a["back"][0], skin); c.box(a["back"][1], skin, 1)
    c.box(torso_rect(p), skin, 1)
    for s in L["front"]["segs"]: c.box(s, skin)
    for side in ("back", "front"): c.box(L[side]["foot"], skin)
    h = head_rect(p); c.box(h, skin, 5)
    dy = p["dy"]
    c.rect((29, 21 + dy, 32, 24 + dy), OL)                    # eye
    c.rect((33, 28 + dy, 35, 29 + dy), hx("#B5503F"))         # mouth
    c.rect((27, 25 + dy, 29, 27 + dy), hx("#F29C9C"))         # blush
    c.box(a["front"][0], skin); c.box(a["front"][1], skin, 1)
    return c.im


def layer_hair(style, part, p):
    c = Cv(); dy = p["dy"]
    if part == "back":
        if style == "long": c.box((8, 14 + dy, 17, 38 + dy), HAIR_COL, 3)
        elif style == "bob": c.box((10, 16 + dy, 17, 31 + dy), HAIR_COL, 3)
        return c.im
    if style in ("short", "long", "bob"):
        c.box((12, 8 + dy, 35, 17 + dy), HAIR_COL, 3)             # cap of hair
        c.box((12, 14 + dy, 19, 25 + dy), HAIR_COL, 2)            # back of head
        c.box((28, 12 + dy, 35, 18 + dy), HAIR_COL, 1)            # fringe
        if style == "bob": c.box((12, 17 + dy, 19, 29 + dy), HAIR_COL, 2)
    elif style == "spiky":
        c.box((12, 9 + dy, 35, 17 + dy), HAIR_COL, 2); c.box((12, 14 + dy, 19, 24 + dy), HAIR_COL, 2)
        for sx in (14, 20, 26, 32): c.poly([(sx, 10 + dy), (sx + 3, 3 + dy), (sx + 6, 10 + dy)], HAIR_COL)
    return c.im


def layer_top(tier, p):
    c = Cv(); a = arm_rects(p); col = TOP_COL[tier]; dy = p["dy"]
    long_sleeve = tier >= 2
    for side in ("back",):
        b = a[side][0]; c.box((b[0], b[1], b[2], b[3] if long_sleeve else b[1] + 4), col)
    t = torso_rect(p); c.box(t, col, 1)
    if tier == 1: c.rect((t[0], t[1] + 6, t[2], t[1] + 8), hx("#FFFFFF"))
    if tier == 2: c.box((14, 30 + dy, 20, 35 + dy), col, 2)                       # hood bump
    if tier == 3: c.rect((29, t[1], 30, t[3]), hx("#FFFFFF"))                      # zip
    if tier == 4:
        c.rect((t[0], t[3] - 3, t[2], t[3]), hx("#F2C94C")); c.rect((21, t[1] + 4, 26, t[1] + 9), hx("#F2C94C"))
    if tier == 0: c.rect((22, t[1] + 4, 26, t[1] + 8), hx("#C9CDD1"))
    b = a["front"][0]; c.box((b[0], b[1], b[2], b[3] if long_sleeve else b[1] + 4), col)
    return c.im


def layer_bottom(variant, p):
    c = Cv(); col, shorts = BOTTOM[variant]; L = p["legs"]
    for side in ("back", "front"):
        for i, s in enumerate(L[side]["segs"]):
            if shorts and (p["kind"] != "sit" or i == 1) and not (p["kind"] != "sit"):
                pass
        segs = L[side]["segs"]
        if p["kind"] == "sit":
            c.box(segs[0], col)
            if not shorts: c.box(segs[1], col)
        else:
            s = segs[0]; end = s[1] + 7 if shorts else s[3]
            c.box((s[0], s[1], s[2], end), col)
    t = torso_rect(p); c.box((t[0], t[3] - 4, t[2], t[3] + 1), col, 1)
    return c.im


def layer_shoes(tier, p):
    c = Cv(); col = SHOE_COL[tier]
    for side in ("back", "front"):
        f = p["legs"][side]["foot"]; c.box(f, col, 1); c.rect((f[0], f[3] - 1, f[2], f[3]), hx("#FFFFFF"))
    return c.im


def layer_glasses(tier, p):
    c = Cv(); col = GLASS_COL[tier]; dy = p["dy"]
    c.rect((14, 21 + dy, 28, 22 + dy), col)                   # temple arm
    c.box((28, 19 + dy, 35, 26 + dy), hx("#CFE8F5") if tier < 4 else hx("#1A1A2E"), 1)
    c.d.rectangle((28, 19 + dy, 34, 20 + dy), fill=col); c.d.rectangle((28, 25 + dy, 34, 25 + dy), fill=col)
    return c.im


def layer_hat(tier, p):
    c = Cv(); col = HAT_COL[tier]; dy = p["dy"]
    if tier in (0, 1, 3):  # caps
        c.box((12, 5 + dy, 35, 14 + dy), col, 4); c.box((30, 11 + dy, 42, 15 + dy), col, 1)
        if tier == 3: c.rect((22, 7 + dy, 26, 11 + dy), hx("#FFFFFF"))
    elif tier == 2:        # beanie
        c.box((12, 4 + dy, 35, 15 + dy), col, 5); c.box((20, 0 + dy, 27, 4 + dy), col, 3); c.rect((12, 12 + dy, 35, 14 + dy), hx("#FFFFFF"))
    else:                  # crown
        c.box((14, 6 + dy, 34, 12 + dy), col, 0)
        for sx in (14, 21, 28): c.poly([(sx, 6 + dy), (sx + 3, 0 + dy), (sx + 6, 6 + dy)], col)
    return c.im


# ------------------------------------------------------------------ build + QA
def build(out):
    manifest = {"canvas": [W, H], "anchor": list(ANCHOR), "facing": "right", "frames": FRAMES,
                "z_order": ["hair_back", "body", "shoes", "bottom", "top", "glasses", "hair_front", "hat"],
                "hat_hair_clip_y": {}, "items": {}}
    def save(cat, ident, fn):
        for fr in FRAMES:
            d = os.path.join(out, "layers", cat, ident); os.makedirs(d, exist_ok=True)
            fn(pose(fr)).save(os.path.join(d, fr + ".png"))
        manifest["items"].setdefault(cat, []).append(ident)
    for k, v in SKINS.items(): save("body", k, lambda p, v=v: layer_body(v, p))
    for s in HAIR_STYLES:
        save("hair_front", s, lambda p, s=s: layer_hair(s, "front", p)); save("hair_back", s, lambda p, s=s: layer_hair(s, "back", p))
    for i, t in enumerate(TIERS):
        save("top", t, lambda p, i=i: layer_top(i, p)); save("shoes", t, lambda p, i=i: layer_shoes(i, p))
        save("glasses", t, lambda p, i=i: layer_glasses(i, p)); save("hat", t, lambda p, i=i: layer_hat(i, p))
        manifest["hat_hair_clip_y"][t] = HAT_CLIP[i]
    for b in BOTTOM: save("bottom", b, lambda p, b=b: layer_bottom(b, p))
    json.dump(manifest, open(os.path.join(out, "manifest.json"), "w"), indent=1)
    return manifest


def load(out, cat, ident, fr): return Image.open(os.path.join(out, "layers", cat, ident, fr + ".png")).convert("RGBA")


def compose(out, m, fr, body, hair, top, bottom, shoes, glasses, hat):
    """Reference compositor: same logic the game engine must follow."""
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); dy = pose(fr)["dy"]
    def add(x): im.alpha_composite(x)
    add(load(out, "hair_back", hair, fr)); add(load(out, "body", body, fr)); add(load(out, "shoes", shoes, fr))
    add(load(out, "bottom", bottom, fr)); add(load(out, "top", top, fr))
    if glasses: add(load(out, "glasses", glasses, fr))
    hf = load(out, "hair_front", hair, fr)
    if hat:  # clip hair above the hat's lower edge so it never pokes through
        clip = m["hat_hair_clip_y"][hat] + dy
        hf.paste((0, 0, 0, 0), (0, 0, W, max(0, clip)))
    add(hf)
    if hat: add(load(out, "hat", hat, fr))
    return im


def qa(out, m):
    combos = []
    for i in range(10):
        combos.append(dict(body=m["items"]["body"][i % 3], hair=HAIR_STYLES[i % 4], top=TIERS[i % 5], bottom=list(BOTTOM)[i % 2],
                           shoes=TIERS[(i * 2) % 5], glasses=TIERS[i % 5] if i % 3 else None, hat=TIERS[(i * 3) % 5] if i % 2 else None))
    S = 3; sheet = Image.new("RGBA", (len(FRAMES) * W * S, len(combos) * H * S), hx("#F3E9D8"))
    d = ImageDraw.Draw(sheet)
    for r, cb in enumerate(combos):
        for c, fr in enumerate(FRAMES):
            im = compose(out, m, fr, **cb).resize((W * S, H * S), Image.NEAREST)
            sheet.alpha_composite(im, (c * W * S, r * H * S))
            d.line((c * W * S + ANCHOR[0] * S, r * H * S + ANCHOR[1] * S, c * W * S + ANCHOR[0] * S, r * H * S + (ANCHOR[1] + 3) * S), fill=(255, 0, 255, 255))
        d.line((0, r * H * S + ANCHOR[1] * S + S, sheet.width, r * H * S + ANCHOR[1] * S + S), fill=(255, 0, 255, 90))
    os.makedirs(os.path.join(out, "qa"), exist_ok=True); sheet.convert("RGB").save(os.path.join(out, "qa", "qa_matrix.png"))
    # one-row outfit sheet, same body, 5 tiers (all tiers identical skeleton)
    row = Image.new("RGBA", (5 * W * 4, H * 4 * 2), hx("#F3E9D8"))
    for i, t in enumerate(TIERS):
        for j, fr in enumerate(("idle_0", "sit_0")):
            im = compose(out, m, fr, "skin_a", "short", t, "b1_pants", t, t if i else None, t if i % 2 == 0 else None).resize((W * 4, H * 4), Image.NEAREST)
            row.alpha_composite(im, (i * W * 4, j * H * 4))
    row.convert("RGB").save(os.path.join(out, "qa", "tiers_idle_sit.png"))


def check(out, m):
    """Automated alignment checks. Exit code 1 on failure."""
    bad = []
    for cat, ids in m["items"].items():
        for ident in ids:
            for fr in FRAMES:
                im = load(out, cat, ident, fr); bb = im.getbbox()
                if bb is None:
                    if cat != "hair_back": bad.append(f"empty {cat}/{ident}/{fr}")
                    continue
                if bb[0] < 0 or bb[1] < 0 or bb[2] > W or bb[3] > H: bad.append(f"out of canvas {cat}/{ident}/{fr}")
    for sk in m["items"]["body"]:
        for fr in FRAMES:
            bb = load(out, "body", sk, fr).getbbox()
            if bb[3] != 61: bad.append(f"feet not on anchor row: {sk}/{fr} bottom={bb[3]}")
    return bad


if __name__ == "__main__":
    out = sys.argv[1]; m = build(out); qa(out, m); bad = check(out, m)
    n = sum(len(v) for v in m["items"].values()) * len(FRAMES)
    print(f"layers written: {n}"); print("CHECK OK" if not bad else "\n".join(bad)); sys.exit(1 if bad else 0)
