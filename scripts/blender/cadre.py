import math, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from commun import *

reset()
sombre, metal = METAL_SOMBRE(), METAL()
cartel_fond = materiau("CartelFond", (0.03, 0.04, 0.08), metal=0.3, rugosite=0.45)
# « Accent » : la scène web remplace sa couleur d'émission par la teinte de la planète.
accent = materiau("Accent", (0.1, 0.4, 1.0), emission=(0.15, 0.55, 1.0), force=2.5)


def figer(obj):
    """Applique les modificateurs pour pouvoir joindre l'objet à des pièces non biseautées."""
    bpy.context.view_layer.objects.active = obj
    for m in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    return obj


# Toile 1,6 x 1,0, centre à z=0,75, face à +Z glTF (-Y Blender), en retrait de 3,5 cm du cadre.
# Les UV suivent la convention glTF (v=0 en haut) : côté web, la CanvasTexture doit avoir flipY=false.
plan("Toile", 1.6, 1.0, (0, -0.045, 0.75), materiau("Toile", (1, 1, 1), rugosite=0.9))

# Cartel : plaque inclinée de 32°, appuyée sur le devant de la semelle. (u, v, n) = repère de la plaque.
INCLINAISON = 32
CENTRE_CARTEL = (0.0, -0.115, 0.085)


def sur_cartel(nom, u, v, n, taille, mat):
    a = math.radians(INCLINAISON)
    loc = (
        CENTRE_CARTEL[0] + u,
        CENTRE_CARTEL[1] + v * math.cos(a) - n * math.sin(a),
        CENTRE_CARTEL[2] + v * math.sin(a) + n * math.cos(a),
    )
    return boite(nom, taille, loc, mat, rot=(INCLINAISON, 0, 0))


structure = [
    # Caisson arrière et cadre à gradins : 11 cm de profondeur au total.
    boite("caisson", (1.8, 0.1, 1.1), (0, 0.02, 0.75), sombre),
    boite("bord_g", (0.1, 0.05, 1.1), (-0.85, -0.055, 0.75), metal),
    boite("bord_d", (0.1, 0.05, 1.1), (0.85, -0.055, 0.75), metal),
    boite("bord_h", (1.6, 0.05, 0.05), (0, -0.055, 1.275), metal),
    boite("bord_b", (1.6, 0.05, 0.05), (0, -0.055, 0.225), metal),
    # Lampe de tableau : barre en saillie au-dessus du cadre, qui éclaire la toile vers le bas.
    boite("bras_g", (0.05, 0.12, 0.07), (-0.4, -0.04, 1.335), sombre),
    boite("bras_d", (0.05, 0.12, 0.07), (0.4, -0.04, 1.335), sombre),
    boite("lampe", (1.0, 0.1, 0.045), (0, -0.1, 1.36), metal),
    # Pied.
    boite("semelle", (0.8, 0.4, 0.04), (0, 0, 0.02), sombre),
    boite("tige", (0.16, 0.08, 0.2), (0, 0.02, 0.13), metal),
    sur_cartel("cartel_bord", 0, 0, -0.006, (0.5, 0.15, 0.022), metal),
]
cadre = figer(finition(fusionner("corps", structure), biseau=0.008, segments=2))

details = [
    # Rim lumineux logé dans le retrait de la toile : on voit la lueur sur le bord, pas un tube.
    boite("rim_h", (1.6, 0.012, 0.014), (0, -0.056, 1.243), accent),
    boite("rim_b", (1.6, 0.012, 0.014), (0, -0.056, 0.257), accent),
    boite("rim_g", (0.014, 0.012, 1.0), (-0.793, -0.056, 0.75), accent),
    boite("rim_d", (0.014, 0.012, 1.0), (0.793, -0.056, 0.75), accent),
    boite("sous_lampe", (0.94, 0.06, 0.008), (0, -0.1, 1.333), accent),
    sur_cartel("cartel_fond", 0, 0, 0.007, (0.46, 0.125, 0.006), cartel_fond),
    sur_cartel("filet_cartel", 0, -0.052, 0.011, (0.44, 0.006, 0.004), accent),
]
fusionner("Cadre", [cadre, *details])

# Surface du cartel, à part pour que la scène web y dessine l'année et le titre (mêmes UV que la Toile).
a = math.radians(INCLINAISON)
bpy.ops.mesh.primitive_plane_add(size=1)
surface = bpy.context.active_object
surface.name = surface.data.name = "Cartel"
surface.scale = (0.42, 0.095, 1)
surface.rotation_euler = (a, 0, 0)
surface.location = (
    CENTRE_CARTEL[0],
    CENTRE_CARTEL[1] + 0.003 * math.cos(a) - 0.0105 * math.sin(a),
    CENTRE_CARTEL[2] + 0.003 * math.sin(a) + 0.0105 * math.cos(a),
)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
surface.data.materials.append(materiau("Cartel", (1, 1, 1), rugosite=0.9))
exporter(sortie())
