import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from commun import *

reset()
metal, sombre, bleu, verre = METAL(), METAL_SOMBRE(), BLEU(), VERRE()
parts = [
    boite("a", (4, 0.3, 6), (0, 0, 3), metal),
    boite("b", (4, 0.32, 0.4), (0, 0, 0.2), sombre),
    boite("c", (4, 0.32, 0.2), (0, 0, 5.9), sombre),
    boite("d", (3.2, 0.04, 0.05), (0, -0.16, 1.2), bleu),
    boite("e", (0.05, 0.04, 3.4), (-1.6, -0.16, 3.1), bleu),
    boite("f", (0.05, 0.04, 3.4), (1.6, -0.16, 3.1), bleu),
    boite("g", (2.9, 0.02, 2.6), (0, -0.16, 3.1), verre),
]
fusionner("Mur", parts)
exporter(sortie())
