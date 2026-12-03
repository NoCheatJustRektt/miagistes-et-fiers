import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from commun import *

reset()
metal, sombre, bleu = METAL(), METAL_SOMBRE(), BLEU()
# Toile 1.6 x 1.0, centre à y=0.75, face à +Z glTF (-Y Blender).
plan("Toile", 1.6, 1.0, (0, -0.045, 0.75), materiau("Toile", (1, 1, 1), rugosite=0.9))
parts = [
    boite("a", (0.8, 0.4, 0.04), (0, 0, 0.02), sombre),
    boite("b", (0.12, 0.08, 0.2), (0, 0.02, 0.14), metal),
    boite("c", (1.8, 0.06, 0.1), (0, 0, 1.3), metal),
    boite("d", (1.8, 0.06, 0.1), (0, 0, 0.2), metal),
    boite("e", (0.1, 0.06, 1.0), (-0.85, 0, 0.75), metal),
    boite("f", (0.1, 0.06, 1.0), (0.85, 0, 0.75), metal),
    boite("g", (1.62, 0.02, 0.02), (0, -0.035, 0.24), bleu),
]
fusionner("Cadre", parts)
exporter(sortie())
