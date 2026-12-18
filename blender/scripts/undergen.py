"""Shared generator for the forest undergrowth (realism plan I1): small plants built like the trees (treegen.py),
so the app loads them the same way (LOD0-2, impostor atlas, .json).

The difference from the trees: leaves are not cards with a picture of many leaves on them. Each leaf (or fern
pinna, or frond section) is a bent strip shaped like the leaf itself, mapped onto an "unrolled" leaf texture, so
almost none of what is drawn is transparent (see realism plan Q: see-through card area was most of the forest's
cost). A species script holds only its habit (stems, where the leaves go) and calls these helpers.
"""
import math
import os

import numpy as np
from mathutils import Vector

import treegen as tg


# ---- leaf strips ---------------------------------------------------------------------------------------
def width_profile(kind, t):
    """Half-width of a leaf at t (0 base, 1 tip), as a share of its widest point."""
    if kind == "ovate":        # elliptic, widest a little below the middle, short point
        return max(0.0, math.sin(math.pi * min(t, 0.999) ** 0.85)) ** 0.8
    if kind == "heart":        # cordate: widest near the base, long point
        return max(0.0, (1 - t) ** 0.9 * min(1.0, (t + 0.12) * 3.2))
    if kind == "strap":        # long strap, parallel sides, narrowing at base and tip
        return min(1.0, t * 6 + 0.25) * min(1.0, (1 - t) * 4.5)
    if kind == "lance":        # narrow lance, long tip
        return max(0.0, math.sin(math.pi * min(t, 0.999) ** 0.7)) ** 1.1
    if kind == "pinna":        # fern pinna: parallel-sided, tapering tip
        return min(1.0, t * 8 + 0.3) * min(1.0, (1 - t) * 3.0)
    return 1.0


def add_leaf(md, base, direction, up, length, width, kind, shade, segments=3, droop=0.3, curl=0.0):
    """A leaf as a bent strip from `base` along `direction`, its face towards `up`, `width` at the widest.
    droop: how far the tip bends down (share of length); curl: halves folded up along the midrib (0 flat).
    The texture is the unrolled leaf: u across (0..1), v from base (0) to tip (1)."""
    d = direction.normalized()
    side = d.cross(up)
    if side.length < 1e-4:
        side = d.orthogonal()
    side.normalize()
    n = side.cross(d).normalized()
    rows = []
    for i in range(segments + 1):
        t = i / segments
        # Bend: the midrib curves down towards the tip.
        p = base + d * (length * t) - Vector((0, 0, 1)) * (length * droop * t * t)
        half = 0.5 * width * width_profile(kind, t)
        lift = n * (half * curl)
        rows.append([p - side * half + lift, p, p + side * half + lift])
    first = len(md.v)
    for r in rows:
        md.v.extend(r)
    for i in range(segments):
        a, b = first + i * 3, first + (i + 1) * 3
        t0, t1 = i / segments, (i + 1) / segments
        sh0 = shade * (0.85 + 0.15 * t0)
        sh1 = shade * (0.85 + 0.15 * t1)
        md.add_face([a, a + 1, b + 1, b], [(0, t0), (0.5, t0), (0.5, t1), (0, t1)], [sh0, sh0, sh1, sh1], 1.0, 1)
        md.add_face([a + 1, a + 2, b + 2, b + 1], [(0.5, t0), (1, t0), (1, t1), (0.5, t1)], [sh0, sh0, sh1, sh1], 1.0, 1)
    return rows[-1][1]


def add_stem(md, pts, radii, sides, shade, tile_m, level=1):
    """A stem (bark material) along pts."""
    b = tg.Branch([Vector(p) for p in pts], list(radii), level)
    tg.add_tube(md, b, sides, shade, tile_m)


def curve(start, direction, length, n, bend=Vector((0, 0, 0)), jitter=0.0, rng=None):
    """Points along a gently curving line: `bend` is added to the direction as it goes (gravity, lean)."""
    pts = [Vector(start)]
    d = direction.normalized()
    step = length / n
    for i in range(n):
        d = (d + bend * (1.0 / n) + (Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))) * jitter
                                     if rng else Vector())).normalized()
        pts.append(pts[-1] + d * step)
    return pts


# ---- textures ------------------------------------------------------------------------------------------
def unrolled_leaf_texture(path, kind, base_col, tip_col, vein_col, size=(256, 512), veins="pinnate", seed=1,
                          gloss=0.0, margin="entire", leaflets=0):
    """An unrolled leaf: u across, v base (bottom row of the leaf = v 0) to tip. The strip in the mesh already has
    the leaf's outline, so the picture fills the width; only the very edge is cut (toothed margins, pinnules)."""
    rng = np.random.default_rng(seed)
    w, h = size
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    v = 1 - yy / (h - 1)                    # image row 0 is the tip (top), v = 1
    u = xx / (w - 1)
    across = np.abs(u - 0.5) * 2            # 0 on the midrib, 1 at the edge
    base_col, tip_col, vein_col = (np.array(c, np.float32) for c in (base_col, tip_col, vein_col))
    rgb = base_col[None, None, :] * (1 - v[..., None]) + tip_col[None, None, :] * v[..., None]
    # Soft mottling, so leaves are not flat colour.
    blot = np.zeros((h, w), np.float32)
    for _ in range(24):
        cx, cy, r = rng.uniform(0, w), rng.uniform(0, h), rng.uniform(10, 50)
        blot += np.exp(-((xx - cx) ** 2 + (yy - cy) ** 2) / (2 * r * r)) * rng.uniform(-1, 1)
    rgb *= (1 + 0.08 * np.tanh(blot))[..., None]
    # Midrib and veins.
    mid = across < 0.035
    if veins == "pinnate":                   # side veins running out and forward
        k = (v * 11 - across * 1.3) % 1.0
        side_v = (np.abs(k - 0.5) < 0.045) & (across < 0.92)
    elif veins == "palmate":                 # Piper: a few veins from the base curving to the tip
        side_v = np.zeros_like(mid)
        for off in (0.35, 0.65):
            side_v |= np.abs(across - off * (1 - v) ** 0.6) < 0.02
        k = (v * 9 - across) % 1.0
        side_v |= (np.abs(k - 0.5) < 0.03) & (across < 0.9)
    elif veins == "parallel":                # Dracaena, ginger: fine lengthwise lines
        side_v = (np.abs((across * 14) % 1.0 - 0.5) < 0.08)
        mid = across < 0.05
    else:
        side_v = np.zeros_like(mid)
    rgb[side_v] = rgb[side_v] * 0.6 + vein_col * 0.4
    rgb[mid] = rgb[mid] * 0.3 + vein_col * 0.7
    # Gloss: a lighter band along each half (catching the sky), as on glossy leaves.
    if gloss > 0:
        rgb *= (1 + gloss * np.exp(-((across - 0.45) ** 2) / 0.02))[..., None]
    # Darker toward the edge (the leaf curves away), lighter in the middle.
    rgb *= (1.08 - 0.16 * across ** 2)[..., None]
    a = np.ones((h, w), np.float32)
    if margin == "toothed":
        teeth = 0.93 + 0.07 * np.abs(np.sin(v * math.pi * 40))
        a[across > teeth] = 0
    elif margin == "pinnules":               # fern pinna with separate pinnules (leaflets) along the rachis
        k = (v * leaflets) % 1.0
        gap = (np.abs(k - 0.02) < 0.06) & (across > 0.12)
        lobe = across > 0.95 - 0.35 * (np.abs(k - 0.5) * 2) ** 2
        a[gap | lobe] = 0
    return tg.save_leaf_image(rgb, a, path)


def green_stem_texture(name, col=(0.06, 0.12, 0.03), node_every=0.0, seed=2):
    """A plain green 'bark' for soft stems (Piper, ginger, fern stipes), with faint streaks. Returns (diff, nrm)."""
    rng = np.random.default_rng(seed)
    w, h = 256, 256
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    streak = np.sin(xx / w * math.tau * 9 + rng.uniform(0, 6)) * 0.04 + rng.normal(0, 0.02, (h, w))
    rgb = np.clip(np.array(col, np.float32)[None, None, :] * (1 + streak)[..., None], 0, 1)
    if node_every > 0:                       # darker rings (Piper's jointed nodes)
        ring = np.abs(((yy / h) % node_every) / node_every - 0.5) > 0.47
        rgb[ring] *= 0.6
    diff = os.path.join(tg.TEXTURES, f"{name}_bark_diff.png")
    tg.save_rgb(rgb, w, h, diff, srgb=True)
    nrm = os.path.join(tg.TEXTURES, f"{name}_bark_nor.png")
    tg.save_rgb(np.dstack([np.full((h, w), 0.5), np.full((h, w), 0.5), np.ones((h, w))]).astype(np.float32), w, h, nrm,
                srgb=False)
    return diff, nrm
