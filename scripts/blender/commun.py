"""Helpers partagés des scripts Blender (exécutés avec `blender -b -P`)."""
import math
import sys

import bpy
import bmesh


def sortie():
    """Chemin du .glb passé après `--`."""
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if not args:
        raise SystemExit("usage: blender -b -P script.py -- sortie.glb")
    return args[0]


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def materiau(nom, couleur, metal=0.0, rugosite=0.5, emission=None, force=1.0, alpha=1.0):
    m = bpy.data.materials.new(nom)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*couleur, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rugosite
    if emission:
        b.inputs["Emission Color"].default_value = (*emission, 1)
        b.inputs["Emission Strength"].default_value = force
    if alpha < 1:
        b.inputs["Alpha"].default_value = alpha
    return m


METAL = lambda: materiau("Metal", (0.78, 0.82, 0.88), metal=0.9, rugosite=0.35)
METAL_SOMBRE = lambda: materiau("MetalSombre", (0.18, 0.2, 0.26), metal=0.8, rugosite=0.45)
BLEU = lambda: materiau("LiseretBleu", (0.1, 0.4, 1.0), emission=(0.15, 0.55, 1.0), force=3.0)
VERRE = lambda: materiau("Verre", (0.5, 0.75, 1.0), rugosite=0.05, alpha=0.4)
NEUTRE = lambda: materiau("Neutre", (0.85, 0.85, 0.85), rugosite=0.8)


def _finir(obj, nom, mat, loc, rot):
    obj.name = nom
    obj.data.name = nom
    obj.location = loc
    obj.rotation_euler = [math.radians(a) for a in rot]
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    obj.select_set(False)
    if mat:
        obj.data.materials.append(mat)
    return obj


def boite(nom, taille, loc, mat, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.active_object
    o.scale = taille
    return _finir(o, nom, mat, loc, rot)


def cylindre(nom, rayon, haut, loc, mat, rot=(0, 0, 0), faces=12, rayon2=None):
    if rayon2 is None:
        bpy.ops.mesh.primitive_cylinder_add(radius=rayon, depth=haut, vertices=faces)
    else:
        bpy.ops.mesh.primitive_cone_add(radius1=rayon, radius2=rayon2, depth=haut, vertices=faces)
    return _finir(bpy.context.active_object, nom, mat, loc, rot)


def plan(nom, largeur, haut, loc, mat):
    """Plan vertical (XZ) dont la normale regarde vers -Y Blender (= +Z glTF)."""
    bpy.ops.mesh.primitive_plane_add(size=1)
    o = bpy.context.active_object
    o.scale = (largeur, haut, 1)
    return _finir(o, nom, mat, loc, (90, 0, 0))


def fusionner(nom, objets):
    """Joint les objets en un seul (les matériaux deviennent des slots)."""
    bpy.ops.object.select_all(action="DESELECT")
    for o in objets:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objets[0]
    bpy.ops.object.join()
    o = bpy.context.active_object
    o.name = nom
    o.data.name = nom
    o.select_set(False)
    return o


def lisse(obj, plat=True):
    for p in obj.data.polygons:
        p.use_smooth = not plat


def finition(obj, biseau=0.02, segments=2, angle=35):
    """Arêtes biseautées et ombrage lisse par angle : les reflets accrochent les bords."""
    if biseau > 0:
        mod = obj.modifiers.new("Biseau", "BEVEL")
        mod.width = biseau
        mod.segments = segments
        mod.limit_method = "ANGLE"
        mod.harden_normals = True
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))
    obj.select_set(False)
    return obj


def exporter(chemin):
    bpy.ops.export_scene.gltf(
        filepath=chemin,
        export_format="GLB",
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
        export_cameras=False,
        export_lights=False,
        export_image_format="NONE",
    )
