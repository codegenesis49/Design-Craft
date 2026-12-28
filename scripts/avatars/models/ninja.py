"""Purple Ninja: a blocky figure in black with a purple scarf and lit eyes."""
from sculpt import *

BLACK, DARK, EDGE = rgb('#262130'), rgb('#110e18'), rgb('#4a3d63')
LEATHER = rgb('#1b1724')
SCARF, SCARF_DEEP = rgb('#7c35ee'), rgb('#4a17a8')
VIOLET = rgb('#8b3dff')

SLIM = {
    'hips': (None, (0, 0.92, 0)),
    'spine': ('hips', (0, 1.0, 0)),
    'chest': ('spine', (0, 1.14, 0)),
    'head': ('chest', (0, 1.4, 0)),
    'tailA1': ('chest', (-0.13, 1.37, -0.13)),
    'tailA2': ('tailA1', (-0.13, 1.24, -0.13)),
    'tailA3': ('tailA2', (-0.13, 1.11, -0.13)),
    'tailA4': ('tailA3', (-0.13, 0.98, -0.13)),
    'tailB1': ('chest', (-0.06, 1.37, -0.14)),
    'tailB2': ('tailB1', (-0.06, 1.22, -0.14)),
    'tailB3': ('tailB2', (-0.06, 1.07, -0.14)),
    'tailB4': ('tailB3', (-0.06, 0.92, -0.14)),
}
for s, m in (('l', 1), ('r', -1)):
    SLIM |= {
        s + 'arm': ('chest', (0.262 * m, 1.265, 0)),
        s + 'fore': (s + 'arm', (0.275 * m, 1.02, 0)),
        s + 'hand': (s + 'fore', (0.275 * m, 0.8, 0)),
        s + 'thigh': ('hips', (0.112 * m, 0.88, 0)),
        s + 'shin': (s + 'thigh', (0.135 * m, 0.52, 0)),
        s + 'foot': (s + 'shin', (0.15 * m, 0.17, 0)),
    }


def weave(p, n, k=0.00035):
    """Fine twill, laid along whichever way the surface faces."""
    a = p[:, 0] * (np.abs(n[:, 0]) < 0.7) + p[:, 2] * (np.abs(n[:, 0]) >= 0.7)
    b = p[:, 1] * (np.abs(n[:, 1]) < 0.7) + p[:, 2] * (np.abs(n[:, 1]) >= 0.7)
    return k * np.sin((a + b) * 700)


def cloth(shape, base=BLACK, seams=None, rough=0.78, lift=0.55):
    def paint(p, n):
        c = mix(np.broadcast_to(base, p.shape), DARK, 0.45 * step(-0.2, 0.7, cloudy(p, 5, 3)))
        c = c * (1 + 0.16 * cloudy(p, 26, 9))[:, None]
        worn = edge(shape, p, n) * (0.65 + 0.35 * noise(p, 34, 5))
        c = mix(c, EDGE, np.clip(worn, 0, 1) * lift)
        r = rough - 0.16 * worn + 0.05 * noise(p, 60, 2)
        if seams is not None:
            s = seams(p)
            c = mix(c, DARK * 0.5, bump(s, 0.0045) * 0.9)
            # A row of stitches either side of the seam.
            dash = step(0.1, 0.4, np.sin((p[:, 0] + p[:, 1] * 1.3 + p[:, 2]) * 330))
            c = mix(c, EDGE * 1.25, bump(np.abs(s) - 0.012, 0.0022) * dash * 0.7)
        return Paint(c, np.clip(r, 0.2, 1))

    return paint


# ---- Head
def hood_shell(p):
    q = p.copy()
    q[:, 0] = q[:, 0] * (1 + 0.05 * (q[:, 1] - 1.65) / 0.27)
    q = turn(q, (0, 1.655, 0), x=-0.03)
    return q, block(q, (0, 1.655, -0.01), (0.29, 0.275, 0.262), 0.06, 0.005)


def hood_seams(p):
    q, _ = hood_shell(p)
    front = np.abs(q[:, 2] - 0.165)
    crown = np.where(q[:, 2] < 0.165, np.abs(np.abs(q[:, 0]) - 0.17), 9)
    return np.minimum(front, np.where(q[:, 1] > 1.7, crown, np.where(q[:, 2] < -0.2, crown, 9)))


def hood(p):
    q, d = hood_shell(p)
    # The rim stands proud of the opening, and the opening slopes inwards.
    d = np.minimum(d, block(q, (0, 1.652, 0.235), (0.266, 0.251, 0.034), 0.03, 0.004))
    deep = np.clip(0.27 - q[:, 2], 0, 0.2)
    hole = box(q, (0, 1.645, 0.26), (0.212, 0.196, 0.135), 0.035) + deep * 0.12
    d = smax(d, -hole, 0.014)
    d = smax(d, -box(q, (0, 1.4, -0.03), (0.17, 0.09, 0.15), 0.03), 0.01)
    d += 0.0035 * bump(hood_seams(p), 0.005)
    return d - 0.0012 * folds(q, 6, 4, (1, 0.6, 1)) - 0.0006 * noise(q, 22, 8)


def eye(p):
    """Below zero inside an eye: angry, with the outer corner high."""
    x = (np.abs(p[:, 0]) - 0.098) / 0.07
    y = p[:, 1] - 1.655 - 0.012 * x
    top = y - (0.017 + 0.013 * x) * np.sqrt(np.clip(1.05 - x * x, 0, 1))
    low = -(y + 0.021 * np.sqrt(np.clip(1 - x * x, 0, 1)))
    return np.maximum(np.maximum(top, low), (np.abs(x) - 1) * 0.07)


def face(p):
    d = block(p, (0, 1.645, 0.09), (0.232, 0.22, 0.062), 0.03, 0.02)
    # A hint of a brow and a mask under the hood.
    d = umin(d, egg(p, (0, 1.6, 0.13), (0.15, 0.13, 0.055)), 0.05)
    brow = capsule(np.stack([np.abs(p[:, 0]), p[:, 1], p[:, 2]], -1), (0.02, 1.665, 0.16), (0.17, 1.71, 0.135), 0.016)
    return umin(d, brow, 0.035)


def face_paint(p, n):
    e = eye(p)
    c = np.broadcast_to(rgb('#0b0910'), p.shape)
    inside = 1 - step(-0.002, 0.0015, e)
    halo = np.exp(-np.clip(e, 0, 1) / 0.012) * 0.55 + np.exp(-np.clip(e, 0, 1) / 0.045) * 0.16
    front = step(0.2, 0.7, n[:, 2])
    core = mix(np.broadcast_to(rgb('#c79bff'), p.shape), rgb('#ffffff'), step(0.0, -0.011, e))
    glow = core * (inside * front)[:, None] + VIOLET * ((1 - inside) * halo * front)[:, None]
    return Paint(mix(c, core, inside * front), 0.62, 0, glow)


# ---- Scarf
def scarf(p):
    a = np.arctan2(p[:, 2] / 0.8, p[:, 0])
    r = np.sqrt(p[:, 0] ** 2 + (p[:, 2] / 0.8) ** 2)
    boxy = 1 + 0.07 * np.cos(4 * a + np.pi)
    y = p[:, 1] - 1.375 + 0.012 * np.sin(a * 2 + 0.6) - 0.02 * bump(a - 1.57, 0.7)
    slope_ = 0.45
    d = np.sqrt(((r / boxy - 0.178 + y * slope_) * 1.0) ** 2 + (np.maximum(np.abs(y) - 0.04, 0)) ** 2) - 0.042
    # Wrapped twice: long creases that wander round the neck.
    for k, (off, w) in enumerate(((-0.022, 0.006), (0.006, 0.008), (0.03, 0.005))):
        d += 0.012 * bump(y - off - 0.013 * np.sin(a * (2 + k) + k * 2.0), w)
    knot = egg(turn(p, (-0.13, 1.37, -0.135), z=0.4), (-0.13, 1.37, -0.135), (0.062, 0.045, 0.04))
    knot += 0.004 * np.sin((p[:, 0] - p[:, 1]) * 130)
    return umin(d, knot, 0.02)


def cloth_tail(x0, z0, top, length_, wide, seed):
    def at(p):
        t = np.clip((top - p[:, 1]) / length_, 0, 1.2)
        x = p[:, 0] - x0
        z = p[:, 2] - z0
        return t, x, z

    def f(p):
        t, x, z = at(p)
        w = wide * (0.55 + 0.55 * step(0, 0.45, t))
        ripple = 0.012 * np.sin(x / w * 3.6 + seed + t * 2) * step(0.03, 0.3, t)
        notch = length_ * (1 - 0.2 * (1 - np.clip(np.abs(x) / w, 0, 1)) ** 1.0) - 0.0
        d = np.maximum(np.abs(z - ripple) - 0.0075, np.abs(x) - w)
        d = np.maximum(d, (top - p[:, 1]) - notch)
        d = np.maximum(d, p[:, 1] - top - 0.02)
        return smax(d, np.abs(x) - w, 0.01) * 0.85 - 0.002

    def paint(p, n):
        t, x, z = at(p)
        w = wide * (0.55 + 0.55 * step(0, 0.45, t))
        return scarf_colour(p, n, hem=bump(np.abs(np.abs(x) - w + 0.012), 0.002))

    return f, paint


def scarf_colour(p, n, hem=0):
    c = mix(np.broadcast_to(SCARF, p.shape), SCARF_DEEP, step(-0.4, 0.8, cloudy(p, 9, 6)) * 0.55)
    c = mix(c, rgb('#a56bff'), np.clip(n[:, 1], 0, 1) * 0.35)
    c = mix(c, SCARF_DEEP * 0.6, hem * np.ones(len(p)) * 0.6)
    return Paint(c * (1 + 0.1 * np.sin(p[:, 1] * 900) * np.sin((p[:, 0] + p[:, 2]) * 900))[:, None], 0.62)


# ---- Body
def torso_seams(p):
    placket = np.where(p[:, 2] > 0, np.abs(np.abs(p[:, 0]) - 0.034), 9)
    yoke = np.where(p[:, 2] < 0, np.abs(p[:, 1] - 1.24), np.abs(p[:, 1] - 1.225 - 0.12 * np.abs(p[:, 0])))
    side = np.where(np.abs(p[:, 0]) > 0.19, np.abs(p[:, 2]), 9)
    return np.minimum(np.minimum(placket, yoke), side)


def torso(p):
    q = p.copy()
    q[:, 0] = q[:, 0] / (0.94 + 0.35 * (np.clip(p[:, 1], 0.95, 1.35) - 1.0))
    d = block(q, (0, 1.155, 0), (0.2, 0.2, 0.128), 0.045, 0.005)
    d = np.minimum(d, block(p, (0, 1.16, 0.127), (0.034, 0.17, 0.009), 0.006, 0.003))
    d -= 0.004 * folds(p, 5, 2, (1, 1.8, 1)) * step(1.24, 1.08, p[:, 1])
    d += 0.005 * creases(p, 6, 62, (1, 1.6, 1))
    return d + 0.0035 * bump(torso_seams(p), 0.0045)


def belt(p):
    d = block(p, (0, 0.975, 0), (0.222, 0.044, 0.152), 0.035, 0.005)
    d += 0.003 * bump(np.abs(p[:, 1] - 0.975) - 0.031, 0.003)
    for s in (-1, 1):
        d = np.minimum(d, block(p, (0.118 * s, 0.97, 0.158), (0.036, 0.047, 0.024), 0.012, 0.004))
        d = np.minimum(d, block(p, (0.118 * s, 0.996, 0.161), (0.039, 0.019, 0.026), 0.008, 0.003))
        d = np.minimum(d, box(p, (0.176 * s, 0.975, -0.05), (0.054, 0.054, 0.02), 0.006))
    buckle = block(p, (0, 0.975, 0.158), (0.036, 0.034, 0.013), 0.01, 0.003)
    buckle = np.maximum(buckle, -box(p, (0, 0.975, 0.176), (0.021, 0.018, 0.015), 0.003))
    return np.minimum(d, np.minimum(buckle, box(p, (0, 0.975, 0.16), (0.0045, 0.022, 0.01), 0.002)))


def belt_paint(p, n):
    out = cloth(belt, LEATHER, None, 0.5, 0.8)(p, n)
    steel = (np.abs(p[:, 0]) < 0.0365) & (p[:, 2] > 0.1535)
    out.colour = np.where(steel[:, None], rgb('#8f86a6'), out.colour)
    out.rough = np.where(steel, 0.34, out.rough)
    out.metal = np.where(steel, 0.9, 0)
    return out


def leg_frame(p):
    """One leg, for x above 0, made straight."""
    t = np.clip((0.9 - p[:, 1]) / 0.7, 0, 1)
    mid = 0.101 + 0.05 * t
    half = 0.098 + 0.027 * step(0, 1, t)
    q = p.copy()
    q[:, 0] = (p[:, 0] - mid) / half * 0.11
    q[:, 2] = p[:, 2] / (0.98 + 0.12 * t)
    return q, t


def leg_seams(p):
    q, t = leg_frame(p)
    front = np.where(p[:, 2] > 0, np.abs(q[:, 0] + 0.012), 9)
    knee = np.where(p[:, 2] > 0.02, np.minimum(np.abs(p[:, 1] - 0.585), np.abs(p[:, 1] - 0.4 - 0.12 * np.abs(q[:, 0]))), 9)
    side = np.where(np.abs(q[:, 0]) > 0.09, np.abs(p[:, 2]), 9)
    return np.minimum(np.minimum(front, knee), side)


def leg(p):
    q, t = leg_frame(p)
    d = block(q, (0, 0.535, 0), (0.11, 0.39, 0.128), 0.04, 0.005)
    # Creases gather behind the knee and above the boot.
    where = 0.35 + 0.8 * bump(p[:, 1] - 0.26, 0.09) + 0.6 * bump(p[:, 1] - 0.52, 0.09)
    d -= 0.0055 * folds(p, 6, 11, (0.8, 1.9, 0.8)) * where
    knee = np.where(p[:, 2] > 0, 1, 0) * step(0.605, 0.575, p[:, 1]) * step(0.385, 0.415, p[:, 1])
    d -= 0.004 * knee
    d += 0.007 * creases(p, 6, 61, (0.8, 1.7, 0.8)) * where
    return d + 0.0035 * bump(leg_seams(p), 0.0045)


def pelvis(p):
    d = block(p, (0, 0.865, 0), (0.196, 0.1, 0.134), 0.035, 0.012)
    fly = np.where(p[:, 2] > 0, np.abs(p[:, 0] - 0.014 * step(0.82, 0.78, p[:, 1])), 9)
    return d + 0.003 * bump(fly, 0.004) - 0.004 * folds(p, 7, 21)


def pocket(p):
    q = turn(p, (0.25, 0.6, 0), z=-0.05)
    d = block(q, (0.228, 0.585, -0.005), (0.04, 0.098, 0.1), 0.02, 0.006)
    d = np.minimum(d, block(q, (0.233, 0.655, -0.005), (0.045, 0.036, 0.106), 0.016, 0.005))
    pleat = np.abs(np.abs(q[:, 2] + 0.005) - 0.032)
    d += 0.004 * bump(pleat, 0.004) * step(0.62, 0.61, q[:, 1])
    stud = length(q[:, 1:] - v3(0.645, -0.005)) - 0.012
    d = np.minimum(d, np.maximum(stud, np.abs(q[:, 0] - 0.278) - 0.005))
    return d - 0.0025 * folds(p, 9, 31)


def boot(p):
    q = p - v3(0.15, 0, 0)
    d = block(q, (0, 0.135, -0.02), (0.118, 0.105, 0.132), 0.03, 0.005)
    toe = block(q, (0, 0.095, 0.075), (0.121, 0.068, 0.125), 0.035, 0.005)
    d = umin(d, toe, 0.02)
    cap = np.maximum(block(q, (0, 0.09, 0.085), (0.127, 0.07, 0.123), 0.036, 0.008), 0.125 - q[:, 2])
    d = np.minimum(d, cap)
    strap = np.maximum(block(q, (0, 0.135, -0.02), (0.126, 0.112, 0.14), 0.032, 0.008), np.abs(q[:, 1] - 0.195) - 0.022)
    d = np.minimum(d, strap)
    d += 0.004 * bump(q[:, 1] - 0.045, 0.004)
    sole = block(q, (0, 0.022, 0.03), (0.13, 0.0235, 0.18), 0.014, 0.004)
    tread = np.where(q[:, 1] < 0.012, 0.006 * step(0.2, 0.6, np.sin(q[:, 2] * 150)), 0)
    return np.minimum(d, sole + tread)


def upper(p):
    d = block(p, (0.278, 1.15, 0), (0.077, 0.165, 0.092), 0.034, 0.005)
    d = umin(d, block(p, (0.27, 1.225, 0), (0.088, 0.085, 0.103), 0.04, 0.005), 0.006)
    elbow = capsule(p, (0.228, 1.02, 0), (0.322, 1.02, 0), 0.066)
    d = umin(d, elbow, 0.02)
    return d + 0.005 * creases(p, 7, 63, (1, 1.8, 1)) - 0.003 * folds(p, 7, 41, (1, 1.6, 1)) + 0.003 * bump(p[:, 1] - 1.135, 0.004)


def fore(p):
    q = p.copy()
    d = block(q, (0.278, 0.905, 0), (0.084, 0.115, 0.096), 0.034, 0.005)
    guard = np.maximum(block(q, (0.278, 0.9, 0), (0.091, 0.105, 0.103), 0.032, 0.008), 0.835 - p[:, 1])
    guard = np.maximum(guard, p[:, 1] - 0.965)
    d = np.minimum(d, guard)
    for y in (0.86, 0.94):
        d += 0.004 * bump(p[:, 1] - y, 0.004)
    return d - 0.0015 * folds(p, 8, 51)


def hand(p):
    d = block(p, (0.278, 0.745, 0.004), (0.058, 0.05, 0.07), 0.022, 0.008)
    # Fingers curl under into a loose fist.
    fingers = block(p, (0.27, 0.7, 0.006), (0.05, 0.04, 0.071), 0.022, 0.008)
    gaps = np.min([np.abs(p[:, 2] - z) for z in (-0.031, 0.006, 0.043)], 0)
    d = umin(d, fingers + 0.008 * bump(gaps, 0.006), 0.012)
    d = umin(d, block(turn(p, (0.25, 0.735, 0.07), x=0.35), (0.255, 0.735, 0.074), (0.022, 0.042, 0.022), 0.012, 0.006), 0.01)
    return d + 0.003 * bump(p[:, 1] - 0.772, 0.004)


# The figure is sculpted slim and then set to the build in the artwork.
WIDE, DEEP = 1.24, 1.16


def height(y, back=False):
    slim, stocky = [-1, 0.92, 1.38, 3], [-0.87, 0.8, 1.31, 2.93]
    return np.interp(y, stocky, slim) if back else np.interp(y, slim, stocky)


def stocky(part):
    f, paint, bones = part.shape, part.paint, part.bones

    def slim(p):
        return np.stack([p[:, 0] / WIDE, height(p[:, 1], True), p[:, 2] / DEEP], -1).astype(F)

    part.shape = lambda p: f(slim(p)) * 1.05
    part.paint = lambda p, n: paint(slim(p), n)
    part.bones = lambda p: bones(slim(p))
    part.low = (part.low[0] * WIDE, float(height(part.low[1])) - 0.01, part.low[2] * DEEP)
    part.high = (part.high[0] * WIDE, float(height(part.high[1])) + 0.01, part.high[2] * DEEP)
    return part


def larger(part, k=1.07, base=1.38, to=1.325):
    """The head, a little bigger and lower."""
    f, paint = part.shape, part.paint
    at = lambda p: ((p - v3(0, to, 0)) / k + v3(0, base, 0)).astype(F)
    part.shape = lambda p: f(at(p)) * k
    part.paint = lambda p, n: paint(at(p), n)
    part.low = tuple((np.array(part.low) - (0, base, 0)) * k + (0, to, 0))
    part.high = tuple((np.array(part.high) - (0, base, 0)) * k + (0, to, 0))
    return part


def parts():
    out = [
        Part('hood', hood, cloth(hood, BLACK, hood_seams), only('head'), (-0.34, 1.33, -0.32), (0.34, 1.97, 0.3), 2600, detail=1.3, shade=('scarf',)),
        Part('face', face, face_paint, only('head'), (-0.26, 1.4, 0.0), (0.26, 1.89, 0.2), 500, detail=1.6, group='face', shade=('hood',)),
        Part('scarf', scarf, scarf_colour, only('chest'), (-0.27, 1.27, -0.24), (0.27, 1.47, 0.24), 1800, 0.009, detail=1.3, shade=('hood', 'torso')),
        Part('torso', torso, cloth(torso, BLACK, torso_seams), along('chest', 1.12, 'spine', blend=0.05), (-0.26, 0.93, -0.17), (0.26, 1.38, 0.17), 1200, detail=1.1, shade=('scarf', 'belt')),
        Part('belt', belt, belt_paint, only('hips'), (-0.26, 0.89, -0.2), (0.26, 1.05, 0.21), 1300, 0.007, shade=('torso', 'pelvis')),
        Part('pelvis', pelvis, cloth(pelvis), only('hips'), (-0.23, 0.72, -0.17), (0.23, 0.99, 0.17), 600, shade=('belt',)),
    ]
    for name, x0, z0, top, tall, wide, seed in (('tailA', -0.13, -0.13, 1.38, 0.54, 0.062, 0.4), ('tailB', -0.06, -0.14, 1.38, 0.62, 0.058, 2.6)):
        f, paint = cloth_tail(x0, z0, top, tall, wide, seed)
        y = [SLIM[f'{name}{i}'][1][1] for i in (2, 3, 4)]
        out.append(Part(name, f, paint, along(name + '1', y[0], name + '2', y[1], name + '3', y[2], name + '4', blend=0.055), (x0 - 0.09, top - tall - 0.03, z0 - 0.045), (x0 + 0.09, top + 0.05, z0 + 0.045), 900, 0.007, 0.05, 'scarf'))
    for s, m in (('l', 1), ('r', -1)):

        def add(name, f, paint, bones, lo, hi, *rest, **more):
            a, b = (lo[0], hi[0]) if m > 0 else (-hi[0], -lo[0])
            out.append(Part(s + name, sided(f, m), sided_paint(paint, m), bones, (a, *lo[1:]), (b, *hi[1:]), *rest, **more))

        add('leg', leg, cloth(leg, BLACK, leg_seams), along('hips', 0.9, s + 'thigh', 0.52, s + 'shin', blend=0.06), (-0.02, 0.12, -0.19), (0.31, 0.95, 0.19), 1500, longest=0.075, shade=('pelvis', s + 'pocket', s + 'boot'))
        add('pocket', pocket, cloth(pocket, BLACK, None, 0.74), only(s + 'thigh'), (0.16, 0.46, -0.14), (0.31, 0.72, 0.14), 700, 0.009, shade=(s + 'leg',))
        add('boot', boot, cloth(boot, LEATHER, None, 0.46, 0.8), only(s + 'foot'), (0.0, -0.02, -0.2), (0.3, 0.27, 0.24), 1300, 0.01, shade=(s + 'leg',))
        add('upper', upper, cloth(upper), only(s + 'arm'), (0.16, 0.93, -0.13), (0.39, 1.34, 0.13), 900, shade=(s + 'fore',))
        add('fore', fore, cloth(fore, LEATHER, None, 0.55, 0.75), only(s + 'fore'), (0.16, 0.77, -0.13), (0.39, 1.04, 0.13), 800, 0.01, shade=(s + 'hand',))
        add('hand', hand, cloth(hand, LEATHER, None, 0.5, 0.7), only(s + 'hand'), (0.19, 0.63, -0.09), (0.36, 0.82, 0.13), 700, 0.008, detail=1.2, shade=(s + 'fore',))
    return [larger(p) if p.name in ('hood', 'face') else stocky(p) for p in out]


SKELETON = {k: (q, (p[0] * WIDE, float(height(p[1])), p[2] * DEEP)) for k, (q, p) in SLIM.items()}
EXTRA = None
