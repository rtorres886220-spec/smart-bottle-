# Launch patch for SmartBottle.glb: geometry, materials and textures fixed in place, no OpenSCAD re-export.
# Usage: python3 pipeline/patch_glb.py [in.glb] [out.glb]   (default: SmartBottle.glb -> SmartBottle.glb)
# Needs numpy + Pillow only. Refuses a file that already carries the patch marker (asset.extras.sbLaunchPatch),
# so running it twice cannot compound the scales. build_all.sh runs it right after build_glb.py.
#
# 1. (retired) P17 lid light ring scale: the SCAD now places it (r 31.25, 244.8-245.6, clear of P14 and P21).
# 2. P19 display glass: X/Z x1.054 (r 0.0223 -> 0.0235, covers the r 0.0233 AMOLED), +0.2 mm Y (no coplanar faces with P18).
#    Glass tint [0, 0, 0, 0.015] + clearcoat 1 (edge reflection only); AMOLED roughness 0.02.
# 3. No KHR_materials_transmission: rings are emissive frosted cyan, the lens is BLEND glass.
# 4. Neutral tints on the Plastic012A parts, gunmetal BIA strips / neck ring, light accent.
# 5. Normal + ORM maps rebuilt from the 2K ambientCG sources (assets/tex) as lossless PNG, one ORM per source recipe;
#    per-material roughness moved into roughnessFactor. COLOR_0 (baked AO) stripped from P3/P4/P7/P13.
# 6. AMOLED emissive map = ui/oled_01_telemetry.png (pipeline/oled_launch.py).
import io, json, os, struct, sys
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else f"{ROOT}/SmartBottle.glb"
DST = os.path.abspath(sys.argv[2]) if len(sys.argv) > 2 else SRC
TEX = f"{ROOT}/assets/tex"; RES = 1024

raw = open(SRC, "rb").read()
jl = struct.unpack("<I", raw[12:16])[0]
J = json.loads(raw[20:20 + jl]); BIN = raw[20 + jl + 8:]
if J.get("asset", {}).get("extras", {}).get("sbLaunchPatch"):
    sys.exit(f"patch_glb: {SRC} is already patched (asset.extras.sbLaunchPatch); rebuild it with build_glb.py first")

# ---------------------------------------------------------------- buffer views as blobs
views = []
for bv in J["bufferViews"]:
    o = bv.get("byteOffset", 0); views.append(bytearray(BIN[o:o + bv["byteLength"]]))
def add_view(data, target=None):
    J["bufferViews"].append({"buffer": 0, "byteLength": len(data), **({"target": target} if target else {})}); views.append(bytearray(data))
    return len(J["bufferViews"]) - 1

CT = {5126: "<f4", 5123: "<u2", 5125: "<u4", 5121: "u1"}; NC = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}
def read_acc(i):
    a = J["accessors"][i]; bv = J["bufferViews"][a["bufferView"]]; dt = np.dtype(CT[a["componentType"]]); n = NC[a["type"]]
    st = bv.get("byteStride", dt.itemsize * n); off = a.get("byteOffset", 0); buf = bytes(views[a["bufferView"]])
    return np.stack([np.frombuffer(buf, dt, n, off + k * st) for k in range(a["count"])]).astype(np.float64)
def new_vec3_acc(arr, minmax):
    arr = np.ascontiguousarray(arr, dtype="<f4")
    acc = {"bufferView": add_view(arr.tobytes(), 34962), "componentType": 5126, "count": len(arr), "type": "VEC3"}
    if minmax: acc["min"] = [float(x) for x in arr.min(0)]; acc["max"] = [float(x) for x in arr.max(0)]
    J["accessors"].append(acc); return len(J["accessors"]) - 1

node_by_name = {n["name"]: n for n in J["nodes"]}
log = []

# ---------------------------------------------------------------- 1-2 geometry
def scale_part(name, sxz, dy):
    mesh = J["meshes"][node_by_name[name]["mesh"]]
    for p in mesh["primitives"]:
        P = read_acc(p["attributes"]["POSITION"]); r0 = np.sqrt(P[:, 0] ** 2 + P[:, 2] ** 2).max()
        P[:, 0] *= sxz; P[:, 2] *= sxz; P[:, 1] += dy
        p["attributes"]["POSITION"] = new_vec3_acc(P, True)
        if "NORMAL" in p["attributes"]:                       # inverse-transpose of diag(s,1,s)
            Nn = read_acc(p["attributes"]["NORMAL"]); Nn[:, 0] /= sxz; Nn[:, 2] /= sxz
            Nn /= np.linalg.norm(Nn, axis=1, keepdims=True); p["attributes"]["NORMAL"] = new_vec3_acc(Nn, False)
        r1 = np.sqrt(P[:, 0] ** 2 + P[:, 2] ** 2).max()
        log.append(f"{name}: r {r0:.5f} -> {r1:.5f}, y {P[:, 1].min():.5f}..{P[:, 1].max():.5f}")
# P17 is no longer scaled here: cad/SmartBottle.scad now models it at r 31.25, top 245.6 (0.4 mm under P21).
scale_part("P19_DisplayGlass", 1.054, 0.0002)

# ---------------------------------------------------------------- 5 COLOR_0 strip
for name in ("P3_Qi2Coil", "P4_Spectrometer", "P7_SweatPad", "P13_LidPCB"):
    for p in J["meshes"][node_by_name[name]["mesh"]]["primitives"]:
        if p["attributes"].pop("COLOR_0", None) is not None: log.append(f"{name}: COLOR_0 stripped")

# ---------------------------------------------------------------- 3-4 materials
M = J["materials"]
def pbr(i): return M[i]["pbrMetallicRoughness"]
def by_name(prefix):
    hits = [i for i, m in enumerate(M) if m["name"].startswith(prefix)]
    assert len(hits) >= 1, prefix; return hits
for i in by_name("Frosted light blade cyan") + by_name("DEFAULT optical PC clear"):
    M[i].get("extensions", {}).pop("KHR_materials_transmission", None)
ring = by_name("Frosted light blade cyan")[0]
pbr(ring)["baseColorFactor"] = [0.0, 0.88, 1.0, 1.0]; M[ring]["emissiveFactor"] = [0.0, 0.90, 1.0]
M[ring]["extensions"]["KHR_materials_emissive_strength"] = {"emissiveStrength": 1.4}; M[ring]["name"] = "Frosted light blade cyan #00E5FF x1.4"
lens = by_name("DEFAULT optical PC clear")[0]
pbr(lens).update(baseColorFactor=[1.0, 1.0, 1.0, 0.15], roughnessFactor=0.02); M[lens]["alphaMode"] = "BLEND"; M[lens]["name"] = "Optical PC clear BLEND a0.15 r0.02"
glass = by_name("Sapphire architectural glass")[0]
pbr(glass)["baseColorFactor"] = [0.0, 0.0, 0.0, 0.015]   # clarity pass: was [0.02, 0.02, 0.03, 0.05]
M[glass].setdefault("extensions", {})["KHR_materials_clearcoat"] = {"clearcoatFactor": 1.0, "clearcoatRoughnessFactor": 0.0}
M[glass]["name"] = "Sapphire glass clear a0.015 r0.02 clearcoat1"
amoled = by_name("AMOLED")[0]; pbr(amoled)["roughnessFactor"] = 0.02
TINT = {"Plastic012A LSR silicone": [0.52, 0.52, 0.52, 1.0], "Plastic012A sweat pad": [0.52, 0.52, 0.52, 1.0],
        "Plastic012A soft-touch latch": [0.52, 0.52, 0.52, 1.0], "Plastic012A Tritan satin charcoal": [0.62, 0.62, 0.62, 1.0],
        "Metal009 brushed steel tint #9D9890": [0.33, 0.31, 0.28, 1.0], "Metal009 brushed steel tint #A5A098": [0.37, 0.35, 0.31, 1.0],
        "Plastic014A orange": [1.0, 0.88, 0.78, 1.0]}
for k, v in TINT.items():
    for i in by_name(k): pbr(i)["baseColorFactor"] = v; log.append(f"mat {i} {M[i]['name']}: baseColorFactor {v}")

# ---------------------------------------------------------------- 5 normal + ORM maps (same recipes as build_glb.py)
def load(n, m, mode="RGB"): return Image.open(f"{TEX}/{n}_2K-JPG/{n}_2K-JPG_{m}.jpg").convert(mode).resize((RES, RES), Image.LANCZOS)
def highpass(im):
    a = np.asarray(im, float); lo = np.asarray(im.filter(ImageFilter.GaussianBlur(RES / 24)), float)
    return np.clip(a - lo + a.mean(), 0, 255)
# material-name prefix -> (source set, roughness target scale, metal, hp, rc, metal factor); mirrors build_glb.py M{}
P6_MEAN = 0.249; P12_MEAN = 0.395; GOLD_MEAN = 0.090
RECIPE = {
    "Metal043A copper": ("Metal043A", 1.0, True, False, 1.0, 1.0),
    "Metal048A gold": ("Metal048A", 0.15 / GOLD_MEAN, True, False, 1.0, 1.0),
    "Metal051B black anodized #16181C": ("Metal051B", 1.0, True, True, 0.4, 1.0),
    "Metal051B black anodized #17191D": ("Metal051B", 1.0, True, True, 1.0, 1.0),
    "Metal051B display frame": ("Metal051B", 1.0, True, False, 1.0, 1.0),
    "Plastic006 seal collar": ("Plastic006", 0.19 / P6_MEAN, False, False, 1.0, 0.0),
    "Plastic006 black": ("Plastic006", 1.0, False, False, 1.0, 0.0),
    "Plastic006 molded housing": ("Plastic006", 0.35 / P6_MEAN, False, True, 0.4, 0.0),
    "Plastic012A LSR silicone": ("Plastic012A", 0.62 / P12_MEAN, False, False, 1.0, 0.0),
    "Plastic012A sweat pad": ("Plastic012A", 0.48 / P12_MEAN, False, False, 1.0, 0.0),
    "Plastic012A soft-touch latch": ("Plastic012A", 0.62 / P12_MEAN, False, False, 1.0, 0.0),
    "Plastic012A Tritan satin charcoal": ("Plastic012A", 0.42 / P12_MEAN, False, False, 1.0, 0.0),
    "Plastic012A matte polymer": ("Plastic012A", 1.0, False, False, 1.0, 0.0),
    "Metal029 matte black DLC steel": ("Metal029", 0.44 / 0.300, "const", True, 0.6, 0.78),   # PNG keeps 255 exact: no 0.987 JPEG bleed
    "Metal009 brushed steel": ("Metal009", 1.0, True, False, 1.0, 1.0),
    "Plastic014A orange": ("Plastic014A", 1.0, False, False, 1.0, 0.0),
}
def recipe(name):
    hits = [k for k in RECIPE if name.startswith(k)]; return RECIPE[max(hits, key=len)] if hits else None

png_cache = {}
def png(key, make):
    if key not in png_cache:
        b = io.BytesIO(); Image.fromarray(make()).save(b, "PNG", optimize=True); png_cache[key] = b.getvalue()
    return key
# one ORM per (set, metal, hp, rc), roughness baked at the group's largest scale; each material gets factor = own / max
groups = {}
for i, m in enumerate(M):
    r = recipe(m["name"])
    if r and "metallicRoughnessTexture" in m["pbrMetallicRoughness"]: groups.setdefault((r[0], r[2], r[3], r[4]), []).append((i, r))
img_keys = {}          # (material, slot) -> png key
for (n, metal, hp, rc), members in groups.items():
    smax = max(r[1] for _, r in members)
    def make(n=n, metal=metal, hp=hp, rc=rc, smax=smax):
        rl = load(n, "Roughness", "L"); r = highpass(rl) if hp else np.asarray(rl, float)
        r = (r.mean() + rc * (r - r.mean())) * smax
        mm = np.asarray(load(n, "Metalness", "L"), float) if metal is True else np.full_like(r, 255.0 if metal == "const" else 0.0)
        return np.stack([np.full_like(r, 255), np.clip(r, 0, 255), mm], -1).astype(np.uint8)
    key = png(f"{n}_orm_{metal}_{hp}_{rc}_{smax:.3f}", make)
    for i, r in members:
        img_keys[(i, "orm")] = key
        old_rf = M[i]["pbrMetallicRoughness"].get("roughnessFactor", 1.0)
        rf = old_rf * r[1] / smax
        if M[i]["name"].startswith("Plastic014A orange"): rf = 0.32 / 0.343      # brief: roughness 0.32 effective (texture mean 0.343)
        M[i]["pbrMetallicRoughness"]["roughnessFactor"] = round(float(rf), 4)
        M[i]["pbrMetallicRoughness"]["metallicFactor"] = float(r[5])
        log.append(f"mat {i} {M[i]['name']}: ORM {key} roughnessFactor {rf:.3f}")
for i, m in enumerate(M):
    r = recipe(m["name"])
    if r and "normalTexture" in m: img_keys[(i, "n")] = png(f"{r[0]}_n", lambda n=r[0]: np.asarray(load(n, "NormalGL")))

# ---------------------------------------------------------------- rebuild images / textures
old_img = lambda ti: J["images"][J["textures"][ti]["source"]]
def old_bytes(ti): im = old_img(ti); return bytes(views[im["bufferView"]]), im["mimeType"]
new_images = []; new_index = {}
def image_for(key, data, mime):
    if key not in new_index: new_images.append((data, mime)); new_index[key] = len(new_images) - 1
    return new_index[key]
oled = open(f"{ROOT}/ui/oled_01_telemetry.png", "rb").read()
for i, m in enumerate(M):
    pb = m["pbrMetallicRoughness"]
    if "baseColorTexture" in pb:
        ti = pb["baseColorTexture"]["index"]; pb["baseColorTexture"]["index"] = image_for(("bc", ti), *old_bytes(ti))
    if "metallicRoughnessTexture" in pb:
        k = img_keys[(i, "orm")]; idx = image_for(k, png_cache[k], "image/png")
        pb["metallicRoughnessTexture"]["index"] = idx; m["occlusionTexture"]["index"] = idx
    if "normalTexture" in m:
        k = img_keys[(i, "n")]; m["normalTexture"]["index"] = image_for(k, png_cache[k], "image/png")
    if "emissiveTexture" in m:
        m["emissiveTexture"]["index"] = image_for("oled_01", oled, "image/png")
J["images"] = [{"bufferView": add_view(d), "mimeType": mt} for d, mt in new_images]
J["textures"] = [{"sampler": 0, "source": k} for k in range(len(new_images))]

# ---------------------------------------------------------------- prune unused accessors / views, repack BIN
used_acc = set()
for me in J["meshes"]:
    for p in me["primitives"]:
        used_acc |= set(p["attributes"].values()); used_acc.add(p["indices"]) if "indices" in p else None
for an in J.get("animations", []):
    for s in an["samplers"]: used_acc |= {s["input"], s["output"]}
acc_map = {o: k for k, o in enumerate(sorted(used_acc))}
J["accessors"] = [J["accessors"][o] for o in sorted(used_acc)]
for me in J["meshes"]:
    for p in me["primitives"]:
        p["attributes"] = {a: acc_map[v] for a, v in p["attributes"].items()}
        if "indices" in p: p["indices"] = acc_map[p["indices"]]
for an in J.get("animations", []):
    for s in an["samplers"]: s["input"] = acc_map[s["input"]]; s["output"] = acc_map[s["output"]]
used_bv = sorted({a["bufferView"] for a in J["accessors"]} | {im["bufferView"] for im in J["images"]})
bv_map = {o: k for k, o in enumerate(used_bv)}
out_bin = bytearray(); new_bvs = []
for o in used_bv:
    bv = dict(J["bufferViews"][o]); data = views[o]
    out_bin += b"\0" * (-len(out_bin) % 4); bv["byteOffset"] = len(out_bin); bv["byteLength"] = len(data); out_bin += data
    new_bvs.append(bv)
out_bin += b"\0" * (-len(out_bin) % 4)
J["bufferViews"] = new_bvs; J["buffers"] = [{"byteLength": len(out_bin)}]
for a in J["accessors"]: a["bufferView"] = bv_map[a["bufferView"]]
for im in J["images"]: im["bufferView"] = bv_map[im["bufferView"]]

used_ext = set()
for m in M: used_ext |= set(m.get("extensions", {}))
J["extensionsUsed"] = sorted(used_ext)
J["asset"].setdefault("extras", {})["sbLaunchPatch"] = 1

js = json.dumps(J, separators=(",", ":")).encode(); js += b" " * (-len(js) % 4)
glb = struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(out_bin)) + struct.pack("<II", len(js), 0x4E4F534A) + js + struct.pack("<II", len(out_bin), 0x004E4942) + bytes(out_bin)
open(DST, "wb").write(glb)
print("\n".join(log))
print(f"images {len(J['images'])} ({sum(1 for i in J['images'] if i['mimeType'] == 'image/png')} PNG), extensionsUsed {J['extensionsUsed']}")
print(f"{SRC} ({len(raw):,} B) -> {DST} ({len(glb):,} B)")
