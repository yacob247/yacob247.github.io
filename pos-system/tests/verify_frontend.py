from html.parser import HTMLParser
from pathlib import Path
import re
import sys
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
html_path = ROOT / "index.html"
js_path = ROOT / "app.js"
css_path = ROOT / "style.css"

class Markup(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = []
        self.assets = []
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if "id" in attrs:
            self.ids.append(attrs["id"])
        if tag == "script" and attrs.get("src"):
            self.assets.append(attrs["src"])
        if tag == "link" and attrs.get("rel") == "stylesheet":
            self.assets.append(attrs.get("href", ""))

for path in (html_path, js_path, css_path):
    if not path.exists():
        print("Missing required file:", path)
        sys.exit(1)

parser = Markup()
parser.feed(html_path.read_text(encoding="utf-8"))
duplicates = sorted({value for value in parser.ids if parser.ids.count(value) > 1})
if duplicates:
    print("Duplicate HTML IDs:", ", ".join(duplicates))
    sys.exit(1)

for asset in parser.assets:
    parsed = urlparse(asset)
    if parsed.scheme or asset.startswith("//"):
        continue
    if not (ROOT / asset).exists():
        print("Missing referenced asset:", asset)
        sys.exit(1)

html_ids = set(parser.ids)
js = js_path.read_text(encoding="utf-8")
selectors = set(re.findall(r"\$\(['\"]([^'\"]+)['\"]\)", js))
missing = sorted(selectors - html_ids)
if missing:
    print("JavaScript references missing HTML IDs:", ", ".join(missing))
    sys.exit(1)

required_pages = {
    "dashboard-page", "register-page", "products-page", "sales-page",
    "returns-page", "cash-page", "registers-page", "reports-page", "settings-page"
}
missing_pages = sorted(required_pages - html_ids)
if missing_pages:
    print("Missing required pages:", ", ".join(missing_pages))
    sys.exit(1)

print("ENVIZION POS frontend structure check passed.")
print(f"Checked {len(html_ids)} unique HTML IDs and {len(selectors)} static JavaScript selectors.")
