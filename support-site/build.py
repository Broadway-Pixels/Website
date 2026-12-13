"""Build the public help center and its search index."""
import argparse
from datetime import date
from pathlib import Path
from html import escape
import json
import re
from shutil import copyfile, rmtree
from account_help import ACCOUNT_PORTAL, PASSWORD_RESET

parser = argparse.ArgumentParser()
parser.add_argument('--preview-brightline', action='store_true', help='Include the unpublished Brightline guide in this local build.')
preview_brightline = parser.parse_args().preview_brightline

root = Path(__file__).resolve().parent
out = root / ('dist-preview' if preview_brightline else 'dist')
if out.exists():
    rmtree(out)
assets = out / 'assets'
assets.mkdir(parents=True)
for asset in (root / 'assets').iterdir():
    if asset.is_file():
        copyfile(asset, assets / asset.name)
for image in (root / 'source/brightline').glob('brightline-step-*.webp'):
    copyfile(image, assets / image.name)
copyfile(root / 'submit.mjs', assets / 'submit.mjs')
copyfile(root / '_headers', out / '_headers')
canonical = 'https://support.broadwaypixels.com'


def slug(value):
    return re.sub(r'[^a-z0-9]+', '-', value.casefold()).strip('-')


def inline(value):
    value = escape(value)
    value = re.sub(r'`([^`]+)`', r'<code>\1</code>', value)
    value = re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', value)
    return re.sub(r'\[([^\]]+)\]\(((?:https://|mailto:|#|/(?!/))[^ )]+)\)', r'<a href="\2">\1</a>', value)


def contents(markdown, page_url, group):
    """Render the plain-text guide format and index each heading for search."""
    parts, headings, entries, current_list = [], [], [], ''
    match_guides = {'/docs/doggy-match-mania': 'doggy', '/docs/kitty-match-mania': 'kitty'}
    game = match_guides.get(page_url)
    for raw in markdown.splitlines():
        line = raw.strip()
        if not line:
            continue
        if game and line == '{{' + game + '-first-match}}':
            if current_list:
                parts.append(f'</{current_list}>')
                current_list = ''
            example = (root / 'source' / f'{game}-first-match.html').read_text()
            parts.append(example)
            if entries:
                entries[-1]['text'] += ' ' + re.sub(r'<[^>]+>', ' ', example)
            continue
        # An indented screenshot belongs to the preceding numbered step.
        image = re.fullmatch(r'!\[([^\]]+)\]\(/assets/((?:brightline|doggy|kitty|theme)-step-[a-z0-9-]+\.webp) (\d+)x(\d+)\)', line)
        if image and current_list == 'ol':
            alt, filename, width, height = image.groups()
            if not (assets / filename).is_file():
                raise ValueError('Missing guide screenshot: ' + filename)
            parts[-1] = parts[-1].removesuffix('</li>') + (
                f'<img class="guide-step" src="/assets/{filename}" width="{width}" height="{height}"'
                f' alt="{escape(alt, quote=True)}" loading="lazy" decoding="async"></li>')
            continue
        item = re.match(r'^(?:([-*]) |(\d+)\. )(.*)', line)
        kind = ('ul' if item.group(1) else 'ol') if item else ''
        if current_list != kind:
            if current_list:
                parts.append(f'</{current_list}>')
            if kind:
                parts.append(f'<{kind}>')
            current_list = kind
        if item:
            parts.append('<li>' + inline(item.group(3)) + '</li>')
        elif line.startswith('# '):
            continue
        elif line.startswith('##'):
            level, title = line.split(' ', 1)
            anchor = slug(title)
            parts.append(f'<h{len(level)} id="{anchor}">{inline(title)}</h{len(level)}>')
            headings.append((len(level), title, anchor))
            entries.append({'title': title, 'group':group, 'url':page_url+'#'+anchor, 'text':''})
        elif not line.startswith('Version '):
            parts.append('<p>' + inline(line) + '</p>')
        if entries and not line.startswith('#'):
            entries[-1]['text'] += ' ' + line
    if current_list:
        parts.append(f'</{current_list}>')
    return '\n'.join(parts), headings, entries


def shell(title, path, body, description, *, noindex=False):
    robots = '<meta name="robots" content="noindex">' if noindex else ''
    share = 'games' if 'match-mania' in path else 'default'
    return f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>{escape(title)} | Broadway Pixels Support</title><meta name="description" content="{escape(description)}">{robots}<link rel="canonical" href="{canonical}{path}"><meta property="og:type" content="website"><meta property="og:site_name" content="Broadway Pixels Support"><meta property="og:url" content="{canonical}{path}"><meta property="og:title" content="{escape(title)} | Broadway Pixels Support"><meta property="og:description" content="{escape(description)}"><meta property="og:image" content="https://broadwaypixels.com/assets/share-{share}.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><link rel="stylesheet" href="/assets/support.css"><script src="/assets/search.js" defer></script></head><body><a class="skip" href="#main">Skip to content</a><header class="mast"><div class="wrap mast-row"><a class="studio" href="https://broadwaypixels.com/" aria-label="Broadway Pixels home"><img src="/assets/brand.webp" width="106" height="59" alt="Broadway Pixels"><span>Support</span></a><nav aria-label="Main navigation"><a href="{ACCOUNT_PORTAL}">My Account</a></nav></div></header>{body}<footer><div class="wrap foot"><span>© {date.today().year} Broadway Pixels</span><a href="https://broadwaypixels.com/privacy">Privacy</a><a href="https://broadwaypixels.com/terms">Terms</a><a href="/contact">Contact</a></div></footer></body></html>'''


def search_form():
    return '''<form class="search-form" action="/" method="get" role="search"><label for="help-query" class="sr">Search the help center</label><input id="help-query" name="q" type="search" autocomplete="off" placeholder="Search guides and topics"><button>Search</button></form>'''


published = json.loads((root / 'source/published-products.json').read_text())
shortcuts = [
    ('Reset Password', PASSWORD_RESET),
    ('Report an App Issue', '/contact?category=Apps&topic=Bug'),
    ('Music Inquiry', '/contact?category=Music&topic=Inquiry'),
]
copyfile(root.parent / 'assets/support-waterfront-clouds.jpg', out / 'assets/support-waterfront-clouds.jpg')
app_guides = [
    ('Steady','Quickstart','Log water in your diary and set up reminders.','/docs/steady-help','steady.webp'),
    ('Electric Buddy','Charging Guide','Compare charging speeds and fees.','/docs/electric-buddy-charging-guide','electric-buddy.svg'),
]
app_guides = [row for row in app_guides if row[0] in published]
search_data = []
links = ''.join(f'<a href="{escape(url, quote=True)}">{label}</a>' for label,url in shortcuts)
app_rows=''.join(f'<a class="resource" href="{url}"><img src="/assets/{image}" width="46" height="46" loading="lazy" alt=""><span><small>{product}</small><strong>{name}</strong><span class="summary">{desc}</span></span></a>' for product,name,desc,url,image in app_guides)
main=f'''<main id="main"><section class="lead"><div class="wrap"><h1>How Can We Help?</h1><p>Get help with themes, apps, and music.</p>{search_form()}<div class="shortcuts"><strong>Quick Links</strong>{links}</div></div></section><section class="results wrap" id="results" aria-labelledby="results-heading" hidden><div class="results-top"><h2 id="results-heading">Search Results</h2><button type="button" id="clear-query">Clear Search</button></div><p id="result-status" role="status"></p><a id="search-support" href="/contact" hidden>Contact Us</a><ul id="result-list"></ul></section><div class="wrap library available-guides" id="library"><section id="apps"><div class="section-title"><h2>Apps</h2></div><div>{app_rows}</div></section></div></main>'''
(out/'index.html').write_text(shell('Help Center','/',main,'Search guides for themes, apps, and music.'))

from library import extend_library
extend_library(root, out, shell, contents, inline, search_data, slug, published, preview_brightline)
