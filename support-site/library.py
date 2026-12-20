from html import escape
from pathlib import Path
from urllib.parse import quote
from faq import FAQ_DESCRIPTION, FAQ_PATH, build_faq
from account_help import DELETION_FORM, build_account_help
from search_index import finalize_search
from request_resources import reasons_for, build_request_resources
import json
import re

CATEGORIES = {'Themes': 'themes', 'Apps': 'apps', 'Music': FAQ_PATH.lstrip('/')}
DESCRIPTIONS = {
    'Themes': 'Set up and customize your storefront.',
    'Apps': 'Set up your account or follow a gameplay walkthrough.',
    'Music': FAQ_DESCRIPTION,
}
SUPPORT_CATEGORIES = {'Themes': ('Themes',), 'Apps': ('Apps',), 'Music': ()}


def extend_library(root, out, shell, contents, inline, index, slug, published, preview_brightline):
    docs=out/'docs';docs.mkdir(exist_ok=True)
    home=out/'index.html'
    home_html=home.read_text()
    resources_file=root/'source/resources.json'
    supplied=json.loads(resources_file.read_text()) if resources_file.exists() else []
    if isinstance(supplied,dict): supplied=supplied['resources']
    brightline_guide = {
        'slug': 'brightline', 'title': 'Brightline', 'category': 'Themes', 'product': 'Brightline',
        'theme_version': '1.0.0', 'summary': 'Install the theme, add your logo, and show condition grades and technical specifications on your products.',
        'topics': ['Brightline', 'electronics', 'theme setup', 'logo', 'refurbished', 'specifications'],
        'body': (root / 'source/brightline/guide.md').read_text(),
    }
    supplied.append(brightline_guide)
    supplied.append({
        'slug': 'keybay', 'title': 'Keybay Documentation', 'category': 'Themes', 'product': 'Keybay',
        'theme_version': '1.0.1', 'summary': 'Connect aquarium collections, feature products and set up family activities.',
        'topics': ['Keybay', 'fish', 'aquarium', 'tank', 'theme setup', 'quiz'],
        'body': (root / 'source/keybay.md').read_text(),
    })
    all_items = []
    for entry in supplied:
        if not re.fullmatch(r'[a-z0-9-]+', entry['slug']):
            raise ValueError('Invalid resource slug')
        if entry['category'] == 'Media':
            (docs / (entry['slug'] + '.html')).unlink(missing_ok=True)
            continue
        if entry['category'] not in CATEGORIES:
            raise ValueError('Unknown resource category: ' + entry['category'])
        body=entry.get('body','').strip()
        is_public = entry['category'] == 'Music' or entry['product'] in published
        is_brightline = entry is brightline_guide
        if not is_public and not is_brightline:
            continue
        kind = 'Product Guide'
        if '/projects#' in entry.get('source_url',''):
            kind = 'Project Overview'
        if not body:
            raise ValueError('Missing help-center article: ' + entry['slug'])
        entry={**entry,'kind':kind}
        url='/docs/'+entry['slug']; fragment,headings,found=contents(body,url,entry['product'])
        toc=''.join(f'<li><a href="#{anchor}">{escape(title)}</a></li>' for level,title,anchor in headings if level==2)
        source=entry.get('source_url','')
        source_label=escape(entry.get('source_label', 'Official website ↗'))
        source_link=f'<p class="source-link"><a href="{escape(source,quote=True)}">{source_label}</a></p>' if source and source.startswith('https://') else ''
        side=f'<aside><details class="toc"><summary>On This Page</summary><ol>{toc}</ol></details></aside>' if toc else ''
        subtitle = 'Theme Version ' + escape(entry['theme_version']) if entry.get('theme_version') else escape(entry['product'])
        support_query = 'category=Themes' if not is_public else 'product=' + quote(entry['product'])
        support_link = f'<p><a href="/contact?{support_query}">Get Product Support</a></p>' if entry.get('show_support_link', True) else ''
        content=f'''<main id="main"><div class="wrap guide"><nav aria-label="Breadcrumb" class="breadcrumbs"><a href="/">Help Center</a> / <a href="/{CATEGORIES[entry['category']]}">{escape(entry['category'])}</a></nav><header class="guide-head"><div><h1>{escape(entry['title'])}</h1><p>{subtitle}</p></div></header><div class="reading {'single' if not toc else ''}">{side}<article><p>{escape(entry['summary'])}</p>{fragment}{source_link}{support_link}</article></div></div></main>'''
        listed = is_public or (is_brightline and preview_brightline)
        (docs / (entry['slug'] + '.html')).write_text(shell(entry['title'], url, content, entry['summary'], noindex=not is_public))
        if not listed:
            continue
        index.extend(found)
        entry={**entry,'url':url};all_items.append(entry)
        index.append({'title':entry['title'],'url':url,'group':entry['product'],'text':entry['summary']+' '+' '.join(entry.get('topics',[]))+' '+entry['category']+' '+(body if body and not headings else '')})
    def row(entry):
        label = 'Theme Version ' + entry['theme_version'] if entry.get('theme_version') else ''
        version_line = f'<small>{escape(label)}</small>' if label else ''
        external=entry['url'].startswith('https://'); arrow='↗' if external else '→'
        return f'''<a class="directory-row" href="{escape(entry['url'],quote=True)}"><span>{version_line}<strong>{escape(entry['title'])}</strong><span>{escape(entry['summary'])}</span></span><b aria-hidden="true">{arrow}</b></a>'''
    category_tiles=[]
    for name,path in CATEGORIES.items():
        group=[item for item in all_items if item['category']==name]
        description=DESCRIPTIONS[name]
        if group or name in ('Themes', 'Music'):
            category_tiles.append(f'<a class="section-link" href="/{path}"><strong>{name}</strong><span>{description}</span></a>')
        if name == 'Music':
            build_faq(out, shell, index, inline)
            continue
        rows=''
        for product in dict.fromkeys(e['product'] for e in group):
            product_entries = [entry for entry in group if entry['product'] == product]
            product_rows = ''.join(row(entry) for entry in product_entries)
            if product == name or (len(product_entries) == 1 and product_entries[0]['title'] == product):
                rows += product_rows
            else:
                rows += f'<section class="product-guides" id="{slug(product)}"><h2>{escape(product)}</h2>{product_rows}</section>'
        if name == 'Themes':
            guide, _, sections = contents((root / 'source/theme-basics.md').read_text(), '/themes', name)
            index.extend(sections)
            rows += f'<div class="reading single"><article>{guide}</article></div>'
        elif not group:
            rows = '<p>No guides are available yet.</p>'
        body=f'<main id="main"><div class="wrap guide"><nav class="breadcrumbs" aria-label="Breadcrumb"><a href="/">Help Center</a> /</nav><header class="guide-head"><div><h1>{name}</h1><p>{description}</p></div></header><div class="directory">{rows}</div></div></main>'
        (out/(path+'.html')).write_text(shell(name,'/'+path,body,description))
    build_account_help(out, shell, index)
    (docs / 'music.html').unlink(missing_ok=True)  # Previous music bookmarks redirect to /faq.
    block='<section class="wrap categories" aria-labelledby="browse-head"><h2 id="browse-head">Browse by Category</h2><div class="category-tiles">'+''.join(category_tiles)+'</div></section>'
    home_html=home_html.replace('<div class="wrap library available-guides" id="library">',block.replace('class="wrap categories"','class="wrap categories" id="library"')+'<div class="wrap library available-guides">')
    home_html=home_html.replace('</main>','<section class="wrap help-strip"><div><h2>Need a Hand?</h2><p>Choose a category and tell us what you need help with.</p></div><a href="/contact">Contact Us</a></section></main>');home.write_text(home_html)
    picker = {}
    for category, source_categories in SUPPORT_CATEGORIES.items():
        products = sorted({item['product'] for item in all_items if item['category'] in source_categories and item['product'] in published}, key=str.casefold)
        picker[category] = {'products': products, 'reasons': reasons_for(category)}
    picker['Account Deletion'] = {'products': [], 'reasons': []}
    category_options = ''.join(f'<option>{escape(name)}</option>' for name in picker)
    product_options = ''.join(f'<option>{escape(name)}</option>' for name in picker['Apps']['products'])
    picker_json = json.dumps(picker, ensure_ascii=False).replace('<', r'\u003c')
    contact_content = (root / 'source/contact.html').read_text()
    contact_content = (contact_content.replace('{{categories}}', category_options)
                       .replace('{{products}}', product_options).replace('{{options}}', picker_json))
    notice = '<noscript>Email <a href="mailto:support@broadwaypixels.com">support@broadwaypixels.com</a> for help.</noscript>'
    contact_content = (contact_content.replace('{{submit_notice}}', notice)
                       .replace('{{submit_script}}', '<script type="module" src="/assets/submit.mjs"></script>'))
    (out / 'contact.html').write_text(shell('Contact Us', '/contact', contact_content,
                                           'Contact support about an app, a theme, music or your account.'))
    # Bookmarks to the former guide now open the form on the contact page.
    (docs / 'account-deletion.html').write_text(
        f'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Account Deletion</title>'
        f'<meta http-equiv="refresh" content="0;url={DELETION_FORM}"></head>'
        f'<body><a href="{DELETION_FORM}">Open Account Deletion</a></body></html>')
    (out/'assets/product-guides.json').write_text(json.dumps(build_request_resources(all_items, index, CATEGORIES, slug),ensure_ascii=False))
    index.append({'title':'Get Product Support','group':'Help Center','url':'/contact','text':'Contact form report problem request help email support product'})
    finalize_search(out, index, all_items, CATEGORIES)
    home_markup = home.read_text().replace('<h2>Apps</h2></div><div>', '<h2>Apps</h2><a href="/apps">All App Guides</a></div><div>')
    home.write_text(home_markup)
