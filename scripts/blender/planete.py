import os, sys, random
sys.path.insert(0, os.path.dirname(__file__))
from commun import *

reset()
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1)
o = bpy.context.active_object
random.seed(7)
bm = bmesh.new()
bm.from_mesh(o.data)
for v in bm.verts:
    v.co *= 1 + random.uniform(-0.025, 0.025)
bm.to_mesh(o.data)
bm.free()
o.name = o.data.name = "Surface"
o.data.materials.append(NEUTRE())
lisse(o, plat=False)
exporter(sortie())
