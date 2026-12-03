import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from commun import *

reset()
sombre, metal = METAL_SOMBRE(), METAL()
assise = materiau("Assise", (0.045, 0.07, 0.16), rugosite=0.55)
# « Accent » : la scène web remplace sa couleur d'émission par la teinte de la planète.
accent = materiau("Accent", (0.1, 0.4, 1.0), emission=(0.15, 0.55, 1.0), force=2.5)


def figer(obj):
    """Applique les modificateurs pour pouvoir joindre l'objet à des pièces non biseautées."""
    bpy.context.view_layer.objects.active = obj
    for m in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    return obj


# Banc 2 x 0,6 x 0,49 m, origine au sol au centre. Coussin rembourré sur une structure métallique.
coussin = boite("coussin", (2.0, 0.6, 0.075), (0, 0, 0.4525), assise)
# Coussin très arrondi : un biseau large donne l'impression d'un rembourrage.
figer(finition(coussin, biseau=0.03, segments=4, angle=50))

structure = [
    boite("plaque", (1.92, 0.5, 0.03), (0, 0, 0.395), sombre),
    boite("jambe_g", (0.09, 0.46, 0.38), (-0.82, 0, 0.19), metal),
    boite("jambe_d", (0.09, 0.46, 0.38), (0.82, 0.0, 0.19), metal),
    boite("pied_g", (0.16, 0.56, 0.03), (-0.82, 0, 0.015), sombre),
    boite("pied_d", (0.16, 0.56, 0.03), (0.82, 0, 0.015), sombre),
    boite("entretoise", (1.6, 0.08, 0.06), (0, 0.12, 0.2), sombre),
]
ossature = figer(finition(fusionner("ossature", structure), biseau=0.012, segments=2))

# Bandeau lumineux sous la lèvre du coussin : seule la lueur est visible depuis la salle.
lueurs = [
    boite("lueur_av", (1.8, 0.02, 0.02), (0, -0.24, 0.375), accent),
    boite("lueur_ar", (1.8, 0.02, 0.02), (0, 0.24, 0.375), accent),
]
fusionner("Banc", [coussin, ossature, *lueurs])
exporter(sortie())
