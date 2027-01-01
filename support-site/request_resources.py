"""Resolve curated support suggestions against the titles and URLs in the help library."""

START = 'Getting Started'
SETUP = 'Setup'
TROUBLE = 'Bug'
ACCOUNT = 'Billing'
OTHER = 'Other'
REASONS = (START, SETUP, TROUBLE, ACCOUNT, OTHER)

CREATIVE_TOPICS = {
    'Music': {
        'Copyright': None,
        'Inquiry': 'label-inquiries',
        'Collaboration': 'label-inquiries',
    },
}


def reasons_for(name):
    if name == 'Apps':
        return (START, SETUP, TROUBLE, ACCOUNT, 'Account Deletion', OTHER)
    return tuple(CREATIVE_TOPICS[name]) if name in CREATIVE_TOPICS else REASONS

# Each identifier is the library resource slug, optionally followed by a heading ID.
# Unmatched topics use the product's support page, project overview or directory.
PICKS = {
    'Keybay': {
        'default': 'keybay', START: 'keybay#first-setup',
        SETUP: 'keybay#connect-your-catalog', TROUBLE: 'keybay#frequently-asked-questions',
    },
    'Electric Buddy': {
        'default': 'electric-buddy-support', START: 'electric-buddy-charging-guide',
    },
    'Steady': {
        'default': 'steady-help', START: 'steady-help',
        SETUP: 'steady-help#how-do-i-connect-apple-health',
        ACCOUNT: 'steady-help#how-do-i-manage-or-cancel-steady-pro',
    },
    'Fleeterbase': {
        'default': 'fleeterbase-help', ACCOUNT: 'fleeterbase-help#plans-and-billing',
    },
}


def build_request_resources(items, search_entries, categories, slug):
    articles = {entry['slug']: entry for entry in items}
    headings = {entry['url']: entry['title'] for entry in search_entries if '#' in entry['url']}
    products = {}
    for item in items:
        name = item['product']
        if name in products:
            continue
        # A category's product heading also serves as its documentation directory.
        directory = '/' + categories[item['category']]
        default = {'url': directory if name == item['category'] else directory + '#' + slug(name), 'title': name}
        if sum(entry['product'] == name for entry in items) == 1:
            default = {'url': item['url'], 'title': item['title']}
        links = {'default': default}
        for reason, reference in CREATIVE_TOPICS.get(name, PICKS.get(name, {})).items():
            if reference is None:
                links[reason] = None
                continue
            key, _, anchor = reference.partition('#')
            entry = articles[key]
            if entry['product'] != name or reason not in (*reasons_for(name), 'default'):
                raise ValueError(f'Invalid suggested resource for {name} and {reason}: {reference}')
            url = entry['url']
            title = entry['title']
            if anchor:
                url = url + '#' + anchor
                title = headings[url]
            links[reason] = {'url': url, 'title': title}
        products[name] = links
    return products
