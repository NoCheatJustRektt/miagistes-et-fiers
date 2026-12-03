import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from commun import *

reset()
sombre, metal = METAL_SOMBRE(), METAL()
fond = materiau("FondPortail", (0.005, 0.007, 0.016), metal=0.2, rugosite=0.5)
# « Accent » : la scène web remplace sa couleur d'émission par la teinte de la planète.
accent = materiau("Accent", (0.1, 0.4, 1.0), emission=(0.15, 0.55, 1.0), force=3.0)


def figer(obj):
    """Applique les modificateurs pour pouvoir joindre l'objet à des pièces non biseautées."""
    bpy.context.view_layer.objects.active = obj
    for m in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    return obj


# Le portail remplit l'ouverture (du seuil au bord haut), en retrait de l'arche devant un fond sombre :
# la scène web lui met un dégradé, un champ d'énergie et la teinte de la planète voisine.
plan("Portail", 1.77, 3.06, (0, -0.12, 1.645), materiau("Portail", (1, 1, 1), emission=(1, 1, 1), force=1.5, alpha=0.7))

structure = [
    # Montants : fût sombre, parement clair en saillie, pied massif.
    boite("montant_g", (0.3, 0.4, 3.2), (-1.05, 0, 1.6), sombre),
    boite("montant_d", (0.3, 0.4, 3.2), (1.05, 0, 1.6), sombre),
    boite("parement_g", (0.16, 0.04, 3.0), (-1.05, -0.21, 1.7), metal),
    boite("parement_d", (0.16, 0.04, 3.0), (1.05, -0.21, 1.7), metal),
    boite("pied_g", (0.5, 0.5, 0.2), (-1.05, 0, 0.1), sombre),
    boite("pied_d", (0.5, 0.5, 0.2), (1.05, 0, 0.1), sombre),
    boite("pied_g2", (0.42, 0.44, 0.06), (-1.05, 0, 0.23), metal),
    boite("pied_d2", (0.42, 0.44, 0.06), (1.05, 0, 0.23), metal),
    # Linteau à gradins.
    boite("linteau", (2.4, 0.4, 0.3), (0, 0, 3.35), sombre),
    boite("linteau_parement", (2.1, 0.04, 0.16), (0, -0.21, 3.35), metal),
    boite("fronton", (2.6, 0.46, 0.1), (0, 0, 3.55), metal),
    # Fond du portail : cache les détails du mur derrière le champ d'énergie.
    boite("fond", (1.8, 0.04, 3.1), (0, -0.05, 1.65), fond),
]
arche = figer(finition(fusionner("corps", structure), biseau=0.012, segments=2))

lueurs = [
    # Contour lumineux encastré à l'intérieur de l'ouverture : montants et dessous du linteau.
    boite("bord_g", (0.03, 0.3, 3.0), (-0.885, -0.02, 1.7), accent),
    boite("bord_d", (0.03, 0.3, 3.0), (0.885, -0.02, 1.7), accent),
    boite("bord_h", (1.8, 0.3, 0.03), (0, -0.02, 3.185), accent),
    boite("seuil", (1.8, 0.3, 0.02), (0, -0.02, 0.11), accent),
    boite("sous_fronton", (2.3, 0.03, 0.02), (0, -0.215, 3.495), accent),
]
fusionner("Arche", [arche, *lueurs])
exporter(sortie())
