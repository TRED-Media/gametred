"""Write assets/v2/rooms.json from the room layout below (art V5, approved re-layout).
Usage: python3 -I tools/layout_rooms.py      (needs Pillow; run from the repo root)

Each placement is (key, x, y[, height][, flags]) with (x, y) = bottom-centre on the 1254x621 map (street: 2508 wide).
Height defaults to SIZE[key] (px, the player is 153 px tall); width follows the art's aspect ratio.
Flags: "nb" = no foot collider (rugs, ceiling plants, things the player walks past), "z=<n>" = draw-order y override
(items standing on a counter or desk). Output row: [key, x, y, w, h, flags] - see loadRooms() in src/world.js.
"""
import json
from PIL import Image

A = "assets/v2/"
# Target heights relative to a 153 px character (tables ~0.5, sofas ~0.55, shelves 1.1-1.3, big plants ~1.0).
SIZE = {
    "hq/board": 120, "hq/cabinet": 150, "hq/coffee_table": 48, "hq/director_desk": 88, "hq/executive_chair": 100, "hq/ficus": 150,
    "hq/meeting_table": 110, "hq/reception": 92, "hq/screen": 130, "hq/shelf": 170, "hq/sofa": 86, "hq/vending": 172, "hq/water": 128,
    "studio/backdrop": 255, "studio/barrier": 58, "studio/booth360": 150, "studio/camera_case": 55, "studio/editing": 108,
    "studio/gear_shelf": 165, "studio/glambot": 160, "studio/led": 130, "studio/mirror": 150, "studio/photobooth": 205,
    "studio/printer": 55, "studio/road_case": 70, "studio/softbox": 185, "studio/tripod": 140,
    "home/bed": 120, "home/bookshelf": 165, "home/cafe_chair": 82, "home/cafe_table": 76, "home/counter": 110, "home/espresso_machine": 52,
    "home/fridge": 165, "home/hanging_plant": 92, "home/kitchen": 150, "home/lamp": 135, "home/loveseat": 92, "home/menu_sign": 96,
    "home/pastries": 50, "home/sofa": 90, "home/television": 105, "home/wardrobe": 180,
    "garden/bench": 72, "garden/bike_rack": 58, "garden/bin": 70, "garden/bus_stop": 140, "garden/flowers": 64, "garden/hedge": 64,
    "garden/lamp": 170, "garden/palm": 250, "garden/pond": 110, "garden/roses": 64, "garden/tomatoes": 92, "garden/tree": 225,
    "garden/watering_can": 38, "garden/wheelbarrow": 60,
    "decor/boxes": 78, "decor/plant": 70, "decor/rug": 40, "decor/pet_bed": 34, "decor/printer": 50,
    "fashion2/shirt_5": 52, "fashion2/glasses_5": 22, "fashion2/hat_5": 40,
    "pc/desk_2": 70, "pc/desk_5": 80, "pc/monitor_5": 62, "pc/case_5": 70,
    "vehicles/honda_0": 70, "vehicles/vespa_0": 70, "city": 235,
}


def size(key):
    return SIZE.get(key) or SIZE.get(key.split("/")[0]) or 100


K = 1.0   # per-room furniture scale, set by room()


def row(key, x, y, h=None, flags=""):
    im = Image.open(A + key + ".png")
    h = round((h or size(key)) * K)
    return [key, x, y, round(h * im.width / im.height), h, flags]


def room(title, items, k=1.3):
    # Chibi characters have very big heads, so indoor furniture reads right at ~1.3x the realistic ratio.
    global K
    K = k
    return [title, [row(*it) for it in items]]


F = {"office": 400, "studio": 380, "street": 400, "cafe": 420, "house": 440, "garden": 450, "shop": 400, "warehouse": 430}   # floor line (wall base)
o, s, c, h, g, p, w = (F[k] + 12 for k in ["office", "studio", "cafe", "house", "garden", "shop", "warehouse"])
st = F["street"] + 2

ROOMS = {
    # lobby only: the work bays and the meeting bay are generated in layoutOffice() (src/world.js)
    "office": room("Văn phòng", [
        ("hq/ficus", 160, o), ("hq/reception", 330, o + 30), ("decor/plant", 420, o + 4, 60),
        ("decor/rug", 250, 592, 40, "nb"), ("hq/sofa", 200, 600), ("hq/coffee_table", 330, 606),
        ("hq/shelf", 960, o), ("hq/executive_chair", 930, 486), ("hq/director_desk", 930, 548),
        ("hq/vending", 1095, o), ("hq/water", 1150, o), ("decor/plant", 1120, 606, 60),
    ]),
    "studio": room("Studio", [
        ("studio/mirror", 175, s), ("studio/editing", 305, s),
        ("studio/softbox", 420, 470), ("studio/backdrop", 575, s), ("studio/softbox", 735, 470), ("studio/tripod", 575, 560),
        ("studio/photobooth", 880, s), ("studio/barrier", 880, 470), ("studio/glambot", 1010, 480), ("studio/booth360", 860, 600),
        ("studio/gear_shelf", 1065, s), ("studio/road_case", 1130, 606), ("studio/camera_case", 1210, 606),
    ]),
    "warehouse": room("Kho", [
        ("studio/gear_shelf", 250, w), ("studio/gear_shelf", 430, w), ("decor/boxes", 585, w), ("decor/boxes", 640, w + 4, 60),
        ("studio/printer", 790, w + 4), ("studio/tripod", 930, w + 6), ("studio/led", 1010, w + 6),
        ("decor/boxes", 1170, w), ("decor/boxes", 1205, w + 30, 60),
        ("studio/road_case", 330, 606), ("studio/camera_case", 420, 606), ("studio/road_case", 1050, 606),
    ]),
    "street": room("Đường phố", [
        ("city/hq", 150, st), ("city/cafe", 410, st), ("city/fashion_store", 670, st), ("city/house", 930, st),
        ("city/garage", 1190, st), ("city/tech_store", 1450, st), ("city/studio", 1710, st), ("city/kiosk", 1970, st),
        ("city/greenhouse", 2230, st),
        ("garden/lamp", 280, 426), ("garden/lamp", 800, 426), ("garden/lamp", 1320, 426), ("garden/lamp", 1840, 426),
        ("garden/bus_stop", 1215, 432), ("garden/bench", 1110, 434), ("garden/bin", 1580, 430),
        ("garden/bike_rack", 1450, 432), ("vehicles/honda_0", 1700, 440), ("vehicles/vespa_0", 1770, 440),
        ("garden/tree", 30, 440),
    ], k=1.0),
    "cafe": room("Cà phê", [
        ("home/menu_sign", 160, 604), ("home/counter", 320, c), ("home/espresso_machine", 290, c - 78, None, f"nb z={c + 1}"),
        ("home/pastries", 355, c - 78, None, f"nb z={c + 1}"),
        ("home/hanging_plant", 560, 250, None, "nb"), ("home/hanging_plant", 960, 250, None, "nb"),
        ("home/cafe_chair", 515, 540), ("home/cafe_table", 570, 546), ("home/cafe_chair", 625, 540),
        ("home/cafe_chair", 715, 600), ("home/cafe_table", 770, 606), ("home/cafe_chair", 825, 600),
        ("home/cafe_chair", 915, 540), ("home/cafe_table", 970, 546), ("home/cafe_chair", 1025, 540),
        ("home/loveseat", 1110, c), ("home/lamp", 1210, c),
    ]),
    "house": room("Nhà", [
        ("home/lamp", 140, h), ("home/bed", 245, h + 20), ("home/wardrobe", 380, h),
        ("home/television", 600, h), ("decor/rug", 600, 572, 40, "nb"), ("home/sofa", 600, 604), ("decor/pet_bed", 470, 606, None, "nb"),
        ("home/kitchen", 955, h), ("home/fridge", 1065, h), ("home/bookshelf", 1180, h),
    ]),
    "garden": room("Vườn", [
        ("garden/tree", 270, g + 10), ("garden/bench", 270, 530), ("garden/roses", 420, g + 18), ("garden/flowers", 560, g + 18),
        ("garden/lamp", 650, g + 14), ("garden/pond", 780, 575),
        ("garden/tomatoes", 990, g + 26), ("garden/watering_can", 1065, 520), ("garden/wheelbarrow", 1120, 560),
        ("garden/palm", 1200, g + 14),
    ]),
    "shop": room("RED Store", [
        ("hq/reception", 220, p + 30), ("decor/plant", 320, p + 4, 60),
        ("pc/desk_2", 470, 520), ("fashion2/shirt_5", 470, 462, None, "nb z=521"),
        ("pc/desk_2", 700, 520), ("fashion2/hat_5", 670, 462, None, "nb z=521"), ("fashion2/glasses_5", 735, 462, None, "nb z=521"),
        ("home/wardrobe", 880, p),
        ("pc/desk_5", 1090, p + 30), ("pc/monitor_5", 1080, p - 32, None, "nb z=443"), ("pc/case_5", 1200, p + 34),
    ]),
}

json.dump(ROOMS, open(A + "rooms.json", "w"), ensure_ascii=False, separators=(",", ":"))
print("rooms.json:", {k: len(v[1]) for k, v in ROOMS.items()})
