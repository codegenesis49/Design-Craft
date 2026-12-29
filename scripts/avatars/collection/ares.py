"""Ares, god of war: a dark bronze helmet with the face lost in shadow, eyes
like embers, a tall crest, armour, a torn crimson cape and a spear of fire."""
import bpy
import numpy as np
from mathutils import Vector

from figure import ALONG, BACK, FORE, SIDE, THUMB, Figure, side
from parts import (
    X, Y, Z, bake_down, band, blend, both, box, colour, copy, curve, fix_normals, fold, from_blender, grid_faces, hand, inside, join, limb, loft, mesh, named, normals, on, place,
    points, push, raised, ribbon, rings, seam, soften, step, strokes, tint, tinted, to_blender, torso, tree, unit, weld,
)

F = Figure(
    'ares', hips=0.950, spine=1.050, chest=1.195, neck=1.420, head=1.490, shoulder=(0.232, 1.350, -0.008), arm=(0.272, 0.245), hand=1.66,
    hip=(0.106, 0.905, 0), knee=(0.146, 0.505, 0.018), ankle=(0.176, 0.128, -0.012), ball=0.118,
)
SHOE = {'long': 1.10, 'wide': 1.12, 'sole': 0.046}

STEEL, DARK, EDGE = '#3d3547', '#241f2c', '#5a5068'  # blackened bronze
GOLD, PALE, OLD = '#d9973a', '#ffd98a', '#8a5420'
RED, WINE, BRIGHT = '#b5121f', '#5c0a18', '#d41e28'
SKIN, ASH = '#4a3f4c', '#2c2530'
EMBER, HOT = '#ff6a14', '#ffd060'
LEATHER = '#2d2430'


def painted(o, c):
    return tint(o, np.broadcast_to(colour(c), (len(o.data.vertices), 3)).copy())


def gilded(n, c=GOLD):
    """Gold that is pale where it faces up and brown where it faces down."""
    k = np.broadcast_to(colour(c), n.shape).copy()
    k = blend(k, PALE, step(n[:, 1], 0.15, 0.85) * 0.65)
    return blend(k, OLD, step(-n[:, 1], 0.1, 0.8) * 0.7)


def steel(p, n, c=STEEL):
    k = np.broadcast_to(colour(c), p.shape).copy()
    k = blend(k, EDGE, step(n[:, 1], 0.1, 0.9) * 0.6)
    return blend(k, DARK, step(-n[:, 1], 0.0, 0.8) * 0.7)


# ------------------------------------------------------------------ Helmet
MID, BROW = 1.690, 1.735  # the middle of the head, and its brow


def face():
    """Little more than a shadow: a brow, a nose and cheekbones."""
    rows = [(1.36, 0.076, 0.072, -0.022, 2.3), (1.45, 0.070, 0.070, -0.016, 2.3), (1.50, 0.082, 0.094, 0.016, 2.5), (1.545, 0.104, 0.120, 0.022, 2.7), (1.61, 0.122, 0.134, 0.014, 2.8), (1.69, 0.130, 0.142, 0.006, 2.8), (1.76, 0.130, 0.142, 0.000, 2.6), (1.82, 0.110, 0.120, -0.004, 2.3), (1.855, 0.050, 0.056, -0.006, 2.0)]
    o = weld([loft('head', [((0, y, f), X, Z, w, d, n) for y, w, d, f, n in curve(rows, 60)], 72)], 'head', 0.0044, 4)
    p = points(o)
    p[:, 2] += 0.020 * step(p[:, 1], 1.50, 1.56)
    front = step(p[:, 2], 0.05, 0.11)
    b = lambda c, r: np.exp(-(((np.abs(p[:, 0]) - c[0]) / r[0]) ** 2) - ((p[:, 1] - c[1]) / r[1]) ** 2) * front
    p[:, 2] += 0.028 * b((0, 1.645), (0.020, 0.030)) + 0.016 * b((0, 1.680), (0.014, 0.030)) - 0.016 * b((0.056, 1.692), (0.036, 0.020)) + 0.016 * b((0.050, 1.735), (0.048, 0.012)) + 0.010 * b((0.075, 1.648), (0.030, 0.022)) + 0.012 * b((0, 1.545), (0.034, 0.020))
    place(o, p)
    n = normals(o)
    c = np.broadcast_to(colour('#17111a'), p.shape).copy()
    # The light of the eyes catches the cheeks and the nose.
    near = np.exp(-((np.abs(p[:, 0]) - 0.058) / 0.040) ** 2 - ((p[:, 1] - 1.690) / 0.030) ** 2) * front
    tint(o, blend(c, '#7a2410', near * 0.75))
    return o


def eyes(head):
    s = tree(head)
    out = []
    for sd, k in ((1, 'l'), (-1, 'r')):
        n, m = 30, 9
        u = np.linspace(-1, 1, n)
        top = 0.0070 * (1 - np.abs(u) ** 2.2) * (1 - 0.35 * u) + 0.0190 * u + 0.002
        low = -0.0215 * (1 - np.abs(u) ** 1.7) * (1 + 0.30 * u) + 0.0190 * u + 0.002
        grid, core = [], []
        for t in np.linspace(0, 1, m):
            grid.append(np.stack([sd * (0.058 + u * 0.043), 1.692 + low * (1 - t) + top * t, np.full(n, 0.4)], 1))
            core.append(np.sin(np.pi * t) ** 0.7 * np.clip(1 - np.abs(u + 0.15) ** 1.8, 0, 1))
        pts = []
        for q in to_blender(np.array(grid).reshape(-1, 3)):
            hit, *_ = s.ray_cast(Vector(q), Vector((0, 1, 0)))
            pts.append(from_blender(hit)[0])
        pts, core = np.array(pts), np.array(core).ravel()
        pts[:, 2] += 0.002 + 0.006 * core
        o = mesh('eye', pts, grid_faces(m, n, False))
        fix_normals(o)
        if normals(o)[:, 2].mean() < 0:
            o.data.flip_normals()
        c = blend(np.broadcast_to(colour('#ff3208'), pts.shape), '#ff9a20', step(core, 0.10, 0.50))
        tint(o, blend(c, '#fff3c0', step(core, 0.45, 0.95)))
        o.name = f'feature.eye.{k}'
        out.append(o)
    return out


# The opening on the left side: an angry eye, a guard over the nose, a slit.
GAP = [(0.0155, 1.708), (0.050, 1.717), (0.092, 1.738), (0.116, 1.738), (0.112, 1.708), (0.088, 1.676), (0.054, 1.656), (0.036, 1.636), (0.030, 1.580), (0.036, 1.520), (0.050, 1.460), (0.060, 1.400), (-0.004, 1.400), (-0.004, 1.592), (0.012, 1.616)]


def low_edge(a):
    """How far down the helmet comes, by the way round from the front."""
    a = np.abs(a)
    return 1.462 + 0.050 * np.exp(-(((a - 1.62) / 0.34) ** 2)) + 0.022 * step(a, 0.55, 1.2) - 0.030 * step(a, 2.1, 2.8) + 0.018 * np.exp(-((a / 0.16) ** 2))


def shell(grow, rows=90, k=160, drop=0.0):
    a = np.linspace(-np.pi, np.pi, k, endpoint=False)
    s, c = np.sin(a), np.cos(a)
    v = []
    base = 1.722
    for t in np.linspace(0, 1, rows):
        if t < 0.5:
            g = t / 0.5 * np.pi / 2
            y, r = np.full(k, base + (0.196 + grow) * np.cos(g)), np.sin(g) ** 0.86
            wall = 0.0
        else:
            wall = (t - 0.5) / 0.5
            y, r = base + (low_edge(a) - drop - base) * wall, 1.0
        d = np.clip((base - y) / 0.25, 0, 1.2)
        fr, bk = np.clip(c, 0, 1), np.clip(-c, 0, 1)
        w = 0.166 + grow - 0.026 * step(d, 0.15, 1.0) * fr**0.5 - 0.022 * d * (1 - fr) * (1 - bk) + 0.012 * step(d, 0.75, 1.1) * bk
        zf = 0.196 + grow + 0.012 * step(d, 0.2, 0.7) - 0.004 * d
        zb = 0.196 + grow - 0.050 * step(d, 0.10, 0.62) + 0.070 * step(d, 0.62, 1.05)
        # A keel down the front keeps the face from looking flat.
        q = (np.abs(s) ** 2.35 + np.abs(c) ** 2.35) ** (-1 / 2.35)
        x = w * r * q * s
        z = np.where(c > 0, zf, zb) * r * q * c
        z = z + 0.016 * np.exp(-((x / 0.030) ** 2)) * (c > 0) * step(t, 0.30, 0.5)
        v.append(np.stack([x, y, z - 0.002], 1))
    v = np.array(v)
    f = grid_faces(rows, k) + [tuple(range(k))[::-1], tuple(range((rows - 1) * k, rows * k))]
    o = mesh('shell', v.reshape(-1, 3), f)
    fix_normals(o)
    return o


def cut(o, hole):
    b = o.modifiers.new('b', 'BOOLEAN')
    b.object, b.operation, b.solver = hole, 'DIFFERENCE', 'EXACT'
    bake_down(o)
    bpy.data.objects.remove(hole)


def helmet():
    o = weld([shell(0.0)], 'helmet', 0.0040, 3)
    cut(o, weld([shell(-0.016, drop=0.12)], 'hole', 0.0040, 2))
    for s in (1, -1):
        q = np.array(GAP) * [s, 1]
        k = len(q)
        v = np.r_[np.c_[q, np.full(k, 0.04)], np.c_[q, np.full(k, 0.40)]]
        h = mesh('gap', v, [tuple(range(k)), tuple(range(k, 2 * k))[::-1], *[(i, (i + 1) % k, (i + 1) % k + k, i + k) for i in range(k)]])
        fix_normals(h)
        cut(o, h)
    o.data.materials.clear()
    o = weld([o], 'helmet', 0.0030, 3)
    lines = []
    for s in (1, -1):
        # Brows of metal that sweep over the eyes and back round the skull.
        lines.append({'at': [[0.012 * s, 1.722, 0.26], [0.050 * s, 1.738, 0.24], [0.105 * s, 1.768, 0.18], [0.155 * s, 1.782, 0.08], [0.175 * s, 1.768, -0.04]], 'w': 0.0100, 'h': 0.0125, 'kind': 'ridge', 'taper': 0.45})
        lines.append({'at': [[0.030 * s, 1.757, 0.26], [0.085 * s, 1.790, 0.20], [0.135 * s, 1.812, 0.11], [0.160 * s, 1.806, 0.0]], 'w': 0.0065, 'h': 0.0060, 'kind': 'ridge', 'taper': 0.6})
        # The line of the cheek guard.
        lines.append({'at': [[0.120 * s, 1.700, 0.13], [0.150 * s, 1.640, 0.10], [0.150 * s, 1.580, 0.085], [0.140 * s, 1.520, 0.075]], 'w': 0.0055, 'h': 0.0050, 'kind': 'cut', 'taper': 0.3})
    lines.append({'at': [[0, 1.720, -0.24], [0, 1.60, -0.22], [0, 1.50, -0.25]], 'w': 0.009, 'h': 0.007, 'kind': 'ridge', 'taper': 0.4})
    strokes(o, lines)
    p, n = points(o), normals(o)
    x, y, z = p.T
    a = np.arctan2(x, z)
    out = step((n * unit(p - [0, 1.68, 0])).sum(1), -0.05, 0.25)
    c = steel(p, n)
    lift = np.zeros(len(p))
    front = step(z, 0.06, 0.09)
    d = -np.maximum(inside(GAP, x, y), inside(np.array(GAP) * [-1, 1], x, y))
    rim = raised(np.where(front > 0.5, 0.0125 - d, -1), 0.002) * out
    hem = raised(low_edge(a) + 0.0165 - y, 0.002) * out
    gold = np.maximum(rim, hem)
    brow = np.zeros(len(p))
    from scipy.spatial import cKDTree

    for q in (lines[0], lines[1], lines[3], lines[4]):
        l, _ = on(tree(o), curve(q['at'], 80))
        dd = cKDTree(l).query(p)[0]
        brow = np.maximum(brow, raised(q['w'] * 0.95 - dd, 0.002) * out)
    gold = np.maximum(gold, brow)
    # A tongue of flame worked into each side.
    flame = [(0.062, 1.640), (0.020, 1.624), (-0.040, 1.628), (-0.090, 1.656), (-0.132, 1.712), (-0.088, 1.690), (-0.112, 1.752), (-0.058, 1.708), (-0.060, 1.762), (-0.018, 1.704), (0.002, 1.738), (0.022, 1.688), (0.044, 1.700)]
    e = np.where(np.abs(n[:, 0]) > 0.4, inside(flame, z, y), -1)
    fl = raised(e, 0.002) * out
    heart = raised(e - 0.0075, 0.002) * out
    c = blend(c, OLD, fl)
    c = blend(c, gilded(n), np.maximum(gold, fl * (1 - heart)))
    lift = 0.0034 * gold + 0.0026 * (fl - heart)
    c = blend(c, '#0f0b12', 1 - out)
    push(o, lift)
    tint(o, c)
    return o


# A line over the top of the helmet, from the brow to the nape.
def over(t):
    a = np.radians(58 - 200 * np.asarray(t, float))  # from the front, up and over
    return np.stack([0 * a, 1.722 + 0.200 * np.sin(np.clip(a, -0.55, np.pi)), 0.200 * np.cos(a)], -1)


def crest():
    g = np.linspace(0, 1, 60)
    a = np.radians(60 - 0 + g * 118)
    base = np.stack([0 * a, 1.722 + 0.196 * np.sin(a), 0.196 * np.cos(a) - 0.002], 1)
    out = np.stack([0 * a, np.sin(a), np.cos(a)], 1)
    rail = loft('rail', [(p + n * 0.004, X, n, 0.017 - 0.004 * abs(2 * t - 1) ** 3, 0.020, 3.4) for p, n, t in zip(base, out, g)], 24)
    rail = weld([rail], 'rail', 0.0026, 2)
    n = normals(rail)
    q = points(rail)
    ang = np.arctan2(q[:, 1] - 1.722, q[:, 2])
    push(rail, -0.0022 * step(np.abs(np.sin(ang * 26)), 0.80, 0.98))
    tint(rail, gilded(n))
    # The plume stands up from the rail and streams away behind.
    top = np.linspace(0, 1, 90)
    way = curve(np.r_[
        [[0, *(np.array([1.722, -0.002]) + 0.212 * np.array([np.sin(a_), np.cos(a_)])), h] for a_, h in zip(np.radians([54, 72, 92, 114, 136, 158, 178]), [0.082, 0.118, 0.142, 0.150, 0.146, 0.132, 0.112])],
        [[0, 1.640, -0.246, 0.098], [0, 1.545, -0.284, 0.086], [0, 1.450, -0.312, 0.074], [0, 1.350, -0.330, 0.056], [0, 1.265, -0.340, 0.022]],
    ], 150)
    p, h = way[:, :3], way[:, 3]
    d = unit(np.gradient(p, axis=0))
    nn = unit(np.cross(X, d)) * -1
    if nn[40][1] < 0:
        nn = -nn
    k, rows = 72, []
    t = np.arange(k) / k * 2 * np.pi
    s, c = np.sin(t), np.cos(t)
    rn = np.random.default_rng(4)
    wob = np.interp(np.arange(150), np.arange(0, 150, 5), rn.uniform(-1, 1, 30))
    v = []
    for i in range(150):
        up = (c + 1) / 2  # 0 at the root, 1 at the tip
        wide = (0.019 + 0.021 * np.sin(np.pi * np.clip(up, 0, 1)) ** 0.7 + 0.012 * up) * (0.55 + 0.45 * np.minimum(1, h[i] / 0.10)) * np.minimum(1, (i + 3) / 12) ** 0.5
        hh = h[i] * (1 + 0.07 * wob[i])
        lean = up**1.6 * 0.030  # hairs lean back
        v.append(p[i] + nn[i] * (up * hh)[:, None] + d[i] * lean[:, None] + X * (np.sign(s) * np.abs(s) ** 0.8 * wide)[:, None])
    o = mesh('plume', np.concatenate(v), grid_faces(150, k) + [tuple(range(k))[::-1], tuple(range(149 * k, 150 * k))])
    fix_normals(o)
    o = weld([o], 'plume', 0.0034, 2)
    q, n = points(o), normals(o)
    from scipy.spatial import cKDTree

    _, i = cKDTree(p).query(q)
    # Follow each hair back to its root, so the strands fan out.
    r = np.einsum('ij,ij->i', q - p[i], nn[i]) / np.maximum(h[i], 0.02)
    s_ = i / 149 * 34 + np.sum((q - p[i]) * d[i], 1) * 28 - r**1.6 * 0.9
    s_ = s_ + 0.55 * np.sin(s_ * 0.83 + 1) + 0.35 * np.sin(s_ * 1.71)  # no two locks alike
    side_ = np.sign(q[:, 0]) * 0.8
    clump = 0.9 * np.sin(s_ * 2 * np.pi + side_) + 0.7 * np.sin(s_ * 2 * np.pi * 2.3 + 1.1 - side_) + 0.35 * np.sin(q[:, 0] * 260)
    # Along the tail they hang down it instead of standing up.
    ring_ = np.arctan2(q[:, 0], np.sum((q - p[i]) * nn[i], 1) - h[i] * 0.45)
    hang = np.sin(ring_ * 7 + 1.2 * np.sin(i * 0.10)) + 0.6 * np.sin(ring_ * 13 + 1.0 + 0.9 * np.sin(i * 0.16 + 1))
    tail = step(i, 72, 108)
    clump = clump * (1 - tail) + hang * tail
    # At the front they fan out from the rail like a brush.
    brow = step(-i, -11, -2)
    fan = np.sin(q[:, 0] * 330 / (0.5 + 0.6 * r) + 0.6) + 0.7 * np.sin(q[:, 0] * 610 / (0.5 + 0.6 * r) + 2)
    clump = clump * (1 - brow) + fan * brow
    push(o, (0.0026 + 0.0012 * tail + 0.0010 * brow) * clump * step(r, 0.02, 0.35) - 0.0010)
    tuft = 0.6 * np.sin(s_ * 2 * np.pi) + 0.4 * np.sin(s_ * np.pi * 0.9 + 2)
    place(o, points(o) + (nn[i] * 0.8 + d[i] * 0.6) * (0.011 * tuft * (1 - 0.75 * tail) * step(r, 0.55, 1.0))[:, None])
    place(o, points(o) - d[i] * ((0.012 + 0.006 * fan) * brow * step(r, 0.25, 0.9))[:, None])
    c = blend(np.broadcast_to(colour(WINE), q.shape), RED, step(r, 0.05, 0.55))
    c = blend(c, BRIGHT, step(r, 0.55, 1.0) * 0.75)
    c = blend(c, WINE, step(-clump, 0.3, 1.4) * 0.55)
    tint(o, c)
    return [rail, o]


# -------------------------------------------------------------------- Body
BODY = [
    (0.93, 0.160, 0.116, 0.000, 2.7), (1.00, 0.154, 0.112, 0.002, 2.7), (1.08, 0.166, 0.120, 0.008, 2.6), (1.17, 0.198, 0.138, 0.014, 2.6), (1.27, 0.228, 0.150, 0.014, 2.6),
    (1.345, 0.216, 0.132, 0.002, 2.6), (1.400, 0.140, 0.100, -0.012, 2.4), (1.445, 0.086, 0.082, -0.014, 2.2),
]


def cracks(o, c, k=1.0, where=None):
    """Embers that show through where the skin has split."""
    p = points(o)
    from scipy.spatial import cKDTree

    rn = np.random.default_rng(9)
    lo, hi = p.min(0) - 0.05, p.max(0) + 0.05
    seeds = rn.uniform(lo, hi, (int(np.prod((hi - lo) / 0.052)), 3))
    q = p + 0.010 * np.stack([np.sin(p @ [60, 35, 20]), np.sin(p @ [25, 70, -30]), np.sin(p @ [-40, 20, 65])], 1)
    d, _ = cKDTree(seeds).query(q, k=2)
    gap = d[:, 1] - d[:, 0]
    some = step(np.sin(p @ [17, 11, 5] + 1) + np.sin(p @ [-9, 14, 19]), 0.15, 0.75) * k
    if where is not None:
        some = some * where
    line = step(-gap, -0.0036, -0.0006) * some
    halo = step(-gap, -0.016, 0) * some
    c = blend(c, '#7c2a14', halo * 0.55)
    c = blend(c, EMBER, line)
    push(o, -0.0022 * line)
    return blend(c, HOT, step(-gap, -0.0012, 0) * some * 0.8)


def flesh(p, n):
    c = blend(np.broadcast_to(colour(SKIN), p.shape), '#6b5a66', step(n[:, 1], 0.2, 0.9) * 0.5)
    return blend(c, ASH, step(-n[:, 1], 0.0, 0.8) * 0.6)


def arms():
    """Bare, strong arms, from the shoulder to the bracer."""
    parts = []
    for s in (1, -1):
        a, b, c = (side(q, s) for q in (F.SHOULDER, F.ELBOW, F.WRIST))
        d, e = b - a, c - b
        front = side(np.array([0.72, 0.69, 0.0]), s)
        rows = [(0.13 * s, 1.330, a[2], 0.066, 0.076, 2.3), (*a, 0.078, 0.086, 2.2), (*(a + d * 0.22), 0.080, 0.084, 2.2), (*(a + d * 0.42), 0.066, 0.071, 2.2), (*(a + d * 0.62), 0.069, 0.074, 2.2), (*(a + d * 0.85), 0.057, 0.059, 2.2), (*b, 0.055, 0.056, 2.2), (*(b + e * 0.22), 0.065, 0.063, 2.2), (*(b + e * 0.5), 0.060, 0.058, 2.2), (*(b + e * 0.85), 0.044, 0.044, 2.2)]
        parts.append(limb('arm', rows, front, 60, 44, 0.01))
        # The biceps in front and the triceps behind.
        for t0, t1, off, r in ((0.30, 0.86, 0.022, 0.050), (0.24, 0.80, -0.024, 0.050)):
            g = np.linspace(t0, t1, 7)
            parts.append(limb('m', [(*(a + d * t + Z * off * np.sin(np.pi * (t - t0) / (t1 - t0))), r * np.sin(np.pi * (0.12 + 0.76 * (t - t0) / (t1 - t0))), r * np.sin(np.pi * (0.12 + 0.76 * (t - t0) / (t1 - t0))), 2.1) for t in g], Z, 20, 30, 0.012))
    o = weld(parts, 'flesh', 0.0042, 5)
    lines = []
    for s in (1, -1):
        a, b, c = (side(q, s) for q in (F.SHOULDER, F.ELBOW, F.WRIST))
        out = side(unit([0.72, 0.69, 0.0]), s)
        at = lambda t, u, w: a + (b - a) * t + (out * u + Z * w) * 0.09
        lines += [
            {'at': [at(0.34, 1, 0.15), at(0.50, 1, -0.05), at(0.72, 1, 0.05), at(0.92, 1, 0.12)], 'w': 0.010, 'h': 0.0065, 'kind': 'cut'},
            {'at': [at(0.30, 0.2, 1), at(0.38, 0.8, 0.7), at(0.45, 1, 0.05), at(0.38, 0.8, -0.7), at(0.28, 0.2, -1)], 'w': 0.010, 'h': 0.0070, 'kind': 'cut'},
            {'at': [at(0.36, -1, 0.1), at(0.6, -1, 0.1), at(0.9, -1, 0.0)], 'w': 0.009, 'h': 0.0045, 'kind': 'cut'},
            {'at': [b + (c - b) * t + (out * u + Z * w) * 0.08 for t, u, w in ((0.05, 1, 0.4), (0.25, 1, 0.1), (0.5, 1, 0.0))], 'w': 0.008, 'h': 0.0045, 'kind': 'cut'},
        ]
    strokes(o, lines)
    p, n = points(o), normals(o)
    return tint(o, cracks(o, flesh(p, n), 1.0))


def legs():
    """Dark breeches to the middle of the thigh, then bare knees."""
    hips = loft('hips', [((0, y, 0.0), X, Z, w, d, n) for y, w, d, n in curve([(0.850, 0.120, 0.104, 2.4), (0.885, 0.176, 0.126, 2.6), (0.945, 0.176, 0.126, 2.7), (1.010, 0.158, 0.114, 2.7)], 16)])
    parts = [hips]
    for s in (1, -1):
        h, k, a = (side(q, s) for q in (F.HIP, F.KNEE, F.ANKLE))
        rows = [(*(h + [-0.010 * s, 0.05, 0]), 0.092, 0.108, 2.5), (*(h + (k - h) * 0.14), 0.102, 0.116, 2.5), (*(h + (k - h) * 0.42), 0.098, 0.108, 2.4), (*(h + (k - h) * 0.75), 0.079, 0.086, 2.3), (*k, 0.066, 0.072, 2.3), (*(k + (a - k) * 0.28), 0.070, 0.082, 2.3), (*(k + (a - k) * 0.6), 0.058, 0.064, 2.3), (*(k + (a - k) * 0.95), 0.044, 0.050, 2.3)]
        parts.append(limb('leg', rows, rows=60, ends=0.008))
        parts.append(limb('calf', [(*(k + (a - k) * t + [0, 0, -0.022]), r, r, 2.1) for t, r in ((0.10, 0.030), (0.28, 0.056), (0.5, 0.046), (0.75, 0.024))], Z, 20, 30, 0.012))
    o = weld(parts, 'legs', 0.0046, 7)
    lines = []
    for s in (1, -1):
        h, k, a = (side(q, s) for q in (F.HIP, F.KNEE, F.ANKLE))
        at = lambda t, x, z: h + (k - h) * t + np.array([x * s, 0, z]) * 0.12
        lines += [
            {'at': [at(0.35, 0.1, 1), at(0.6, 0.15, 1), at(0.86, 0.45, 0.8)], 'w': 0.011, 'h': 0.0060, 'kind': 'cut'},
            {'at': [at(0.55, -0.5, 0.8), at(0.78, -0.35, 0.9), at(0.90, 0, 1)], 'w': 0.011, 'h': 0.0055, 'kind': 'cut'},
            {'at': [at(0.40, 1, 0.1), at(0.65, 1, 0.0), at(0.9, 1, -0.1)], 'w': 0.011, 'h': 0.0050, 'kind': 'cut'},
            {'at': [at(0.45, 0.0, -1), at(0.7, 0.0, -1), at(0.95, 0, -1)], 'w': 0.012, 'h': 0.0055, 'kind': 'cut'},
        ]
        lines += rings(h, k, Z, 0.13, [(0.10, 0.4, 2.4, 0.03, 0.013, 0.005), (0.22, 2.9, 2.6, -0.03, 0.013, 0.006), (0.30, 0.2, 2.2, -0.02, 0.012, 0.005)])
    strokes(o, lines)
    p, n = points(o), normals(o)
    t = (F.HIP[1] - p[:, 1]) / (F.HIP[1] - F.KNEE[1])
    cloth = raised((0.50 - t) * 0.4, 0.003)
    c = blend(cracks(o, flesh(p, n), 1.0, 1 - cloth), '#1d1822', cloth)
    push(o, 0.006 * cloth + 0.002 * raised(0.006 - np.abs((0.485 - t) * 0.4), 0.002))
    return tint(o, c)


def cuirass():
    """A breastplate hammered into the shape of the chest under it."""
    rows = [(y, w + 0.016, d + 0.016, f, n) for y, w, d, f, n in BODY]
    rows[0] = (0.955, 0.180, 0.136, 0.000, 2.7)
    o = weld([torso(rows[:-1] + [(1.425, 0.118, 0.104, -0.014, 2.3)])], 'cuirass', 0.0044, 5)
    p = points(o)
    x, y, z = p.T
    ax = np.abs(x)
    f_, b_ = step(z, 0.02, 0.07), step(-z, 0.02, 0.07)
    g = lambda cx, cy, rx, ry, q=2.0: np.exp(-(np.abs((ax - cx) / rx) ** q) - np.abs((y - cy) / ry) ** q)
    m = f_ * (0.024 * g(0.088, 1.268, 0.080, 0.056, 2.6) + 0.011 * g(0.042, 1.150, 0.034, 0.026, 2.6) + 0.011 * g(0.041, 1.090, 0.033, 0.025, 2.6) + 0.010 * g(0.039, 1.030, 0.032, 0.026, 2.6) - 0.008 * np.exp(-((x / 0.008) ** 2)) * step(-y, -1.30, -1.24))
    m += b_ * (0.016 * g(0.105, 1.285, 0.070, 0.060) + 0.013 * g(0.120, 1.170, 0.060, 0.075) + 0.012 * g(0.040, 1.060, 0.026, 0.090, 2.6) - 0.010 * np.exp(-((x / 0.013) ** 2)))
    push(o, m)
    soften(o, 1)
    lines = []
    for s in (1, -1):
        lines += [
            {'at': [[0.012 * s, 1.222, 0.25], [0.070 * s, 1.205, 0.25], [0.140 * s, 1.215, 0.20], [0.190 * s, 1.250, 0.13]], 'w': 0.0085, 'h': 0.0090, 'kind': 'cut', 'taper': 0.3},
            {'at': [[0.080 * s, 1.195, 0.2], [0.084 * s, 1.110, 0.2], [0.074 * s, 1.000, 0.2]], 'w': 0.0080, 'h': 0.0060, 'kind': 'cut', 'taper': 0.5},
            {'at': [[0.105 * s, 1.165, 0.18], [0.140 * s, 1.150, 0.14], [0.180 * s, 1.170, 0.08]], 'w': 0.0080, 'h': 0.0055, 'kind': 'cut'},
            {'at': [[0.105 * s, 1.120, 0.18], [0.135 * s, 1.103, 0.14], [0.170 * s, 1.118, 0.08]], 'w': 0.0080, 'h': 0.0050, 'kind': 'cut'},
            {'at': [[0.040 * s, 1.330, -0.2], [0.120 * s, 1.230, -0.2], [0.190 * s, 1.200, -0.1]], 'w': 0.010, 'h': 0.0060, 'kind': 'cut'},
        ]
        for yy in (1.120, 1.060):
            lines.append({'at': [[0.006 * s, yy, 0.2], [0.040 * s, yy - 0.004, 0.2], [0.076 * s, yy + 0.004, 0.2]], 'w': 0.0070, 'h': 0.0050, 'kind': 'cut', 'taper': 0.4})
    strokes(o, lines)
    p, n = points(o), normals(o)
    x, y, z = p.T
    ax = np.abs(x)
    c = steel(p, n)
    # Gold at the neck, the arms and the waist, and a burning spearhead.
    neck = np.where(z > -0.02, 1.352 + 0.8 * np.maximum(ax - 0.055, 0) ** 1.2, 1.385)
    d = np.maximum(0.0095 - np.abs(y - neck + 0.010), y - neck)
    k = raised(np.where(ax < 0.140, d, -1), 0.002)
    arm = (np.stack([ax, y, z], 1) - F.SHOULDER) @ unit([0.90, -0.30, 0.0])
    k = np.maximum(k, raised(np.where(y > 1.12, 0.0085 - np.abs(arm + 0.026), -1), 0.002))
    k = np.maximum(k, raised(0.0100 - np.abs(y - 0.985 + 0.02 * np.exp(-((x / 0.05) ** 2)) * (z > 0)), 0.002))
    sign = [(0, 1.345), (0.020, 1.300), (0.012, 1.292), (0.050, 1.312), (0.092, 1.352), (0.078, 1.300), (0.106, 1.312), (0.074, 1.270), (0.030, 1.256), (0.010, 1.262), (0.010, 1.215), (0, 1.196)]
    e = np.where(z > 0.05, inside(sign + [(-a_, b_2) for a_, b_2 in sign[-2:0:-1]], x, y), -1)
    kk = np.maximum(k, raised(e, 0.002))
    push(o, 0.0036 * k + 0.0044 * raised(e, 0.002))
    c = blend(c, gilded(n), kk)
    hot = raised(np.where(z > 0.05, inside([(0, 1.330), (0.0095, 1.300), (0, 1.268), (-0.0095, 1.300)], x, y), -1), 0.002)
    return tint(o, blend(c, EMBER, hot))


def pauldron():
    """Three plates over the left shoulder, each lapping the next."""
    a, d = F.SHOULDER + [0.004, 0.004, 0], unit(F.ELBOW - F.SHOULDER)
    up = unit(np.array([0.72, 0.69, 0.0]) - d * (np.array([0.72, 0.69, 0.0]) @ d))
    made = []
    for i, (t0, t1, r0, r1) in enumerate([(0.105, 0.185, 0.116, 0.112), (0.050, 0.135, 0.118, 0.124), (-0.075, 0.082, 0.070, 0.130)]):
        n_, k_ = 26, 60
        g = np.linspace(-1.95, 1.95, k_)
        v = []
        for t in np.linspace(0, 1, n_):
            s_ = t0 + (t1 - t0) * t
            r = r0 + (r1 - r0) * (np.sin(t * np.pi / 2) ** 0.8 if i == 2 else t**1.5)
            r = r * (1 - 0.10 * (np.abs(g) / 1.95) ** 3)
            tip = 0.018 * np.cos(g / 1.95 * np.pi / 2) ** 2 * t  # comes to a soft point
            v.append(a + d * (s_ + tip)[:, None] + up * (np.cos(g) * r * 0.90)[:, None] + Z * (np.sin(g) * r * 1.02)[:, None])
        v = np.array(v)
        o = mesh('lame', v.reshape(-1, 3), grid_faces(n_, k_, False))
        m = o.modifiers.new('t', 'SOLIDIFY')
        m.thickness, m.offset = 0.011, 0
        bake_down(o)
        o = weld([o], 'lame', 0.0032, 3)
        p, n = points(o), normals(o)
        q = p - a
        s_, w = q @ d, np.arctan2(q @ Z, q @ up)
        rim = raised(np.maximum(s_ - (t1 + 0.018 * np.cos(np.clip(w, -1.95, 1.95) / 1.95 * np.pi / 2) ** 2 - 0.013), np.abs(w) * 0.1 - 0.183), 0.002)
        out = step(np.sum(n * unit(q - d * s_[:, None]), 1), -0.1, 0.2)
        rib = raised(0.0070 - np.abs(w) * 0.115, 0.002) * (i == 2) * step(s_, -0.06, -0.03)
        gold = np.maximum(rim, rib) * out
        push(o, 0.0032 * gold)
        c = blend(steel(p, n), gilded(n), gold)
        made.append(tint(o, blend(c, '#120d16', 1 - np.maximum(out, rim))))
    return join(made, 'pauldron.l')


def bracer():
    a, b = F.ELBOW, F.WRIST
    at = lambda t: a + (b - a) * t
    o = weld([limb('b', [(*at(t), r, r * 1.02, 2.6) for t, r in ((0.30, 0.074), (0.36, 0.074), (0.62, 0.066), (0.90, 0.056), (0.99, 0.060), (1.02, 0.060))], BACK, 34, 48, 0.005)], 'bracer.l', 0.0032, 2)
    # A fin of metal along the outside runs on past the elbow.
    fin = limb('fin', [(*(at(t) + BACK * h), w, d, 2.6) for t, h, w, d in ((0.06, 0.082, 0.006, 0.006), (0.22, 0.078, 0.026, 0.012), (0.42, 0.072, 0.038, 0.014), (0.70, 0.064, 0.032, 0.013), (0.92, 0.056, 0.014, 0.010))], BACK, 30, 30, 0.004)
    o = weld([o, fin], 'bracer.l', 0.0028, 2)
    p, n = points(o), normals(o)
    t = (p - a) @ (b - a) / ((b - a) @ (b - a))
    q = p - a - t[:, None] * (b - a)
    w = np.arctan2(q @ THUMB, q @ BACK)
    L = 0.245
    rim = np.maximum(raised(0.010 - np.abs(t - 0.975) * L, 0.002), raised(0.010 - np.abs(t - 0.335) * L, 0.002))
    edge = raised(0.0045 - np.abs(np.abs(w) * 0.072 - 0.034 * np.sin(np.clip((t - 0.02) / 0.9, 0, 1) * np.pi) ** 0.8), 0.0018) * (t > 0.30) * (t < 0.92)
    tip = step(-t, -0.24, -0.18)
    gold = np.maximum.reduce([rim, edge, tip])
    push(o, 0.0028 * np.maximum(rim, edge))
    return tint(o, blend(steel(p, n), gilded(n), gold))


def fist():
    """Hands wrapped in dark leather, with ash-grey fingers."""
    o = hand(F, soft=4, skin='#3a2f3b')
    p, n = points(o), normals(o)
    t = (p - F.WRIST) @ ALONG / F.size
    c = blend(flesh(p, n), LEATHER, raised((0.086 - t) * 0.5, 0.002))
    wrap = np.abs(((t * 62 + ((p - F.WRIST) @ THUMB) * 9) % 1) - 0.5)
    push(o, (0.0016 - 0.0022 * step(-wrap, -0.12, 0)) * step(-t, -0.082, -0.078))
    return tint(o, blend(c, '#17121a', step(-wrap, -0.12, 0) * step(-t, -0.082, -0.078) * 0.8))


def greave():
    """Bronze shins with a guard over the knee."""
    k, a = F.KNEE, F.ANKLE
    at = lambda t: k + (a - k) * t
    o = limb('g', [(*(at(t) + [0, 0, z]), w, d, 2.5) for t, w, d, z in ((0.17, 0.082, 0.094, -0.004), (0.24, 0.086, 0.100, -0.008), (0.42, 0.080, 0.092, -0.008), (0.68, 0.066, 0.074, 0.0), (0.88, 0.064, 0.074, 0.004), (0.96, 0.070, 0.082, 0.006))], Z, 40, 56, 0.005)
    cap = limb('c', [(*(k + [0, y, z]), w, d, 2.4) for y, w, d, z in ((0.078, 0.022, 0.012, 0.074), (0.050, 0.050, 0.024, 0.066), (0.010, 0.064, 0.032, 0.062), (-0.030, 0.060, 0.034, 0.060), (-0.070, 0.042, 0.026, 0.066))], Z, 30, 40, 0.008)
    o = weld([o, cap], 'greave.l', 0.0032, 2)
    strokes(o, [
        {'at': [k + [0, 0.080, 0.12], k + [0, 0.0, 0.14], at(0.4) + [0, 0, 0.13], at(0.9) + [0, 0, 0.12]], 'w': 0.0085, 'h': 0.0095, 'kind': 'ridge', 'taper': 0.2},
        {'at': [k + [-0.075, -0.045, 0.09], k + [0, -0.078, 0.13], k + [0.075, -0.045, 0.09]], 'w': 0.0060, 'h': 0.0070, 'kind': 'cut', 'taper': 0.2},
        *[{'at': [at(0.36) + [0.060 * s, 0, 0.09], at(0.55) + [0.040 * s, 0, 0.09], at(0.82) + [0.026 * s, 0, 0.09]], 'w': 0.0060, 'h': 0.0045, 'kind': 'ridge'} for s in (1, -1)],
        *[{'at': [at(t) + [-0.09, 0.0, -0.03], at(t) + [0, 0.006, -0.12], at(t) + [0.09, 0.0, -0.03]], 'w': 0.0050, 'h': 0.0055, 'kind': 'cut', 'taper': 0.1} for t in (0.40, 0.48, 0.66, 0.74)],
    ])
    p, n = points(o), normals(o)
    y = p[:, 1]
    t = (k[1] - y) / (k[1] - a[1])
    q = p - k
    rim = raised(0.009 - np.abs(t - 0.945) * 0.37, 0.002)
    top = raised(0.007 - np.abs(t - 0.195) * 0.37, 0.002) * (p[:, 2] < k[2] - 0.01)
    # The edge of the knee guard, and the ridge.
    e = 1 - np.hypot(q[:, 0] / 0.064, (y - k[1] - 0.004) / 0.082)
    knee = raised(np.where((p[:, 2] > k[2] + 0.02) & (y > k[1] - 0.09), 0.010 - np.abs(e - 0.13) * 0.07, -1), 0.002)
    keel = raised(np.where(p[:, 2] > k[2] + 0.05, 0.0065 - np.abs(q[:, 0] - (a[0] - k[0]) * np.clip(t, 0, 1)), -1), 0.002)
    gold = np.maximum.reduce([rim, top, knee, keel])
    push(o, 0.0024 * np.maximum.reduce([rim, top, knee]))
    return tint(o, blend(steel(p, n), gilded(n), gold))


def boot():
    """A soldier's sandal closed over the toes, with crossed straps."""
    K, W, T = SHOE['long'], SHOE['wide'], SHOE['sole']
    f = F.foot

    def shape(v):
        q = v - f(0, 0, 0)
        z, x = q @ FORE, q @ SIDE
        return v + ((0.11 * step(z, -0.02, 0.12) - 0.11 * step(-z, 0.02, 0.12)) * x)[..., None] * SIDE

    sole = loft('s', [(f(0, y, 0.052 * K), SIDE, FORE, w * W, l * K, 3.0) for y, w, l in ((0, 0.070, 0.152), (0.005, 0.077, 0.160), (T * 0.6, 0.079, 0.162), (T, 0.074, 0.157), (T + 0.004, 0.068, 0.150))], 72, wrap=shape)
    sole = weld([sole], 'sole.l', 0.0030, 2)
    strokes(sole, [{'at': [f(x * 0.10 * W, -0.002, z * K) for x in (-1, 0, 1)], 'w': 0.0060, 'h': 0.010, 'kind': 'cut', 'taper': 0} for z in np.arange(-0.10, 0.21, 0.030)] + [{'at': [f(0.13 * W * np.cos(g), T * 0.55, 0.052 * K + 0.2 * K * np.sin(g)) for g in np.linspace(0, 2 * np.pi, 80)], 'w': 0.003, 'h': 0.003, 'kind': 'cut', 'taper': 0}])
    p, n = points(sole), normals(sole)
    tint(sole, blend(np.broadcast_to(colour('#1c1720'), p.shape), OLD, raised(p[:, 1] - T * 0.62, 0.002) * 0.9))
    e = lambda y, z: f(0, T + y, z * K)
    up = weld([
        limb('v', [(*e(0.012, 0.172), 0.058 * W, 0.030, 2.8), (*e(0.024, 0.138), 0.070 * W, 0.044, 2.9), (*e(0.036, 0.085), 0.072 * W, 0.060, 2.8), (*e(0.050, 0.030), 0.068 * W, 0.076, 2.8), (*e(0.058, -0.03), 0.064 * W, 0.084, 2.8)], Y, 32, 56, 0.018),
        limb('h', [(*f(0, T - 0.010, -0.020 * K), 0.063 * W, 0.078 * K, 2.7), (*f(0, T + 0.05, -0.022 * K), 0.063 * W, 0.078 * K, 2.6), (*f(0, T + 0.13, -0.012 * K), 0.060 * W, 0.072 * K, 2.5)], FORE, 26, 56, 0.010),
    ], 'boot.l', 0.0030, 7)
    p, n = points(up), normals(up)
    x, y, z = F.in_foot(p)
    c = np.broadcast_to(colour(LEATHER), p.shape).copy()
    lift = np.zeros(len(p))
    for z0, slope in ((0.118, 0.10), (0.078, 0.25), (0.040, 0.45)):  # straps over the foot
        d = 0.0115 - np.abs(z / K - z0 + (y - T - 0.05) * slope) * 0.9
        r_ = raised(d, 0.002)
        c, lift = blend(c, '#4a3036', r_), lift + 0.0044 * r_
        stud = raised(0.0062 - np.hypot(np.abs(x) - 0.034 * W, (z / K - z0 + (y - T - 0.05) * slope)), 0.002) * (n[:, 1] > 0.1)
        c, lift = blend(c, PALE, stud), lift + 0.0032 * stud
    toe = raised((z / K - 0.158) * 0.9, 0.002)
    c, lift = blend(blend(c, steel(p, n), toe), gilded(n), raised(0.0055 - np.abs(z / K - 0.163), 0.002)), lift + 0.0046 * toe
    push(up, lift)
    tint(up, c)
    return [sole, up]


def belt(body):
    y = 0.965
    s = tree(body)
    line = np.array([[0.26 * np.sin(g), y - 0.010 * np.cos(g), 0.21 * np.cos(g)] for g in np.linspace(0, 2 * np.pi, 97)])
    b = band('belt', s, line, 0.056, 0.014, 0.006, 9)
    b = weld([b], 'belt', 0.0032, 1)
    p, n = points(b), normals(b)
    v = p[:, 1] - y + 0.010 * np.cos(np.arctan2(p[:, 0], p[:, 2]))
    k = raised(0.0055 - np.abs(np.abs(v) - 0.023), 0.0018)
    push(b, 0.0016 * k)
    tint(b, blend(np.broadcast_to(colour('#3c2229'), p.shape), gilded(n), k))
    c, _ = on(tree(b), [[0, y - 0.010, 0.3]], 0.004)
    # The buckle: a round shield with a coal in the middle.
    d = loft('d', [(c[0] + Z * z, X, Y, r, r, 2.0) for z, r in ((-0.006, 0.046), (0.006, 0.048), (0.012, 0.044), (0.015, 0.034), (0.017, 0.020), (0.018, 0.006))], 60)
    d = weld([d], 'buckle', 0.0021, 2)
    p, n = points(d), normals(d)
    q = p - c[0]
    r, a = np.hypot(q[:, 0], q[:, 1]), np.arctan2(q[:, 0], q[:, 1])
    ray = raised(0.0040 - np.abs(np.sin(a * 4)) * r * 0.25, 0.0018) * (r > 0.017) * (r < 0.038)
    ring_ = raised(0.0042 - np.abs(r - 0.042), 0.0015)
    coal = raised(0.0130 - r, 0.002)
    push(d, 0.0024 * ray + 0.0030 * ring_ + 0.0050 * coal)
    tint(d, blend(blend(blend(np.broadcast_to(colour(OLD), p.shape), gilded(n), np.maximum(ray, ring_)), EMBER, coal), HOT, raised(0.007 - r, 0.004)))
    return [b, d]


HEM = 0.655  # how far down the skirt of leather comes


def around(a, y):
    """The skirt hangs a little away from the hips. `a` from the front."""
    k = (0.955 - y) / 0.30
    w, d = 0.186 + 0.050 * k, 0.142 + 0.055 * k
    q = (np.abs(np.sin(a)) ** 2.5 + np.abs(np.cos(a)) ** 2.5) ** (-1 / 2.5)
    return np.stack([w * q * np.sin(a), np.broadcast_to(y, np.shape(a * np.ones_like(y))), d * q * np.cos(a)], -1)


def skirt():
    """Straps of leather hung from the belt, tipped with gold."""
    made = []
    for layer, count, off, low, grow in ((0, 13, 0.5, HEM - 0.004, -0.010), (1, 13, 0.0, HEM + 0.050, 0.004)):
        for i in range(count):
            a = (i + off) / count * 2 * np.pi
            y = np.linspace(0.962, low, 16)
            p = around(np.full(16, a), y)
            out = unit(np.array([np.sin(a) * 0.8, 0.12, np.cos(a)]))
            p = p + out * grow
            o = ribbon('strap', p, np.tile(out, (16, 1)), 0.072 * (1 + 0.10 * np.linspace(0, 1, 16)), 0.010, n=4.0)
            o = weld([o], 'strap', 0.0032, 1)
            q, n = points(o), normals(o)
            t = (0.962 - q[:, 1]) / (0.962 - low)
            u = (q - p[0]) @ unit(np.cross(Y, out))
            c = blend(np.broadcast_to(colour('#472029' if layer else '#331821'), q.shape), '#6d3038', step(n[:, 1], 0.2, 0.9) * 0.6)
            long = 0.962 - low
            end = raised((t - 0.86) * long, 0.002)
            edge = raised(0.0035 - np.abs(np.abs(u) - 0.028 * (1 + 0.1 * t)), 0.0016) * (1 - end)
            stud = np.max([raised(0.0080 - np.hypot(u, (t - t0) * long), 0.002) for t0 in ((0.30, 0.52, 0.74) if layer else (0.70,))], 0) * step(n @ out, 0.0, 0.3)
            c = blend(blend(c, '#1f0f16', edge * 0.8), gilded(n), np.maximum(end, stud))
            push(o, 0.0030 * stud + 0.0022 * end - 0.0014 * edge)
            made.append(tint(o, c))
    return [join(made, 'skirt')]


# -------------------------------------------------------------------- Cape
LANES = np.radians([-112, -148, 180, 148, 112])  # round the back, right to left
TOP, LOW = 1.385, 0.36


def fall(a, t, deep=0.0):
    """Where the cape hangs: `a` round from the front, `t` down it."""
    a = np.asarray(a, float)
    b = np.pi - np.abs(np.mod(a + np.pi, 2 * np.pi) - np.pi)  # 0 behind
    sg = np.where(np.mod(a, 2 * np.pi) < np.pi, 1, -1)
    y = TOP - 0.012 * (b / 1.2) ** 2 - (TOP - LOW) * t
    w = 0.200 + 0.075 * np.sin(np.clip(t / 0.24, 0, 1) * np.pi / 2) + 0.050 * t
    d = 0.128 + 0.075 * np.sin(np.clip(t / 0.22, 0, 1) * np.pi / 2) + 0.095 * t
    k = (np.abs(np.sin(b)) ** 2.3 + np.abs(np.cos(b)) ** 2.3) ** (-1 / 2.3)
    return np.stack([sg * (w + deep) * k * np.sin(b), y, -(d + deep) * k * np.cos(b) - 0.004], -1)


def cape():
    rows, cols = 120, 170
    u = np.linspace(-1, 1, cols)
    span = np.radians(76)
    rn = np.random.default_rng(12)
    from scipy.ndimage import gaussian_filter1d

    tear = gaussian_filter1d(rn.normal(0, 1, cols), 2.2) * 0.060 + 0.045 * np.abs(np.sin(u * 9.5 + 0.4)) ** 0.7 - 0.03
    v = []
    for t in np.linspace(0, 1, rows):
        g = t * (1 - np.clip(tear, -0.02, 0.12) * step(t, 0.55, 1.0) - 0.055 * np.abs(u) ** 3 * t)
        fold_ = (0.004 + 0.024 * step(t, 0.03, 0.8)) * (np.sin(u * 15.5 + 0.8 * np.sin(t * 3)) + 0.40 * np.sin(u * 27 + 2 + t * 1.5)) + 0.010 * np.sin(u * 6 + t * 5) * t
        v.append(fall(np.pi + u * span * (1 + 0.05 * t), g, fold_))
    o = mesh('cape', np.concatenate(v), grid_faces(rows, cols, False))
    m = o.modifiers.new('t', 'SOLIDIFY')
    m.thickness, m.offset = 0.0085, 0
    b = o.modifiers.new('b', 'BEVEL')
    b.width, b.segments, b.limit_method, b.angle_limit = 0.0026, 3, 'ANGLE', 0.9
    o = bake_down(o)
    o.data.shade_smooth()
    p, n = points(o), normals(o)
    out = np.sum(n * unit(p * [1, 0, 1]), 1)
    t = np.clip((TOP - p[:, 1]) / (TOP - LOW), 0, 1)
    c = blend(np.broadcast_to(colour(RED), p.shape), WINE, step(-out, -0.15, 0.15))  # darker inside
    c = blend(c, '#2a0610', step(t, 0.55, 1.0) * 0.72)  # scorched towards the hem
    # The god's mark, burnt into the cloth: a spearhead between two flames.
    x, y = p[:, 0], p[:, 1]
    mark = [(0, 1.215), (0.034, 1.120), (0.016, 1.098), (0.070, 1.122), (0.128, 1.190), (0.112, 1.110), (0.150, 1.128), (0.104, 1.050), (0.044, 1.022), (0.014, 1.034), (0.014, 0.900), (0, 0.868)]
    e = np.where((p[:, 2] < 0) & (out > 0), inside(mark + [(-a_, b_) for a_, b_ in mark[-2:0:-1]], x, y), -1)
    c = blend(c, GOLD, raised(e, 0.0025))
    c = blend(c, PALE, raised(e - 0.006, 0.004) * 0.5)
    push(o, 0.0012 * raised(e, 0.003))
    # Its hem still smoulders.
    from scipy.spatial import cKDTree

    edge = np.concatenate(v)[-cols:]
    d = cKDTree(edge).query(p)[0]
    c = blend(c, '#e0480c', step(-d, -0.022, -0.006) * 0.85)
    c = blend(c, HOT, step(-d, -0.008, -0.002) * 0.7)
    tint(o, c)
    o.name = 'cape'
    return o


def collar():
    """The cape gathered round the neck, like the ninja's scarf."""
    from headgear import coil

    a = coil('low', 1.404, 0.006, 0.182, 0.142, 0.038, 0.030, 0.6, 0.030)
    b = coil('high', 1.448, -0.008, 0.146, 0.126, 0.032, 0.026, 2.6, 0.018)
    o = weld([a, b], 'cowl', 0.0036, 2)
    p, n = points(o), normals(o)
    p[:, 2] += 0.004
    place(o, p)
    c = blend(np.broadcast_to(colour(RED), p.shape), WINE, step(-n[:, 1], -0.1, 0.7) * 0.8)
    tint(o, blend(c, BRIGHT, step(n[:, 1], 0.4, 1.0) * 0.45))
    return [o]


# ------------------------------------------------------------------- Spear
GRIP = F.h(0.066, -0.026, 0.0)
SPEAR = (-1.16, 1.12)  # how far it reaches below and above the hand


def spear():
    """Held in the right hand. Modelled in the left one and turned over."""
    d = THUMB
    x, z = ALONG, BACK
    at = lambda t: GRIP + d * t
    r = 0.0165
    shaft = [(at(t), x, z, r * k, r * k, 2.0) for t, k in ((SPEAR[0] + 0.10, 0.9), (-0.9, 1), (-0.15, 1), (-0.14, 1.16), (0.14, 1.16), (0.15, 1), (0.72, 1), (0.80, 0.95))]
    wood = weld([loft('w', shaft, 28)], 'shaft', 0.0030, 1)
    p, n = points(wood), normals(wood)
    t = (p - GRIP) @ d
    a = np.arctan2((p - GRIP) @ z, (p - GRIP) @ x)
    wrap = np.sin(t * 330 + a) * (np.abs(t) < 0.14)
    push(wood, 0.0012 * wrap)
    c = blend(np.broadcast_to(colour('#2b2029'), p.shape), '#5b1a22', (np.abs(t) < 0.14) * 1.0)
    band_ = np.max([raised(0.012 - np.abs(t - q), 0.002) for q in (-0.155, 0.155, -0.55, 0.55)], 0)
    tint(wood, blend(c, gilded(n), band_))
    push(wood, 0.0035 * band_)
    # A long leaf of a blade with a hot core, on a gold socket with two barbs.
    metal = [loft('s', [(at(t), x, z, r_, r_, 2.0) for t, r_ in ((0.70, 0.022), (0.74, 0.027), (0.80, 0.022), (0.84, 0.026))], 28), loft('b', [(at(-SPEAR[0] * -1 + t), x, z, r_, r_, 2.0) for t, r_ in ((0.0, 0.0025), (0.06, 0.014), (0.13, 0.021), (0.15, 0.020))], 20)]
    for s in (1, -1):
        metal.append(limb('barb', [(*(at(0.80) + x * s * 0.010), 0.012, 0.010, 2.4), (*(at(0.785) + x * s * 0.050), 0.011, 0.009, 2.4), (*(at(0.825) + x * s * 0.082), 0.007, 0.006, 2.4), (*(at(0.880) + x * s * 0.088), 0.0015, 0.0015, 2.2)], z, 24, 20, 0.002))
    metal = weld(metal, 'socket', 0.0028, 1)
    tint(metal, gilded(normals(metal)))
    rows = []
    for t, w, h in ((0.80, 0.012, 0.010), (0.845, 0.034, 0.012), (0.90, 0.052, 0.013), (0.96, 0.047, 0.012), (1.03, 0.030, 0.010), (1.09, 0.012, 0.006), (SPEAR[1], 0.001, 0.001)):
        rows.append((*at(t), w, h))
    g = curve(rows, 40)
    v = []
    for q in g:
        o_ = np.array([[1, 0], [0.5, 0.42], [0.10, 0.62], [0, 1.0], [-0.10, 0.62], [-0.5, 0.42], [-1, 0], [-0.5, -0.42], [-0.10, -0.62], [0, -1.0], [0.10, -0.62], [0.5, -0.42]])
        v.append(q[:3] + x * (o_[:, :1] * q[3]) + z * (o_[:, 1:] * q[4]))
    blade = mesh('blade', np.concatenate(v), grid_faces(40, 12) + [tuple(range(12))[::-1], tuple(range(39 * 12, 40 * 12))])
    fix_normals(blade)
    blade = weld([blade], 'blade', 0.0024, 1)
    p = points(blade)
    q = p - GRIP
    wide = np.interp(q @ d, g[:, :3] @ d - GRIP @ d, g[:, 3])
    k = np.abs(q @ x) / np.maximum(wide, 0.002)
    c = blend(np.broadcast_to(colour('#e83000'), p.shape), '#ffb03a', step(k, 0.60, 1.0))
    c = blend(c, '#ff8a14', step(-k, -0.22, -0.02))
    tint(blade, c)
    made = []
    for o in (wood, metal, blade):  # over to the right hand
        name = o.name
        p = points(o)
        p[:, 0] *= -1
        place(o, p)
        o.data.flip_normals()
        o.name = name
        made.append(o)
    return made


def build():
    h = face()
    bare, low = arms(), legs()
    plate = cuirass()
    left = [pauldron(), bracer(), fist(), greave(), *boot()]
    return [h, *eyes(h), helmet(), *crest(), bare, low, plate, *both(left), *belt(plate), *skirt(), cape(), *collar(), *spear()]


# ------------------------------------------------------------ Bones and swing
BODY_SHAPE = [(y, w + 0.018, d + 0.020, f) for y, w, d, f, _ in BODY]
_cape = {'on': 'chest', 'stiff': 16, 'air': 2.3, 'weight': 0.85, 'damp': 4.5, 'thick': 0.034, 'most': 40, 'bulk': [('hips', (0, 0.765, -0.034), (0.305, 0.310, 0.252))]}
_skirt = {'on': 'hips', 'stiff': 60, 'air': 1.2, 'weight': 0.7, 'thick': 0.034, 'most': 62}
_under = {'stiff': 160, 'air': 0.3, 'most': 16, 'weight': 0.9}  # beneath the cape
SIDES = np.radians([-18, -48, -88, -145, 145, 88, 48, 18])
CHAINS = {
    **{f'cape{i}': _cape | {'line': fall(np.full(6, a), np.array([0.0, 0.20, 0.40, 0.60, 0.80, 0.97]))} for i, a in enumerate(LANES)},
    **{f'skirt{i}': _skirt | (_under if abs(a) > 1.4 else {}) | {'line': around(np.full(4, a), np.array([0.950, 0.850, 0.755, 0.660]))} for i, a in enumerate(SIDES)},
    'tail': {'on': 'head', 'line': np.array([[0, 1.690, -0.250], [0, 1.585, -0.300], [0, 1.480, -0.330], [0, 1.375, -0.350], [0, 1.275, -0.355]]), 'stiff': 30, 'air': 1.7, 'weight': 0.8, 'thick': 0.050, 'most': 36},
}


def _lanes(self, p, names, at, a, ring=False):
    """Shared between the two nearest lines, and handed down along them."""
    out = {}
    for j, name in enumerate(names):
        d = np.abs((a - at[j] + np.pi) % (2 * np.pi) - np.pi)
        before = np.abs((at[j] - at[j - 1] + np.pi) % (2 * np.pi) - np.pi) if ring or j else 1.0
        after = np.abs((at[(j + 1) % len(at)] - at[j] + np.pi) % (2 * np.pi) - np.pi) if ring or j < len(at) - 1 else 1.0
        way = (a - at[j] + np.pi) % (2 * np.pi) - np.pi
        k = np.clip(1 - d / np.where(way > 0, after, before), 0, 1)
        if not ring:
            k = np.where((j == 0) & (way < 0) | (j == len(at) - 1) & (way > 0), 1, k)
        for b, u in self.chain(p, name, 0.30).items():
            out[b] = u * k
    return out


def _cape_w(self, p, n):
    w = np.interp(p[:, 1], [LOW, 1.1, 1.3, TOP], [0.32, 0.27, 0.24, 0.20])
    d = np.interp(p[:, 1], [LOW, 1.1, 1.3, TOP], [0.30, 0.225, 0.19, 0.13])
    a = np.arctan2(p[:, 0] / w, p[:, 2] / d) % (2 * np.pi)
    at = LANES % (2 * np.pi)
    at = at[::-1]  # left to right: from 112 round to 248 degrees
    s = _lanes(self, p, [f'cape{i}' for i in range(len(at))][::-1], at, a)
    top = step(p[:, 1], TOP - 0.10, TOP - 0.01)
    s = {k: v * (1 - top) for k, v in s.items()}
    s['chest'] = top
    return s


def _skirt_w(self, p, n):
    a = np.arctan2(p[:, 0] / 0.2, p[:, 2] / 0.16)
    s = _lanes(self, p, [f'skirt{i}' for i in range(8)], SIDES, a, True)
    top = step(p[:, 1], 0.905, 0.950)
    s = {k: v * (1 - top) for k, v in s.items()}
    s['hips'] = top
    return s


def _plume_w(self, p, n):
    k = step(-p[:, 1], -1.72, -1.60) * step(-p[:, 2], 0.18, 0.23)
    s = {b: v * k for b, v in self.chain(p, 'tail').items()}
    s['head'] = 1 - k
    return s


def _plate_w(self, p, n):
    w = self.upper(p)
    out = {k: w[k] for k in ('hips', 'spine', 'chest')}
    out['chest'] = np.clip(1 - w['hips'] - w['spine'], 0, 1)
    low = np.clip(p[:, 1] - F.CHEST[1], 0, 1)  # the arms have no say in it
    out['hips'], out['spine'] = np.where(low > 0.05, 0, out['hips']), np.where(low > 0.05, 0, out['spine'])
    return out



def fitted(objs):
    """The breeches are drawn in under the skirt, so they stay under it."""
    o = objs['legs']
    p = points(o)
    y = p[:, 1]
    push(o, -0.020 * step(y, 0.62, 0.70) * step(-y, -0.93, -0.88))


WORN = {
    'helmet': 'head', 'rail': 'head', 'plume': _plume_w, 'flesh': lambda self, p, n: self.upper(p), 'legs': lambda self, p, n: self.lower(p), 'cuirass': _plate_w,
    'pauldron': lambda self, p, n: {f'arm.{n}': 0.55 * np.ones(len(p)), f'collar.{n}': 0.45 * np.ones(len(p))}, 'bracer': 'forearm.?', 'greave': 'shin.?', 'boot': lambda self, p, n: self.shoe(p, n),
    'skirt': _skirt_w, 'cape': _cape_w, 'shaft': 'spear', 'socket': 'spear', 'blade': 'spear',
}
EXTRA = {'spear': ('hand.r', side(GRIP, -1), side(GRIP + THUMB * 0.2, -1))}
FACE_AT = {'eye.l': (0.058, 1.692, 0.165), 'eye.r': (-0.058, 1.692, 0.165)}
SLEEVE, THIGH = 0.080, 0.106
BULK = []
# Parts that shine by themselves: which sheet they are on, and how strongly.
GLOW = {'embers': (('flesh', 'blade'), 'rest', 0.55), 'cloak': (('cape',), 'clothes', 0.20)}
EYES = (0.95, 0.30, 0.03)
