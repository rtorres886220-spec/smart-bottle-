import trimesh, numpy as np, json, sys
m = trimesh.load(sys.argv[1], process=False)
m.merge_vertices()  # weld exact duplicates only
REG=[[1,0],[2,0],[3,1],[3,2],[4,1],[4,2],[4,3],[5,0],[6,0],[7,1],[7,2],[8,0],[9,0],[10,0],[11,0],[12,0],[13,1],[13,2],[14,0],[15,0],[16,0],[17,0],[18,1],[18,2],[19,0],[20,0],[21,0]]
c = m.triangles_center
cell = (np.round(c[:,0]/150).astype(int) + 6*np.round(c[:,1]/150).astype(int))
out={}
for i,(k,s) in enumerate(REG):
    f = np.where(cell==i)[0]
    sub = m.submesh([f], append=True)
    sub.apply_translation([-(i%6)*150, -(i//6)*150, 0])
    name=f"P{k}" + (f"_{s}" if s else "")
    sub.export(f"geo/{name}.stl")
    out[name]=dict(tris=len(f), watertight=bool(sub.is_watertight), vol=round(float(sub.volume),2),
                   zmin=round(float(sub.bounds[0,2]),2), zmax=round(float(sub.bounds[1,2]),2),
                   rmax=round(float(np.hypot(sub.vertices[:,0],sub.vertices[:,1]).max()),2))
print("unassigned", int((cell<0).sum()+(cell>=len(REG)).sum()), "total", len(m.faces))
for k,v in out.items(): print(k, v)
