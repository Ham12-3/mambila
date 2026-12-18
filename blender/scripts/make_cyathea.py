"""Cyathea dregei (realism plan I1): tree fern, a few in gullies and along streams at Ngel Nyaki.

Run: /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P blender/scripts/make_cyathea.py -- [stages]

EVIDENCE (6 images in reference/species/cyathea-dregei/; South Africa):
  a single thick dark trunk 1-4 m, covered in old frond bases             tree-fern-forest-edge-assagay-ZA, trunk-crown-gert-sibande-ZA
  a wide crown of arching, finely divided (bipinnate) fronds 2-3 m        tree-ferns-ehlanzeni-ZA, crown-from-above-gauteng-ZA
  a skirt of dry brown fronds hanging under the green crown               tall-trunk-ehlanzeni-ZA
  young fronds unroll from brown-scaled croziers at the top               crozier-witsieshoe-ZA
GUESSES: trunk height (2.8 m), frond count (12 green, 6 dead), frond length (2.2 m), colours, the trunk texture
(the CC0 zelkova photo made dark brown).
"""
import math
import os
import random
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import treegen as tg  # noqa: E402
import undergen as ug  # noqa: E402

NAME = "cyathea-dregei"
TRUNK = 2.8
FRONDS = 12
DEAD = 6
LODS = {
    0: dict(fronds=1.0, pairs=13, seg=2, sides=8),
    1: dict(fronds=0.75, pairs=8, seg=2, sides=6),
    2: dict(fronds=0.5, pairs=5, seg=1, sides=5),
}
SHADES = []


def frond(md, top, out, rise, length, pairs, seg, sides, rng, dead=False):
    blade = ug.curve(top, out * 0.9 + Vector((0, 0, rise)), length, 6,
                     bend=Vector((0, 0, -1.2 if not dead else -2.5)), jitter=0.02, rng=rng)
    ug.add_stem(md, blade, [0.025 * (1 - 0.8 * i / len(blade)) + 0.004 for i in range(len(blade))], sides,
                0.5 if dead else 0.85, 0.3)
    widen = (13 / pairs) ** 0.5
    for j in range(pairs):
        t = (j + 0.5) / pairs
        i = min(len(blade) - 2, int(t * (len(blade) - 1)))
        p = blade[i].lerp(blade[i + 1], t * (len(blade) - 1) - i)
        axis = (blade[i + 1] - blade[i]).normalized()
        side = axis.cross(Vector((0, 0, 1)))
        side = side.normalized() if side.length > 1e-3 else out.cross(Vector((0, 0, 1))).normalized()
        for sgn in (-1, 1):
            d = (side * sgn + axis * 0.3).normalized()
            plen = 0.7 * math.sin(math.pi * (0.15 + 0.75 * t)) * widen ** 0.5   # widest mid-frond
            shade = 0.18 if dead else 0.72 + 0.28 * (1 - t)
            SHADES.append(shade)
            # Pinnae hang a little and are tilted, so the crown shows their faces from the side too (photos).
            up = (Vector((0, 0, 1)) + side * sgn * 0.6).normalized()
            ug.add_leaf(md, p, d, up, plen, 0.2 * widen, "pinna", shade, segments=seg,
                        droop=0.4 if dead else 0.22, curl=0.05)


def build_lod(lod, mats):
    cfg = LODS[lod]
    rng = random.Random(61)
    md = tg.MeshData()
    lean = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), 0)) * 0.08
    trunk = ug.curve(Vector((0, 0, 0)), Vector((0, 0, 1)) + lean, TRUNK, 6, bend=lean * 0.5, jitter=0.01, rng=rng)
    # Thick at the base (a mass of roots), thinner above.
    ug.add_stem(md, trunk, [0.2 - 0.07 * min(1, i / 2) for i in range(len(trunk))], cfg["sides"], 0.8, 0.5, level=0)
    top = trunk[-1]
    n = max(5, round(FRONDS * cfg["fronds"]))
    for f in range(n):
        ang = f * 2.39996
        out = Vector((math.cos(ang), math.sin(ang), 0))
        frond(md, top, out, rng.uniform(0.6, 1.3), rng.uniform(1.9, 2.4), cfg["pairs"], cfg["seg"], max(3, cfg["sides"] - 4), rng)
    if lod < 2:   # the skirt of dead fronds hanging under the crown
        for f in range(DEAD if lod == 0 else DEAD // 2):
            ang = f / DEAD * math.tau + 0.3
            out = Vector((math.cos(ang), math.sin(ang), 0))
            frond(md, top - Vector((0, 0, 0.15)), out, -0.3, 0.9, max(3, cfg["pairs"] // 2), 1, 3, rng, dead=True)
    return tg.mesh_object(md, NAME, lod, mats)


def main():
    tg.reset_scene()
    leaf_img, leaf_mean = ug.unrolled_leaf_texture(
        os.path.join(tg.TEXTURES, f"{NAME}_leaves.png"), "pinna",
        base_col=(0.06, 0.14, 0.03), tip_col=(0.08, 0.17, 0.04), vein_col=(0.14, 0.2, 0.07), veins="pinnate",
        gloss=0.1, margin="pinnules", leaflets=16, seed=61)
    bark_diff, bark_nrm = tg.pale_bark("japanese_zelkova_bark_diff_1k.jpg", "japanese_zelkova_bark_nor_gl_1k.jpg", NAME,
                                       grey=0.05, contrast=1.0, relief=1.0, patches=0.05, tint=(1.35, 0.9, 0.6), seed=61)
    mats = tg.make_materials(bark_diff, bark_nrm, leaf_img)
    objs = [build_lod(lod, list(mats)) for lod in (0, 1, 2)]
    tg.run(NAME, "Cyathea dregei", objs, mats, leaf_mean, SHADES,
           turntable_view=(8.0, 2.4, 2.4), leaves_view=(30, 2.5, 4.0, 3.0))


main()
