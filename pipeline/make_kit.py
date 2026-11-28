# Build dist/SmartBottle_web_kit/ and dist/SmartBottle_web_kit.zip from tracked sources.
# Usage: python3 pipeline/make_kit.py
import os
import shutil
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "dist")
KIT = os.path.join(DIST, "SmartBottle_web_kit")


def src(*p):
    return os.path.join(ROOT, *p)


def copy(from_path, to_rel):
    to = os.path.join(KIT, to_rel)
    os.makedirs(os.path.dirname(to), exist_ok=True)
    shutil.copyfile(from_path, to)


def main():
    if os.path.isdir(KIT):
        shutil.rmtree(KIT)
    os.makedirs(KIT)
    copy(src("SmartBottle.glb"), "SmartBottle.glb")
    # The preview loads the split .gltf.json (artifact CSP); the kit ships the single GLB.
    page = open(src("preview", "index.html"), encoding="utf-8").read()
    if page.count('src="SmartBottle.gltf.json"') != 1:
        sys.exit("make_kit: preview/index.html no longer has exactly one src=\"SmartBottle.gltf.json\"")
    with open(os.path.join(KIT, "index.html"), "w", encoding="utf-8") as f:
        f.write(page.replace('src="SmartBottle.gltf.json"', 'src="SmartBottle.glb"'))
    for name in ("README.md", "three_example.html"):
        copy(src("kit", name), name)
    for name in sorted(os.listdir(src("preview", "img"))):
        copy(src("preview", "img", name), os.path.join("img", name))
    for name in sorted(os.listdir(src("renders"))):
        if name.endswith(".png") and not name.endswith("_rgba.png"):
            copy(src("renders", name), os.path.join("renders_full", name))
    for name in sorted(os.listdir(src("ui"))):
        if name.endswith(".png"):
            copy(src("ui", name), os.path.join("screens", name))
    copy(src("cad", "SmartBottle.scad"), os.path.join("source", "SmartBottle.scad"))

    zpath = os.path.join(DIST, "SmartBottle_web_kit.zip")
    files = sorted(os.path.relpath(os.path.join(d, f), DIST) for d, _, fs in os.walk(KIT) for f in fs)
    with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED) as z:
        for rel in files:   # fixed timestamps so the same inputs give the same zip
            info = zipfile.ZipInfo(rel.replace(os.sep, "/"), date_time=(2026, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            with open(os.path.join(DIST, rel), "rb") as f:
                z.writestr(info, f.read())
    print("kit", KIT, "files", len(files), "zip", zpath, os.path.getsize(zpath), "B")


if __name__ == "__main__":
    main()
