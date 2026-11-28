import sys,subprocess,pygltflib,os
glb,out=sys.argv[1],sys.argv[2]
g=pygltflib.GLTF2().load(glb); g.convert_buffers(pygltflib.BufferFormat.DATAURI)
tmp=out+'/_embedded.gltf.json'; g.save_json(tmp)
subprocess.check_call([sys.executable,os.path.join(os.path.dirname(__file__),'split_ext.py'),tmp,out]); os.remove(tmp)
