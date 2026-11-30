# Launch OLED screens: three 2048x2048 circular AMOLED faces on pure #000000 with a 275-degree #00E5FF progress arc.
# Usage: python3 pipeline/oled_launch.py [outdir]   (default: ui/)
# Fonts: Inter (SB_FONT_DIR, default /usr/share/fonts/opentype/inter); tabular figures via the font's tnum feature when
# libraqm is present, otherwise Inter's default figures. Every row is fitted inside the arc (raises if it would clip).
import math
import os
import sys

from PIL import Image, ImageChops, ImageDraw, ImageFont, features

N = 2048; C = N / 2
FONT_DIR = os.environ.get("SB_FONT_DIR", "/usr/share/fonts/opentype/inter")
HEAD = (0x00, 0xD8, 0xFF); ARC = (0x00, 0xE5, 0xFF); WHITE = (0xF4, 0xF6, 0xF8); FOOT = (0xB4, 0xBC, 0xC6)   # clarity pass: footer lifted from #8A939E so it survives the screen glass
ARC_R, ARC_W = 905, 40
ARC_SWEEP = 275
ARC_START = 90 + (360 - ARC_SWEEP) / 2          # gap centred at 6 o'clock (PIL angles: 0 = 3 o'clock, clockwise)
R_SAFE = ARC_R - ARC_W - 40                    # clarity pass: 40 px gap to the arc (was 60) for larger rows
RAQM = features.check("raqm")
TNUM = {"features": ["tnum"]} if RAQM else {}


def f(weight, size):
    return ImageFont.truetype(f"{FONT_DIR}/Inter-{weight}.otf", size)


def width(d, text, font, track=0):
    return d.textlength(text, font=font, **TNUM) + track * (len(text) - 1)


def line(d, y, text, font, fill, track=0):
    w = width(d, text, font, track); x = C - w / 2
    if track:
        for ch in text:
            d.text((x, y), ch, font=font, fill=fill, anchor="ls", **TNUM); x += d.textlength(ch, font=font, **TNUM) + track
    else:
        d.text((x, y), text, font=font, fill=fill, anchor="ls", **TNUM)
    return w


def fit(path, rows):
    for y, h, w in rows:
        for yy in (y - h, y):
            half = math.sqrt(max(R_SAFE ** 2 - (yy - C) ** 2, 0))
            if w / 2 > half:
                raise ValueError(f"{path}: row at y={y} is {w:.0f} px wide, only {2 * half:.0f} px fit inside the arc")



def screen(path, header, center, line1, line2, footer):
    txt = Image.new("RGB", (N, N), 0); d = ImageDraw.Draw(txt)
    # clarity pass: rows pulled toward the centre (wider chords), body rows SemiBold 118 -> Bold 150,
    # footer Medium 100 -> SemiBold 120; each row still shrinks until it fits inside the arc
    spec = [(600, header, "Bold", 112, HEAD, 10), (935, center, "ExtraBold", 236, WHITE, 0),
            (1160, line1, "Bold", 150, WHITE, 0), (1335, line2, "Bold", 150, WHITE, 0),
            (1535, footer, "SemiBold", 120, FOOT, 4)]
    rows = []; sizes = []
    for y, text, weight, size, fill, track in spec:   # shrink a row until it fits the chord inside the arc
        while True:
            fnt = f(weight, size); w = width(d, text, fnt, track); h = size * 0.73
            half = min(math.sqrt(max(R_SAFE ** 2 - (yy - C) ** 2, 0)) for yy in (y - h, y))
            if w / 2 <= half or size <= 60:
                break
            size -= 2
        line(d, y, text, fnt, fill, track); rows.append((y, h, w)); sizes.append(size)
    fit(path, rows); print(os.path.basename(path), "row sizes px:", sizes)
    S = 4                                   # arc drawn 4x supersampled, then LANCZOS down
    lay = Image.new("RGB", (N * S, N * S), 0); dd = ImageDraw.Draw(lay)
    R, W = ARC_R * S, ARC_W * S; CC = C * S
    dd.arc([CC - R, CC - R, CC + R, CC + R], ARC_START, ARC_START + ARC_SWEEP, fill=ARC, width=W)
    for a in (ARC_START, ARC_START + ARC_SWEEP):   # rounded ends
        rr = R - W / 2; x, y = CC + rr * math.cos(math.radians(a)), CC + rr * math.sin(math.radians(a))
        dd.ellipse([x - W / 2, y - W / 2, x + W / 2, y + W / 2], fill=ARC)
    img = ImageChops.add(txt, lay.resize((N, N), Image.LANCZOS))
    mask = Image.new("L", (N, N), 0); ImageDraw.Draw(mask).ellipse([0, 0, N - 1, N - 1], fill=255)
    out = Image.new("RGB", (N, N), 0); out.paste(img, (0, 0), mask); out.save(path, optimize=True)

out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "ui")
os.makedirs(out, exist_ok=True)
screen(f"{out}/oled_01_telemetry.png", "LIVE TELEMETRY", "39°F | -14.2 kJ", "SWEAT Na+: 1,140 mg/L", "EST. GUT LOAD: 78%", "64oz GOAL · 45%")
screen(f"{out}/oled_02_fueling.png", "INTRA-WORKOUT", "65g CARBS", "RATIO (G:F): 2:1", "265 mOsm · HYPOTONIC", "EST. EMPTYING: 19 mL/min")
screen(f"{out}/oled_03_recovery.png", "RECOVERY & CNS", "34g PROTEIN", "LEUCINE: 3.2g · MPS HIT", "CNS 96% · HRV 74 ms", "BATCH: NSF #8492-A")
print("tnum:", "on" if RAQM else "off (no libraqm)", "->", out)
