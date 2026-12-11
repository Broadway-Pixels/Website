"""Build a local help index from the same page, heading and FAQ records as the site."""
import json
import re
from collections import Counter
from html import unescape
from pathlib import Path
from urllib.parse import urlsplit
from account_help import ACCOUNT_PORTAL, PASSWORD_RESET
from faq import FAQ_PATH

ALIASES = {
    '/get-support': '/contact', '/support': '/contact',
}


def local_url(value):
    value = (value or '').strip()
    if not value.startswith('/') or value.startswith('//') or '\\' in value:
        return ''
    parts = urlsplit(value)
    path = parts.path.removesuffix('.html').rstrip('/') or '/'
    if any(piece in ('.', '..') for piece in path.split('/')):
        return ''
    path = ALIASES.get(path, path)
    return path + ('#' + parts.fragment if parts.fragment else '')


def plain(value):
    value = re.sub(r'\[([^\]]+)\]\([^)]+\)', r'\1', value or '')
    value = re.sub(r'<[^>]+>|\*\*|`', ' ', value)
    return ' '.join(unescape(value).split())


def finalize_search(out, index, items, categories):
    """Write one entry per local destination, preserving product and category context."""
    records = {}

    def put(url, title, kind, group, text='', product='', category='', topics=()):
        if url not in ('https://broadwaypixels.com/terms', ACCOUNT_PORTAL, PASSWORD_RESET, ACCOUNT_PORTAL + '#tickets'):
            url = local_url(url)
        if not url:
            return
        record = records.setdefault(url, {
            'url': url, 'title': plain(title), 'kind': kind, 'group': group,
            'product': product, 'category': category, 'topics': [], 'text': '',
        })
        for topic in topics:
            term = plain(topic)
            if term and term not in record['topics']:
                record['topics'].append(term)
        extra = plain(text)
        if extra and extra not in record['text']:
            record['text'] = ' '.join(filter(None, (record['text'], extra)))

    page_context = {}
    product_counts = Counter((item['category'], item['product']) for item in items if local_url(item['url']))
    for name, path in categories.items():
        members = list(dict.fromkeys(item['product'] for item in items if item['category'] == name))
        put('/' + path.strip('/'), name, 'directory', 'Help Center', category=name, text=' '.join(members))
    put('https://broadwaypixels.com/terms', 'Terms of Use', 'support-guide', 'Broadway Pixels', text='website account support music products terms')
    put('/contact', 'Contact Us', 'support', 'Help Center', topics=['contact', 'contact support', 'support request', 'email'])

    put(ACCOUNT_PORTAL, 'Account Portal', 'support-guide', 'Account', topics=(
        'account', 'profile', 'password', 'sign in', 'login', 'cannot log in', 'cannot sign in', 'locked out'))
    put(ACCOUNT_PORTAL + '#tickets', 'My Tickets', 'support-guide', 'My Account',
        topics=('my tickets', 'support tickets', 'reply to a ticket', 'close a ticket', 'ticket status'))
    put(PASSWORD_RESET, 'Reset Password', 'support-guide', 'Account Portal',
        topics=('forgot password', 'forgotten password', 'password reset', 'recover password'))
    put('/contact#account-deletion', 'Account Deletion', 'support-guide', 'Contact Us',
        topics=('delete account', 'delete my account', 'remove account', 'account deletion'))

    for item in items:
        url = local_url(item['url'])
        if not url:
            continue
        product = item['product']
        category = item['category']
        page_context[url] = (product, category, item['title'])
        # Heading records cover their own paragraphs. Keep introductory prose on the page result.
        introduction = re.split(r'^#{2,6}\s+', item.get('body', ''), maxsplit=1, flags=re.M)[0]
        introduction = re.sub(r'^#\s+[^\n]+', '', introduction, flags=re.M)
        put(url, item['title'], 'guide', product, item.get('summary', '') + ' ' + introduction,
            product, category, item.get('topics', ()))
        # A multi-guide product has its own anchored directory section.
        if product != category and product_counts[(category, product)] > 1:
            anchor = re.sub(r'[^a-z0-9]+', '-', product.casefold()).strip('-')
            put('/' + categories[category].strip('/') + '#' + anchor, product,
                'product', category, product=product, category=category)

    for entry in index:
        url = local_url(entry['url'])
        if not url:
            continue
        path, _, fragment = url.partition('#')
        if path == FAQ_PATH and fragment:
            put(url, entry['title'], 'answer', entry['group'], entry.get('text', ''),
                category=entry['category'], topics=entry.get('topics', ()))
        elif path == '/themes' and fragment:
            put(url, entry['title'], 'heading', 'Themes', entry['text'], category='Themes')
        elif path in page_context:
            product, category, page_title = page_context[path]
            if fragment:
                put(url, entry['title'], 'heading', product + ' · ' + page_title, entry.get('text', ''), product, category)
            else:
                put(url, entry['title'], 'guide', product, entry.get('text', ''), product, category)
        elif url in records:
            put(url, entry['title'], records[url]['kind'], records[url]['group'], entry.get('text', ''))

    output = Path(out) / 'assets' / 'search-index.json'
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(list(records.values()), ensure_ascii=False, separators=(',', ':')) + '\n')
