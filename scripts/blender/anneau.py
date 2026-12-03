import os, sys, math
sys.path.insert(0, os.path.dirname(__file__))
from commun import *

# Anneaux concentriques fins et semi-transparents (divisions type Cassini et Encke).
# Les UV portent le rayon normalisé u dans [0, 1] sur l'ensemble de la couronne :
# Espace3D.jsx y applique en plus une CanvasTexture radiale à stries fines.

reset()
N = 96
RI, RE = 1.28, 1.98

# Bandes (r_debut, r_fin, index_materiau) séparées par de vrais espaces transparents.
BANDES = [
    (1.28, 1.41, 0),  # Voile interne (anneau C)
    (1.425, 1.675, 1),  # Bande principale (anneau B)
    # Division de Cassini : 1.675 -> 1.735
    (1.735, 1.895, 2),  # Bande externe (anneau A)
    # Division d'Encke : 1.895 -> 1.93
    (1.93, 1.98, 0),  # Fin filet externe (anneau F)
]

mats = [
    materiau("AnneauVoile", (0.82, 0.88, 0.98), rugosite=0.58, alpha=0.26),
    materiau("AnneauPrincipal", (0.94, 0.96, 1.0), rugosite=0.48, alpha=0.62),
    materiau("AnneauExterne", (0.86, 0.91, 0.99), rugosite=0.54, alpha=0.42),
]

verts, faces, face_mats, uvs = [], [], [], []
for r0, r1, mi in BANDES:
    base = len(verts)
    u0 = (r0 - RI) / (RE - RI)
    u1 = (r1 - RI) / (RE - RI)
    for i in range(N + 1):
        a = 2 * math.pi * i / N
        c, s = math.cos(a), math.sin(a)
        verts.append((r0 * c, r0 * s, 0.0))
        uvs.append((u0, i / N))
        verts.append((r1 * c, r1 * s, 0.0))
        uvs.append((u1, i / N))
    for i in range(N):
        a = base + 2 * i
        b = base + 2 * (i + 1)
        faces.append((a, a + 1, b + 1, b))
        face_mats.append(mi)

m = bpy.data.meshes.new("Anneau")
m.from_pydata(verts, [], faces)
for mat in mats:
    m.materials.append(mat)
for poly, mi in zip(m.polygons, face_mats):
    poly.material_index = mi
uv = m.uv_layers.new(name="UVMap")
for poly in m.polygons:
    for li in poly.loop_indices:
        uv.data[li].uv = uvs[m.loops[li].vertex_index]
m.update()

o = bpy.data.objects.new("Anneau", m)
bpy.context.collection.objects.link(o)
bpy.context.view_layer.objects.active = o
bpy.ops.object.shade_smooth()
exporter(sortie())
