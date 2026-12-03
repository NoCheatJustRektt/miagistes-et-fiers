import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from commun import *

reset()
metal, sombre, bleu = METAL(), METAL_SOMBRE(), BLEU()
# Portail neutre : émissif blanc, teinté en code.
plan("Portail", 1.8, 3.0, (0, 0, 1.6), materiau("Portail", (1, 1, 1), emission=(1, 1, 1), force=1.5, alpha=0.7))
parts = [
    boite("a", (0.3, 0.4, 3.2), (-1.05, 0, 1.6), metal),
    boite("b", (0.3, 0.4, 3.2), (1.05, 0, 1.6), metal),
    boite("c", (2.4, 0.4, 0.3), (0, 0, 3.35), metal),
    boite("d", (0.5, 0.5, 0.2), (-1.05, 0, 0.1), sombre),
    boite("e", (0.5, 0.5, 0.2), (1.05, 0, 0.1), sombre),
    boite("f", (0.04, 0.02, 3.0), (-0.88, -0.21, 1.6), bleu),
    boite("g", (0.04, 0.02, 3.0), (0.88, -0.21, 1.6), bleu),
    boite("h", (1.8, 0.02, 0.04), (0, -0.21, 3.18), bleu),
]
fusionner("Arche", parts)
exporter(sortie())
