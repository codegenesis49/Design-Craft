"""Capy Chill: a capybara in a lime hoodie and trainers with an orange on its head."""
from shoe import *

LIME, LIME_DEEP, LIME_LIGHT = rgb('#8cc213'), rgb('#4f7a08'), rgb('#b4e03a')
FUR, FUR_DEEP, FUR_LIGHT = rgb('#ab6836'), rgb('#59301a'), rgb('#cf9258')
NOSE = rgb('#543029')

SKELETON = {
    'hips': (None, (0, 0.52, 0)),
    'spine': ('hips', (0, 0.66, 0)),
    'chest': ('spine', (0, 0.84, 0)),
    'head': ('chest', (0, 1.12, -0.02)),
    'orange': ('head', (0, 1.635, -0.05)),
    'learp': ('head', (0.215, 1.545, -0.1)),
    'rearp': ('head', (-0.215, 1.545, -0.1)),
}
for s, m in (('l', 1), ('r', -1)):
    SKELETON |= {
        s + 'arm': ('chest', (0.33 * m, 0.96, 0.01)),
        s + 'fore': (s + 'arm', (0.455 * m, 0.76, 0.03)),
        s + 'hand': (s + 'fore', (0.475 * m, 0.575, 0.05)),
        s + 'thigh': ('hips', (0.18 * m, 0.46, 0)),
        s + 'shin': (s + 'thigh', (0.185 * m, 0.3, 0)),
        s + 'foot': (s + 'shin', (0.19 * m, 0.17, -0.03)),
    }


def absx(p):
    return np.stack([np.abs(p[:, 0]), p[:, 1], p[:, 2]], -1)


# ---- Head
def head_base(p):
    d = egg(p, (0, 1.33, -0.05), (0.305, 0.32, 0.31))
    d = umin(d, box(p, (0, 1.27, 0.06), (0.262, 0.262, 0.28), 0.19), 0.1)
    # The long square muzzle, a little lower than the brow.
    q = turn(p, (0, 1.32, 0.3), x=0.07)
    d = umin(d, box(q, (0, 1.315, 0.27), (0.19, 0.196, 0.215), 0.125), 0.12)
    a = absx(p)
    d = umin(d, egg(a, (0.09, 1.215, 0.36), (0.115, 0.105, 0.115)), 0.05)
    d = umin(d, egg(a, (0.17, 1.2, 0.16), (0.13, 0.13, 0.15)), 0.08)
    return umin(d, loft(p, [(0.92, 0, 0, 0.27, 0.25), (1.1, 0, 0, 0.265, 0.26), (1.2, 0, -0.01, 0.25, 0.25)], 2.2), 0.1)


EYE = (0.226, 1.447, 0.168)


def eyes(p):
    a = absx(p)
    return ball(a, (0.205, 1.44, 0.158), 0.064)


def lids(p):
    """Heavy lids: the eyeball's own shape, a little larger, open only in a slot."""
    a = absx(p)
    q = turn(a, EYE, z=0.0)
    slot = np.maximum(q[:, 1] - 1.4475 + 0.05 * (a[:, 2] - 0.168), 1.417 - q[:, 1])
    return smax(ball(a, (0.205, 1.44, 0.158), 0.0705), -slot, 0.004)


def nose_area(p):
    """Below zero on the bare nose."""
    q = p - v3(0, 1.415, 0.45)
    return np.sqrt((q[:, 0] / 0.158) ** 2 + (q[:, 1] / 0.105) ** 2 + (q[:, 2] / 0.13) ** 2) - 1


def mouth(p):
    a = absx(p) * v3(1, 1, 0)
    down = line(a, [(0, 1.36, 0), (0, 1.262, 0)])
    lip = line(a, [(0, 1.262, 0), (0.045, 1.232, 0), (0.1, 1.214, 0), (0.16, 1.216, 0), (0.2, 1.232, 0)])
    return np.where(p[:, 2] > 0.3, np.minimum(down, lip), 9)


def grain(p):
    """The lie of the fur: back along the head, down over the cheeks and body."""
    back = step(1.1, 1.3, p[:, 1])
    s = noise(p, 1, 3, (250, 60, 34)) * back + noise(p, 1, 7, (190, 26, 190)) * (1 - back)
    b = noise(p, 1, 4, (95, 26, 15)) * back + noise(p, 1, 9, (80, 13, 80)) * (1 - back)
    return 0.55 * s + 0.55 * b


def head(p):
    d = head_base(p)
    a = absx(p)
    d = d + 0.012 * bump(length(a - v3(0.235, 1.437, 0.185)), 0.05)
    d = umin(d, lids(p), 0.012)
    d = np.minimum(d, eyes(p))
    # A sleepy fold over the eye.
    d = umin(d, capsule(a, (0.212, 1.487, 0.24), (0.262, 1.478, 0.12), 0.012), 0.022)
    area = nose_area(p)
    d = d - 0.009 * step(0.12, -0.12, area)
    d = d + 0.02 * bump(length((turn(a, (0.075, 1.425, 0.51), z=0.3) - v3(0.075, 1.425, 0.51)) * v3(0.55, 1.35, 0.5)), 0.0165)
    d = d + 0.011 * bump(mouth(p), 0.0095)
    bare = np.maximum(step(0.1, -0.1, area), step(0.012, 0.0, lids(p)))
    return d - 0.003 * grain(p) * (1 - bare)


def fur_colour(p, n, extra=None):
    g = grain(p)
    c = mix(np.broadcast_to(FUR, p.shape), FUR_DEEP, step(0.05, -0.65, g) * 0.75)
    c = mix(c, FUR_LIGHT, step(0.05, 0.7, g) * 0.6)
    c = mix(c, FUR_LIGHT, np.clip(n[:, 1], 0, 1) * 0.2)
    return c * (1 + 0.14 * cloudy(p, 5, 5))[:, None]


def head_paint(p, n):
    c = fur_colour(p, n)
    a = absx(p)
    c = mix(c, FUR_DEEP, bump(length(a - v3(0.24, 1.44, 0.19)), 0.075) * 0.55)
    area = nose_area(p) + 0.05 * noise(p, 18, 2)
    bare = step(0.1, -0.12, area)
    skin = NOSE * (1 + 0.12 * noise(p, 130, 3) - 0.1 * noise(p, 40, 4))[:, None]
    c = mix(c, skin, bare)
    hole = bump(length((turn(a, (0.075, 1.425, 0.51), z=0.3) - v3(0.075, 1.425, 0.51)) * v3(0.55, 1.35, 0.5)), 0.0155)
    c = mix(c, rgb('#1b0f0c'), np.clip(hole * 1.3, 0, 1))
    c = mix(c, rgb('#2c1710'), np.clip(bump(mouth(p), 0.0055) * 1.1, 0, 1))
    lid = step(0.004, 0.0, lids(p))
    c = mix(c, rgb('#5b3420'), lid * 0.85)
    ball_ = (eyes(p) < 0.0012) & (lids(p) > 0.0004)
    look = length((a - v3(0.247, 1.441, 0.205)) * v3(1, 1, 1))
    eye = mix(np.broadcast_to(rgb('#fbf6ec'), p.shape), rgb('#2a1508'), step(0.031, 0.028, look))
    eye = mix(eye, rgb('#050302'), step(0.017, 0.0145, look))
    eye = mix(eye, rgb('#ffffff'), step(0.0065, 0.0045, length(a - v3(0.255, 1.4445, 0.214))))
    c = np.where(ball_[:, None], eye, c)
    lash = bump(a[:, 1] - 1.4475 + 0.05 * (a[:, 2] - 0.168), 0.004) * step(0.012, 0.003, np.abs(eyes(p)))
    c = mix(c, rgb('#1a0d08'), np.clip(lash * 1.2, 0, 1))
    r = 0.9 - 0.3 * bare
    return Paint(c, np.where(ball_, 0.12, r))


def head_fur(p):
    bare = np.maximum(step(0.25, -0.05, nose_area(p)), step(0.05, 0.015, np.minimum(eyes(p), lids(p))))
    bare = np.maximum(bare, step(0.035, 0.012, mouth(p)) * 0.8)
    return np.clip((1 - bare) * (0.35 + 0.65 * step(0.42, 0.1, p[:, 2])), 0, 1)


def ear(p):
    q = turn(p, (0.225, 1.6, -0.1), y=0.55, z=-0.35)
    d = egg(q, (0.225, 1.605, -0.1), (0.066, 0.07, 0.036))
    d = smax(d, -egg(q, (0.227, 1.612, -0.066), (0.043, 0.047, 0.03)), 0.014)
    return umin(d, egg(q, (0.215, 1.555, -0.105), (0.045, 0.04, 0.035)), 0.03) - 0.002 * grain(p)


def ear_paint(p, n):
    q = turn(p, (0.225, 1.6, -0.1), y=0.55, z=-0.35)
    inside = step(0.006, -0.004, egg(q, (0.227, 1.612, -0.066), (0.046, 0.05, 0.033)))
    return Paint(mix(fur_colour(p, n), rgb('#7a4433'), inside), 0.85)


# ---- Orange
def orange(p):
    c = (0, 1.768, -0.05)
    d = egg(p, c, (0.146, 0.137, 0.146))
    d = d + 0.012 * bump(length(p[:, [0, 2]] - v3(0, -0.05)), 0.035) * (p[:, 1] > 1.8)
    return d + 0.0013 * noise(p, 62, 3) + 0.001 * noise(p, 120, 4)


def orange_paint(p, n):
    c = mix(np.broadcast_to(rgb('#f07405'), p.shape), rgb('#ff9612'), np.clip(n[:, 1] * 0.6 + 0.3, 0, 1))
    c = mix(c, rgb('#d85a04'), step(0.25, 0.7, noise(p, 62, 3)) * 0.4)
    c = mix(c, rgb('#8a7a1c'), bump(length(p[:, [0, 2]] - v3(0, -0.05)), 0.025) * (p[:, 1] > 1.8) * 0.8)
    return Paint(c, 0.34)


def stalk(p):
    d = line(p, [(0, 1.885, -0.05), (-0.012, 1.915, -0.05), (-0.034, 1.93, -0.045)], 0.0095)
    q = turn(p, (0.0, 1.912, -0.045), z=0.13, y=-0.2)
    x = (q[:, 0] - 0.1) / 0.105
    wide = 0.046 * np.sqrt(np.clip(1 - x * x, 0, 1)) * (1 - 0.35 * x)
    mid = 1.912 + 0.03 * (1 - x * x) - 0.018 * np.abs(q[:, 2] + 0.045) / 0.046
    leaf = np.maximum(np.maximum(np.abs(q[:, 1] - mid) - 0.0055, (np.abs(q[:, 2] + 0.045) - wide) * 0.8), np.abs(x) * 0.105 - 0.105)
    leaf = leaf * 0.8 - 0.002 + 0.002 * bump(np.abs(q[:, 2] + 0.045), 0.004)
    return np.minimum(d, leaf)


def stalk_paint(p, n):
    leaf = p[:, 0] > 0.012
    vein = np.abs(np.sin((p[:, 0] - np.abs(p[:, 2] + 0.045) * 0.9) * 150))
    c = mix(np.broadcast_to(rgb('#3f8f22'), p.shape), rgb('#7cc542'), step(0.25, 0.0, vein) * 0.6)
    return Paint(np.where(leaf[:, None], c, rgb('#6b5a2a')), 0.45)


# ---- Body
def under(p):
    d = loft(p, [(0.33, 0, 0, 0.18, 0.14), (0.38, 0, 0, 0.33, 0.27), (0.46, 0, 0, 0.392, 0.335), (0.58, 0, 0, 0.4, 0.35), (0.7, 0, 0, 0.36, 0.32)], 2.2, 0.05)
    return d - 0.003 * grain(p)


def stump(p):
    d = loft(p, [(0.13, 0.188, -0.04, 0.08, 0.085), (0.22, 0.187, -0.03, 0.1, 0.105), (0.335, 0.183, -0.01, 0.142, 0.155), (0.46, 0.17, 0, 0.17, 0.2)], 2.1, 0.03)
    return d - 0.003 * grain(p)


def furry(p, n):
    return Paint(fur_colour(p, n), 0.9)


BODY = [(0.485, 0, 0.0, 0.405, 0.352), (0.54, 0, 0.004, 0.436, 0.385), (0.66, 0, 0.008, 0.445, 0.396), (0.8, 0, 0.004, 0.425, 0.372), (0.95, 0, 0, 0.375, 0.32), (1.06, 0, -0.01, 0.31, 0.275), (1.13, 0, -0.015, 0.24, 0.225)]


def pouch(p):
    x, y = np.abs(p[:, 0]), p[:, 1]
    top = np.minimum(0.775 - y, 0.29 - x)
    slant = (0.29 - x) * 0.78 + (0.69 - y) * 0.62
    return np.where(p[:, 2] > 0, np.minimum(np.minimum(top, slant - 0.02), y - 0.565), -1)


def body_seam(p):
    return np.minimum(np.where(pouch(p) > -0.5, np.abs(pouch(p) - 0.016), 9), np.abs(p[:, 1] - 0.548))


def body(p):
    d = loft(p, BODY, 2.25, 0.03)
    d -= 0.026 * folds(p, 3.3, 6, (1, 1.8, 1)) * (0.3 + 0.8 * step(0.95, 0.62, p[:, 1])) * step(0.545, 0.6, p[:, 1])
    d += 0.016 * creases(p, 3.6, 81, (0.9, 1.8, 0.9)) * step(0.56, 0.62, p[:, 1])
    d -= 0.016 * step(-0.003, 0.012, pouch(p))
    d += 0.0045 * bump(pouch(p) - 0.016, 0.004)
    hem = step(0.546, 0.536, p[:, 1])
    d += hem * (0.012 + 0.003 * np.sin(np.arctan2(p[:, 2] * 1.12, p[:, 0]) * 120))
    return d + 0.005 * bump(p[:, 1] - 0.548, 0.005)


def collar(p):
    """The hood, down: a thick roll round the neck, meeting in a V in front."""
    a = np.arctan2(p[:, 0], p[:, 2] + 0.02)  # 0 in front
    front = np.cos(a)
    r = np.sqrt((p[:, 0] / 1.06) ** 2 + (p[:, 2] + 0.02) ** 2)
    y = 1.085 - 0.075 * front - 0.075 * bump(a, 0.35)
    big = 0.302 + 0.012 * front - 0.035 * step(0.2, -1, front)
    fat = 0.062 + 0.03 * step(0.4, -1, front)
    lean = p[:, 1] - y
    d = np.sqrt((r - big - lean * 0.32) ** 2 * 1.1 + (lean * 0.68) ** 2) - fat
    # The rest of the hood hangs behind.
    bag = egg(turn(p, (0, 1.05, -0.33), x=0.25), (0, 1.03, -0.335), (0.255, 0.165, 0.115))
    d = umin(d, bag, 0.07)
    d = d - 0.018 * folds(p, 4, 9, (1, 1.4, 1))
    d = d + 0.006 * bump(np.abs(p[:, 0]), 0.0055) * (p[:, 2] < -0.25)
    d = d + 0.0045 * bump(r - big + 0.012, 0.0045) * (lean > 0)
    return d + 0.012 * bump(p[:, 0], 0.007) * (p[:, 2] > 0.2)


def knit(shape, seams=None):
    def paint(p, n):
        c = mix(np.broadcast_to(LIME, p.shape), LIME_DEEP, 0.5 * step(-0.1, 0.8, cloudy(p, 3.2, 3)))
        c = mix(c, LIME_LIGHT, edge(shape, p, n, 0.028) * 0.35)
        c = c * (1 + 0.1 * noise(p, 95, 7))[:, None]
        if seams is not None:
            s = seams(p)
            c = mix(c, LIME_DEEP * 0.55, bump(s, 0.0045) * 0.8)
            dash = np.sin((p[:, 0] + p[:, 1] * 1.4 + p[:, 2]) * 300) > -0.1
            c = mix(c, LIME_LIGHT, bump(np.abs(s) - 0.012, 0.0022) * dash * 0.7)
        return Paint(c, 0.88)

    return paint


def strings(p):
    d = np.full(len(p), 9, F)
    for s, end in ((-1, 0.8), (1, 0.785)):
        pts = [(0.075 * s, 0.985, 0.355), (0.083 * s, 0.94, 0.372), (0.08 * s, 0.87, 0.393), (0.084 * s, end, 0.414)]
        d = np.minimum(d, line(p, pts, 0.0125))
        d = np.minimum(d, capsule(p, pts[-1], (0.084 * s, end - 0.04, 0.42), 0.0165))
        d = np.minimum(d, ring(turn(p, (0.075 * s, 0.985, 0.352), x=1.2), (0.075 * s, 0.985, 0.352), 0.019, 0.007))
    return d + 0.001 * np.sin(p[:, 1] * 420 + p[:, 0] * 260)


def strings_paint(p, n):
    tip = p[:, 1] < 0.79
    c = np.where(tip[:, None], rgb('#dfe3e6'), rgb('#f7f5ee') * (0.86 + 0.14 * np.sin(p[:, 1] * 420 + p[:, 0] * 260))[:, None])
    return Paint(c, np.where(tip, 0.35, 0.75))


def sleeve(p):
    d = capsule(p, (0.335, 0.95, 0.01), (0.455, 0.76, 0.03), 0.135, 0.13)
    d = umin(d, capsule(p, (0.455, 0.76, 0.03), (0.473, 0.645, 0.045), 0.128, 0.112), 0.05)
    where = 0.4 + 0.9 * bump(p[:, 1] - 0.76, 0.08) + 0.7 * bump(p[:, 1] - 0.65, 0.05)
    d -= 0.026 * folds(p, 3.8, 12, (0.9, 1.9, 0.9)) * where * step(0.62, 0.66, p[:, 1])
    d += 0.018 * creases(p, 4.2, 82, (0.8, 1.9, 0.8)) * where
    cuff = capsule(p, (0.471, 0.63, 0.047), (0.476, 0.585, 0.05), 0.083, 0.078)
    a = np.arctan2(p[:, 2] - 0.048, p[:, 0] - 0.473)
    cuff = smax(cuff, 0.572 - p[:, 1], 0.012) + 0.0024 * np.sin(a * 34)
    return umin(smax(d, 0.6 - p[:, 1], 0.03), cuff, 0.008)


def paw(p):
    d = egg(p, (0.478, 0.53, 0.055), (0.062, 0.075, 0.066))
    for i, z in enumerate((-0.036, 0.0, 0.036)):
        d = umin(d, capsule(p, (0.474, 0.505, 0.055 + z), (0.458, 0.462, 0.058 + z * 1.1), 0.026, 0.021), 0.012)
        d = np.minimum(d, capsule(p, (0.46, 0.458, 0.06 + z * 1.1), (0.45, 0.44, 0.062 + z * 1.12), 0.0125, 0.006))
    return umin(d, capsule(p, (0.455, 0.54, 0.105), (0.436, 0.505, 0.122), 0.024, 0.019), 0.014)


def paw_paint(p, n):
    c = fur_colour(p, n)
    return Paint(mix(mix(c, FUR_DEEP, step(0.53, 0.47, p[:, 1]) * 0.6), rgb('#2a1a14'), step(0.454, 0.447, p[:, 1])), 0.8)


SHOE = dict(sole='#f4f1ea', body='#1d3b2c', panel='#12251c', cap='#f4f1ea', laces='#ffffff', bolt='#f4f1ea')


def parts():
    out = [
        Part('head', head, head_paint, only('head'), (-0.36, 0.9, -0.42), (0.36, 1.73, 0.58), 5200, 0.0125, group='fur', detail=1.7, fur=head_fur, shade=('orange', 'collar', 'ears')),
        Part('orange', orange, orange_paint, only('orange'), (-0.17, 1.6, -0.22), (0.17, 1.93, 0.12), 1100, 0.012, detail=0.9, shade=('stalk',)),
        Part('stalk', stalk, stalk_paint, only('orange'), (-0.06, 1.86, -0.12), (0.23, 2.0, 0.03), 500, 0.0055, 0.05),
        Part('under', under, furry, only('hips'), (-0.44, 0.29, -0.39), (0.44, 0.74, 0.39), 1500, 0.014, group='fur', fur=lambda p: step(0.56, 0.5, p[:, 1]), shade=('body',)),
        Part('body', body, knit(body, body_seam), along('chest', 0.76, 'spine', 0.6, 'hips', blend=0.09), (-0.5, 0.45, -0.45), (0.5, 1.17, 0.46), 3600, 0.013, detail=0.9, shade=('collar',)),
        Part('collar', collar, knit(collar), only('chest'), (-0.46, 0.8, -0.5), (0.46, 1.32, 0.42), 2600, 0.013, detail=0.9, shade=('body', 'head')),
        Part('strings', strings, strings_paint, along('chest', 0.76, 'spine', blend=0.09), (-0.13, 0.72, 0.31), (0.13, 1.03, 0.45), 700, 0.0065, 0.06, detail=1.2),
    ]
    for s, m in (('l', 1), ('r', -1)):

        def add(name, f, paint, bones, lo, hi, *rest, **more):
            a, b = (lo[0], hi[0]) if m > 0 else (-hi[0], -lo[0])
            g = sided(f, m)
            out.append(Part(s + name, g, paint(g), bones, (a, *lo[1:]), (b, *hi[1:]), *rest, **more))

        add('ear', ear, lambda g: sided_paint(ear_paint, m), only(s + 'earp'), (0.12, 1.49, -0.2), (0.32, 1.7, -0.02), 700, 0.007, shade=('head',))
        add('stump', stump, lambda g: furry, along('hips', 0.44, s + 'thigh', 0.3, s + 'shin', blend=0.07), (0.0, 0.1, -0.24), (0.38, 0.5, 0.23), 900, 0.013, group='fur', fur=lambda p: step(0.2, 0.28, p[:, 1]), shade=('under', s + 'shoe'))
        add('sleeve', sleeve, lambda g: knit(g), along(s + 'arm', 0.76, s + 'fore', blend=0.08), (0.17, 0.54, -0.18), (0.65, 1.13, 0.21), 2000, 0.012, detail=0.9, longest=0.07, shade=(s + 'paw',))
        add('paw', paw, lambda g: paw_paint, only(s + 'hand'), (0.39, 0.42, -0.03), (0.56, 0.63, 0.16), 900, 0.0075, shade=(s + 'sleeve',))
        f, paint, lo, hi = shoe_at(0.195, 0.02, 1.52, SHOE, m, 0.16)
        out.append(Part(s + 'shoe', f, paint, only(s + 'foot'), lo, hi, 3200, 0.009, detail=0.9, shade=(s + 'stump',)))
    return out


EXTRA = None
