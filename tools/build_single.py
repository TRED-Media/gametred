"""Build one self-contained HTML (inline CSS/JS/sprites) for sharing: python3 -I tools/build_single.py out.html"""
import base64, json, os, re, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
rd = lambda p: open(os.path.join(root, p), encoding="utf-8").read()
js = ""
for f in ["src/progress.js", "src/world.js", "src/sprites.js", "src/main.js"]:
    t = rd(f)
    t = re.sub(r'^import .*?;\s*$', '', t, flags=re.M)
    t = re.sub(r'^export ', '', t, flags=re.M)
    js += t + "\n"
assets = {}
base = os.path.join(root, "assets/sprites/layers")
for d, _, fs in os.walk(base):
    for f in fs:
        if f.endswith(".png"):
            rel = "assets/sprites/layers/" + os.path.relpath(os.path.join(d, f), base).replace(os.sep, "/")
            assets[rel] = "data:image/png;base64," + base64.b64encode(open(os.path.join(d, f), "rb").read()).decode()
html = rd("index.html")
html = html.replace('<link rel="stylesheet" href="css/style.css">', "<style>" + rd("css/style.css") + "</style>")
data = "window.__ASSETS=" + json.dumps(assets) + ";window.__MANIFEST=" + rd("assets/sprites/manifest.json") + ";"
html = html.replace('<script type="module" src="src/main.js"></script>', "<script>" + data + "</script><script type=\"module\">" + js + "</script>")
open(sys.argv[1], "w", encoding="utf-8").write(html)
print(len(html) // 1024, "KB")
