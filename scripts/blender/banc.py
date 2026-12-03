import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from commun import *

reset()
metal, sombre, bleu = METAL(), METAL_SOMBRE(), BLEU()
parts = [
    boite("a", (2, 0.6, 0.08), (0, 0, 0.45), metal),
    boite("b", (0.1, 0.5, 0.41), (-0.85, 0, 0.205), sombre),
    boite("c", (0.1, 0.5, 0.41), (0.85, 0, 0.205), sombre),
    boite("d", (1.9, 0.03, 0.02), (0, -0.3, 0.45), bleu),
]
fusionner("Banc", parts)
exporter(sortie())
