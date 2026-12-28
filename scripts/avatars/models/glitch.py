"""The glitch character: a dark hoodie and joggers, breaking up into magenta cubes on one side."""
from shoe import *

CLOTH, CLOTH_DEEP, LIGHT = rgb('#372a52'), rgb('#140c24'), rgb('#7d64b0')
MAGENTA, HOT = rgb('#c41ade'), rgb('#f03cff')
SKIN, SKIN_DEEP, HAIR = rgb('#8f2c66'), rgb('#360b2c'), rgb('#1c1026')

SKELETON = {
    'hips': (None, (0, 1.0, 0)),
    'spine': ('hips', (0, 1.1, 0)),
    'chest': ('spine', (0, 1.24, 0)),
    'head': ('chest', (0, 1.5, -0.01)),
}
for s, m in (('l', 1), ('r', -1)):
    SKELETON |= {
        s + 'arm': ('chest', (0.2 * m, 1.4, -0.005)),
        s + 'fore': (s + 'arm', (0.245 * m, 1.17, -0.005)),
        s + 'hand': (s + 'fore', (0.262 * m, 0.955, 0)),
        s + 'thigh': ('hips', (0.1 * m, 0.95, 0)),
        s + 'shin': (s + 'thigh', (0.118 * m, 0.58, 0)),
        s + 'foot': (s + 'shin', (0.125 * m, 0.2, -0.03)),
    }


def broken(p, n):
    """How far the surface has turned into cubes: only on one side, in blocks."""
    side = step(-0.1, -0.32, p[:, 0] + 0.05 * np.sin(p[:, 1] * 9))
    low = step(0.45, 0.12, p[:, 1]) * 0.55 * (p[:, 0] < 0)
    want = np.clip(side * 0.5 + low, 0, 0.7)
    # Squares, laid flat on whichever way the surface faces.
    flat = p * (np.abs(n) < np.abs(n).max(-1, keepdims=True))
    big, small = cell(flat, 0.062, 3), cell(flat + 0.013, 0.031, 8)
    return ((big < want * 0.8) | (small < want * 0.45)).astype(F)


def fabric(shape, seams=None, rib=None, base=CLOTH, rough=0.86):
    def paint(p, n):
        c = mix(np.broadcast_to(base, p.shape), CLOTH_DEEP, 0.55 * step(-0.3, 0.7, cloudy(p, 4, 3)))
        c = mix(c, LIGHT, edge(shape, p, n, 0.02) * 0.3)
        c = c * (1 + 0.12 * noise(p, 90, 7))[:, None]
        if seams is not None:
            s = seams(p)
            c = mix(c, CLOTH_DEEP * 0.5, bump(s, 0.004) * 0.8)
            dash = np.sin((p[:, 0] + p[:, 1] * 1.4 + p[:, 2]) * 360) > -0.1
            c = mix(c, LIGHT, bump(np.abs(s) - 0.009, 0.0018) * dash * 0.55)
        b = broken(p, n)
        # Each block is brightest in its middle.
        f = np.where(np.abs(n) < np.abs(n).max(-1, keepdims=True), np.abs((p / 0.062) % 1 - 0.5), 0).max(-1)
        c = mix(c, MAGENTA, b)
        return Paint(c, rough - 0.35 * b, 0, mix(np.zeros_like(p), mix(np.broadcast_to(MAGENTA, p.shape), HOT, 1 - 2 * f) * 0.3, b))

    return paint


# ---- Head
def skull(p):
    d = egg(p, (0, 1.715, 0.0), (0.15, 0.165, 0.158))
    d = umin(d, egg(p, (0, 1.625, 0.035), (0.106, 0.105, 0.112)), 0.06)
    d = umin(d, capsule(p, (0, 1.65, 0.147), (0, 1.625, 0.166), 0.007, 0.012), 0.03)
    x = np.abs(p[:, 0])
    a = np.stack([x, p[:, 1], p[:, 2]], -1)
    d = d + 0.009 * bump(length(a - v3(0.06, 1.675, 0.145)), 0.034)
    d = umin(d, capsule(a, (0.025, 1.706, 0.153), (0.105, 1.724, 0.117), 0.009), 0.02)
    d = umin(d, capsule(p, (-0.022, 1.573, 0.137), (0.022, 1.573, 0.137), 0.007), 0.014)
    d = d + 0.004 * bump(line(p, [(-0.03, 1.581, 0.14), (0, 1.579, 0.146), (0.03, 1.585, 0.14)]), 0.005)
    return umin(d, capsule(p, (0, 1.6, -0.02), (0, 1.42, -0.02), 0.068), 0.03)


def skull_paint(p, n):
    x, y = p[:, 0], p[:, 1]
    front = p[:, 2] > 0.06
    c = mix(np.broadcast_to(SKIN, p.shape), SKIN_DEEP, step(1.66, 1.8, y) * 0.75)
    c = mix(c, SKIN_DEEP, step(0.05, 0.14, np.abs(x)) * 0.7)
    c = mix(c, rgb('#ff6fae'), bump(y - 1.625, 0.03) * bump(x, 0.02) * 0.45)
    u = (np.abs(x) - 0.06) / 0.034
    lid = 1.6765 + 0.004 * u + 0.0045 * (1 - u * u)
    low = 1.666 - 0.0075 * (1 - u * u)
    inside = front * step(1.02, 0.94, np.abs(u)) * step(lid + 0.001, lid - 0.001, y) * step(low - 0.001, low + 0.001, y)
    c = mix(c, rgb('#fdf2ff'), inside)
    iris = length(np.stack([np.abs(x) - 0.057, y - 1.673], -1))
    c = mix(c, rgb('#8c1fd0'), inside * step(0.0125, 0.011, iris))
    c = mix(c, rgb('#12061c'), inside * step(0.0068, 0.0055, iris))
    glint = length(np.stack([x - np.sign(x) * 0.057 + 0.004, y - 1.677], -1))
    c = mix(c, rgb('#ffffff'), inside * step(0.0034, 0.002, glint))
    lash = front * bump(y - lid - 0.002, 0.0042) * step(1.18, 1.0, np.abs(u))
    c = mix(c, rgb('#160a1e'), np.clip(lash * 1.4, 0, 1))
    brow = front * bump(y - 1.706 - 0.18 * (np.abs(x) - 0.06), 0.0075) * step(0.022, 0.03, np.abs(x)) * step(0.112, 0.095, np.abs(x))
    c = mix(c, HAIR, np.clip(brow * 1.3, 0, 1))
    mouth = front * bump(line(p, [(-0.03, 1.581, 0.14), (0, 1.579, 0.146), (0.03, 1.585, 0.14)]), 0.0038)
    c = mix(c, SKIN_DEEP * 0.4, mouth)
    white = inside * (iris > 0.0125)
    c = c * (1 - 0.6 * step(0.115, 0.03, p[:, 2]))[:, None]
    return Paint(c, 0.52 - 0.35 * inside, 0, c * (0.03 + 0.3 * white)[:, None])


LOCKS = [
    ((-0.1, 1.84, 0.09), (-0.115, 1.74, 0.13), (-0.105, 1.66, 0.128)),
    ((-0.06, 1.85, 0.11), (-0.075, 1.76, 0.156), (-0.05, 1.685, 0.166)),
    ((-0.01, 1.86, 0.115), (-0.03, 1.77, 0.168), (0.005, 1.695, 0.172)),
    ((0.03, 1.86, 0.11), (0.035, 1.78, 0.166), (0.07, 1.715, 0.155)),
    ((0.08, 1.85, 0.09), (0.095, 1.77, 0.138), (0.122, 1.69, 0.113)),
]


def hair(p):
    d = egg(p, (0, 1.745, -0.015), (0.163, 0.158, 0.165))
    d = smax(d, -egg(p, (0, 1.66, 0.13), (0.125, 0.14, 0.13)), 0.02)
    for a, b, c in LOCKS:
        d = umin(d, capsule(p, a, b, 0.032, 0.027), 0.025)
        d = umin(d, capsule(p, b, c, 0.026, 0.004), 0.014)
    return d + 0.0025 * np.sin(p[:, 0] * 190 + 2.5 * np.sin(p[:, 1] * 22))


def hair_paint(p, n):
    c = mix(np.broadcast_to(HAIR, p.shape), rgb('#5b2a78'), step(0.2, 0.9, np.sin(p[:, 0] * 190 + 2.5 * np.sin(p[:, 1] * 22))) * 0.5)
    return Paint(c, 0.42)


def opening(p):
    """The hole of the hood, leaning a little forward at the top."""
    q = turn(p, (0, 1.69, 0.1), x=0.12)
    # Narrow at the top, like a real hood pulled forward.
    q[:, 0] = q[:, 0] * (1 + 0.75 * step(1.72, 1.9, q[:, 1]) + 0.12 * step(1.62, 1.5, q[:, 1]))
    return egg(q, (0, 1.695, 0.22), (0.152, 0.212, 0.32))


def hood(p):
    out = egg(p, (0, 1.72, -0.015), (0.236, 0.255, 0.24))
    # It comes to a soft point behind, and hangs in folds on the shoulders.
    out = umin(out, egg(p, (0, 1.86, -0.17), (0.09, 0.1, 0.13)), 0.14)
    out = umin(out, loft(p, [(1.42, 0, -0.01, 0.165, 0.135), (1.48, 0, 0.0, 0.17, 0.15), (1.56, 0, 0.0, 0.16, 0.165)], 2.2), 0.06)
    out = out - 0.022 * folds(p, 4.4, 14, (1, 0.7, 1)) * step(1.86, 1.6, p[:, 1])
    out = out + 0.012 * creases(p, 4.4, 74, (0.8, 1.2, 1.2)) * step(1.95, 1.75, p[:, 1])
    inner = egg(p, (0, 1.71, 0.0), (0.186, 0.212, 0.196))
    hole = opening(p)
    d = smax(smax(out, -inner, 0.01), -hole, 0.016)
    hem = np.sqrt(np.clip(np.abs(hole + 0.004), 0, 9) ** 2 + np.minimum(out + 0.004, 0) ** 2 + np.maximum(out - 0.0, 0) ** 2) - 0.0095
    d = umin(d, hem, 0.012)
    return d + 0.003 * bump(hood_seam(p), 0.004)


def hood_seam(p):
    back = np.where((p[:, 2] < 0.12) & (p[:, 1] > 1.55), np.abs(p[:, 0]), 9)
    return np.minimum(back, np.abs(opening(p) - 0.026))


# ---- Hoodie
TORSO = [(1.05, 0, 0.0, 0.182, 0.142), (1.09, 0, 0.004, 0.2, 0.16), (1.17, 0, 0.006, 0.226, 0.175), (1.3, 0, 0, 0.224, 0.162), (1.4, 0, -0.005, 0.195, 0.134), (1.47, 0, -0.008, 0.12, 0.1)]


def pouch(p):
    """The front pocket: above zero inside its outline."""
    x, y = np.abs(p[:, 0]), p[:, 1]
    top = np.minimum(1.262 - y, 0.148 - x)
    slant = (0.148 - x) * 0.72 + (1.2 - y) * 0.7 - 0.0
    return np.where(p[:, 2] > 0, np.minimum(np.minimum(top, slant - 0.016), y - 1.112), -1)


def body(p):
    d = loft(p, TORSO, 2.3, 0.03)
    d -= 0.022 * folds(p, 4.4, 2, (1, 1.7, 1)) * (0.45 + step(1.35, 1.12, p[:, 1])) * step(1.1, 1.13, p[:, 1])
    d += 0.013 * creases(p, 4.6, 71, (0.9, 1.7, 0.9)) * step(1.1, 1.14, p[:, 1])
    d -= 0.012 * step(-0.002, 0.008, pouch(p))
    d += 0.0035 * bump(pouch(p) - 0.012, 0.003)
    hem = step(1.105, 1.097, p[:, 1])
    d += hem * (0.009 + 0.0022 * np.sin(np.arctan2(p[:, 2] * 1.3, p[:, 0]) * 95))
    return d + 0.003 * bump(body_seam(p), 0.004)


def body_seam(p):
    return np.minimum(np.where(pouch(p) > -0.5, np.abs(pouch(p) - 0.012), 9), np.abs(p[:, 1] - 1.108))


def strings(p):
    d = np.full(len(p), 9, F)
    for s, end in ((-1, 1.225), (1, 1.2)):
        pts = [(0.05 * s, 1.462, 0.128), (0.056 * s, 1.41, 0.152), (0.05 * s, 1.33, 0.176), (0.053 * s, end, 0.194)]
        d = np.minimum(d, line(p, pts, 0.0072))
        d = np.minimum(d, capsule(p, pts[-1], (0.053 * s, end - 0.028, 0.199), 0.0092))
        d = np.minimum(d, ring(turn(p, (0.05 * s, 1.462, 0.132), x=1.3), (0.05 * s, 1.462, 0.132), 0.0115, 0.0045))
    return d


def strings_paint(p, n):
    metal = (p[:, 1] < 1.228) | (p[:, 1] > 1.45)
    c = np.where(metal[:, None], rgb('#8d7fae'), rgb('#4c4060') * (0.8 + 0.2 * np.sin(p[:, 1] * 900 + p[:, 0] * 500))[:, None])
    return Paint(c, np.where(metal, 0.35, 0.8), np.where(metal, 0.8, 0))


def sleeve_middle(y):
    return np.interp(y, [0.94, 1.17, 1.4], [0.262, 0.245, 0.195])


def sleeve(p):
    keys = [(0.955, 0.262, 0, 0.05, 0.05), (0.985, 0.26, 0, 0.052, 0.052), (1.005, 0.261, 0, 0.084, 0.082), (1.06, 0.26, 0, 0.099, 0.096), (1.17, 0.25, -0.004, 0.093, 0.096), (1.3, 0.226, -0.005, 0.098, 0.104), (1.395, 0.19, -0.006, 0.078, 0.09), (1.44, 0.162, -0.006, 0.05, 0.062)]
    d = loft(p, keys, 2, 0.02)
    where = 0.35 + 0.9 * bump(p[:, 1] - 1.05, 0.06) + 0.7 * bump(p[:, 1] - 1.17, 0.06)
    d -= 0.024 * folds(p, 5, 22, (0.8, 2.1, 0.8)) * where * step(0.995, 1.02, p[:, 1])
    d += 0.013 * creases(p, 5.5, 72, (0.8, 1.9, 0.8)) * where * step(1.0, 1.03, p[:, 1])
    rib = step(1.003, 0.994, p[:, 1])
    a = np.arctan2(p[:, 2], p[:, 0] - 0.262)
    return d + 0.002 * rib * np.sin(a * 30)


def fist(p):
    c = v3(0.264, 0.905, 0.004)
    d = egg(p, c, (0.034, 0.045, 0.043))
    q = p - c
    for i, z in enumerate((-0.027, -0.009, 0.009, 0.027)):
        d = umin(d, capsule(q, (-0.004, -0.02, z), (-0.016, -0.05 + 0.004 * abs(i - 1.4), z * 0.95), 0.0125, 0.011), 0.007)
        d = umin(d, capsule(q, (-0.016, -0.05 + 0.004 * abs(i - 1.4), z * 0.95), (-0.03, -0.03, z * 0.9), 0.011, 0.0095), 0.004)
    d = umin(d, capsule(q, (-0.012, 0.0, 0.034), (-0.03, -0.03, 0.036), 0.0135, 0.011), 0.01)
    return umin(d, capsule(q, (0, 0.03, -0.004), (0, 0.07, -0.004), 0.029), 0.02)


def fist_paint(p, n):
    c = mix(np.broadcast_to(SKIN, p.shape), SKIN_DEEP, 0.35 + 0.3 * noise(p, 30, 2))
    b = broken(p, n)
    return Paint(mix(c, MAGENTA, b), 0.5, 0, mix(c * 0.06, MAGENTA * 0.6, b))


# ---- Joggers
def leg(p):
    keys = [(0.235, 0.125, -0.028, 0.056, 0.06), (0.272, 0.125, -0.027, 0.058, 0.062), (0.292, 0.13, -0.02, 0.1, 0.104), (0.36, 0.133, -0.012, 0.124, 0.128), (0.47, 0.13, 0.0, 0.122, 0.128), (0.6, 0.124, 0.004, 0.121, 0.13), (0.8, 0.11, 0.0, 0.117, 0.138), (0.97, 0.096, 0, 0.1, 0.136), (1.02, 0.09, 0, 0.09, 0.12)]
    d = loft(p, keys, 2.15, 0.02)
    where = 0.4 + 1.1 * bump(p[:, 1] - 0.33, 0.07) + 0.7 * bump(p[:, 1] - 0.56, 0.08) + 0.3 * bump(p[:, 1] - 0.85, 0.08)
    d -= 0.026 * folds(p, 4.6, 33, (0.8, 2.0, 0.8)) * where * step(0.282, 0.31, p[:, 1])
    d += 0.015 * creases(p, 5, 73, (0.8, 1.9, 0.8)) * where * step(0.285, 0.32, p[:, 1])
    rib = step(0.29, 0.281, p[:, 1])
    a = np.arctan2(p[:, 2] + 0.027, p[:, 0] - 0.125)
    return d + 0.0022 * rib * np.sin(a * 34) + 0.003 * bump(leg_seam(p), 0.004)


def leg_seam(p):
    side = np.where((p[:, 0] > 0.16) & (p[:, 1] > 0.3), np.abs(p[:, 2]), 9)
    front = np.where((p[:, 2] > 0) & (p[:, 1] > 0.3), np.abs(p[:, 0] - 0.112), 9)
    return np.minimum(side, front)


def seat(p):
    d = loft(p, [(0.84, 0, 0, 0.06, 0.05), (0.88, 0, 0, 0.12, 0.09), (0.95, 0, 0, 0.19, 0.13), (1.03, 0, 0, 0.19, 0.138), (1.1, 0, 0, 0.17, 0.125)], 2.3, 0.05)
    fly = np.where(p[:, 2] > 0, np.abs(p[:, 0]), 9)
    return d - 0.005 * folds(p, 6, 44) + 0.004 * bump(fly, 0.004)


def pocket(p):
    d = box(turn(p, (0.215, 0.66, 0), z=-0.03), (0.226, 0.66, -0.004), (0.024, 0.085, 0.074), 0.018)
    flap = box(turn(p, (0.215, 0.66, 0), z=-0.03), (0.231, 0.725, -0.004), (0.026, 0.03, 0.079), 0.012)
    return np.minimum(d, flap) - 0.003 * folds(p, 8, 3)


SHOE = dict(sole='#e58cf7', body='#4a2a63', panel='#2a1a3b', cap='#8e2fc0', laces='#ffc4ff', bolt='#ff62ff', lit=0.28)


def cubes(seed=4):
    """Where the loose cubes start: bone, place, size. The game draws and moves them."""
    r = np.random.default_rng(seed)
    out = []
    for bone, n, lo, hi in (
        ('rarm', 24, (-0.36, 1.17, -0.1), (-0.24, 1.44, 0.11)),
        ('rfore', 26, (-0.39, 0.93, -0.1), (-0.27, 1.17, 0.12)),
        ('chest', 7, (-0.24, 1.15, 0.1), (-0.1, 1.42, 0.18)),
        ('rthigh', 20, (-0.29, 0.6, -0.12), (-0.17, 0.98, 0.14)),
        ('rshin', 10, (-0.28, 0.25, -0.12), (-0.18, 0.58, 0.12)),
        ('head', 6, (-0.26, 1.56, -0.12), (-0.18, 1.85, 0.1)),
        ('larm', 4, (0.28, 1.2, -0.05), (0.34, 1.4, 0.1)),
        ('lthigh', 3, (0.2, 0.62, 0.0), (0.26, 0.9, 0.1)),
    ):
        for _ in range(n):
            p = r.uniform(lo, hi)
            out.append([bone, *(round(float(x), 3) for x in p), round(float(r.choice([0.026, 0.036, 0.048, 0.062], p=[0.24, 0.32, 0.27, 0.17])), 3)])
    return out


def parts():
    out = [
        Part('skull', skull, skull_paint, only('head'), (-0.19, 1.4, -0.19), (0.19, 1.9, 0.2), 1600, 0.009, detail=2.6, group='face', shade=('hair', 'hood')),
        Part('hair', hair, hair_paint, only('head'), (-0.19, 1.56, -0.2), (0.19, 1.93, 0.2), 1300, 0.009, shade=('hood',)),
        Part('hood', hood, fabric(hood, hood_seam), along('head', 1.53, 'chest', blend=0.05), (-0.27, 1.37, -0.31), (0.27, 2.0, 0.25), 3000, 0.0095, shade=('body',)),
        Part('body', body, fabric(body, body_seam), along('chest', 1.2, 'spine', 1.09, 'hips', blend=0.06), (-0.28, 1.02, -0.22), (0.28, 1.5, 0.23), 2000, shade=('hood', 'seat')),
        Part('strings', strings, strings_paint, along('chest', 1.18, 'spine', blend=0.05), (-0.08, 1.15, 0.1), (0.08, 1.5, 0.22), 700, 0.0045, 0.05, detail=1.6),
        Part('seat', seat, fabric(seat), only('hips'), (-0.23, 0.82, -0.18), (0.23, 1.13, 0.18), 800, shade=('body',)),
    ]
    for s, m in (('l', 1), ('r', -1)):

        def add(name, f, paint, bones, lo, hi, *rest, **more):
            a, b = (lo[0], hi[0]) if m > 0 else (-hi[0], -lo[0])
            g = sided(f, m)
            out.append(Part(s + name, g, paint(g) if paint else fist_paint, bones, (a, *lo[1:]), (b, *hi[1:]), *rest, **more))

        add('sleeve', sleeve, lambda g: fabric(g), along('chest', 1.445, s + 'arm', 1.17, s + 'fore', blend=0.055), (0.08, 0.93, -0.14), (0.4, 1.47, 0.14), 1500, longest=0.06, shade=(s + 'fist',))
        add('fist', fist, None, only(s + 'hand'), (0.19, 0.83, -0.07), (0.32, 0.985, 0.07), 900, 0.006, detail=1.3, shade=(s + 'sleeve',))
        add('leg', leg, lambda g: fabric(g, lambda p: leg_seam(p * v3(m, 1, 1))), along('hips', 0.965, s + 'thigh', 0.58, s + 'shin', blend=0.065), (-0.03, 0.21, -0.17), (0.29, 1.05, 0.18), 2300, longest=0.06, shade=('seat', s + 'pocket', s + 'shoe'))
        add('pocket', pocket, lambda g: fabric(g), only(s + 'thigh'), (0.17, 0.55, -0.1), (0.29, 0.78, 0.1), 500, 0.009, shade=(s + 'leg',))
        f, paint, lo, hi = shoe_at(0.128, 0.0, 1.12, SHOE, m, 0.12)
        out.append(Part(s + 'shoe', f, paint, only(s + 'foot'), lo, hi, 3200, 0.0065, detail=1.5, shade=(s + 'leg',)))
    return out


EXTRA = {'cubes': cubes()}
