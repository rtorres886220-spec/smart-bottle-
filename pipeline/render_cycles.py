# Pass 9 Blender Cycles showcase renderer (bpy module). Usage:
#   python3 render_cycles.py <glb> <hdr> <outdir> <shots comma list|all> <samples> <scale%>
import bpy, sys, math, os
from mathutils import Vector
GLB, HDR, OUT, SHOTS, SPP, PCT = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], int(sys.argv[5]), int(sys.argv[6])
os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=GLB)
sc = bpy.context.scene
BOX_PARTS = set() if os.environ.get("NOBOX") else {1, 4, 5, 13, 14, 21}; BOX_SCALE = 10.0      # Object coords (m) x10 -> 100 mm tile
BEVEL_PARTS = set() if os.environ.get("NOBEVEL") else {1, 2, 5, 6, 7, 9, 14, 15, 21}
part_of = {}
for o in sc.objects:
    if o.type == 'MESH':
        k = o.get("part") or (o.parent.get("part") if o.parent else None)
        if k is None:
            import re; m = re.match(r"P(\d+)", o.name); k = int(m.group(1)) if m else 0
        for s in o.material_slots:
            if s.material: part_of.setdefault(s.material.name, set()).add(int(k))
def srgb(h): 
    c = [int(h[i:i+2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c] + [1]
done = []
for m in bpy.data.materials:
    if not m.use_nodes: continue
    nt = m.node_tree; N = nt.nodes; L = nt.links
    bsdf = next((n for n in N if n.type == 'BSDF_PRINCIPLED'), None)
    if bsdf is None: continue
    parts = part_of.get(m.name, set()); name = m.name
    # Task 3.3: Object coords -> Mapping x10 -> Box projection (blend 0.25), normal 0.2
    if parts & BOX_PARTS and "AMOLED" not in name:
        tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (BOX_SCALE,) * 3
        L.new(tc.outputs['Object'], mp.inputs['Vector'])
        for n in list(N):
            if n.type == 'TEX_IMAGE':
                n.projection = 'BOX'; n.projection_blend = 0.25
                for l in list(n.inputs['Vector'].links): L.remove(l)
                L.new(mp.outputs['Vector'], n.inputs['Vector'])
        for n in N:
            if n.type == 'NORMAL_MAP': n.inputs['Strength'].default_value = 0.2
        done.append(("box", name))
    # Task 3.4: Bevel shader 0.25 mm, 4 samples, chained after the normal map
    if parts & BEVEL_PARTS:
        bv = N.new('ShaderNodeBevel'); bv.samples = 4; bv.inputs['Radius'].default_value = 0.00025
        src = bsdf.inputs['Normal'].links[0].from_socket if bsdf.inputs['Normal'].links else None
        if src: L.new(src, bv.inputs['Normal'])
        L.new(bv.outputs['Normal'], bsdf.inputs['Normal']); done.append(("bevel", name))
    if "light blade" in name or "light ring" in name.lower():
        bsdf.inputs['Base Color'].default_value = srgb("#00E5FF"); bsdf.inputs['Roughness'].default_value = 0.35
        bsdf.inputs['Transmission Weight'].default_value = 1.0; bsdf.inputs['IOR'].default_value = 1.58
        bsdf.inputs['Emission Color'].default_value = srgb("#00E5FF"); bsdf.inputs['Emission Strength'].default_value = 3.5
        done.append(("blade", name))
    if "Sapphire" in name:
        # Architectural glass: no refraction, so the emissive UI under it is not smeared.
        # mix(Transparent, Glossy r0.01) with factor 0.1 + 0.9 * LayerWeight(0.08).Fresnel
        out = next(n for n in N if n.type == 'OUTPUT_MATERIAL')
        tr = N.new('ShaderNodeBsdfTransparent'); gl = N.new('ShaderNodeBsdfGlossy'); gl.inputs['Roughness'].default_value = 0.01
        lw = N.new('ShaderNodeLayerWeight'); lw.inputs['Blend'].default_value = 0.08
        mr = N.new('ShaderNodeMath'); mr.operation = 'MULTIPLY_ADD'; mr.inputs[1].default_value = 0.9; mr.inputs[2].default_value = 0.1
        mx = N.new('ShaderNodeMixShader')
        # reflect on the front face of camera rays only; the back face and secondary rays pass straight through
        # (otherwise the glass bottom mirrors the screen and leaves ghost text on it)
        geo = N.new('ShaderNodeNewGeometry'); lpth = N.new('ShaderNodeLightPath')
        front = N.new('ShaderNodeMath'); front.operation = 'SUBTRACT'; front.inputs[0].default_value = 1.0
        g1 = N.new('ShaderNodeMath'); g1.operation = 'MULTIPLY'; g2 = N.new('ShaderNodeMath'); g2.operation = 'MULTIPLY'
        L.new(geo.outputs['Backfacing'], front.inputs[1]); L.new(lw.outputs['Fresnel'], mr.inputs[0])
        L.new(mr.outputs[0], g1.inputs[0]); L.new(front.outputs[0], g1.inputs[1])
        L.new(g1.outputs[0], g2.inputs[0]); L.new(lpth.outputs['Is Camera Ray'], g2.inputs[1]); L.new(g2.outputs[0], mx.inputs['Fac'])
        L.new(tr.outputs[0], mx.inputs[1]); L.new(gl.outputs[0], mx.inputs[2]); L.new(mx.outputs[0], out.inputs['Surface'])
        done.append(("sapphire-arch", name))
    if "AMOLED" in name and "UI" in name.upper():
        bsdf.inputs['Base Color'].default_value = (0, 0, 0, 1)
        for l in list(bsdf.inputs['Base Color'].links): L.remove(l)
        bsdf.inputs['Emission Strength'].default_value = 1.6; done.append(("oled", name))
print("MATERIAL EDITS", done)
# Render-only: the sapphire's underside is coplanar with the AMOLED top (both y 254.2 mm), so rays crossing the
# shared plane skip the screen face and hit its stretched side wall (vertical streaks). Lift the glass 0.02 mm
# in this Blender scene only; GLB/SCAD dimensions are unchanged.
for o in sc.objects:
    if o.type == 'MESH' and any(sl.material and "Sapphire" in sl.material.name for sl in o.material_slots):
        o.delta_location.z += 0.00002                        # delta: the explode animation overwrites location
        sc.frame_set(0); bpy.context.view_layer.update()
        print("GLASS LIFT 0.02 mm", o.name, "world min z", min((o.matrix_world @ v.co).z for v in o.data.vertices))
# Shade smooth with stored custom normals (glTF split normals at 30/10 deg creases) are kept as imported.

# ---------------- world: dark HDRI 0.35 for lighting, #08090B seen by camera ----------------
w = bpy.data.worlds.new("Studio"); sc.world = w; w.use_nodes = True; wn = w.node_tree.nodes; wl = w.node_tree.links
for n in list(wn): wn.remove(n)
env = wn.new('ShaderNodeTexEnvironment'); env.image = bpy.data.images.load(HDR)
bg = wn.new('ShaderNodeBackground'); bg.inputs['Strength'].default_value = 0.35; wl.new(env.outputs['Color'], bg.inputs['Color'])
bgc = wn.new('ShaderNodeBackground'); bgc.inputs['Color'].default_value = srgb("#08090B")
lp = wn.new('ShaderNodeLightPath'); mix = wn.new('ShaderNodeMixShader'); outn = wn.new('ShaderNodeOutputWorld')
wl.new(lp.outputs['Is Camera Ray'], mix.inputs[0]); wl.new(bg.outputs[0], mix.inputs[1]); wl.new(bgc.outputs[0], mix.inputs[2]); wl.new(mix.outputs[0], outn.inputs[0])

# ---------------- shadow-catcher floor ----------------
bpy.ops.mesh.primitive_plane_add(size=6, location=(0, 0, -0.011)); floor = bpy.context.object; floor.is_shadow_catcher = True

# ---------------- lights: two vertical strip softboxes behind-left/right + overhead diffuser ----------------
def area(name, loc, size, power, shape='RECTANGLE', target=(0, 0, 0.13)):
    d = bpy.data.lights.new(name, 'AREA'); d.shape = shape; d.energy = power * float(os.environ.get("LSCALE", "1"))
    if shape == 'RECTANGLE': d.size, d.size_y = size
    else: d.size = size[0]
    o = bpy.data.objects.new(name, d); sc.collection.objects.link(o); o.location = loc
    dvec = Vector(target) - Vector(loc); o.rotation_euler = dvec.to_track_quat('-Z', 'Y').to_euler(); return o
area("StripL", (-0.30, 0.17, 0.17), (0.035, 0.42), 4.0)
area("StripR", (0.30, 0.17, 0.17), (0.035, 0.42), 4.0)
area("Overhead", (0, -0.05, 0.62), (0.30, 0.30), 0.7, 'DISK', target=(0, 0, 0.24))
area("Fill", (0.0, -0.9, 0.25), (0.5, 0.5), 0.25, target=(0, 0, 0.15))

# ---------------- render settings ----------------
sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.device = 'CPU'; cy.samples = SPP
cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.use_adaptive_sampling = True
cy.max_bounces = 12; cy.transmission_bounces = 12; cy.glossy_bounces = 6
sc.render.film_transparent = True; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
sc.render.resolution_percentage = PCT
cam_d = bpy.data.cameras.new("Cam"); cam = bpy.data.objects.new("Cam", cam_d); sc.collection.objects.link(cam); sc.camera = cam

def place(target, dist, elev, az, lens, res):
    cam_d.lens = lens; sc.render.resolution_x, sc.render.resolution_y = res
    e, a = math.radians(elev), math.radians(az)
    t = Vector(target); cam.location = t + dist * Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
    cam.rotation_euler = (t - cam.location).to_track_quat('-Z', 'Y').to_euler()

fps = sc.render.fps; EXPL = int(round(2.0 * fps))
SH = {
 "01_Hero_Full_Body":        dict(frame=0,    target=(0, 0, 0.122), dist=0.80, elev=30, az=-18, lens=85,  res=(1600, 2000)),
 "02_Cap_OLED_Macro":        dict(frame=0,    target=(0, 0.004, 0.226), dist=0.26, elev=45, az=-8, lens=100, res=(2048, 2048)),
 "03_Exploded_Assembly":     dict(frame=EXPL, target=(0, 0, 0.272), dist=1.86, elev=14, az=-28, lens=85, res=(1300, 2000)),
 "04_Base_Internals_Macro":  dict(frame=EXPL, target=(0, 0, -0.022), dist=0.36, elev=22, az=-22, lens=85, res=(1800, 1500)),
}
for name, p in SH.items():
    if SHOTS != "all" and name[:2] not in SHOTS.split(","): continue
    cam_d.dof.use_dof = False                                # no depth of field: everything incl. #19 in focus
    sc.frame_set(p["frame"]); floor.location.z = -0.011 if p["frame"] == 0 else -0.0755; place(p["target"], p["dist"], p["elev"], p["az"], p["lens"], p["res"])
    sc.render.filepath = f"{OUT}/{name}_rgba.png"; bpy.ops.render.render(write_still=True); print("RENDERED", name)
