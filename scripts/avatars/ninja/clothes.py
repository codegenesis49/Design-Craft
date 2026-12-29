"""The jacket and the trousers, with their folds and seams."""
import numpy as np

from kit import curve, limb, loft, rng, soften, step, strokes, unit, weld
from shape import ANKLE, ELBOW, HIP, KNEE, SHOULDER, WRIST, side

X, Y, Z = np.eye(3)
VOXEL = 0.005


def torso(grow=0.0):
    # y, half width, half depth, forward, how square
    rows = [
        (0.90, 0.166, 0.118, 0.000, 3.6),
        (0.97, 0.160, 0.112, 0.000, 3.6),
        (1.04, 0.168, 0.116, 0.004, 3.6),
        (1.12, 0.190, 0.130, 0.010, 3.6),
        (1.20, 0.210, 0.140, 0.012, 3.6),
        (1.27, 0.216, 0.134, 0.004, 3.4),
        (1.325, 0.196, 0.114, -0.006, 3.0),
        (1.365, 0.130, 0.092, -0.010, 2.6),
        (1.42, 0.088, 0.082, -0.008, 2.2),
    ]
    r = curve(rows, 40)
    return loft('torso', [((0, y, f), X, Z, w + grow, d + grow, n) for y, w, d, f, n in r])


def sleeve(s, grow=0.0, wide=1.0):
    a, b, c = (side(p, s) for p in (SHOULDER, ELBOW, WRIST))
    m = a * 0.45 + b * 0.55
    k = b * 0.4 + c * 0.6
    inn = np.array([0.10 * s, 1.262, a[2]])
    g = lambda r: (r * wide + grow)
    rows = [
        (*inn, g(0.064), g(0.068), 2.8),
        (*a, g(0.080), g(0.086), 3.4),
        (*m, g(0.078), g(0.080), 3.8),
        (*b, g(0.072), g(0.074), 4.0),
        (*k, g(0.069), g(0.070), 4.0),
        (*(c - (c - b) * 0.10), g(0.058), g(0.058), 3.4),
    ]
    return limb('sleeve', rows, rows=44, ends=0.012)


def along(p, a, b):
    d = b - a
    return ((p - a) @ d) / (d @ d)


def rings(a, b, front, r, spans):
    """Folds that go part of the way round a limb. Each span: how far along,
    middle angle, how far round, lean, width, height."""
    d = unit(b - a)
    x = unit(np.cross(front, d))
    z = np.cross(d, x)
    out = []
    for t, mid, wide, lean, w, h in spans:
        g = np.linspace(-1, 1, 9)
        ang = mid + g * wide / 2
        c = a + (b - a) * t + d * (lean * g + 0.35 * abs(lean) * (1 - g * g))[:, None]
        out.append({'at': c + r * (np.cos(ang)[:, None] * z + np.sin(ang)[:, None] * x), 'w': w, 'h': h})
    return out


def stack(a, b, front, r, start, end, n, h, w=0.012):
    """Cloth that has slipped down and piled up, in staggered arcs."""
    spans = []
    for i in range(n):
        t = start + (end - start) * (i + 0.5) / n
        turn = i * 2.4
        for k in range(2):
            spans.append((t + rng.normal(0, 0.012), turn + k * 3.1 + rng.normal(0, 0.25), rng.uniform(2.1, 3.0), rng.choice([-1, 1]) * rng.uniform(0.012, 0.03), w * rng.uniform(0.8, 1.2), h * rng.uniform(0.7, 1.15)))
    return rings(a, b, front, r, spans)


def jacket():
    o = weld([torso(), sleeve(1), sleeve(-1)], 'jacket', VOXEL, 9)
    lines = []
    for s in (1, -1):
        a, b, c = (side(q, s) for q in (SHOULDER, ELBOW, WRIST))
        # Round the bend of the elbow, and piled above the glove.
        lines += rings(a, b, Z, 0.09, [(0.62, 0.2, 2.6, -0.02, 0.013, 0.0075), (0.80, 0.5, 2.8, 0.018, 0.014, 0.0085), (0.95, 0.1, 2.4, -0.02, 0.013, 0.0085), (0.30, 1.6 * s, 2.0, 0.035, 0.015, 0.006), (0.45, -2.2, 2.2, 0.03, 0.014, 0.006), (0.86, 3.3, 1.8, 0.03, 0.012, 0.006)])
        lines += stack(b, c, Z, 0.08, 0.10, 0.78, 6, 0.0075)
        # Pulled from the armpit across the chest and the back.
        for f, k in ((1, 1.0), (-1, 0.9)):
            for dy, ln in ((0.0, 0.15), (-0.055, 0.12)):
                p0 = np.array([0.205 * s, 1.215 + dy, 0.13 * f])
                lines.append({'at': [p0, p0 + [-ln * 0.5 * s, 0.012, 0.02 * f], p0 + [-ln * s, 0.004 - dy * 0.3, 0.02 * f]], 'w': 0.017, 'h': 0.0055 * k})
            # Tucked in at the waist.
            for x, ln, ln2 in ((0.155, 0.11, 0.02), (0.105, 0.075, -0.012), (0.055, 0.10, 0.012)):
                p0 = np.array([x * s, 0.955, 0.13 * f])
                lines.append({'at': [p0, p0 + [ln2 * s, ln * 0.5, 0.01 * f], p0 + [ln2 * 0.6 * s, ln, 0.01 * f]], 'w': 0.013, 'h': 0.007})
        lines.append({'at': [[0.2 * s, 1.04, -0.05], [0.21 * s, 1.03, 0.03], [0.17 * s, 1.015, 0.12]], 'w': 0.014, 'h': 0.007})
        lines.append({'at': [[0.2 * s, 1.075, 0.05], [0.21 * s, 1.07, -0.03], [0.16 * s, 1.05, -0.12]], 'w': 0.014, 'h': 0.007})
    strokes(o, lines)
    soften(o, 1)
    seams = []
    for s in (1, -1):
        a, b, c = (side(q, s) for q in (SHOULDER, ELBOW, WRIST))
        d = unit(b - a)
        g = np.linspace(0, 2 * np.pi, 25)
        x = unit(np.cross(Z, d))
        z = np.cross(d, x)
        mid = a + d * 0.004
        seams.append({'at': mid + 0.1 * (np.cos(g)[:, None] * z + np.sin(g)[:, None] * x), 'w': 0.005, 'h': 0.0042, 'kind': 'seam', 'taper': 0})
        # The yoke over the shoulder blades.
        seams.append({'at': [[0, 1.245, -0.2], [0.09 * s, 1.25, -0.2], [0.185 * s, 1.275, -0.17]], 'w': 0.005, 'h': 0.004, 'kind': 'seam', 'taper': 0})
    seams.append({'at': [[0, 1.245, -0.2], [0, 1.1, -0.2], [0, 0.95, -0.2]], 'w': 0.005, 'h': 0.0036, 'kind': 'seam', 'taper': 0})
    strokes(o, seams)
    return o


def leg(s, grow=0.0):
    h, k, a = (side(p, s) for p in (HIP, KNEE, ANKLE))
    g = lambda r: r + grow
    rows = [
        (*(h + [-0.012 * s, 0.055, 0]), g(0.092), g(0.108), 3.4),
        (*(h + [0.004 * s, -0.05, 0]), g(0.100), g(0.114), 3.8),
        (*(h * 0.5 + k * 0.5 + [0.006 * s, 0, 0.004]), g(0.101), g(0.108), 4.2),
        (*k, g(0.098), g(0.102), 4.4),
        (*(k * 0.45 + a * 0.55), g(0.100), g(0.104), 4.4),
        (*(a + [0, 0.135, 0]), g(0.104), g(0.114), 4.0),
        (*(a + [0, 0.085, 0]), g(0.092), g(0.104), 3.6),
    ]
    return limb('leg', rows, rows=50, ends=0.006)


def hips(grow=0.0):
    rows = [(0.835, 0.120, 0.100, 3.0), (0.87, 0.176, 0.122, 3.4), (0.92, 0.174, 0.124, 3.6), (0.985, 0.164, 0.116, 3.6)]
    return loft('hips', [((0, y, 0), X, Z, w + grow, d + grow, n) for y, w, d, n in curve(rows, 16)])


def trousers():
    o = weld([hips(), leg(1), leg(-1)], 'trousers', VOXEL, 9)
    lines = []
    for s in (1, -1):
        h, k, a = (side(q, s) for q in (HIP, KNEE, ANKLE))
        # Creases that spread from the crotch.
        for f in (1, -1):
            for dx, dy, ht in ((0.15, 0.055, 0.0075), (0.14, 0.0, 0.0085), (0.115, -0.05, 0.007)):
                p0 = np.array([0.018 * s, 0.815, 0.12 * f])
                lines.append({'at': [p0, p0 + [dx * 0.55 * s, dy * 0.35 - 0.012, 0], p0 + [dx * s, dy, 0]], 'w': 0.014, 'h': ht})
        # Behind and beside the knee, then piled on the boot.
        lines += rings(h, k, Z, 0.13, [(0.80, 3.14, 2.6, 0.03, 0.015, 0.009), (0.92, 2.7, 2.4, -0.03, 0.015, 0.0095), (0.70, 3.5, 2.0, -0.03, 0.014, 0.006), (0.52, 0.9 * s, 1.8, 0.05, 0.016, 0.005)])
        lines += rings(k, a, Z, 0.13, [(0.06, 3.3, 2.6, 0.03, 0.015, 0.009), (0.20, 2.9, 2.0, -0.03, 0.014, 0.007), (0.10, 0.5, 1.7, 0.03, 0.015, 0.006), (0.02, -0.7, 1.7, -0.03, 0.015, 0.006), (0.30, 0.1, 2.0, 0.035, 0.015, 0.0055)])
        lines += stack(k, a, Z, 0.13, 0.36, 0.76, 5, 0.0105, 0.0145)
    strokes(o, lines)
    soften(o, 1)
    seams = []
    for s in (1, -1):
        seams.append({'at': [[0.2 * s, 0.93, 0], [0.24 * s, 0.7, 0.0], [0.26 * s, 0.5, 0.01], [0.28 * s, 0.24, -0.01]], 'w': 0.005, 'h': 0.004, 'kind': 'seam', 'taper': 0})
        # A panel over the knee.
        k = side(KNEE, s)
        for y in (0.085, -0.085):
            seams.append({'at': [k + [-0.085, y - 0.008, 0.12], k + [0, y, 0.13], k + [0.085, y - 0.008, 0.12]], 'w': 0.005, 'h': 0.004, 'kind': 'seam', 'taper': 0.15})
        # The front pocket.
        seams.append({'at': [[0.095 * s, 0.945, 0.13], [0.125 * s, 0.885, 0.13], [0.185 * s, 0.855, 0.10]], 'w': 0.005, 'h': 0.004, 'kind': 'seam', 'taper': 0})
        seams.append({'at': [[0, 0.905, -0.15], [0.1 * s, 0.90, -0.15], [0.17 * s, 0.915, -0.10]], 'w': 0.005, 'h': 0.004, 'kind': 'seam', 'taper': 0})
    seams.append({'at': [[0, 0.96, 0.15], [0.004, 0.88, 0.15], [0, 0.81, 0.12]], 'w': 0.005, 'h': 0.004, 'kind': 'seam', 'taper': 0})
    seams.append({'at': [[0, 0.96, -0.15], [0, 0.88, -0.15], [0, 0.81, -0.12]], 'w': 0.005, 'h': 0.004, 'kind': 'seam', 'taper': 0})
    strokes(o, seams)
    return o
