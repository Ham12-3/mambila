"""Eucalyptus, planted (approved 2026-12-19, reference/realism-brief.md: Villages, roads and planted trees).

Windbreak rows along farms and villages. Built like the other trees (treegen.py): a branch skeleton with leaf-cluster
cards, the impostor atlas and LODs.
Run: /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P blender/scripts/make_eucalyptus.py [-- stages]

EVIDENCE (reference/species/eucalyptus/, captions.md there):
  tall and narrow, a long straight trunk, a thin open crown                  tall-stand-by-road-overberg-ZA, trees-on-slope-tokai-ZA
  in planted rows the crowns make a dense grey-green line                   row-eden-ZA
  pale, smooth bark peeling in strips, a few reddish trunks                 pale-trunks-bot-river-ZA, trees-on-slope-tokai-ZA
  long, narrow leaves hanging in loose sprays, grey-green                   hanging-leaves-overberg-ZA, leaves-buds-stellenbosch-ZA
GUESSES: the height (22 m; the app varies it), the crown's width and openness, the bark texture (the CC0 zelkova bark
recoloured pale), leaf sizes (drawn a little larger than real so they read from a distance).
"""
import math
import os
import random
import sys

import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import treegen as tg  # noqa: E402

NAME = "eucalyptus"
H = 22.0
CROWN_R = 4.2
CROWN_BASE = 9.0
CARD_M = 1.6
BARK_TILE_M = 1.2
SHADES = []
LODS = {
    0: dict(sides=(9, 6, 4, 3), depth=3, cards=2, card_scale=1.0, spots=4),
    1: dict(sides=(6, 4, 3, 3), depth=2, cards=2, card_scale=1.6, spots=3),
    2: dict(sides=(4, 3, 3, 3), depth=1, cards=3, card_scale=2.4, spots=2),
}


def skeleton():
    rng = random.Random(11)
    # A straight trunk with a slight lean and a wobble, tapering to the top.
    n = 14
    pts, radii = [], []
    for i in range(n + 1):
        t = i / n
        pts.append(Vector((0.25 * t + 0.08 * math.sin(t * 7), -0.15 * t, H * 0.97 * t)))
        radii.append(0.24 * (1 - 0.85 * t) + 0.02)
    trunk = tg.Branch(pts, radii, 0)
    # Ascending limbs from the upper trunk, short, the crown narrow.
    for k in range(12):
        t = 0.38 + 0.57 * k / 11 + rng.uniform(-0.03, 0.03)
        i = min(n - 1, max(1, round(t * n)))
        az = k * 2.4 + rng.uniform(-0.3, 0.3)
        tilt = math.radians(rng.uniform(30, 55))
        d = Vector((math.cos(az) * math.sin(tilt), math.sin(az) * math.sin(tilt), math.cos(tilt)))
        ln = rng.uniform(3.0, 5.5) * (1.1 - 0.5 * t)
        trunk.children.append(grow(rng, pts[i], d, ln, radii[i] * 0.55, 1))
    return trunk


def grow(rng, start, d, length, radius, level):
    seg = max(3, int(length / 0.6))
    p, pts, radii = start.copy(), [start.copy()], [radius]
    for i in range(1, seg + 1):
        t = i / seg
        wob = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.5, 1))) * 0.18
        out = Vector((p.x, p.y, 0))
        if out.length > CROWN_R * 0.8:
            wob -= out.normalized() * 0.25
        d = (d + wob + Vector((0, 0, 0.05))).normalized()
        p = p + d * (length / seg)
        pts.append(p.copy())
        radii.append(radius * (1 - 0.7 * t))
    b = tg.Branch(pts, radii, level)
    if level < 3:
        for c in range(3 if level == 1 else 2):
            i = min(len(pts) - 1, max(1, round(rng.uniform(0.4, 1.0) * (len(pts) - 1))))
            base = (pts[i] - pts[i - 1]).normalized()
            axis = base.cross(Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1)))).normalized()
            nd = Matrix.Rotation(math.radians(rng.uniform(25, 50)), 3, axis) @ base
            b.children.append(grow(rng, pts[i], nd, length * rng.uniform(0.45, 0.65), radii[i] * 0.65, level + 1))
    return b


def add_cards(md, rng, b, lod):
    cfg = LODS[lod]
    size = CARD_M * cfg["card_scale"]
    n = cfg["spots"]
    for k in range(n):
        i = min(len(b.pts) - 1, round((0.3 + 0.7 * k / max(1, n - 1)) * (len(b.pts) - 1)))
        p = b.pts[i]
        for _ in range(cfg["cards"]):
            # Sprays hang: cards mostly upright, facing out.
            out = Vector((p.x, p.y, 0)).normalized() if Vector((p.x, p.y)).length > 0.1 else Vector((1, 0, 0))
            normal = (out + Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.3, 0.3))) * 0.7).normalized()
            up = Vector((0, 0, 1))
            tang = normal.cross(up).normalized()
            bit = normal.cross(tang)
            c = p + Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1.4, 0.4))) * size * 0.6
            s = size * rng.uniform(0.85, 1.15) * 0.5
            corners = [c - tang * s - bit * s, c + tang * s - bit * s, c + tang * s + bit * s, c - tang * s + bit * s]
            depth = min(1, Vector((c.x, c.y, (c.z - (CROWN_BASE + H) / 2) * 0.6)).length / CROWN_R)
            shade = 0.62 + 0.38 * depth
            if lod == 0:
                SHADES.append(shade)
            tg.add_card(md, corners, [shade * 0.92, shade * 0.92, shade, shade])


def build_lod(skel, lod, mats):
    cfg = LODS[lod]
    md = tg.MeshData()
    rng = random.Random(400 + lod)
    for b in tg.walk(skel):
        if b.level > cfg["depth"]:
            continue
        tg.add_tube(md, b, cfg["sides"][min(b.level, 3)], 0.9 if b.level == 0 else 0.75, BARK_TILE_M)
        if b.level == cfg["depth"] or (b.level >= 2):
            add_cards(md, rng, b, lod)
    return tg.mesh_object(md, NAME, lod, mats)


def leaf_texture(path, size=1024):
    """Long, narrow, slightly curved leaves hanging from thin twigs, grey-green with a few reddish young ones."""
    rng = np.random.default_rng(13)
    rgb = np.zeros((size, size, 3), np.float32)
    a = np.zeros((size, size), np.float32)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    cols = [np.array(c, np.float32) for c in ((0.17, 0.21, 0.13), (0.21, 0.24, 0.16), (0.14, 0.18, 0.11), (0.26, 0.16, 0.10))]
    ppm = size / CARD_M
    for spray in range(7):
        sx, sy = rng.uniform(0.15, 0.85) * size, rng.uniform(0.05, 0.3) * size
        for k in range(int(rng.integers(9, 14))):
            # Hang down from the twig, fanning a little, each a slim curved blade.
            bx, by = sx + rng.uniform(-60, 60), sy + rng.uniform(0, 120)
            ang = math.pi / 2 + rng.uniform(-0.5, 0.5)
            ln = rng.uniform(0.12, 0.2) * ppm
            wd = ln * rng.uniform(0.1, 0.14)
            curve = rng.uniform(-0.25, 0.25)
            x0, x1 = int(max(0, bx - ln)), int(min(size, bx + ln))
            y0, y1 = int(max(0, by - 4)), int(min(size, by + ln + 4))
            if x1 <= x0 or y1 <= y0:
                continue
            X, Y = xx[y0:y1, x0:x1] - bx, yy[y0:y1, x0:x1] - by
            dx, dy = math.cos(ang), math.sin(ang)
            along = (X * dx + Y * dy) / ln
            across = -X * dy + Y * dx - curve * ln * along ** 2
            half = wd * 0.5 * np.sin(np.pi * np.clip(along, 0, 1)) ** 0.7
            m = (along >= 0) & (along <= 1) & (np.abs(across) <= half)
            col = cols[3 if rng.random() < 0.08 else int(rng.integers(0, 3))] * rng.uniform(0.85, 1.15)
            shade = 0.85 + 0.25 * (1 - np.abs(across) / np.maximum(half, 1e-3))
            rgb[y0:y1, x0:x1][m] = (col[None, None, :] * shade[..., None])[m]
            a[y0:y1, x0:x1][m] = 1.0
    return tg.save_leaf_image(rgb, a, path)


def main():
    tg.reset_scene()
    leaf_img, leaf_mean = leaf_texture(os.path.join(tg.TEXTURES, f"{NAME}_leaves.png"))
    bark_diff, bark_nrm = tg.pale_bark("japanese_zelkova_bark_diff_1k.jpg", "japanese_zelkova_bark_nor_gl_1k.jpg", NAME,
                                       grey=0.3, contrast=0.55, relief=0.35, patches=0.45, tint=(1.06, 1.0, 0.92), seed=19)
    mats = tg.make_materials(bark_diff, bark_nrm, leaf_img)
    skel = skeleton()
    objs = [build_lod(skel, lod, list(mats)) for lod in (0, 1, 2)]
    tg.run(NAME, "Eucalyptus (planted)", objs, mats, leaf_mean, SHADES,
           turntable_view=(H * 2.4, H * 0.3, H * 0.5), leaves_view=(30, 8, CROWN_BASE + 4, CROWN_BASE + 5))


main()
