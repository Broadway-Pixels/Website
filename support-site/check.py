"""Check the release build, including every indexed destination and illustrated step."""
import json
import argparse
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit

parser = argparse.ArgumentParser()
parser.add_argument('--preview-brightline', action='store_true')
preview_brightline = parser.parse_args().preview_brightline
dist = Path(__file__).resolve().parent / ('dist-preview' if preview_brightline else 'dist')


class Document(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.ids = set()
        self.images = []
        self.links = set()
        self.feed(html)

    def handle_starttag(self, tag, attributes):
        values = dict(attributes)
        if values.get("id"):
            self.ids.add(values["id"])
        if tag == "a":
            self.links.add(values.get("href", ""))
        if tag == "img":
            self.images.append(values)


def path_file(path):
    if path.startswith("/assets/"):
        return dist / path[1:]
    return dist / (path.strip("/") + ".html" if path != "/" else "index.html")


index = json.loads((dist / "assets/search-index.json").read_text())
docs = {}
for file in dist.rglob("*.html"):
    route = "/" if file.name == "index.html" else "/" + file.relative_to(dist).with_suffix("").as_posix()
    docs[route] = Document(file.read_text())
for item in index:
    url = urlsplit(item["url"])
    if url.netloc:
        assert url.scheme == "https" and url.netloc == "broadwaypixels.com" and url.path in ("/account", "/terms"), item["url"]
        continue
    assert url.path in docs, item["url"]
    assert not url.fragment or url.fragment in docs[url.path].ids, item["url"]
for route, doc in docs.items():
    for image in doc.images:
        assert path_file(image["src"]).is_file() and "alt" in image, (route, image)
    for link in doc.links:
        url = urlsplit(link)
        if not url.scheme and url.path.startswith("/"):
            assert path_file(url.path).is_file(), (route, link)
assert "/faq" in docs["/"].links
assert "https://broadwaypixels.com/account" in docs["/"].links
assert "https://broadwaypixels.com/" in docs["/"].links
assert len([image for image in docs["/themes"].images if image.get("class") == "guide-step"]) == 2
guide_url = '/docs/brightline'
published = json.loads((dist.parent / 'source/published-products.json').read_text())
listed = preview_brightline or 'Brightline' in published
assert guide_url in docs
assert (guide_url in docs['/themes'].links) == listed
assert any(item['url'] == guide_url for item in index) == listed
assert len([image for image in docs[guide_url].images if image.get('class') == 'guide-step']) == 4
if 'Brightline' not in published:
    assert '<meta name="robots" content="noindex">' in path_file(guide_url).read_text()
if not listed:
    for route, page in docs.items():
        if route != guide_url:
            assert all(urlsplit(link).path != guide_url for link in page.links), route
    for asset in ['search-index.json', 'product-guides.json']:
        assert 'brightline' not in (dist / 'assets' / asset).read_text().casefold(), asset
print(f"Verified {len(docs)} help pages and {len(index)} search destinations.")
