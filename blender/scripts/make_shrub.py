"""Grassland and forest-margin shrubs (approved 2026-12-18, reference/realism-brief.md: Grassland plants).

One generator, four species, built like the small trees (treegen.py: a branch skeleton with leaf-cluster cards):
  make_shrub.py -- protea      Protea madiensis: scattered on open grassland
  make_shrub.py -- maesa       Maesa lanceolata: forest margin
  make_shrub.py -- nuxia       Nuxia congesta: forest margin
  make_shrub.py -- harungana   Harungana madagascariensis: gaps and forest edges
Run: /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P blender/scripts/make_shrub.py -- <species> [stages]

EVIDENCE (reference/species/<species>/, captions.md there):
  Protea madiensis   a small rounded tree or shrub alone in tall grass, 2-4 m       small-tree-grassland-kakamega-KE
                     thick, oval, leathery grey-green leaves crowded at the
                     branch ends                                                     shrub-laminga-NG, leaves-mbala-ZM
                     a short crooked trunk, dark rough bark                          leaves-mbala-ZM
                     big creamy flower heads with pink-red bracts                    flower-laminga-NG, flower-kakamega-KE
  Maesa lanceolata   a dense, rounded leafy shrub over grass, branching from low     shrub-queen-elizabeth-ZA, shrub-everton-ZA
                     broad elliptic leaves with toothed edges, mid to grey-green    leaves-flowers-ehlanzeni-ZA, shrub-cele-ZA
                     sprays of small white flowers at the shoot ends                 leaves-flowers-ehlanzeni-ZA
  Nuxia congesta     a small tree with a dense, rounded, dark crown                 crown-ezemvelo-ZA, tree-makhelwane-SZ
                     leaves in whorls at the shoot tips, glossy                      shrub-ezemvelo-ZA, flowers-faerie-glen-ZA
                     pale grey-brown flaky trunk                                     trunk-ehlanzeni-ZA
                     white flower heads                                              flowers-faerie-glen-ZA
  Harungana          a small tree or dense shrub, several stems                      small-tree-grass-mufulira-ZM, shrubs-central-GH
                     big elliptic leaves, green above, rusty-brown beneath          leaves-ihorombe-MG, shrubs-ihorombe-MG
                     broad flat sprays of small cream flowers / orange fruit        flowers-central-GH, small-tree-mufulira-ZM
GUESSES: every height and crown width (the app varies the height per plant), leaf sizes (drawn a little larger than
real so they read from a distance), colours, how many flowers show in mid-December (a scattering), bark textures
(the CC0 zelkova bark recoloured).
"""
import math
import os
import random
import sys

import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import treegen as tg  # noqa: E402

SPECIES = {
    "protea": dict(
        name="protea-madiensis", title="Protea madiensis", seed=31,
        H=3.4, dbh=0.16, bole=0.7, stems=3, stem_len=(1.4, 1.8), tilt=(25, 45), crown_r=1.7, crown_half_h=1.1,
        centre=2.3, card_m=0.9, levels=2, twig_len=0.7,
        leaf=dict(shape="oval", length=(0.11, 0.17), width=0.45, per=(9, 13), layout="rosette",
                  top=(0.13, 0.17, 0.10), pale=(0.20, 0.23, 0.15), under=(0.22, 0.24, 0.18), under_share=0.18),
        flowers=dict(kind="head", n=1, col=(0.80, 0.76, 0.62), rim=(0.55, 0.22, 0.18)),
        bark=dict(grey=0.16, contrast=0.85, relief=0.8, patches=0.15, tint=(1.0, 0.96, 0.9)),
    ),
    "maesa": dict(
        name="maesa-lanceolata", title="Maesa lanceolata", seed=41,
        H=3.6, dbh=0.12, bole=0.15, stems=6, stem_len=(1.6, 2.2), tilt=(30, 55), crown_r=2.2, crown_half_h=1.6,
        centre=1.7, card_m=1.1, levels=3, twig_len=0.8,
        leaf=dict(shape="elliptic", length=(0.10, 0.15), width=0.5, per=(8, 11), layout="alternate", teeth=True,
                  top=(0.11, 0.19, 0.06), pale=(0.17, 0.24, 0.10), under=(0.21, 0.26, 0.15), under_share=0.15),
        flowers=dict(kind="spray", n=2, col=(0.72, 0.72, 0.62)),
        bark=dict(grey=0.2, contrast=0.6, relief=0.5, patches=0.2, tint=(1.02, 0.97, 0.9)),
    ),
    "nuxia": dict(
        name="nuxia-congesta", title="Nuxia congesta", seed=53,
        H=6.0, dbh=0.2, bole=0.9, stems=4, stem_len=(2.2, 2.8), tilt=(18, 35), crown_r=2.7, crown_half_h=2.4,
        centre=3.4, card_m=1.1, levels=3, twig_len=0.9,
        leaf=dict(shape="elliptic", length=(0.06, 0.10), width=0.42, per=(10, 14), layout="whorl",
                  top=(0.06, 0.12, 0.04), pale=(0.11, 0.17, 0.06), under=(0.15, 0.19, 0.11), under_share=0.1,
                  gloss=0.25),
        flowers=dict(kind="spray", n=2, col=(0.76, 0.74, 0.70)),
        bark=dict(grey=0.3, contrast=0.6, relief=0.5, patches=0.25, tint=(1.04, 0.98, 0.9)),
    ),
    "harungana": dict(
        name="harungana-madagascariensis", title="Harungana madagascariensis", seed=67,
        H=6.5, dbh=0.18, bole=0.9, stems=3, stem_len=(2.6, 3.2), tilt=(15, 30), crown_r=2.9, crown_half_h=2.4,
        centre=3.9, card_m=1.3, levels=3, twig_len=1.0,
        leaf=dict(shape="elliptic", length=(0.17, 0.25), width=0.45, per=(4, 6), layout="opposite",
                  top=(0.10, 0.17, 0.05), pale=(0.16, 0.21, 0.07), under=(0.19, 0.14, 0.07), under_share=0.12,
                  gloss=0.2),
        flowers=dict(kind="flat", n=1, col=(0.74, 0.66, 0.42)),
        bark=dict(grey=0.2, contrast=0.6, relief=0.5, patches=0.15, tint=(1.1, 0.95, 0.82)),
    ),
}

KEY = next((k for k in SPECIES if k in sys.argv), None)
if KEY is None:
    raise SystemExit("make_shrub.py: name a species after --: " + " ".join(SPECIES))
# The species is not a build stage (treegen.args reads the stages after "--").
sys.argv = [x for x in sys.argv if x not in SPECIES]
P = SPECIES[KEY]
NAME = P["name"]
CENTRE = Vector((0, 0, P["centre"]))
BARK_TILE_M = 0.8
LODS = {
    0: dict(sides=(7, 5, 4, 3), depth=P["levels"], cards=3, card_scale=1.0, tips=3),
    1: dict(sides=(5, 4, 3, 3), depth=P["levels"] - 1, cards=5, card_scale=1.7, tips=3),
    2: dict(sides=(4, 3, 3, 3), depth=1, cards=8, card_scale=2.6, tips=3),
}


# ---- branch skeleton -----------------------------------------------------------------------------------
def make_skeleton():
    rng = random.Random(P["seed"])
    n = 3
    pts, radii = [], []
    for i in range(n + 1):
        z = P["bole"] * i / n
        pts.append(Vector((0.04 * z, -0.03 * z, z)))
        radii.append(P["dbh"] / 2 * (1.0 - 0.15 * i / n))
    trunk = tg.Branch(pts, radii, 0)
    top, r_top = pts[-1], radii[-1]
    for k in range(P["stems"]):
        az = (k + rng.uniform(-0.3, 0.3)) / P["stems"] * math.tau
        tilt = math.radians(rng.uniform(*P["tilt"]))
        d = Vector((math.cos(az) * math.sin(tilt), math.sin(az) * math.sin(tilt), math.cos(tilt)))
        trunk.children.append(grow(rng, top, d, rng.uniform(*P["stem_len"]), r_top * rng.uniform(0.6, 0.75), 1))
    return trunk


def grow(rng, start, d, length, radius, level):
    """A crooked stem or branch, then 3 children from its middle and end, kept inside a round crown."""
    seg = max(3, int(length / (0.5 if level < 2 else 0.3)))
    p, pts, radii = start.copy(), [start.copy()], [radius]
    d = d.normalized()
    for i in range(1, seg + 1):
        t = i / seg
        wobble = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))) * 0.22
        bend = Vector((0, 0, 0.03 if level == 1 else -0.03 * level))
        off = p - CENTRE
        if level >= 2 and math.hypot(off.x, off.y) > P["crown_r"] * 0.85:
            bend = bend - Vector((off.x, off.y, 0)).normalized() * 0.18
        d = (d + wobble + bend).normalized()
        p = p + d * (length / seg)
        pts.append(p.copy())
        radii.append(radius * (1 - 0.6 * t))
    b = tg.Branch(pts, radii, level)
    if level < P["levels"]:
        for c in range(3):
            at = 1.0 if c == 0 else rng.uniform(0.3, 0.8)
            i = min(len(pts) - 1, max(1, round(at * (len(pts) - 1))))
            base_dir = (pts[i] - pts[i - 1]).normalized()
            axis = base_dir.cross(Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1)))).normalized()
            nd = Matrix.Rotation(math.radians(rng.uniform(25, 50)), 3, axis) @ base_dir
            off = pts[i] - CENTRE
            rz = off.z / P["crown_half_h"]
            allowed = P["crown_r"] * math.sqrt(max(0.1, 1 - rz * rz))
            reach = math.hypot(off.x, off.y) / allowed
            if reach > 0.55:
                nd = (nd - Vector((off.x, off.y, 0)).normalized() * (reach - 0.55) * 2.5).normalized()
            if pts[i].z > P["H"] - 0.6:
                nd.z = min(nd.z, 0.0)
            nl = P["twig_len"] if level + 1 == P["levels"] else length * rng.uniform(0.55, 0.7)
            b.children.append(grow(rng, pts[i], nd, nl, radii[i] * 0.72, level + 1))
    return b


# ---- leaves --------------------------------------------------------------------------------------------
SHADES = []


def add_cards(md, rng, b, lod, inner=False):
    cfg = LODS[lod]
    size = P["card_m"] * cfg["card_scale"]
    n_tips = 2 if inner else cfg["tips"]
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
            c = p + Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.6, 0.6))) * size * 0.4
            c.z = max(c.z, size * 0.3)
            s = size * rng.uniform(0.85, 1.15) * 0.5
            corners = [c - tang * s - bit * s, c + tang * s - bit * s, c + tang * s + bit * s, c - tang * s + bit * s]
            e = c - CENTRE
            depth = math.sqrt((e.x / P["crown_r"]) ** 2 + (e.y / P["crown_r"]) ** 2 + (e.z / P["crown_half_h"]) ** 2)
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


# ---- leaf texture --------------------------------------------------------------------------------------
def half_width(shape, t):
    """Half-width (share of the widest) at t along a leaf, 0 base to 1 tip."""
    if shape == "oval":       # Protea: broad, blunt, widest above the middle
        return np.sin(np.pi * np.clip(t, 0, 1) ** 1.15) ** 0.6
    return np.sin(np.pi * np.clip(t, 0, 1) ** 0.9) ** 0.85   # elliptic, short point


def make_leaf_texture(path, size=1024):
    L = P["leaf"]
    rng = np.random.default_rng(P["seed"])
    rgb = np.zeros((size, size, 3), np.float32)
    a = np.zeros((size, size), np.float32)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    top, pale, under = (np.array(L[k], np.float32) for k in ("top", "pale", "under"))
    px_per_m = size / P["card_m"]

    def leaf(bx, by, dx, dy, length, slant=1.0):
        width = length * L["width"] * slant
        reach = length + 4
        x0, x1 = int(max(0, bx - reach)), int(min(size, bx + reach))
        y0, y1 = int(max(0, by - reach)), int(min(size, by + reach))
        if x1 <= x0 or y1 <= y0:
            return
        X, Y = xx[y0:y1, x0:x1] - bx, yy[y0:y1, x0:x1] - by
        along = (X * dx + Y * dy) / length
        across = -X * dy + Y * dx
        half = width * 0.5 * half_width(L["shape"], along)
        inside = (along >= 0) & (along <= 1) & (np.abs(across) <= half)
        if L.get("teeth"):
            inside &= ~((np.abs(across) > half * 0.9) & (np.sin(along * 38) > 0.4))
        r = rng.random()
        col = (under if r < L["under_share"] else pale if r < L["under_share"] + 0.25 else top) * rng.uniform(0.85, 1.15)
        rel = np.abs(across) / np.maximum(half, 1e-3)
        shade = 0.82 + 0.28 * (1 - rel)
        if L.get("gloss"):
            shade = shade * (1 + L["gloss"] * np.exp(-((rel - 0.45) ** 2) / 0.03))
        k = (along * 9 - rel * 1.2) % 1.0
        shade = shade * np.where((np.abs(k - 0.5) < 0.05) & (rel < 0.9), 0.9, 1.0)
        shade = shade * np.where(np.abs(across) < 1.3, 1.2, 1.0)            # midrib
        region = rgb[y0:y1, x0:x1]
        region[inside] = (col[None, None, :] * shade[..., None])[inside]
        a[y0:y1, x0:x1][inside] = 1.0

    def twig(x0, y0, x1, y1):
        n = max(2, int(math.hypot(x1 - x0, y1 - y0)))
        for s in np.linspace(0, 1, n):
            px, py = x0 + (x1 - x0) * s, y0 + (y1 - y0) * s
            m = (xx[int(max(0, py - 2)):int(py + 3), int(max(0, px - 2)):int(px + 3)])
            if m.size == 0:
                continue
            ys, xs = int(max(0, py - 1.5)), int(max(0, px - 1.5))
            rgb[ys:int(py + 2), xs:int(px + 2)] = np.array([0.12, 0.1, 0.07])
            a[ys:int(py + 2), xs:int(px + 2)] = 1.0

    lengths = [v * px_per_m for v in L["length"]]
    # Plan the clusters first: flowers are drawn before the leaves, so leaves overlap them (as in the photos).
    if L["layout"] in ("rosette", "whorl"):
        centres = [(size * 0.5, size * 0.5)]
        for q in range(7):
            ang, rad = rng.uniform(0, math.tau), size * rng.uniform(0.14, 0.36)
            centres.append((size * 0.5 + math.cos(ang) * rad, size * 0.5 + math.sin(ang) * rad))
    else:
        shoots = []
        for q in range(4):
            ang = rng.uniform(0, math.tau)
            sx, sy = size * 0.5 + math.cos(ang) * size * 0.35, size * 0.5 + math.sin(ang) * size * 0.35
            ex, ey = size * 0.5 - math.cos(ang) * size * 0.05, size * 0.5 - math.sin(ang) * size * 0.05
            shoots.append((sx, sy, ex, ey))
        centres = [(ex, ey) for (_, _, ex, ey) in shoots]
    F = P["flowers"]
    for _ in range(F["n"]):
        cx, cy = centres[int(rng.integers(0, len(centres)))]
        cx += rng.uniform(-0.03, 0.03) * size
        cy += rng.uniform(-0.03, 0.03) * size
        col = np.array(F["col"], np.float32)
        if F["kind"] == "head":
            # Protea: a creamy fibrous head (many fine styles), pink-red bracts round its base, half hidden.
            r0 = 0.045 * px_per_m
            for _ in range(160):
                q, d = rng.uniform(0, math.tau), r0 * math.sqrt(rng.random())
                fx, fy = cx + math.cos(q) * d, cy + math.sin(q) * d
                fr = 0.004 * px_per_m
                m = (xx - fx) ** 2 + (yy - fy) ** 2 < fr * fr
                rgb[m] = col * rng.uniform(0.8, 1.1)
                a[m] = 1.0
            for k in range(9):
                q = k / 9 * math.tau + rng.uniform(-0.2, 0.2)
                bx, by = cx + math.cos(q) * r0 * 0.7, cy + math.sin(q) * r0 * 0.7
                X, Y = xx - bx, yy - by
                al = (X * math.cos(q) + Y * math.sin(q)) / (r0 * 0.7)
                ac = -X * math.sin(q) + Y * math.cos(q)
                m = (al > 0) & (al < 1) & (np.abs(ac) < r0 * 0.18 * np.sin(np.pi * np.clip(al, 0, 1)))
                rgb[m] = np.array(F["rim"], np.float32) * rng.uniform(0.85, 1.1)
                a[m] = 1.0
        else:                         # sprays and flat heads of many small flowers
            rad = (0.09 if F["kind"] == "flat" else 0.06) * px_per_m
            for _ in range(int(rng.integers(40, 70))):
                q, d = rng.uniform(0, math.tau), rad * math.sqrt(rng.random())
                fx, fy = cx + math.cos(q) * d, cy + math.sin(q) * d * (0.6 if F["kind"] == "flat" else 1.0)
                fr = 0.006 * px_per_m
                m = (xx - fx) ** 2 + (yy - fy) ** 2 < fr * fr
                rgb[m] = col * rng.uniform(0.85, 1.05)
                a[m] = 1.0
    if L["layout"] in ("rosette", "whorl"):
        # Leaves crowded at the shoot ends (Protea, Nuxia), held at all angles: lengths and widths vary as the
        # leaves are seen end-on or at a slant, so the rosettes do not read as flat stars.
        for cx, cy in centres:
            n = int(rng.integers(*L["per"]))
            start = rng.uniform(0, math.tau)
            for k in range(n):
                th = start + k / n * math.tau + rng.uniform(-0.35, 0.35)
                fs = rng.uniform(0.5, 1.0)
                ln = rng.uniform(*lengths) * fs * (0.75 if L["layout"] == "whorl" and k % 2 else 1.0)
                leaf(cx + math.cos(th) * 3, cy + math.sin(th) * 3, math.cos(th), math.sin(th), ln,
                     slant=rng.uniform(0.7, 1.1))
    else:
        # Leaves along shoots (Maesa alternate, Harungana opposite): a few shoots fanning across the card.
        for sx, sy, ex, ey in shoots:
            twig(sx, sy, ex, ey)
            dx, dy = (ex - sx), (ey - sy)
            dl = math.hypot(dx, dy)
            dx, dy = dx / dl, dy / dl
            n = int(rng.integers(*L["per"]))
            for k in range(n):
                s_ = (k + 0.5) / n
                px, py = sx + (ex - sx) * s_, sy + (ey - sy) * s_
                sides = (1, -1) if L["layout"] == "opposite" else ((1,) if k % 2 else (-1,))
                for sg in sides:
                    th = math.atan2(dy, dx) + sg * rng.uniform(0.6, 1.1)
                    leaf(px, py, math.cos(th), math.sin(th), rng.uniform(*lengths) * rng.uniform(0.7, 1.0),
                         slant=rng.uniform(0.7, 1.1))
            leaf(ex, ey, dx, dy, rng.uniform(*lengths))           # the terminal leaf
    return tg.save_leaf_image(rgb, a, path)


def main():
    tg.reset_scene()
    leaf_img, leaf_mean = make_leaf_texture(os.path.join(tg.TEXTURES, f"{NAME}_leaves.png"))
    bk = P["bark"]
    bark_diff, bark_nrm = tg.pale_bark("japanese_zelkova_bark_diff_1k.jpg", "japanese_zelkova_bark_nor_gl_1k.jpg", NAME,
                                       grey=bk["grey"], contrast=bk["contrast"], relief=bk["relief"],
                                       patches=bk["patches"], tint=bk["tint"], seed=P["seed"])
    mats = tg.make_materials(bark_diff, bark_nrm, leaf_img)
    skel = make_skeleton()
    objs = [build_lod(skel, lod, list(mats)) for lod in (0, 1, 2)]
    H = P["H"]
    tg.run(NAME, P["title"], objs, mats, leaf_mean, SHADES,
           turntable_view=(H * 3.2, H * 0.25, H * 0.5), leaves_view=(30, H * 0.8, H * 0.55, H * 0.6))


main()
