"""Entandrophragma angolense (phase 5): tiama, a big mahogany-family tree, dominant at Ngel Nyaki (brief).

Run (from the repo root):
  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P blender/scripts/make_entandrophragma.py -- [stages]
Stages (default: all): model impostor turntable. Outputs as for make_pouteria.py, named entandrophragma-angolense.
Shared parts (meshes, materials, export, impostor, turntable) are in treegen.py.

EVIDENCE (15 images in reference/species/entandrophragma-angolense/: research-grade CC BY-NC field photos from
Taraba State (Nigeria), Liberia, Ghana and Benin; 3 CC BY photos from Cote d'Ivoire (needs ID); 2 herbarium sheets):
  very straight, cylindrical trunk, clean to about 45-50% of the height    whole-tree-taraba, big-tree-buttress-liberia
  buttressed base                                                         big-tree-buttress-liberia
  grey to grey-brown bark, fairly smooth with darker scaly patches         trunk-into-crown-taraba, trunk-bark-ghana
  the trunk ends in a star of 3-5 heavy limbs, up and out                  trunk-into-crown-taraba
  pinnate leaves, about 7 pairs of oblong leaflets (10-15 cm), glossy
  dark green, in clumps at the branch ends                                 leaf-taraba, leaves-benin, whole-tree-taraba
  dense, dark, rounded crown of layered clumps, taller than wide           big-tree-buttress-liberia, whole-tree-taraba
GUESSES: the height (38 m here; floras say 30-50 m; the app sets it from the canopy), trunk width, buttress size,
crown width (about 20 m), leaf length (about 0.6 m), the leaf colour in the canopy, and the bark texture (the CC0
zelkova bark turned grey-brown with darker patches).
"""
import math
import os
import random
import sys

import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import treegen as tg  # noqa: E402

NAME = "entandrophragma-angolense"

# ---- shape (metres) ------------------------------------------------------------------------------------
H = 38.0                 # GUESS: floras 30-50 m
DBH = 1.5                # GUESS
BOLE = 0.46 * H          # evidence: clean bole to about 45-50% of the height
LIMBS = 4                # evidence: 3-5
CROWN_RADIUS = 10.0      # GUESS: crown about 18 m across, taller than wide (photos)
BUTTRESSES = 4           # evidence: buttressed; count and size are guesses
BUTTRESS_H = 2.8
BUTTRESS_REACH = 0.6
BARK_TILE_M = 1.8
LEAF_CARD_M = 3.0        # one leaf-clump card at LOD0

LODS = {
    # sides of trunk / limbs / branches / twigs, deepest branch level drawn, cards per twig tip, card size factor.
    # Few, well-filled cards: alpha-tested leaf cards are what costs most on the GPU.
    0: dict(sides=(14, 7, 5, 3), depth=3, cards=3, card_scale=1.7, tips_per_twig=3),
    1: dict(sides=(8, 5, 3, 3), depth=2, cards=5, card_scale=3.0, tips_per_twig=2),
    2: dict(sides=(6, 3, 3, 3), depth=1, cards=7, card_scale=5.0, tips_per_twig=2),
}
CENTRE = Vector((0, 0, BOLE + (H - BOLE) * 0.45))
CROWN_HALF_H = (H - BOLE) * 0.6   # an upright oval, widest below its middle (photos)


# ---- branch skeleton -----------------------------------------------------------------------------------
def make_skeleton(seed=5):
    rng = random.Random(seed)
    n = 20
    lean = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), 0)) * 0.008
    pts, radii = [], []
    for i in range(n + 1):
        t = (i / n) ** 1.6                       # rings close together near the ground, for the buttresses
        z = BOLE * 1.03 * t
        pts.append(Vector((lean.x * z, lean.y * z, z)))
        radii.append(DBH / 2 * (1.0 - 0.3 * t))   # cylindrical (photos)
    trunk = tg.Branch(pts, radii, 0)
    top, r_top = pts[-1], radii[-1]
    for k in range(LIMBS):
        az = (k + rng.uniform(-0.25, 0.25)) / LIMBS * math.tau
        tilt = math.radians(rng.uniform(34, 50))        # limbs spread up and out (photo)        # a star of heavy limbs, up and out (photo)
        d = Vector((math.cos(az) * math.sin(tilt), math.sin(az) * math.sin(tilt), math.cos(tilt)))
        start = top + Vector((0, 0, rng.uniform(-0.6, 0.2)))
        trunk.children.append(grow(rng, start, d, rng.uniform(12.0, 14.0), r_top * rng.uniform(0.6, 0.7), 1))
    # A short leader carrying the top of the crown (the crown is taller than wide).
    trunk.children.append(grow(rng, top, Vector((0.05, 0.03, 1)), 16.0, r_top * 0.55, 1))
    return trunk


def grow(rng, start, d, length, radius, level):
    """A limb or branch: a gently curving tube, then 3 children from its end part."""
    seg = max(3, int(length / (1.4 if level < 3 else 0.9)))
    p, pts, radii = start.copy(), [start.copy()], [radius]
    d = d.normalized()
    for i in range(1, seg + 1):
        t = i / seg
        wobble = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))) * 0.12
        bend = Vector((0, 0, 0.04 if level == 1 else -0.012 * level))
        d = (d + wobble + bend).normalized()
        p = p + d * (length / seg)
        pts.append(p.copy())
        radii.append(radius * (1 - 0.6 * t))
    b = tg.Branch(pts, radii, level)
    if level < 3:
        for c in range(3):
            at = 1.0 if c == 0 else rng.uniform(0.4, 0.85)
            i = min(len(pts) - 1, max(1, round(at * (len(pts) - 1))))
            base_dir = (pts[i] - pts[i - 1]).normalized()
            axis = base_dir.cross(Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1)))).normalized()
            nd = Matrix.Rotation(math.radians(rng.uniform(26, 42)), 3, axis) @ base_dir
            # Keep the crown inside an upright oval: narrower toward the top and the bottom.
            off = pts[i] - CENTRE
            rz = off.z / CROWN_HALF_H
            allowed = CROWN_RADIUS * math.sqrt(max(0.08, 1 - rz * rz))
            reach = math.hypot(off.x, off.y) / allowed
            if reach > 0.7:
                nd = (nd - Vector((off.x, off.y, 0)).normalized() * (reach - 0.7) * 1.8).normalized()
            if pts[i].z > H - 2.5:
                nd.z = min(nd.z, 0.0)
            b.children.append(grow(rng, pts[i], nd, length * rng.uniform(0.6, 0.72), radii[i] * 0.72, level + 1))
    return b


def buttress_factor(theta, z):
    if z > BUTTRESS_H:
        return 1.0
    h = (1 - z / BUTTRESS_H) ** 2
    s = 0.0
    for k in range(BUTTRESSES):
        a = k / BUTTRESSES * math.tau + 0.7
        dd = math.atan2(math.sin(theta - a), math.cos(theta - a))
        s += math.exp(-(dd / 0.2) ** 2)
    return 1 + BUTTRESS_REACH * h * s + 0.1 * h


# ---- leaves --------------------------------------------------------------------------------------------
SHADES = []


def add_cards(md, rng, b, lod, inner=False):
    """Leaf-clump cards along the outer part of the deepest drawn branches; with inner=True, a few along the
    branches one level up, to fill the middle of the crown (a dense crown in the photos)."""
    cfg = LODS[lod]
    size = LEAF_CARD_M * cfg["card_scale"]
    n_tips = 2 if inner else cfg["tips_per_twig"]
    for k in range(n_tips):
        t = (0.3 + 0.3 * k) if inner else (1.0 if n_tips == 1 else 0.2 + 0.8 * k / (n_tips - 1))  # clumps along the whole twig
        i = min(len(b.pts) - 1, round(t * (len(b.pts) - 1)))
        p = b.pts[i]
        out = p - CENTRE
        out.z *= 1.4
        out = out.normalized()
        for _ in range(cfg["cards"]):
            # Clumps lie fairly flat: layered (photos).
            normal = (Vector((0, 0, 1)) * 1.2 + out * 0.6 +
                      Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))) * 0.5).normalized()
            tang = normal.cross(Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), 0.01))).normalized()
            bit = normal.cross(tang)
            c = p + Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.5, 0.5))) * size * 0.45
            s = size * rng.uniform(0.85, 1.15) * 0.5
            corners = [c - tang * s - bit * s, c + tang * s - bit * s, c + tang * s + bit * s, c - tang * s + bit * s]
            e = c - CENTRE
            depth = math.sqrt((e.x / CROWN_RADIUS) ** 2 + (e.y / CROWN_RADIUS) ** 2 + (e.z / CROWN_HALF_H) ** 2)
            shade = 0.58 + 0.42 * min(max((depth - 0.3) / 0.7, 0), 1)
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
        tg.add_tube(md, b, cfg["sides"][min(b.level, 3)], 0.9 if b.level == 0 else 0.7, BARK_TILE_M, buttress_factor)
        if b.level == cfg["depth"]:
            add_cards(md, rng, b, lod)
        elif b.level >= 1:
            add_cards(md, rng, b, lod, inner=True)   # fill the crown down to the limbs (dense, tall crown)
    return tg.mesh_object(md, NAME, lod, mats)


# ---- leaf texture: clumps of pinnate leaves (evidence: leaf-taraba, leaves-benin) -----------------------
def make_leaf_texture(path, size=1024, seed=12):
    rng = np.random.default_rng(seed)
    rgb = np.zeros((size, size, 3), np.float32)
    a = np.zeros((size, size), np.float32)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    upper = np.array([0.055, 0.12, 0.03])     # GUESS for the canopy: glossy dark green (photos)
    shine = np.array([0.12, 0.2, 0.06])       # leaflets catching the light
    under = np.array([0.17, 0.22, 0.08])      # paler, yellower underside (leaf-underside-liberia)
    px_per_m = size / LEAF_CARD_M
    clumps = [(size * 0.5, size * 0.5, 1.0)] + [(size * (0.5 + 0.27 * math.cos(q)), size * (0.5 + 0.27 * math.sin(q)), 0.85)
                                               for q in (rng.uniform(0, math.tau) + np.array([0, 1.6, 3.2, 4.7]))]
    for cx, cy, sc in clumps:
        n = int(rng.integers(10, 13))
        start = rng.uniform(0, math.tau)
        for k in range(n):
            ang = start + k / n * math.tau + rng.uniform(-0.2, 0.2)
            dx, dy = math.cos(ang), math.sin(ang)
            leaf_len = rng.uniform(0.55, 0.7) * px_per_m * sc      # about 0.6 m (GUESS)
            pairs = int(rng.integers(6, 9))                          # evidence: about 7 pairs
            X, Y = xx - cx, yy - cy
            along_px = X * dx + Y * dy
            across_px = -X * dy + Y * dx
            rach = (np.abs(across_px) < 1.6) & (along_px >= 0) & (along_px <= leaf_len)
            rgb[rach] = np.array([0.1, 0.12, 0.05])
            a[rach] = 1
            for p in range(pairs):
                t = 0.15 + 0.85 * (p + 0.5) / pairs
                lx, ly = cx + dx * leaf_len * t, cy + dy * leaf_len * t
                for sgn in (-1, 1):
                    length = rng.uniform(0.12, 0.17) * px_per_m * sc   # evidence: about 10-15 cm, a little more
                    width = length * rng.uniform(0.38, 0.46)            # oblong
                    la = ang + sgn * math.radians(rng.uniform(55, 75))
                    ex, ey = math.cos(la), math.sin(la)
                    x0 = int(max(0, lx - length - 2)); x1 = int(min(size, lx + length + 2))
                    y0 = int(max(0, ly - length - 2)); y1 = int(min(size, ly + length + 2))
                    if x1 <= x0 or y1 <= y0:
                        continue
                    Xs, Ys = xx[y0:y1, x0:x1] - lx, yy[y0:y1, x0:x1] - ly
                    along = (Xs * ex + Ys * ey) / length
                    across = -Xs * ey + Ys * ex
                    half = width * 0.5 * np.clip(np.sin(np.pi * np.clip(along, 0, 1)) ** 0.5, 0, 1)
                    inside = (along >= 0) & (along <= 1) & (np.abs(across) <= half)
                    r = rng.random()
                    col = (under if r < 0.1 else shine if r < 0.22 else upper) * rng.uniform(0.85, 1.2)
                    rel = np.abs(across) / np.maximum(half, 1e-3)
                    shade = (0.8 + 0.32 * (1 - rel)) * np.where(np.abs(across) < 1.0, 1.3, 1.0)
                    region = rgb[y0:y1, x0:x1]
                    region[inside] = (col[None, None, :] * shade[..., None])[inside]
                    a[y0:y1, x0:x1][inside] = 1.0
    return tg.save_leaf_image(rgb, a, path)


def main():
    tg.reset_scene()
    leaf_img, leaf_mean = make_leaf_texture(os.path.join(tg.TEXTURES, f"{NAME}_leaves.png"))
    # Bark: grey-brown, fairly smooth with darker scaly patches (evidence); the zelkova photo texture is the stand-in.
    bark_diff, bark_nrm = tg.pale_bark("japanese_zelkova_bark_diff_1k.jpg", "japanese_zelkova_bark_nor_gl_1k.jpg", NAME,
                                       grey=0.22, contrast=0.55, relief=0.45, patches=0.12, tint=(1.04, 1.0, 0.93), seed=17)
    mats = tg.make_materials(bark_diff, bark_nrm, leaf_img)
    skel = make_skeleton()
    objs = [build_lod(skel, lod, list(mats)) for lod in (0, 1, 2)]
    tg.run(NAME, "Entandrophragma angolense", objs, mats, leaf_mean, SHADES,
           turntable_view=(105, 4, 19), leaves_view=(30, 15, 26, 28))


main()
