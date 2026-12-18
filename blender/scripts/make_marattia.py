"""Marattia fraxinea (realism plan I1): giant ground fern of damp forest floor and stream banks at Ngel Nyaki.

Run: /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P blender/scripts/make_marattia.py -- [stages]

EVIDENCE (6 images in reference/species/marattia-fraxinea/; South Africa, Madagascar):
  a few big fronds rising from a short fleshy base, then arching out        plant-forest-everton-ZA, plant-dark-forest-sava-MG
  thick, fleshy green stalks (stipes)                                       stipes-base-cumberland-ZA
  fronds divided into long narrow pinnae (leaflets), glossy mid green,
  finely toothed edges                                                      fronds-everton-ZA, pinnae-ambanja-MG
GUESSES: frond count (7), frond length (about 2 m with the stalk), number and size of pinnae, colours.
"""
import math
import os
import random
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import treegen as tg  # noqa: E402
import undergen as ug  # noqa: E402

NAME = "marattia-fraxinea"
FRONDS = 7
LODS = {
    0: dict(fronds=1.0, pairs=10, seg=2, sides=5),
    1: dict(fronds=0.8, pairs=7, seg=2, sides=4),
    2: dict(fronds=0.6, pairs=4, seg=1, sides=3),
}
SHADES = []


def build_lod(lod, mats):
    cfg = LODS[lod]
    rng = random.Random(5)
    md = tg.MeshData()
    n = max(3, round(FRONDS * cfg["fronds"]))
    for f in range(n):
        ang = f / n * math.tau + rng.uniform(-0.3, 0.3)
        out = Vector((math.cos(ang), math.sin(ang), 0))
        # Stalk rising steeply, then the blade arching out and down.
        stalk = ug.curve(out * 0.05, out * 0.35 + Vector((0, 0, 1)), rng.uniform(0.45, 0.65), 3, jitter=0.02, rng=rng)
        blade = ug.curve(stalk[-1], out * 0.8 + Vector((0, 0, 0.7)), rng.uniform(1.1, 1.5), 6,
                         bend=Vector((0, 0, -0.9)) + out * 0.3, jitter=0.02, rng=rng)
        rach = stalk + blade[1:]
        ug.add_stem(md, rach, [0.02 * (1 - 0.8 * i / len(rach)) + 0.004 for i in range(len(rach))], cfg["sides"], 0.8,
                    0.3, level=0)
        pairs = cfg["pairs"]
        widen = (10 / pairs) ** 0.5
        for j in range(pairs):
            t = (j + 0.5) / pairs
            i = min(len(blade) - 2, int(t * (len(blade) - 1)))
            p = blade[i].lerp(blade[i + 1], t * (len(blade) - 1) - i)
            axis = (blade[i + 1] - blade[i]).normalized()
            side = axis.cross(Vector((0, 0, 1)))
            if side.length < 1e-3:
                side = out.cross(Vector((0, 0, 1)))
            side.normalize()
            for sgn in (-1, 1):
                d = (side * sgn + axis * 0.45).normalized()
                length = rng.uniform(0.45, 0.55) * (1.1 - 0.5 * t) * (widen ** 0.5)
                shade = 0.75 + 0.25 * (1 - t)
                SHADES.append(shade)
                ug.add_leaf(md, p, d, Vector((0, 0, 1)), length, 0.17 * widen, "pinna",
                            shade, segments=cfg["seg"], droop=0.1, curl=0.05)
        # The frond tip: one terminal pinna.
        ug.add_leaf(md, blade[-1], (blade[-1] - blade[-2]).normalized(), Vector((0, 0, 1)), 0.3, 0.12, "pinna", 0.95,
                    segments=cfg["seg"], droop=0.05)
    return tg.mesh_object(md, NAME, lod, mats)


def main():
    tg.reset_scene()
    leaf_img, leaf_mean = ug.unrolled_leaf_texture(
        os.path.join(tg.TEXTURES, f"{NAME}_leaves.png"), "pinna",
        base_col=(0.05, 0.13, 0.03), tip_col=(0.06, 0.15, 0.035), vein_col=(0.12, 0.2, 0.06), veins="pinnate",
        gloss=0.3, margin="pinnules", leaflets=9, seed=29)
    bark_diff, bark_nrm = ug.green_stem_texture(NAME, col=(0.07, 0.11, 0.04), seed=29)
    mats = tg.make_materials(bark_diff, bark_nrm, leaf_img)
    objs = [build_lod(lod, list(mats)) for lod in (0, 1, 2)]
    tg.run(NAME, "Marattia fraxinea", objs, mats, leaf_mean, SHADES,
           turntable_view=(4.5, 1.4, 0.6), leaves_view=(30, 1.4, 1.5, 0.7))


main()
