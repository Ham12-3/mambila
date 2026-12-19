"""Surface roots at the foot of big forest trees (realism plan I3, floor detail).

Not a species: the roots of the big trees already in the forest (Carapa, Celtis, Entandrophragma, Pouteria). Built
round a host tree HOST_H tall whose trunk stands at the origin (the trunk is not in the model), like the lianas
(make_climber.py): the app puts it at a big tree's own position and height, so the .json's height_m is HOST_H and the
roots grow with the tree. The app bends every vertex onto the ground beneath it (TreeKind.conform), so the roots lie
on slopes. A few cards of fallen leaves lie in the angles between the roots.
Run: /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P blender/scripts/make_roots.py [-- stages]

EVIDENCE: none of the place (no photos of the floor inside Ngel Nyaki). The species photos show trunks flaring at the
base (pouteria-altissima, carapa-grandiflora, entandrophragma-angolense in reference/species/), and surface roots are
usual in montane forest on shallow soil.
GUESSES: everything: how many roots, how far they run (2.5-5 m for a 24 m tree), how thick, how high they stand,
the mossy grey-brown bark (the CC0 zelkova bark recoloured), the leaf-litter cards.
"""
import math
import os
import random
import sys

import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import treegen as tg  # noqa: E402

NAME = "surface-roots"
HOST_H = 24.0
BARK_TILE_M = 0.6
SHADES = []


def skeleton():
    rng = random.Random(97)
    roots = []
    n = 7
    for k in range(n):
        az = (k + rng.uniform(-0.3, 0.3)) / n * math.tau
        o = Vector((math.cos(az) * 0.22, math.sin(az) * 0.22, 0))
        roots.append(grow(rng, o, az, rng.uniform(2.0, 4.2), rng.uniform(0.12, 0.18), 1))
    return roots


def grow(rng, origin, az, length, r0, level):
    """A root snaking out from origin: high where it leaves the trunk, then lying along the ground, half sunk."""
    seg = max(5, int(length / 0.3))
    pts, radii = [], []
    a = az
    ph = rng.uniform(0, math.tau)
    p = origin.copy()
    for i in range(seg + 1):
        t = i / seg
        if i:
            a += math.sin(t * 6 + ph) * 0.05 + rng.uniform(-0.03, 0.03)
            p = p + Vector((math.cos(a), math.sin(a), 0)) * (length / seg)
        rad = r0 * (1 - 0.85 * t ** 0.6)
        r = math.hypot(p.x, p.y)
        flare = 0.45 * math.exp(-(r - 0.2) / 0.5) if level == 1 else 0.0   # the buttress lift by the trunk
        pts.append(Vector((p.x, p.y, rad * 0.35 + flare - 0.02)))
        radii.append(rad * (1 + 1.5 * flare))
    b = tg.Branch(pts, radii, level)
    if level == 1:
        for _ in range(rng.randint(1, 2)):
            i = rng.randint(seg // 3, 2 * seg // 3)
            ca = a + rng.choice((-1, 1)) * rng.uniform(0.5, 0.9)
            o = Vector((pts[i].x, pts[i].y, 0))
            b.children.append(grow(rng, o, math.atan2(pts[i].y, pts[i].x) + (ca - a), length * rng.uniform(0.3, 0.5),
                                   radii[i] * 0.6, 2))
    return b


LODS = {0: dict(sides=6, step=1, depth=2, cards=10), 1: dict(sides=4, step=2, depth=2, cards=6),
        2: dict(sides=3, step=4, depth=1, cards=3)}


def build_lod(roots, lod, mats):
    cfg = LODS[lod]
    md = tg.MeshData()
    for root in roots:
        for b in tg.walk(root):
            if b.level > cfg["depth"]:
                continue
            idx = list(range(0, len(b.pts), cfg["step"]))
            if idx[-1] != len(b.pts) - 1:
                idx.append(len(b.pts) - 1)
            tg.add_tube(md, tg.Branch([b.pts[i] for i in idx], [b.radii[i] for i in idx], b.level),
                        cfg["sides"], 0.8, BARK_TILE_M)
    # Fallen leaves drifted into the angles between the roots: flat cards just above the ground.
    rng = random.Random(300)
    for k in range(cfg["cards"]):
        az, r = rng.uniform(0, math.tau), rng.uniform(0.6, 2.6)
        c = Vector((math.cos(az) * r, math.sin(az) * r, 0.03))
        s = rng.uniform(0.5, 0.8) * (1.0 if lod == 0 else 1.4)
        q = rng.uniform(0, math.tau)
        u, v = Vector((math.cos(q), math.sin(q), 0)) * s, Vector((-math.sin(q), math.cos(q), 0)) * s
        shade = rng.uniform(0.75, 0.95)
        if lod == 0:
            SHADES.append(shade)
        tg.add_card(md, [c - u - v, c + u - v, c + u + v, c - u + v], shade)
    return tg.mesh_object(md, NAME, lod, mats)


def make_leaf_texture(path, size=512):
    """Scattered dead leaves, brown and buff, on a transparent card."""
    rng = np.random.default_rng(5)
    rgb = np.zeros((size, size, 3), np.float32)
    a = np.zeros((size, size), np.float32)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    cols = [np.array(c, np.float32) for c in ((0.16, 0.09, 0.04), (0.22, 0.14, 0.06), (0.10, 0.06, 0.03),
                                                (0.26, 0.20, 0.10), (0.13, 0.11, 0.05))]
    for _ in range(140):
        cx, cy = rng.uniform(30, size - 30), rng.uniform(30, size - 30)
        # Denser towards the middle of the card, thinning to its edges.
        if rng.random() > 1.2 - math.hypot(cx - size / 2, cy - size / 2) / (size / 2):
            continue
        th = rng.uniform(0, math.tau)
        dx, dy = math.cos(th), math.sin(th)
        ln, wd = rng.uniform(25, 45), rng.uniform(0.35, 0.5)
        X, Y = xx - cx, yy - cy
        along = (X * dx + Y * dy) / ln + 0.5
        across = -X * dy + Y * dx
        half = ln * wd * 0.5 * np.sin(np.pi * np.clip(along, 0, 1)) ** 0.8
        m = (along >= 0) & (along <= 1) & (np.abs(across) <= half)
        col = cols[int(rng.integers(0, len(cols)))] * rng.uniform(0.8, 1.15)
        shade = 0.85 + 0.25 * (1 - np.abs(across) / np.maximum(half, 1e-3))
        rgb[m] = (col[None, None, :] * shade[..., None])[m]
        a[m] = 1.0
    return tg.save_leaf_image(rgb, a, path)


def main():
    tg.reset_scene()
    leaf_img, leaf_mean = make_leaf_texture(os.path.join(tg.TEXTURES, f"{NAME}_leaves.png"))
    bark_diff, bark_nrm = tg.pale_bark("japanese_zelkova_bark_diff_1k.jpg", "japanese_zelkova_bark_nor_gl_1k.jpg", NAME,
                                       grey=0.13, contrast=0.7, relief=0.7, patches=0.5, tint=(1.0, 0.98, 0.8), seed=97)
    mats = tg.make_materials(bark_diff, bark_nrm, leaf_img)
    roots = skeleton()
    objs = [build_lod(roots, lod, list(mats)) for lod in (0, 1, 2)]
    tg.run(NAME, "Surface roots", objs, mats, leaf_mean, SHADES,
           turntable_view=(9, 4, 0), leaves_view=(30, 4, 2.5, 0), height_ref=HOST_H, impostor_cell=64)


main()
