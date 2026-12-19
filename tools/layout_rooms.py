"""Write assets/v2/rooms.json from the room layout below.
Usage: python3 -I tools/layout_rooms.py      (needs Pillow; run from the repo root)

Scale rule: the visible character is P = 148 px tall indoors (PLAYER_H * VISIBLE in src). Every object height below is
a fraction of P chosen per object type (seat ~0.6P with its back, table ~0.55P, shelf/fridge ~1.15P, door 1.35P ...),
so nothing is sized by eye per room. The street uses its own smaller scale (people are ~0.62 P next to the buildings).

Placement rule: (x, y) = bottom-centre. Floor objects stand ON the floor: y >= FLOOR[room] + 6. Three rows:
back row against the wall (y = floor + 8), a clear walking lane, low items in the front row (y ~ 590-606).
Flags (space separated):
  nb      no foot collider                       z=<n>   draw-order override
  wall    hung on the wall / ceiling: no collider, no ground shadow
  top     standing on another object (use on()): no collider, no ground shadow, drawn right after its support
  flip    mirror the art horizontally
Output row: [key, x, y, w, h, flags] - see loadRooms() in src/world.js.
"""
import json
from PIL import Image

A = "assets/v2/"
P = 148
# Heights in px for a P-tall character. One number per object type, used in every room.
SIZE = {
    "hq/board": 140, "hq/cabinet": 150, "hq/coffee_table": 66, "hq/director_desk": 118, "hq/ficus": 138,
    "hq/meeting_table": 112, "hq/reception": 108, "hq/screen": 150, "hq/shelf": 165, "hq/sofa": 104, "hq/vending": 182, "hq/water": 122,
    "studio/backdrop": 250, "studio/barrier": 56, "studio/booth360": 152, "studio/camera_case": 50, "studio/editing": 118,
    "studio/gear_shelf": 170, "studio/glambot": 150, "studio/led": 150, "studio/mirror": 150, "studio/photobooth": 196,
    "studio/printer": 46, "studio/road_case": 64, "studio/softbox": 178, "studio/tripod": 126,
    "home/bed": 165, "home/bookshelf": 165, "home/cafe_chair_side": 104, "home/cafe_table": 94, "home/counter": 116, "home/espresso_machine": 46,
    "home/fridge": 172, "home/hanging_plant": 96, "home/kitchen": 172, "home/lamp": 150, "home/loveseat": 106, "home/menu_sign": 88,
    "home/pastries": 44, "home/sofa": 108, "home/television": 124, "home/wardrobe": 192,
    "garden/bench": 90, "garden/flowers": 58, "garden/lamp": 205, "garden/palm": 285, "garden/pond": 120, "garden/roses": 60,
    "garden/tomatoes": 104, "garden/tree": 270, "garden/watering_can": 40, "garden/wheelbarrow": 76, "garden/cart": 150,
    "decor/boxes": 74, "decor/plant": 60, "decor/rug": 112, "decor/pet_bed": 40, "decor/bowl": 20, "decor/ac": 44, "decor/clock": 46,
    "decor/decor_2": 58, "decor/decor_3": 62,
    "fashion2/shirt_3": 46, "fashion2/shirt_5": 46, "fashion2/glasses_5": 18, "fashion2/hat_5": 34, "fashion2/hat_3": 34, "fashion2/shoes_4": 26,
    "pc/desk_1": 90, "pc/desk_2": 90, "pc/desk_3": 90, "pc/monitor_3": 60, "pc/case_3": 58, "pc/chair_3": 98, "studio/camera": 34,
    "vehicles/vespa_2": 96, "vehicles/giant_1": 88,
}
# Street scale: people walking past the buildings are ~100 px tall. Buildings stay low (165 px) so the Dragon Bridge
# behind them shows (user request 2026-12-18).
STREET = {"city": 165, "garden/lamp": 122, "garden/bench": 56, "garden/bin": 40, "garden/bike_rack": 40, "garden/bus_stop": 86,
          "garden/tree": 225, "vehicles/honda_0": 50, "vehicles/vespa_0": 50, "garden/cart": 96}

table = SIZE


def size(key):
    return table.get(key) or table.get(key.split("/")[0]) or 100


def row(key, x, y, h=None, flags=""):
    im = Image.open(A + key + ".png")
    h = round(h or size(key))
    return [key, x, y, round(h * im.width / im.height), h, flags]


def on(support, key, dx=0, h=None, sink=0.08):
    """Place `key` on top of `support` (a placement tuple): its base sinks `sink` of the support height into the top face."""
    sk, sx, sy = support[:3]
    sh = (support[3] if len(support) > 3 and support[3] else None) or SIZE[sk]   # supports are indoor furniture
    return (key, sx + dx, round(sy - sh * (1 - sink)), h, f"top z={sy + 1}")


def room(title, items, tbl=SIZE):
    global table
    table = tbl
    return [title, [row(*it) for it in items]]


FLOOR = {"office": 402, "studio": 420, "street": 402, "cafe": 420, "house": 446, "garden": 458, "shop": 404, "warehouse": 426}   # wall base
o, s, c, h, g, p, w = (FLOOR[k] + 8 for k in ["office", "studio", "cafe", "house", "garden", "shop", "warehouse"])
st = FLOOR["street"]

# supports that carry other items
cafe_bar = ("pc/desk_1", 485, c)
wh_table = ("pc/desk_1", 730, w)
shop_t1, shop_t2, shop_pc = ("pc/desk_2", 430, p), ("pc/desk_2", 595, p), ("pc/desk_3", 915, p)
tripod = ("studio/tripod", 650, 604)

ROOMS = {
    # Lobby only: the work bays and the meeting bay are generated in layoutOffice() (src/world.js).
    # Entrance + reception | waiting corner | drinks | director's corner (desk well in front of the shelf).
    "office": room("Văn phòng", [
        ("hq/ficus", 205, o), ("hq/reception", 325, o + 6),
        ("decor/rug", 550, 508, None, "nb z=403"), ("hq/sofa", 550, o), ("hq/coffee_table", 550, 498),
        ("hq/water", 715, o), ("hq/vending", 815, o),
        ("hq/shelf", 1040, o), ("hq/director_desk", 1040, 540),
    ]),
    # Make-up | editing | shooting set (backdrop, two softboxes facing in, camera on a tripod in front) | photobooth | 360 booth + glambot.
    "studio": room("Studio", [
        ("studio/mirror", 232, s), ("studio/editing", 360, s),
        ("studio/backdrop", 650, s), ("studio/softbox", 462, s + 26, None, "flip"), ("studio/softbox", 838, s + 26),
        tripod, on(tripod, "studio/camera", -2, None, 0.05),
        ("studio/photobooth", 990, s),
        ("studio/booth360", 900, 600), ("studio/glambot", 1065, 598, None, "flip"),
        ("studio/road_case", 220, 604), ("studio/camera_case", 285, 606),
    ]),
    # Storage shelves | boxes | print table | stored lights | boxes; flight cases in the front row.
    "warehouse": room("Kho", [
        ("studio/gear_shelf", 290, w), ("studio/gear_shelf", 470, w), ("decor/boxes", 600, w),
        wh_table, on(wh_table, "studio/printer"),
        ("studio/led", 930, w), ("studio/tripod", 1050, w + 4), ("decor/boxes", 1110, w + 26), ("decor/boxes", 1165, w + 30, 58),
        ("studio/road_case", 350, 604), ("studio/camera_case", 420, 606), ("studio/road_case", 960, 604), ("decor/boxes", 620, 606, 58),
    ]),
    "street": room("Đường phố", [
        ("city/hq", 150, st), ("city/cafe", 410, st), ("city/fashion_store", 670, st), ("city/house", 930, st),
        ("city/garage", 1190, st), ("city/tech_store", 1450, st), ("city/studio", 1710, st), ("city/kiosk", 1970, st),
        ("city/greenhouse", 2230, st),
        ("garden/lamp", 290, 416, None, "nb"), ("garden/lamp", 800, 416, None, "nb"), ("garden/lamp", 1320, 416, None, "nb"), ("garden/lamp", 1840, 416, None, "nb"),
        ("garden/bus_stop", 1060, 416, None, "nb"), ("garden/bench", 540, 416, None, "nb"), ("garden/bin", 1885, 416, None, "nb"),
        ("garden/bike_rack", 1268, 416, None, "nb"), ("vehicles/honda_0", 1555, 414, None, "nb"), ("vehicles/vespa_0", 1612, 414, None, "nb"),
        ("garden/tree", 30, 418, None, "nb"),
    ], STREET),
    # Menu board by the door | counter + back bar (espresso machine, pastries) | tables for two | lounge corner.
    "cafe": room("Cà phê", [
        ("home/hanging_plant", 448, 126, None, "wall"), ("home/hanging_plant", 843, 126, None, "wall"),
        ("home/menu_sign", 225, c + 6), ("home/counter", 345, c),
        cafe_bar, on(cafe_bar, "home/espresso_machine", -28), on(cafe_bar, "home/pastries", 30),
        ("home/cafe_chair_side", 612, 494, None, "flip"), ("home/cafe_table", 685, 500), ("home/cafe_chair_side", 758, 494),
        ("home/cafe_chair_side", 872, 494, None, "flip"), ("home/cafe_table", 945, 500), ("home/cafe_chair_side", 1018, 494),
        ("home/cafe_chair_side", 707, 584, None, "flip"), ("home/cafe_table", 780, 590), ("home/cafe_chair_side", 853, 584),
        ("home/loveseat", 1065, c), ("home/lamp", 1190, c),
    ]),
    # Bedroom (bed, wardrobe) | living (TV, sofa on a rug, pet bed) | work desk (src/world.js HOME_DESK) | kitchen (units, fridge).
    "house": room("Nhà", [
        ("decor/ac", 822, 262, None, "wall"), ("decor/clock", 438, 236, None, "wall"),
        ("home/bed", 275, h + 4), ("home/wardrobe", 440, h), ("home/television", 620, h),
        ("decor/rug", 600, 612, 158, "nb z=447"), ("home/sofa", 600, 598), ("decor/pet_bed", 455, 604, None, "nb"),
        ("home/kitchen", 1010, h), ("home/fridge", 1165, h),
    ]),
    # Shade tree with a bench | lamp | flower beds | pond | vegetable patch with tools | palm.
    "garden": room("Vườn", [
        ("garden/tree", 275, g + 6), ("garden/bench", 275, g + 46), ("garden/lamp", 450, g + 6),
        ("garden/roses", 555, g + 10), ("garden/flowers", 660, g + 10), ("garden/pond", 720, 590),
        ("garden/wheelbarrow", 1200, 608), ("garden/watering_can", 1085, 606),   # the vegetable plots are drawn by the game (src/garden.js)
        ("garden/palm", 1185, g + 6),
    ]),
    # Counter | fashion display tables + wardrobe | PC showcase | vehicles | pet corner.
    "shop": room("RED Store", [
        ("hq/reception", 260, p + 6),
        shop_t1, on(shop_t1, "fashion2/shirt_5", -30), on(shop_t1, "fashion2/shirt_3", 32),
        shop_t2, on(shop_t2, "fashion2/hat_5", -38), on(shop_t2, "fashion2/glasses_5", 10), on(shop_t2, "fashion2/shoes_4", 46),
        ("home/wardrobe", 750, p),
        shop_pc, on(shop_pc, "pc/monitor_3", -20), on(shop_pc, "pc/case_3", 44), ("pc/chair_3", 1028, p + 2),
        ("vehicles/vespa_2", 1150, p + 2),
        ("vehicles/giant_1", 1060, 600), ("decor/pet_bed", 450, 604, None, "nb"), ("decor/bowl", 505, 606, None, "nb"),
    ]),
}

# sizes = [w, h] of every indoor object type, for furniture that src/world.js generates (desks, meeting bay)
table = SIZE
EXTRA = {"pc/desk": 90, "pc/monitor": 60, "pc/case": 58, "pc/chair": 98, "pc/cooling": 28, "decor/accessory": 24, "decor/decor": 32}
sizes = {k: row(k, 0, 0)[3:5] for k in SIZE}
for fam, hh in EXTRA.items():
    for n in range(1, 6):
        sizes[f"{fam}_{n}"] = row(f"{fam}_{n}", 0, 0, hh)[3:5]
json.dump({"rooms": ROOMS, "sizes": sizes}, open(A + "rooms.json", "w"), ensure_ascii=False, separators=(",", ":"))
print("rooms.json:", {k: len(v[1]) for k, v in ROOMS.items()})
# sanity: floor objects must stand on the floor
for k, (_, items) in ROOMS.items():
    for it in items:
        if "wall" not in it[5] and "top" not in it[5] and it[2] < FLOOR[k]:  # noqa
            raise SystemExit(f"{k}: {it[0]} floats above the floor line ({it[2]} < {FLOOR[k]})")
