import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from commun import *

reset()
metal, sombre, bleu = METAL(), METAL_SOMBRE(), BLEU()
parts = [
    boite("a", (0.9, 0.9, 0.1), (0, 0, 0.05), sombre),
    boite("b", (0.78, 0.78, 0.9), (0, 0, 0.55), metal),
    boite("c", (0.8, 0.8, 0.03), (0, 0, 0.8), bleu),
    boite("d", (0.9, 0.9, 0.1), (0, 0, 1.05), sombre),
]
finition(fusionner("Socle", parts))
exporter(sortie())
