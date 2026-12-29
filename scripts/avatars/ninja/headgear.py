"""The head under its mask, the eyes, the hood and the scarf."""
import bpy
import numpy as np

from kit import bake_down, curve, fix_normals, grid_faces, join, limb, loft, mesh, normals, on, place, points, push, rng, soften, step, strokes, tree, unit, weld

X, Y, Z = np.eye(3)
EYE = np.array([0.058, 1.668, 0.14])
MID = 1.662  # the middle of the hood


def head():
    rows = [
        (1.38, 0.060, 0.062, -0.018, 2.2),
        (1.45, 0.062, 0.066, -0.014, 2.2),
        (1.485, 0.080, 0.094, 0.018, 2.5),
        (1.52, 0.104, 0.118, 0.022, 2.7),
        (1.58, 0.126, 0.134, 0.014, 2.8),
        (1.65, 0.137, 0.142, 0.006, 2.8),
        (1.72, 0.139, 0.146, 0.000, 2.7),
        (1.78, 0.124, 0.132, -0.004, 2.5),
        (1.82, 0.086, 0.094, -0.006, 2.2),
        (1.835, 0.030, 0.034, -0.006, 2.0),
    ]
    o = loft('head', [((0, y, f), X, Z, w, d, n) for y, w, d, f, n in curve(rows, 60)], 72)
    o = weld([o], 'head', 0.0045, 4)
    p = points(o)
    q = p.copy()
    front = step(p[:, 2], 0.05, 0.11)

    def blob(c, r):
        return np.exp(-(((p[:, 0] - c[0]) / r[0]) ** 2 + ((p[:, 1] - c[1]) / r[1]) ** 2)) * front

    # Nose, brow, sockets, cheeks and chin, softened by the mask over them.
    q[:, 2] += 0.026 * blob((0, 1.622), (0.020, 0.028)) + 0.016 * blob((0, 1.655), (0.014, 0.030))
    for s in (1, -1):
        q[:, 2] -= 0.016 * blob((s * 0.056, 1.665), (0.036, 0.020))
        q[:, 2] += 0.012 * blob((s * 0.050, 1.705), (0.045, 0.012))
        q[:, 2] += 0.008 * blob((s * 0.075, 1.625), (0.030, 0.022))
    q[:, 2] += 0.010 * blob((0, 1.525), (0.030, 0.020))
    place(o, q)
    # The mask starts under the eyes and is wound round the lower face.
    m = []
    for dy, w in ((0.0, 0.0045), (-0.034, 0.006), (-0.066, 0.006)):
        m.append({'at': [[-0.16, 1.655 + dy, 0.0], [-0.10, 1.640 + dy, 0.12], [0, 1.632 + dy * 1.1, 0.2], [0.10, 1.640 + dy, 0.12], [0.16, 1.655 + dy, 0.0]], 'w': w, 'h': 0.006, 'kind': 'fold', 'taper': 0})
    m.append({'at': [[-0.12, 1.60, 0.12], [-0.05, 1.585, 0.2], [0.02, 1.60, 0.2]], 'w': 0.008, 'h': 0.004})
    m.append({'at': [[0.13, 1.575, 0.12], [0.06, 1.565, 0.2], [-0.01, 1.575, 0.2]], 'w': 0.008, 'h': 0.004})
    # And a band over the forehead.
    m.append({'at': [[-0.14, 1.735, 0.05], [0, 1.722, 0.2], [0.14, 1.735, 0.05]], 'w': 0.005, 'h': 0.005, 'taper': 0})
    strokes(o, m)
    return o


def eyes(face):
    """Slanted and narrow, with the flat upper lid of the artwork."""
    s = tree(face)
    out = []
    for side in (1, -1):
        n, m = 28, 8
        u = np.linspace(-1, 1, n)
        top = 0.0085 * (1 - np.abs(u) ** 2.2) * (1 - 0.35 * u) + 0.0165 * u + 0.002
        low = -0.0205 * (1 - np.abs(u) ** 1.7) * (1 + 0.25 * u) + 0.0165 * u + 0.002
        grid = []
        for k in np.linspace(0, 1, m):
            y = low * (1 - k) + top * k
            grid.append(np.stack([side * (EYE[0] + u * 0.042), EYE[1] + y, np.full(n, 0.3)], 1))
        g = np.array(grid)
        flat = g.reshape(-1, 3)
        from mathutils import Vector
        from kit import to_blender, from_blender

        pts = []
        for q in flat:
            hit, nn, _, _ = s.ray_cast(Vector(to_blender(q)[0]), Vector((0, 1, 0)))
            pts.append(from_blender(hit)[0])
        pts = np.array(pts)
        edge = (np.sin(np.linspace(0, np.pi, m))[:, None] * np.sqrt(np.clip(1 - u**2, 0, 1))[None]).ravel()
        pts[:, 2] += 0.0015 + 0.0045 * edge
        o = mesh('eye', pts, grid_faces(m, n, False))
        o.name = 'eye.l' if side == 1 else 'eye.r'
        fix_normals(o)
        if normals(o)[:, 2].mean() < 0:
            o.data.flip_normals()
        out.append(o)
    return out


# -------------------------------------------------------------------- Hood
def cut(k, w, top, low, peak, chin, n):
    """The outline of the hood from the front: a peak above, sides that lean
    out to the temples and then run in to the chin."""
    t = np.arange(k) / k * 2 * np.pi
    c, q = np.cos(t), np.sin(t)
    r = (np.abs(c) ** n + np.abs(q) ** n) ** (-1 / n)
    x, y = r * c, r * q
    up, down = np.clip(y, 0, 1), np.clip(-y, 0, 1)
    side = 1 - (1 - chin) * down**1.45 - 0.07 * step(up, 0.35, 1.0)
    return np.stack([x * w * side, np.where(y > 0, y * top, y * low) + peak * np.exp(-((x / 0.42) ** 2)) * step(y, 0.3, 1)], 1)


# How the hood changes from its front edge to its back: depth, middle height,
# half width, height above and below the middle, peak, width at the chin,
# squareness, how far the top reaches forward.
FORM = [
    (0.190, 1.668, 0.186, 0.200, 0.222, 0.026, 0.58, 4.8, 0.058),
    (0.150, 1.668, 0.203, 0.216, 0.232, 0.024, 0.62, 4.8, 0.050),
    (0.080, 1.668, 0.216, 0.226, 0.236, 0.020, 0.68, 4.6, 0.036),
    (0.000, 1.666, 0.220, 0.226, 0.236, 0.016, 0.74, 4.2, 0.020),
    (-0.080, 1.660, 0.212, 0.212, 0.230, 0.010, 0.78, 3.7, 0.006),
    (-0.150, 1.648, 0.186, 0.184, 0.214, 0.006, 0.78, 2.9, -0.006),
    (-0.205, 1.634, 0.142, 0.146, 0.186, 0.004, 0.78, 2.5, -0.010),
    (-0.250, 1.612, 0.088, 0.096, 0.140, 0.002, 0.80, 2.2, -0.010),
    (-0.285, 1.588, 0.042, 0.050, 0.080, 0.000, 0.85, 2.0, 0.0),
    (-0.300, 1.574, 0.014, 0.018, 0.030, 0.000, 0.90, 2.0, 0.0),
]


def shell(name, form, inset=0.0, rows=64, k=110):
    v = []
    for z, y, w, top, low, peak, chin, n, lean in curve(form, rows):
        e = cut(k, max(w - inset, 0.004), max(top - inset, 0.004), max(low - inset, 0.004), peak, chin, max(n, 2))
        up = e[:, 1] / 0.22
        v.append(np.stack([e[:, 0], y + e[:, 1], z + lean * up], 1))
    f = grid_faces(rows, k) + [tuple(range(k))[::-1], tuple(range((rows - 1) * k, rows * k))]
    o = mesh(name, np.array(v).reshape(-1, 3), f)
    fix_normals(o)
    return o


def hood():
    outer = shell('outer', FORM)
    # The cloth goes on down round the neck, under the scarf.
    neck = limb('neck', [(0, 1.52, -0.050, 0.140, 0.150, 2.8), (0, 1.44, -0.026, 0.128, 0.126, 2.5), (0, 1.375, -0.012, 0.150, 0.126, 2.6), (0, 1.335, -0.008, 0.185, 0.128, 2.6)], Z, 20, 64, 0.01)
    o = weld([outer, neck], 'hood', 0.0055, 4)
    inner = [list(r) for r in FORM[:-3]]
    first = list(FORM[0])
    first[0] += 0.12
    hole = shell('hole', [first] + inner, 0.019)
    b = o.modifiers.new('b', 'BOOLEAN')
    b.object, b.operation, b.solver = hole, 'DIFFERENCE', 'EXACT'
    bake_down(o)
    bpy.data.objects.remove(hole)
    o = weld([o], 'hood', 0.0042, 3)
    o.data.materials.clear()
    lines = []
    for s in (1, -1):
        # Pulled back from the chin and gathered behind the neck.
        for y0, y1, z1, hh in ((1.485, 1.60, -0.06, 0.010), (1.463, 1.525, -0.10, 0.010), (1.545, 1.69, -0.05, 0.007)):
            lines.append({'at': [[0.25 * s, y0, 0.13], [0.26 * s, (y0 * 0.6 + y1 * 0.4) - 0.010, 0.04], [0.26 * s, y1, z1]], 'w': 0.017, 'h': hh})
        # The soft point at the back hangs, and creases run out of it.
        for y0, y1, z1, hh in ((1.60, 1.76, -0.02, 0.009), (1.585, 1.66, -0.06, 0.009), (1.56, 1.55, -0.06, 0.010), (1.53, 1.47, -0.08, 0.009)):
            lines.append({'at': [[0.030 * s, y0, -0.32], [0.17 * s, (y0 + y1) / 2 - 0.012, -0.22], [0.26 * s, y1, z1]], 'w': 0.017, 'h': hh})
        lines.append({'at': [[0.19 * s, 1.92, 0.12], [0.20 * s, 1.88, 0.02], [0.24 * s, 1.80, -0.06]], 'w': 0.018, 'h': 0.007})
        lines.append({'at': [[0.07 * s, 1.96, 0.02], [0.11 * s, 1.92, -0.10], [0.12 * s, 1.80, -0.26]], 'w': 0.020, 'h': 0.007})
    strokes(o, lines)
    soften(o, 1)
    # Seams: over the crown, and the hem beside the opening.
    seams = [{'at': [[0, 1.98, 0.22], [0, 1.97, 0.05], [0, 1.90, -0.15], [0, 1.72, -0.30], [0, 1.60, -0.36], [0, 1.50, -0.28]], 'w': 0.0055, 'h': 0.005, 'kind': 'seam', 'taper': 0}]
    z, y, w, top, low, peak, chin, n, lean = curve(FORM, 64)[7]
    e = cut(120, w + 0.02, top + 0.02, low + 0.02, peak, chin, n)
    ring = np.stack([e[:, 0], y + e[:, 1], z + lean * e[:, 1] / 0.22], 1)
    seams.append({'at': np.vstack([ring, ring[:1]]), 'w': 0.005, 'h': 0.005, 'kind': 'seam', 'taper': 0})
    strokes(o, seams)
    return o


# ------------------------------------------------------------------- Scarf
def coil(name, height, tilt, rx, rz, tall, thick, phase, sag):
    """One turn of the scarf: a flat roll of cloth, creased along its length."""
    n, k = 150, 44
    g = np.arange(n) / n * 2 * np.pi
    mid = np.stack([rx * np.sin(g), height + tilt * np.sin(g + phase) - sag * np.maximum(0, np.cos(g)) ** 2, rz * np.cos(g) - 0.012], 1)
    v = []
    for i, a in enumerate(g):
        out = unit(np.array([np.sin(a) / rx, 0, np.cos(a) / rz]))
        up = unit(Y + out * 0.42)
        side = unit(np.cross(np.cross(up, out), up))
        t = np.arange(k) / k * 2 * np.pi
        c, s = np.cos(t), np.sin(t)
        tw = 0.55 * np.sin(a * 1.0 + phase)
        # Creases run along the cloth and wander up and down it.
        crease = 1 + 0.17 * np.maximum(0, c) * np.sin(6.5 * s + 1.5 * np.sin(2 * a + phase) + tw * 3) + 0.05 * np.sin(3 * a + 4 * s)
        w = tall * (1 + 0.14 * np.sin(2 * a + phase * 2))
        r = (np.abs(c) ** 2.6 + np.abs(s) ** 2.6) ** (-1 / 2.6)
        v.append(mid[i] + (thick * r * c * crease)[:, None] * side + (w * r * s)[:, None] * up)
    v = np.array(v).reshape(-1, 3)
    f = [((i * k + j), (i * k + (j + 1) % k), (((i + 1) % n) * k + (j + 1) % k), (((i + 1) % n) * k + j)) for i in range(n) for j in range(k)]
    o = mesh(name, v, f)
    fix_normals(o)
    return o


KNOT = np.array([-0.075, 1.372, -0.158])
# Two loose ends: where each starts, which way it hangs, how long and wide.
TAILS = [
    ('a', KNOT + [-0.012, -0.010, -0.014], unit(np.array([-0.30, -0.80, -0.52])), 0.66, 0.066, 0.092),
    ('b', KNOT + [0.012, -0.018, -0.010], unit(np.array([0.10, -0.90, -0.43])), 0.54, 0.060, 0.084),
]


def tail_axes(d):
    side = unit(np.cross(d, unit(np.array([0, 0.45, -1.0]))))
    return side, unit(np.cross(side, d))


def scarf():
    wrap = [
        coil('low', 1.366, 0.010, 0.188, 0.166, 0.046, 0.030, 0.4, 0.036),
        coil('high', 1.418, -0.012, 0.164, 0.150, 0.040, 0.030, 2.3, 0.022),
    ]
    wrap = join(wrap, 'scarf')
    wrap = weld([wrap], 'scarf', 0.0036, 2)
    a = unit(np.array([-0.55, 0.15, -0.8]))
    side = unit(np.cross(Y, a))
    knot = limb('knot', [(*(KNOT - side * 0.042 + Y * 0.012), 0.020, 0.024, 2.4), (*(KNOT - side * 0.015 + a * 0.012), 0.034, 0.032, 2.6), (*(KNOT + side * 0.018 + a * 0.012), 0.036, 0.032, 2.6), (*(KNOT + side * 0.044 - Y * 0.010), 0.022, 0.024, 2.4)], a, 24, 36, 0.012)
    knot = weld([knot], 'knot', 0.0030, 2)
    strokes(knot, [{'at': [KNOT - side * 0.045 + a * 0.05 + Y * dy, KNOT + a * 0.06 + Y * dy * 0.3, KNOT + side * 0.045 + a * 0.05 + Y * dy * 1.2], 'w': 0.007, 'h': 0.006} for dy in (0.022, -0.002, -0.026)])
    tails = []
    for name, at, d, long, w0, w1 in TAILS:
        side, up = tail_axes(d)
        rows, cols = 90, 30
        top = []
        for i in range(rows):
            t = i / (rows - 1)
            u = np.linspace(-1, 1, cols)
            # The end is cut into two points.
            reach = long * t * (1 - 0.15 * (1 - np.abs(u) ** 0.9) * step(t, 0.2, 1) + 0.05 * u * step(t, 0.3, 1))
            w = w0 * (0.42 + 0.58 * step(t, 0, 0.16)) * (1 - step(t, 0.12, 1)) + w1 * step(t, 0.12, 1)
            lift = 0.014 * (1 - 0.35 * t) * np.sin(u * 5.2 + t * 2.0 + len(name)) + 0.007 * np.sin(u * 9 - t * 5) * (1 - t)
            lift = lift + 0.010 * np.sin(t * 9 + u * 1.4)
            top.append(at + d * reach[:, None] + side * (u * w)[:, None] + up * lift[:, None])
        o = mesh('tail.' + name, np.array(top).reshape(-1, 3), grid_faces(rows, cols, False))
        k = o.modifiers.new('t', 'SOLIDIFY')
        k.thickness, k.offset = 0.0075, 0
        b = o.modifiers.new('b', 'BEVEL')
        b.width, b.segments, b.limit_method, b.angle_limit = 0.0026, 3, 'ANGLE', 0.9
        o = bake_down(o)
        o.data.shade_smooth()
        tails.append(o)
    return [wrap, knot] + tails
