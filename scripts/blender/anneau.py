import os, sys, math
sys.path.insert(0, os.path.dirname(__file__))
from commun import *

reset()
N, ri, re, e = 64, 1.35, 1.8, 0.02
profil = [(ri, -e), (re, -e), (re, e), (ri, e)]
verts, faces = [], []
for i in range(N):
    a = 2 * math.pi * i / N
    for r, z in profil:
        verts.append((r * math.cos(a), r * math.sin(a), z))
for i in range(N):
    j = (i + 1) % N
    for k in range(4):
        l = (k + 1) % 4
        faces.append((i * 4 + k, i * 4 + l, j * 4 + l, j * 4 + k))
m = bpy.data.meshes.new("Anneau")
m.from_pydata(verts, [], faces)
m.update()
bm = bmesh.new()
bm.from_mesh(m)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bm.to_mesh(m)
bm.free()
m.materials.append(materiau("Anneau", (0.85, 0.85, 0.85), rugosite=0.6))
o = bpy.data.objects.new("Anneau", m)
bpy.context.collection.objects.link(o)
exporter(sortie())
