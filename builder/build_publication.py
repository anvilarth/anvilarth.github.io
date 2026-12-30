"""Finish the pages in dist/: shared template, analytics, static language pages and the homepage feed.

Runs on the copies in dist/, before the sitemap is generated.
Blog cards supply the homepage feed copy; article JSON-LD supplies publication dates.
"""
import html
import json
import re
from datetime import datetime

from .bake_en import Finder, bake, load_T
from .figure_labels import localize_figures
from .longread_enhance import enhance
from .longread_template import apply_template, apply_tool_footer
from .paths import BASE, DIST, ROOT, TEMPLATE

LOCALES = json.loads((ROOT / 'builder/locales.json').read_text())
ANALYTICS = '<script data-goatcounter="https://anvilarth.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script>'


def analytics(source):
    # Autoresearch already loads GoatCounter dynamically; keep exactly one loader.
    loaders = re.findall(r'<script\b[^>]*>.*?</script>', source, re.S)
    count = sum('gc.zgo.at/count.js' in script for script in loaders)
    if count > 1:
        raise ValueError('Duplicate GoatCounter loaders')
    if not count:
        source = source.replace('</body>', ANALYTICS + '\n</body>')
    return source


def language_runtime(source):
    """Normalize old article builders as well as already normalized pages."""
    old = "  if (lang === 'en') { if (location.hash === '#ru') history.replaceState(null, '', location.pathname); }\n  else { if (location.hash !== '#ru') history.replaceState(null, '', '#ru'); }"
    source = source.replace(old, '')
    source = source.replace("if (location.hash === '#ru') setLang('ru'); else setLang('en');", 'setLang(document.documentElement.lang);')
    if '    if (updateURL) {' in source:
        start = source.index('    if (updateURL) {')
        end = source.index("  document.getElementById('theme-btn').addEventListener", start)
        source = source[:start] + '  };\n  setLang(root.lang, false);\n' + source[end:]
    source = source.replace("var LANG='en';", 'var LANG=document.documentElement.lang;')
    source = source.replace("button.setAttribute('aria-pressed', String(value === lang));", "button.setAttribute('aria-current', value === lang ? 'page' : 'false');")
    source = re.sub(r"^  document.title = lang === 'ru' \?.* : DOC_TITLE;\n", '', source, flags=re.M)
    if '<script src="language-links.js"></script>' not in source:
        source = source.replace('</head>', '<script src="language-links.js"></script>\n</head>')
    return source


class AttributeTranslations(Finder):
    def __init__(self, source, translations, lang):
        super().__init__(source)
        self.translations = translations
        self.lang = lang
        self.edits = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        original = self.get_starttag_text()
        changed = original
        for attr in ('alt', 'aria-label', 'title', 'data-note', 'tex'):
            key = a.get('data-i18n-' + attr)
            if key:
                value = html.escape(self.translations[key][self.lang], quote=True)
                target = 'data-tex' if attr == 'tex' else attr
                pattern = r'(?<![\w-])' + target + r'="[^"]*"'
                changed, n = re.subn(pattern, lambda m: f'{target}="{value}"', changed)
                if n != 1:
                    raise ValueError(f'Missing translated attribute: {target}')
        if changed != original:
            self.edits.append((self.off(), self.off() + len(original), changed))
        super().handle_starttag(tag, attrs)


LANG_ICON = ('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
             '<path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/></svg>')


def site_nav(source, slug, lang):
    """Site header on longreads: Projects, Blog, one language link (a real link to the other page), theme."""
    nav = {'en': ('Projects', 'Blog'), 'ru': ('Проекты', 'Блог')}[lang]
    links = f'<a href="projects.html">{nav[0]}</a><a href="blog.html" aria-current="page">{nav[1]}</a>'
    source, n = re.subn(r'(<div class="nav-links">).*?(?=<div class="lang-switch">)', lambda m: m[1] + links, source, count=1, flags=re.S)
    if n != 1:
        raise ValueError(f'{slug}: expected nav links before the language switch')
    source = source.replace('<div class="lang-switch">', '<div class="lang-switch" hidden>', 1)
    other, suffix, label = ('en', '.html', 'Read in English') if lang == 'ru' else ('ru', '.ru.html', 'Читать на русском')
    toggle = (f'<a class="lang-toggle" id="lang-toggle" data-language="{other}" hreflang="{other}" lang="{other}" '
              f'href="{slug}{suffix}" aria-label="{label}" title="{label}">{LANG_ICON}</a>')
    source, n = re.subn(r'<button class="theme-btn"', lambda m: toggle + m[0], source, count=1)
    if n != 1:
        raise ValueError(f'{slug}: expected a theme button')
    script = '<script data-template="lang-toggle">' + (TEMPLATE / 'lang-toggle.js').read_text() + '</script>\n'
    return source.replace('</body>', script + '</body>', 1)


def localized(source, slug, lang):
    source, _ = bake(source, lang)
    parser = AttributeTranslations(source, load_T(source), lang)
    parser.feed(source)
    for start, end, replacement in reversed(parser.edits):
        source = source[:start] + replacement + source[end:]
    source = re.sub(r'<html lang="[^"]+">', f'<html lang="{lang}">', source, count=1)
    url = BASE + slug + ('.ru.html' if lang == 'ru' else '.html')
    source = re.sub(r'<link rel="alternate" hreflang="[^"]+" href="[^"]+">\n?', '', source)
    links = ''.join(f'<link rel="alternate" hreflang="{code}" href="{BASE}{slug}{suffix}">\n'
                    for code, suffix in [('en', '.html'), ('ru', '.ru.html'), ('x-default', '.html')])
    source = re.sub(r'<link rel="canonical" href="[^"]+">', f'<link rel="canonical" href="{url}">\n' + links.rstrip(), source)
    source = re.sub(r'(<meta property="og:url" content=")[^"]+', lambda m: m[1] + url, source)
    source = re.sub(r'(<meta property="og:locale" content=")[^"]+', lambda m: m[1] + ('ru_RU' if lang == 'ru' else 'en_US'), source)
    # A Russian social card, when one is rendered (og-<slug>.ru.jpg), replaces the English one on the .ru page.
    if lang == 'ru' and (ROOT / f'static/img/og/og-{slug}.ru.jpg').exists():
        source = re.sub(rf'(/img/og/og-{re.escape(slug)})\.jpg', r'\1.ru.jpg', source)
    switch = '<div class="lang-switch">' + ''.join(
        f'<a class="lang-btn{" active" if code == lang else ""}" id="btn-{code}" data-language="{code}" '
        f'hreflang="{code}" lang="{code}" href="{slug}{suffix}"' + (' aria-current="page"' if code == lang else '') + f'>{code.upper()}</a>'
        for code, suffix in [('ru', '.ru.html'), ('en', '.html')]) + '</div>'
    source, n = re.subn(r'<div class="lang-switch">.*?</div>', lambda m: switch, source, flags=re.S)
    if n != 1:
        raise ValueError(f'{slug}: expected one language switch')
    source = site_nav(source, slug, lang)
    if lang == 'ru':
        source = source.replace('literata-latin.woff2" as="font"', 'literata-cyrillic.woff2" as="font"') if slug == 'dedup' else source
        source = re.sub(r'<meta name="citation_[^>]+>\n', '', source)
        meta = LOCALES[slug]
        if 'heading' in meta:
            source = re.sub(r'<h1>.*?</h1>', lambda m: '<h1>' + html.escape(meta['heading']) + '</h1>', source, count=1)
        source = re.sub(r'<title>.*?</title>', lambda m: '<title>' + html.escape(meta['title']) + '</title>', source, count=1)
        for key in ('description', 'og:description', 'twitter:description', 'og:title', 'twitter:title'):
            value = meta['title' if key.endswith('title') else 'description']
            pattern = r'(<meta (?:name|property)="' + key + r'" content=")[^"]*'
            source = re.sub(pattern, lambda m: m[1] + html.escape(value, quote=True), source)
        def schema(match):
            obj = json.loads(match[1])
            if obj.get('@type') == 'BlogPosting':
                obj.update(headline=meta['title'], description=meta['description'], inLanguage='ru', mainEntityOfPage=url)
            return '<script type="application/ld+json">' + json.dumps(obj, ensure_ascii=False) + '</script>'
        source = re.sub(r'<script type="application/ld\+json">(.*?)</script>', schema, source, flags=re.S)
        source = source.replace('aria-label="Toggle theme"', 'aria-label="Переключить тему"').replace('title="Toggle theme"', 'title="Переключить тему"')
    return source


def latest_feed(blog, pages, count=3):
    cards = re.findall(r'<a href="(/[^"]+\.html)" class="post-item">(.*?)</a>', blog, re.S)
    candidates = []
    for href, card in cards:
        source = pages.get(href.lstrip('/'))
        if source is None:
            raise ValueError(f'Blog card points to an unregistered page: {href}')
        schemas = [json.loads(x) for x in re.findall(r'<script type="application/ld\+json">(.*?)</script>', source, re.S)]
        articles = [s for s in schemas if s.get('@type') == 'BlogPosting']
        if not articles:
            continue  # Interactive tools are not dated article publications.
        date = datetime.fromisoformat(articles[0]['datePublished']).date()
        def field(cls):
            match = re.search(r'<[^>]+class="' + cls + r'"[^>]*>(.*?)</[^>]+>', card, re.S)
            if not match:
                raise ValueError(f'{href}: missing {cls}')
            return match[1]
        candidates.append((date, href, field('post-date'), field('post-title'), field('post-desc')))
    if not candidates:
        raise ValueError('No published articles found for the homepage feed')
    items = []
    for _, href, date_label, title, description in sorted(candidates, reverse=True)[:count]:
        meta = re.sub(r'\s*·\s*RU/EN\s*$', '', date_label.strip())
        items.append(f'<a class="feed-item" href="{href}"><span class="feed-meta">{meta}</span>'
                     f'<span class="feed-title">{title}</span><span class="feed-kind">{description}</span></a>')
    return '<div class="feed-posts">\n    ' + '\n    '.join(items) + '\n    </div>'


def build():
    from .gen_sitemap import BASE_PAGES
    pages = {name: (DIST / name).read_text() for name, _, _ in BASE_PAGES}
    for slug in LOCALES:
        name = slug + '.html'
        source = analytics(apply_template(language_runtime(pages[name]), slug))
        for lang, target in (('en', name), ('ru', slug + '.ru.html')):
            pages[target] = enhance(localize_figures(localized(source, slug, lang), slug, lang), lang)
    tool = 'realtime-video-calculator.html'
    pages[tool] = apply_tool_footer(pages[tool])
    pages = {name: analytics(source) for name, source in pages.items()}
    # The homepage lives at "/"; a link to "index.html" makes search engines
    # crawl a duplicate URL. Articles synced from tg_channel still carry it.
    pages = {name: source.replace('href="index.html"', 'href="/"') for name, source in pages.items()}
    block = latest_feed(pages["blog.html"], pages, count=2)  # two newest posts; the talk follows in pages/index.html
    pages['index.html'], count = re.subn(r'<div class="feed-posts">.*?</div>', lambda m: block, pages['index.html'], flags=re.S)
    if count != 1:
        raise ValueError('Expected exactly one feed-posts block on the homepage')
    return pages


def write():
    for name, content in build().items():
        (DIST / name).write_text(content)
