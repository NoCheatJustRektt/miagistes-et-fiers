import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from commun import *

reset()
sombre, metal = METAL_SOMBRE(), METAL()
panneau = materiau("Panneau", (0.035, 0.045, 0.1), metal=0.35, rugosite=0.55)
panneau_clair = materiau("PanneauClair", (0.07, 0.09, 0.17), metal=0.55, rugosite=0.32)
# « Accent » : la scène web remplace sa couleur d'émission par la teinte de la planète.
accent = materiau("Accent", (0.1, 0.4, 1.0), emission=(0.15, 0.55, 1.0), force=2.5)

AVANT = -0.15  # face avant du noyau (côté -Y Blender = +Z glTF, vers l'intérieur de la salle)


def figer(obj):
    """Applique les modificateurs pour pouvoir joindre l'objet à des pièces non biseautées."""
    bpy.context.view_layer.objects.active = obj
    for m in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    return obj


def saillie(nom, largeur, haut, z, profondeur, x, mat, devant=0.0):
    """Boîte collée sur la face avant, qui dépasse de `profondeur`."""
    y = AVANT - devant - profondeur / 2 + 0.005
    return boite(nom, (largeur, profondeur + 0.01, haut), (x, y, z), mat)


# Module de 4 m : trois panneaux de 1,25 m séparés par des joints de 8 cm, joints demi-largeur aux bords.
JOINT, LARGEUR = 0.08, (4 - 4 * 0.08) / 3
CENTRES = [(i - 1) * (LARGEUR + JOINT) for i in range(3)]

corps = [boite("noyau", (4, 0.3, 6), (0, 0, 3), panneau)]
corps.append(saillie("plinthe", 4, 0.3, 0.15, 0.1, 0, sombre))
corps.append(saillie("plinthe_chanfrein", 4, 0.06, 0.33, 0.06, 0, metal))

# Soubassement : panneaux clairs à cannelures.
for i, cx in enumerate(CENTRES):
    corps.append(saillie(f"sou{i}", LARGEUR, 1.2, 0.99, 0.04, cx, panneau_clair))
    for k in range(5):
        corps.append(saillie(f"can{i}{k}", 0.05, 0.9, 0.99, 0.025, cx + (k - 2) * 0.22, sombre, devant=0.04))
corps.append(saillie("lisse", 4, 0.1, 1.65, 0.1, 0, metal))

# Haut du mur : grands panneaux sombres avec un cadre en creux ; le panneau central s'ouvre sur une fente lumineuse.
for i, cx in enumerate(CENTRES):
    if i == 1:
        moities = [(cx - LARGEUR / 4 - 0.02, LARGEUR / 2 - 0.04), (cx + LARGEUR / 4 + 0.02, LARGEUR / 2 - 0.04)]
    else:
        moities = [(cx, LARGEUR)]
    for j, (x, l) in enumerate(moities):
        corps.append(saillie(f"hau{i}{j}", l, 3.55, 3.55, 0.04, x, panneau))
        corps.append(saillie(f"cad{i}{j}", l - 0.3, 3.2, 3.55, 0.012, x, panneau_clair, devant=0.04))
        corps.append(saillie(f"cre{i}{j}", l - 0.46, 3.05, 3.55, 0.008, x, panneau, devant=0.052))

# Corniche à gradins : la lumière indirecte est cachée derrière la lèvre inférieure.
corps.append(saillie("corniche_a", 4, 0.08, 5.46, 0.1, 0, sombre))
corps.append(saillie("corniche_b", 4, 0.14, 5.57, 0.13, 0, metal))
corps.append(saillie("corniche_c", 4, 0.28, 5.78, 0.16, 0, sombre))
corps.append(saillie("corniche_d", 4, 0.08, 5.96, 0.09, 0, metal))

mur = figer(finition(fusionner("corps", corps), biseau=0.008, segments=2))

lumieres = [
    # Joints lumineux encastrés : posés au fond des gorges, jamais devant les panneaux.
    boite("lum_bas", (4, 0.03, 0.025), (0, AVANT - 0.02, 0.365), accent),
    boite("lum_lisse", (4, 0.03, 0.025), (0, AVANT - 0.02, 1.595), accent),
    boite("lum_corniche", (4, 0.03, 0.04), (0, AVANT - 0.03, 5.405), accent),
    boite("fente", (0.03, 0.02, 3.4), (0, AVANT - 0.025, 3.55), accent),
]
fusionner("Mur", [mur, *lumieres])
exporter(sortie())
