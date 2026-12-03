import math, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from commun import *

reset()
# La dalle reste presque noire : elle ne doit refléter que l'environnement et les bandeaux.
dalle = materiau("Dalle", (0.02, 0.026, 0.05), metal=0.6, rugosite=0.24)
joint = materiau("Joint", (0.005, 0.006, 0.012), metal=0.2, rugosite=0.8)
# « Accent » : la scène web remplace sa couleur d'émission par la teinte de la planète.
accent = materiau("Accent", (0.1, 0.4, 1.0), emission=(0.15, 0.55, 1.0), force=2.5)


def figer(obj):
    """Applique les modificateurs pour pouvoir joindre l'objet à des pièces non biseautées."""
    bpy.context.view_layer.objects.active = obj
    for m in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    return obj


# Dalle 4 x 4, dessus à z=0, 20 cm d'épaisseur : socle noir, joints, quatre carreaux biseautés.
carreau = 1.94
carreaux = [
    boite(f"carreau{i}", (carreau, carreau, 0.06), (sx * (carreau / 2 + 0.03), sy * (carreau / 2 + 0.03), -0.03), dalle)
    for i, (sx, sy) in enumerate(((-1, -1), (1, -1), (-1, 1), (1, 1)))
]
base = boite("base", (4, 4, 0.14), (0, 0, -0.13), joint)
corps = finition(fusionner("corps", carreaux), biseau=0.012, segments=2)
figer(corps)

# Médaillon central : la gorge est découpée dans les carreaux, l'anneau lumineux y est encastré.
coupe = cylindre("coupe", 0.62, 0.2, (0, 0, 0), dalle, faces=48)
bool_ = corps.modifiers.new("Gorge", "BOOLEAN")
bool_.operation = "DIFFERENCE"
bool_.object = coupe
bool_.solver = "EXACT"
figer(corps)
bpy.data.objects.remove(coupe, do_unlink=True)

gorge = cylindre("gorge", 0.62, 0.02, (0, 0, -0.04), accent, faces=48)
cabochon = cylindre("cabochon", 0.58, 0.04, (0, 0, -0.026), dalle, faces=48)
fusionner("Sol", [base, corps, gorge, cabochon])
exporter(sortie())
