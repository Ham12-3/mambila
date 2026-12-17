"""Pouteria altissima (phase 5): the tall emergent of Ngel Nyaki, made from rules so it can be re-made.

Run (from the repo root):
  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P blender/scripts/make_pouteria.py -- [stages]
Stages (default: all): model impostor turntable

What it makes:
  blender/build/pouteria-altissima.glb          LOD0, LOD1, LOD2 meshes (real metres), bark + leaf materials
  blender/build/pouteria-altissima_impostor.png 16 views (8 around x 2 heights) in a 4 x 4 atlas, unlit colour
  blender/build/pouteria-altissima.json         sizes and impostor layout, read by the app
  blender/previews/pouteria-altissima_turntable.png and _leaves.png (Cycles on the Metal GPU)
  blender/textures/pouteria-altissima_leaves.png the generated leaf-cluster texture
Then scripts/build_trees.mjs optimises them into public/assets/trees/. Shared parts (meshes, materials, export,
impostor, turntable) are in treegen.py.

EVIDENCE (reference/species/pouteria-altissima/ and the realism brief):
  height about 45 m                     Ngel Nyaki specimen LUH 9591 label ("grow up about 45 meters tall")
  trunk up to 2 m across                same label ("up to 200cm in diameter"); we use 1.6 m at chest height
  straight clean cylindrical bole,
  slightly buttressed, pale grey bark   Flora of Tropical East Africa description (via JSTOR Global Plants)
  large simple elliptic leaves 20-30 cm,
  many straight side veins, clustered
  near the twig tips                    the three herbarium sheets
GUESSES (no photo of a living tree was found): the clean-bole length, the number and angle of the main
limbs, the crown width and its flat-domed shape, leaf colour in life, and the bark texture itself
(Poly Haven japanese_zelkova_bark, CC0, turned pale smooth grey by make_bark_textures()).
"""
import math
import os
import random
import sys

import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import treegen as tg  # noqa: E402

NAME = "pouteria-altissima"

# ---- shape (metres) ------------------------------------------------------------------------------------
H = 45.0                 # evidence: specimen label
DBH = 1.6                # evidence: label says up to 2 m
BOLE = 0.6 * H           # GUESS: clean bole to about 60% of the height, as emergents usually have
LIMBS = 5                # GUESS
CROWN_RADIUS = 12.0      # GUESS: crown about 24 m across
BUTTRESSES = 5           # evidence: "slightly buttressed"; count is a guess
BUTTRESS_H = 2.6
BUTTRESS_REACH = 0.55    # fraction of the trunk radius the fins stick out at the ground
BARK_TILE_M = 1.8        # the bark texture covers about 1.8 m
LEAF_CARD_M = 1.8        # one leaf-cluster card at LOD0

LODS = {
    # sides of trunk / limbs / branches, deepest branch level drawn, cards per twig tip, card size factor
    # Fuller, denser crown (asked for after the first look): more and bigger cards at every level.
    0: dict(sides=(20, 10, 6, 4, 3), depth=4, cards=5, card_scale=1.15, tips_per_twig=6),
    1: dict(sides=(10, 6, 4, 3, 3), depth=3, cards=5, card_scale=2.4, tips_per_twig=3),
    2: dict(sides=(6, 4, 3, 3, 3), depth=2, cards=7, card_scale=4.8, tips_per_twig=3),
}


# ---- branch skeleton -----------------------------------------------------------------------------------
def make_skeleton(seed=7):
    rng = random.Random(seed)
    # Trunk: straight with a slight lean, tapering from DBH/2 to about a third of that at the bole top.
    n = 24
    lean = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), 0)) * 0.012
    pts, radii = [], []
    for i in range(n + 1):
        t = i / n
        z = BOLE * 1.06 * t
        pts.append(Vector((lean.x * z, lean.y * z, z)))
        radii.append(DBH / 2 * (1.0 - 0.42 * t))
    trunk = tg.Branch(pts, radii, 0)

    top = pts[-2]
    r_top = radii[-2]
    for k in range(LIMBS):
        az = (k + rng.uniform(-0.25, 0.25)) / LIMBS * math.tau
        tilt = math.radians(rng.uniform(45, 62))
        d = Vector((math.cos(az) * math.sin(tilt), math.sin(az) * math.sin(tilt), math.cos(tilt)))
        start = top + Vector((0, 0, rng.uniform(-1.5, 0.8)))
        trunk.children.append(grow(rng, start, d, rng.uniform(11.5, 14), r_top * rng.uniform(0.6, 0.72), 1))
    return trunk


def grow(rng, start, d, length, radius, level):
    """A limb or branch: a gently curving tube, then 2-3 children from its end part."""
    seg = max(3, int(length / (1.4 if level < 3 else 0.9)))
    p, pts, radii = start.copy(), [start.copy()], [radius]
    d = d.normalized()
    for i in range(1, seg + 1):
        t = i / seg
        wobble = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))) * 0.12
        # Limbs rise, then outer branches turn outward and level off: a broad, flat-domed crown (GUESS).
        bend = Vector((0, 0, 0.10 if level == 1 else -0.03 * level))
        d = (d + wobble + bend).normalized()
        p = p + d * (length / seg)
        pts.append(p.copy())
        radii.append(radius * (1 - 0.6 * t))
    b = tg.Branch(pts, radii, level)
    if level < 4:
        count = {1: 4, 2: 3, 3: 3}[level]
        for c in range(count):
            at = 1.0 if c == 0 else rng.uniform(0.45, 0.85)
            i = min(len(pts) - 1, max(1, round(at * (len(pts) - 1))))
            base_dir = (pts[i] - pts[i - 1]).normalized()
            # Split away from the parent direction, around a random axis.
            axis = base_dir.cross(Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1)))).normalized()
            ang = math.radians(rng.uniform(25, 42))
            nd = (Matrix.Rotation(ang, 3, axis) @ base_dir)
            # Keep the crown inside its envelope: pull ends back toward the crown centre if they stray.
            centre = Vector((0, 0, BOLE + (H - BOLE) * 0.45))
            off = pts[i] - centre
            reach = math.hypot(off.x, off.y) / CROWN_RADIUS
            if reach > 0.75:
                nd = (nd - Vector((off.x, off.y, 0)).normalized() * (reach - 0.75) * 1.5).normalized()
            if pts[i].z > H - 3:
                nd.z = min(nd.z, 0.0)
            ln = length * rng.uniform(0.58, 0.72)
            b.children.append(grow(rng, pts[i], nd, ln, radii[i] * 0.72, level + 1))
    return b


# ---- mesh building -------------------------------------------------------------------------------------
def buttress_factor(theta, z):
    if z > BUTTRESS_H:
        return 1.0
    h = (1 - z / BUTTRESS_H) ** 2
    s = 0.0
    for k in range(BUTTRESSES):
        a = k / BUTTRESSES * math.tau + 0.4
        d = math.atan2(math.sin(theta - a), math.cos(theta - a))
        s += math.exp(-(d / 0.16) ** 2)
    return 1 + BUTTRESS_REACH * h * s + 0.12 * h


SHADES = []  # leaf-card shade values at LOD0, so the app can undo their average


def add_cards(md, rng, b, lod, inner=False):
    """Leaf-cluster cards along the outer part of the deepest drawn branches; with inner=True, a few along
    the branches one level up, to fill the middle of the crown."""
    cfg = LODS[lod]
    centre = Vector((0, 0, BOLE + (H - BOLE) * 0.45))
    size = LEAF_CARD_M * cfg["card_scale"]
    n_tips = 2 if inner else cfg["tips_per_twig"]
    for k in range(n_tips):
        if inner:
            t = 0.45 + 0.35 * k
        else:
            t = 1.0 if n_tips == 1 else 0.35 + 0.65 * k / (n_tips - 1)
        i = min(len(b.pts) - 1, round(t * (len(b.pts) - 1)))
        p = b.pts[i]
        out = p - centre
        out.z *= 1.8
        out = out.normalized()
        for _ in range(cfg["cards"]):
            normal = (Vector((0, 0, 1)) * 0.9 + out * 0.8 +
                      Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))) * 0.6).normalized()
            tang = normal.cross(Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), 0.01))).normalized()
            bit = normal.cross(tang)
            c = p + Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.6, 0.6))) * size * 0.5
            s = size * rng.uniform(0.8, 1.15) * 0.5
            corners = [c - tang * s - bit * s, c + tang * s - bit * s, c + tang * s + bit * s, c - tang * s + bit * s]
            # Shade: leaves deep inside the crown are darker (stand-in for self-shadowing).
            e = (c - centre)
            depth = math.sqrt((e.x / CROWN_RADIUS) ** 2 + (e.y / CROWN_RADIUS) ** 2 + (e.z / ((H - BOLE) * 0.6)) ** 2)
            shade = 0.6 + 0.4 * min(max((depth - 0.35) / 0.65, 0), 1)
            if lod == 0:
                SHADES.append(shade)
            tg.add_card(md, corners, [shade * 0.92, shade * 0.92, shade, shade])


def build_lod(skel, lod, mats):
    cfg = LODS[lod]
    md = tg.MeshData()
    rng = random.Random(100 + lod)
    for b in tg.walk(skel):
        if b.level > cfg["depth"]:
            continue
        sides = cfg["sides"][min(b.level, 4)]
        shade = 0.9 if b.level == 0 else 0.65
        tg.add_tube(md, b, sides, shade, BARK_TILE_M, buttress_factor)
        if b.level == cfg["depth"]:
            add_cards(md, rng, b, lod)
        elif b.level == cfg["depth"] - 1 and b.level >= 1:
            add_cards(md, rng, b, lod, inner=True)  # fill the middle of the crown
    return tg.mesh_object(md, NAME, lod, mats)


# ---- leaf texture (from the herbarium sheets: large elliptic leaves clustered at twig tips) --------------
def make_leaf_texture(path, size=1024, seed=3):
    rng = np.random.default_rng(seed)
    rgb = np.zeros((size, size, 3), np.float32)
    a = np.zeros((size, size), np.float32)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    # Leaf colours in life are a GUESS: a fresh, fairly bright green above (asked for after the first look),
    # paler and a little yellower below.
    upper = np.array([0.10, 0.21, 0.045])
    lower = np.array([0.20, 0.29, 0.09])
    px_per_m = size / LEAF_CARD_M
    # Rosettes on a jittered 3 x 3 grid, so the card is evenly covered.
    rosettes = [((i + 0.5 + rng.uniform(-0.25, 0.25)) / 3 * size, (j + 0.5 + rng.uniform(-0.25, 0.25)) / 3 * size)
                for i in range(3) for j in range(3)]
    for cx, cy in rosettes:
        n = rng.integers(9, 15)
        start = rng.uniform(0, math.tau)
        for k in range(n):
            ang = start + k / n * math.tau + rng.uniform(-0.25, 0.25)
            length = rng.uniform(0.2, 0.3) * px_per_m          # 20-30 cm (evidence)
            width = length * rng.uniform(0.36, 0.46)            # broadly elliptic, as on the sheets
            stalk = rng.uniform(0.03, 0.06) * px_per_m          # leaf stalk
            dx, dy = math.cos(ang), math.sin(ang)
            under = rng.random() < 0.25
            col = (lower if under else upper) * rng.uniform(0.8, 1.25)
            # Bounding box of this leaf.
            x0 = int(max(0, min(cx, cx + dx * (stalk + length)) - width))
            x1 = int(min(size, max(cx, cx + dx * (stalk + length)) + width + 1))
            y0 = int(max(0, min(cy, cy + dy * (stalk + length)) - width))
            y1 = int(min(size, max(cy, cy + dy * (stalk + length)) + width + 1))
            if x1 <= x0 or y1 <= y0:
                continue
            X, Y = xx[y0:y1, x0:x1] - cx, yy[y0:y1, x0:x1] - cy
            along = (X * dx + Y * dy - stalk) / length
            across = (-X * dy + Y * dx)
            half = width * 0.5 * np.clip(np.sin(np.pi * np.clip(along, 0, 1)) ** 0.75, 0, 1) * (1 - 0.25 * along)
            inside = (along >= 0) & (along <= 1) & (np.abs(across) <= half)
            # Shading: midrib and straight, parallel side veins (evidence), a soft fold along the midrib.
            rel = np.abs(across) / np.maximum(half, 1e-3)
            vein = np.abs(np.mod(along * 16 - rel * 1.2, 1.0) - 0.5) < 0.06
            mid = np.abs(across) < 1.4
            shade = (0.82 + 0.3 * (1 - rel)) * np.where(vein, 1.18, 1.0) * np.where(mid, 1.35, 1.0)
            leaf = col[None, None, :] * shade[..., None]
            region = rgb[y0:y1, x0:x1]
            region[inside] = leaf[inside]
            a[y0:y1, x0:x1][inside] = 1.0
            # Stalk.
            stalk_px = (np.abs(across) < 1.6) & (X * dx + Y * dy >= 0) & (X * dx + Y * dy < stalk)
            region[stalk_px] = np.array([0.12, 0.1, 0.06])
            a[y0:y1, x0:x1][stalk_px] = 1.0
    return tg.save_leaf_image(rgb, a, path)


def main():
    tg.reset_scene()
    leaf_img, leaf_mean = make_leaf_texture(os.path.join(tg.TEXTURES, f"{NAME}_leaves.png"))
    # Bark: the description says pale grey; the photo texture is a stand-in, turned pale smooth grey.
    bark_diff, bark_nrm = tg.pale_bark("japanese_zelkova_bark_diff_1k.jpg", "japanese_zelkova_bark_nor_gl_1k.jpg", NAME)
    mats = tg.make_materials(bark_diff, bark_nrm, leaf_img)
    skel = make_skeleton()
    objs = [build_lod(skel, lod, list(mats)) for lod in (0, 1, 2)]
    tg.run(NAME, "Pouteria altissima", objs, mats, leaf_mean, SHADES,
           turntable_view=(120, 4, 22), leaves_view=(40, 9, 36, 37))


main()
