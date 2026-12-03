import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from commun import *

reset()
metal, sombre, bleu = METAL(), METAL_SOMBRE(), BLEU()
parts = [
    boite("a", (4, 4, 0.2), (0, 0, -0.1), sombre),
    boite("b", (3.7, 3.7, 0.02), (0, 0, -0.011), metal),
    boite("c", (3.7, 0.04, 0.012), (0, 1.8, 0.004), bleu),
    boite("d", (3.7, 0.04, 0.012), (0, -1.8, 0.004), bleu),
    boite("e", (0.04, 3.7, 0.012), (1.8, 0, 0.004), bleu),
    boite("f", (0.04, 3.7, 0.012), (-1.8, 0, 0.004), bleu),
]
fusionner("Sol", parts)
exporter(sortie())
