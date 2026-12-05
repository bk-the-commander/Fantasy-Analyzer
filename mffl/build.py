"""Build the MFFL site.

1. site/js/data.js from data/league_2026_wk13.json (what index.html loads).
2. dist/mffl.html: the whole site in one file, for previews and sharing.

Run: python3 mffl/build.py
"""
import base64
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent
SITE = ROOT / "site"
DATA = ROOT / "data" / "league_2026_wk13.json"

data = json.loads(DATA.read_text())
js = "window.MFFL_DATA = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n"
(SITE / "js" / "data.js").write_text(js)

html = (SITE / "index.html").read_text()
css = (SITE / "css" / "style.css").read_text()
html = html.replace('<link rel="stylesheet" href="css/style.css">', "<style>\n" + css + "\n</style>")


def inline(match):
    src = (SITE / match.group(1)).read_text().replace("</script", "<\\/script")
    return "<script>\n" + src + "\n</script>"


html = re.sub(r'<script src="([^"]+)"></script>', inline, html)
# One-file build: the home-screen icon travels inside the page; no manifest file.
icon = base64.b64encode((SITE / "icons" / "apple-touch-icon.png").read_bytes()).decode()
html = html.replace('href="icons/apple-touch-icon.png"', 'href="data:image/png;base64,' + icon + '"')
html = html.replace('<link rel="manifest" href="manifest.webmanifest">\n', "")
# The og:url / og:image tags point at the future Pages host, which isn't live; the hosted
# preview uses its own thumbnail instead, so drop them here rather than ship dead links.
html = re.sub(r'<meta property="og:(url|image[^"]*)" content="[^"]*">\n', "", html)
# Link-preview picture for the hosted preview (iMessage card).
html = html.replace("</title>", '</title>\n<link rel="artifact-thumbnail" href="thumb.jpg">', 1)
out = ROOT / "dist" / "mffl.html"
out.parent.mkdir(exist_ok=True)
out.write_text(html)
(ROOT / "dist" / "thumb.jpg").write_bytes((SITE / "og.jpg").read_bytes())
print(f"wrote {SITE / 'js' / 'data.js'} and {out} ({len(html) // 1024} KB)")
