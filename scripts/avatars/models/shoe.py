"""A chunky trainer. Its sole stands on y = 0, the toe points to +z and it is about 0.36 long."""
from sculpt import *


def _print(p, grow=0.0):
    """The outline of the foot seen from above."""
    z = p[:, 2] - 0.03
    half = 0.076 + 0.014 * step(-0.05, 0.11, z) - 0.01 * step(0.02, -0.1, z)
    x = np.abs(p[:, 0]) - half
    r = 0.07
    q = np.stack([x + r, np.abs(z) - 0.178 + r], -1)
    return length(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r - grow


def sole(p):
    y = p[:, 1]
    lift = 0.012 * step(0.1, 0.22, p[:, 2]) ** 2
    d = smax(_print(p, 0.004 + 0.006 * bump(y - 0.03, 0.03)), np.abs(y - 0.031 - lift * 0.5) - 0.031 + lift * 0.4, 0.014)
    d = d + 0.0028 * bump(y - 0.042, 0.0032)
    toe = 0.0026 * step(0.1, 0.13, p[:, 2]) * bump(y - 0.022, 0.012) * np.sin(p[:, 0] * 260)
    return d + toe + 0.004 * step(0.006, 0.0, y) * (np.sin(p[:, 2] * 170) > 0.3)


def _top(p):
    """How high the upper stands along the foot."""
    return np.interp(p[:, 2], [-0.15, -0.1, -0.03, 0.03, 0.1, 0.16, 0.22], [0.2, 0.205, 0.195, 0.168, 0.118, 0.098, 0.06])


def upper(p):
    y = p[:, 1]
    lean = np.clip((y - 0.05) / 0.16, 0, 1)
    side = _print(p, -0.004 - 0.022 * lean**1.6)
    d = smax(side, (y - _top(p)) * 0.86, 0.05)
    d = smax(d, 0.03 - y, 0.004)
    # The collar is padded and the ankle goes down inside it.
    hole = capsule(p, (0, 0.17, -0.062), (0, 0.32, -0.075), 0.05)
    d = smax(d, -hole, 0.022)
    d = umin(d, ring(turn(p, (0, 0.17, -0.06), x=0.14), (0, 0.17, -0.06), 0.05, 0.0145, 1.2), 0.02)
    for q in panels(p):
        d = d + 0.003 * bump(q, 0.004)
    return d + 0.0012 * noise(p, 30, 5)


def panels(p):
    """Seams: the toe cap, the eyelet strip, the heel."""
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    cap = z - 0.112 + 0.35 * x + 0.25 * (0.09 - y)
    eyelets = np.where(z < 0.12, x - 0.036 - 0.1 * np.clip(0.1 - z, 0, 0.1), 9)
    heel = np.where(y < 0.175, z + 0.085 - 0.25 * (y - 0.06), 9)
    return cap, eyelets, heel


def tongue(p):
    q = turn(p, (0, 0.17, 0.01), x=-0.62)
    d = box(q, (0, 0.19, 0.012), (0.036, 0.062, 0.011), 0.01)
    return d + 0.002 * bump(np.abs(q[:, 0]) - 0.027, 0.003)


def laces(p):
    d = np.full(len(p), 9, F)
    for i in range(5):
        t = i / 4
        z = 0.09 - 0.095 * t
        y = float(np.interp(z, [-0.03, 0.03, 0.1], [0.207, 0.177, 0.128]))
        m = p * v3(1 if i % 2 else -1, 1, 1)
        d = np.minimum(d, capsule(m, (-0.04, y - 0.006, z), (0.0, y + 0.006, z + 0.006), 0.0066))
        d = np.minimum(d, capsule(m, (0.0, y + 0.006, z + 0.006), (0.04, y - 0.006, z + 0.012), 0.0066))
    a = np.stack([np.abs(p[:, 0]), p[:, 1], p[:, 2]], -1)
    d = np.minimum(d, line(a, [(0.0, 0.212, 0.008), (0.022, 0.222, 0.018), (0.032, 0.206, 0.034), (0.012, 0.203, 0.026)], 0.0055))
    return np.minimum(d, line(a, [(0.004, 0.21, 0.012), (0.018, 0.19, 0.055), (0.026, 0.172, 0.07)], 0.005))


def bolt(p):
    """A zigzag on each side, below zero inside it."""
    z, y = p[:, 2] + 0.012, p[:, 1] - 0.098
    a = np.abs(y - 0.55 * z - 0.012 * np.sign(z)) - 0.013 * np.clip(1 - np.abs(z) / 0.075, 0, 1)
    return np.maximum(a, np.abs(z) - 0.07)


def shoe(p):
    return np.minimum(np.minimum(sole(p), upper(p)), np.minimum(tongue(p), laces(p)))


def shoe_paint(colours):
    """`colours`: sole, body, panel, cap, laces, bolt."""
    c = {k: rgb(v) for k, v in colours.items() if isinstance(v, str)}
    lit = colours.get('lit', 0)

    def paint(p, n):
        ds, du, dt, dl = sole(p), upper(p), tongue(p), laces(p)
        cap, eyelets, heel = panels(p)
        out = np.where(((cap > 0) | (heel < 0))[:, None], c['cap'], c['body'])
        out = np.where(((eyelets < 0) & (cap < 0))[:, None], c['panel'], out)
        side = np.abs(n[:, 0]) > 0.35
        out = mix(out, c['bolt'], (1 - step(-0.0015, 0.0015, bolt(p))) * side * (cap < 0))
        stitch = np.minimum(np.abs(cap + 0.009), np.abs(eyelets - 0.008))
        dash = np.sin((p[:, 0] + p[:, 1] + p[:, 2]) * 420) > -0.2
        out = mix(out, c['laces'], bump(stitch, 0.0016) * dash * 0.6)
        collar = (p[:, 1] > 0.178) & (p[:, 2] < 0.0)
        out = np.where(collar[:, None], c['panel'], out)
        out = out * (1 + 0.1 * cloudy(p, 40, 2))[:, None]
        rough = np.full(len(p), 0.5, F)
        m = np.argmin([ds, du, dt, dl], 0)
        out = np.where((m == 0)[:, None], c['sole'] * (1 - 0.1 * bump(p[:, 1] - 0.042, 0.006))[:, None], out)
        out = np.where((m == 2)[:, None], c['panel'], out)
        out = np.where((m == 3)[:, None], c['laces'] * (0.92 + 0.08 * np.sin((p[:, 0] + p[:, 2]) * 1400))[:, None], out)
        rough = np.where(m == 3, 0.85, np.where(m == 0, 0.55, rough))
        glow = None
        if lit:
            hot = np.clip(out[:, 0] - out[:, 1] * 1.6, 0, 1)
            glow = out * (hot * lit)[:, None]
        return Paint(out, rough, 0, glow)

    return paint


def shoe_at(x, z, size, colours, m=1, out=0.0):
    """The same trainer, set down at x and turned out a little."""

    def at(p):
        q = turn(p, (x * m, 0, z), y=-out * m)
        return ((q - v3(x * m, 0, z)) / size * v3(m, 1, 1)).astype(F)

    paint = shoe_paint(colours)
    lo = (x * m - 0.13 * size, -0.02, z - 0.19 * size)
    hi = (x * m + 0.13 * size, 0.27 * size, z + 0.25 * size)
    return lambda p: shoe(at(p)) * size, lambda p, n: paint(at(p), n * v3(m, 1, 1)), lo, hi
