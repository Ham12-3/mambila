"""Pteridium aquilinum, bracken (approved 2026-12-18): spreading into the grassland from the forest edge at Ngel Nyaki.

Run: /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P blender/scripts/make_bracken.py -- [stages]

One model is a patch about 2 m across: fronds rise from a spreading underground stem, so they stand apart, not in a
crown. The app sets them close together in patches.

EVIDENCE (6 images in reference/species/pteridium-aquilinum/; South Africa, Algeria):
  fronds stand singly on a stiff upright stalk, the blade held out
  near level, broadly triangular, finely divided (pinnae of pinnules)    fronds-watsonia-ZA, fronds-grootbos-ZA
  dense waist-high patches at a forest edge and over slopes              forest-edge-rock-pigeon-ZA, slope-grahamstown-ZA
  mid green with some fronds yellowing                                    patch-grahamstown-ZA
  dead fronds dry to straw-brown in the dry season                        dry-bracken-mechroha-DZ
GUESSES: frond count and spread (18 over about 2 m), height (about 1.1 m; the app varies it), the share of yellowing
in mid-December, colours.
"""
import math
import os
import random
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import treegen as tg  # noqa: E402
import undergen as ug  # noqa: E402

NAME = "pteridium-aquilinum"
FRONDS = 18
LODS = {
    0: dict(fronds=1.0, pairs=10, seg=2, sides=4),
    1: dict(fronds=0.7, pairs=6, seg=1, sides=3),
    2: dict(fronds=0.45, pairs=4, seg=1, sides=3),
}
SHADES = []


def build_lod(lod, mats):
    cfg = LODS[lod]
    rng = random.Random(23)
    md = tg.MeshData()
    n = max(4, round(FRONDS * cfg["fronds"]))
    for f in range(n):
        # Fronds come up apart from each other over the patch (spreading rhizome), each on its own stalk.
        ang = rng.uniform(0, math.tau)
        r = 0.8 * math.sqrt(rng.random())
        base = Vector((math.cos(ang) * r, math.sin(ang) * r, 0))
        face = rng.uniform(0, math.tau)
        out = Vector((math.cos(face), math.sin(face), 0))
        h = rng.uniform(0.3, 0.6)
        stalk = ug.curve(base, Vector((0, 0, 1)) + out * 0.15, h, 3, jitter=0.03, rng=rng)
        length = rng.uniform(0.8, 1.15)
        blade = ug.curve(stalk[-1], out * 0.9 + Vector((0, 0, 0.35)), length, 5,
                         bend=Vector((0, 0, -0.7)), jitter=0.02, rng=rng)
        rach = stalk + blade[1:]
        ug.add_stem(md, rach, [0.006 * (1 - 0.7 * i / len(rach)) + 0.002 for i in range(len(rach))], cfg["sides"],
                    0.75, 0.3, level=0)
        pairs = cfg["pairs"]
        widen = (10 / pairs) ** 0.5
        for j in range(pairs):
            t = (j + 0.3) / pairs
            i = min(len(blade) - 2, int(t * (len(blade) - 1)))
            p = blade[i].lerp(blade[i + 1], t * (len(blade) - 1) - i)
            axis = (blade[i + 1] - blade[i]).normalized()
            side = axis.cross(Vector((0, 0, 1)))
            if side.length < 1e-3:
                side = out.cross(Vector((0, 0, 1)))
            side.normalize()
            for sgn in (-1, 1):
                d = (side * sgn + axis * 0.5).normalized()
                # Triangular blade: the lowest pinnae longest (photos).
                plen = length * 0.62 * (1.0 - 0.75 * t) * widen ** 0.4
                shade = 0.72 + 0.28 * (1 - t)
                SHADES.append(shade)
                ug.add_leaf(md, p, d, Vector((0, 0, 1)), plen, 0.12 * widen * (1.0 - 0.5 * t), "pinna",
                            shade, segments=cfg["seg"], droop=0.25, curl=0.05)
        ug.add_leaf(md, blade[-1], (blade[-1] - blade[-2]).normalized(), Vector((0, 0, 1)), 0.12, 0.05, "pinna", 0.95,
                    segments=1, droop=0.05)
    return tg.mesh_object(md, NAME, lod, mats)


def main():
    tg.reset_scene()
    # Olive green at the base of each pinna, yellowing to brown towards the tips (dry season, GUESS: patch-grahamstown-ZA,
    # dry-bracken-mechroha-DZ).
    leaf_img, leaf_mean = ug.unrolled_leaf_texture(
        os.path.join(tg.TEXTURES, f"{NAME}_leaves.png"), "pinna",
        base_col=(0.08, 0.13, 0.035), tip_col=(0.2, 0.16, 0.055), vein_col=(0.1, 0.16, 0.05), veins="pinnate",
        gloss=0.1, margin="pinnules", leaflets=12, seed=41)
    bark_diff, bark_nrm = ug.green_stem_texture(NAME, col=(0.12, 0.11, 0.05), seed=41)
    mats = tg.make_materials(bark_diff, bark_nrm, leaf_img)
    objs = [build_lod(lod, list(mats)) for lod in (0, 1, 2)]
    tg.run(NAME, "Pteridium aquilinum", objs, mats, leaf_mean, SHADES,
           turntable_view=(4.0, 1.3, 0.6), leaves_view=(30, 1.4, 1.4, 0.7))


main()
