"""Village houses (approved 2026-12-19, reference/realism-brief.md: Villages, roads and planted trees).

Two types, each with a near and a far detail level, in one file:
  hut    round hut: mud-brick wall, conical thatch roof with a deep overhang, a dark doorway
  house  rectangular house: mud-brick walls, a low hipped roof of rusty corrugated metal, a door and two windows
Run: /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P blender/scripts/make_houses.py
Writes blender/build/houses.glb (objects hut_LOD0, hut_LOD1, house_LOD0, house_LOD1, real metres, base at y = 0) and a
preview in blender/previews/houses.png. Textures are drawn here (numpy), so nothing outside is used.

EVIDENCE (reference/photos/08-farms-cattle-villages/, captions.md there):
  round thatched huts with mud-brick walls, roofs reaching low                 the-mambilla-plateau-nigeria-06, gembu-mountain
  rectangular mud-brick houses with rusty corrugated roofs                     -06 (behind the hut), -11 (village from above)
  red-brown walls the colour of the soil; roofs from rust-brown to grey        -11, settlements-14
GUESSES: every size (hut about 5 m across, house about 7 x 4.5 m), roof pitches, the overhangs, where doors and windows
are, the texture detail.
"""
import math
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import treegen as tg  # noqa: E402


# ---- textures --------------------------------------------------------------------------------------------
def texture(name, size, painter):
    rgb = painter(size).astype(np.float32)
    path = os.path.join(tg.TEXTURES, f"village_{name}.png")
    tg.save_rgb(rgb[::-1].copy(), size, size, path, srgb=True)
    return path


def mud(size):
    """Mud brick: red-brown courses of bricks, patchy render, darker at the foot."""
    rng = np.random.default_rng(3)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32) / size
    base = np.array([0.33, 0.17, 0.09], np.float32)
    course = (yy * 14) % 1.0
    row = np.floor(yy * 14)
    brick = ((xx * 7 + 0.5 * (row % 2)) % 1.0)
    mortar = (course < 0.08) | (brick < 0.04)
    noise = rng.normal(0, 0.06, (size, size)).astype(np.float32)
    blot = np.zeros((size, size), np.float32)
    for _ in range(25):
        cx, cy, r = rng.uniform(0, 1, 2).tolist() + [rng.uniform(0.05, 0.2)]
        blot += np.exp(-(((xx - cx) ** 2 + (yy - cy) ** 2) / (2 * r * r))) * rng.uniform(-0.15, 0.2)
    shade = 1 + noise + blot - 0.25 * mortar - 0.25 * np.clip(1 - yy * 6, 0, 1)
    return np.clip(base[None, None, :] * shade[..., None], 0, 1)


def thatch(size):
    """Thatch: grey-gold straw in long strands running down the roof, darker weathered bands."""
    rng = np.random.default_rng(5)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32) / size
    out = np.zeros((size, size, 3), np.float32)
    straw = np.array([0.36, 0.29, 0.17], np.float32)
    strands = np.zeros((size, size), np.float32)
    for _ in range(900):
        x0, ln, w = rng.uniform(0, 1), rng.uniform(0.2, 0.6), rng.uniform(0.002, 0.005)
        y0 = rng.uniform(-0.2, 1)
        m = (np.abs(xx - x0 - (yy - y0) * rng.uniform(-0.05, 0.05)) < w) & (yy > y0) & (yy < y0 + ln)
        strands[m] = rng.uniform(-0.3, 0.3)
    layers = 0.15 * np.sin(yy * math.pi * 10) ** 8
    out[:] = straw[None, None, :] * (1 + strands - layers)[..., None]
    grey = np.array([0.3, 0.29, 0.26], np.float32)
    weather = np.clip(0.4 + 0.3 * np.sin(xx * 9.1) * np.sin(yy * 5.3), 0, 1)[..., None]
    return np.clip(out * (1 - 0.4 * weather) + grey * 0.4 * weather, 0, 1)


def zinc(size):
    """Corrugated metal: ridges along the slope, rust from brown to orange in streaks and patches, some grey left."""
    rng = np.random.default_rng(7)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32) / size
    ridge = 0.85 + 0.15 * np.sin(xx * math.pi * 2 * 24)
    rust = np.zeros((size, size), np.float32)
    for _ in range(40):
        cx, cy, r = rng.uniform(0, 1), rng.uniform(0, 1), rng.uniform(0.04, 0.25)
        rust += np.exp(-(((xx - cx) ** 2) / (2 * (r * 0.4) ** 2) + ((yy - cy) ** 2) / (2 * r * r))) * rng.uniform(0.3, 1)
    rust = np.clip(rust + 0.35, 0, 1)
    metal = np.array([0.26, 0.26, 0.25], np.float32)
    brown = np.array([0.28, 0.12, 0.05], np.float32)
    orange = np.array([0.4, 0.17, 0.06], np.float32)
    col = metal * (1 - rust[..., None]) + (brown * (1 - rust[..., None] * 0.5) + orange * rust[..., None] * 0.5) * rust[..., None]
    sheets = np.where((xx * 5) % 1 < 0.01, 0.7, 1.0)
    return np.clip(col * (ridge * sheets)[..., None], 0, 1)


# ---- geometry --------------------------------------------------------------------------------------------
class Mesh:
    def __init__(self):
        self.v, self.f, self.uv, self.mat = [], [], [], []

    def quad(self, a, b, c, d, uvs, mat):
        base = len(self.v)
        self.v += [a, b, c, d]
        self.f.append([base, base + 1, base + 2, base + 3])
        self.uv.append(uvs)
        self.mat.append(mat)

    def tri(self, a, b, c, uvs, mat):
        base = len(self.v)
        self.v += [a, b, c]
        self.f.append([base, base + 1, base + 2])
        self.uv.append(uvs)
        self.mat.append(mat)

    def build(self, name, mats):
        me = bpy.data.meshes.new(name)
        # Blender is z-up; glTF export turns it to y-up.
        me.from_pydata(self.v, [], self.f)
        uv = me.uv_layers.new(name="UVMap")
        uv.data.foreach_set("uv", np.array([c for face in self.uv for c in face], np.float32).ravel())
        for m in mats:
            me.materials.append(m)
        me.polygons.foreach_set("material_index", np.array(self.mat, np.int32))
        me.update()
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        return ob


def hut(sides, roof_rings):
    m = Mesh()
    R, wall, over, apex = 2.5, 2.0, 0.6, 4.7
    for i in range(sides):
        a0, a1 = i / sides * math.tau, (i + 1) / sides * math.tau
        p0 = (R * math.cos(a0), R * math.sin(a0)); p1 = (R * math.cos(a1), R * math.sin(a1))
        u0, u1 = i / sides * 6, (i + 1) / sides * 6
        if i == 0 and sides >= 12:  # the doorway: dark below 1.75 m, wall above
            m.quad((p0[0], p0[1], -0.2), (p1[0], p1[1], -0.2), (p1[0], p1[1], 1.75), (p0[0], p0[1], 1.75),
                   [(u0, 0), (u1, 0), (u1, 1), (u0, 1)], 2)
            m.quad((p0[0], p0[1], 1.75), (p1[0], p1[1], 1.75), (p1[0], p1[1], wall), (p0[0], p0[1], wall),
                   [(u0, 0.85), (u1, 0.85), (u1, 1), (u0, 1)], 0)
            continue
        m.quad((p0[0], p0[1], -0.2), (p1[0], p1[1], -0.2), (p1[0], p1[1], wall), (p0[0], p0[1], wall),
               [(u0, 0), (u1, 0), (u1, 1), (u0, 1)], 0)
    # Conical roof from the eave (overhanging) to the apex, in rings, with a little sag.
    Re, ze = R + over, wall - 0.25
    rings = [(Re * (1 - t), ze + (apex - ze) * t - 0.15 * math.sin(math.pi * t)) for t in [k / roof_rings for k in range(roof_rings + 1)]]
    for i in range(sides):
        a0, a1 = i / sides * math.tau, (i + 1) / sides * math.tau
        for k in range(roof_rings):
            (r0, z0), (r1, z1) = rings[k], rings[k + 1]
            q = [(r0 * math.cos(a0), r0 * math.sin(a0), z0), (r0 * math.cos(a1), r0 * math.sin(a1), z0),
                 (r1 * math.cos(a1), r1 * math.sin(a1), z1), (r1 * math.cos(a0), r1 * math.sin(a0), z1)]
            v0, v1 = k / roof_rings, (k + 1) / roof_rings
            uvs = [(i / sides * 4, v0), ((i + 1) / sides * 4, v0), ((i + 1) / sides * 4, v1), (i / sides * 4, v1)]
            m.quad(*q, uvs, 1)
            # Underside of the overhang (seen from below), same material.
            m.quad(q[3], q[2], q[1], q[0], uvs[::-1], 1)
    return m


def house(lod):
    m = Mesh()
    L, Wd, wall, over, rise = 3.6, 2.3, 2.6, 0.35, 1.0  # half length, half width
    # Walls: four sides, with dark door and windows on the front at LOD0 (as separate dark quads just outside).
    corners = [(-L, -Wd), (L, -Wd), (L, Wd), (-L, Wd)]
    for i in range(4):
        (x0, y0), (x1, y1) = corners[i], corners[(i + 1) % 4]
        ln = math.hypot(x1 - x0, y1 - y0)
        m.quad((x0, y0, -0.25), (x1, y1, -0.25), (x1, y1, wall), (x0, y0, wall),
               [(0, 0), (ln / 2.5, 0), (ln / 2.5, 1.1), (0, 1.1)], 0)
    if lod == 0:
        e = -Wd - 0.02
        for (cx, w, z0, z1) in [(-0.6, 0.9, 0.0, 2.0), (-2.4, 0.8, 1.0, 1.8), (1.6, 0.8, 1.0, 1.8)]:
            m.quad((cx - w / 2, e, z0), (cx + w / 2, e, z0), (cx + w / 2, e, z1), (cx - w / 2, e, z1), [(0, 0), (1, 0), (1, 1), (0, 1)], 2)
    # Hipped roof: two trapezoids and two triangles over the eaves.
    Le, We, z = L + over, Wd + over, wall - 0.1
    ridge = Le - We
    top = z + rise
    A, B, C, D = (-Le, -We, z), (Le, -We, z), (Le, We, z), (-Le, We, z)
    P, Q = (-ridge, 0, top), (ridge, 0, top)
    m.quad(A, B, Q, P, [(0, 0), (4, 0), (3.5, 1.4), (0.5, 1.4)], 1)
    m.quad(C, D, P, Q, [(0, 0), (4, 0), (3.5, 1.4), (0.5, 1.4)], 1)
    m.tri(B, C, Q, [(0, 0), (2.2, 0), (1.1, 1.4)], 1)
    m.tri(D, A, P, [(0, 0), (2.2, 0), (1.1, 1.4)], 1)
    # Underside of the eaves.
    m.quad(P, Q, B, A, [(0, 0), (4, 0), (4, 1), (0, 1)], 1)
    m.quad(Q, P, D, C, [(0, 0), (4, 0), (4, 1), (0, 1)], 1)
    return m


def material(name, image_path, rough, metal=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if image_path:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(image_path)
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = (0.02, 0.018, 0.015, 1)
    return mat


def main():
    tg.reset_scene()
    os.makedirs(tg.BUILD, exist_ok=True)
    os.makedirs(tg.PREVIEWS, exist_ok=True)
    mud_p, thatch_p, zinc_p = texture("mud", 512, mud), texture("thatch", 512, thatch), texture("zinc", 512, zinc)
    m_mud, m_thatch, m_zinc, m_dark = material("mud", mud_p, 0.95), material("thatch", thatch_p, 1.0), material("zinc", zinc_p, 0.6, 0.3), material("dark", None, 1.0)
    objs = [
        hut(20, 4).build("hut_LOD0", [m_mud, m_thatch, m_dark]),
        hut(8, 1).build("hut_LOD1", [m_mud, m_thatch, m_dark]),
        house(0).build("house_LOD0", [m_mud, m_zinc, m_dark]),
        house(1).build("house_LOD1", [m_mud, m_zinc, m_dark]),
    ]
    for o in objs:
        print(f"[houses] {o.name}: {sum(len(p.vertices) - 2 for p in o.data.polygons)} triangles")
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(tg.BUILD, "houses.glb"), export_format="GLB", use_selection=True, export_yup=True)
    # Preview: the near hut and house side by side in daylight.
    for o in objs:
        o.hide_render = "LOD1" in o.name
    objs[0].location.x = -4.5
    objs[2].location.x = 4.5
    tg.use_metal(bpy.context.scene, 64)
    sc = bpy.context.scene
    sc.render.film_transparent = False
    sc.view_settings.view_transform = "AgX"
    world = bpy.data.worlds.new("w"); sc.world = world; world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.55, 0.62, 0.72, 1)
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN")); sun.data.energy = 4
    sun.rotation_euler = (math.radians(50), 0, math.radians(140)); sc.collection.objects.link(sun)
    g = bpy.data.meshes.new("g"); g.from_pydata([(-60, -60, 0), (60, -60, 0), (60, 60, 0), (-60, 60, 0)], [], [(0, 1, 2, 3)])
    gm = bpy.data.materials.new("gm"); gm.use_nodes = True
    gm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.25, 0.12, 0.06, 1)
    g.materials.append(gm); sc.collection.objects.link(bpy.data.objects.new("g", g))
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam); sc.camera = cam
    cam.location = (3, -16, 4.5)
    from mathutils import Vector
    cam.rotation_euler = (Vector((0, 0, 2)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    sc.render.resolution_x, sc.render.resolution_y = 1200, 700
    sc.render.filepath = os.path.join(tg.PREVIEWS, "houses.png")
    bpy.ops.render.render(write_still=True)
    print("[houses] done")


main()
