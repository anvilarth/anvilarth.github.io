"""Apply the shared longread presentation without rewriting article content.

Used by build_publication.py and by the article builders in tg_channel.
"""
import html
import json
import re
from datetime import date

from .paths import TEMPLATE
START = '<!-- shared-longread-template -->'
END = '<!-- /shared-longread-template -->'

def footer():
    return (TEMPLATE / 'footer.html').read_text().strip()


CYRILLIC = str.maketrans({
    'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ё': 'e',
    'ж': 'zh', 'з': 'z', 'и': 'i', 'й': 'y', 'к': 'k', 'л': 'l', 'м': 'm',
    'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u',
    'ф': 'f', 'х': 'kh', 'ц': 'ts', 'ч': 'ch', 'ш': 'sh', 'щ': 'shch',
    'ъ': '', 'ы': 'y', 'ь': '', 'э': 'e', 'ю': 'yu', 'я': 'ya',
})


def ascii_key(text):
    return re.sub(r'[^a-z0-9]+', '', text.lower().translate(CYRILLIC))


def citation(page, slug):
    schemas = [json.loads(x) for x in re.findall(r'<script type="application/ld\+json">(.*?)</script>', page, re.S)]
    post = next((s for s in schemas if s.get('@type') == 'BlogPosting'), None)
    if not post:
        return '', ''
    title = html.unescape(re.search(r'<meta property="og:title" content="([^"]+)"', page)[1])
    url = re.search(r'<link rel="canonical" href="([^"]+)"', page)[1]
    lang = post.get('inLanguage')
    if not isinstance(lang, str):
        lang = re.search(r'<html[^>]+lang="([^"]+)"', page)[1]
    day = date.fromisoformat((post.get('datePublished') or post['dateModified'])[:10])
    author = post['author']['name']
    first, last = author.rsplit(' ', 1)
    tags = {'citation_title': title, 'citation_author': author, 'citation_publication_date': day.strftime('%Y/%m/%d'),
            'citation_language': lang, 'citation_public_url': url, 'citation_fulltext_html_url': url}
    if not post.get('datePublished'):
        del tags['citation_publication_date']
    meta = ''.join(f'<meta name="{name}" content="{html.escape(value)}">\n' for name, value in tags.items())
    english_title = re.search(r'<meta name="citation-english-title" content="([^"]+)">', page)
    if english_title:
        title = html.unescape(english_title[1])
        english_author = re.search(r'<meta name="citation-english-author" content="([^"]+)">', page)
        if english_author:
            first, last = html.unescape(english_author[1]).rsplit(' ', 1)
    key = f'{ascii_key(last)}{day.year}{ascii_key(slug)}'
    bibtex = (f'@misc{{{key},\n  author = {{{last}, {first}}},\n  title  = {{{{{title}}}}},\n  year   = {{{day.year}}},\n'
              f'  month  = {day.strftime("%b").lower()},\n  url    = {{{url}}},\n  note   = {{Blog post}}\n}}')
    end = '' if title.endswith(('?', '!', '.')) else '.'
    plain = f'{last}, {first[0]}. ({day.year}, {day.strftime("%B")} {day.day}). {title}{end} {url}'
    compact = bool(re.search(r'<meta\s+name="citation-style"\s+content="compact"\s*/?>', page))
    block = (TEMPLATE / ('cite-compact.html' if compact else 'cite.html')).read_text().strip()
    if '<meta name="citation-style" content="bibtex-before-sources">' in page:
        block = re.sub(r'<p class="cite-plain"[^>]*>.*?</p>\n?', '', block)
    if lang == 'ru' and not english_title:
        plain = f'{last} {first[0]}. {title} {day:%d.%m.%Y}. {url}'
        block = block.replace('lang="en"', 'lang="ru"')
        block = block.replace('aria-label="Cite this post"', 'aria-label="Цитировать"')
        block = block.replace('title="Copy BibTeX"', 'title="Скопировать BibTeX"')
        bibtex = bibtex.replace('{Blog post}', '{Статья в блоге}')
    return meta, block.replace('{{plain}}', html.escape(plain)).replace('{{bibtex}}', html.escape(bibtex))


def apply_template(page, slug):
    marker_re = re.compile(re.escape(START) + r'.*?' + re.escape(END) + r'\n?', flags=re.S)
    # All pages receive the exact same styles; embedding also works on file://.
    css = (TEMPLATE / 'style.css').read_text() + (TEMPLATE / 'footer.css').read_text() + '\n' + (TEMPLATE / 'post-toc.css').read_text()
    page = re.sub(r'<script\b[^>]*src=[\"\']/post-toc.js[\"\'][^>]*></script>', '', page)
    page = re.sub(r'<link\b[^>]*href=[\"\']/post-toc.css[\"\'][^>]*>\n?', '', page)
    toc = (TEMPLATE / 'post-toc.js').read_text()
    page = re.sub(r'<section class="post-cite[^"]*".*?</section>\s*', '', page, flags=re.S)
    meta, cite = citation(page, slug)
    block = START + '\n' + meta + '<style data-template="longread">' + css + '</style>\n<script data-template="toc">' + toc + '</script>\n' + END + '\n'
    if marker_re.search(page):
        page = marker_re.sub(lambda _: block, page, count=1)
    else:
        assert '</head>' in page
        page = page.replace('</head>', block + '</head>', 1)
    page = re.sub(r'<p\b[^>]*class="md-link"[^>]*>.*?</p>\s*', '', page, flags=re.S)
    source = re.search(r'<section\b[^>]*class="src"[^>]*>.*?</section>', page, flags=re.S)
    if not source:
        raise ValueError(f'{slug}: missing sources section')
    above = 'post-cite-compact' in cite or '<meta name="citation-style" content="bibtex-before-sources">' in page
    before, after = (cite + '\n\n', '') if above else ('', cite + '\n' if cite else '')
    page = page[:source.start()] + before + source[0] + '\n' + after + footer() + '\n' + page[source.end():].lstrip('\n')
    return page

def apply_tool_footer(page):
    page = re.sub(r'<!-- shared-agent-footer -->.*?<!-- /shared-agent-footer -->\n?', '', page, flags=re.S)
    page = re.sub(r'<p\b[^>]*class="md-link"[^>]*>.*?</p>\s*', '', page, flags=re.S)
    css = (TEMPLATE / 'footer.css').read_text()
    page = page.replace('</head>', '<!-- shared-agent-footer --><style>' + css + '</style><!-- /shared-agent-footer -->\n</head>', 1)
    return page.replace('</main>', footer() + '\n</main>', 1)


