import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from commun import *

reset()
metal, sombre, bleu, verre = METAL(), METAL_SOMBRE(), BLEU(), VERRE()
# Nez vers +Y Blender = -Z glTF.
coque = [
    cylindre("c1", 0.4, 2.2, (0, -0.2, 0), metal, rot=(90, 0, 0), faces=8),
    cylindre("c2", 0.4, 1.3, (0, 1.5, 0), metal, rot=(-90, 0, 0), faces=8, rayon2=0.05),
    boite("c3", (0.5, 0.9, 0.18), (0, 0.5, 0.38), verre),
    boite("c4", (2.6, 0.9, 0.06), (0, -0.55, 0), sombre),
    boite("c5", (0.07, 0.7, 0.5), (1.35, -0.7, 0.1), metal),
    boite("c6", (0.07, 0.7, 0.5), (-1.35, -0.7, 0.1), metal),
    boite("c7", (0.05, 0.9, 0.02), (0.6, -0.55, 0.035), bleu),
    boite("c8", (0.05, 0.9, 0.02), (-0.6, -0.55, 0.035), bleu),
]
fusionner("Coque", coque)
reac = [
    cylindre("r1", 0.2, 0.5, (0.45, -1.35, 0), bleu, rot=(90, 0, 0), faces=10),
    cylindre("r2", 0.2, 0.5, (-0.45, -1.35, 0), bleu, rot=(90, 0, 0), faces=10),
]
fusionner("Reacteurs", reac)
exporter(sortie())
