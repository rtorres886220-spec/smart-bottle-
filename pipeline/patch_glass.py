# Patch materials + OLED texture in an existing GLB without touching geometry.
# Usage: python3 patch_glass.py <in.glb> <oled_hero_ui.png> <out.glb>
import sys, io, pygltflib as G
src, png, out = sys.argv[1:4]
g = G.GLTF2().load(src); blob = bytearray(g.binary_blob())
mats = {m.name: i for i, m in enumerate(g.materials)}
def find(sub): return next(i for n, i in mats.items() if sub in n)
gi, oi, bi = find("Sapphire"), find("AMOLED"), find("light blade")
m = g.materials[gi]
m.name = "Sapphire architectural glass a0.12 r0.02 clearcoat1"
m.pbrMetallicRoughness.baseColorFactor = [0.7912979403326302, 0.8227857543962835, 0.8549926081242337, 0.12]
m.pbrMetallicRoughness.roughnessFactor = 0.02; m.pbrMetallicRoughness.metallicFactor = 0.0
m.alphaMode = "BLEND"; m.extensions = {"KHR_materials_clearcoat": {"clearcoatFactor": 1.0, "clearcoatRoughnessFactor": 0.0}}
g.materials[oi].extensions["KHR_materials_emissive_strength"]["emissiveStrength"] = 1.6
b = g.materials[bi]; b.name = "Frosted light blade cyan #00E5FF x3.5"; b.extensions["KHR_materials_emissive_strength"]["emissiveStrength"] = 3.5
# swap the OLED emissive image: rebuild the blob with the new PNG appended in place of the old view
img = g.images[g.textures[g.materials[oi].emissiveTexture.index].source]
new = open(png, "rb").read(); old_bv = img.bufferView
chunks = []; off = 0
for i, v in enumerate(g.bufferViews):
    data = new if i == old_bv else bytes(blob[(v.byteOffset or 0):(v.byteOffset or 0) + v.byteLength])
    pad = (-off) % 4; chunks.append(b"\0" * pad); off += pad
    v.byteOffset = off; v.byteLength = len(data); chunks.append(data); off += len(data)
nb = b"".join(chunks); nb += b"\0" * ((-len(nb)) % 4)
g.buffers[0].byteLength = len(nb); g.set_binary_blob(nb)
used = set(g.extensionsUsed or []); used.add("KHR_materials_clearcoat")
if not any("KHR_materials_transmission" in (x.extensions or {}) for x in g.materials): used.discard("KHR_materials_transmission")
g.extensionsUsed = sorted(used); g.save_binary(out)
print("patched", gi, oi, bi, "img", old_bv, len(new), "->", out)
