"""Build one self-contained HTML (inline CSS/JS/sprites) for sharing: python3 -I tools/build_single.py out.html"""
import base64, io, json, os, re, sys
from PIL import Image
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
rd = lambda p: open(os.path.join(root, p), encoding="utf-8").read()
js = ""
for f in ["src/progress.js", "src/catalog.js", "src/economy.js", "src/extras.js", "src/world.js", "src/sprites.js", "src/backend.js", "src/ui.js", "src/main.js"]:
    t = rd(f)
    t = re.sub(r'^import .*?;\s*$', '', t, flags=re.M)
    t = re.sub(r'^export ', '', t, flags=re.M)
    js += t + "\n"
manifest = json.loads(rd("assets/sprites/manifest.json"))
W, H = manifest["canvas"]
assets = {}
base = os.path.join(root, "assets/sprites/layers")
for layer in sorted(os.listdir(base)):
    for item in sorted(os.listdir(os.path.join(base, layer))):
        strip = Image.new("RGBA", (W * len(manifest["frames"]), H))
        for i, fr in enumerate(manifest["frames"]):
            strip.paste(Image.open(os.path.join(base, layer, item, fr + ".png")).convert("RGBA"), (i * W, 0))
        buf = io.BytesIO(); strip.save(buf, "PNG")
        assets[f"{layer}/{item}"] = "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()
html = rd("index.html")
html = html.replace('<link rel="stylesheet" href="css/style.css">', "<style>" + rd("css/style.css") + "</style>")
data = "window.__STRIPS=" + json.dumps(assets) + ";window.__MANIFEST=" + rd("assets/sprites/manifest.json") + ";"
html = html.replace('<script type="module" src="src/main.js"></script>', "<script>" + data + "</script><script type=\"module\">" + js + "</script>")
open(sys.argv[1], "w", encoding="utf-8").write(html)
print(len(html) // 1024, "KB")
