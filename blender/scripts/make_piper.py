"""Piper capense (realism plan I1): a soft-stemmed shrub of gaps and forest edges, recorded at Ngel Nyaki.

Run: /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P blender/scripts/make_piper.py -- [stages]

EVIDENCE (6 images in reference/species/piper-capense/, South Africa and Uganda):
  green stems, jointed with swollen nodes                                stem-nodes-eden-ZA
  alternate, broad heart-shaped leaves with a short point, veins from the
  base, slightly puckered, glossy mid green                              leaves-kibale-UG, leaves-garden-route-ZA
  white upright or curved flower spikes opposite the leaves               leaves-spikes-south-cape-ZA, patch-woodville-ZA
  a loose soft shrub about 1-2 m, leaves spread level                     shrub-forest-edge-woodville-ZA
GUESSES: height (1.5 m), the number of stems and how they zigzag, leaf size (drawn about 1.5 times real, 10-15 cm),
colours; flower spikes left out (too small to read beyond a few metres).
"""
import math
import os
import random
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import treegen as tg  # noqa: E402
import undergen as ug  # noqa: E402

NAME = "piper-capense"
H = 1.5
STEMS = 4
LODS = {
    0: dict(scale=1.0, leaves=9, seg=3, sides=5, branches=3),
    1: dict(scale=1.25, leaves=6, seg=2, sides=4, branches=2),
    2: dict(scale=1.7, leaves=4, seg=1, sides=3, branches=2),
}
SHADES = []


def zigzag(start, direction, length, n, rng):
    """A jointed stem that changes direction a little at each node (evidence: jointed stems)."""
    pts = [Vector(start)]
    d = direction.normalized()
    for i in range(n):
        d = (d + Vector((rng.uniform(-0.35, 0.35), rng.uniform(-0.35, 0.35), 0.05))).normalized()
        pts.append(pts[-1] + d * (length / n))
    return pts


def leaves_along(md, pts, cfg, rng, start_i=1):
    for i in range(start_i, len(pts)):
        if i - start_i >= cfg["leaves"]:
            break
        p = pts[i]
        axis = (pts[i] - pts[i - 1]).normalized()
        ang = rng.uniform(0, math.tau) if i == start_i else ang + math.pi + rng.uniform(-0.5, 0.5)  # alternate
        d = (Vector((math.cos(ang), math.sin(ang), 0)) + axis * 0.2).normalized()
        length = rng.uniform(0.2, 0.28) * cfg["scale"]
        shade = 0.75 + 0.25 * min(1.0, p.z / H)
        SHADES.append(shade)
        # Leaves are held at all angles, not flat (photos): tilt each one's face.
        up = (Vector((0, 0, 1)) + Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), 0)) * 0.9).normalized()
        ug.add_leaf(md, p, d, up, length, length * rng.uniform(0.75, 0.85), "heart", shade,
                    segments=cfg["seg"], droop=rng.uniform(0.08, 0.2), curl=0.1)


def build_lod(lod, mats):
    cfg = LODS[lod]
    rng = random.Random(77)
    md = tg.MeshData()
    for s in range(STEMS):
        ang = s / STEMS * math.tau + rng.uniform(-0.5, 0.5)
        lean = Vector((math.cos(ang), math.sin(ang), 0)) * rng.uniform(0.2, 0.5)
        top = H * rng.uniform(0.7, 1.0)
        pts = zigzag(Vector((rng.uniform(-0.1, 0.1), rng.uniform(-0.1, 0.1), 0)), Vector((0, 0, 1)) + lean, top, 10, rng)
        ug.add_stem(md, pts, [0.012 * (1 - i / 9) + 0.004 for i in range(len(pts))], cfg["sides"], 0.8, 0.3, level=0)
        leaves_along(md, pts, cfg, rng, start_i=2)
        for k in range(cfg["branches"]):
            p = pts[min(len(pts) - 1, 3 + k * 2)]
            ba = ang + rng.choice((-1, 1)) * rng.uniform(0.8, 1.6)
            br = zigzag(p, Vector((math.cos(ba), math.sin(ba), 0.7)), H * 0.4, 6, rng)
            ug.add_stem(md, br, [0.007, 0.0065, 0.006, 0.005, 0.0045, 0.004, 0.003], max(3, cfg["sides"] - 1), 0.85, 0.3)
            leaves_along(md, br, cfg, rng, start_i=1)
    return tg.mesh_object(md, NAME, lod, mats)


def main():
    tg.reset_scene()
    leaf_img, leaf_mean = ug.unrolled_leaf_texture(
        os.path.join(tg.TEXTURES, f"{NAME}_leaves.png"), "heart",
        base_col=(0.06, 0.15, 0.03), tip_col=(0.07, 0.17, 0.035), vein_col=(0.04, 0.09, 0.02), veins="palmate",
        gloss=0.3, seed=12)
    bark_diff, bark_nrm = ug.green_stem_texture(NAME, col=(0.07, 0.13, 0.04), node_every=0.33, seed=12)
    mats = tg.make_materials(bark_diff, bark_nrm, leaf_img)
    objs = [build_lod(lod, list(mats)) for lod in (0, 1, 2)]
    tg.run(NAME, "Piper capense", objs, mats, leaf_mean, SHADES,
           turntable_view=(3.6, 0.9, 0.8), leaves_view=(30, 1.1, 1.3, 1.0))


main()
