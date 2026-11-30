# SCAD -> per-region STLs for build_glb.py.
# Runs `openscad -D part=24` (material export layout: one region per grid cell), reads the layout and the
# exploded-view offsets that the SCAD echoes, writes assets/geo/layout.json and splits the layout into
# assets/geo/P<k>[_<sub>].stl, each moved back to bottle coordinates.
# Usage: python3 pipeline/export_geo.py [--skip-openscad]   (skip: reuse assets/geo/P24.stl)
#        python3 pipeline/export_geo.py --parts 17,20,21   (re-export only these single-region parts, `-D part=k`,
#        already in bottle coordinates; seconds instead of the full layout render)
import json
import os
import re
import subprocess
import sys

import numpy as np
import trimesh

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCAD = os.path.join(ROOT, "cad", "SmartBottle.scad")
GEO = os.path.join(ROOT, "assets", "geo")
LAYOUT_STL = os.path.join(GEO, "P24.stl")
ECHO_LOG = os.path.join(GEO, "P24.echo.txt")


def echoed(log, name):
    m = re.search(rf"^ECHO: {name} = (.*)$", log, re.M)
    if not m:
        sys.exit(f"export_geo: OpenSCAD did not echo {name}; is material_export_layout() unchanged?")
    return json.loads(m.group(1))


def canonical(mesh):
    """Same triangles in a fixed order: OpenSCAD writes faces in a different order on every run, which
    would otherwise change the GLB's index buffers from one rebuild to the next."""
    tri = mesh.triangles.copy()                                  # (F, 3, 3), winding preserved below
    keys = tri.round(6)
    start = np.array([min(range(3), key=lambda j, t=t: tuple(t[j])) for t in keys])
    rolled = np.stack([np.roll(tri[i], -start[i], axis=0) for i in range(len(tri))])
    order = np.lexsort(rolled.round(6).reshape(len(rolled), 9).T[::-1])
    rolled = rolled[order]
    out = trimesh.Trimesh(vertices=rolled.reshape(-1, 3), faces=np.arange(len(rolled) * 3).reshape(-1, 3), process=False)
    out.merge_vertices()
    return out


def export_parts(ks):
    regions = json.load(open(os.path.join(GEO, "layout.json")))["regions"]
    for k in ks:
        subs = [sub for (kk, sub) in regions if kk == k]
        if subs != [0] and subs != [None] and subs != [""]:
            sys.exit(f"export_geo: P{k} has material sub-regions {subs}; use the full export")
        out = os.path.join(GEO, f"P{k}.stl")
        r = subprocess.run(["openscad", "-D", f"part={k}", "-o", out, SCAD], capture_output=True, text=True, check=False)
        if r.returncode != 0:
            sys.exit(f"export_geo: openscad part={k} failed ({r.returncode}):\n{r.stderr[-2000:]}")
        part = trimesh.load(out, process=False); part.merge_vertices(); part = canonical(part); part.export(out)
        print(f"P{k}", {"tris": len(part.faces), "watertight": bool(part.is_watertight), "vol": round(float(part.volume), 2),
                        "zmin": round(float(part.bounds[0, 2]), 2), "zmax": round(float(part.bounds[1, 2]), 2)})


def main():
    os.makedirs(GEO, exist_ok=True)
    if "--parts" in sys.argv:
        return export_parts([int(x) for x in sys.argv[sys.argv.index("--parts") + 1].split(",")])
    if "--skip-openscad" not in sys.argv:
        r = subprocess.run(["openscad", "-D", "part=24", "-o", LAYOUT_STL, SCAD], capture_output=True, text=True, check=False)
        if r.returncode != 0:
            sys.exit(f"export_geo: openscad failed ({r.returncode}):\n{r.stderr[-2000:]}")
        with open(ECHO_LOG, "w") as f:
            f.write(r.stderr)
    log = open(ECHO_LOG).read()
    layout = {"regions": echoed(log, "MATERIAL_REGIONS"), "pitch": echoed(log, "MATERIAL_GRID_PITCH"),
              "cols": echoed(log, "MATERIAL_GRID_COLS"), "explode_mm": echoed(log, "EXPLODE_FULL_Z")}
    with open(os.path.join(GEO, "layout.json"), "w") as f:
        json.dump(layout, f, indent=1)

    m = trimesh.load(LAYOUT_STL, process=False)
    m.merge_vertices()  # weld exact duplicates only
    pitch, cols = layout["pitch"], layout["cols"]
    c = m.triangles_center
    cell = np.round(c[:, 0] / pitch).astype(int) + cols * np.round(c[:, 1] / pitch).astype(int)
    unassigned = int(((cell < 0) | (cell >= len(layout["regions"]))).sum())
    if unassigned:
        sys.exit(f"export_geo: {unassigned} faces fall outside the {len(layout['regions'])} grid cells")
    for i, (k, sub) in enumerate(layout["regions"]):
        part = m.submesh([np.where(cell == i)[0]], append=True)
        part.apply_translation([-(i % cols) * pitch, -(i // cols) * pitch, 0])
        part = canonical(part)
        name = f"P{k}" + (f"_{sub}" if sub else "")
        part.export(os.path.join(GEO, f"{name}.stl"))
        print(name, {"tris": len(part.faces), "watertight": bool(part.is_watertight), "vol": round(float(part.volume), 2),
                     "zmin": round(float(part.bounds[0, 2]), 2), "zmax": round(float(part.bounds[1, 2]), 2)})
    print("layout faces", len(m.faces), "regions", len(layout["regions"]))


if __name__ == "__main__":
    main()
