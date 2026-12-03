import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from commun import *

reset()
metal, sombre, bleu = METAL(), METAL_SOMBRE(), BLEU()
parts = [
    cylindre("a", 0.45, 0.3, (0, 0, 0.15), sombre, faces=8),
    cylindre("b", 0.25, 5.4, (0, 0, 3.0), metal, faces=8),
    cylindre("c", 0.45, 0.3, (0, 0, 5.85), sombre, faces=8),
    cylindre("d", 0.27, 0.06, (0, 0, 1.2), bleu, faces=8),
    cylindre("e", 0.27, 0.06, (0, 0, 4.8), bleu, faces=8),
]
fusionner("Pilier", parts)
exporter(sortie())
