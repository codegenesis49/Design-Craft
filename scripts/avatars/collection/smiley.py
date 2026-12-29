"""Smiley: a big glossy smile on a small black hoodie."""
import numpy as np

from figure import ALONG, BACK, FORE, Figure, side
from parts import (
    X, Y, Z, Face, blend, both, colour, curve, fold, hand, inside, limb, loft, named, normals, points, push, raised, step, strokes, tint, trainer, tree, unit, weld,
)
from kit import place
from street import body_rows, cord_line, hoodie, trousers

F = Figure(
    'smiley', hips=0.560, spine=0.655, chest=0.775, neck=0.965, head=1.020, shoulder=(0.178, 0.892, 0.0), arm=(0.180, 0.165), hand=1.42, digits=3,
    hip=(0.092, 0.525, 0), knee=(0.118, 0.330, 0.012), ankle=(0.142, 0.125, -0.010), ball=0.108,
)
SUN, GOLD, AMBER = '#ffc814', '#ffe04a', '#f28a00'
INK = '#2a1606'
BLACK, COAL, GREY = '#23222b', '#17161d', '#34323f'
WIDE, DEEP = 0.196, 0.160

SHOE = {
    'long': 1.06, 'wide': 1.10, 'high': 1.0, 'sole': 0.056, 'collar': 0.100, 'midsole': '#ffffff', 'upper': SUN, 'lace': '#ffffff', 'tread': '#2a2833', 'tongue': BLACK, 'stay': BLACK, 'stripe': [(0.10, 0.28, BLACK)],
    'panels': [
        ([(0.80, -0.2), (1.2, -0.2), (1.2, 0.42), (0.97, 0.40), (0.86, 0.22)], BLACK, 0.0022),
        ([(-0.2, -0.2), (0.17, -0.2), (0.24, 0.30), (0.17, 0.58), (0.16, 1.2), (-0.2, 1.2)], BLACK, 0.0024),
        # Two dots and a smile.
        ([(0.28, 0.20), (0.36, 0.07), (0.46, 0.04), (0.56, 0.08), (0.62, 0.18), (0.57, 0.20), (0.52, 0.13), (0.45, 0.10), (0.38, 0.13), (0.33, 0.22)], BLACK, 0.0022),
    ],
}

R = 0.322  # of the head
MID = np.array([0, 1.278, 0.004])


def ball():
    """The head, and a face drawn on the front of it."""
    f = Face(2 * R, MID[1] - R, MID[2])
    g = np.linspace(0, np.pi, 90)
    rows = [((0, MID[1] - R * 0.965 * np.cos(t), MID[2]), X, Z, R * np.sin(t) + 0.0005, R * 0.965 * np.sin(t) + 0.0005, 2.06) for t in g]
    f.o = weld([loft('ball', rows, 160)], 'ball', 0.0050, 2)
    f.t = tree(f.o)
    o = f.o
    mouth, top, low = f.smile((0.0, 0.335), 0.270, 0.205, 0.075, 0.36, inside='#5a0f14', tongue='#ff6470', edge=INK)
    # Drawn a little off the ball, which has flat sides once it is simplified.
    out = lambda q: MID + (q - MID) * (1 + 0.0035 / R)
    p = points(o)
    u, v, w = f.of(p)
    c = blend(np.broadcast_to(colour(SUN), p.shape), GOLD, step(v, 0.50, 0.98) * 0.75)
    c = blend(c, AMBER, step(-v, -0.36, 0.0) * 0.75)
    c = blend(c, '#ff7a3c', np.exp(-(((np.abs(u) - 0.335) / 0.075) ** 2) - ((v - 0.400) / 0.055) ** 2) * step(w, 0, 0.1) * 0.65)
    tint(o, c)
    feats = [named(mouth, 'mouth')]
    k = np.linspace(-1, 1, 36)
    for s, n in ((1, 'l'), (-1, 'r')):
        cx, cy, a, b = 0.150, 0.640, 0.062, 0.108
        h = b * np.sqrt(np.clip(1 - np.abs(k) ** 2.2, 0, 1)) + 0.0006
        shade = lambda u, v: blend(np.broadcast_to(colour('#1a0d05'), (len(u), 3)), '#6a3a10', step(-v, -0.60, -0.535) * 0.8)
        eye = [f.patch(s * (cx + k * a), cy - h, cy + h, shade, 0.0020, 0.0014, rows=16, dome=0.0040)]
        for x, y, r in ((-0.016, 0.046, 0.024), (0.024, -0.044, 0.012)):
            j = np.linspace(-1, 1, 18)
            q = r * np.sqrt(np.clip(1 - j * j, 0, 1)) + 0.0004
            eye.append(f.patch(s * cx + x + j * r, cy + y - q * 1.2, cy + y + q * 1.2, '#ffffff', 0.0068, rows=7))
        feats.append(named(eye, f'eye.{n}'))
        feats.append(named(f.arc(s, (cx, cy - 0.01), 0.088, 0.100, 0.021, INK, 0.0040), f'joy.{n}'))
        feats.append(named([f.brow(s, [(0.062, 0.782), (0.125, 0.822), (0.200, 0.842), (0.268, 0.815)], 0.0190, INK)], f'brow.{n}'))
    feats.append(named([f.lip_line([(-0.150, 0.225), (-0.080, 0.292), (0, 0.312), (0.080, 0.292), (0.150, 0.225)], 0.0165, INK, 0.0040)], 'glum'))
    for e in feats:
        place(e, out(points(e)))
    return [o, *feats]


def print_on(p, c):
    """The same smile, printed large on the back."""
    x, y, back = p[:, 0], p[:, 1], p[:, 2] < -0.04
    m = np.array([0, 0.745])
    r = np.hypot(x, y - m[1])
    disc = np.where(back, 0.112 - r, -1)
    e = np.hypot((np.abs(x) - 0.036) / 0.62, y - m[1] - 0.030)
    eyes = np.where(back, (0.027 - e) * 0.8, -1)
    a = np.hypot(x, y - m[1] - 0.006)
    mouth = np.where(back & (y < m[1] - 0.010), 0.0085 - np.abs(a - 0.066), -1)
    c = blend(c, SUN, raised(disc))
    c = blend(c, COAL, np.maximum(raised(eyes), raised(mouth)))
    return c, 0.0022 * raised(disc)


def glove():
    o = hand(F, 0.0026, 8, skin='#ffffff')
    p, n = points(o), normals(o)
    lines = [fold([F.h(0.030, 0.06, t), F.h(0.058, 0.06, t * 1.05), F.h(0.082, 0.06, t * 1.1)], 0.0085, 0.0050) | {'kind': 'cut'} for t in (-0.020, 0.0, 0.020)]
    strokes(o, lines)
    p, n = points(o), normals(o)
    c = blend(np.broadcast_to(colour('#fbfaf6'), p.shape), '#c9c6d2', step(-(n @ BACK), 0.2, 0.9) * 0.35)
    roll = [limb('roll', np.array([[*(F.WRIST + ALONG * -0.006 + 0.0 * BACK), 0.050, 0.047, 2.2], [*(F.WRIST + ALONG * 0.006), 0.056, 0.053, 2.2], [*(F.WRIST + ALONG * 0.024), 0.055, 0.052, 2.2], [*(F.WRIST + ALONG * 0.034), 0.047, 0.044, 2.2]]), BACK, 18, 40, 0.004)]
    r = weld(roll, 'roll.l', 0.0030, 2)
    return [tint(o, c), tint(r, '#f4f2ee')]


def build():
    top = hoodie(F, WIDE, DEEP, 0.080, BLACK, COAL, '#e0a800', SUN, print_on)
    legs = trousers(F, 0.168, 0.138, 0.090, 0.092, GREY, COAL)
    return [*ball(), *top, *legs, *both([*glove(), *trainer(F, SHOE)])]


# ------------------------------------------------------------ Bones and swing
BODY_SHAPE = [(y, w, d, f) for y, w, d, f, _ in body_rows(F, WIDE, DEEP)]
CHAINS = {f'cord.{k}': {'on': 'chest', 'line': curve(cord_line(F, s) + [0, 0, DEEP], 4), 'laid': True, 'stiff': 60, 'air': 1.0, 'thick': 0.008, 'most': 50} for s, k in ((1, 'l'), (-1, 'r'))}
_at = lambda u, v: np.array([u * 2 * R, MID[1] - R + v * 2 * R, MID[2] + R * 0.90])
FACE_AT = {'eye.l': _at(0.150, 0.640), 'eye.r': _at(-0.150, 0.640), 'joy.l': _at(0.150, 0.640), 'joy.r': _at(-0.150, 0.640), 'brow.l': _at(0.165, 0.82), 'brow.r': _at(-0.165, 0.82), 'mouth': _at(0, 0.34), 'glum': _at(0, 0.29)}
WORN = {'ball': 'head', 'roll': 'hand.?'}
SLEEVE, THIGH = 0.082, 0.095
BULK = [('head', MID, (R, R, R))]
ROUND = (MID, R + 0.115)  # hands and wrists stay clear of it
# The head gives off a little light, so it is bright in any room.
GLOW = {'sun': (('ball',), 'rest', 0.16)}
