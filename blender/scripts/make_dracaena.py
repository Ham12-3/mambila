"""Dracaena fragrans and Dracaena arborea (realism plan I1): understory treelets recorded at Ngel Nyaki.

Run: /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P blender/scripts/make_dracaena.py -- [fragrans|arborea] [stages]
(one species per run; default fragrans).

EVIDENCE (reference/species/dracaena-fragrans/, -arborea/):
  fragrans: one to a few slim, mostly unbranched stems 2-4 m, each ending in a tuft of broad strap leaves that
            arch out and droop; glossy dark green, a pale midline           understory-stand-chirinda-ZW, leaf-tuft-westlands-KE
  arborea:  a tall grey stem that forks into a few branches, each ending in a dense tuft of narrower, stiffer
            strap leaves; young plants a rosette on a short stem            branched-trees-menoua-CM, crowns-ouest-CM, stem-gabon-GA
GUESSES: heights (fragrans 3 m, arborea 6 m), leaf counts and lengths (fragrans 50-80 cm, arborea 40-70 cm),
how much the leaves droop, colours, and the bark (the CC0 zelkova photo, grey).
"""
import math
import os
import random
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import treegen as tg  # noqa: E402
import undergen as ug  # noqa: E402

VARIANT = "arborea" if "arborea" in sys.argv else "fragrans"
# The variant is not a build stage (treegen.args reads the stages after "--").
sys.argv = [x for x in sys.argv if x not in ("arborea", "fragrans")]
NAME = f"dracaena-{VARIANT}"
SPEC = {
    "fragrans": dict(H=3.0, stems=3, fork=0, leaf=(0.5, 0.8), width=0.17, droop=(0.25, 0.5), tuft=30, along=0.3, r0=0.03,
                     species="Dracaena fragrans"),
    "arborea": dict(H=6.0, stems=1, fork=5, leaf=(0.55, 0.85), width=0.09, droop=(0.05, 0.2), tuft=22, along=0.08, r0=0.1,
                    species="Dracaena arborea"),
}[VARIANT]
H = SPEC["H"]
LODS = {
    0: dict(tuft=1.0, seg=3, sides=6),
    1: dict(tuft=0.6, seg=2, sides=5),
    2: dict(tuft=0.35, seg=2, sides=4),
}
SHADES = []


def tuft(md, top, axis, cfg, rng):
    """A tuft of strap leaves spiralling round the stem tip: young ones up, older ones arching out and down."""
    n = max(5, round(SPEC["tuft"] * cfg["tuft"]))
    widen = 1 / math.sqrt(cfg["tuft"])         # fewer leaves at lower detail are a little broader
    for k in range(n):
        age = k / n                              # 0 youngest (upright) .. 1 oldest (down)
        ang = k * 2.39996                        # golden angle spiral
        out = Vector((math.cos(ang), math.sin(ang), 0))
        d = (axis * (1.0 - 1.3 * age) + out * (0.4 + 0.9 * age)).normalized()
        # Leaves along the upper part of the stem (fragrans) or crowded at the tip (arborea), oldest lowest.
        base = top - axis * (SPEC["along"] * H * age)
        length = rng.uniform(*SPEC["leaf"]) * (0.7 + 0.4 * age)
        shade = 0.7 + 0.3 * (1 - age)
        SHADES.append(shade)
        ug.add_leaf(md, base, d, (out * 0.3 + Vector((0, 0, 1))).normalized(), length, SPEC["width"] * widen, "strap", shade,
                    segments=cfg["seg"], droop=rng.uniform(*SPEC["droop"]) * (0.5 + age), curl=0.25)


def build_lod(lod, mats):
    cfg = LODS[lod]
    rng = random.Random(9 if VARIANT == "fragrans" else 19)
    md = tg.MeshData()
    for s in range(SPEC["stems"]):
        ang = s / SPEC["stems"] * math.tau + rng.uniform(-0.4, 0.4)
        lean = Vector((math.cos(ang), math.sin(ang), 0)) * (rng.uniform(0.05, 0.25) if SPEC["stems"] > 1 else 0.03)
        top = H * (rng.uniform(0.55, 1.0) if SPEC["stems"] > 1 else 0.62)
        pts = ug.curve(Vector((rng.uniform(-0.08, 0.08), rng.uniform(-0.08, 0.08), 0)), Vector((0, 0, 1)) + lean, top, 6,
                       bend=lean * 0.3, jitter=0.03, rng=rng)
        r0 = SPEC["r0"]
        ug.add_stem(md, pts, [r0 * (1 - 0.5 * i / 6) for i in range(len(pts))], cfg["sides"], 0.85, 0.6, level=0)
        if SPEC["fork"] == 0:
            tuft(md, pts[-1], (pts[-1] - pts[-2]).normalized(), cfg, rng)
            continue
        # D. arborea: the stem forks into a few ascending branches, a tuft on each (photos).
        for b in range(SPEC["fork"]):
            ba = b / SPEC["fork"] * math.tau + rng.uniform(-0.3, 0.3)
            d = Vector((math.cos(ba) * 0.55, math.sin(ba) * 0.55, 1))
            br = ug.curve(pts[-1], d, H * rng.uniform(0.3, 0.42), 4, bend=Vector((0, 0, 0.6)), jitter=0.03, rng=rng)
            ug.add_stem(md, br, [r0 * 0.5 * (1 - 0.3 * i / 4) for i in range(len(br))], max(4, cfg["sides"] - 1), 0.9, 0.6)
            # Each branch forks once more (photos: many tufts, candelabra-like).
            for sgn in (-1, 1):
                sa = ba + sgn * rng.uniform(0.4, 0.8)
                sub = ug.curve(br[-1], Vector((math.cos(sa) * 0.5, math.sin(sa) * 0.5, 1)), H * rng.uniform(0.15, 0.25), 3,
                               bend=Vector((0, 0, 0.5)), jitter=0.03, rng=rng)
                ug.add_stem(md, sub, [r0 * 0.3] * len(sub), max(3, cfg["sides"] - 2), 0.9, 0.6)
                tuft(md, sub[-1], (sub[-1] - sub[-2]).normalized(), cfg, rng)
    return tg.mesh_object(md, NAME, lod, mats)


def main():
    tg.reset_scene()
    leaf_img, leaf_mean = ug.unrolled_leaf_texture(
        os.path.join(tg.TEXTURES, f"{NAME}_leaves.png"), "strap",
        base_col=(0.03, 0.08, 0.02), tip_col=(0.04, 0.1, 0.025), vein_col=(0.09, 0.15, 0.05), veins="parallel",
        gloss=0.35, seed=3 if VARIANT == "fragrans" else 5)
    bark_diff, bark_nrm = tg.pale_bark("japanese_zelkova_bark_diff_1k.jpg", "japanese_zelkova_bark_nor_gl_1k.jpg", NAME,
                                       grey=0.16, contrast=0.4, relief=0.3, patches=0.15, tint=(1.0, 0.98, 0.92), seed=31)
    mats = tg.make_materials(bark_diff, bark_nrm, leaf_img)
    objs = [build_lod(lod, list(mats)) for lod in (0, 1, 2)]
    tg.run(NAME, SPEC["species"], objs, mats, leaf_mean, SHADES,
           turntable_view=(H * 2.2, H * 0.55, H * 0.5), leaves_view=(30, H * 0.5, H * 0.9, H * 0.85))


main()
