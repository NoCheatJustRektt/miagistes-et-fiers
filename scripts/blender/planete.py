import os, sys, math
sys.path.insert(0, os.path.dirname(__file__))
from commun import *
from mathutils import Vector, noise

# Sphère unité avec relief continental subtil et bandes/calottes cuites en couleur de sommet (COLOR_0).
# Sans matériau attaché, l'export glTF (export_image_format="NONE") écrit directement nos couleurs dans COLOR_0
# sans créer de canal blanc factice ; Espace3D.jsx fournit le matériau PBR + relief procédural + atmosphère Fresnel.

reset()
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=5, radius=1)
o = bpy.context.active_object
o.name = o.data.name = "Surface"
me = o.data
while me.uv_layers:
    me.uv_layers.remove(me.uv_layers[0])


def fbm(p, octaves=5, lacunarite=2.05, gain=0.5):
    total, amp, freq, norme = 0.0, 1.0, 1.0, 0.0
    for _ in range(octaves):
        total += amp * noise.noise(p * freq)
        norme += amp
        amp *= gain
        freq *= lacunarite
    return total / norme


def lisser(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def altitude(p):
    base = fbm(p * 1.6 + Vector((3.1, 1.7, 5.3)), 5)
    crete = 1.0 - abs(noise.noise(p * 4.4 + Vector((9.0, 2.0, 4.0))))
    terre = lisser(-0.04, 0.24, base)
    return base * 0.78 + terre * (crete * crete) * 0.32


verts = [v.co.copy() for v in me.vertices]
alt = []
for v in me.vertices:
    p = v.co.normalized()
    a = altitude(p)
    alt.append(a)
    # Relief volontairement subtil (~2 %) pour capter la lumière rasante sans déformer la silhouette ronde.
    v.co = p * (1.0 + 0.02 * max(a, -0.14))

attr = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
for i, v in enumerate(me.vertices):
    p = verts[i].normalized()
    a = alt[i]
    lat = p.z
    deform = fbm(p * Vector((2.1, 2.1, 0.65)) + Vector((1.0, 4.0, 2.0)), 4)
    bandes = 0.5 + 0.5 * math.sin(lat * 14.0 + deform * 5.2)
    terre = lisser(-0.02, 0.16, a)
    oceans = 0.42 + 0.22 * bandes
    continents = 0.76 + 0.24 * lisser(-0.05, 0.5, a)
    luminosite = continents * terre + oceans * (1.0 - terre)
    # Calottes polaires plus claires.
    pole = lisser(0.76, 0.94, abs(lat))
    luminosite = luminosite * (1.0 - 0.55 * pole) + 0.98 * 0.55 * pole
    luminosite = min(1.0, luminosite * 1.04)
    # Légère variation chaud/froid autour du neutre : la teinte de l'année reste dominante.
    froid = (1.0 - terre) * 0.08
    r = min(1.0, luminosite * (1.0 - froid))
    g = min(1.0, luminosite * (1.0 - froid * 0.15))
    b = min(1.0, luminosite * (1.0 + froid * 0.4))
    attr.data[i].color = (r, g, b, 1.0)

me.color_attributes.active_color = attr
me.color_attributes.render_color_index = 0

me.update()
bpy.context.view_layer.objects.active = o
o.select_set(True)
bpy.ops.object.shade_smooth()
o.select_set(False)
exporter(sortie())
