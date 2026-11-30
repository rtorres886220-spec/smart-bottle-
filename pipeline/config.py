# Look constants shared by build_glb.py (web model) and render_cycles.py (Cycles renders),
# so the GLB and the renders cannot drift apart. Change a value here, then rebuild both.
RING_HEX = "#00E5FF"     # #17 / #20 cyan light blades
RING_EMISSION = 3.5      # emissive strength of the blades
OLED_EMISSION = 0.9      # emissive strength of the #18 screen UI (clarity pass: was 1.6; x1.15 exposure ~ 1.0, no edge blow-out)
GLASS_HEX = "#E6EAEE"    # #19 architectural glass tint
GLASS_ALPHA = 0.12       # #19 opacity in WebGL (alpha BLEND, no transmission)
GLASS_ROUGHNESS = 0.02   # #19 roughness in WebGL
GLASS_GLOSSY_ROUGHNESS = 0.01   # #19 Glossy BSDF roughness in Cycles
GLASS_FRESNEL_BLEND = 0.08      # #19 Layer Weight blend in Cycles


def srgb_to_linear(hexc):
    """'#RRGGBB' -> [r, g, b] in linear light (glTF factors and Blender colour sockets are linear)."""
    out = []
    for i in (1, 3, 5):
        c = int(hexc[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return out
