"""Polyscias fulva (phase 5): the parasol tree, a pioneer that pokes above the canopy at forest edges and gaps.

Run (from the repo root):
  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P blender/scripts/make_polyscias.py -- [stages]
Stages (default: all): model impostor turntable. Outputs as for make_pouteria.py, named polyscias-fulva.
Shared parts (meshes, materials, export, impostor, turntable) are in treegen.py.

EVIDENCE (9 photos in reference/species/polyscias-fulva/, Uganda, Malawi, Rwanda, South Africa):
  very straight, slender trunk, bare for about 2/3 of the height      all whole-tree photos
  smooth pale grey bark with whitish lichen patches                   trunk-and-branches-nyamasheke-RW
  forks at one point into 4-7 long straight branches angled up and
  out like spokes, almost no side branches; some fork once more      trunk-and-branches, crown-candelabra, whole-tree-above-forest
  huge pinnate leaves (about 0.6-1.2 m) with many pairs of oblong
  leaflets, in tufts at the branch ends, arching out                 crown-below-lowveld-garden, crown-candelabra
  open, flat-topped umbrella of separate tufts, sky between them     whole-tree photos
  stands above the surrounding forest and scrub                      whole-tree-above-forest, emergent-over-scrub
GUESSES: the height (25 m here; the photos give no scale, floras say up to about 30 m), trunk width, the exact
leaf and leaflet sizes, the leaf colour (dark green above, tawny below), and the bark texture (the CC0
zelkova bark made pale grey and lichen-patched, as for Pouteria).
"""
import math
import os
import random
import sys

import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import treegen as tg  # noqa: E402

NAME = "polyscias-fulva"

# ---- shape (metres) ------------------------------------------------------------------------------------
H = 25.0                 # GUESS (no scale in the photos; floras: up to about 30 m)
DBH = 0.5                # GUESS: slender
FORK = 0.57 * H          # evidence: bare trunk for about 3/5 to 2/3 of the height
LIMBS = 6                # evidence: 4-7
LEAF_L = 1.5             # GUESS: leaves look 1-1.5 m long next to the branches in the photos
LEAF_W = 0.7             # card width
BARK_TILE_M = 1.8

LODS = {
    # sides of trunk / limbs / branches, leaf whorls per branch end, leaves per whorl, leaf scale, bent leaves
    0: dict(sides=(14, 7, 5), whorls=12, per_whorl=9, scale=1.0, bend=True),
    1: dict(sides=(8, 5, 4), whorls=6, per_whorl=8, scale=1.35, bend=False),
    2: dict(sides=(5, 4, 3), whorls=4, per_whorl=6, scale=1.8, bend=False),
}


# ---- branch skeleton -----------------------------------------------------------------------------------
def make_skeleton(seed=4):
    rng = random.Random(seed)
    n = 16
    lean = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), 0)) * 0.01
    pts, radii = [], []
    for i in range(n + 1):
        z = FORK * 1.02 * i / n
        pts.append(Vector((lean.x * z, lean.y * z, z)))
        radii.append(DBH / 2 * (1.0 - 0.3 * i / n))   # hardly tapers: a pole
    trunk = tg.Branch(pts, radii, 0)
    top, r_top = pts[-1], radii[-1]
    for k in range(LIMBS):
        az = (k + rng.uniform(-0.3, 0.3)) / LIMBS * math.tau
        tilt = math.radians(rng.uniform(22, 44))       # spokes: up and out
        d = Vector((math.cos(az) * math.sin(tilt), math.sin(az) * math.sin(tilt), math.cos(tilt)))
        start = top + Vector((0, 0, rng.uniform(-0.6, 0.2)))
        length = (H - FORK) / math.cos(tilt) * rng.uniform(0.82, 0.98)
        limb = straight(rng, start, d, length, r_top * rng.uniform(0.5, 0.6), 1)
        trunk.children.append(limb)
        # About half the limbs fork once more, two-thirds of the way up (evidence: some photos).
        if rng.random() < 0.5:
            i = round(0.65 * (len(limb.pts) - 1))
            d2 = (d + Vector((math.cos(az + 1.2), math.sin(az + 1.2), 0)) * 0.35).normalized()
            limb.children.append(straight(rng, limb.pts[i], d2, length * 0.4, limb.radii[i] * 0.7, 2))
    return trunk


def straight(rng, start, d, length, radius, level):
    """A long, nearly straight branch that bows out a little near its end."""
    seg = max(4, int(length / 1.2))
    p, pts, radii = start.copy(), [start.copy()], [radius]
    d = d.normalized()
    for i in range(1, seg + 1):
        t = i / seg
        out = Vector((d.x, d.y, 0)).normalized() if (d.x or d.y) else Vector((1, 0, 0))
        d = (d + out * 0.02 * t + Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), 0)) * 0.015).normalized()
        p = p + d * (length / seg)
        pts.append(p.copy())
        radii.append(radius * (1 - 0.55 * t))
    return tg.Branch(pts, radii, level)


def branch_ends(skel):
    """Branches that carry leaves: every limb and fork (leaves sit on the outer part of each)."""
    return [b for b in tg.walk(skel) if b.level >= 1]


# ---- leaves --------------------------------------------------------------------------------------------
SHADES = []


def add_leaves(md, rng, b, lod):
    """Whorls of big pinnate leaves along the end of a branch: top ones point up and out, lower ones spread
    flatter and droop, making a tuft (evidence: crown photos)."""
    cfg = LODS[lod]
    n_w, per = cfg["whorls"], cfg["per_whorl"]
    L, W = LEAF_L * 1.1 * cfg["scale"], LEAF_W * cfg["scale"]
    for w in range(n_w):
        f = 1.0 - 0.55 * w / max(n_w - 1, 1)                      # from about halfway up to the tip (photos)
        i = min(len(b.pts) - 1, round(f * (len(b.pts) - 1)))
        p = b.pts[i]
        up_frac = 1 - w / max(n_w - 1, 1)                          # 1 at the tip whorl, 0 at the lowest
        start = rng.uniform(0, math.tau)
        for k in range(per):
            az = start + k / per * math.tau + rng.uniform(-0.2, 0.2)
            elev = math.radians(rng.uniform(-12, 8) + 55 * up_frac)  # plume: tip leaves up, lower ones spread and droop
            d = Vector((math.cos(az) * math.cos(elev), math.sin(az) * math.cos(elev), math.sin(elev)))
            side = Vector((-math.sin(az), math.cos(az), 0))        # leaf blade lies flat-ish
            s = rng.uniform(0.8, 1.15)
            shade = 0.62 + 0.38 * (0.35 + 0.65 * up_frac) * rng.uniform(0.85, 1.0)
            if lod == 0:
                SHADES.append(shade)
            hw = W * s * 0.5
            if cfg["bend"]:
                # Two segments: the leaf arches out, then its outer half droops.
                m = p + d * (L * s * 0.55)
                d2 = (d - Vector((0, 0, 0.55))).normalized()
                t = m + d2 * (L * s * 0.45)
                tg.add_card(md, [p - side * hw, p + side * hw, m + side * hw, m - side * hw], [shade * 0.85, shade * 0.85, shade, shade],
                            uvs=[(0, 0), (1, 0), (1, 0.55), (0, 0.55)])
                tg.add_card(md, [m - side * hw, m + side * hw, t + side * hw, t - side * hw], shade,
                            uvs=[(0, 0.55), (1, 0.55), (1, 1), (0, 1)])
            else:
                d2 = (d - Vector((0, 0, 0.25))).normalized()
                t = p + d2 * (L * s)
                tg.add_card(md, [p - side * hw, p + side * hw, t + side * hw, t - side * hw], [shade * 0.85, shade * 0.85, shade, shade])


def build_lod(skel, lod, mats):
    cfg = LODS[lod]
    md = tg.MeshData()
    rng = random.Random(200 + lod)
    for b in tg.walk(skel):
        sides = cfg["sides"][min(b.level, 2)]
        tg.add_tube(md, b, sides, 0.9 if b.level == 0 else 0.75, BARK_TILE_M)
    for b in branch_ends(skel):
        add_leaves(md, rng, b, lod)
    return tg.mesh_object(md, NAME, lod, mats)


# ---- leaf texture: one pinnate leaf per card (evidence: crown-below-lowveld-garden) ---------------------
def make_leaf_texture(path, w=512, h=1024, seed=8):
    """Leaf base (stalk) at the bottom of the image, tip at the top. The card is about 0.7 m x 1.65 m, so 1 px
    is about 1.4 mm across and 1.6 mm along."""
    rng = np.random.default_rng(seed)
    rgb = np.zeros((h, w, 3), np.float32)
    a = np.zeros((h, w), np.float32)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    upper = np.array([0.065, 0.13, 0.035])   # GUESS: dark green above
    under = np.array([0.17, 0.15, 0.075])    # GUESS: tawny below ("fulva")
    cx = w / 2
    base_y, tip_y = h - 1, 30                # rachis from the bottom row to near the top
    stalk_end = base_y - 0.12 * h
    # Rachis.
    rach = (np.abs(xx - cx) < 3.5) & (yy > tip_y) & (yy <= base_y)
    rgb[rach] = np.array([0.11, 0.12, 0.06])
    a[rach] = 1
    pairs = int(rng.integers(14, 18))       # close-set leaflets: the leaves read as dense fronds
    for k in range(pairs + 1):
        t = k / pairs                               # 0 near the stalk end, 1 at the tip
        y0 = stalk_end - (stalk_end - tip_y - 60) * t
        sides = [0] if k == pairs else [-1, 1]      # a terminal leaflet at the tip
        for sgn in sides:
            length = rng.uniform(150, 185) * (1 - 0.3 * t)         # about 20-25 cm (GUESS from the photos)
            width = length * rng.uniform(0.33, 0.4)
            ang = math.radians(rng.uniform(52, 66)) if sgn else 0.0
            dx, dy = (sgn * math.sin(ang), -math.cos(ang)) if sgn else (0.0, -1.0)  # out and toward the tip
            ox, oy = cx + sgn * 3, y0
            X, Y = xx - ox, yy - oy
            along = (X * dx + Y * dy) / length
            across = (-X * dy + Y * dx)
            half = width * 0.5 * np.clip(np.sin(np.pi * np.clip(along, 0, 1)) ** 0.6, 0, 1)
            inside = (along >= 0) & (along <= 1) & (np.abs(across) <= half)
            col = (under if rng.random() < 0.2 else upper) * rng.uniform(0.8, 1.25)
            rel = np.abs(across) / np.maximum(half, 1e-3)
            shade = (0.85 + 0.25 * (1 - rel)) * np.where(np.abs(across) < 1.2, 1.3, 1.0)
            rgb[inside] = (col[None, None, :] * shade[..., None])[inside]
            a[inside] = 1
    return tg.save_leaf_image(rgb, a, path)


def main():
    tg.reset_scene()
    leaf_img, leaf_mean = make_leaf_texture(os.path.join(tg.TEXTURES, f"{NAME}_leaves.png"))
    # Bark: smooth pale grey with whitish lichen patches (evidence); the zelkova photo texture is the stand-in.
    bark_diff, bark_nrm = tg.pale_bark("japanese_zelkova_bark_diff_1k.jpg", "japanese_zelkova_bark_nor_gl_1k.jpg", NAME,
                                       grey=0.33, contrast=0.3, relief=0.25, patches=0.4, tint=(1.0, 1.0, 0.97), seed=9)
    mats = tg.make_materials(bark_diff, bark_nrm, leaf_img)
    skel = make_skeleton()
    objs = [build_lod(skel, lod, list(mats)) for lod in (0, 1, 2)]
    tg.run(NAME, "Polyscias fulva", objs, mats, leaf_mean, SHADES,
           turntable_view=(70, 3, 13), leaves_view=(30, 6, 14, 18))


main()
