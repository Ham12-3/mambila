"""Fallen log (realism plan I1; no species: allowed in the brief): dead wood on the forest floor.

Run: /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P blender/scripts/make_log.py -- [stages]

A tapering trunk lying on the ground, slightly bent, with a broken end, two snapped branch stubs, and patches of
moss on top (the "leaves" material). Size is set by the app (the model is about 0.6 m high, 7 m long).
GUESSES: all of it; bark from the CC0 zelkova photo, darkened and greened (damp, mossy).
"""
import math
import os
import random
import sys

import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import treegen as tg  # noqa: E402
import undergen as ug  # noqa: E402

NAME = "fallen-log"
LENGTH, R0 = 7.0, 0.3
LODS = {0: dict(sides=10, rings=9, moss=30), 1: dict(sides=7, rings=6, moss=14), 2: dict(sides=5, rings=4, moss=6)}
SHADES = []


def moss_texture(path):
    """A moss cushion, unrolled (green, fuzzy edge)."""
    rng = np.random.default_rng(3)
    h, w = 256, 256
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    r = np.hypot((xx - w / 2) / (w / 2), (yy - h / 2) / (h / 2))
    rgb = np.dstack([np.full((h, w), 0.035), np.full((h, w), 0.075), np.full((h, w), 0.015)]).astype(np.float32)
    rgb *= (1 + rng.normal(0, 0.15, (h, w)))[..., None]
    a = (r + rng.normal(0, 0.08, (h, w)) < 0.95).astype(np.float32)
    return tg.save_leaf_image(np.clip(rgb, 0, 1), a, path)


def build_lod(lod, mats):
    cfg = LODS[lod]
    rng = random.Random(8)
    md = tg.MeshData()
    n = cfg["rings"]
    pts = [Vector((-LENGTH / 2 + LENGTH * i / (n - 1), 0.15 * math.sin(i / (n - 1) * math.pi), R0 * 0.85)) for i in range(n)]
    radii = [R0 * (1 - 0.45 * i / (n - 1)) for i in range(n)]
    ug.add_stem(md, pts, radii, cfg["sides"], 0.75, 0.9, level=0)
    for k, t in enumerate((0.45, 0.75)):           # snapped branch stubs
        i = int(t * (n - 1))
        p = pts[i]
        d = Vector((rng.uniform(-0.3, 0.3), (-1) ** k, 0.6)).normalized()
        stub = [p, p + d * 0.5, p + d * 0.9]
        ug.add_stem(md, stub, [radii[i] * 0.35, radii[i] * 0.3, radii[i] * 0.25], max(4, cfg["sides"] // 2), 0.7, 0.9)
    for m in range(cfg["moss"]):                    # moss cushions lying on top of the log
        t = rng.uniform(0.05, 0.95)
        i = min(n - 2, int(t * (n - 1)))
        p = pts[i].lerp(pts[i + 1], t * (n - 1) - i)
        r = radii[i]
        ang = rng.uniform(-1.0, 1.0)
        c = p + Vector((0, math.sin(ang) * r, math.cos(ang) * r - 0.005))
        s = rng.uniform(0.12, 0.28) * r * 2
        nrm = Vector((0, math.sin(ang), math.cos(ang)))
        side = Vector((1, 0, 0))
        up = nrm.cross(side)
        SHADES.append(0.9)
        tg.add_card(md, [c - side * s - up * s, c + side * s - up * s, c + side * s + up * s, c - side * s + up * s], 0.9)
    return tg.mesh_object(md, NAME, lod, mats)


def main():
    tg.reset_scene()
    leaf_img, leaf_mean = moss_texture(os.path.join(tg.TEXTURES, f"{NAME}_leaves.png"))
    bark_diff, bark_nrm = tg.pale_bark("japanese_zelkova_bark_diff_1k.jpg", "japanese_zelkova_bark_nor_gl_1k.jpg", NAME,
                                       grey=0.07, contrast=0.9, relief=0.9, patches=0.4, tint=(0.95, 1.0, 0.8), seed=88)
    mats = tg.make_materials(bark_diff, bark_nrm, leaf_img)
    objs = [build_lod(lod, list(mats)) for lod in (0, 1, 2)]
    tg.run(NAME, "Fallen log", objs, mats, leaf_mean, SHADES,
           turntable_view=(9.0, 2.0, 0.3), leaves_view=(30, 2.0, 1.2, 0.4))


main()
