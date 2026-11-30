"""Hygieia "Membrane" letterforms: the custom brand type, built from one parametric drawing.

Idea (hydration + osmosis): every letter is a single monoline stroke with round, liquid ends. Each crossbar
(H, E, A, the G spur) floats free of its stems on one shared "membrane" line, with a small gap at each end:
water passing through a membrane. The Y forks on that same line, and the A's apex is a sharp droplet tip.

Outputs (all white on transparent):
  brand/HygieiaMembrane.ttf / .woff2   font with the brand's six letters (A E G H I Y; lower case maps to the same)
  brand/hygieia-wordmark.svg          the wordmark as one path
  site/src/wordmark.ts                the same path for the site's top bar
  site/index.html                     the fallback <h1> wordmark, between <!--wordmark--> markers
Run: python3 brand/make_wordmark.py   (needs: pip install shapely fonttools brotli)
"""
import math
import re
from pathlib import Path

from shapely.geometry import LineString, Point, MultiPolygon, Polygon
from shapely.geometry.polygon import orient
from shapely.ops import unary_union
from shapely import affinity

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'brand'

# ---- parameters (font units, 1000 / em) ----
CAP = 700        # cap height
S = 88           # stroke weight
h = S / 2
PORE = 48        # membrane gap between a crossbar and its stem
M = 330          # membrane line (crossbar centreline height)
SB = 60          # side bearing, straight letters
SB_ROUND = 40    # side bearing, round letters
OVER = 12        # overshoot for round and pointed letters
TRACK = 90       # extra space between letters in the wordmark
Q = 16           # arc segments per quarter circle

TOP, BOT = CAP - h, h  # stroke centrelines at the cap line and the baseline


def stroke(coords, join='round', mitre=10.0):
    return LineString(coords).buffer(h, quad_segs=Q, cap_style='round', join_style=join, mitre_limit=mitre)


def bar(x0, x1, y=M):
    return stroke([(x0, y), (x1, y)])


def glyph_H():
    l, r = SB + h, SB + 600 - h
    g = unary_union([stroke([(l, BOT), (l, TOP)]), stroke([(r, BOT), (r, TOP)]),
                     bar(l + S + PORE, r - S - PORE)])
    return g, SB + 600 + SB


def glyph_E():
    x = SB + h
    g = unary_union([stroke([(x + 380, TOP), (x, TOP), (x, BOT), (x + 396, BOT)]),
                     bar(x + S + PORE, x + 336)])
    return g, x + 396 + h + SB


def glyph_I():
    x = SB + h
    return stroke([(x, BOT), (x, TOP)]), x + h + SB


def glyph_Y():
    l, r = SB + h, SB + 560 - h
    cx = (l + r) / 2
    g = unary_union([stroke([(l, TOP), (cx, M), (r, TOP)]), stroke([(cx, M), (cx, BOT)])])
    return g, SB + 560 + SB


def glyph_A():
    base = 820                       # outer width at the baseline (wide, so the floating bar reads as a bar)
    l, r = SB + h, SB + base - h
    cx = (l + r) / 2
    # put the centreline apex low enough that the mitred tip lands at CAP + OVER
    ya = CAP
    for _ in range(40):
        half = math.atan((cx - l) / (ya - BOT))          # half the apex angle
        ya = CAP + OVER - h / math.sin(half)
    legs = stroke([(l, BOT), (cx, ya), (r, BOT)], join='mitre', mitre=20.0)
    # crossbar on the membrane, free of both legs
    t = (ya - M) / (ya - BOT)
    xl, xr = cx - (cx - l) * t, cx + (r - cx) * t        # leg centrelines at y = M
    edge = h / math.cos(half)                            # horizontal half-thickness of a leg
    g = unary_union([legs, bar(xl + edge + PORE + h, xr - edge - PORE - h)])
    return g, SB + base + SB


def glyph_G():
    R = CAP / 2 + OVER - h            # centreline radius
    cx, cy = SB_ROUND + h + R, CAP / 2
    a1 = math.degrees(math.asin((M - cy) / R))           # arc ends where the spur's membrane is
    pts = [(cx + R * math.cos(math.radians(a)), cy + R * math.sin(math.radians(a)))
           for a in [58 + (360 + a1 - 58) * i / 160 for i in range(161)]]
    end_x = pts[-1][0]
    g = unary_union([stroke(pts), bar(cx + 24, end_x - S - PORE)])
    return g, cx + R + h + SB_ROUND


GLYPHS = {'A': glyph_A, 'E': glyph_E, 'G': glyph_G, 'H': glyph_H, 'I': glyph_I, 'Y': glyph_Y}


def polys(g):
    return list(g.geoms) if isinstance(g, MultiPolygon) else [g]


def svg_path(g, flip_h=None):
    """SVG path (y down). flip_h = the height to flip about."""
    out = []
    g = g.simplify(1.0, preserve_topology=True)   # < 1/700 of the cap height: invisible, ~half the path size
    for p in polys(g):
        for ring in [p.exterior, *p.interiors]:
            c = list(ring.coords)[:-1]
            out.append('M' + 'L'.join(f'{round(x)} {round(flip_h - y)}' for x, y in c) + 'Z')
    return ''.join(out)


def wordmark(word='HYGIEIA'):
    parts, x = [], 0.0
    for i, ch in enumerate(word):
        g, adv = GLYPHS[ch]()
        parts.append(affinity.translate(g, xoff=x))
        x += adv + (TRACK if i < len(word) - 1 else 0)
    g = unary_union(parts)
    minx, miny, maxx, maxy = g.bounds
    g = affinity.translate(g, xoff=-minx, yoff=-miny)
    return g, maxx - minx, maxy - miny


def build_font():
    from fontTools.fontBuilder import FontBuilder
    from fontTools.pens.ttGlyphPen import TTGlyphPen

    order = ['.notdef', 'space', *GLYPHS]
    fb = FontBuilder(1000, isTTF=True)
    fb.setupGlyphOrder(order)
    cmap = {0x20: 'space'}
    for ch in GLYPHS:
        cmap[ord(ch)] = ch
        cmap[ord(ch.lower())] = ch
    fb.setupCharacterMap(cmap)
    glyf, metrics = {}, {}
    for name in order:
        pen = TTGlyphPen(None)
        if name == '.notdef':
            for ring in [[(50, 0), (50, CAP), (450, CAP), (450, 0)], [(100, 50), (400, 50), (400, CAP - 50), (100, CAP - 50)]]:
                pen.moveTo(ring[0]); [pen.lineTo(p) for p in ring[1:]]; pen.closePath()
            adv = 500
        elif name == 'space':
            adv = 300
        else:
            g, adv = GLYPHS[name]()
            for p in polys(g):
                p = orient(p, sign=-1.0)                  # TrueType: outer clockwise, holes counter-clockwise
                for ring in [p.exterior, *p.interiors]:
                    c = [(round(x), round(y)) for x, y in list(ring.coords)[:-1]]
                    c = [pt for i, pt in enumerate(c) if pt != c[i - 1]]
                    pen.moveTo(c[0]); [pen.lineTo(pt) for pt in c[1:]]; pen.closePath()
        glyf[name] = pen.glyph()
        metrics[name] = (round(adv), 0)
    fb.setupGlyf(glyf)
    for name in order:
        g = glyf[name]
        g.recalcBounds(fb.font['glyf'])
        metrics[name] = (metrics[name][0], getattr(g, 'xMin', 0) or 0)
    fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=900, descent=-200)
    fb.setupNameTable({'familyName': 'Hygieia Membrane', 'styleName': 'Regular',
                       'uniqueFontIdentifier': 'HygieiaMembrane-Regular', 'fullName': 'Hygieia Membrane Regular',
                       'psName': 'HygieiaMembrane-Regular', 'version': 'Version 1.000'})
    fb.setupOS2(sTypoAscender=900, sTypoDescender=-200, usWinAscent=900, usWinDescent=200, sCapHeight=CAP, sxHeight=CAP)
    fb.setupPost()
    import time
    from fontTools.misc.timeTools import timestampSinceEpoch
    now = timestampSinceEpoch(int(time.time()))
    fb.setupHead(unitsPerEm=1000, created=now, modified=now)
    fb.save(OUT / 'HygieiaMembrane.ttf')
    fb.font.flavor = 'woff2'
    fb.font.save(OUT / 'HygieiaMembrane.woff2')


def main():
    OUT.mkdir(exist_ok=True)
    g, w, ht = wordmark()
    d = svg_path(g, flip_h=ht)
    vb = f'0 0 {w:.0f} {ht:.0f}'
    (OUT / 'hygieia-wordmark.svg').write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}" role="img" aria-label="Hygieia">'
        f'<title>Hygieia</title><path fill="#FFFFFF" fill-rule="evenodd" d="{d}"/></svg>\n')
    (ROOT / 'site/src/wordmark.ts').write_text(
        '// Generated by brand/make_wordmark.py: the Hygieia "Membrane" wordmark (one path, white via currentColor).\n'
        f"export const WORDMARK_VIEWBOX = '{vb}';\n"
        f"export const WORDMARK_PATH = '{d}';\n"
        'export const wordmarkSvg = (cls: string) =>\n'
        "  `<svg class=\"${cls}\" viewBox=\"${WORDMARK_VIEWBOX}\" aria-hidden=\"true\" focusable=\"false\"><path fill=\"currentColor\" fill-rule=\"evenodd\" d=\"${WORDMARK_PATH}\"/></svg>`;\n")
    idx = ROOT / 'site/index.html'
    html = idx.read_text()
    inline = (f'<!--wordmark--><svg class="wordmark" viewBox="{vb}" aria-hidden="true" focusable="false">'
              f'<path fill="currentColor" fill-rule="evenodd" d="{d}"/></svg><!--/wordmark-->')
    html, n = re.subn(r'<!--wordmark-->.*?<!--/wordmark-->', lambda _: inline, html, flags=re.S)
    if n != 1:
        raise SystemExit('site/index.html: <!--wordmark--> markers not found')
    idx.write_text(html)
    build_font()
    print(f'wordmark {w:.0f} x {ht:.0f} units, path {len(d)} chars; font + svg written to {OUT}')


if __name__ == '__main__':
    main()
