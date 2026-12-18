"""Aframomum angustifolium (realism plan I1): wild ginger, in thickets in gaps and on stream banks at Ngel Nyaki.

Run: /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P blender/scripts/make_aframomum.py -- [stages]

EVIDENCE (7 images in reference/species/aframomum-angustifolium/; Madagascar, Zambia, DR Congo):
  dense clumps of unbranched leafy shoots 2-3 m tall, leaning out from the clump  thicket-anivorano-MG (3 photos)
  narrow lance leaves in two rows along each shoot, arching                     shoots-grassland-kalumbila-ZM
  flowers and red fruits at ground level, apart from the leafy shoots           fruits-kalumbila-ZM, shoot-bases-sofia-MG
GUESSES: shoot count per clump (12), height (2.4 m), leaf size (50-70 cm by 10 cm, larger than floras give, to fill the clump as in the photos), colours; flowers and fruits left
out (at ground level, hidden in litter beyond a few metres).
"""
import math
import os
import random
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import treegen as tg  # noqa: E402
import undergen as ug  # noqa: E402

NAME = "aframomum-angustifolium"
H = 2.4
SHOOTS = 12
LODS = {
    0: dict(shoots=1.0, leaves=11, seg=3, sides=4),
    1: dict(shoots=0.75, leaves=8, seg=2, sides=3),
    2: dict(shoots=0.5, leaves=5, seg=2, sides=3),
}
SHADES = []


def build_lod(lod, mats):
    cfg = LODS[lod]
    rng = random.Random(23)
    md = tg.MeshData()
    n = max(4, round(SHOOTS * cfg["shoots"]))
    for s in range(n):
        ang = rng.uniform(0, math.tau)
        r = 0.35 * math.sqrt(rng.random())
        base = Vector((math.cos(ang) * r, math.sin(ang) * r, 0))
        lean = Vector((math.cos(ang), math.sin(ang), 0)) * (0.15 + 0.6 * r)
        top = H * rng.uniform(0.6, 1.0)
        pts = ug.curve(base, Vector((0, 0, 1)) + lean, top, 6, bend=lean * 0.8, jitter=0.02, rng=rng)
        ug.add_stem(md, pts, [0.012] * len(pts), cfg["sides"], 0.75, 0.4, level=0)
        # Two rows of leaves along the upper two thirds, in one plane that turns slowly (distichous).
        plane = rng.uniform(0, math.pi)
        k = cfg["leaves"]
        widen = (11 / k) ** 0.5
        for j in range(k):
            t = 0.33 + 0.67 * j / max(1, k - 1)
            i = min(len(pts) - 2, int(t * (len(pts) - 1)))
            p = pts[i].lerp(pts[i + 1], t * (len(pts) - 1) - i)
            sgn = 1 if j % 2 else -1
            a = plane + j * 0.08
            d = (Vector((math.cos(a), math.sin(a), 0)) * sgn + Vector((0, 0, 0.9 - 0.6 * t))).normalized()
            length = rng.uniform(0.5, 0.7) * (1.1 - 0.3 * t)
            shade = 0.72 + 0.28 * t
            SHADES.append(shade)
            up = (Vector((0, 0, 1)) + Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), 0)) * 0.8).normalized()
            ug.add_leaf(md, p, d, up, length, 0.1 * widen, "lance", shade, segments=cfg["seg"],
                        droop=rng.uniform(0.2, 0.4), curl=0.15)
    return tg.mesh_object(md, NAME, lod, mats)


def main():
    tg.reset_scene()
    leaf_img, leaf_mean = ug.unrolled_leaf_texture(
        os.path.join(tg.TEXTURES, f"{NAME}_leaves.png"), "lance",
        base_col=(0.05, 0.12, 0.025), tip_col=(0.06, 0.14, 0.03), vein_col=(0.1, 0.17, 0.05), veins="parallel",
        gloss=0.25, seed=17)
    bark_diff, bark_nrm = ug.green_stem_texture(NAME, col=(0.06, 0.1, 0.035), seed=17)
    mats = tg.make_materials(bark_diff, bark_nrm, leaf_img)
    objs = [build_lod(lod, list(mats)) for lod in (0, 1, 2)]
    tg.run(NAME, "Aframomum angustifolium", objs, mats, leaf_mean, SHADES,
           turntable_view=(5.5, 1.2, 1.1), leaves_view=(30, 1.6, 1.8, 1.5))


main()
