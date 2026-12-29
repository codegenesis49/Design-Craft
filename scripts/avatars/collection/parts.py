"""Clothes, hands, trainers and faces that every character can be fitted with.

A part is a finely modelled mesh with a colour at every point (`tint`). Its
name says what it is: the first word decides how it is painted and which bones
move it, and `.l` or `.r` which side it is on.
"""
import bpy
import numpy as np
from mathutils import Vector

from figure import ALONG, BACK, FORE, SIDE, THUMB, side
from clothes import rings, stack
from kit import (
    bake_down, box, copy, curve, fix_normals, from_blender, grid_faces, join, limb, loft, mesh, mirror, normals, on, place, points, push, ribbon, rng,
    soften, step, strokes, to_blender, tree, unit, weld,
)

X, Y, Z = np.eye(3)


# ----------------------------------------------------------------- Colours
def colour(h):
    """'#rrggbb' as the light it gives off."""
    if not isinstance(h, str):
        return np.asarray(h, float)
    c = np.array([int(h[i : i + 2], 16) for i in (1, 3, 5)]) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def tint(o, c):
    """Colours a mesh: one colour, or a row for each point."""
    n = len(o.data.vertices)
    c = np.broadcast_to(colour(c), (n, 3))
    a = o.data.color_attributes.get('tint') or o.data.color_attributes.new('tint', 'FLOAT_COLOR', 'POINT')
    a.data.foreach_set('color', np.concatenate([c, np.ones((n, 1))], 1).astype(np.float32).ravel())
    return o


def tinted(o):
    v = np.empty(len(o.data.vertices) * 4, np.float32)
    o.data.color_attributes['tint'].data.foreach_get('color', v)
    return v.reshape(-1, 4)[:, :3].astype(float)


def blend(base, c, k):
    """Paints colour `c` over `base` where `k` is 1."""
    k = np.clip(np.reshape(k, (-1, 1)), 0, 1)
    return base * (1 - k) + colour(c) * k


def inside(poly, x, y):
    """How far inside a polygon each place is. Negative outside."""
    p = np.asarray(poly, float)
    q = np.stack([x, y], 1)
    best = np.full(len(q), 1e9)
    odd = np.zeros(len(q), bool)
    for a, b in zip(p, np.roll(p, -1, 0)):
        d = b - a
        t = np.clip((q - a) @ d / (d @ d), 0, 1)
        best = np.minimum(best, np.linalg.norm(q - a - t[:, None] * d, axis=1))
        cross = (a[1] > q[:, 1]) != (b[1] > q[:, 1])
        with np.errstate(divide='ignore', invalid='ignore'):
            odd ^= cross & (q[:, 0] < (b[0] - a[0]) * (q[:, 1] - a[1]) / (b[1] - a[1]) + a[0])
    return np.where(odd, best, -best)


def raised(d, edge=0.0025):
    """1 inside a panel with a soft edge, from `inside`."""
    return step(d, -edge * 0.4, edge)


# --------------------------------------------------------------- Clothes
def torso(rows, name='torso', n=48):
    """rows: height, half width, half depth, forward, squareness."""
    return loft(name, [((0, y, f), X, Z, w, d, q) for y, w, d, f, q in curve(rows, n)], 56)


def sleeve(f, s, radii, start=0.0, end=0.92, inn=None, n=3.0):
    """radii: (how far along: 0 shoulder, 1 elbow, 2 wrist; radius)."""
    a, b, c = (side(p, s) for p in (f.SHOULDER, f.ELBOW, f.WRIST))
    at = lambda t: a + (b - a) * t if t <= 1 else b + (c - b) * (t - 1)
    rows = [] if inn is None else [(inn[0] * s, inn[1], a[2], inn[2], inn[2] * 1.05, 2.6)]
    rows += [(*at(t), r, r * 1.03, n) for t, r in radii]
    return limb('sleeve', rows, rows=48, ends=0.010)


def ribbed(name, line_rows, count, depth, front=Z, rows=26, k=240):
    """A knitted band round a waist or a wrist, with its ribs."""
    o = limb(name, line_rows, front, rows, k, 0.006)
    p = points(o)
    ring = np.arange(len(p)) % k
    # Limb rows are laid down ring by ring, so the ribs follow the columns.
    return push(o, np.cos(ring / k * 2 * np.pi * count) * depth)


def leg(f, s, rows, n=3.4):
    """rows: (how far down: 0 hip, 1 knee, 2 ankle; half width; half depth)."""
    h, k, a = (side(p, s) for p in (f.HIP, f.KNEE, f.ANKLE))
    at = lambda t: h + (k - h) * t if t <= 1 else k + (a - k) * (t - 1)
    return limb('leg', [(*at(t), w, d, n) for t, w, d in rows], rows=54, ends=0.008)


def seam(at, w=0.005, h=0.004, taper=0):
    return {'at': at, 'w': w, 'h': h, 'kind': 'seam', 'taper': taper}


def fold(at, w=0.015, h=0.007, taper=0.7):
    return {'at': at, 'w': w, 'h': h, 'taper': taper}


def round_limb(a, b, t, r, front=Z, n=48):
    d = unit(b - a)
    x = unit(np.cross(front, d))
    z = np.cross(d, x)
    g = np.linspace(0, 2 * np.pi, n)
    return a + (b - a) * t + r * (np.cos(g)[:, None] * z + np.sin(g)[:, None] * x)


def band(name, surface, line, width, thick, lift, smooth=5):
    """A closed strap that hugs what it goes round."""
    p, f = on(surface, line, lift)
    m = smooth // 2 + 1
    k = np.r_[p[-1 - m : -1], p, p[1 : 1 + m]]
    k = np.apply_along_axis(lambda q: np.convolve(q, np.ones(smooth) / smooth, 'same'), 0, k)[m:-m]
    k[-1] = k[0]
    return ribbon(name, k, f, width, thick)


def strap(name, surface, line, width, thick, lift, n=60, smooth=9):
    """An open strap laid over a surface."""
    p, f = on(surface, curve(line, n), lift)
    m = smooth // 2
    s = lambda v: np.apply_along_axis(lambda q: np.convolve(np.pad(q, m, 'edge'), np.ones(smooth) / smooth, 'valid'), 0, v)
    return ribbon(name, s(p), unit(s(f)), width, thick)


def cargo(f, clothes, size=(0.140, 0.150, 0.056), t=0.58, out=(1, 0.05, 0.12), flap_part=0.38, stud=True):
    """A bellows pocket on the thigh with its flap."""
    s = tree(clothes)
    c = f.HIP * (1 - t) + f.KNEE * t
    down = unit(f.KNEE - f.HIP)
    w, h, d = size
    p, _ = on(s, [c + unit(out) * 0.2], d * 0.30)
    n = unit(np.asarray(out, float))
    n = unit(n - down * (n @ down))
    ax = np.array([np.cross(-down, n), -down, n])
    q = p[0]
    bag = weld([box('bag', q + down * h * 0.08, (w, h, d), ax, 5, 11, 44, puff=0.07)], 'pocket.l', 0.003, 3)
    at = lambda u, v: q + ax[0] * u * w + ax[1] * v * h + n * d
    strokes(bag, [
        seam([at(-0.2, 0.15), at(-0.2, -0.65)], 0.005, 0.006, 0.1), seam([at(0.2, 0.15), at(0.2, -0.65)], 0.005, 0.006, 0.1),
        fold([at(-0.5, -0.3), at(-0.25, -0.37), at(0, -0.27)], 0.010, 0.005), fold([at(0.5, -0.13), at(0.2, -0.2), at(-0.1, -0.1)], 0.010, 0.004),
    ])
    lid = [box('flap', q - down * h * 0.35 + n * d * 0.13, (w * 1.07, h * flap_part, d * 1.04), ax, 5, 9, 44)]
    if stud:
        lid += [box('stud', q - down * h * 0.24 + n * d * 0.66 + ax[0] * w * u, (0.017, 0.017, 0.008), ax, 2.4) for u in (-0.3, 0.3)]
    return [bag, weld(lid, 'lid.l', 0.0028, 2)]


def hood_down(f, name, *, y, wide, deep, thick, back, drop, front, voxel=0.0052, mid=0.0, tall=1.35, n=72):
    """A hood lying on the shoulders: a thick roll round the neck that is
    heavier behind. `front`: how far down the ends meet at the throat."""
    v = []
    k = 28
    for g in np.arange(n) / n * 2 * np.pi:  # 0 is the front
        b = (1 - np.cos(g)) / 2  # 1 behind
        r = thick * (0.55 + 0.45 * b**0.7) + back * b**2.2
        c = np.array([np.sin(g) * wide * (1 + 0.10 * b), y - front * (1 - b) ** 3.0 - drop * b**2.5, mid + np.cos(g) * deep - back * 0.55 * b**2])
        out = unit(np.array([np.sin(g) * deep, 0, np.cos(g) * wide]))
        up = unit(Y - 0.0 * out + out * (0.35 - 0.75 * b))
        o2 = unit(out - up * (out @ up))
        t = np.arange(k) / k * 2 * np.pi
        # Fuller at the bottom, rolled in at the top.
        x, h = np.cos(t), np.sin(t)
        v.append(c + (o2 * x[:, None] * r * (1 - 0.25 * h[:, None])) + up * h[:, None] * r * tall)
    fcs = grid_faces(n, k)
    fcs += [((n - 1) * k + c, (n - 1) * k + (c + 1) % k, (c + 1) % k, c) for c in range(k)]
    o = mesh(name, np.concatenate(v), fcs)
    fix_normals(o)
    return weld([o], name, voxel, 3)


# ----------------------------------------------------------------- Hands
def hand(f, voxel=0.0019, soft=5, nails=None, skin='#8a5232', palm=None, creases=True):
    """A bare left hand with separate fingers."""
    k = f.size
    paw = f.digits == 3
    h = f.h
    w = 1.12 if paw else 1.0
    parts = [
        limb('palm', [(*h(-0.075, 0, 0), 0.027 * k * w, 0.0225 * k, 2.4), (*h(-0.03, 0, 0), 0.026 * k * w, 0.021 * k, 2.4), (*h(0.005, 0, 0), 0.029 * k * w, 0.021 * k, 2.5), (*h(0.05, 0.001, 0.001), 0.045 * k * w, 0.0225 * k, 2.8), (*h(0.092, 0.001, 0), 0.047 * k * w, 0.018 * k, 2.9)], BACK, 26, 44, 0.008),
        limb('heel', [(*h(0.018, -0.010, 0.017), 0.016 * k, 0.017 * k, 2.1), (*h(0.052, -0.012, 0.027), 0.014 * k, 0.016 * k, 2.1)], BACK, 10, 20, 0.012),
    ]
    lines, tips = [], []
    for _, base, t, length, r, fan in f.fingers:
        r = r * k
        q = f.finger_line(base, t, length, fan)
        rows = [(*(q[0] - ALONG * 0.02), r, r, 2.2), (*q[0], r * 1.04, r * 1.08, 2.2)]
        for i, m in ((1, 1.0), (2, 0.96), (3, 0.84)):
            rows += [(*((q[i - 1] + q[i]) / 2), r * m * 0.97, r * m * 0.97, 2.2), (*q[i], r * m, r * m * 1.04, 2.2)]
        parts.append(limb('finger', rows, BACK, 30, 20, r * 0.55))
        for j in (1, 2):
            c = q[j] + BACK * r
            lines.append({'at': [c - THUMB * r, c, c + THUMB * r], 'w': 0.0022, 'h': 0.0010, 'kind': 'cut'})
        tips.append((q[2] * 0.25 + q[3] * 0.75, unit(q[3] - q[2]), r * 0.84))
    q = f.thumb_line()
    r = (0.0245 if paw else 0.0165) * k
    parts.append(limb('thumb', [(*(q[0] - THUMB * 0.012), r * 1.05, r * 1.05, 2.2), (*q[1], r, r, 2.2), (*q[2], r * 0.98, r * 0.95, 2.2), (*q[3], r * 0.82, r * 0.74, 2.2)], BACK, 24, 20, r * 0.5))
    tips.append((q[2] * 0.2 + q[3] * 0.8, unit(q[3] - q[2]), r * 0.84))
    o = weld(parts, 'hand.l', voxel, soft)
    if not paw and creases:
        strokes(o, lines)
    p, n = points(o), normals(o)
    c = np.broadcast_to(colour(skin), p.shape).copy()
    # The palm, the knuckles and the finger ends are a little warmer.
    if palm:
        c = blend(c, palm, step(-(n @ BACK), 0.15, 0.75) * 0.85)
    if nails:
        push_ = np.zeros(len(p))
        for at, d, r in tips:
            up = unit(BACK - d * (BACK @ d)) if at is not tips[-1][0] else unit(BACK * 0.55 + THUMB * 0.8 - d * ((BACK * 0.55 + THUMB * 0.8) @ d))
            x = np.cross(up, d)
            q_ = p - at
            u, v, w_ = (q_ @ x) / (r * 0.70), (q_ @ d) / (r * 1.0), q_ @ up
            m = raised(1 - (np.abs(u) ** 3 + np.abs(v) ** 3) ** (1 / 3), 0.16) * (w_ > 0)
            c = blend(c, nails, m)
            push_ += m * 0.0009
        push(o, push_)
    return tint(o, c)


# -------------------------------------------------------------- Trainers
def trainer(f, look):
    """A left trainer. `look` holds its size and colours, and `panels`: shapes
    on the side of the shoe as (outline in length and height, colour, lift)."""
    K = look.get('long', 1.0)  # length
    W = look.get('wide', 1.0)
    H = look.get('high', 1.0)  # height of the upper
    T = look.get('sole', 0.050)
    z0 = 0.052 * K
    half = 0.166 * K
    spring = lambda z: 0.020 * step(z, 0.10 * K, 0.23 * K) ** 1.5 + 0.006 * step(-z, 0.06 * K, 0.13 * K)

    def shape(v):
        q = v - f.foot(0, 0, 0)
        z, x = q @ FORE, q @ SIDE
        w = 1 + 0.11 * step(z, -0.02 * K, 0.12 * K) - 0.11 * step(-z, 0.02 * K, 0.12 * K)
        v = v + ((w - 1) * x)[..., None] * SIDE
        v[..., 1] += spring(z) * step(v[..., 1], -0.001, 0.02) * 0.85
        return v

    def slab(name, rows, k=72):
        return loft(name, [(f.foot(0, y, z0), SIDE, FORE, w * W, l * K, 2.9) for y, w, l in rows], k, wrap=shape)

    # The midsole swells out and is cut in a wave; the tread is under it.
    mid = slab('mid', [(0.010, 0.076, 0.157), (0.014, 0.084, 0.166), (T * 0.45, 0.089, 0.171), (T * 0.8, 0.087, 0.169), (T, 0.081, 0.163), (T + 0.004, 0.074, 0.156)])
    mid = weld([mid], 'sole.l', 0.0027, 3)
    cuts = []
    for s in (1, -1):
        wave = [(z, T * (0.52 + 0.16 * np.sin(z / K * 42 + 0.6))) for z in np.linspace(-0.115, 0.20, 22) * K]
        cuts.append({'at': [f.foot(0.11 * W * s, y + spring(z) * 0.7, z) for z, y in wave], 'w': 0.0042, 'h': 0.0042, 'kind': 'cut', 'taper': 0.15})
        for z in (-0.085, -0.055, -0.025):
            cuts.append({'at': [f.foot(0.11 * W * s, T * 0.22, z * K), f.foot(0.11 * W * s, T * 0.42, (z - 0.012) * K)], 'w': 0.0045, 'h': 0.005, 'kind': 'cut', 'taper': 0.4})
    cuts.append({'at': [f.foot(0.13 * W * np.cos(g), T * 0.93 + spring(z0 + 0.2 * K * np.sin(g)) * 0.8, z0 + 0.2 * K * np.sin(g)) for g in np.linspace(0, 2 * np.pi, 90)], 'w': 0.0024, 'h': 0.0022, 'kind': 'cut', 'taper': 0})
    strokes(mid, cuts)
    x, y, z = f.in_foot(points(mid))
    c = np.broadcast_to(colour(look['midsole']), (len(x), 3)).copy()
    if look.get('stripe'):
        for a in look['stripe']:
            c = blend(c, a[2], raised(np.minimum(y - spring(z) * 0.8 - a[0] * T, a[1] * T - (y - spring(z) * 0.8)), 0.002))
    tint(mid, c)
    tread = slab('tread', [(0.0, 0.072, 0.153), (0.003, 0.079, 0.161), (0.012, 0.081, 0.163), (0.018, 0.076, 0.157)])
    tread = weld([tread], 'tread.l', 0.0030, 1)
    grooves = [{'at': [f.foot(x_ * 0.10 * W, -0.002, (z_ + 0.012 * (1 - abs(x_))) * K) for x_ in (-1, 0, 1)], 'w': 0.0060, 'h': 0.010, 'kind': 'cut', 'taper': 0} for z_ in np.arange(-0.10, 0.21, 0.027)]
    strokes(tread, grooves)
    tint(tread, look.get('tread', look['midsole']))

    # The upper: a full toe box that climbs to a padded collar.
    e = lambda y, z: f.foot(0, T + y * H + spring(z * K) * 0.8, z * K)
    top = look.get('collar', 0.105)
    upper = [
        limb('vamp', [(*e(0.012, 0.176), 0.060 * W, 0.030, 2.7), (*e(0.024, 0.140), 0.072 * W, 0.044, 2.8), (*e(0.034, 0.085), 0.0745 * W, 0.058 * H, 2.8), (*e(0.048, 0.030), 0.071 * W, 0.074 * H, 2.8), (*e(0.055, -0.03), 0.067 * W, 0.082 * H, 2.8)], Y, 32, 56, 0.018),
        limb('heel', [(*f.foot(0, T - 0.012, -0.022 * K), 0.066 * W, 0.082 * K, 2.8), (*f.foot(0, T + 0.045 * H, -0.024 * K), 0.066 * W, 0.082 * K, 2.7), (*f.foot(0, T + top * H * 0.8, -0.020 * K), 0.064 * W, 0.078 * K, 2.6), (*f.foot(0, T + top * H, -0.016 * K), 0.066 * W, 0.080 * K, 2.6)], FORE, 26, 56, 0.012),
    ]
    o = weld(upper, 'upper.l', 0.0026, 9)
    # A little dip in front of the ankle, and creases where the toes bend.
    lines = []
    for z_, h_ in ((0.108, 0.0032), (0.124, 0.0026)):
        lines.append(fold([f.foot(-0.075 * W, T + 0.012, (z_ + 0.012) * K), f.foot(-0.04 * W, T + 0.06 * H, z_ * K), f.foot(0, T + 0.08 * H, (z_ - 0.004) * K), f.foot(0.04 * W, T + 0.06 * H, z_ * K), f.foot(0.075 * W, T + 0.012, (z_ + 0.012) * K)], 0.007, h_))
    lines.append(fold([f.foot(0.075 * W * np.cos(g), T + top * H * 0.74, -0.018 * K + 0.09 * K * np.sin(g)) for g in np.linspace(0, 2 * np.pi, 40)], 0.012, 0.0035, 0))
    strokes(o, lines)

    # Panels. Length and height run from 0 to 1 over the side of the shoe.
    def flat(m):
        x, y, z = f.in_foot(points(m))
        return x, (y - T - spring(z) * 0.8) / (0.12 * H), (z + 0.115 * K) / (0.335 * K)

    x, v, u = flat(o)
    flank = np.maximum(np.abs(normals(o) @ SIDE), 0.18)
    y_, z__ = f.in_foot(points(o))[1:]
    n_ = look.get('laces', 5)
    c = np.broadcast_to(colour(look['upper']), (len(x), 3)).copy()
    lift = np.zeros(len(x))
    for poly, col, up in look['panels']:
        # Measured along the surface, so that edges stay crisp over the top.
        d = inside(poly, u, v) * 0.16 / flank
        k = raised(d)
        c = blend(c, col, k)
        lift += up * k - 0.0011 * np.exp(-((d + 0.0014) / 0.0014) ** 2)
        # Stitches just inside the edge.
        lift -= 0.0006 * np.exp(-((d - 0.0050) / 0.0011) ** 2)
    if look.get('stay'):  # the rows of eyelets either side of the tongue
        d = np.minimum(np.minimum(np.abs(x) - 0.020 * W, 0.047 * W - np.abs(x)), np.minimum((u - 0.42) * 0.3, (0.745 - u) * 0.3 - np.abs(x) * 0.15)) * 1.0
        d = np.where(y_ > T + 0.03, d, -1)
        k = raised(d)
        c = blend(c, look['stay'], k)
        lift += 0.0024 * k - 0.0011 * np.exp(-((d + 0.0014) / 0.0014) ** 2)
        for z_ in np.linspace(0.107, 0.052, n_):
            hole = np.hypot(np.abs(x) - 0.031 * W, z__ - z_ * K)
            c = blend(c, '#1c1a2a', raised(0.0036 - hole, 0.0012) * k)
    push(o, lift)
    tint(o, c)

    s = tree(o)
    lace = []
    tongue = limb('tongue', [(*f.foot(0, T + 0.066 * H, 0.090 * K), 0.024 * W, 0.010, 3.2), (*f.foot(0, T + 0.096 * H, 0.058 * K), 0.030 * W, 0.011, 3.2), (*f.foot(0, T + (top + 0.012) * H, 0.050 * K), 0.036 * W, 0.012, 3.2), (*f.foot(0, T + (top + 0.040) * H, 0.058 * K), 0.036 * W, 0.010, 3.2)], FORE, 24, 40, 0.010)
    tongue = tint(weld([tongue], 'tongue.l', 0.0026, 3), look.get('tongue', look['upper']))
    both_ = join([copy(o, 'a'), copy(tongue, 'b')], 'c')
    s = tree(both_)

    def above(p):
        out = []
        for q in to_blender(p):
            hit, n, *_ = s.ray_cast(Vector(q) + Vector((0, 0, 0.3)), Vector((0, 0, -1)))
            out.append(np.r_[np.array(hit), np.array(n)])
        out = np.array(out)
        return from_blender(out[:, :3]), from_blender(out[:, 3:])

    zs = np.linspace(0.107, 0.052, n_)
    for i, z_ in enumerate(zs):
        g = np.linspace(-1, 1, 15)
        for a in (0,) if look.get('bars') else (-1, 1):
            z1 = z_ + a * g * 0.0050
            p, n = above(f.foot(0, 0, 0) + SIDE * (g * 0.033 * W)[:, None] + FORE * (z1 * K)[:, None])
            lift_ = 0.0034 * np.cos(g * np.pi / 2) ** 0.4 + 0.0006
            lace.append(ribbon('lace', p + n * lift_[:, None], n, 0.0092, 0.0058))
    way = above(f.foot(0, 0, 0.047 * K)[None])[0]
    knot = way[-1]
    for a in (1, -1):  # the bow
        g = np.linspace(0, np.pi * 1.9, 22)
        loop = np.stack([a * (0.005 + 0.027 * np.sin(g / 2) ** 1.0 * (1 - 0.25 * np.cos(g))), 0.012 - 0.018 * np.sin(g / 2) - 0.010 * np.sin(g), 0.018 + 0.014 * np.sin(g / 2)], 1)
        pts = knot + loop[:, :1] * SIDE + loop[:, 1:2] * Y + loop[:, 2:] * FORE
        lace.append(limb('bow', np.c_[pts, np.full((22, 2), 0.0034), np.full(22, 2.2)], Y, 26, 12, 0.003))
    bpy.data.objects.remove(both_)
    laces = tint(join(lace, 'laces.l'), look['lace'])
    return [mid, tread, o, tongue, laces]


# ----------------------------------------------------------------- Faces
class Face:
    """A head measured in its own height: 0 is the chin and 1 the crown."""

    def __init__(self, size, chin, forward=0.0):
        self.S, self.chin, self.z = size, chin, forward

    def at(self, u, v, w=0.0):
        return np.stack(np.broadcast_arrays(np.asarray(u, float) * self.S, self.chin + np.asarray(v, float) * self.S, self.z + np.asarray(w, float) * self.S), -1)

    def of(self, p):
        return p[:, 0] / self.S, (p[:, 1] - self.chin) / self.S, (p[:, 2] - self.z) / self.S

    def skull(self, rows, neck, voxel=0.0030):
        """rows: height, half width, half depth, forward, squareness."""
        S = self.S
        a = loft('skull', [(self.at(0, y, f), X, Z, w * S, d * S, n) for y, w, d, f, n in curve(rows, 70)], 84)
        b = limb('neck', neck, rows=20, k=44, ends=0.01)
        self.o = weld([a, b], 'head', voxel, 5)
        return self.o

    def sculpt(self, blobs):
        """blobs: (across, up, half width, half height, how far out), on both
        sides when not in the middle."""
        p = points(self.o)
        u, v, w = self.of(p)
        front = step(w, 0.02, 0.22)
        z = np.zeros(len(p))
        for a, b, ra, rb, d in blobs:
            for s in (1, -1) if a else (1,):
                z += d * np.exp(-(((u - s * a) / ra) ** 2) - ((v - b) / rb) ** 2)
        p[:, 2] += z * front * self.S
        place(self.o, p)
        self.t = tree(self.o)

    def grow(self, parts, voxel=0.0030):
        """Adds shapes such as ears to the head."""
        self.o = weld([self.o, *parts], 'head', voxel, 3)
        self.t = tree(self.o)

    def ear(self, s, at=(0.385, 0.40, -0.03), size=(0.055, 0.105)):
        c = self.at(at[0] * s, at[1], at[2])
        out = unit([0.80 * s, 0, -0.60])
        ax = np.array([unit(np.cross(Y, out)), Y, out])
        S = self.S
        g = np.linspace(-1, 1, 14)
        rows = [(*(c + Y * size[1] * S * t + out * 0.028 * S * (0.3 + 0.7 * step(t, -1, 0.6)) + ax[0] * 0.012 * S * t), size[0] * S * np.sqrt(max(1 - t * t * 0.96, 0.02)) * (0.80 + 0.2 * t), 0.030 * S * np.sqrt(max(1 - t * t * 0.96, 0.02)), 2.2) for t in g]
        o = limb('ear', rows, out, 24, 28)
        return o

    def carve_ear(self, s, at=(0.385, 0.40, -0.03), size=(0.055, 0.105)):
        c = self.at(at[0] * s, at[1], at[2])
        out = unit([0.80 * s, 0, -0.60])
        x = unit(np.cross(Y, out))
        S = self.S
        g = np.linspace(-0.4, np.pi * 1.25, 16)
        fr = s * -1
        ring = [c + out * 0.07 * S + x * fr * -np.cos(q) * size[0] * S * 0.55 + Y * np.sin(q) * size[1] * S * 0.62 + Y * 0.012 * S for q in g]
        return [{'at': ring, 'w': 0.0042, 'h': 0.0052, 'kind': 'cut', 'taper': 0.3}]

    def patch(self, u, low, high, colours, lift, thick=0.0, rows=8, dome=0.0, name='feature'):
        """A shape on the face between two outlines, `low` and `high`, at the
        places `u` across. `colours(u, v)` gives its colour. Lifts are in metres."""
        u, low, high = (np.asarray(q, float) for q in np.broadcast_arrays(u, low, high))
        k = np.linspace(0, 1, rows)[:, None]
        v = low * (1 - k) + high * k
        uu = np.broadcast_to(u, v.shape)
        far = self.at(uu.ravel(), v.ravel(), 2)
        p = []
        for q in to_blender(far):
            hit, *_ = self.t.ray_cast(Vector(q), Vector((0, 1, 0)))
            p.append(from_blender(hit)[0] if hit is not None else [np.nan] * 3)
        p = np.array(p)
        n = len(u)
        g = np.linspace(0, np.pi, n)
        edge = (np.sin(np.linspace(0, np.pi, rows))[:, None] ** 0.5 * np.sin(g)[None] ** 0.35).ravel()
        up = lift + dome * edge
        c = colours(uu.ravel(), v.ravel()) if callable(colours) else np.broadcast_to(colour(colours), (len(p), 3))
        verts, faces, cols = p + up[:, None] * Z, grid_faces(rows, n, False), c
        if thick:  # sides, so that it is a solid piece
            m = len(verts)
            verts = np.r_[verts, p + (lift - thick) * Z]
            cols = np.r_[cols, c]
            rim = [*range(n), *((np.arange(1, rows) * n + n - 1).tolist()), *(((rows - 1) * n + np.arange(n - 2, -1, -1)).tolist()), *((np.arange(rows - 2, 0, -1) * n).tolist())]
            faces = faces + [(a, b, b + m, a + m) for a, b in zip(rim, rim[1:] + rim[:1])]
        o = mesh(name, verts, faces)
        nn = normals(o)[: len(p)]
        if nn[:, 2].mean() < 0:
            o.data.flip_normals()
        return tint(o, cols)

    # ---- Eyes, brows and mouths
    def eye(self, s, c=(0.165, 0.43), w=0.098, up=0.070, down=0.060, cant=0.012, iris=0.058, look=(0.0, 0.004), col=('#5a3216', '#a5642c'), white='#f7f3ee', lash='#120c0c', lid=0.0, pupil=0.52, lashes=1.0):
        """An open eye. `lid`: how far the upper lid hangs, 0 to 1."""
        n = 34
        k = np.linspace(-1, 1, n)
        U = lambda k: s * (c[0] + k * w)
        hi = lambda k: c[1] + cant * k + up * (1 - np.abs(k + 0.06 * (1 - k * k)) ** 2.5) ** 0.72 * (1 - 0.10 * k)
        lo = lambda k: c[1] + cant * k - down * (1 - np.abs(k) ** 2.2) ** 0.80 * (1 + 0.10 * k)
        top = lambda k: np.minimum(hi(k), hi(k) * (1 - lid) + lid * lo(k))
        shade = lambda u, v: blend(np.broadcast_to(colour(white), (len(u), 3)), '#a99fb4', step(v, c[1] + up * (0.45 - 1.6 * lid), c[1] + up * (1 - 1.4 * lid)) * 0.75)
        out = [self.patch(U(k), lo(k), top(k), shade, 0.0010, dome=0.0016, rows=10)]
        cx, cy = c[0] + look[0] * s, c[1] + look[1]
        dark, light = colour(col[0]), colour(col[1])

        def disc(r, ry, paint, lift, cx=cx, cy=cy, rows=12, m=26):
            a = np.linspace(-0.999, 0.999, m)
            kk = np.clip((cx + a * r - c[0]) / w, -0.98, 0.98)
            h = ry * np.sqrt(1 - a * a)
            l, t = np.maximum(cy - h, lo(kk) + 0.002), np.minimum(cy + h, top(kk) - 0.001)
            t = np.maximum(t, l + 0.0005)
            return self.patch(s * (c[0] + kk * w), l, t, paint, lift, dome=0.0016, rows=rows)

        def ring(u, v):
            q = np.hypot((u * s - cx) / iris, (v - cy) / (iris * 1.12))
            b = blend(np.broadcast_to(dark, (len(u), 3)), light, step((cy - v) / iris, -0.35, 0.85))
            b = blend(b, dark * 0.30, step(q, 0.80, 0.97))
            return blend(b, '#0b0709', step(-q, -pupil - 0.05, -pupil + 0.05))

        out.append(disc(iris, iris * 1.12, ring, 0.0018, rows=22, m=40))
        out.append(disc(iris * 0.30, iris * 0.34, '#ffffff', 0.0025, cx - 0.018 * s * s, cy + iris * 0.46, 6, 12))
        out.append(disc(iris * 0.15, iris * 0.17, '#e8f1ff', 0.0025, cx + 0.022, cy - iris * 0.46, 5, 10))
        # The upper lid with its lashes, heavier outside, and a thin lower line.
        a = np.linspace(-1.02, 1.10, 36)
        b = np.clip(a, -0.995, 0.995)
        ex = np.where(a > 0.995, (a - 0.995), 0)
        y = top(b) + ex * 0.20 * lashes
        t = (0.010 + 0.013 * step(a, -0.9, 0.8)) * np.clip((1.12 - a) / 0.22, 0.05, 1) * np.clip((a + 1.04) / 0.2, 0.1, 1)
        out.append(self.patch(U(a), y - t * 0.30, y + t * 0.85, lash, 0.0042, 0.0034, rows=5, dome=0.0010))
        a = np.linspace(-0.55, 0.97, 24)
        y = lo(a)
        t = 0.0045 * np.sin(np.linspace(0.25, np.pi, 24))
        out.append(self.patch(U(a), y - t, y + t * 0.4, blend(np.broadcast_to(colour(lash), (24 * 3, 3)), '#5a3030', 0.4)[0], 0.0022, 0.0014, rows=3))
        return out

    def arc(self, s, c, w, high, t, col, lift=0.0036):
        """A closed, happy eye."""
        k = np.linspace(-1, 1, 30)
        y = c[1] - high * 0.35 + high * (1 - k * k)
        th = t * (0.35 + 0.65 * np.sin(np.linspace(0.1, np.pi - 0.1, 30)))
        return [self.patch(s * (c[0] + k * w), y - th, y + th, col, lift, 0.0030, rows=5, dome=0.0012)]

    def brow(self, s, line, t, col, lift=0.0046):
        """line: (across, up) from the nose outwards."""
        q = curve(line, 26)
        g = np.linspace(0, 1, 26)
        th = t * (0.75 + 0.25 * step(g, 0.0, 0.25)) * (1 - 0.72 * step(g, 0.45, 1.0))
        return self.patch(s * q[:, 0], q[:, 1] - th, q[:, 1] + th * 0.9, col, lift, 0.0044, rows=6, dome=0.0018)

    def smile(self, c, w, deep, bend, teeth=0.42, inside='#4a1118', tongue='#d8606a', lean=0.0, white='#fbf8f4', edge='#3a1712'):
        """An open, laughing mouth. Returns its pieces and its outline."""
        k = np.linspace(-1, 1, 44)
        top = c[1] + bend * k * k + lean * k
        low = top - deep * np.clip(1 - np.abs(k) ** 2.3, 0, 1) ** 0.62
        U = c[0] + k * w
        out = [self.patch(U, low, top, inside, 0.0010, rows=9)]
        a = np.abs(k) < 0.70
        m = lambda q: np.clip(1 - (k[a] / 0.70) ** 2, 0, 1) ** 0.5 * q
        out.append(self.patch(U[a], low[a] + 0.003, low[a] + m(deep * 0.36) + 0.0035, tongue, 0.0016, rows=5, dome=0.0016))
        a = np.abs(k) < 0.93
        t = np.maximum(low[a] + 0.004, top[a] - deep * teeth * (1 - 0.35 * np.abs(k[a]) ** 3))

        def pearly(u, v):
            gap = np.abs(((u - c[0]) / w * 3.6 + 100.5) % 1 - 0.5)
            return blend(np.broadcast_to(colour(white), (len(u), 3)), '#cfc4c4', step(-gap, -0.055, -0.01) * 0.55)

        out.append(self.patch(U[a], t, top[a], pearly, 0.0022, 0.0014, rows=7, dome=0.0012))
        g = np.linspace(-1.05, 1.05, 48)
        b = np.clip(g, -1, 1)
        y = c[1] + bend * g * g + lean * g
        th = 0.0062 * (0.55 + 0.45 * np.abs(b))
        out.append(self.patch(c[0] + g * w, y - th * 0.5, y + th, edge, 0.0030, 0.0022, rows=4))
        return out, np.stack([U, top], 1), np.stack([U, low], 1)

    def lip_line(self, pts, t, col, lift=0.0024):
        """A closed mouth: one drawn line, thicker in the middle."""
        q = curve(pts, 40)
        th = t * (0.30 + 0.70 * np.sin(np.linspace(0.05, np.pi - 0.05, 40)) ** 0.7)
        return self.patch(q[:, 0], q[:, 1] - th, q[:, 1] + th, col, lift, 0.0016, rows=4)


def named(objs, bone, name='feature'):
    """Joins pieces of a face that one bone moves."""
    o = join(objs, f'{name}.{bone}')
    return o


def both(parts):
    """The right-hand partner of every left-hand part."""
    out = []
    for o in parts:
        m = mirror(o, o.name.rsplit('.', 1)[0] + '.r')
        out.append(m)
    return parts + out


def weave(strands, name, voxel=None):
    o = join(strands, name)
    return weld([o], name, voxel, 1) if voxel else o
