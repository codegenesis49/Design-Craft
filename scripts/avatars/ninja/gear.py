"""Gloves, boots, belt, pockets and straps. Each is modelled on its own."""
import numpy as np

from kit import box, curve, join, limb, loft, mirror, on, points, ribbon, rng, soften, step, strokes, tree, unit, weld
from shape import ANKLE, ELBOW, HAND, HIP, KNEE, WRIST

X, Y, Z = np.eye(3)
# The left hand: along the fingers, out of its back, towards the thumb.
ALONG = unit(HAND)
BACK = unit(np.array([0.72, 0.69, 0.0]) - ALONG * (ALONG @ np.array([0.72, 0.69, 0.0])))
# Hero hands: a little larger than life, like the boots.
BIG = 1.2
THUMB = unit(np.cross(ALONG, BACK))
if THUMB[2] < 0:
    THUMB = -THUMB


def h(a, b, t):
    """A place in the hand: along, out of the back, towards the thumb."""
    return WRIST + (ALONG * a + BACK * b + THUMB * t) * BIG


# Where each finger starts, how long it is, how thick, how it fans out.
FINGERS = [('index', 0.098, 0.036, 0.086, 0.0164, 0.10), ('middle', 0.103, 0.012, 0.094, 0.0170, 0.02), ('ring', 0.099, -0.012, 0.086, 0.0164, -0.05), ('little', 0.089, -0.035, 0.068, 0.0150, -0.14)]


def finger_line(base, t, length, fan):
    """The three joints and the tip, resting in a slight curl."""
    p, bend, out = h(base, 0.001, t), 0.12, []
    out.append(p)
    for part, turn in ((0.42, 0.16), (0.32, 0.26), (0.26, 0.22)):
        d = unit(ALONG * np.cos(bend) - BACK * np.sin(bend) + THUMB * fan)
        p = p + d * length * part
        out.append(p)
        bend += turn
    return np.array(out)


def thumb_line():
    a = h(0.030, -0.008, 0.036)
    b = a + unit(ALONG * 0.62 - BACK * 0.28 + THUMB * 0.72) * 0.055
    c = b + unit(ALONG * 0.86 - BACK * 0.30 + THUMB * 0.36) * 0.043
    d = c + unit(ALONG * 0.95 - BACK * 0.32 + THUMB * 0.12) * 0.031
    return np.array([a, b, c, d])


def glove():
    parts = [
        limb('palm', [(*h(-0.035, 0, 0), 0.042, 0.036, 3.0), (*h(0.005, 0, 0), 0.042, 0.033, 3.2), (*h(0.05, 0.002, 0.002), 0.060, 0.031, 3.6), (*h(0.098, 0.002, 0), 0.060, 0.025, 3.6)], BACK, 24, 40, 0.008),
        limb('heel', [(*h(0.02, -0.012, 0.022), 0.019, 0.021, 2.4), (*h(0.055, -0.014, 0.034), 0.017, 0.019, 2.4)], BACK, 10, 20, 0.012),
    ]
    for _, base, t, length, r, fan in FINGERS:
        q = finger_line(base, t, length, fan)
        rows = [(*(q[0] - ALONG * 0.02), r, r, 3.0), (*q[0], r * 1.02, r * 1.05, 3.0)]
        for i, k in ((1, 1.0), (2, 0.95), (3, 0.86)):
            rows += [(*((q[i - 1] + q[i]) / 2), r * k * 0.98, r * k, 3.0), (*q[i], r * k, r * k * 1.03, 3.0)]
        parts.append(limb('finger', rows, BACK, 30, 20, 0.005))
    q = thumb_line()
    parts.append(limb('thumb', [(*(q[0] - THUMB * 0.012), 0.020, 0.020, 2.6), (*q[1], 0.0197, 0.0197, 2.8), (*q[2], 0.0185, 0.018, 3.0), (*q[3], 0.016, 0.015, 3.0)], BACK, 24, 20, 0.006))
    o = weld(parts, 'glove.l', 0.0021, 4)
    lines = []
    for _, base, t, length, r, fan in FINGERS:
        q = finger_line(base, t, length, fan)
        for j in (1, 2):  # creases over and under each knuckle
            for s in (1, -1):
                c = q[j] + BACK * r * s
                lines.append({'at': [c - THUMB * r, c, c + THUMB * r], 'w': 0.0026, 'h': 0.0016, 'kind': 'cut'})
    for k, a in enumerate((0.012, 0.022)):
        lines.append({'at': [h(a, 0.03, -0.034), h(a + 0.003, 0.034, 0), h(a, 0.03, 0.034)], 'w': 0.004, 'h': 0.0022, 'kind': 'fold'})
    strokes(o, lines)
    # A guard over the knuckles, in one piece for each finger.
    pads = []
    for _, base, t, length, r, fan in FINGERS:
        pads.append(box('pad', h(base - 0.004, 0.0245, t), (0.0258, 0.036, 0.013), (THUMB, ALONG, BACK), 4))
    pads.append(box('plate', h(0.055, 0.028, 0.002), (0.079, 0.062, 0.012), (THUMB, ALONG, BACK), 4.5))
    guard = weld(pads, 'guard.l', 0.0018, 3)
    return [o, guard]


def around(a, b, front, t, r, n=48):
    d = unit(b - a)
    x = unit(np.cross(front, d))
    z = np.cross(d, x)
    g = np.linspace(0, 2 * np.pi, n)
    return a + (b - a) * t + r * (np.cos(g)[:, None] * z + np.sin(g)[:, None] * x)


def band(name, surface, line, width, thick, lift):
    """A closed strap that hugs what it goes round."""
    p, f = on(surface, line, lift)
    k = np.r_[p[-4:-1], p, p[1:4]]
    k = np.apply_along_axis(lambda q: np.convolve(q, np.ones(5) / 5, 'same'), 0, k)[3:-3]
    k[-1] = k[0]
    return ribbon(name, k, f, width, thick)


def bracer():
    """A shaped forearm guard, its plate and two straps."""
    a, b = ELBOW, WRIST
    d = unit(b - a)
    out = BACK
    rows = [(*(a + (b - a) * t), r, r * 1.02, n) for t, r, n in ((0.40, 0.074, 3.4), (0.50, 0.072, 3.6), (0.75, 0.063, 3.6), (0.97, 0.054, 3.4), (1.02, 0.053, 3.2))]
    o = weld([limb('bracer', rows, out, 30, 48, 0.004)], 'bracer.l', 0.0034, 2)
    lines = [{'at': around(a, b, out, t, 0.08), 'w': 0.004, 'h': 0.004, 'kind': 'cut', 'taper': 0} for t in (0.47, 0.95)]
    strokes(o, lines)
    s = tree(o)
    plate = limb('plate', [(*(a + (b - a) * t + out * r), w, 0.012, 4.0) for t, r, w in ((0.50, 0.071, 0.036), (0.6, 0.070, 0.043), (0.8, 0.062, 0.038), (0.92, 0.056, 0.026))], out, 24, 36, 0.006)
    plate = weld([plate], 'plate.l', 0.0026, 3)
    strokes(plate, [{'at': [a + (b - a) * 0.52 + out * 0.09, a + (b - a) * 0.9 + out * 0.08], 'w': 0.006, 'h': 0.004, 'kind': 'ridge', 'taper': 0.2}])
    straps = [band('strap', s, around(a, b, out, t, 0.08), 0.017, 0.006, 0.003) for t in (0.585, 0.835)]
    return [o, plate, join(straps, 'armstraps.l')]


# ------------------------------------------------------------------- Boots
TOE_OUT = 0.13
FORE = np.array([np.sin(TOE_OUT), 0, np.cos(TOE_OUT)])
SIDE = np.array([np.cos(TOE_OUT), 0, -np.sin(TOE_OUT)])


def foot(x, y, z):
    return np.array([ANKLE[0], 0, ANKLE[2]]) + SIDE * x + Y * y + FORE * z


def outline(name, rows, k=64):
    """Flat outlines stacked up: height, middle, half width, half length."""

    def shape(v):
        # Narrow at the heel, broad at the ball, a little rounder inside.
        q = v - foot(0, 0, 0)
        z = q @ FORE
        x = q @ SIDE
        w = 1 + 0.10 * step(z, -0.02, 0.12) - 0.10 * step(-z, 0.02, 0.12)
        return v + ((w - 1) * x)[..., None] * SIDE

    return loft(name, [(foot(0, y, m), SIDE, FORE, w, l, n) for y, m, w, l, n in rows], k, wrap=shape)


def boot():
    top = 0.262
    sole = outline('sole', [(0.0, 0.052, 0.080, 0.160, 4.0), (0.006, 0.052, 0.086, 0.167, 4.0), (0.028, 0.052, 0.087, 0.168, 4.0), (0.040, 0.052, 0.086, 0.166, 4.0), (0.046, 0.052, 0.080, 0.160, 4.0)])
    sole = weld([sole], 'sole.l', 0.0032, 2)
    cuts = []
    for z in np.arange(-0.10, 0.22, 0.026):
        if -0.0 < z < 0.03:
            continue
        cuts.append({'at': [foot(-0.10, 0.006, z), foot(-0.05, -0.002, z), foot(0.05, -0.002, z), foot(0.10, 0.006, z)], 'w': 0.0055, 'h': 0.010, 'kind': 'cut', 'taper': 0})
        for s in (1, -1):
            cuts.append({'at': [foot(0.1 * s, 0.0, z), foot(0.1 * s, 0.019, z)], 'w': 0.005, 'h': 0.007, 'kind': 'cut', 'taper': 0.2})
    strokes(sole, cuts)
    ring = [foot(0.12 * np.cos(g), 0.032, 0.052 + 0.21 * np.sin(g)) for g in np.linspace(0, 2 * np.pi, 80)]
    strokes(sole, [{'at': ring, 'w': 0.003, 'h': 0.004, 'kind': 'cut', 'taper': 0}])

    upper = [
        limb('vamp', [(*foot(0, 0.066, 0.186), 0.066, 0.034, 3.4), (*foot(0, 0.078, 0.14), 0.077, 0.046, 3.6), (*foot(0, 0.094, 0.08), 0.077, 0.062, 3.6), (*foot(0, 0.112, 0.02), 0.076, 0.078, 3.6), (*foot(0, 0.12, -0.04), 0.074, 0.084, 3.6)], Y, 30, 48, 0.014),
        limb('shaft', [(*foot(0, 0.055, 0.0), 0.076, 0.096, 3.8), (*foot(0, 0.12, -0.002), 0.077, 0.096, 3.8), (*foot(0, 0.19, -0.002), 0.082, 0.096, 4.0), (*foot(0, top, -0.002), 0.090, 0.103, 4.0)], FORE, 26, 48, 0.006),
    ]
    o = weld(upper, 'boot.l', 0.0042, 6)
    lines = []
    for z, y, hh in ((0.088, 0.15, 0.007), (0.062, 0.178, 0.007), (0.05, 0.205, 0.005)):
        lines.append({'at': [foot(-0.085, y - 0.03, z - 0.05), foot(0, y + 0.01, z + 0.04), foot(0.085, y - 0.03, z - 0.05)], 'w': 0.012, 'h': hh})
    lines.append({'at': [foot(-0.07, 0.17, -0.11), foot(0, 0.155, -0.12), foot(0.07, 0.17, -0.11)], 'w': 0.012, 'h': 0.006})
    strokes(o, lines)
    seams = [
        {'at': [foot(0.10 * s, 0.05, 0.03), foot(0.09 * s, 0.10, 0.045), foot(0.075 * s, 0.135, 0.07), foot(0.0, 0.158, 0.085)], 'w': 0.004, 'h': 0.004, 'kind': 'seam', 'taper': 0} for s in (1, -1)
    ]
    seams.append({'at': [foot(0, 0.05, -0.12), foot(0, 0.26, -0.12)], 'w': 0.005, 'h': 0.004, 'kind': 'seam', 'taper': 0})
    strokes(o, seams)
    s = tree(o)
    # Toe cap and heel guard follow the boot closely.
    cap = []
    for z in np.linspace(0.108, 0.208, 12):
        r = 0.085
        cap.append([foot(r * np.cos(g) * 1.2, 0.045 + r * np.sin(g) * 1.1, z) for g in np.linspace(-0.05, np.pi + 0.05, 32)])
    from kit import grid_faces, mesh, bake_down

    def plate(name, grid, thick):
        g = np.array(grid)
        p, _ = on(s, g.reshape(-1, 3), 0.002)
        m = mesh(name, p, grid_faces(len(g), g.shape[1], False))
        k = m.modifiers.new('t', 'SOLIDIFY')
        k.thickness, k.offset = thick, 1
        c = m.modifiers.new('b', 'BEVEL')
        c.width, c.segments, c.limit_method, c.angle_limit = 0.0025, 3, 'ANGLE', 0.9
        m = bake_down(m)
        # The thick side has to be the outer one.
        if (np.linalg.norm(points(m) - foot(0, 0.07, 0.05), axis=1).mean()) < (np.linalg.norm(p - foot(0, 0.07, 0.05), axis=1).mean()):
            m.data.flip_normals()
        return m

    toe = plate('toecap.l', cap, 0.007)
    straps = []
    for y, tilt, w in ((0.128, 0.032, 0.024), (0.222, 0.006, 0.024)):
        line = [foot(0.12 * np.cos(g), y + tilt * np.sin(g), 0.02 + 0.14 * np.sin(g)) for g in np.linspace(0, 2 * np.pi, 72)]
        straps.append(band('strap', s, line, w, 0.007, 0.004))
    for y, z, a in ((0.133, 0.03, 0.2), (0.222, 0.0, 0.0)):
        p, f = on(s, [foot(0.12, y, z)], 0.009)
        f = unit(f[0] * [1, 0, 1])
        straps.append(box('buckle', p[0], (0.030, 0.032, 0.010), (np.cross(Y, f), Y, f), 5))
    return [sole, o, toe, join(straps, 'bootstraps.l')]


# ---------------------------------------------------------- Belt and pockets
def belt(clothes):
    y = 0.945
    line = np.array([[0.24 * np.sin(g), y - 0.012 * np.cos(g), 0.18 * np.cos(g)] for g in np.linspace(0, 2 * np.pi, 97)])
    b = band('belt', tree(clothes), line, 0.050, 0.012, 0.006)
    s = tree(b)
    bits = [b]
    for x in (0.085, -0.085, 0.15, -0.15):
        for z in (1, -1):
            if z == 1 and abs(x) > 0.1:
                continue
            p, f = on(s, [[x, y, 0.2 * z]], 0.002)
            f = unit(f[0] * [1, 0, 1])
            bits.append(box('loop', p[0], (0.017, 0.064, 0.010), (np.cross(Y, f), Y, f), 5))
    strap = join(bits, 'belt')
    p, f = on(s, [[0, y - 0.012, 0.25]], 0.006)
    metal = [box('buckle', p[0], (0.064, 0.056, 0.014), n=5)]
    metal.append(box('inset', p[0] + [0, 0, 0.007], (0.040, 0.032, 0.010), n=5))
    buckle = join(metal, 'buckle')
    # Two pouches behind the hips: seen all the way through Cache Dash.
    bags = []
    for x, w in ((0.072, 0.092), (-0.072, 0.092)):
        p, f = on(s, [[x, y, -0.25]], 0.018)
        f = unit(f[0] * [1, 0, 1])
        ax = (np.cross(Y, f), Y, f)
        bags.append(box('bag', p[0] - Y * 0.012, (w, 0.082, 0.040), ax, 5, puff=0.04))
        bags.append(box('flap', p[0] + Y * 0.018 + f * 0.007, (w + 0.007, 0.040, 0.041), ax, 5))
        bags.append(box('stud', p[0] + Y * 0.004 + f * 0.029, (0.016, 0.016, 0.006), ax, 3))
    pouches = weld(bags, 'pouches', 0.0026, 2)
    return [strap, buckle, pouches]


def cargo(clothes):
    """The big thigh pocket from the artwork, with its flap and strap."""
    s = tree(clothes)
    c = HIP * 0.42 + KNEE * 0.58
    down = unit(KNEE - HIP)
    p, f = on(s, [c + [0.2, 0, 0.02]], 0.020)
    f = unit(np.array([1, 0.05, 0.12]))
    f = unit(f - down * (f @ down))
    ax = np.array([np.cross(-down, f), -down, f])
    q = p[0]
    bag = box('bag', q + down * 0.012, (0.140, 0.150, 0.056), ax, 5, 11, 44, puff=0.05)
    flap = box('flap', q - down * 0.052 + f * 0.007, (0.150, 0.056, 0.058), ax, 5, 9, 44)
    tab = box('tab', q - down * 0.030 + f * 0.034, (0.030, 0.052, 0.012), ax, 5)
    o = weld([bag], 'pocket.l', 0.003, 3)
    t = lambda u, v: q + ax[0] * u + ax[1] * v + f * 0.06
    strokes(o, [
        {'at': [t(-0.03, 0.02), t(-0.028, -0.09)], 'w': 0.005, 'h': 0.006, 'kind': 'seam', 'taper': 0.1},
        {'at': [t(0.03, 0.02), t(0.028, -0.09)], 'w': 0.005, 'h': 0.006, 'kind': 'seam', 'taper': 0.1},
        {'at': [t(-0.07, -0.045), t(-0.035, -0.055), t(0.0, -0.04)], 'w': 0.010, 'h': 0.005},
        {'at': [t(0.07, -0.02), t(0.03, -0.03), t(-0.01, -0.015)], 'w': 0.010, 'h': 0.004},
    ])
    lid = weld([flap, tab], 'lid.l', 0.003, 3)
    return [o, lid]


def harness(clothes):
    """Straps over the shoulders that cross behind."""
    s = tree(clothes)
    bits = []
    for x in (1, -1):
        way = [[0.125 * x, 0.965, 0.2], [0.122 * x, 1.10, 0.2], [0.118 * x, 1.24, 0.2], [0.128 * x, 1.40, 0.08], [0.130 * x, 1.45, -0.03], [0.110 * x, 1.33, -0.2], [0.030 * x, 1.18, -0.25], [-0.045 * x, 1.08, -0.25], [-0.125 * x, 0.965, -0.22]]
        p, f = on(s, curve(way, 90), 0.005 + 0.002 * (x > 0))
        k = np.apply_along_axis(lambda q: np.convolve(np.pad(q, 4, 'edge'), np.ones(9) / 9, 'valid'), 0, p)
        fk = np.apply_along_axis(lambda q: np.convolve(np.pad(q, 4, 'edge'), np.ones(9) / 9, 'valid'), 0, f)
        bits.append(ribbon('strap', k, unit(fk), 0.034, 0.009))
        q, g = on(s, [[0.119 * x, 1.17, 0.3]], 0.010)
        bits.append(box('slide', q[0], (0.046, 0.026, 0.012), (np.cross(Y, unit(g[0] * [1, 0, 1])), Y, unit(g[0] * [1, 0, 1])), 5))
    straps = join(bits, 'harness')
    q, g = on(s, [[0.0, 1.135, -0.3]], 0.016)
    n = unit(g[0])
    ax = np.array([np.cross(Y, n), np.cross(n, np.cross(Y, n)), n])
    r = np.sqrt(0.5)
    ax = np.array([(ax[0] + ax[1]) * r, (ax[1] - ax[0]) * r, n])
    plate = weld([box('plate', q[0], (0.070, 0.070, 0.016), ax, 5), box('gem', q[0] + n * 0.007, (0.036, 0.036, 0.012), ax, 5)], 'backplate', 0.0022, 2)
    return [straps, plate]


def both(parts):
    return parts + [mirror(o, o.name.split('.')[0] + '.r') for o in parts]
