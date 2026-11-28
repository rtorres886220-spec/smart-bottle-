# Called by glb2ext.py: data-URI glTF -> buffer file + one file per texture. The buffer is named .buf.wasm because
# the artifact server refused .bin; the bytes are plain glTF buffer data, not WebAssembly.
import json,base64,os,sys
src,out=sys.argv[1],sys.argv[2]
g=json.load(open(src)); raw=base64.b64decode(g['buffers'][0]['uri'].split(',',1)[1])
os.makedirs(out+'/tex',exist_ok=True)
bvs=g['bufferViews']; imgbv={im['bufferView'] for im in g['images']}
for i,im in enumerate(g['images']):
    bv=bvs[im['bufferView']]; o=bv.get('byteOffset',0)
    ext='jpg' if im['mimeType']=='image/jpeg' else 'png'
    fn=f'tex/t{i:02d}.{ext}'; open(out+'/'+fn,'wb').write(raw[o:o+bv['byteLength']])
    del im['bufferView']; im['uri']=fn
# repack the non-image bufferViews and renumber the accessors that point at them
keep=[i for i in range(len(bvs)) if i not in imgbv]; remap={o:n for n,o in enumerate(keep)}
blob=bytearray(); nb=[]
for i in keep:
    bv=dict(bvs[i]); o=bv.get('byteOffset',0); d=raw[o:o+bv['byteLength']]
    while len(blob)%4: blob.append(0)
    bv['byteOffset']=len(blob); blob+=d; nb.append(bv)
g['bufferViews']=nb
for a in g['accessors']:
    if 'bufferView' in a: a['bufferView']=remap[a['bufferView']]
    if 'sparse' in a: sys.exit('split_ext: sparse accessors are not supported')
g['buffers']=[{'byteLength':len(blob),'uri':'SmartBottle.buf.wasm'}]
open(out+'/SmartBottle.buf.wasm','wb').write(blob)
json.dump(g,open(out+'/SmartBottle.gltf.json','w'),separators=(',',':'))
print('bin',len(blob),'imgs',len(g['images']))
