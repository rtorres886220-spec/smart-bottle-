# OLED UI generator: 2048x2048 circular AMOLED screens on pure #000000.
# Values on the screens are FAKE demo telemetry.
# Usage: python3 pipeline/oled_ui.py [outdir]   (default: current directory; the repo keeps them in ui/)
# Fonts: Inter, from SB_FONT_DIR (default /usr/share/fonts/opentype/inter).
import math
import os
import sys

from PIL import Image, ImageChops, ImageDraw, ImageFont

N = 2048; C = N / 2
FONT_DIR = os.environ.get("SB_FONT_DIR", "/usr/share/fonts/opentype/inter")
F_BOLD = f"{FONT_DIR}/Inter-Bold.otf"
F_XB = f"{FONT_DIR}/Inter-ExtraBold.otf"
F_SB = f"{FONT_DIR}/Inter-SemiBold.otf"
CYAN_ARC = (0x00, 0xE5, 0xFF); CYAN = (0x00, 0xD8, 0xFF); WHITE = (0xF5, 0xF7, 0xFA); FOOT = (0xB8, 0xC0, 0xCA)
ARC_R, ARC_W = 900, 46
ARC_START, ARC_SWEEP = -90, 225          # 12 o'clock, clockwise to 7:30 (STATUS.md, Deviations: brief also said 78%)
font = ImageFont.truetype

def tracked(draw, cx, y, text, f, fill, track):
    w = sum(draw.textlength(ch, font=f) for ch in text) + track * (len(text) - 1)
    x = cx - w / 2
    for ch in text:
        draw.text((x, y), ch, font=f, fill=fill, anchor="ls"); x += draw.textlength(ch, font=f) + track
    return w

def runs(draw, cx, y, parts):
    """parts: [(text, font, fill)] drawn on one baseline, centered as a group."""
    w = sum(draw.textlength(t, font=f) for t, f, _ in parts); x = cx - w / 2
    for t, f, fill in parts:
        draw.text((x, y), t, font=f, fill=fill, anchor="ls"); x += draw.textlength(t, font=f)
    return w

def ring(img):
    lay = Image.new("RGB", (N, N), 0); d = ImageDraw.Draw(lay)
    box = [C - ARC_R, C - ARC_R, C + ARC_R, C + ARC_R]
    d.arc(box, ARC_START, ARC_START + ARC_SWEEP, fill=CYAN_ARC, width=ARC_W)
    for a in (ARC_START, ARC_START + ARC_SWEEP):            # rounded caps
        r = ARC_R - ARC_W / 2; x, y = C + r * math.cos(math.radians(a)), C + r * math.sin(math.radians(a))
        d.ellipse([x - ARC_W / 2, y - ARC_W / 2, x + ARC_W / 2, y + ARC_W / 2], fill=CYAN_ARC)
    return ImageChops.add(img, lay)                          # no baked bloom: arc edges stay crisp

def screen(path, header, hero, line3, line4, footer):
    img = Image.new("RGB", (N, N), 0)
    img = ring(img)
    txt = Image.new("RGB", (N, N), 0); d = ImageDraw.Draw(txt)
    # Legibility pass: the web viewer shows the whole screen at ~300 px, so type is sized
    # for that (smallest cap height ~ 5 px there); no baked glow or bloom, so edges stay crisp.
    rows = [(630, tracked(d, C, 630, header, font(F_BOLD, 96), CYAN, 8)),
            (890, runs(d, C, 890, hero)),
            (1110, runs(d, C, 1110, line3)),
            (1275, runs(d, C, 1275, line4)),
            (1495, tracked(d, C, 1495, footer, font(F_SB, 100), FOOT, 4))]
    R_SAFE = ARC_R - ARC_W - 40                              # inner edge of arc minus margin
    for y, w in rows:                                        # fit check, top and baseline of row
        for yy in (y - 150, y):
            half = math.sqrt(max(R_SAFE ** 2 - (yy - C) ** 2, 0))
            if w / 2 > half:
                raise ValueError(f"{path}: row at y={y} is {w:.0f} px wide, only {2 * half:.0f} px fit inside the arc")
    img = ImageChops.add(img, txt)                           # no baked glow: crisp text on pure #000000
    mask = Image.new("L", (N, N), 0); ImageDraw.Draw(mask).ellipse([0, 0, N - 1, N - 1], fill=255)
    out = Image.new("RGB", (N, N), 0); out.paste(img, (0, 0), mask); out.save(path)

H = font(F_XB, 216); Hs = font(F_XB, 150); L = font(F_BOLD, 134)
out = sys.argv[1] if len(sys.argv) > 1 else "."
screen(f"{out}/oled_hero_ui.png", "LIVE TELEMETRY",
       [("39°F | -14.2 ", H, WHITE), ("kJ", Hs, WHITE)],
       [("SWEAT Na+: ", L, CYAN), ("1,140 mg/L", L, WHITE)],
       [("GUT LOAD: ", L, CYAN), ("78% CLEAR", L, WHITE)], "64oz GOAL • 45%")
screen(f"{out}/oled_recovery_mps.png", "RECOVERY WINDOW",
       [("PROTEIN 34", H, WHITE), ("g", Hs, WHITE)],
       [("LEU: ", L, CYAN), ("3.2g", L, WHITE)],
       [("MPS: ", L, CYAN), ("HIT", L, WHITE)], "64oz GOAL • 45%")
screen(f"{out}/oled_cns_readiness.png", "CNS READINESS",
       [("GRIP CNS 96", H, WHITE), ("%", Hs, WHITE)],
       [("HRV: ", L, CYAN), ("74 ms", L, WHITE)],
       [("SpO2: ", L, CYAN), ("98%", L, WHITE)], "64oz GOAL • 45%")
