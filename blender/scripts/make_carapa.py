"""Carapa grandiflora (phase 5): mountain crabwood, a dominant canopy tree of the forest at Ngel Nyaki (brief).

Run (from the repo root):
  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P blender/scripts/make_carapa.py -- [stages]
Stages (default: all): model impostor turntable. Outputs as for make_pouteria.py, named carapa-grandiflora.
Shared parts (meshes, materials, export, impostor, turntable) are in treegen.py.

EVIDENCE (14 images in reference/species/carapa-grandiflora/: 11 CC BY-NC field photos from Mt Oku, Cameroon
and Rwanda, most not yet confirmed to species, plus 3 herbarium sheets; no openly licensed photo of a whole tree):
  trunk forks lowish into a few ascending limbs, crooked branches     trunk-into-crown, trunk-crown-fruit-oku
  grey bark mottled with pale lichen and green moss                   trunk-crown-fruit-oku
  big pinnate leaves with about 4-6 pairs of long, narrow, pointed
  leaflets (roughly 25-35 cm), dark green and glossy, drooping                           sapling-leaves, branches-leaflets-below, herbarium sheets
  leaves crowded in rosettes at the branch ends                       young-trees-butare, crown-below-flowers
  dense, dark, rounded crown                                          young-trees-butare, crown-fruit-oku
GUESSES: the height (24 m: "large canopy tree" in the brief, set by placement in the app), trunk width, where the
trunk forks (about 40% of the height), crown width (about 15 m), the leaf length (about 1 m), leaf colour in the
canopy, and the bark texture (the CC0 zelkova bark turned grey with lichen and a little moss). Not modelled: the
red new leaves (seen on saplings; when the flush comes is not known), flowers and fruit.
"""
import math
import os
import random
import sys

import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import treegen as tg  # noqa: E402

NAME = "carapa-grandiflora"

# ---- shape (metres) ------------------------------------------------------------------------------------
H = 24.0                 # GUESS: a large canopy tree; the app sets the height from the canopy
DBH = 0.8                # GUESS
BOLE = 0.34 * H          # GUESS from the photos: forks lowish into a few limbs
LIMBS = 4                # evidence: "a few ascending limbs"; count is a guess
CROWN_RADIUS = 8.0       # GUESS: crown about 16 m across
BARK_TILE_M = 1.6
LEAF_CARD_M = 2.4        # one leaf-rosette card at LOD0

LODS = {
    # sides of trunk / limbs / branches / twigs, deepest branch level drawn, cards per twig tip, card size factor
    # Few, well-filled cards: alpha-tested leaf cards are what costs most on the GPU (many layers of them).
    # Realism plan Q1: the card texture is about 1.4 times fuller (six more small rosettes), so about 0.7 times
    # the cards give the same leaf mass with less transparent card area to draw.
    0: dict(sides=(12, 7, 5, 3), depth=3, cards=2, card_scale=1.2, tips_per_twig=2),
    1: dict(sides=(7, 5, 3, 3), depth=2, cards=3, card_scale=2.2, tips_per_twig=2),
    2: dict(sides=(5, 3, 3, 3), depth=1, cards=4, card_scale=3.8, tips_per_twig=2),
}
CENTRE = Vector((0, 0, BOLE + (H - BOLE) * 0.55))


# ---- branch skeleton -----------------------------------------------------------------------------------
def make_skeleton(seed=21):
    rng = random.Random(seed)
    n = 12
    lean = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), 0)) * 0.02
    pts, radii = [], []
    for i in range(n + 1):
        t = i / n
        z = BOLE * 1.04 * t
        # A little crooked (photos): a slow sideways wander.
        wob = Vector((math.sin(t * 2.6 + 1.0), math.cos(t * 2.1), 0)) * 0.12 * t
        pts.append(Vector((lean.x * z, lean.y * z, z)) + wob)
        radii.append(DBH / 2 * (1.0 - 0.35 * t))
    trunk = tg.Branch(pts, radii, 0)
    top, r_top = pts[-2], radii[-2]
    for k in range(LIMBS):
        az = (k + rng.uniform(-0.3, 0.3)) / LIMBS * math.tau
        tilt = math.radians(rng.uniform(32, 50))        # ascending limbs (photos)
        d = Vector((math.cos(az) * math.sin(tilt), math.sin(az) * math.sin(tilt), math.cos(tilt)))
        start = top + Vector((0, 0, rng.uniform(-0.8, 0.4)))
        trunk.children.append(grow(rng, start, d, rng.uniform(9.0, 10.5), r_top * rng.uniform(0.6, 0.72), 1))
    return trunk


def grow(rng, start, d, length, radius, level):
    """A limb or branch: a crooked tube, then 3 children from its end part (crooked branches in the photos)."""
    seg = max(3, int(length / (1.2 if level < 3 else 0.8)))
    p, pts, radii = start.copy(), [start.copy()], [radius]
    d = d.normalized()
    for i in range(1, seg + 1):
        t = i / seg
        wobble = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))) * 0.16
        bend = Vector((0, 0, 0.06 if level == 1 else -0.04 * level))   # outer branches level off: a rounded crown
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
            nd = Matrix.Rotation(math.radians(rng.uniform(28, 46)), 3, axis) @ base_dir
            # Keep the crown inside a rounded envelope.
            off = pts[i] - CENTRE
            reach = math.hypot(off.x, off.y) / CROWN_RADIUS
            if reach > 0.7:
                nd = (nd - Vector((off.x, off.y, 0)).normalized() * (reach - 0.7) * 1.6).normalized()
            if pts[i].z > H - 2.5:
                nd.z = min(nd.z, 0.0)
            b.children.append(grow(rng, pts[i], nd, length * rng.uniform(0.6, 0.72), radii[i] * 0.72, level + 1))
    return b


# ---- leaves --------------------------------------------------------------------------------------------
SHADES = []  # leaf-card shade values at LOD0, so the app can undo their average


def add_cards(md, rng, b, lod, inner=False):
    """Leaf-rosette cards along the outer part of the deepest drawn branches; with inner=True, a few along the
    branches one level up, to fill the middle of the crown (the photos show a dense crown)."""
    cfg = LODS[lod]
    size = LEAF_CARD_M * cfg["card_scale"]
    n_tips = 2 if inner else cfg["tips_per_twig"]
    for k in range(n_tips):
        t = (0.3 + 0.3 * k) if inner else (1.0 if n_tips == 1 else 0.4 + 0.6 * k / (n_tips - 1))
        i = min(len(b.pts) - 1, round(t * (len(b.pts) - 1)))
        p = b.pts[i]
        out = p - CENTRE
        out.z *= 1.6
        out = out.normalized()
        for _ in range(cfg["cards"]):
            normal = (Vector((0, 0, 1)) * 0.9 + out * 0.8 +
                      Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))) * 0.6).normalized()
            tang = normal.cross(Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), 0.01))).normalized()
            bit = normal.cross(tang)
            c = p + Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.6, 0.6))) * size * 0.45
            s = size * rng.uniform(0.85, 1.15) * 0.5
            corners = [c - tang * s - bit * s, c + tang * s - bit * s, c + tang * s + bit * s, c - tang * s + bit * s]
            e = c - CENTRE
            depth = math.sqrt((e.x / CROWN_RADIUS) ** 2 + (e.y / CROWN_RADIUS) ** 2 + (e.z / ((H - BOLE) * 0.55)) ** 2)
            shade = 0.58 + 0.42 * min(max((depth - 0.3) / 0.7, 0), 1)   # darker deep inside the crown
            if lod == 0:
                SHADES.append(shade)
            tg.add_card(md, corners, [shade * 0.92, shade * 0.92, shade, shade])


def build_lod(skel, lod, mats):
    cfg = LODS[lod]
    md = tg.MeshData()
    rng = random.Random(300 + lod)
    for b in tg.walk(skel):
        if b.level > cfg["depth"]:
            continue
        tg.add_tube(md, b, cfg["sides"][min(b.level, 3)], 0.9 if b.level == 0 else 0.7, BARK_TILE_M)
        if b.level == cfg["depth"]:
            add_cards(md, rng, b, lod)
        elif b.level == cfg["depth"] - 1 and b.level >= 1:
            add_cards(md, rng, b, lod, inner=True)
    return tg.mesh_object(md, NAME, lod, mats)


# ---- leaf texture: rosettes of pinnate leaves (evidence: sapling-leaves, herbarium sheets) ---------------
def make_leaf_texture(path, size=1024, seed=6):
    rng = np.random.default_rng(seed)
    rgb = np.zeros((size, size, 3), np.float32)
    a = np.zeros((size, size), np.float32)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    upper = np.array([0.065, 0.135, 0.035])   # GUESS: dark glossy green (the crowns look dark in the photos)
    shine = np.array([0.13, 0.21, 0.07])      # glossy leaflets catching the light
    px_per_m = size / LEAF_CARD_M
    # Three rosettes, so the card is well filled (fewer cards needed) but still has gaps at its edges.
    rosettes = [(size * 0.5, size * 0.5, 1.0)] + [(size * (0.5 + 0.24 * math.cos(q)), size * (0.5 + 0.24 * math.sin(q)), 0.7)
                                              for q in (rng.uniform(0, math.tau) + np.array([0, 2.1, 4.2]))]
    # Realism plan Q1: six smaller rosettes round those, so fewer cards are needed.
    q0 = rng.uniform(0, math.tau)
    rosettes += [(size * (0.5 + 0.34 * math.cos(q)), size * (0.5 + 0.34 * math.sin(q)), 0.62) for q in q0 + np.arange(6) * math.tau / 6]
    for cx, cy, sc in rosettes:
        n = int(rng.integers(7, 10))
        start = rng.uniform(0, math.tau)
        for k in range(n):
            ang = start + k / n * math.tau + rng.uniform(-0.2, 0.2)
            dx, dy = math.cos(ang), math.sin(ang)
            leaf_len = rng.uniform(0.75, 0.95) * px_per_m * sc     # about 0.85 m (GUESS)
            pairs = int(rng.integers(4, 6))                         # evidence: 4-6 pairs
            # Rachis.
            X, Y = xx - cx, yy - cy
            along_px = X * dx + Y * dy
            across_px = -X * dy + Y * dx
            rach = (np.abs(across_px) < 2.0) & (along_px >= 0) & (along_px <= leaf_len)
            rgb[rach] = np.array([0.09, 0.1, 0.05])
            a[rach] = 1
            for p in range(pairs):
                t = 0.2 + 0.8 * (p + 0.5) / pairs                 # leaflets along the outer 3/4 of the rachis
                lx, ly = cx + dx * leaf_len * t, cy + dy * leaf_len * t
                for sgn in (-1, 1):
                    length = rng.uniform(0.28, 0.38) * px_per_m * sc   # long leaflets, about 30 cm (photos)
                    width = length * rng.uniform(0.24, 0.3)             # narrow, lance-shaped (photos)
                    la = ang + sgn * math.radians(rng.uniform(32, 48))  # angled forward along the leaf
                    ex, ey = math.cos(la), math.sin(la)
                    x0 = int(max(0, lx - length - 2)); x1 = int(min(size, lx + length + 2))
                    y0 = int(max(0, ly - length - 2)); y1 = int(min(size, ly + length + 2))
                    if x1 <= x0 or y1 <= y0:
                        continue
                    Xs, Ys = xx[y0:y1, x0:x1] - lx, yy[y0:y1, x0:x1] - ly
                    along = (Xs * ex + Ys * ey) / length
                    across = -Xs * ey + Ys * ex
                    half = width * 0.5 * np.clip(np.sin(np.pi * np.clip(along, 0, 1) ** 0.8) ** 0.5, 0, 1)  # widest below the middle, pointed tip
                    inside = (along >= 0) & (along <= 1) & (np.abs(across) <= half)
                    col = (shine if rng.random() < 0.18 else upper) * rng.uniform(0.85, 1.2)
                    rel = np.abs(across) / np.maximum(half, 1e-3)
                    vein = np.abs(np.mod(along * 11 - rel * 1.1, 1.0) - 0.5) < 0.05
                    shade = (0.8 + 0.32 * (1 - rel)) * np.where(vein, 1.12, 1.0) * np.where(np.abs(across) < 1.2, 1.3, 1.0)
                    region = rgb[y0:y1, x0:x1]
                    region[inside] = (col[None, None, :] * shade[..., None])[inside]
                    a[y0:y1, x0:x1][inside] = 1.0
    return tg.save_leaf_image(rgb, a, path)


def main():
    tg.reset_scene()
    leaf_img, leaf_mean = make_leaf_texture(os.path.join(tg.TEXTURES, f"{NAME}_leaves.png"))
    # Bark: grey, mottled with pale lichen and a little moss (evidence: trunk-crown-fruit-oku); the zelkova photo
    # texture is the stand-in.
    bark_diff, bark_nrm = tg.pale_bark("japanese_zelkova_bark_diff_1k.jpg", "japanese_zelkova_bark_nor_gl_1k.jpg", NAME,
                                       grey=0.19, contrast=0.5, relief=0.45, patches=0.3, tint=(0.95, 1.0, 0.88), seed=13)
    mats = tg.make_materials(bark_diff, bark_nrm, leaf_img)
    skel = make_skeleton()
    objs = [build_lod(skel, lod, list(mats)) for lod in (0, 1, 2)]
    tg.run(NAME, "Carapa grandiflora", objs, mats, leaf_mean, SHADES,
           turntable_view=(70, 3, 12), leaves_view=(30, 13, 15, 17))


main()
