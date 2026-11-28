# GLB -> split glTF for the artifact preview: <out>/SmartBottle.gltf.json + SmartBottle.buf.wasm + tex/tNN.*
# (the artifact host's CSP blocks data:/blob: fetches, so buffer and textures must be separate same-origin files).
# Usage: python3 pipeline/glb2ext.py SmartBottle.glb preview
import os
import subprocess
import sys

import pygltflib

glb, out = sys.argv[1], sys.argv[2]
g = pygltflib.GLTF2().load(glb)
g.convert_buffers(pygltflib.BufferFormat.DATAURI)
tmp = os.path.join(out, "_embedded.gltf.json")
g.save_json(tmp)
try:
    subprocess.check_call([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), "split_ext.py"), tmp, out])
finally:
    os.remove(tmp)
