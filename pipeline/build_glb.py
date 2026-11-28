import trimesh, numpy as np, io, json, sys, os
from PIL import Image, ImageFilter
import pygltflib as G
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))   # repo root (web/)
TEX=f"{ROOT}/assets/tex"; GEO=f"{ROOT}/assets/geo"; UI=f"{ROOT}/ui"
OUT=sys.argv[1] if len(sys.argv)>1 else f"{ROOT}/build/SmartBottle.glb"; os.makedirs(os.path.dirname(OUT),exist_ok=True)
RES=1024
EXPLODE=[0,-64,-48,-32,-16,0,0,0,206,221.98,237.98,237.98,253.8,269.4,300.18,300.18,300.18,300.18,317.58,333.58,358.98,358.98]
PARTS={1:"Dock",2:"LSRBase",3:"Qi2Coil",4:"Spectrometer",5:"OuterShell",6:"BIAStrips",7:"SweatPad",8:"InnerVessel",
 9:"NeckRing",10:"SealCollar",11:"ORing",12:"SensorLens",13:"LidPCB",14:"LidBody",15:"FlipButton",16:"ButtonAccent",
 17:"LidLightRing",18:"DisplayModule",19:"DisplayGlass",20:"DisplayLightRing",21:"KnurlRing"}
def s2l(c): c=np.asarray(c,float); return np.where(c<=0.04045,c/12.92,((c+0.055)/1.055)**2.4)
def hexl(h): return list(s2l([int(h[i:i+2],16)/255 for i in (1,3,5)]))+[1.0]
# ---------------- images ----------------
images=[]; img_index={}
def jpg(arr_or_img,key):
    if key in img_index: return img_index[key]
    im=arr_or_img if isinstance(arr_or_img,Image.Image) else Image.fromarray(arr_or_img)
    b=io.BytesIO(); im.save(b,"JPEG",quality=88); images.append(b.getvalue()); img_index[key]=len(images)-1; return img_index[key]
def load(n,m,mode="RGB"): return Image.open(f"{TEX}/{n}_2K-JPG/{n}_2K-JPG_{m}.jpg").convert(mode).resize((RES,RES),Image.LANCZOS)
def highpass(im):
    a=np.asarray(im,float); lo=np.asarray(im.filter(ImageFilter.GaussianBlur(RES/24)),float)
    return Image.fromarray(np.clip(a-lo+a.reshape(-1,a.shape[-1] if a.ndim==3 else 1).mean(0).reshape((1,1,-1) if a.ndim==3 else ()),0,255).astype(np.uint8))
PNG_IDX=set()
def png(path):
    b=io.BytesIO(); Image.open(path).convert("RGB").save(b,"PNG"); images.append(b.getvalue()); PNG_IDX.add(len(images)-1); return len(images)-1
def color(n,hp=False): return jpg(highpass(load(n,"Color")) if hp else load(n,"Color"),n+"_c"+("_hp" if hp else ""))
def normal(n): return jpg(load(n,"NormalGL"),n+"_n")      # glTF = OpenGL (+Y) convention
def orm(n,rough_scale=1.0,metal=True,hp=False,rc=1.0):
    rl=load(n,"Roughness","L"); r=np.asarray(highpass(rl) if hp else rl,float); r=(r.mean()+rc*(r-r.mean()))*rough_scale
    m=np.asarray(load(n,"Metalness","L"),float) if metal is True else np.full_like(r,255.0 if metal=="const" else 0.0)
    a=np.stack([np.full_like(r,255),np.clip(r,0,255),m],-1).astype(np.uint8)
    return jpg(a,f"{n}_orm_{rough_scale:.3f}_{metal}_{hp}_{rc}")
P6_MEAN=0.249; P12_MEAN=0.395; GOLD_MEAN=0.090
# ---------------- materials ----------------
mats=[]; mat_index={}
def tex(i): return G.TextureInfo(index=i)
def mat(key, **kw):
    if key in mat_index: return mat_index[key]
    mats.append((key,kw)); mat_index[key]=len(mats)-1; return mat_index[key]
def textured(key,n,base_tex=True,factor=None,rough_scale=1.0,metal=True,rough_factor=1.0,metal_factor=1.0,ns=0.25,hp=False,rc=1.0,**ext):
    # ns = normal-map strength (user trick 2: 0.15-0.30; 0.10 on copper/gold)
    return mat(key,bc=color(n,hp) if base_tex else None,bcf=factor or [1,1,1,1],n=normal(n),orm=orm(n,rough_scale,metal,hp,rc),
               rf=rough_factor,mf=metal_factor if metal else 0.0,ns=ns,**ext)
def plain(key,hexc,metal,rough,**ext): return mat(key,bcf=hexl(hexc),mf=metal,rf=rough,**ext)
# accent tint: mean sRGB of Plastic014A -> 60% toward #FF5500
P12_SRGB=np.array([0.174,0.170,0.162])
def tint_to(hexc,mean_srgb):  # factor that moves the texture's mean colour onto hexc (keeps grain)
    t=np.array([int(hexc[i:i+2],16)/255 for i in (1,3,5)]); return list(np.clip(s2l(t)/s2l(mean_srgb),0,1))+[1.0]
M009_SRGB=np.array([0.573,0.583,0.596])
acc_mean=np.array([0.992,0.455,0.264]); acc_tgt=acc_mean+0.6*(np.array([1,1/3,0])-acc_mean)
acc_f=list(np.clip(s2l(acc_tgt)/s2l(acc_mean),0,1))+[1.0]
M={
 "copper":   lambda: textured("Metal043A copper r~0.16","Metal043A",ns=0.10,ao=True),
 "gold":     lambda: textured("Metal048A gold r0.15","Metal048A",rough_scale=0.15/GOLD_MEAN,ns=0.10,ao=True),
 "dock":     lambda: textured("Metal051B black anodized #16181C","Metal051B",base_tex=False,factor=hexl("#16181C"),hp=True,ns=0.15,rc=0.4),
 "knurl":    lambda: textured("Metal051B black anodized #17191D","Metal051B",base_tex=False,factor=hexl("#17191D"),hp=True,ns=0.2),
 "neck":     lambda: textured("Metal051B warm gunmetal #A5A098","Metal051B",factor=hexl("#A5A098")),
 "frame":    lambda: textured("Metal051B display frame","Metal051B"),
 "p006_019": lambda: textured("Plastic006 seal collar r0.19","Plastic006",rough_scale=0.19/P6_MEAN,metal=False),
 "p006":     lambda: textured("Plastic006 black","Plastic006",metal=False),
 "p006_035": lambda: textured("Plastic006 molded housing r0.35","Plastic006",rough_scale=0.35/P6_MEAN,metal=False,hp=True,ns=0.15,rc=0.4),
 "p012_lsr": lambda: textured("Plastic012A LSR silicone #1C1E22 r0.62 spec0.35","Plastic012A",factor=tint_to("#1C1E22",P12_SRGB),rough_scale=0.62/P12_MEAN,metal=False,spec=0.7),
 "p012_pad": lambda: textured("Plastic012A sweat pad TPU #181A1E r0.48","Plastic012A",factor=tint_to("#181A1E",P12_SRGB),rough_scale=0.48/P12_MEAN,metal=False),
 "p012_btn": lambda: textured("Plastic012A soft-touch latch #1C1E22 r0.62 spec0.35","Plastic012A",factor=tint_to("#1C1E22",P12_SRGB),rough_scale=0.62/P12_MEAN,metal=False,spec=0.7),
 "p012_lid": lambda: textured("Plastic012A Tritan satin charcoal #202226 r0.42","Plastic012A",factor=tint_to("#202226",P12_SRGB),rough_scale=0.42/P12_MEAN,metal=False),
 "p012":     lambda: textured("Plastic012A matte polymer","Plastic012A",metal=False),
 "p012_shell":lambda: textured("Plastic012A TEMP shell metallic0.80","Plastic012A",metal="const",metal_factor=0.80,hp=True,ns=0.2),
 # audit: JPEG chroma bleed lowers the constant metal channel to a mean of 0.987; 0.78/0.987 gives an effective mean of 0.78
 "dlc":      lambda: textured("Metal029 matte black DLC steel m0.78 r0.44","Metal029",rough_scale=0.44/0.300,metal="const",metal_factor=0.78/0.987,hp=True,ns=0.2,rc=0.6),
 "br_vessel":lambda: textured("Metal009 brushed steel vessel","Metal009",ns=0.25),
 "br_strip": lambda: textured("Metal009 brushed steel tint #9D9890","Metal009",factor=tint_to("#9D9890",M009_SRGB),ns=0.25),
 "br_neck":  lambda: textured("Metal009 brushed steel tint #A5A098","Metal009",factor=tint_to("#A5A098",M009_SRGB),ns=0.25),
 "orange":   lambda: textured("Plastic014A orange r0.28","Plastic014A",factor=acc_f,metal=False,rough_factor=0.28/0.343),
 # ---- parts with no material file supplied: factor-only placeholders ----
 "lsr":      lambda: plain("DEFAULT LSR silicone","#2A2C30",0,0.75),
 "steel_br": lambda: plain("DEFAULT 304 steel brushed","#B8BABC",1,0.32),
 "steel_po": lambda: plain("DEFAULT 316L steel polished","#C8CACC",1,0.14),
 "oring":    lambda: plain("DEFAULT silicone O-ring","#3A3D42",0,0.6),
 "optic":    lambda: plain("DEFAULT optical PC clear","#FFFFFF",0,0.05,trans=1.0,ior=1.586),
 "tritan":   lambda: plain("DEFAULT Tritan matte black","#141518",0,0.55),
 "softtouch":lambda: plain("DEFAULT PC/ABS soft-touch","#1C1D20",0,0.7),
 "diffuser": lambda: plain("Frosted light blade cyan #00E5FF x3.5","#00E5FF",0,0.35,trans=1.0,ior=1.58,emis=hexl("#00E5FF")[:3],emis_str=3.5),
 "strip":    lambda: plain("DEFAULT BIA strip gunmetal #9D9890 (brushed file pending)","#9D9890",1,0.30),
 "amoled":   lambda: plain("DEFAULT AMOLED panel (off)","#050607",0,0.15),
 # architectural glass: no refraction/transmission so the OLED under it stays sharp in WebGL
 "glass":    lambda: mat("Sapphire architectural glass a0.12 r0.02 clearcoat1",bcf=hexl("#E6EAEE")[:3]+[0.12],mf=0.0,rf=0.02,alpha="BLEND",clearcoat=1.0),
 "amoled_ui":lambda: mat("AMOLED #000000 + telemetry UI (emissive)",bcf=[0,0,0,1],mf=0.0,rf=0.15,emis=[1,1,1],emis_tex=png(f"{UI}/oled_hero_ui.png"),emis_str=1.6),
}
TILE={"copper":30,"gold":20,"dock":60,"knurl":40,"neck":40,"frame":40,"p006":60,"p006_019":60,"p006_035":40,"orange":30,
 "p012_lsr":100,"p012_btn":100,"p012_lid":100,"p012":100,"p012_shell":100,"p012_pad":100,"dlc":30,"br_vessel":60,"br_strip":40,"br_neck":40,"amoled_ui":"decal"}
BOX_PARTS={1,4,5,13,14,21}; BOX_TILE=30   # fix 1: box projection + finer tiling on these parts   # 012A: user rule 1 m / 6-12 -> ~100 mm
REGIONS={  # file -> (part, region label, material key)
 "P1":(1,"anodized","dock"),"P2":(2,"silicone","p012_lsr"),"P3_1":(3,"copper_winding","copper"),"P3_2":(3,"ferrite_shield","p006"),
 "P4_1":(4,"housing","p006_035"),"P4_2":(4,"probe_pins","gold"),"P4_3":(4,"lens","optic"),"P5":(5,"shell","dlc"),
 "P6":(6,"electrodes","br_strip"),"P7_1":(7,"pad","p012_pad"),"P7_2":(7,"micro_electrodes","gold"),"P8":(8,"vessel","br_vessel"),
 "P9":(9,"ring","br_neck"),"P10":(10,"collar","p006_019"),"P11":(11,"oring","p012"),"P12":(12,"lens","optic"),
 "P13_1":(13,"board","p006_035"),"P13_2":(13,"enig_gold","gold"),"P14":(14,"body","p012_lid"),"P15":(15,"button","p012_btn"),
 "P16":(16,"accent","orange"),"P17":(17,"light_ring","diffuser"),"P18_1":(18,"amoled_panel","amoled_ui"),"P18_2":(18,"frame","frame"),
 "P19":(19,"glass","glass"),"P20":(20,"light_ring","diffuser"),"P21":(21,"bezel","knurl")}
# ---------------- geometry ----------------
def corner_normals(m,angle=np.radians(30)):
    fn=m.face_normals; fa=m.area_faces; vf=m.vertex_faces  # (V,maxdeg) padded -1
    F=m.faces; out=np.zeros((len(F),3,3))
    cosA=np.cos(angle)
    for c in range(3):
        nb=vf[F[:,c]]                      # (Fn,deg)
        valid=nb>=0; nbi=np.where(valid,nb,0)
        dots=np.einsum('fdk,fk->fd',fn[nbi],fn)
        w=np.where(valid&(dots>=cosA),fa[nbi],0.0)
        acc=np.einsum('fd,fdk->fk',w,fn[nbi])
        acc=np.where(np.linalg.norm(acc,axis=1,keepdims=True)<1e-12,fn,acc)
        # audit: zero-area faces have fn=0 -> borrow the area-weighted neighbour normal, else +Z
        allw=np.einsum('fd,fdk->fk',np.where(valid,fa[nbi],0.0),fn[nbi])
        acc=np.where(np.linalg.norm(acc,axis=1,keepdims=True)<1e-12,allw,acc)
        acc=np.where(np.linalg.norm(acc,axis=1,keepdims=True)<1e-12,[0.0,0.0,1.0],acc)
        out[:,c]=acc/np.linalg.norm(acc,axis=1,keepdims=True)
    return out
def box_uvs(m,T):
    P=m.vertices[m.faces]; a=np.argmax(np.abs(m.face_normals),1); uv=np.zeros((len(m.faces),3,2))
    for ax,(u,v) in {0:(1,2),1:(0,2),2:(0,1)}.items():
        s=a==ax; uv[s,:,0]=P[s][:,:,u]/T; uv[s,:,1]=P[s][:,:,v]/T
    return uv
def corner_uvs(m,T):
    P=m.vertices[m.faces]; n=m.face_normals; uv=np.zeros((len(m.faces),3,2))
    top=np.abs(n[:,2])>=0.7
    uv[top]=P[top][:,:,:2]/T
    side=~top; Ps=P[side]; c=Ps.mean(1)
    th_c=np.arctan2(c[:,1],c[:,0]); th=np.arctan2(Ps[:,:,1],Ps[:,:,0])
    d=(th-th_c[:,None]+np.pi)%(2*np.pi)-np.pi; r=np.hypot(c[:,0],c[:,1])
    uv[side,:,0]=((th_c[:,None]+d)*np.maximum(r,1.0)[:,None])/T
    uv[side,:,1]=Ps[:,:,2]/T
    return uv
R=np.array([[1,0,0],[0,0,1],[0,-1,0]],float)   # Z-up mm -> Y-up (glTF), front -Y -> +Z
FIB=None
def hemi_ao(P,N,occ,dist=0.003,nr=32,floor=0.35):
    global FIB
    if FIB is None:
        i=np.arange(nr)+0.5; z=i/nr; r=np.sqrt(1-z*z); a=i*np.pi*(3-np.sqrt(5)); FIB=np.stack([r*np.cos(a),r*np.sin(a),z],1)
    up=np.where(np.abs(N[:,1:2])<0.9,[[0,1,0]],[[1,0,0]]); t=np.cross(N,up); t/=np.linalg.norm(t,axis=1,keepdims=True); b=np.cross(N,t)
    D=(FIB[None,:,0:1]*t[:,None]+FIB[None,:,1:2]*b[:,None]+FIB[None,:,2:3]*N[:,None]).reshape(-1,3)
    O=np.repeat(P+N*2e-5,nr,0)
    loc,ir,_=occ.ray.intersects_location(O,D,multiple_hits=False)
    hit=np.zeros(len(O),bool); hit[ir[np.linalg.norm(loc-O[ir],axis=1)<dist]]=True
    occl=hit.reshape(-1,nr).mean(1); ao=1-(1-floor)*occl
    return np.repeat(ao[:,None],3,1).astype(np.float32)
def decal_uvs(m):
    P=m.vertices[m.faces]; lo,hi=m.bounds[0],m.bounds[1]; D=max(hi[0]-lo[0],hi[1]-lo[1]); cx,cy=(lo[:2]+hi[:2])/2
    return np.stack([(P[:,:,0]-cx)/D+0.5,0.5-(P[:,:,1]-cy)/D],-1)
def build_prim(path,T,box=False,angle=30):
    m=trimesh.load(path,process=False); m.merge_vertices(); f=m.faces; m.update_faces((f[:,0]!=f[:,1])&(f[:,1]!=f[:,2])&(f[:,0]!=f[:,2])); m.remove_unreferenced_vertices()  # audit: drop only collapsed faces; area filter opened holes in P13_2
    N=corner_normals(m,np.radians(angle))
    if T=="decal": UV=decal_uvs(m)
    else: UV=(box_uvs(m,T) if box else corner_uvs(m,T)) if T else np.zeros((len(m.faces),3,2))
    P=m.vertices[m.faces].reshape(-1,3)@R.T*0.001; N=N.reshape(-1,3)@R.T; UV=UV.reshape(-1,2)
    key=np.hstack([np.round(P,7),np.round(N,4),np.round(UV,5)])
    _,first,inv=np.unique(key,axis=0,return_index=True,return_inverse=True)
    P,N,UV,I=P[first],N[first],UV[first],inv.reshape(-1)
    F=I.reshape(-1,3); e1=P[F[:,1]]-P[F[:,0]]; e2=P[F[:,2]]-P[F[:,0]]
    d1=UV[F[:,1]]-UV[F[:,0]]; d2=UV[F[:,2]]-UV[F[:,0]]
    det=d1[:,0]*d2[:,1]-d2[:,0]*d1[:,1]; det=np.where(np.abs(det)<1e-12,1e-12,det)
    t=(e1*d2[:,1:2]-e2*d1[:,1:2])/det[:,None]; b=(e2*d1[:,0:1]-e1*d2[:,0:1])/det[:,None]
    Tg=np.zeros_like(P); Bg=np.zeros_like(P)
    for c in range(3): np.add.at(Tg,F[:,c],t); np.add.at(Bg,F[:,c],b)
    Tg=Tg-N*np.sum(N*Tg,1,keepdims=True); ln=np.linalg.norm(Tg,axis=1,keepdims=True)
    fallback=np.cross(N,np.where(np.abs(N[:,1:2])<0.9,[0,1,0],[1,0,0])); fallback/=np.linalg.norm(fallback,axis=1,keepdims=True)
    Tg=np.where(ln<1e-9,fallback,Tg/np.maximum(ln,1e-12))
    w=np.where(np.sum(np.cross(N,Tg)*Bg,1)<0,-1.0,1.0)
    TAN=np.hstack([Tg,w[:,None]])
    return P.astype(np.float32),N.astype(np.float32),UV.astype(np.float32),I.astype(np.uint32),TAN.astype(np.float32)
# ---------------- assemble glTF ----------------
blob=bytearray(); views=[]; accs=[]
def add_view(data,target=None):
    while len(blob)%4: blob.append(0)
    off=len(blob); blob.extend(data); views.append(G.BufferView(buffer=0,byteOffset=off,byteLength=len(data),target=target)); return len(views)-1
def add_acc(arr,ctype,typ,target,minmax=False):
    v=add_view(arr.tobytes(),target)
    a=G.Accessor(bufferView=v,componentType=ctype,count=len(arr),type=typ)
    if minmax: a.min=arr.min(0).tolist(); a.max=arr.max(0).tolist()
    accs.append(a); return len(accs)-1
gl=G.GLTF2(asset=G.Asset(version="2.0",generator="SmartBottle material pipeline"),scene=0)
meshes=[]; nodes=[]; report=[]
part_prims={k:[] for k in PARTS}
def part_occluder(k):
    ms=[trimesh.load(f"{GEO}/{f}.stl",process=False) for f,(kk,_,_) in REGIONS.items() if kk==k]
    m=trimesh.util.concatenate(ms); m.vertices=m.vertices@R.T*0.001; return m
for f,(k,label,mk) in REGIONS.items():
    mi=M[mk](); T=TILE.get(mk); box=k in BOX_PARTS and T is not None
    if box and mk not in ("gold","dlc"): T=BOX_TILE
    P,N,UV,I,TAN=build_prim(f"{GEO}/{f}.stl",T,box,angle=10 if k==5 else 30)
    attrs=G.Attributes(POSITION=add_acc(P,G.FLOAT,G.VEC3,G.ARRAY_BUFFER,True),NORMAL=add_acc(N,G.FLOAT,G.VEC3,G.ARRAY_BUFFER))
    if mats[mi][1].get("ao"):
        C=hemi_ao(P.astype(float),N.astype(float),part_occluder(k)); attrs.COLOR_0=add_acc(C,G.FLOAT,G.VEC3,G.ARRAY_BUFFER)
        print("AO",f,"verts",len(C),"min %.2f mean %.2f"%(C[:,0].min(),C[:,0].mean()))
    if T: attrs.TEXCOORD_0=add_acc(UV,G.FLOAT,G.VEC2,G.ARRAY_BUFFER); (setattr(attrs,'TANGENT',add_acc(TAN,G.FLOAT,G.VEC4,G.ARRAY_BUFFER)) if mats[mi][1].get('n') is not None else None)  # audit: tangents only with a normal map
    part_prims[k].append(G.Primitive(attributes=attrs,indices=add_acc(I,G.UNSIGNED_INT,G.SCALAR,G.ELEMENT_ARRAY_BUFFER),material=mi))
    report.append((f,k,label,mats[mi][0],len(I)//3,len(P),T))
child=[]
for k,name in PARTS.items():
    meshes.append(G.Mesh(name=f"P{k}_{name}",primitives=part_prims[k]))
    nodes.append(G.Node(name=f"P{k}_{name}",mesh=len(meshes)-1,translation=[0,0,0],
        extras={"part":k,"explode_offset_m":EXPLODE[k]*0.001,"regions":[r[2] for r in report if r[1]==k]}))
    child.append(len(nodes)-1)
nodes.append(G.Node(name="SmartBottle",children=child)); gl.scenes=[G.Scene(name="SmartBottle",nodes=[len(nodes)-1])]
# Explode animation: 0 s assembled -> 2 s exploded (+Y = bottle up)
times=add_acc(np.array([[0.0],[2.0]],np.float32),G.FLOAT,G.SCALAR,None,True)
samplers=[];channels=[]
for k in PARTS:
    if EXPLODE[k]==0: continue
    out=add_acc(np.array([[0,0,0],[0,EXPLODE[k]*0.001,0]],np.float32),G.FLOAT,G.VEC3,None)
    samplers.append(G.AnimationSampler(input=times,output=out,interpolation="LINEAR"))
    channels.append(G.AnimationChannel(sampler=len(samplers)-1,target=G.AnimationChannelTarget(node=k-1,path="translation")))
gl.animations=[G.Animation(name="Explode",samplers=samplers,channels=channels)]
# textures + materials
gl.samplers=[G.Sampler(magFilter=9729,minFilter=9987,wrapS=10497,wrapT=10497)]
for ii,im in enumerate(images): gl.images.append(G.Image(bufferView=add_view(im),mimeType="image/png" if ii in PNG_IDX else "image/jpeg"))
gl.textures=[G.Texture(sampler=0,source=i) for i in range(len(images))]
used=set()
for key,kw in mats:
    pbr=G.PbrMetallicRoughness(baseColorFactor=[float(x) for x in kw["bcf"]],metallicFactor=float(kw["mf"]),roughnessFactor=float(kw["rf"]))
    m=G.Material(name=key,pbrMetallicRoughness=pbr,doubleSided=False)
    if kw.get("bc") is not None: pbr.baseColorTexture=tex(kw["bc"])
    if kw.get("orm") is not None: pbr.metallicRoughnessTexture=tex(kw["orm"]); m.occlusionTexture=G.OcclusionTextureInfo(index=kw["orm"])
    if kw.get("n") is not None: m.normalTexture=G.NormalMaterialTexture(index=kw["n"],scale=float(kw.get("ns",1.0)))
    ext={}
    if "spec" in kw: ext["KHR_materials_specular"]={"specularFactor":kw["spec"]}   # Blender Specular 0.35 ~ F0 0.028 = 0.7 x default
    if "trans" in kw: ext["KHR_materials_transmission"]={"transmissionFactor":kw["trans"]}; ext["KHR_materials_ior"]={"ior":kw["ior"]}
    if "emis" in kw: m.emissiveFactor=[float(x) for x in kw["emis"]]
    if "emis_tex" in kw: m.emissiveTexture=tex(kw["emis_tex"])
    if "emis_str" in kw: ext["KHR_materials_emissive_strength"]={"emissiveStrength":kw["emis_str"]}
    if "clearcoat" in kw: ext["KHR_materials_clearcoat"]={"clearcoatFactor":kw["clearcoat"],"clearcoatRoughnessFactor":0.0}
    if "alpha" in kw: m.alphaMode=kw["alpha"]
    if ext: m.extensions=ext; used|=set(ext)
    gl.materials.append(m)
gl.extensionsUsed=sorted(used)
gl.meshes=meshes; gl.nodes=nodes; gl.accessors=accs; gl.bufferViews=views
gl.buffers=[G.Buffer(byteLength=len(blob))]; gl.set_binary_blob(bytes(blob))
gl.save_binary(OUT)
print("GLB",OUT,os.path.getsize(OUT)//1024,"KB; images",len(images),"materials",len(mats),"tris",sum(r[4] for r in report))
for r in report: print(r)
