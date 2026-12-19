"""Shared tree generator for the phase 5 species scripts (blender/scripts/make_<species>.py).

A species script builds its own branch skeleton, leaf texture and bark, then calls run(). This module does
the rest the same way for every species: tubes along branches, meshes with the two UV sets the app reads
("UVMap" for textures, "ShadePart" = (baked shade, part: 0 bark, 1 leaves)), materials, the .glb export,
the 16-view impostor atlas, the .json the app reads, and a Cycles turntable on the Metal GPU.
"""
import bpy
import json
import math
import os
import sys

import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
BUILD = os.path.join(ROOT, "blender", "build")
PREVIEWS = os.path.join(ROOT, "blender", "previews")
TEXTURES = os.path.join(ROOT, "blender", "textures")


def args():
    a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    return set(a) or {"model", "impostor", "turntable"}


# ---- branch skeleton -----------------------------------------------------------------------------------
class Branch:
    def __init__(self, pts, radii, level):
        self.pts, self.radii, self.level = pts, radii, level
        self.children = []


def walk(b):
    yield b
    for c in b.children:
        yield from walk(c)


# ---- mesh building -------------------------------------------------------------------------------------
class MeshData:
    def __init__(self):
        self.v, self.f, self.uv, self.uv2, self.mat = [], [], [], [], []

    def add_face(self, idx, uvs, shade, part, mat):
        self.f.append(idx)
        self.uv.append(uvs)
        self.uv2.append([(shade[k] if isinstance(shade, list) else shade, part) for k in range(len(idx))])
        self.mat.append(mat)


def frames(pts):
    """Parallel-transport frames along a polyline."""
    tangents = []
    for i in range(len(pts)):
        a = pts[max(i - 1, 0)]
        c = pts[min(i + 1, len(pts) - 1)]
        tangents.append((c - a).normalized())
    up = Vector((1, 0, 0)) if abs(tangents[0].x) < 0.9 else Vector((0, 1, 0))
    n = tangents[0].cross(up).normalized()
    out = []
    for t in tangents:
        n = (n - t * n.dot(t)).normalized()
        out.append((t, n, t.cross(n)))
    return out


def add_tube(md, b, sides, shade, bark_tile_m, girth=None):
    """A tube along branch b. girth(theta, z) widens the trunk (level 0) where it returns more than 1."""
    fr = frames(b.pts)
    rings = []
    vlen = 0.0
    for i, (p, r) in enumerate(zip(b.pts, b.radii)):
        if i > 0:
            vlen += (b.pts[i] - b.pts[i - 1]).length
        t, n, bn = fr[i]
        ring = []
        for j in range(sides):
            th = j / sides * math.tau
            rr = r * (girth(th, p.z) if (girth and b.level == 0) else 1.0)
            ring.append(len(md.v))
            md.v.append(p + (n * math.cos(th) + bn * math.sin(th)) * rr)
        rings.append((ring, vlen))
    circ = max(1, round(math.tau * b.radii[0] / bark_tile_m))
    for i in range(len(rings) - 1):
        (r0, v0), (r1, v1) = rings[i], rings[i + 1]
        for j in range(sides):
            j1 = (j + 1) % sides
            u0, u1 = j / sides * circ, (j + 1) / sides * circ
            md.add_face([r0[j], r0[j1], r1[j1], r1[j]],
                        [(u0, v0 / bark_tile_m), (u1, v0 / bark_tile_m), (u1, v1 / bark_tile_m), (u0, v1 / bark_tile_m)],
                        shade, 0.0, 0)


def add_card(md, corners, shade, uvs=None):
    """One leaf card (4 corners, texture corners (0,0) (1,0) (1,1) (0,1) unless uvs is given); shade is a
    list for the 4 corners or one value."""
    base = len(md.v)
    md.v.extend(corners)
    md.add_face([base, base + 1, base + 2, base + 3], uvs or [(0, 0), (1, 0), (1, 1), (0, 1)], shade, 1.0, 1)


def mesh_object(md, name, lod, mats):
    mesh = bpy.data.meshes.new(f"{name}_LOD{lod}")
    mesh.from_pydata([tuple(v) for v in md.v], [], md.f)
    uv = mesh.uv_layers.new(name="UVMap")
    uv2 = mesh.uv_layers.new(name="ShadePart")
    flat_uv = [c for face in md.uv for c in face]
    flat_uv2 = [c for face in md.uv2 for c in face]
    uv.data.foreach_set("uv", np.array(flat_uv, dtype=np.float32).ravel())
    uv2.data.foreach_set("uv", np.array(flat_uv2, dtype=np.float32).ravel())
    for m in mats:
        mesh.materials.append(m)
    mesh.polygons.foreach_set("material_index", np.array(md.mat, dtype=np.int32))
    mesh.polygons.foreach_set("use_smooth", np.ones(len(md.f), dtype=bool))
    mesh.update()
    obj = bpy.data.objects.new(f"LOD{lod}", mesh)
    bpy.context.scene.collection.objects.link(obj)
    print(f"[tree] LOD{lod}: {len(md.f)} faces, {sum(len(f) - 2 for f in md.f)} triangles")
    return obj


# ---- images --------------------------------------------------------------------------------------------
def to_srgb(rgb):
    return np.where(rgb <= 0.0031308, rgb * 12.92, 1.055 * np.power(np.maximum(rgb, 0), 1 / 2.4) - 0.055)


def bleed(rgb, a, steps=12):
    """Spread colour into transparent pixels so mipmaps do not darken leaf edges."""
    filled = rgb.copy()
    mask = a > 0.5
    for _ in range(steps):
        shifted = [np.roll(filled, s, axis=ax) for ax in (0, 1) for s in (-1, 1)]
        masks = [np.roll(mask, s, axis=ax) for ax in (0, 1) for s in (-1, 1)]
        acc = np.zeros_like(filled)
        cnt = np.zeros(mask.shape, np.float32)
        for sv, sm in zip(shifted, masks):
            acc += sv * sm[..., None]
            cnt += sm
        grow_px = (~mask) & (cnt > 0)
        filled[grow_px] = acc[grow_px] / cnt[grow_px][:, None]
        mask = mask | grow_px
    return filled


def save_leaf_image(rgb, a, path):
    """rgb is linear and top row first; returns the Blender image and the mean linear colour of the leaves."""
    size_y, size_x = a.shape
    filled = bleed(rgb, a)
    img = bpy.data.images.new(os.path.basename(path), size_x, size_y, alpha=True)
    px = np.dstack([to_srgb(filled), a]).astype(np.float32)
    img.pixels.foreach_set(px[::-1].ravel())  # Blender images start at the bottom row
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()
    mean = (filled[a > 0.5]).mean(axis=0)
    return img, [float(x) for x in mean]


def save_rgb(rgb, w, h, path, srgb):
    if srgb:
        rgb = to_srgb(rgb)
    img = bpy.data.images.new(os.path.basename(path), w, h, alpha=False)
    img.pixels.foreach_set(np.dstack([rgb, np.ones((h, w), np.float32)]).astype(np.float32).ravel())
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)


def load_pixels(path, non_color=False):
    """Linear RGB of an image, bottom row first (Blender order), and its size."""
    img = bpy.data.images.load(path)
    if non_color:
        img.colorspace_settings.name = "Non-Color"
    w, h = img.size
    px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)[..., :3]
    bpy.data.images.remove(img)
    return px, w, h


def pale_bark(src_diff, src_nrm, name, grey=0.30, contrast=0.4, relief=0.35, patches=0.18, tint=(1.03, 1.0, 0.95),
              seed=5):
    """Pale grey bark from a photo texture: keep its pattern, drop its colour, flatten contrast and relief, and
    add faint paler patches like lichen. Returns (colour path, normal path) in blender/textures/."""
    px, w, h = load_pixels(os.path.join(TEXTURES, src_diff))
    lum = px @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    lum = lum.mean() + (lum - lum.mean()) * contrast
    rng = np.random.default_rng(seed)
    blot = np.zeros((h, w), np.float32)
    yy, xx = np.mgrid[0:h, 0:w]
    for _ in range(40):  # soft blotches, tiling
        cx, cy, r = rng.uniform(0, w), rng.uniform(0, h), rng.uniform(20, 90)
        dx = np.minimum(abs(xx - cx), w - abs(xx - cx))
        dy = np.minimum(abs(yy - cy), h - abs(yy - cy))
        blot += np.exp(-(dx ** 2 + dy ** 2) / (2 * r * r)) * rng.uniform(0.3, 1)
    blot = np.clip(blot, 0, 1)
    g = lum / lum.mean() * grey * (1 + patches * blot)
    rgb = np.clip(g[..., None] * np.array(tint, np.float32), 0, 1)
    diff_path = os.path.join(TEXTURES, f"{name}_bark_diff.png")
    save_rgb(rgb, w, h, diff_path, srgb=True)

    n, nw, nh = load_pixels(os.path.join(TEXTURES, src_nrm), non_color=True)
    n = n * 2 - 1
    n[..., :2] *= relief
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    nrm_path = os.path.join(TEXTURES, f"{name}_bark_nor.png")
    save_rgb(n * 0.5 + 0.5, nw, nh, nrm_path, srgb=False)
    return diff_path, nrm_path


# ---- materials -----------------------------------------------------------------------------------------
def image_node(nt, path, non_color=False):
    n = nt.nodes.new("ShaderNodeTexImage")
    n.image = bpy.data.images.load(path, check_existing=True)
    if non_color:
        n.image.colorspace_settings.name = "Non-Color"
    return n


def make_materials(bark_diff, bark_nrm, leaf_img):
    bark = bpy.data.materials.new("bark")
    bark.use_nodes = True
    nt = bark.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    diff = image_node(nt, bark_diff)
    nrm = image_node(nt, bark_nrm, True)
    nmap = nt.nodes.new("ShaderNodeNormalMap")
    nt.links.new(diff.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(nrm.outputs["Color"], nmap.inputs["Color"])
    nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    bsdf.inputs["Roughness"].default_value = 0.9

    leaves = bpy.data.materials.new("leaves")
    leaves.use_nodes = True
    nt = leaves.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = leaf_img
    clip = nt.nodes.new("ShaderNodeMath")
    clip.operation = "GREATER_THAN"  # the glTF exporter writes this as alpha mode MASK
    clip.inputs[1].default_value = 0.5
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tex.outputs["Alpha"], clip.inputs[0])
    nt.links.new(clip.outputs["Value"], bsdf.inputs["Alpha"])
    bsdf.inputs["Roughness"].default_value = 0.55
    leaves.use_backface_culling = False
    return bark, leaves


def unlit_variants(mats):
    """Copies that show only the surface colour (for the impostor atlas, lit later in the app)."""
    out = []
    for m in mats:
        u = m.copy()
        u.name = m.name + "_unlit"
        nt = u.node_tree
        bsdf = nt.nodes["Principled BSDF"]
        outn = nt.nodes["Material Output"]
        em = nt.nodes.new("ShaderNodeEmission")
        tr = nt.nodes.new("ShaderNodeBsdfTransparent")
        mixs = nt.nodes.new("ShaderNodeMixShader")
        col_link = bsdf.inputs["Base Color"].links[0].from_socket
        nt.links.new(col_link, em.inputs["Color"])
        # Darken by the baked shade (second UV map, u) like the app does for meshes.
        uvn = nt.nodes.new("ShaderNodeUVMap")
        uvn.uv_map = "ShadePart"
        sep = nt.nodes.new("ShaderNodeSeparateXYZ")
        mul = nt.nodes.new("ShaderNodeVectorMath")
        mul.operation = "SCALE"
        nt.links.new(uvn.outputs["UV"], sep.inputs[0])
        nt.links.new(col_link, mul.inputs[0])
        nt.links.new(sep.outputs["X"], mul.inputs["Scale"])
        nt.links.new(mul.outputs["Vector"], em.inputs["Color"])
        if bsdf.inputs["Alpha"].links:
            nt.links.new(bsdf.inputs["Alpha"].links[0].from_socket, mixs.inputs["Fac"])
        else:
            mixs.inputs["Fac"].default_value = 1.0
        nt.links.new(tr.outputs[0], mixs.inputs[1])
        nt.links.new(em.outputs[0], mixs.inputs[2])
        nt.links.new(mixs.outputs[0], outn.inputs["Surface"])
        out.append(u)
    return out


# ---- render setup --------------------------------------------------------------------------------------
def use_metal(scene, samples):
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "METAL"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == "METAL"  # the Apple GPU only
    scene.cycles.device = "GPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = samples > 16
    scene.render.film_transparent = True
    print("[tree] Cycles devices:", [d.name for d in prefs.devices if d.use])


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.unit_settings.system = "METRIC"
    return s


def run(name, species, objs, mats, leaf_mean, leaf_shades, turntable_view, leaves_view, height_ref=None, impostor_cell=512):
    """Export, impostor atlas, .json and turntable for a species whose LOD0-2 objects are built.
    turntable_view = (distance, camera height, look-at height); leaves_view = (azimuth deg, distance,
    camera height, look-at height) for the close-up of leaves. height_ref: the height the app scales by, if not the
    model's top (a liana is built round a host tree of that height, and placed at the host's height). impostor_cell:
    pixels per atlas view (a plant never drawn as an impostor can use a tiny one)."""
    NAME = name
    stages = args()
    os.makedirs(BUILD, exist_ok=True)
    os.makedirs(PREVIEWS, exist_ok=True)
    scene = bpy.context.scene
    bark, leaves = mats
    lod0 = objs[0]
    xs = [v.co.x for v in lod0.data.vertices]
    ys = [v.co.y for v in lod0.data.vertices]
    zs = [v.co.z for v in lod0.data.vertices]
    crown_r = max(max(abs(min(xs)), abs(max(xs))), max(abs(min(ys)), abs(max(ys))))
    top = max(zs)
    ortho = max(2 * crown_r, top) * 1.04
    centre_z = top / 2
    info = {
        "species": species,
        "height_m": round(height_ref or top, 2),
        "crown_radius_m": round(crown_r, 2),
        "leaf_mean_linear_rgb": leaf_mean,
        "leaf_shade_mean": round(float(np.mean(leaf_shades)), 3),
        "impostor": {"columns": 4, "rows": 4, "azimuths": 8, "elevations_deg": [8, 45],
                     "size_m": round(ortho, 2), "centre_y_m": round(centre_z, 2)},
        "lods": [{"name": o.name, "triangles": sum(len(p.vertices) - 2 for p in o.data.polygons)} for o in objs],
    }

    if "model" in stages:
        for o in objs:
            o.select_set(True)
        path = os.path.join(BUILD, f"{NAME}.glb")
        bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True,
                                  export_yup=True, export_apply=False)
        print("[tree] wrote", path)

    if "impostor" in stages:
        use_metal(scene, 16)
        unlit = unlit_variants([bark, leaves])
        for o in objs[1:]:
            o.hide_render = True
        lod0.data.materials[0] = unlit[0]
        lod0.data.materials[1] = unlit[1]
        cam_data = bpy.data.cameras.new("imp")
        cam_data.type = "ORTHO"
        cam_data.ortho_scale = ortho
        cam = bpy.data.objects.new("imp", cam_data)
        scene.collection.objects.link(cam)
        scene.camera = cam
        scene.render.resolution_x = scene.render.resolution_y = impostor_cell
        scene.render.image_settings.file_format = "PNG"
        scene.render.image_settings.color_mode = "RGBA"
        scene.view_settings.view_transform = "Standard"
        cell = impostor_cell
        atlas = np.zeros((cell * 4, cell * 4, 4), np.float32)
        for e, elev in enumerate(info["impostor"]["elevations_deg"]):
            for a in range(8):
                az = a / 8 * math.tau
                el = math.radians(elev)
                target = Vector((0, 0, centre_z))
                d = Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)))
                cam.location = target + d * 200
                cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
                f = os.path.join(BUILD, f"_imp_{e}_{a}.png")
                scene.render.filepath = f
                bpy.ops.render.render(write_still=True)
                img = bpy.data.images.load(f)
                px = np.array(img.pixels[:], np.float32).reshape(cell, cell, 4)[::-1]
                bpy.data.images.remove(img)
                os.remove(f)
                idx = e * 8 + a
                r, c = idx // 4, idx % 4
                atlas[r * cell:(r + 1) * cell, c * cell:(c + 1) * cell] = px
        out = bpy.data.images.new("atlas", cell * 4, cell * 4, alpha=True)
        out.pixels.foreach_set(atlas[::-1].ravel())
        out.filepath_raw = os.path.join(BUILD, f"{NAME}_impostor.png")
        out.file_format = "PNG"
        out.save()
        lod0.data.materials[0] = bark
        lod0.data.materials[1] = leaves
        print("[tree] wrote impostor atlas")

    with open(os.path.join(BUILD, f"{NAME}.json"), "w") as fh:
        json.dump(info, fh, indent=2)

    if "turntable" in stages:
        use_metal(scene, 96)
        scene.render.film_transparent = False
        scene.view_settings.view_transform = "AgX"
        world = bpy.data.worlds.new("w")
        scene.world = world
        world.use_nodes = True
        world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.55, 0.62, 0.72, 1)
        world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.9
        sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
        sun.data.energy = 4.0
        sun.data.angle = math.radians(1.5)
        sun.rotation_euler = (math.radians(50), 0, math.radians(135))
        scene.collection.objects.link(sun)
        ground = bpy.data.meshes.new("ground")
        ground.from_pydata([(-3000, -3000, 0), (3000, -3000, 0), (3000, 3000, 0), (-3000, 3000, 0)], [], [(0, 1, 2, 3)])
        gmat = bpy.data.materials.new("ground")
        gmat.use_nodes = True
        gmat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.12, 0.08, 0.05, 1)
        ground.materials.append(gmat)
        scene.collection.objects.link(bpy.data.objects.new("ground", ground))
        for o in objs[1:]:
            o.hide_render = True
        cam_data = bpy.data.cameras.new("tt")
        cam_data.lens = 50
        cam = bpy.data.objects.new("tt", cam_data)
        scene.collection.objects.link(cam)
        scene.camera = cam
        scene.render.resolution_x, scene.render.resolution_y = 1500, 1000
        shots = {"turntable": [(0,) + tuple(turntable_view)], "leaves": [tuple(leaves_view)]}
        for name, views in shots.items():
            az, dist, z, look_z = views[0]
            if name == "turntable":
                # Three angles side by side in one wide frame: render each and join.
                parts = []
                for k, azd in enumerate((0, 120, 240)):
                    a = math.radians(azd)
                    cam.location = Vector((math.sin(a) * dist, -math.cos(a) * dist, z))
                    cam.rotation_euler = (Vector((0, 0, look_z)) - cam.location).to_track_quat("-Z", "Y").to_euler()
                    scene.render.resolution_x, scene.render.resolution_y = 700, 1000
                    f = os.path.join(BUILD, f"_tt_{k}.png")
                    scene.render.filepath = f
                    bpy.ops.render.render(write_still=True)
                    parts.append(f)
                print("[tree] turntable parts:", parts)
            else:
                a = math.radians(az)
                # Find a leafy branch end to look at, from close by.
                cam.location = Vector((math.sin(a) * dist, -math.cos(a) * dist, z))
                tgt = Vector((math.sin(a) * dist * 0.15, -math.cos(a) * dist * 0.15, look_z))
                cam.rotation_euler = (tgt - cam.location).to_track_quat("-Z", "Y").to_euler()
                scene.render.resolution_x, scene.render.resolution_y = 1000, 1000
                scene.render.filepath = os.path.join(PREVIEWS, f"{NAME}_leaves.png")
                bpy.ops.render.render(write_still=True)
        print("[tree] turntable done")

