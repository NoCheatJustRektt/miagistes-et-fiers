import math, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from commun import *

reset()
sombre, metal = METAL_SOMBRE(), METAL()
fut = materiau("Fut", (0.08, 0.1, 0.19), metal=0.7, rugosite=0.28)
# « Accent » : la scène web remplace sa couleur d'émission par la teinte de la planète.
accent = materiau("Accent", (0.1, 0.4, 1.0), emission=(0.15, 0.55, 1.0), force=2.5)


def figer(obj):
    """Applique les modificateurs pour pouvoir joindre l'objet à des pièces non biseautées."""
    bpy.context.view_layer.objects.active = obj
    for m in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    return obj


def fut_cannele(nom, z0, z1, rayon, creux, cannelures, mat):
    """Prisme dont la section alterne arêtes vives et creux : cannelures lisibles sous un éclairage rasant."""
    pts = []
    for i in range(cannelures):
        a = 2 * math.pi * i / cannelures
        pas = 2 * math.pi / cannelures
        pts.append((rayon * math.cos(a), rayon * math.sin(a)))
        for k in (0.3, 0.5, 0.7):
            r = rayon - creux * (1 - abs(k - 0.5) * 2) ** 0.5
            pts.append((r * math.cos(a + pas * k), r * math.sin(a + pas * k)))
    bm = bmesh.new()
    verts = [bm.verts.new((x, y, z0)) for x, y in pts]
    face = bm.faces.new(verts)
    res = bmesh.ops.extrude_face_region(bm, geom=[face])
    haut = [v for v in res["geom"] if isinstance(v, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, vec=(0, 0, z1 - z0), verts=haut)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(nom)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(nom, me)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    return obj


fut_obj = fut_cannele("fut", 0.26, 5.6, 0.29, 0.045, 12, fut)

corps = [
    cylindre("socle_a", 0.45, 0.16, (0, 0, 0.08), sombre, faces=8),
    cylindre("socle_b", 0.37, 0.12, (0, 0, 0.22), metal, faces=8),
    cylindre("chap_a", 0.37, 0.12, (0, 0, 5.62), metal, faces=8),
    cylindre("chap_b", 0.45, 0.28, (0, 0, 5.82), sombre, faces=8),
    fut_obj,
]
pilier = figer(finition(fusionner("corps", corps), biseau=0.01, segments=2))

# Anneaux lumineux logés dans des gorges : sous le premier gradin et au-dessus du dernier.
bagues = [
    cylindre("bague_bas", 0.3, 0.03, (0, 0, 0.3), accent, faces=36),
    cylindre("bague_haut", 0.3, 0.03, (0, 0, 5.54), accent, faces=36),
    cylindre("bague_1", 0.3, 0.025, (0, 0, 1.3), accent, faces=36),
    cylindre("bague_2", 0.3, 0.025, (0, 0, 4.7), accent, faces=36),
]
fusionner("Pilier", [pilier, *bagues])
exporter(sortie())
