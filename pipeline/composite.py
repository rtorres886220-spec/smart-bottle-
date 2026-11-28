# Composite Cycles RGBA (film transparent + shadow catcher) over a seamless #08090B studio sweep.
import sys, glob, os, numpy as np
from PIL import Image
for f in sorted(glob.glob(os.path.join(sys.argv[1], "*_rgba.png"))):
    im = np.asarray(Image.open(f).convert("RGBA")).astype(np.float32) / 255
    h, w = im.shape[:2]; yy, xx = np.mgrid[0:h, 0:w]
    base = np.array([8, 9, 11], np.float32) / 255
    # soft floor pool: slight lift low-center, falls off to pure #08090B (no horizon line)
    r = np.hypot((xx - w / 2) / (0.75 * w), (yy - 0.78 * h) / (0.45 * h))
    lift = 0.022 * np.clip(1 - r, 0, 1) ** 2
    bg = base[None, None, :] + lift[..., None] * np.array([0.9, 0.95, 1.0])
    rgb, a = im[..., :3], im[..., 3:4]
    out = rgb + bg * (1 - a)                     # Cycles output is premultiplied
    Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8)).save(f.replace("_rgba.png", ".png"))
    print("composited", os.path.basename(f))
