"""Psychotria peduncularis (realism plan I1): the commonest understory shrub at Ngel Nyaki (ForestGEO seedling study).

Run (from the repo root):
  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P blender/scripts/make_psychotria.py -- [stages]
Shared parts in treegen.py and undergen.py.

EVIDENCE (4 images in reference/species/psychotria-peduncularis/; only one shows a wild plant, in Tanzania):
  opposite, elliptic, glossy leaves with a pale midrib and many side veins   shrub-leaves-uvinza-TZ, leaf-martinique-MQ
  leaves in pairs on green young stems; round flower/fruit heads on stalks   shrub-leaves-uvinza-TZ, illustration
GUESSES: the whole habit (a few slender stems from the base, sparse opposite branching, leaves crowded on the upper
half), the height (about 1.8 m; floras give 1-4 m), leaf size drawn about 1.7 times real (8-20 cm) so the shrub reads
at a distance, the colours, and the bark (the CC0 zelkova photo, darkened).
"""
import math
import os
import random
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import treegen as tg  # noqa: E402
import undergen as ug  # noqa: E402

NAME = "psychotria-peduncularis"
H = 1.8
STEMS = 4
LODS = {
    # leaf size factor, pairs per twig, segments per leaf, stem sides
    0: dict(scale=1.0, pairs=3, seg=3, sides=5, twigs=2),
    1: dict(scale=1.25, pairs=2, seg=2, sides=4, twigs=2),
    2: dict(scale=1.7, pairs=2, seg=1, sides=3, twigs=1),
}
SHADES = []


def build_lod(lod, mats):
    cfg = LODS[lod]
    rng = random.Random(40)
    md = tg.MeshData()
    for s in range(STEMS):
        ang = s / STEMS * math.tau + rng.uniform(-0.4, 0.4)
        lean = Vector((math.cos(ang), math.sin(ang), 0)) * rng.uniform(0.15, 0.35)
        top = H * rng.uniform(0.75, 1.0)
        pts = ug.curve(Vector((rng.uniform(-0.06, 0.06), rng.uniform(-0.06, 0.06), 0)), Vector((0, 0, 1)) + lean, top, 6,
                       bend=lean * 0.6, jitter=0.05, rng=rng)
        ug.add_stem(md, pts, [0.018 * (1 - i / 7) + 0.004 for i in range(len(pts))], cfg["sides"], 0.75, 0.5, level=0)
        # Opposite side twigs on the upper half, each with pairs of leaves; the stem tip carries leaves too.
        for k in range(cfg["twigs"]):
            i = min(len(pts) - 1, 3 + k)
            p = pts[i]
            for sgn in (-1, 1):
                d = Vector((math.cos(ang + sgn * 1.4 + k * 0.9), math.sin(ang + sgn * 1.4 + k * 0.9), 0.55))
                twig = ug.curve(p, d, H * 0.28, 3, bend=Vector((0, 0, -0.2)), jitter=0.08, rng=rng)
                ug.add_stem(md, twig, [0.007, 0.006, 0.004, 0.003], max(3, cfg["sides"] - 2), 0.8, 0.4)
                leaf_pairs(md, twig, cfg, rng, ang)
        leaf_pairs(md, pts[3:], cfg, rng, ang, tip=True)
    return tg.mesh_object(md, NAME, lod, mats)


def leaf_pairs(md, pts, cfg, rng, ang, tip=False):
    n = cfg["pairs"]
    for j in range(n):
        t = (j + 1) / (n + 0.5)
        i = min(len(pts) - 2, int(t * (len(pts) - 1)))
        p = pts[i].lerp(pts[i + 1], t * (len(pts) - 1) - i)
        axis = (pts[i + 1] - pts[i]).normalized()
        across = axis.cross(Vector((0, 0, 1)))
        if across.length < 1e-3:
            across = Vector((1, 0, 0))
        across.normalize()
        rot = j * math.pi / 2          # decussate: each pair turned a quarter
        side = across * math.cos(rot) + axis.cross(across) * math.sin(rot)
        for sgn in (-1, 1):
            d = (side * sgn + axis * 0.25 + Vector((0, 0, 0.05))).normalized()
            length = rng.uniform(0.26, 0.36) * cfg["scale"] * (0.8 if tip else 1.0)
            shade = 0.72 + 0.28 * min(1.0, p.z / H)
            SHADES.append(shade)
            up = (Vector((0, 0, 1)) + Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), 0)) * 0.6).normalized()
            ug.add_leaf(md, p, d, up, length, length * rng.uniform(0.38, 0.46), "ovate", shade,
                        segments=cfg["seg"], droop=rng.uniform(0.04, 0.14), curl=0.15)


def main():
    tg.reset_scene()
    leaf_img, leaf_mean = ug.unrolled_leaf_texture(
        os.path.join(tg.TEXTURES, f"{NAME}_leaves.png"), "ovate",
        base_col=(0.05, 0.13, 0.025), tip_col=(0.07, 0.16, 0.03), vein_col=(0.2, 0.3, 0.1), veins="pinnate",
        gloss=0.45, seed=7)
    bark_diff, bark_nrm = tg.pale_bark("japanese_zelkova_bark_diff_1k.jpg", "japanese_zelkova_bark_nor_gl_1k.jpg", NAME,
                                       grey=0.09, contrast=0.5, relief=0.4, patches=0.2, tint=(0.85, 1.0, 0.7), seed=41)
    mats = tg.make_materials(bark_diff, bark_nrm, leaf_img)
    objs = [build_lod(lod, list(mats)) for lod in (0, 1, 2)]
    tg.run(NAME, "Psychotria peduncularis", objs, mats, leaf_mean, SHADES,
           turntable_view=(4.0, 1.0, 0.9), leaves_view=(30, 1.2, 1.4, 1.2))


main()
