"""Celtis gomphophylla (phase 5): a canopy tree recorded at Ngel Nyaki (brief: "Celtis", use for variety).

Run (from the repo root):
  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P blender/scripts/make_celtis.py -- [stages]
Stages (default: all): model impostor turntable. Outputs as for make_pouteria.py, named celtis-gomphophylla.
Shared parts (meshes, materials, export, impostor, turntable) are in treegen.py.

EVIDENCE (18 images in reference/species/celtis-gomphophylla/, all from South Africa except two herbarium sheets;
none from Nigeria: the Mambilla trees may differ):
  a straight pale trunk forking at about half the height              whole-tree-pale-trunk, crown-spreading
  pale grey, smooth bark with paler and darker patches                bark-label-umtamvuna, trunk-pale, bark-label-mpumalanga
  fluted base with plank buttresses and snaking surface roots         trunk-buttress-umtamvuna, surface-roots, trunk-fluted
  pale limbs fanning up into a broad, open, layered, flat-topped crown crown-spreading, whole-tree-tall
  leaves alternate in two rows (flat sprays), ovate with a long point,
  3 veins from the base, mid green, about 6-10 cm                     leaves, herbarium sheets
GUESSES: leaves drawn about twice their real size (6-10 cm) so sprays read at a distance; the height (26 m; floras give 20-35 m), trunk width, buttress size, crown width (about 22 m), how layered
the crown is, the leaf colour in the canopy, and the bark texture (the CC0 zelkova bark turned pale grey).
"""
import math
import os
import random
import sys

import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import treegen as tg  # noqa: E402

NAME = "celtis-gomphophylla"

# ---- shape (metres) ------------------------------------------------------------------------------------
H = 26.0                 # GUESS: floras 20-35 m
DBH = 0.8                # GUESS
BOLE = 0.42 * H          # evidence: forks at about half the height or a little below
LIMBS = 4                # evidence: a few pale limbs fanning up
CROWN_RADIUS = 10.0      # GUESS: a broad crown, wider than tall (photos)
BUTTRESSES = 5           # evidence: fluted, plank buttresses; count and size are guesses
BUTTRESS_H = 1.8
BUTTRESS_REACH = 0.9
BARK_TILE_M = 1.4
LEAF_CARD_M = 2.4        # one leaf-spray card at LOD0 (times card_scale)

LODS = {
    # Few, well-filled cards: alpha-tested leaf cards are what costs most on the GPU. Realism plan Q1: the spray
    # texture is about 1.7 times fuller than before (15 sprays with 5 side twigs, was 9 with 3), so about 0.6
    # times the cards give the same leaf mass with much less transparent card area to draw.
    0: dict(sides=(14, 7, 5, 3), depth=3, cards=2, card_scale=1.5, tips_per_twig=3),
    1: dict(sides=(8, 5, 3, 3), depth=2, cards=3, card_scale=2.6, tips_per_twig=2),
    2: dict(sides=(6, 4, 3, 3), depth=1, cards=4, card_scale=4.2, tips_per_twig=2),
}
CENTRE = Vector((0, 0, BOLE + (H - BOLE) * 0.62))
CROWN_HALF_H = (H - BOLE) * 0.5   # a broad, flat-topped crown (photos)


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
        radii.append(DBH / 2 * (1.0 - 0.25 * t))
    trunk = tg.Branch(pts, radii, 0)
    top, r_top = pts[-1], radii[-1]
    for k in range(LIMBS):
        az = (k + rng.uniform(-0.25, 0.25)) / LIMBS * math.tau
        tilt = math.radians(rng.uniform(42, 58))        # pale limbs fan up and out (photos)
        d = Vector((math.cos(az) * math.sin(tilt), math.sin(az) * math.sin(tilt), math.cos(tilt)))
        start = top + Vector((0, 0, rng.uniform(-0.6, 0.2)))
        trunk.children.append(grow(rng, start, d, rng.uniform(10.5, 12.0), r_top * rng.uniform(0.6, 0.7), 1))
    # A shorter, steeper limb in the middle: the crown is broad but not hollow.
    trunk.children.append(grow(rng, top, Vector((0.1, 0.05, 1)), 8.0, r_top * 0.5, 1))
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
            # Keep the crown inside a broad, flat oval (photos).
            off = pts[i] - CENTRE
            rz = off.z / CROWN_HALF_H
            allowed = CROWN_RADIUS * math.sqrt(max(0.08, 1 - rz * rz))
            reach = math.hypot(off.x, off.y) / allowed
            if reach > 0.7:
                nd = (nd - Vector((off.x, off.y, 0)).normalized() * (reach - 0.7) * 1.8).normalized()
            if pts[i].z > H - 2.0:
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
    """Leaf-spray cards along the outer part of the deepest drawn branches; with inner=True, a few along the
    branches one level up, to fill the middle of the crown (a dense crown in the photos)."""
    cfg = LODS[lod]
    size = LEAF_CARD_M * cfg["card_scale"]
    n_tips = 2 if inner else cfg["tips_per_twig"]
    for k in range(n_tips):
        t = (0.3 + 0.3 * k) if inner else (1.0 if n_tips == 1 else 0.2 + 0.8 * k / (n_tips - 1))  # clumps along the whole twig
        i = min(len(b.pts) - 1, round(t * (len(b.pts) - 1)))
        p = b.pts[i]
        out = p - CENTRE
        out.z *= 1.6
        out = out.normalized()
        for _ in range(cfg["cards"]):
            # Sprays lie flat: a layered crown (photos).
            normal = (Vector((0, 0, 1)) * 1.5 + out * 0.5 +
                      Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))) * 0.5).normalized()
            tang = normal.cross(Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), 0.01))).normalized()
            bit = normal.cross(tang)
            c = p + Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.5, 0.5))) * size * 0.45
            s = size * rng.uniform(0.85, 1.15) * 0.5
            corners = [c - tang * s - bit * s, c + tang * s - bit * s, c + tang * s + bit * s, c - tang * s + bit * s]
            e = c - CENTRE
            depth = math.sqrt((e.x / CROWN_RADIUS) ** 2 + (e.y / CROWN_RADIUS) ** 2 + (e.z / CROWN_HALF_H) ** 2)
            shade = 0.7 + 0.3 * min(max((depth - 0.3) / 0.7, 0), 1)
            if lod == 0:
                SHADES.append(shade)
            tg.add_card(md, corners, [shade * 0.92, shade * 0.92, shade, shade])


def build_lod(skel, lod, mats):
    cfg = LODS[lod]
    md = tg.MeshData()
    rng = random.Random(600 + lod)
    for b in tg.walk(skel):
        if b.level > cfg["depth"]:
            continue
        tg.add_tube(md, b, cfg["sides"][min(b.level, 3)], 0.9 if b.level == 0 else 0.7, BARK_TILE_M, buttress_factor)
        if b.level == cfg["depth"]:
            add_cards(md, rng, b, lod)
        elif b.level >= 1:
            add_cards(md, rng, b, lod, inner=True)   # fill the crown down to the limbs (dense, tall crown)
    return tg.mesh_object(md, NAME, lod, mats)


# ---- leaf texture: flat sprays of alternate, two-ranked leaves (evidence: leaves, herbarium sheets) -----
def make_leaf_texture(path, size=1024, seed=31):
    rng = np.random.default_rng(seed)
    rgb = np.zeros((size, size, 3), np.float32)
    a = np.zeros((size, size), np.float32)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    green = np.array([0.11, 0.21, 0.05])      # GUESS: mid green (photos)
    light = np.array([0.2, 0.31, 0.08])      # sprays catching the light (photos: light green crowns)
    under = np.array([0.16, 0.21, 0.09])      # paler underside
    px_per_m = size / LEAF_CARD_M
    # Several sprays radiating from near the middle: each a thin twig with side twigs, leaves along both sides.
    for s_i in range(15):
        ang0 = s_i / 15 * math.tau + rng.uniform(-0.2, 0.2)
        cx, cy = size * 0.5 + rng.uniform(-0.06, 0.06) * size, size * 0.5 + rng.uniform(-0.06, 0.06) * size
        twigs = [(cx, cy, ang0, rng.uniform(0.85, 1.05))]
        for _ in range(5):
            t = rng.uniform(0.2, 0.75)
            L = 0.47 * size * twigs[0][3]
            twigs.append((cx + math.cos(ang0) * L * t, cy + math.sin(ang0) * L * t,
                          ang0 + rng.choice([-1, 1]) * math.radians(rng.uniform(30, 45)), rng.uniform(0.45, 0.6)))
        for tx, ty, ang, sc in twigs:
            dx, dy = math.cos(ang), math.sin(ang)
            L = 0.47 * size * sc
            X, Y = xx - tx, yy - ty
            al, ac = X * dx + Y * dy, -X * dy + Y * dx
            twig = (np.abs(ac) < 1.3) & (al >= 0) & (al <= L)
            rgb[twig] = np.array([0.12, 0.12, 0.07]); a[twig] = 1
            n = int(L / (0.07 * px_per_m))                        # leaves alternating along the twig (drawn bigger: see below)
            for k in range(1, n):
                t = k / n
                sgn = 1 if k % 2 else -1
                lx, ly = tx + dx * L * t, ty + dy * L * t
                # Evidence: 6-10 cm; drawn about twice that, so a spray still reads as leaves at canopy distance.
                length = rng.uniform(0.13, 0.19) * px_per_m * (1.0 - 0.3 * t)
                width = length * rng.uniform(0.42, 0.5)                          # ovate
                la = ang + sgn * math.radians(rng.uniform(40, 60))
                ex, ey = math.cos(la), math.sin(la)
                x0 = int(max(0, lx - length - 2)); x1 = int(min(size, lx + length + 2))
                y0 = int(max(0, ly - length - 2)); y1 = int(min(size, ly + length + 2))
                if x1 <= x0 or y1 <= y0:
                    continue
                Xs, Ys = xx[y0:y1, x0:x1] - lx, yy[y0:y1, x0:x1] - ly
                along = (Xs * ex + Ys * ey) / length
                across = -Xs * ey + Ys * ex
                # Ovate with a long point: widest at about a third, tapering to the tip.
                u = np.clip(along, 0, 1)
                half = width * 0.5 * np.where(u < 0.35, np.sqrt(u / 0.35), ((1 - u) / 0.65) ** 1.3)
                inside = (along >= 0) & (along <= 1) & (np.abs(across) <= half)
                r = rng.random()
                col = (under if r < 0.1 else light if r < 0.4 else green) * rng.uniform(0.85, 1.2)
                rel = np.abs(across) / np.maximum(half, 1e-3)
                shade = (0.8 + 0.3 * (1 - rel)) * np.where(np.abs(across) < 0.9, 1.25, 1.0)
                region = rgb[y0:y1, x0:x1]
                region[inside] = (col[None, None, :] * shade[..., None])[inside]
                a[y0:y1, x0:x1][inside] = 1.0
    return tg.save_leaf_image(rgb, a, path)


def main():
    tg.reset_scene()
    leaf_img, leaf_mean = make_leaf_texture(os.path.join(tg.TEXTURES, f"{NAME}_leaves.png"))
    # Bark: pale grey and smooth, with paler and darker patches (evidence); the zelkova photo texture is the stand-in.
    bark_diff, bark_nrm = tg.pale_bark("japanese_zelkova_bark_diff_1k.jpg", "japanese_zelkova_bark_nor_gl_1k.jpg", NAME,
                                       grey=0.32, contrast=0.4, relief=0.3, patches=0.35, tint=(1.0, 1.0, 0.96), seed=29)
    mats = tg.make_materials(bark_diff, bark_nrm, leaf_img)
    skel = make_skeleton()
    objs = [build_lod(skel, lod, list(mats)) for lod in (0, 1, 2)]
    tg.run(NAME, "Celtis gomphophylla", objs, mats, leaf_mean, SHADES,
           turntable_view=(78, 3, 13), leaves_view=(30, 11, 18, 20))


main()
