"""Climbers (approved 2026-12-19, reference/realism-brief.md: Climbers).

One generator, two forms, four species:
  make_climber.py -- gouania      Gouania longispicata: woody liana hanging from big trees inside the forest
  make_climber.py -- landolphia   Landolphia buchananii: woody liana (a rubber vine), the same
  make_climber.py -- clematis     Clematis hirsuta: scrambling climber draped over the forest edge and edge shrubs
  make_climber.py -- jasminum     Jasminum dichotomum: climbing shrub draped over the forest edge
Run: /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P blender/scripts/make_climber.py -- <species> [stages]

Liana form: built round a host tree HOST_H tall whose trunk stands at the origin (the host is not in the model). The
app puts a liana on a big tree at the tree's own position and height, so the .json's height_m is HOST_H, not the
liana's top, and every part keeps its share of the host's height. Woody stems hang from the crown base to the ground,
some in loops, one climbs beside the trunk; leafy shoots hang from the crown; the leaves sit up in the host's crown.
Never drawn far off, so its impostor is tiny.
Drape form: a lumpy mound of leafy shoots over a hidden host shrub, the shoots trailing down its sides in a ragged
curtain, a few woody stems showing at the foot.

EVIDENCE (reference/species/<species>/, captions.md there; [relative] = a related species standing in):
  Gouania     a liana scrambling over shrubs, long pale flower spikes          liana-flower-spikes-kasese-UG
              leafy stems draping over the forest edge                         draped-foliage-nyakinama-RW
              alternate, ovate, toothed leaves                                 draped-foliage-nyakinama-RW, tendril-hook [relative]
              thin woody stems hanging in loops, coiled tendrils               woody-stems-tendrils-alaotra [relative]
  Landolphia  thick pale grey stems, mossy, climbing straight up beside       stem-up-tree-mezochi, stem-bark-moss-mezochi [relative]
              a trunk and arching through the understory                       arching-stem-mezochi [relative]
              stems through the canopy, round brown fruits                     stems-through-canopy-umkhanyakude [relative]
              opposite, glossy, elliptic leaves                                leaves-enseleni [relative]
  Clematis    a whole crown draped in the climber, pale masses on it           draped-over-tree-pretoria [relative]
              feathery silver-white seed heads in masses                       seed-head-mass-pretoria, seed-heads-close-chrishani [relative]
              compound leaves with toothed leaflets, mid green                 leaves-injisuthi, scrambling-injisuthi
              white four-petalled flowers                                      flower-mezochi
  Jasminum    sprawling over shrubs, thin twining stems                        sprawling-coralgables, twining-stem-coconutcreek
              glossy dark green ovate leaves in pairs                          scrambling-foliage-miami, stem-flowers-miami
              white star flowers, red buds                                     flowers-buds-miamidade
GUESSES: everything about Landolphia buchananii itself (no photos of it: its relatives stand in); how many stems hang
from a tree and how far they reach; stem thicknesses; drape heights and widths (the app varies the height); leaf
sizes (a little larger than real so they read from a distance); colours; how much seed head and flower shows in
mid-December (Clematis: seed heads plentiful in the dry season, a few flowers; Jasminum: a scattering of flowers);
bark textures (the CC0 zelkova bark recoloured).
"""
import math
import os
import random
import sys

import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import treegen as tg  # noqa: E402

HOST_H = 24.0  # the host tree a liana is built round (the app scales by the real host's height)

SPECIES = {
    "gouania": dict(
        name="gouania-longispicata", title="Gouania longispicata", form="liana", seed=71,
        ropes=dict(hang=2, loop=1, pair=1, trunk=0), radius=(0.02, 0.035), shoots=6, card_m=1.2,
        leaf=dict(layout="alternate", shape="ovate", length=(0.06, 0.10), width=0.62, per=(7, 10), teeth=True,
                  top=(0.10, 0.17, 0.05), pale=(0.15, 0.22, 0.08), under=(0.20, 0.25, 0.14), under_share=0.15),
        extra=dict(kind="spike", n=(2, 3), col=(0.50, 0.55, 0.28)),
        bark=dict(grey=0.17, contrast=0.7, relief=0.6, patches=0.15, tint=(1.06, 0.97, 0.86)),
    ),
    "landolphia": dict(
        name="landolphia-buchananii", title="Landolphia buchananii", form="liana", seed=73,
        ropes=dict(hang=1, loop=1, pair=0, trunk=1), radius=(0.045, 0.08), shoots=3, card_m=1.2,
        leaf=dict(layout="opposite", shape="elliptic", length=(0.07, 0.11), width=0.36, per=(4, 6), teeth=False,
                  top=(0.05, 0.11, 0.03), pale=(0.09, 0.15, 0.05), under=(0.14, 0.18, 0.09), under_share=0.1,
                  gloss=0.3),
        extra=dict(kind="fruit", n=(1, 2), col=(0.40, 0.25, 0.10)),
        bark=dict(grey=0.27, contrast=0.6, relief=0.5, patches=0.4, tint=(0.98, 1.0, 0.9)),
    ),
    "clematis": dict(
        name="clematis-hirsuta", title="Clematis hirsuta", form="drape", seed=83, H=4.6, R=3.0, card_m=0.6,
        leaf=dict(layout="pinnate", shape="ovate", length=(0.04, 0.065), width=0.7, per=(5, 7), teeth=True,
                  top=(0.09, 0.19, 0.04), pale=(0.15, 0.27, 0.07), under=(0.20, 0.27, 0.12), under_share=0.15),
        extra=dict(kind="plume", n=(4, 7), col=(0.78, 0.74, 0.56), flowers=1),
        bark=dict(grey=0.18, contrast=0.6, relief=0.5, patches=0.15, tint=(1.05, 0.98, 0.88)),
    ),
    "jasminum": dict(
        name="jasminum-dichotomum", title="Jasminum dichotomum", form="drape", seed=89, H=4.0, R=2.6, card_m=0.6,
        leaf=dict(layout="opposite", shape="acute", length=(0.06, 0.09), width=0.52, per=(4, 6), teeth=False,
                  top=(0.04, 0.10, 0.025), pale=(0.08, 0.15, 0.04), under=(0.12, 0.17, 0.07), under_share=0.1,
                  gloss=0.35),
        extra=dict(kind="star", n=(2, 3), col=(0.84, 0.84, 0.80), bud=(0.50, 0.12, 0.12)),
        bark=dict(grey=0.18, contrast=0.6, relief=0.5, patches=0.15, tint=(1.04, 0.98, 0.9)),
    ),
}

KEY = next((k for k in SPECIES if k in sys.argv), None)
if KEY is None:
    raise SystemExit("make_climber.py: name a species after --: " + " ".join(SPECIES))
sys.argv = [x for x in sys.argv if x not in SPECIES]   # the species is not a build stage (treegen.args)
P = SPECIES[KEY]
NAME = P["name"]
LIANA = P["form"] == "liana"
BARK_TILE_M = 0.5
SHADES = []


def resample(b, step):
    """Every step-th point of a branch (ends kept), for the simpler detail levels."""
    idx = list(range(0, len(b.pts), step))
    if idx[-1] != len(b.pts) - 1:
        idx.append(len(b.pts) - 1)
    return tg.Branch([b.pts[i] for i in idx], [b.radii[i] for i in idx], b.level)


def card(md, rng, c, normal, size, shade, lod):
    tang = normal.cross(Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.3, 0.3)))).normalized()
    bit = normal.cross(tang)
    s = size * rng.uniform(0.85, 1.15) * 0.5
    corners = [c - tang * s - bit * s, c + tang * s - bit * s, c + tang * s + bit * s, c - tang * s + bit * s]
    if lod == 0:
        SHADES.append(shade)
    tg.add_card(md, corners, [shade * 0.92, shade * 0.92, shade, shade])


def rand_dir(rng):
    return Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1)))


# ---- liana -----------------------------------------------------------------------------------------------
def liana_skeleton():
    """Ropes (woody stems), hanging leafy shoots, and leaf-cluster centres up in the host's crown."""
    rng = random.Random(P["seed"])
    R = P["ropes"]
    r0, r1 = P["radius"]
    kinds = ["hang"] * R["hang"] + ["loop"] * R["loop"] + ["pair"] * R["pair"] + ["trunk"] * R["trunk"]
    rng.shuffle(kinds)
    ropes, tops = [], []
    step = 0.5

    def polyline(fn, length):
        n = max(4, int(length / step))
        return [fn(i / n) for i in range(n + 1)]

    def top_at(az):
        rt, zt = rng.uniform(2.2, 4.0), HOST_H * rng.uniform(0.66, 0.76)
        return Vector((math.cos(az) * rt, math.sin(az) * rt, zt))

    def wobble():
        ph = [rng.uniform(0, math.tau) for _ in range(4)]
        amp = rng.uniform(0.2, 0.4)
        return lambda s: Vector((math.sin(s * 5 + ph[0]) + 0.4 * math.sin(s * 17 + ph[1]),
                                 math.sin(s * 4 + ph[2]) + 0.4 * math.sin(s * 15 + ph[3]), 0)) * amp

    for k, kind in enumerate(kinds):
        az = (k + rng.uniform(-0.25, 0.25)) / len(kinds) * math.tau
        rad = rng.uniform(r0, r1)
        wob = wobble()
        if kind in ("hang", "pair"):
            # From up in the crown, out along a limb to the crown base, then down to the ground in a slight bow.
            T = top_at(az)
            T2 = T + Vector((math.cos(az) * -1.2, math.sin(az) * -1.2, HOST_H * 0.12))
            rg = rng.uniform(1.5, 6.5)
            ga = az + rng.uniform(-0.8, 0.8)
            G = Vector((math.cos(ga) * rg, math.sin(ga) * rg, -0.3))
            side = Vector((-math.sin(az), math.cos(az), 0)) * rng.uniform(-2.2, 2.2)

            def path(s, T=T, T2=T2, G=G, side=side, wob=wob):
                if s < 0.15:                                     # in the crown: from T2 down to T
                    return T2.lerp(T, s / 0.15)
                t = (s - 0.15) / 0.85
                return T.lerp(G, t) + side * math.sin(math.pi * t) + wob(t) * math.sin(math.pi * t)
            pts = polyline(path, (T2 - T).length + (T - G).length)
            if kind == "hang":
                ropes.append(tg.Branch(pts, [rad * (0.8 if p.z > T.z else 1.0) for p in pts], 1))
            else:
                # Two stems twisted round each other, like a rope.
                fr = tg.frames(pts)
                run = 0.0
                for sgn in (1, -1):
                    out, run = [], 0.0
                    for i, p in enumerate(pts):
                        if i:
                            run += (pts[i] - pts[i - 1]).length
                        th = run / 2.6 * math.tau + (0 if sgn > 0 else math.pi)
                        _, n, bn = fr[i]
                        out.append(p + (n * math.cos(th) + bn * math.sin(th)) * rad * 1.1)
                    ropes.append(tg.Branch(out, [rad * 0.75] * len(out), 1))
            tops.append(T2)
        elif kind == "loop":
            # Hangs from two points in the crown and sags in a U to a few metres above the ground.
            A, B = top_at(az), top_at(az + rng.uniform(0.6, 1.0))
            low = rng.uniform(0.8, 3.0)
            bow = rng.uniform(0.6, 1.6)

            def path(s, A=A, B=B, low=low, bow=bow, wob=wob):
                h = A.lerp(B, s)
                r = math.hypot(h.x, h.y)
                g = 1 + bow * math.sin(math.pi * s) / max(r, 0.5)
                zt = A.z + (B.z - A.z) * s
                z = low + (zt - low) * abs(2 * s - 1) ** 1.6
                return Vector((h.x * g, h.y * g, z)) + wob(s) * 0.5
            pts = polyline(path, (A.z - low) * 2.2 + (A - B).length)
            ropes.append(tg.Branch(pts, [rad] * len(pts), 1))
            tops += [A + Vector((0, 0, HOST_H * 0.08)), B + Vector((0, 0, HOST_H * 0.08))]
        else:  # trunk
            # Straight up beside the host's trunk, leaning out a little, into the crown.
            a1 = az + rng.uniform(0.15, 0.35)
            Tz = HOST_H * rng.uniform(0.72, 0.8)

            def path(s, az=az, a1=a1, Tz=Tz, wob=wob):
                a = az + (a1 - az) * s
                r = 1.3 + 1.2 * s * s
                return Vector((math.cos(a) * r, math.sin(a) * r, -0.3 + (Tz + 0.3) * s)) + wob(s) * 0.4
            pts = polyline(path, Tz)
            ropes.append(tg.Branch(pts, [rad * (1.15 - 0.3 * i / len(pts)) for i in range(len(pts))], 1))
            tops.append(pts[-1] + Vector((0, 0, HOST_H * 0.06)))

    # Leafy shoots hanging from the crown base, swaying free (Gouania's "draped foliage").
    shoots = []
    for k in range(P["shoots"]):
        az = rng.uniform(0, math.tau)
        r = rng.uniform(2.5, 5.5)
        z0 = HOST_H * rng.uniform(0.62, 0.72)
        drop = rng.uniform(2.0, 5.0)
        lean = Vector((math.cos(az), math.sin(az), 0)) * rng.uniform(0.2, 0.8)
        pts = [Vector((math.cos(az) * r, math.sin(az) * r, z0)) + lean * (i / 8) ** 2 - Vector((0, 0, drop * i / 8))
               for i in range(9)]
        shoots.append(tg.Branch(pts, [0.008] * len(pts), 2))
    # More leaf clusters through the upper crown, round the stems' tops.
    clusters = list(tops)
    for _ in range(len(tops) + 3):
        az, r = rng.uniform(0, math.tau), rng.uniform(1.5, 5.0)
        clusters.append(Vector((math.cos(az) * r, math.sin(az) * r, HOST_H * rng.uniform(0.75, 0.92))))
    return ropes, shoots, clusters


LIANA_LODS = {0: dict(step=1, sides=5, cards=7, size=1.0, shoot_cards=1.0),
              1: dict(step=3, sides=4, cards=3, size=1.6, shoot_cards=0.5),
              2: dict(step=6, sides=3, cards=2, size=2.2, shoot_cards=0.25)}


def build_liana_lod(skel, lod, mats):
    ropes, shoots, clusters = skel
    cfg = LIANA_LODS[lod]
    md = tg.MeshData()
    rng = random.Random(900 + lod)
    for b in ropes:
        tg.add_tube(md, resample(b, cfg["step"]), cfg["sides"], 0.75, BARK_TILE_M)
    size = P["card_m"] * cfg["size"]
    for c in clusters:
        for _ in range(cfg["cards"]):
            p = c + rand_dir(rng) * 1.4
            out = Vector((p.x, p.y, (p.z - HOST_H * 0.8) * 2)).normalized()
            n = (out + Vector((0, 0, 0.6)) + rand_dir(rng) * 0.6).normalized()
            card(md, rng, p, n, size, rng.uniform(0.7, 0.95), lod)
    for b in shoots:
        if lod < 2:
            tg.add_tube(md, resample(b, 2 * cfg["step"]), 3, 0.75, BARK_TILE_M)
        every = max(1, round(1 / cfg["shoot_cards"]))
        for i in range(1, len(b.pts), every):
            p = b.pts[i]
            out = Vector((p.x, p.y, 0)).normalized()
            n = (out + rand_dir(rng) * 0.7).normalized()
            n.z *= 0.4
            card(md, rng, p + rand_dir(rng) * 0.15, n.normalized(), P["card_m"] * 0.8 * cfg["size"],
                 rng.uniform(0.75, 0.95), lod)
    return tg.mesh_object(md, NAME, lod, mats)


# ---- drape -----------------------------------------------------------------------------------------------
def drape_shape():
    """A lumpy mound: radius and height wobble with the direction round it."""
    rng = random.Random(P["seed"])
    ph = [rng.uniform(0, math.tau) for _ in range(4)]
    H, R = P["H"], P["R"]
    zeq = 0.38 * H                         # where the cap meets the hanging curtain
    # Bulges: the climber heaped over the host's branches, not a smooth dome.
    bumps = [(rng.uniform(0, math.tau), rng.uniform(0.15, 0.6), rng.uniform(0.2, 0.4)) for _ in range(7)]

    def bulge(phi, z):
        b = 0.0
        for bp, bz, amp in bumps:
            dp = (phi - bp + math.pi) % math.tau - math.pi
            b += amp * math.exp(-(dp * dp) / 0.35 - ((z - bz) ** 2) / 0.08)
        return b

    def radius(phi, z=0.4):
        # Longer one way than the other (the host's crown and the shoots spreading along the edge).
        ell = 1 / math.sqrt(math.cos(phi) ** 2 + (math.sin(phi) / 0.7) ** 2)
        return R * ell * (1 + 0.12 * math.sin(3 * phi + ph[0]) + 0.07 * math.sin(5 * phi + ph[1]) + bulge(phi, z))

    def top(phi):
        return H * (1 + 0.08 * math.sin(2 * phi + ph[2]) + 0.06 * math.sin(4 * phi + ph[3]) + 0.5 * bulge(phi, 0.9))

    def at(u, phi):
        """u 0..1 over the cap (top to rim), above 1 down the curtain (1.6 = near the ground). Point, outward normal."""
        Rf, Ht = radius(phi, 1 - min(u, 1) * 0.6), top(phi)
        c, s = math.cos(phi), math.sin(phi)
        if u <= 1:
            q = u * math.pi / 2
            r, z = Rf * math.sin(q), zeq + (Ht - zeq) * math.cos(q) ** 0.6      # a flattish top, not a dome
            n = Vector((c * math.sin(q) / Rf, s * math.sin(q) / Rf, math.cos(q) / (Ht - zeq))).normalized()
            return Vector((c * r, s * r, z)), n
        t = min((u - 1) / 0.6, 1)
        r = Rf * (1 - 0.1 * t)
        return Vector((c * r, s * r, zeq - t * (zeq - 0.04 * H))), Vector((c, s, -0.1)).normalized()
    return at


def drape_skeleton():
    rng = random.Random(P["seed"] + 1)
    at = drape_shape()
    H = P["H"]
    shoots = []
    for k in range(70):
        u = rng.uniform(0, 0.65)
        phi = rng.uniform(0, math.tau)
        u_end = rng.uniform(1.25, 1.68) if rng.random() < 0.8 else rng.uniform(0.7, 1.2)
        pts = []
        dphi = rng.uniform(-0.04, 0.04)
        while u < u_end:
            p, n = at(u, phi)
            pts.append((p + n * rng.uniform(-0.12, 0.1), n))
            u += 0.25 / (P["R"] * 1.2)
            dphi += rng.uniform(-0.015, 0.015)
            phi += dphi
        if len(pts) > 1:
            shoots.append(pts)
    # A few shoots waving free above the mound, so its outline is ragged.
    for k in range(10):
        phi, u = rng.uniform(0, math.tau), rng.uniform(0.1, 0.8)
        p, n = at(u, phi)
        d = (n + Vector((0, 0, 0.8)) + rand_dir(rng) * 0.5).normalized()
        ln = rng.uniform(0.6, 1.4)
        shoots.append([(p + d * ln * i / 5 + Vector((0, 0, -0.12 * (i / 5) ** 2)), d) for i in range(6)])
    # Woody stems from the ground up into the mound (seen at its foot and through gaps).
    stems = []
    for k in range(5):
        a0 = (k + rng.uniform(-0.3, 0.3)) / 5 * math.tau
        r0 = rng.uniform(0.2, 0.9)
        a1, r1, z1 = a0 + rng.uniform(-1, 1), rng.uniform(0.2, 1.4), H * rng.uniform(0.55, 0.85)
        ph = rng.uniform(0, math.tau)
        pts = []
        for i in range(13):
            s = i / 12
            a, r = a0 + (a1 - a0) * s, r0 + (r1 - r0) * s
            w = 0.12 * math.sin(s * 11 + ph)
            pts.append(Vector((math.cos(a) * r + w, math.sin(a) * r - w, -0.1 + (z1 + 0.1) * s)))
        stems.append(tg.Branch(pts, [rng.uniform(0.012, 0.025) * (1 - 0.4 * i / 12) for i in range(13)], 1))
    inner = []
    for _ in range(150):
        p, n = at(rng.uniform(0, 1.55), rng.uniform(0, math.tau))
        f = rng.uniform(0.6, 0.85)
        inner.append((Vector((p.x * f, p.y * f, p.z * (0.8 + 0.15 * f))), n))
    return shoots, stems, inner


DRAPE_LODS = {0: dict(every=1, size=1.0, inner=1, sides=4, hang_tubes=False),
              1: dict(every=3, size=1.8, inner=3, sides=3, hang_tubes=False),
              2: dict(every=7, size=3.0, inner=6, sides=3, hang_tubes=False)}


def build_drape_lod(skel, lod, mats):
    shoots, stems, inner = skel
    cfg = DRAPE_LODS[lod]
    md = tg.MeshData()
    rng = random.Random(700 + lod)
    H = P["H"]
    for b in stems:
        tg.add_tube(md, b if lod == 0 else resample(b, 3), cfg["sides"], 0.6, BARK_TILE_M)
    size = P["card_m"] * cfg["size"]
    for pts in shoots:
        if cfg["hang_tubes"]:
            hang = [p for p, _ in pts if p.z < 0.45 * H]
            if len(hang) > 1:
                tg.add_tube(md, tg.Branch(hang, [0.006] * len(hang), 2), 3, 0.7, BARK_TILE_M)
        for i in range(rng.randrange(cfg["every"]), len(pts), cfg["every"]):
            p, n = pts[i]
            nn = (n + Vector((0, 0, 0.3)) + rand_dir(rng) * 0.5).normalized()
            c = p + n * rng.uniform(-0.05, 0.12)
            c.z = max(c.z, size * 0.3)
            depth = min(1, c.length / max(P["R"], H))
            card(md, rng, c, nn, size, 0.62 + 0.36 * depth, lod)
    for i in range(0, len(inner), cfg["inner"]):
        p, n = inner[i]
        card(md, rng, p, (n + rand_dir(rng) * 0.4).normalized(), size * 1.1, 0.45, lod)
    return tg.mesh_object(md, NAME, lod, mats)


# ---- leaf texture ----------------------------------------------------------------------------------------
def half_width(shape, t):
    """Half-width (share of the widest) at t along a leaf, 0 base to 1 tip."""
    t = np.clip(t, 0, 1)
    if shape == "ovate":       # widest below the middle, pointed
        return np.sin(np.pi * t ** 0.75) ** 0.8
    if shape == "acute":       # ovate with a drawn-out tip (jasmine)
        return np.sin(np.pi * t ** 0.7) ** 0.9 * (1 - 0.35 * t ** 3)
    return np.sin(np.pi * t ** 0.9) ** 0.85   # elliptic


def make_leaf_texture(path, size=1024):
    L, X = P["leaf"], P["extra"]
    rng = np.random.default_rng(P["seed"])
    rgb = np.zeros((size, size, 3), np.float32)
    a = np.zeros((size, size), np.float32)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    top, pale, under = (np.array(L[k], np.float32) for k in ("top", "pale", "under"))
    ppm = size / P["card_m"]

    def box(cx, cy, reach):
        x0, x1 = int(max(0, cx - reach)), int(min(size, cx + reach + 1))
        y0, y1 = int(max(0, cy - reach)), int(min(size, cy + reach + 1))
        return x0, x1, y0, y1

    def leaf(bx, by, dx, dy, length, slant=1.0):
        width = length * L["width"] * slant
        x0, x1, y0, y1 = box(bx, by, length + 4)
        if x1 <= x0 or y1 <= y0:
            return
        X_, Y_ = xx[y0:y1, x0:x1] - bx, yy[y0:y1, x0:x1] - by
        along = (X_ * dx + Y_ * dy) / length
        across = -X_ * dy + Y_ * dx
        half = width * 0.5 * half_width(L["shape"], along)
        inside = (along >= 0) & (along <= 1) & (np.abs(across) <= half)
        if L.get("teeth"):
            inside &= ~((np.abs(across) > half * 0.88) & (np.sin(along * 40) > 0.3))
        r = rng.random()
        col = (under if r < L["under_share"] else pale if r < L["under_share"] + 0.25 else top) * rng.uniform(0.85, 1.15)
        rel = np.abs(across) / np.maximum(half, 1e-3)
        shade = 0.82 + 0.28 * (1 - rel)
        if L.get("gloss"):
            shade = shade * (1 + L["gloss"] * np.exp(-((rel - 0.45) ** 2) / 0.03))
        k = (along * 8 - rel * 1.2) % 1.0
        shade = shade * np.where((np.abs(k - 0.5) < 0.05) & (rel < 0.9), 0.9, 1.0)
        shade = shade * np.where(np.abs(across) < 1.3, 1.2, 1.0)            # midrib
        region = rgb[y0:y1, x0:x1]
        region[inside] = (col[None, None, :] * shade[..., None])[inside]
        a[y0:y1, x0:x1][inside] = 1.0

    def line(x0_, y0_, x1_, y1_, w, col):
        cx, cy = (x0_ + x1_) / 2, (y0_ + y1_) / 2
        x0, x1, y0, y1 = box(cx, cy, math.hypot(x1_ - x0_, y1_ - y0_) / 2 + w + 2)
        if x1 <= x0 or y1 <= y0:
            return
        X_, Y_ = xx[y0:y1, x0:x1], yy[y0:y1, x0:x1]
        vx, vy = x1_ - x0_, y1_ - y0_
        t = np.clip(((X_ - x0_) * vx + (Y_ - y0_) * vy) / max(vx * vx + vy * vy, 1e-6), 0, 1)
        m = (X_ - x0_ - vx * t) ** 2 + (Y_ - y0_ - vy * t) ** 2 <= (w / 2) ** 2
        rgb[y0:y1, x0:x1][m] = col
        a[y0:y1, x0:x1][m] = 1.0

    def disc(cx, cy, r, col):
        x0, x1, y0, y1 = box(cx, cy, r + 1)
        if x1 <= x0 or y1 <= y0:
            return
        m = (xx[y0:y1, x0:x1] - cx) ** 2 + (yy[y0:y1, x0:x1] - cy) ** 2 <= r * r
        rgb[y0:y1, x0:x1][m] = col
        a[y0:y1, x0:x1][m] = 1.0

    twig_col = np.array([0.11, 0.09, 0.06], np.float32)
    lengths = [v * ppm for v in L["length"]]
    n_shoots = 5 if not LIANA else 7
    shoots = []
    for q in range(n_shoots):
        ang = rng.uniform(0, math.tau)
        sx, sy = size * 0.5 + math.cos(ang) * size * 0.36, size * 0.5 + math.sin(ang) * size * 0.36
        ex, ey = size * 0.5 - math.cos(ang) * size * 0.08, size * 0.5 - math.sin(ang) * size * 0.08
        shoots.append((sx + rng.uniform(-30, 30), sy + rng.uniform(-30, 30), ex, ey))

    def extras(where):
        kind = X["kind"]
        for _ in range(int(rng.integers(X["n"][0], X["n"][1] + 1))):
            sx, sy, ex, ey = shoots[int(rng.integers(0, len(shoots)))]
            s_ = rng.uniform(0.3, 1.0)
            cx, cy = sx + (ex - sx) * s_ + rng.uniform(-40, 40), sy + (ey - sy) * s_ + rng.uniform(-40, 40)
            col = np.array(X["col"], np.float32)
            if kind == "spike" and where == "under":
                # Gouania: a long, thin spike of small pale yellow-green flowers.
                ang = rng.uniform(0, math.tau)
                ln = rng.uniform(0.10, 0.18) * ppm
                for k in range(60):
                    t = k / 59
                    px = cx + math.cos(ang) * ln * t + math.sin(t * 3) * 4
                    py = cy + math.sin(ang) * ln * t
                    disc(px + rng.uniform(-3, 3), py + rng.uniform(-3, 3), 0.005 * ppm, col * rng.uniform(0.8, 1.1))
            elif kind == "fruit" and where == "under":
                r0 = 0.024 * ppm
                for k in range(int(rng.integers(1, 4))):
                    fx, fy = cx + rng.uniform(-1, 1) * r0 * 1.5, cy + rng.uniform(-1, 1) * r0 * 1.5
                    disc(fx, fy, r0, col * rng.uniform(0.85, 1.1))
                    disc(fx - r0 * 0.3, fy - r0 * 0.3, r0 * 0.35, col * 1.5)
            elif kind == "plume" and where == "over":
                # Clematis seed heads: many feathery, curling plumes round a small centre; a solid pale core
                # underneath so a head still shows once the card is mipmapped down.
                for h in range(int(rng.integers(2, 5))):
                    hx, hy = cx + rng.uniform(-60, 60), cy + rng.uniform(-60, 60)
                    pl = rng.uniform(0.028, 0.045) * ppm
                    # Silvery to tawny (the seed-head photos), plumes curling at the ends.
                    hc = col * rng.uniform(0.9, 1.05) * np.array([1.0, rng.uniform(0.9, 1.0), rng.uniform(0.75, 1.0)],
                                                                  np.float32)
                    for k in range(int(rng.integers(30, 44))):
                        th = rng.uniform(0, math.tau)
                        curl = rng.uniform(-2.2, 2.2)
                        ln = pl * rng.uniform(0.6, 1.1)
                        px, py = hx + math.cos(th) * 3, hy + math.sin(th) * 3
                        for j in range(7):
                            th2 = th + curl * (j / 7) ** 2
                            nx, ny = px + math.cos(th2) * ln / 7, py + math.sin(th2) * ln / 7
                            line(px, py, nx, ny, 4.2 - 0.45 * j, hc * rng.uniform(0.88, 1.1))
                            px, py = nx, ny
                    disc(hx, hy, 0.0045 * ppm, np.array([0.34, 0.33, 0.18], np.float32))
                if X.get("flowers") and rng.random() < 0.3:     # a late flower: four white sepals
                    fl = 0.018 * ppm
                    for k in range(4):
                        th = k / 4 * math.tau + rng.uniform(-0.2, 0.2)
                        leaf_tip = (cx + math.cos(th) * fl, cy + math.sin(th) * fl)
                        line(cx, cy, *leaf_tip, fl * 0.55, np.array([0.80, 0.80, 0.74], np.float32))
            elif kind == "star" and where == "over":
                # Jasmine: a loose cluster of white star flowers and red buds.
                for f in range(int(rng.integers(4, 9))):
                    fx, fy = cx + rng.uniform(-45, 45), cy + rng.uniform(-45, 45)
                    if rng.random() < 0.35:
                        disc(fx, fy, 0.004 * ppm, np.array(X["bud"], np.float32) * rng.uniform(0.8, 1.2))
                        continue
                    pl = rng.uniform(0.012, 0.017) * ppm
                    n_p = int(rng.integers(6, 9))
                    rot = rng.uniform(0, math.tau)
                    for k in range(n_p):
                        th = rot + k / n_p * math.tau
                        line(fx, fy, fx + math.cos(th) * pl, fy + math.sin(th) * pl, pl * 0.45,
                             col * rng.uniform(0.92, 1.05))
                    disc(fx, fy, pl * 0.2, col * 0.85)

    extras("under")
    for sx, sy, ex, ey in shoots:
        line(sx, sy, ex, ey, 3.0, twig_col)
        dx, dy = ex - sx, ey - sy
        dl = math.hypot(dx, dy)
        dx, dy = dx / dl, dy / dl
        n = int(rng.integers(*L["per"]))
        for k in range(n):
            s_ = (k + 0.5) / n
            px, py = sx + (ex - sx) * s_, sy + (ey - sy) * s_
            sides = (1, -1) if L["layout"] in ("opposite", "pinnate") else ((1,) if k % 2 else (-1,))
            for sg in sides:
                th = math.atan2(dy, dx) + sg * rng.uniform(0.6, 1.1)
                if L["layout"] == "pinnate":
                    # Clematis: a compound leaf, a stalk with 2-3 pairs of toothed leaflets and one at the end.
                    stalk = rng.uniform(0.08, 0.12) * ppm
                    qx, qy = px + math.cos(th) * stalk, py + math.sin(th) * stalk
                    line(px, py, qx, qy, 2.0, twig_col * 1.4)
                    for j in range(int(rng.integers(2, 4))):
                        t = 0.35 + 0.3 * j
                        lx, ly = px + math.cos(th) * stalk * t, py + math.sin(th) * stalk * t
                        for s2 in (1, -1):
                            th2 = th + s2 * rng.uniform(0.9, 1.3)
                            leaf(lx, ly, math.cos(th2), math.sin(th2), rng.uniform(*lengths), rng.uniform(0.8, 1.1))
                    leaf(qx, qy, math.cos(th), math.sin(th), rng.uniform(*lengths) * 1.15)
                else:
                    leaf(px, py, math.cos(th), math.sin(th), rng.uniform(*lengths) * rng.uniform(0.75, 1.0),
                         slant=rng.uniform(0.7, 1.1))
        leaf(ex, ey, dx, dy, rng.uniform(*lengths))           # the terminal leaf
    extras("over")
    return tg.save_leaf_image(rgb, a, path)


def main():
    tg.reset_scene()
    leaf_img, leaf_mean = make_leaf_texture(os.path.join(tg.TEXTURES, f"{NAME}_leaves.png"))
    bk = P["bark"]
    bark_diff, bark_nrm = tg.pale_bark("japanese_zelkova_bark_diff_1k.jpg", "japanese_zelkova_bark_nor_gl_1k.jpg", NAME,
                                       grey=bk["grey"], contrast=bk["contrast"], relief=bk["relief"],
                                       patches=bk["patches"], tint=bk["tint"], seed=P["seed"])
    mats = tg.make_materials(bark_diff, bark_nrm, leaf_img)
    if LIANA:
        skel = liana_skeleton()
        objs = [build_liana_lod(skel, lod, list(mats)) for lod in (0, 1, 2)]
        tg.run(NAME, P["title"], objs, mats, leaf_mean, SHADES,
               turntable_view=(36, 9, 11), leaves_view=(20, 9, 13, 15), height_ref=HOST_H, impostor_cell=64)
    else:
        skel = drape_skeleton()
        objs = [build_drape_lod(skel, lod, list(mats)) for lod in (0, 1, 2)]
        H = P["H"]
        tg.run(NAME, P["title"], objs, mats, leaf_mean, SHADES,
               turntable_view=(H * 3.2, H * 0.3, H * 0.5), leaves_view=(30, H * 0.7, H * 0.6, H * 0.6))


main()
