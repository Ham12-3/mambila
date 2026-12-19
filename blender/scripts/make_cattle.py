"""White Fulani (Bunaji) cattle (approved 2026-12-19, realism plan L1).

One cow in two detail levels, for instanced herds in the app (src/cattle.ts). The body is lofted elliptical sections;
legs, horns, ears and tail are tubes. Colours are per vertex (no textures). Every vertex also carries what
animates it, in its UV: u = part / 8 (1-4 legs: left front, right front, left hind, right hind; 5 head and neck;
6 tail), v = how much it follows that part (0..1). The app swings the legs, lowers the head to graze and sways the
tail in the vertex shader. Facing +X, feet at z = 0 (glTF: +X forward, +Y up).
Run: /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P blender/scripts/make_cattle.py

EVIDENCE (reference/species/white-fulani-cattle/, captions.md there):
  white coat, a hump over the shoulders, a deep dewlap, long legs                 commons-cow-standing, commons-cow-and-calf
  long horns going up and out in a lyre shape, pale with dark tips                commons-bull-head, commons-herd-to-grazing
  dark muzzle, hooves and tail switch                                             commons-bull-head, commons-cow-standing
GUESSES: exact proportions (about 1.3 m at the withers, 2.3 m nose to tail), horn length (about 0.6 m), the grey on
the neck and hump, the animation pivots.
"""
import math
import os

import bpy
import bmesh
from mathutils import Quaternion, Vector

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "assets", "animals")
PREVIEW = os.path.join(ROOT, "blender", "previews", "cattle.png")
LEGS = {1: (0.42, 0.16), 2: (0.42, -0.16), 3: (-0.55, 0.15), 4: (-0.55, -0.15)}
WHITE = (0.86, 0.84, 0.78)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


# Lofted sections along x: (x, centre height, half width, half height). From the photos: a deep barrel, the hump
# rising over the shoulders, a deep dewlap under the neck, a long head sloping down to the muzzle.
BODY = [(-0.95, 1.1, 0.1, 0.1), (-0.88, 1.06, 0.26, 0.24), (-0.72, 1.01, 0.34, 0.35), (-0.45, 0.97, 0.37, 0.39),
        (-0.15, 0.93, 0.39, 0.42), (0.15, 0.95, 0.38, 0.42), (0.35, 1.01, 0.34, 0.42), (0.48, 1.04, 0.29, 0.4),
        (0.6, 1.06, 0.21, 0.33), (0.67, 1.09, 0.1, 0.16)]
NECK = [(0.5, 1.03, 0.21, 0.34), (0.72, 1.04, 0.17, 0.29), (0.9, 1.14, 0.14, 0.2), (1.0, 1.2, 0.13, 0.15)]
HEAD = [(0.96, 1.24, 0.11, 0.11), (1.04, 1.24, 0.14, 0.15), (1.18, 1.17, 0.12, 0.13), (1.32, 1.09, 0.095, 0.1),
        (1.42, 1.04, 0.085, 0.08), (1.47, 1.02, 0.035, 0.04)]


def loft(bm, sections, n):
    """Elliptical rings along x, closed at both ends; returns its vertices."""
    rings = [[bm.verts.new((x, a * math.cos(2 * math.pi * k / n), zc + b * math.sin(2 * math.pi * k / n))) for k in range(n)]
             for x, zc, a, b in sections]
    for r0, r1 in zip(rings, rings[1:]):
        for k in range(n):
            bm.faces.new((r0[k], r0[(k + 1) % n], r1[(k + 1) % n], r1[k]))  # outward, counter-clockwise
    for ring, rev in ((rings[0], False), (rings[-1], True)):
        c = bm.verts.new(sum((v.co for v in ring), Vector()) / n)
        for k in range(n):
            f = (ring[k], ring[(k + 1) % n], c)
            bm.faces.new(f[::-1] if not rev else f)
    return [v for r in rings for v in r]


def tube(bm, pts, radii, sides):
    """A closed tube through pts (Vectors) with the given radii, added to bm; returns its vertices."""
    rings = []
    out = []
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        a = d.cross(Vector((0, 0, 1)) if abs(d.z) < 0.9 else Vector((1, 0, 0))).normalized()
        b = d.cross(a)
        ring = [bm.verts.new(p + (a * math.cos(2 * math.pi * k / sides) + b * math.sin(2 * math.pi * k / sides)) * radii[i])
                for k in range(sides)]
        rings.append(ring)
        out += ring
    for r0, r1 in zip(rings, rings[1:]):
        for k in range(sides):
            bm.faces.new((r0[k], r0[(k + 1) % sides], r1[(k + 1) % sides], r1[k]))
    tip = bm.verts.new(pts[-1] + (pts[-1] - pts[-2]).normalized() * radii[-1])
    out.append(tip)
    for k in range(sides):
        bm.faces.new((rings[-1][k], rings[-1][(k + 1) % sides], tip))
    return out


def build(name, n, sides):
    me = bpy.data.meshes.new(name)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    bm = bmesh.new()
    loft(bm, BODY, n)
    loft(bm, NECK, n)
    loft(bm, HEAD, n)
    # Ears, short and sideways.
    for s_ in (1, -1):
        tube(bm, [Vector((1.03, 0.1 * s_, 1.28)), Vector((1.02, 0.2 * s_, 1.27)), Vector((1.0, 0.29 * s_, 1.24))], [0.035, 0.045, 0.03], max(3, sides - 3))
    # Legs: forearm or thigh, then the thin cannon bone down to the hoof (photos: long legs).
    for part, (x, y) in LEGS.items():
        if part <= 2:
            pts = [(x, y, 0.98), (x + 0.01, y, 0.62), (x, y, 0.38), (x + 0.01, y, 0.08), (x + 0.03, y, 0.0)]
            rad = [0.13, 0.085, 0.055, 0.06, 0.055]
        else:
            pts = [(x + 0.05, y, 1.02), (x + 0.04, y, 0.64), (x - 0.05, y, 0.42), (x - 0.02, y, 0.08), (x, y, 0.0)]
            rad = [0.19, 0.095, 0.055, 0.06, 0.055]
        tube(bm, [Vector(p) for p in pts], rad, sides)
    horn_verts = []
    # Horns: up and out from the poll, then up, a lyre (photos), pale with dark tips.
    k = 7
    for s_ in (1, -1):
        pts = [Vector((1.04 - 0.12 * t, s_ * (0.09 + 0.26 * math.sin(t * math.pi * 0.55)), 1.34 + 0.5 * t)) for t in (i / k for i in range(k + 1))]
        horn_verts += tube(bm, pts, [0.045 * (1 - i / k) + 0.008 for i in range(k + 1)], sides)
    # Tail: from the tailhead down nearly to the hocks, with a dark switch.
    pts = [Vector((-0.9 - 0.04 * t, 0, 1.1 - 0.68 * t)) for t in (i / 6 for i in range(7))]
    tail_verts = tube(bm, pts, [0.03, 0.026, 0.022, 0.02, 0.02, 0.045, 0.03], max(3, sides - 2))
    bm.normal_update()
    bm.verts.index_update()
    horn_set = {v.index for v in horn_verts}
    tail_set = {v.index for v in tail_verts}
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    colour_and_parts(me, horn_set, tail_set)
    return ob


def smooth(e0, e1, v):
    t = min(max((v - e0) / (e1 - e0), 0.0), 1.0)
    return t * t * (3 - 2 * t)


def colour_and_parts(me, horn_set, tail_set):
    col = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    uv = me.uv_layers.new(name="Anim")
    part_w = []
    for v in me.vertices:
        x, y, z = v.co
        c = list(WHITE)
        part, w = 0, 0.0
        if v.index in horn_set:
            t = smooth(1.45, 1.9, z)
            c = [0.74 - 0.55 * t, 0.70 - 0.53 * t, 0.6 - 0.45 * t]
            part, w = 5, 1.0
        elif v.index in tail_set:
            c = [0.12, 0.11, 0.1] if z < 0.62 else list(WHITE)
            part, w = 6, smooth(1.15, 0.7, z)
        else:
            # Light grey on the neck and hump; dark muzzle and hooves (photos).
            grey = smooth(0.25, 0.6, x) * smooth(1.0, 1.35, z) * 0.18
            c = [c[0] - grey, c[1] - grey, c[2] - grey * 0.9]
            if x > 1.33:
                m = smooth(1.33, 1.42, x)
                c = [c[i] * (1 - m) + 0.13 * m for i in range(3)]
            if z < 0.07:
                c = [0.1, 0.09, 0.08]
            for leg, (lx, ly) in LEGS.items():
                if abs(x - lx) < 0.16 and abs(y - ly) < 0.13 and z < 0.98:
                    part, w = leg, smooth(0.98, 0.62, z)
                    break
            else:
                if x > 0.45 and z > 0.6:
                    part, w = 5, smooth(0.45, 0.9, x)
        col.data[v.index].color = (*c, 1.0)
        part_w.append((part / 8.0, w))
    for loop in me.loops:
        uv.data[loop.index].uv = part_w[loop.vertex_index]


def preview(objs):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 32
    scene.render.resolution_x, scene.render.resolution_y = 1200, 500
    world = bpy.data.worlds.new("w")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.6, 0.68, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.6
    scene.world = world
    mat = bpy.data.materials.new("cow")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    attr = nodes.new("ShaderNodeVertexColor")
    attr.layer_name = "Color"
    mat.node_tree.links.new(attr.outputs["Color"], nodes["Principled BSDF"].inputs["Base Color"])
    nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.8
    for i, ob in enumerate(objs):
        ob.data.materials.append(mat)
        ob.location = (0, -1.6 + 3.2 * i, 0)
        ob.rotation_euler = (0, 0, math.radians(-25))
    bpy.ops.mesh.primitive_plane_add(size=20)
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 4
    sun.rotation_euler = (math.radians(40), 0, math.radians(30))
    scene.collection.objects.link(sun)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.lens = 50
    cam.location = (7.5, 0, 1.6)
    cam.rotation_euler = (math.radians(86), 0, math.radians(90))
    scene.collection.objects.link(cam)
    scene.camera = cam
    scene.render.filepath = PREVIEW
    bpy.ops.render.render(write_still=True)
    for ob in objs:
        ob.location = (0, 0, 0)
        ob.rotation_euler = (0, 0, 0)


def main():
    reset()
    lod0 = build("cow_LOD0", 14, 8)
    lod1 = build("cow_LOD1", 6, 3)
    for ob in (lod0, lod1):
        print(f"[cattle] {ob.name}: {sum(len(p.vertices) - 2 for p in ob.data.polygons)} triangles, {len(ob.data.vertices)} vertices")
    preview([lod0, lod1])
    for ob in list(bpy.context.scene.objects):
        ob.select_set(ob.name.startswith("cow_LOD"))
    os.makedirs(OUT, exist_ok=True)
    kw = dict(filepath=os.path.join(OUT, "cattle.glb"), export_format="GLB", use_selection=True, export_yup=True,
              export_apply=True, export_texcoords=True, export_normals=True, export_materials="NONE")
    try:
        bpy.ops.export_scene.gltf(**kw, export_vertex_color="ACTIVE")
    except TypeError:
        bpy.ops.export_scene.gltf(**kw, export_colors=True)
    print("[cattle] wrote", kw["filepath"])


main()
