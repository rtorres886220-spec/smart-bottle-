# Web JPEGs for the preview page and the kit: renders/NN_*.png -> preview/img/NN_*.jpg (full size)
# and ui/oled_*.png -> preview/img/oled_*.jpg (1200 x 1200).
# Usage: python3 pipeline/web_images.py
import glob
import os

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG = os.path.join(ROOT, "preview", "img")
QUALITY = 88


def main():
    os.makedirs(IMG, exist_ok=True)
    for f in sorted(glob.glob(os.path.join(ROOT, "renders", "[0-9][0-9]_*.png"))):
        if f.endswith("_rgba.png"):
            continue
        out = os.path.join(IMG, os.path.basename(f)[:-4] + ".jpg")
        Image.open(f).convert("RGB").save(out, "JPEG", quality=QUALITY, optimize=True)
        print(os.path.relpath(out, ROOT), Image.open(out).size)
    for f in sorted(glob.glob(os.path.join(ROOT, "ui", "oled_*.png"))):
        out = os.path.join(IMG, os.path.basename(f)[:-4] + ".jpg")
        Image.open(f).convert("RGB").resize((1200, 1200), Image.LANCZOS).save(out, "JPEG", quality=QUALITY, optimize=True)
        print(os.path.relpath(out, ROOT), (1200, 1200))


if __name__ == "__main__":
    main()
