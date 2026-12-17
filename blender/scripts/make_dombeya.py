"""Dombeya ledermannii (phase 5): a small tree of the forest edge at Ngel Nyaki (brief: "use for variety").

Run (from the repo root):
  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P blender/scripts/make_dombeya.py -- [stages]
Stages (default: all): model impostor turntable. Outputs as for make_pouteria.py, named dombeya-ledermannii.
Shared parts (meshes, materials, export, impostor, turntable) are in treegen.py.

EVIDENCE (18 images in reference/species/dombeya-ledermannii/: a CC0 herbarium sheet from Ngel Nyaki itself and one
from Serti on the plateau; CC BY-NC field photos from Sardauna (the Mambilla Plateau, needs ID) and Mayo Banyo,
Cameroon (research grade), for looking at only):
  small tree up to about 9 m ("up to 30 ft")                           herbarium-ngel-nyaki label
  forks low into several crooked stems                                 trunks-mayo-banyo, whole-tree-grassland-sardauna
  grey, scaly bark with moss and lichen                                bark-mayo-banyo, trunks-mayo-banyo
  big, rounded heart-shaped leaves (about 15-25 cm), soft mid green    leaves-sardauna, herbarium sheets
  dense, rounded, bushy crown, leaves almost to the ground             whole-tree-edge-sardauna, whole-tree-grassland-sardauna
  in mid to late December, clusters of white flowers among the leaves
  (buds on 19 Dec in Sardauna, full flower 13-26 Dec in Mayo Banyo)   flower-buds-sardauna, crown-flowering-rocks-mayo-banyo
GUESSES: the exact height (9 m here; the app varies it), crown width (about 10 m), how many flowers (a scattering:
the scene is mid-December, between bud and full flower), the leaf colour, and the bark texture (the CC0 zelkova
bark turned grey with moss).
"""
import math
import os
import random
import sys

import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import treegen as tg  # noqa: E402

NAME = "dombeya-ledermannii"

# ---- shape (metres) ------------------------------------------------------------------------------------
H = 9.0                  # evidence: "small tree up to 30 ft"
DBH = 0.28               # GUESS
BOLE = 1.0               # evidence: forks low; height a guess
STEMS = 4                # evidence: several stems
CROWN_RADIUS = 5.5       # GUESS: a little wider than tall (photos)
BARK_TILE_M = 1.0
LEAF_CARD_M = 1.8        # one leaf-cluster card at LOD0

LODS = {
    # sides of trunk / stems / branches / twigs, deepest branch level drawn, cards per twig tip, card size factor
    0: dict(sides=(9, 6, 4, 3), depth=3, cards=3, card_scale=1.0, tips_per_twig=3),
    1: dict(sides=(6, 4, 3, 3), depth=2, cards=5, card_scale=1.8, tips_per_twig=3),
    2: dict(sides=(5, 3, 3, 3), depth=1, cards=8, card_scale=2.8, tips_per_twig=3),
}
CENTRE = Vector((0, 0, 4.6))
CROWN_HALF_H = 4.2       # crown from about 1 m to the top: leaves almost to the ground (photos)


# ---- branch skeleton -----------------------------------------------------------------------------------
def make_skeleton(seed=8):
    rng = random.Random(seed)
    n = 4
    pts, radii = [], []
    for i in range(n + 1):
        z = BOLE * i / n
        pts.append(Vector((0.03 * z, -0.02 * z, z)))
        radii.append(DBH / 2 * (1.0 - 0.15 * i / n))
    trunk = tg.Branch(pts, radii, 0)
    top, r_top = pts[-1], radii[-1]
    for k in range(STEMS):
        az = (k + rng.uniform(-0.25, 0.25)) / STEMS * math.tau
        tilt = math.radians(rng.uniform(18, 32))         # stems lean out a little (photos)
        d = Vector((math.cos(az) * math.sin(tilt), math.sin(az) * math.sin(tilt), math.cos(tilt)))
        trunk.children.append(grow(rng, top, d, rng.uniform(3.4, 4.0), r_top * rng.uniform(0.65, 0.75), 1))
    return trunk


def grow(rng, start, d, length, radius, level):
    """A crooked stem or branch, then 3 children from its middle and end (many crooked branches in the photos)."""
    seg = max(3, int(length / (0.7 if level < 3 else 0.45)))
    p, pts, radii = start.copy(), [start.copy()], [radius]
    d = d.normalized()
    for i in range(1, seg + 1):
        t = i / seg
        wobble = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))) * 0.2
        bend = Vector((0, 0, 0.03 if level == 1 else -0.04 * level))
        off = p - CENTRE
        if level >= 2 and math.hypot(off.x, off.y) > CROWN_RADIUS * 0.8:
            bend = bend - Vector((off.x, off.y, 0)).normalized() * 0.15   # keep inside the round crown
        d = (d + wobble + bend).normalized()
        p = p + d * (length / seg)
        pts.append(p.copy())
        radii.append(radius * (1 - 0.6 * t))
    b = tg.Branch(pts, radii, level)
    if level < 3:
        for c in range(3):
            at = 1.0 if c == 0 else rng.uniform(0.3, 0.8)
            i = min(len(pts) - 1, max(1, round(at * (len(pts) - 1))))
            base_dir = (pts[i] - pts[i - 1]).normalized()
            axis = base_dir.cross(Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1)))).normalized()
            nd = Matrix.Rotation(math.radians(rng.uniform(25, 50)), 3, axis) @ base_dir
            # Keep the crown inside a round envelope.
            off = pts[i] - CENTRE
            rz = off.z / CROWN_HALF_H
            allowed = CROWN_RADIUS * math.sqrt(max(0.1, 1 - rz * rz))
            reach = math.hypot(off.x, off.y) / allowed
            if reach > 0.55:
                nd = (nd - Vector((off.x, off.y, 0)).normalized() * (reach - 0.55) * 2.5).normalized()
            if pts[i].z > H - 1.0:
                nd.z = min(nd.z, 0.0)
            b.children.append(grow(rng, pts[i], nd, length * rng.uniform(0.55, 0.7), radii[i] * 0.72, level + 1))
    return b


# ---- leaves --------------------------------------------------------------------------------------------
SHADES = []


def add_cards(md, rng, b, lod, inner=False):
    """Leaf-cluster cards along the outer part of the deepest drawn branches, and (inner=True) along the branches
    above them, so the crown is dense to near the ground (photos)."""
    cfg = LODS[lod]
    size = LEAF_CARD_M * cfg["card_scale"]
    n_tips = 2 if inner else cfg["tips_per_twig"]
    for k in range(n_tips):
        t = (0.3 + 0.3 * k) if inner else (1.0 if n_tips == 1 else 0.3 + 0.7 * k / (n_tips - 1))
        i = min(len(b.pts) - 1, round(t * (len(b.pts) - 1)))
        p = b.pts[i]
        out = p - CENTRE
        out.z *= 1.2
        out = out.normalized()
        for _ in range(cfg["cards"]):
            normal = (Vector((0, 0, 1)) * 0.6 + out * 1.0 +
                      Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))) * 0.6).normalized()
            tang = normal.cross(Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), 0.01))).normalized()
            bit = normal.cross(tang)
            c = p + Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.6, 0.6))) * size * 0.45
            s = size * rng.uniform(0.85, 1.15) * 0.5
            corners = [c - tang * s - bit * s, c + tang * s - bit * s, c + tang * s + bit * s, c - tang * s + bit * s]
            e = c - CENTRE
            depth = math.sqrt((e.x / CROWN_RADIUS) ** 2 + (e.y / CROWN_RADIUS) ** 2 + (e.z / CROWN_HALF_H) ** 2)
            shade = 0.6 + 0.4 * min(max((depth - 0.3) / 0.7, 0), 1)
            if lod == 0:
                SHADES.append(shade)
            tg.add_card(md, corners, [shade * 0.92, shade * 0.92, shade, shade])


def build_lod(skel, lod, mats):
    cfg = LODS[lod]
    md = tg.MeshData()
    rng = random.Random(500 + lod)
    for b in tg.walk(skel):
        if b.level > cfg["depth"]:
            continue
        tg.add_tube(md, b, cfg["sides"][min(b.level, 3)], 0.85 if b.level == 0 else 0.7, BARK_TILE_M)
        if b.level == cfg["depth"]:
            add_cards(md, rng, b, lod)
        elif b.level >= 1:
            add_cards(md, rng, b, lod, inner=True)
    return tg.mesh_object(md, NAME, lod, mats)


# ---- leaf texture: big heart-shaped leaves and some white flower clusters ------------------------------
def make_leaf_texture(path, size=1024, seed=19):
    rng = np.random.default_rng(seed)
    rgb = np.zeros((size, size, 3), np.float32)
    a = np.zeros((size, size), np.float32)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    green = np.array([0.15, 0.25, 0.055])      # GUESS: soft mid green, a little yellowish (photos)
    pale = np.array([0.26, 0.33, 0.09])
    under = np.array([0.22, 0.26, 0.16])       # paler, greyish underside (photos)
    px_per_m = size / LEAF_CARD_M
    centres = [(size * (0.5 + 0.28 * math.cos(q)), size * (0.5 + 0.28 * math.sin(q))) for q in rng.uniform(0, math.tau) + np.array([0, 2.1, 4.2])]
    centres.append((size * 0.5, size * 0.5))
    for cx, cy in centres:
        n = int(rng.integers(9, 13))
        start = rng.uniform(0, math.tau)
        for k in range(n):
            ang = start + k / n * math.tau + rng.uniform(-0.25, 0.25)
            dx, dy = math.cos(ang), math.sin(ang)
            stalk = rng.uniform(0.04, 0.08) * px_per_m
            length = rng.uniform(0.15, 0.25) * px_per_m            # evidence: 15-25 cm
            width = length * rng.uniform(0.85, 1.0)                 # rounded (photos, sheets)
            bx, by = cx + dx * stalk, cy + dy * stalk               # leaf base
            reach = length + 4
            x0 = int(max(0, min(cx, bx) - reach)); x1 = int(min(size, max(cx, bx) + reach))
            y0 = int(max(0, min(cy, by) - reach)); y1 = int(min(size, max(cy, by) + reach))
            if x1 <= x0 or y1 <= y0:
                continue
            X, Y = xx[y0:y1, x0:x1] - bx, yy[y0:y1, x0:x1] - by
            along = (X * dx + Y * dy) / length                      # 0 at the base, 1 at the tip
            across = -X * dy + Y * dx
            # Heart shape: two lobes reach a little behind the base, widest at about a third, pointed tip.
            t = np.clip((along + 0.12) / 1.12, 0, 1)
            half = width * 0.5 * np.sin(np.pi * t ** 0.75) ** 0.8
            notch = (along < 0.02) & (np.abs(across) < width * 0.12 * (0.02 - along) / 0.14 + 0.5)
            inside = (along >= -0.12) & (along <= 1) & (np.abs(across) <= half) & ~notch
            r = rng.random()
            col = (under if r < 0.1 else pale if r < 0.35 else green) * rng.uniform(0.85, 1.2)
            rel = np.abs(across) / np.maximum(half, 1e-3)
            # Palmate veins from the base (photos): faint lines fanning out.
            fan = np.abs(np.mod(np.arctan2(across, np.maximum(along * length, 1)) * 3.0, 1.0) - 0.5) < 0.05
            shade = (0.82 + 0.28 * (1 - rel)) * np.where(fan, 1.1, 1.0) * np.where(np.abs(across) < 1.2, 1.25, 1.0)
            region = rgb[y0:y1, x0:x1]
            region[inside] = (col[None, None, :] * shade[..., None])[inside]
            a[y0:y1, x0:x1][inside] = 1.0
            stalk_px = (np.abs(-(xx[y0:y1, x0:x1] - cx) * dy + (yy[y0:y1, x0:x1] - cy) * dx) < 1.5) & \
                       ((xx[y0:y1, x0:x1] - cx) * dx + (yy[y0:y1, x0:x1] - cy) * dy >= 0) & \
                       ((xx[y0:y1, x0:x1] - cx) * dx + (yy[y0:y1, x0:x1] - cy) * dy < stalk)
            region[stalk_px] = np.array([0.12, 0.13, 0.06])
            a[y0:y1, x0:x1][stalk_px] = 1.0
    # White flower clusters in the leaf axils (evidence: the label and the December photos). How many is a GUESS:
    # a scattering, as the scene is mid-December, between bud and full flower.
    for _ in range(2):
        fx, fy = rng.uniform(0.15, 0.85) * size, rng.uniform(0.2, 0.8) * size
        rad = rng.uniform(0.05, 0.075) * px_per_m
        for _ in range(int(rng.integers(30, 45))):
            q, d = rng.uniform(0, math.tau), rad * math.sqrt(rng.random())
            px, py = fx + math.cos(q) * d, fy + math.sin(q) * d
            fr = rng.uniform(0.008, 0.012) * px_per_m                # single flowers about 1-2 cm
            m = (xx - px) ** 2 + (yy - py) ** 2 < fr * fr
            rgb[m] = np.array([0.78, 0.76, 0.66]) * rng.uniform(0.85, 1.05)
            a[m] = 1.0
    return tg.save_leaf_image(rgb, a, path)


def main():
    tg.reset_scene()
    leaf_img, leaf_mean = make_leaf_texture(os.path.join(tg.TEXTURES, f"{NAME}_leaves.png"))
    # Bark: grey and scaly with moss and lichen (evidence); the zelkova photo texture is the stand-in.
    bark_diff, bark_nrm = tg.pale_bark("japanese_zelkova_bark_diff_1k.jpg", "japanese_zelkova_bark_nor_gl_1k.jpg", NAME,
                                       grey=0.24, contrast=0.55, relief=0.5, patches=0.35, tint=(0.96, 1.0, 0.9), seed=23)
    mats = tg.make_materials(bark_diff, bark_nrm, leaf_img)
    skel = make_skeleton()
    objs = [build_lod(skel, lod, list(mats)) for lod in (0, 1, 2)]
    tg.run(NAME, "Dombeya ledermannii", objs, mats, leaf_mean, SHADES,
           turntable_view=(28, 1.5, 4.5), leaves_view=(30, 7, 4.5, 5.5))


main()
