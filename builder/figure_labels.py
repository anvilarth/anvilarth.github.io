import base64
import html
import json
import re

from .paths import DIST, ROOT


def localize_figures(source, slug, lang):
    path = ROOT / 'posts' / slug / 'figure-labels.json'
    if lang != 'en' or not path.is_file():
        return source

    labels = {}
    for pattern, spec in json.loads(path.read_text()).items():
        options = re.fullmatch(r'(.*)\{([a-z,-]+)\}', pattern)
        names = [options[1] + suffix for suffix in options[2].split(',')] if options else [pattern]
        for name in names:
            target = labels.setdefault(name, {'labels': []})
            if isinstance(spec, dict):
                target.update({key: spec[key] for key in ('background', 'size') if key in spec})
                target['labels'].extend(spec['labels'])
            else:
                target['labels'].extend(spec)

    folder = DIST / 'assets' / slug / 'types'
    for name, spec in labels.items():
        original = folder / f'{name}.webp'
        encoded = base64.b64encode(original.read_bytes()).decode('ascii')
        artwork = f'<image width="240" height="160" preserveAspectRatio="none" href="data:image/webp;base64,{encoded}"/>'
        layers = [artwork]
        background = spec.get('background')
        if background:
            alternate = base64.b64encode((folder / f'{background}.webp').read_bytes()).decode('ascii')
        for i, (x, y, width, height, fill, color, size, label) in enumerate(spec['labels']):
            rect = f'<rect x="{x}" y="{y}" width="{width}" height="{height}"'
            if fill:
                layers.append(f'{rect} rx="2" fill="{fill}"/>')
                outline = ''
            else:
                layers.append(f'<clipPath id="label-{i}">{rect}/></clipPath>')
                layers.append(f'<image clip-path="url(#label-{i})" width="240" height="160" preserveAspectRatio="none" href="data:image/webp;base64,{alternate}"/>')
                outline = ' stroke="#171412" stroke-width="2" paint-order="stroke"'
            layers.append(f'<text x="{x + width / 2}" y="{y + height / 2}" dominant-baseline="central" '
                          f'text-anchor="middle" fill="{color}" font-size="{size}"{outline}>{html.escape(label)}</text>')
        filename = f'{name}.en.svg'
        width, height = spec.get('size', (640, 427))
        svg = (f'<svg width="{width}" height="{height}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160" preserveAspectRatio="none" '
               'font-family="Arial, sans-serif" font-weight="600">\n' + '\n'.join(layers) + '\n</svg>\n')
        (folder / filename).write_text(svg)
        url = f'/assets/{slug}/types/{original.name}'
        if url not in source:
            raise ValueError(f'Localized figure without a reference: {url}')
        source = source.replace(url, f'/assets/{slug}/types/{filename}')
    return source
