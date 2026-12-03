import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from commun import *

reset()
sombre, metal = METAL_SOMBRE(), METAL()
fut = materiau("FutSocle", (0.07, 0.09, 0.18), metal=0.6, rugosite=0.3)
# « Accent » : la scène web remplace sa couleur d'émission par la teinte de la planète.
accent = materiau("Accent", (0.1, 0.4, 1.0), emission=(0.15, 0.55, 1.0), force=2.5)


def figer(obj):
    """Applique les modificateurs pour pouvoir joindre l'objet à des pièces non biseautées."""
    bpy.context.view_layer.objects.active = obj
    for m in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    return obj


# Socle 0,9 x 0,9 x 1,1 m, origine au centre du pied. Le cadre repose sur le plateau à z=1,1.
base = boite("base", (0.9, 0.9, 0.1), (0, 0, 0.05), sombre)
pied = boite("pied", (0.8, 0.8, 0.06), (0, 0, 0.13), metal)
# Fût aux arêtes très chanfreinées, légèrement plus étroit en haut.
bpy.ops.mesh.primitive_cube_add(size=1)
fut_obj = bpy.context.active_object
fut_obj.scale = (0.74, 0.74, 0.72)
fut_obj.location = (0, 0, 0.56)
bpy.context.view_layer.objects.active = fut_obj
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for v in fut_obj.data.vertices:
    if v.co.z > 0.56:
        v.co.x *= 0.94
        v.co.y *= 0.94
fut_obj.data.materials.append(fut)
plateau = boite("plateau", (0.9, 0.9, 0.06), (0, 0, 1.05), sombre)
dessus = boite("dessus", (0.84, 0.84, 0.02), (0, 0, 1.09), metal)

corps = fusionner("corps", [base, pied, fut_obj, plateau, dessus])
figer(finition(corps, biseau=0.02, segments=3))

# Gorges lumineuses encastrées sous le plateau et au-dessus du pied : on voit la lueur, pas le tube.
lueurs = [
    boite("lueur_haut", (0.68, 0.68, 0.08), (0, 0, 0.97), accent),
    boite("lueur_bas", (0.7, 0.7, 0.04), (0, 0, 0.18), accent),
]
# Fente verticale sur la face avant (-Y Blender = +Z glTF), côté public.
lueurs.append(boite("fente", (0.03, 0.012, 0.5), (0, -0.375, 0.58), accent))
fusionner("Socle", [corps, *lueurs])
exporter(sortie())
