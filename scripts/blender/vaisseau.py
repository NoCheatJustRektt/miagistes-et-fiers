import os, sys, math
sys.path.insert(0, os.path.dirname(__file__))
from commun import *

# Chasseur bimoteur. Nez vers +Y Blender (-Z glTF), tuyères vers -Y.
# Demi-coque droite construite puis symétrisée pour garantir une symétrie exacte.

COQUE, SOMBRE, VITRE, LISERET = range(4)
Y_TUYERE = -1.46
X_NACELLE = 0.56


class Maille:
    def __init__(self):
        self.verts, self.faces = [], []

    def sommet(self, p):
        self.verts.append(p)
        return len(self.verts) - 1

    def face(self, idx, mat):
        self.faces.append((tuple(idx), mat))

    def anneau(self, y, w, zc, h, n, k):
        """Anneau superelliptique (k > 2 : section plus tendue que l'ellipse)."""
        pts = []
        for i in range(n):
            a = 2 * math.pi * i / n
            c, s = math.cos(a), math.sin(a)
            x = w * math.copysign(abs(c) ** (2 / k), c)
            z = zc + h * math.copysign(abs(s) ** (2 / k), s)
            pts.append(self.sommet((x, y, z)))
        return pts

    def lofter(self, sections, mat, n=24, k=2.5, fermer_debut=True, fermer_fin=True):
        """sections : (y, demi-largeur, z centre, demi-hauteur), du nez vers l'arrière."""
        anneaux = [self.anneau(*s, n, k) for s in sections]
        mat_de = mat if callable(mat) else (lambda i: mat)
        for a in range(len(anneaux) - 1):
            for i in range(n):
                j = (i + 1) % n
                self.face((anneaux[a][i], anneaux[a][j], anneaux[a + 1][j], anneaux[a + 1][i]), mat_de(a))
        if fermer_debut:
            self.face(anneaux[0][::-1], mat_de(0))
        if fermer_fin:
            self.face(anneaux[-1], mat_de(len(anneaux) - 2))

    def prisme(self, contour, z_bas, z_haut, mat):
        """Plaque convexe : contour [(x, y)], z_bas et z_haut sont des fonctions de x."""
        n = len(contour)
        bas = [self.sommet((x, y, z_bas(x))) for x, y in contour]
        haut = [self.sommet((x, y, z_haut(x))) for x, y in contour]
        self.face(bas[::-1], mat)
        self.face(haut, mat)
        for i in range(n):
            j = (i + 1) % n
            self.face((bas[i], bas[j], haut[j], haut[i]), mat)

    def transformer(self, depuis, f):
        for i in range(depuis, len(self.verts)):
            self.verts[i] = f(self.verts[i])

    def symetriser(self, depuis_sommet, depuis_face):
        """Copie en miroir (x -> -x) tout ce qui a été ajouté depuis les indices donnés."""
        decalage = len(self.verts) - depuis_sommet
        self.verts += [(-x, y, z) for x, y, z in self.verts[depuis_sommet:depuis_sommet + decalage]]
        self.faces += [
            (tuple(i + decalage for i in reversed(idx)), mat) for idx, mat in self.faces[depuis_face:]
        ]

    def vers_objet(self, nom, mats):
        me = bpy.data.meshes.new(nom)
        me.from_pydata(self.verts, [], [idx for idx, _ in self.faces])
        for mat in mats:
            me.materials.append(mat)
        for poly, (_, mi) in zip(me.polygons, self.faces):
            poly.material_index = mi
        me.update()
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()
        obj = bpy.data.objects.new(nom, me)
        bpy.context.collection.objects.link(obj)
        return obj


def incliner_derive(p):
    teta = math.radians(-68)
    ct, st = math.cos(teta), math.sin(teta)
    x, y, z = p
    return (x * ct + z * st + X_NACELLE + 0.04, y, -x * st + z * ct + 0.13)


def construire():
    mats = [
        materiau("Coque", (0.84, 0.88, 0.95), metal=0.78, rugosite=0.22),
        materiau("CoqueSombre", (0.065, 0.08, 0.125), metal=0.82, rugosite=0.3),
        materiau("Verre", (0.03, 0.12, 0.24), metal=0.26, rugosite=0.04, alpha=0.82),
        materiau("LiseretBleu", (0.14, 0.52, 1.0), emission=(0.25, 0.68, 1.0), force=3.6),
    ]
    m = Maille()

    # Fuselage profilé : pointe sombre effilée, dos galbé, anneau lumineux, cône arrière sombre.
    fus = [
        (2.24, 0.012, -0.01, 0.012),
        (2.04, 0.072, -0.005, 0.055),
        (1.68, 0.165, 0.005, 0.11),
        (1.15, 0.255, 0.03, 0.175),
        (0.55, 0.315, 0.05, 0.215),
        (-0.15, 0.325, 0.045, 0.215),
        (-0.58, 0.305, 0.035, 0.195),
        (-0.65, 0.302, 0.033, 0.192),
        (-0.98, 0.265, 0.015, 0.165),
        (-1.32, 0.14, 0.0, 0.092),
    ]
    m.lofter(fus, lambda i: SOMBRE if i == 0 or i >= 7 else (LISERET if i == 6 else COQUE), n=32, k=2.35)

    # Arête dorsale sombre entre la verrière et la queue : casse la monotonie vue de dessus.
    m.lofter(
        [
            (-0.04, 0.072, 0.222, 0.03),
            (-0.28, 0.066, 0.24, 0.034),
            (-0.56, 0.054, 0.226, 0.028),
            (-0.94, 0.04, 0.184, 0.02),
            (-1.18, 0.02, 0.135, 0.012),
        ],
        SOMBRE,
        n=12,
        k=2.6,
    )

    # Cadre sombre autour du cockpit pour enchâsser la verrière.
    m.lofter(
        [
            (1.52, 0.04, 0.142, 0.03),
            (1.24, 0.145, 0.188, 0.052),
            (0.74, 0.205, 0.218, 0.064),
            (0.24, 0.185, 0.21, 0.058),
            (-0.14, 0.095, 0.192, 0.04),
        ],
        SOMBRE,
        n=24,
        k=2.3,
    )

    # Demi-coque droite : nacelle creuse, aile biseautée, dérive effilée, canard, liserés.
    v0, f0 = len(m.verts), len(m.faces)
    nacelle = [
        (0.62, 0.085, 0.0, 0.085),
        (0.52, 0.115, 0.0, 0.115),
        (0.22, 0.162, 0.0, 0.162),
        (-0.18, 0.186, 0.0, 0.186),
        (-0.58, 0.186, 0.0, 0.186),
        (-0.65, 0.19, 0.0, 0.19),
        (-1.18, 0.184, 0.0, 0.184),
        (-1.28, 0.205, 0.0, 0.205),
        (-1.46, 0.19, 0.0, 0.19),
        # Rebord intérieur de la tuyère : donne une vraie profondeur autour du cœur émissif.
        (-1.46, 0.155, 0.0, 0.155),
        (-1.3, 0.142, 0.0, 0.142),
    ]
    n0 = len(m.verts)
    m.lofter(
        nacelle,
        lambda i: SOMBRE if i == 0 or i >= 6 else (LISERET if i == 4 else COQUE),
        n=24,
        k=2.15,
    )
    m.transformer(n0, lambda p: (p[0] + X_NACELLE, p[1], p[2] - 0.01))

    # Aile delta en flèche, légèrement tombante, affinée vers le saumon.
    dessus = lambda x: 0.072 - 0.105 * (x / 1.56)
    dessous = lambda x: dessus(x) - (0.076 - 0.056 * (x / 1.56))
    m.prisme([(0.18, 0.96), (1.56, -0.76), (1.56, -1.04), (0.82, -1.14), (0.25, -1.08)], dessous, dessus, COQUE)

    # Panneau sombre et liseré cyan incrustés sur l'extrados de l'aile.
    m.prisme(
        [(0.56, 0.28), (1.42, -0.58), (1.42, -0.74), (0.56, -0.14)],
        lambda x: dessus(x) - 0.008,
        lambda x: dessus(x) + 0.007,
        SOMBRE,
    )
    m.prisme(
        [(0.52, 0.34), (1.46, -0.6), (1.46, -0.64), (0.52, 0.29)],
        lambda x: dessus(x) - 0.008,
        lambda x: dessus(x) + 0.013,
        LISERET,
    )

    # Carénage de saumon d'aile avec feu de position cyan.
    n_tip = len(m.verts)
    m.lofter(
        [
            (-0.68, 0.016, 0.0, 0.016),
            (-0.82, 0.028, 0.0, 0.026),
            (-1.02, 0.024, 0.0, 0.022),
            (-1.12, 0.01, 0.0, 0.01),
        ],
        lambda i: LISERET if i == 0 else SOMBRE,
        n=12,
        k=2.2,
    )
    m.transformer(n_tip, lambda p: (p[0] + 1.57, p[1], p[2] + dessus(1.56) - 0.01))

    # Dérive inclinée effilée (épaisseur dégressive de l'emplanture vers le sommet).
    n1 = len(m.verts)
    demi_ep = lambda x: 0.022 - 0.014 * min(1.0, max(0.0, x / 0.56))
    m.prisme(
        [(0.0, -0.16), (0.56, -0.88), (0.56, -1.24), (0.0, -1.34)],
        lambda x: -demi_ep(x),
        lambda x: demi_ep(x),
        COQUE,
    )
    m.prisme(
        [(0.53, -0.88), (0.58, -0.94), (0.58, -1.22), (0.53, -1.22)],
        lambda x: -0.012,
        lambda x: 0.012,
        LISERET,
    )
    m.transformer(n1, incliner_derive)

    # Canards profilés sur l'avant du fuselage.
    m.prisme(
        [(0.18, 1.44), (0.64, 1.2), (0.62, 1.1), (0.18, 1.06)],
        lambda x: -0.042 + 0.008 * ((x - 0.18) / 0.46),
        lambda x: -0.016 - 0.008 * ((x - 0.18) / 0.46),
        SOMBRE,
    )

    m.symetriser(v0, f0)

    coque_metal = m.vers_objet("CoqueMetal", mats)
    finition(coque_metal, biseau=0.01, segments=2, angle=38)
    bpy.context.view_layer.objects.active = coque_metal
    coque_metal.select_set(True)
    bpy.ops.object.modifier_apply(modifier="Biseau")
    coque_metal.select_set(False)

    # Verrière construite séparément sans biseau pour garder une courbe de verre parfaitement lisse.
    mv = Maille()
    nb_tranches = 14
    sections_verre = []
    for i in range(nb_tranches + 1):
        t = i / nb_tranches
        y = 1.48 - t * 1.60  # +1.48 (avant) -> -0.12 (arrière)
        galbe = math.sin(math.pi * (t ** 0.78))
        w = 0.02 + 0.172 * galbe
        h = 0.018 + 0.122 * galbe
        zc = 0.155 + 0.088 * math.sin(math.pi * (t ** 0.85))
        sections_verre.append((y, w, zc, h))
    mv.lofter(sections_verre, VITRE, n=32, k=2.05)
    verriere = mv.vers_objet("Verriere", mats)
    bpy.context.view_layer.objects.active = verriere
    verriere.select_set(True)
    bpy.ops.object.shade_smooth()
    verriere.select_set(False)

    coque = fusionner("Coque", [coque_metal, verriere])
    return coque, mats


reset()
coque, mats = construire()

# Cœurs émissifs nichés dans les tuyères : le code fait pulser leur émissif lors du saut.
mat_coeur = materiau("CoeurReacteur", (0.72, 0.92, 1.0), emission=(0.42, 0.82, 1.0), force=4.4)
mat_anneau_reac = materiau("AnneauReacteur", (0.15, 0.55, 1.0), emission=(0.2, 0.65, 1.0), force=3.4)
pieces_reac = []
for i, sgn in enumerate((1, -1)):
    x = sgn * X_NACELLE
    pieces_reac.append(cylindre(f"re{i}", 0.145, 0.05, (x, Y_TUYERE + 0.085, -0.01), mat_anneau_reac, rot=(90, 0, 0), faces=24))
    pieces_reac.append(cylindre(f"rc{i}", 0.105, 0.06, (x, Y_TUYERE + 0.055, -0.01), mat_coeur, rot=(90, 0, 0), faces=24, rayon2=0.075))
reacteurs = fusionner("Reacteurs", pieces_reac)
finition(reacteurs, biseau=0, angle=60)
exporter(sortie())
