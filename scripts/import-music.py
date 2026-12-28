"""Copy the scores the app shows into public/music, and list them in content/scores.json.

    pip install pymupdf
    python scripts/import-music.py <to-serve-as-cantor folder> <hymnal PDF>

Which cantor scores are used, and where, is set in content/liturgy-music.json.
The hymnal's music is cut from its pages, using the headings printed there.
"""
import json, re, shutil, sys
from pathlib import Path
import pymupdf

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'music'
CANTOR, HYMNAL = Path(sys.argv[1]), sys.argv[2]

# --- Smaller SVG: the same drawing with fewer decimals -----------------------------------

NUMBER = r'-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?'


def numbers(text, places):
    out, after_number = [], False
    for token in re.findall(r'[A-Za-z]|' + NUMBER, text):
        if token.isalpha():
            out.append(token)
            after_number = False
            continue
        s = f'{float(token):.{places}f}'
        s = s.rstrip('0').rstrip('.') if '.' in s else s
        s = re.sub(r'^(-?)0\.', r'\1.', s)
        s = '0' if s in ('-0', '', '-') else s
        out.append(' ' + s if after_number and s[0] != '-' else s)
        after_number = True
    return ''.join(out)


def slim(svg):
    svg = re.sub(r' data-text="[^"]*"', '', svg)
    svg = re.sub(r'(<path id="[^"]*" d=")([^"]*)', lambda m: m[1] + numbers(m[2], 4), svg)  # glyphs, 1 unit high
    svg = re.sub(r'(<path (?!id=)[^>]*\bd=")([^"]*)', lambda m: m[1] + numbers(m[2], 2), svg)
    svg = re.sub(r'matrix\(([^)]*)\)', lambda m: 'matrix(' + ','.join(numbers(n, 5) for n in m[1].split(',')) + ')', svg)
    return svg.replace(' xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"', '')


# --- To Serve As Cantor ------------------------------------------------------------------

scores = {}


def cantor():
    parts = json.loads((ROOT / 'content/liturgy-music.json').read_text('utf8'))['parts']
    blocks = {}
    for m in json.loads((CANTOR / 'music.json').read_text('utf8'))['music']:
        for p in m['parts']:
            for b in p['blocks']:
                for n, i in enumerate(b['images']):
                    blocks[Path(i['file']).stem] = (i, b, n)
    for part, melodies in parts.items():
        for n, melody in enumerate(melodies):
            # Kept for use offline: each part's first melody, and any chosen by the tone of the week.
            offline = n == 0 or 'tone' in melody
            for name in (f for files in melody['scores'].values() for f in files):
                image, block, nth = blocks[name]
                key = name if offline else 'more/' + name
                if name in scores and scores[name]['file'] == name:
                    continue
                entry = {'file': key, 'width': image['width_pt'], 'height': image['height_pt']}
                if nth == 0:
                    entry['words'] = ' '.join(block['words'].split())
                    if part == 'prokimenon' and block['captions']:
                        entry['captions'] = block['captions']
                scores[name] = entry
    for name, entry in scores.items():
        svg = (CANTOR / 'scores' / f'{name}.svg').read_text('utf8')
        (OUT / f"{entry['file']}.svg").write_text(slim(svg), 'utf8', newline='\n')


# --- The hymnal --------------------------------------------------------------------------

PAGES = {  # as numbered in the PDF
    'nativity-theotokos': (141, 144), 'cross': (145, 148), 'chrysostom': (149, 149), 'entrance-theotokos': (150, 152),
    'nicholas': (153, 153), 'st-ann-maternity': (154, 156), 'pre-nativity': (157, 157), 'nativity': (158, 162),
    'joseph': (164, 164), 'circumcision': (165, 168), 'pre-theophany': (169, 169), 'theophany': (170, 174),
    'gregory': (175, 175), 'presentation': (176, 180), 'annunciation': (181, 184), 'george': (185, 185),
    'jude': (186, 186), 'baptist': (187, 187), 'elias': (188, 188), 'st-ann': (189, 190),
    'transfiguration': (191, 195), 'dormition': (196, 198), 'publican': (199, 199), 'prodigal': (200, 200),
    'meatfare': (201, 201), 'cheesefare': (202, 203), 'lent-1': (204, 205), 'lent-2': (206, 206),
    'lent-4': (207, 207), 'lent-5': (208, 208), 'triumphant': (138, 138), 'lazarus': (209, 211), 'palm': (212, 215),
    'pascha': (227, 234), 'thomas': (235, 237), 'mid-pentecost': (238, 238), 'ascension': (239, 242),
    'pentecost': (243, 247), 'all-saints': (248, 248),
}
RESURRECTION = (3, 10, 17, 24, 31, 38, 45, 52)
HEADINGS = [('Troparion of St. Basil', 'basil'), ('Little Entrance', 'entrance'), ('Troparion', 'troparion'),
            ('Resurrectional Troparion', 'troparion'), ('Kondakion', 'kondakion'), ('Alternative Hirmos', 'hirmos2'),
            ('Hirmos', 'hirmos'), ('Kinonikon', 'kinonikon')]
OTHER = ('Trisagion', 'Exapostilarion', 'Procession', 'Hajme', 'Hypacoi', 'Prophecies', 'After', 'Cherubic')
UNTITLED = {'pre-nativity': 'kondakion', 'pre-theophany': 'kondakion', 'gregory': 'troparion', 'triumphant': 'kondakion'}
HEADING_FONT = '900C1E64460'


def is_word(use):
    """Lyrics are 9 to 11 points high; notes and signs are larger."""
    return 9 <= float(re.search(r'matrix\(([^,]*)', use)[1]) <= 11.2


def bounds(element):
    matrix = re.search(r'matrix\(([^)]*)\)', element)
    a, b, c, d, e, f = map(float, matrix[1].split(',')) if matrix else (1, 0, 0, 1, 0, 0)
    if element.startswith('<use'):
        return e, f - a * .7, e + a * .5, f, (e, f)
    x = y = 0
    points = []
    for command, args in re.findall(r'([MLHVCZ])([^A-Za-z]*)', re.search(r' d="([^"]*)', element)[1]):
        n = [float(v) for v in re.findall(NUMBER, args)]
        if command == 'H':
            pairs = [(v, y) for v in n]
        elif command == 'V':
            pairs = [(x, v) for v in n]
        else:
            pairs = list(zip(n[::2], n[1::2]))
        if pairs:
            x, y = pairs[-1]
            points += pairs
    xs = [a * px + c * py + e for px, py in points]
    ys = [b * px + d * py + f for px, py in points]
    return min(xs), min(ys), max(xs), max(ys), None


def read_page(page):
    """The page's drawing without its headings, and where each heading stands."""
    rows, headings = {}, set()
    for block in page.get_text('rawdict')['blocks']:
        for line in block.get('lines', []):
            for span in line['spans']:
                if HEADING_FONT not in span['font']:
                    continue
                for char in span['chars']:
                    x, y = char['origin']
                    headings.add((round(x), round(y)))
                    if 0 <= x < page.rect.width:
                        rows.setdefault(round(y / 3), {})[round(x)] = (x, y, char['c'])
    titles = []
    for row in rows.values():
        chars = [row[k] for k in sorted(row)]
        text = ' '.join(''.join(c[2] for c in chars).split())
        titles.append((min(c[1] for c in chars), text))
    svg = page.get_svg_image(text_as_path=True)
    glyphs = dict(re.findall(r'<path id="(font_[^"]*)" (d="[^"]*")', svg))
    body = svg[svg.rindex('</defs>'):]
    drawing = []
    for element in re.findall(r'<(?:use|path)\b[^>]*/>', body):
        x0, y0, x1, y1, origin = bounds(element)
        if origin and any((round(origin[0]) + i, round(origin[1]) + j) in headings for i in (-1, 0, 1) for j in (-1, 0, 1)):
            continue
        # Pages were printed in pairs: the neighbour's drawing lies outside this one. Above 55 is the running head.
        if 'data-text=" "' in element or x1 < 0 or x0 > page.rect.width or y1 < 55 or y0 > 560:
            continue
        drawing.append((x0, y0, x1, y1, element))
    return sorted(titles), on_staves(drawing), glyphs


def on_staves(drawing):
    """Keep only what belongs to a whole staff: the PDF hides scraps of the next or last page's line."""
    lines = sorted({round(y0, 1) for x0, y0, x1, y1, _ in drawing if y1 - y0 < .1 and x1 - x0 > 25})
    rows = []
    for y in lines:
        if rows and y - rows[-1][-1] < 6:
            rows[-1].append(y)
        else:
            rows.append([y])
    staves = [(r[0], r[-1]) for r in rows if 14 < r[-1] - r[0] < 19]

    def belongs(y0, y1, element):
        y = (y0 + y1) / 2
        if element in words:
            return any(0 < y - bottom < 36 for _, bottom in staves)
        return any(top - 20 < y < bottom + 20 for top, bottom in staves)

    words = {e for _, _, _, _, e in drawing if e.startswith('<use') and is_word(e)}
    return [d for d in drawing if belongs(d[1], d[3], d[4])]


def merge_strokes(elements):
    """Join lines drawn alike into one path, dropping repeats."""
    groups, rest = {}, []
    for e in dict.fromkeys(elements):
        m = re.fullmatch(r'(<path [^>]*fill="none"[^>]*) d="([^"]*)"/>', e)
        if m:
            groups.setdefault(m[1], []).append(m[2])
        else:
            rest.append(e)
    return [f'{attributes} d="{"".join(ds)}"/>' for attributes, ds in groups.items()] + rest


def write_hymn(name, drawing, glyphs):
    x0, y0 = min(d[0] for d in drawing) - 3, min(d[1] for d in drawing) - 3
    w, h = max(d[2] for d in drawing) + 3 - x0, max(d[3] for d in drawing) + 5 - y0
    body = '\n'.join(merge_strokes(d[4] for d in drawing))
    used = sorted(set(re.findall(r'xlink:href="#([^"]*)"', body)))
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" '
           f'width="{w:.1f}" height="{h:.1f}" viewBox="{x0:.1f} {y0:.1f} {w:.1f} {h:.1f}">\n<defs>\n'
           + '\n'.join(f'<path id="{g}" {glyphs[g]}/>' for g in used) + f'\n</defs>\n{body}\n</svg>\n')
    (OUT / f'{name}.svg').write_text(slim(svg), 'utf8', newline='\n')
    lyrics = sorted((round(d[3] / 4), d[0], re.search('data-text="([^"]*)', d[4])[1]) for d in drawing
                    if d[4].startswith('<use') and is_word(d[4]))
    letters = ''.join(c for _, _, c in lyrics if c.isalpha())
    scores[name] = {'file': name, 'width': round(w, 1), 'height': round(h, 1), 'words': letters}


def hymnal():
    pdf, hymns = pymupdf.open(HYMNAL), {}

    def cut(hymn, first, last, slot=None):
        for number in range(first, last + 1):
            titles, drawing, glyphs = read_page(pdf[number - 1])
            marks = [(0, slot)]
            for y, text in titles:
                known = next((s for h, s in HEADINGS if text == h or text.startswith(h + ' (')), None)
                if known or text.startswith(OTHER):
                    marks.append((y, known))
            for (top, name), (bottom, _) in zip(marks, marks[1:] + [(9999, None)]):
                inside = [d for d in drawing if top <= (d[1] + d[3]) / 2 < bottom]
                if name and inside:
                    files = hymns.setdefault('basil/troparion' if name == 'basil' else f'{hymn}/{name}', [])
                    files.append(f'{hymn}-{name}-{len(files) + 1}')
                    write_hymn(files[-1], inside, glyphs)
            slot = marks[-1][1]

    for tone, page in enumerate(RESURRECTION, 1):
        cut(f'tone-{tone}', page, page)
    for hymn, (first, last) in PAGES.items():
        cut(hymn, first, last, UNTITLED.get(hymn))
    return hymns


shutil.rmtree(OUT, ignore_errors=True)
(OUT / 'more').mkdir(parents=True)
cantor()
hymns = hymnal()
hymns['never-failing/kondakion'] = ['p068-kondakion-theotokos-protectress-1', 'p068-kondakion-theotokos-hasten-1']
lines = lambda d: ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}' for k, v in d.items())
(ROOT / 'content/scores.json').write_text(
    f'{{\n "hymns": {{\n{lines(hymns)}\n }},\n "scores": {{\n{lines(scores)}\n }}\n}}\n', 'utf8', newline='\n')
print(len(hymns), 'hymns,', len(scores), 'scores')
