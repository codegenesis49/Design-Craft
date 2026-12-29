"""A hoodie and trousers that are cut to fit any figure."""
import bpy
import numpy as np

from figure import BACK, side
from parts import (
    X, Y, Z, blend, both, colour, copy, curve, fold, hood_down, join, leg, limb, loft, normals, on, points, ribbed, rings, round_limb, seam, sleeve, soften, stack, step, strokes, tint, torso, tree, unit, weld,
)


def body_rows(F, wide, deep):
    """height, half width, half depth, forward, squareness: a loose top."""
    y = lambda k: F.HIPS[1] + (F.NECK[1] - F.HIPS[1]) * k
    return [(y(k), wide * w, deep * d, f, n) for k, w, d, f, n in (
        (-0.10, 0.88, 0.87, 0.000, 2.8), (0.02, 1.00, 1.00, 0.002, 2.8), (0.22, 1.00, 1.00, 0.006, 2.8), (0.45, 0.98, 0.99, 0.010, 2.8), (0.65, 0.97, 0.96, 0.010, 2.8), (0.80, 0.90, 0.84, 0.004, 2.6), (0.92, 0.66, 0.68, -0.004, 2.4), (1.02, 0.46, 0.56, -0.008, 2.2),
    )]


def hoodie(F, wide, deep, arm, main, dark, inner, cord=None, paint=None, hood=True, voxel=0.0046):
    """`arm`: how thick the sleeves are. `paint(p, colours)` adds a print and
    returns the colours and how far each point is raised."""
    rows = body_rows(F, wide, deep)
    top = F.NECK[1]
    arms = [sleeve(F, s, [(0.0, arm), (0.45, arm * 1.02), (1.0, arm * 0.96), (1.45, arm * 0.97), (1.70, arm * 0.90), (1.84, arm * 0.70)], inn=(F.SHOULDER[0] * 0.55, F.SHOULDER[1] - arm * 0.35, arm * 0.85), n=2.7) for s in (1, -1)]
    o = weld([torso(rows), *arms], 'hoodie', voxel, 10)
    lines, k = [], arm / 0.09
    hip, long = F.HIPS[1], top - F.HIPS[1]
    for s in (1, -1):
        a, b, c = (side(q, s) for q in (F.SHOULDER, F.ELBOW, F.WRIST))
        lines += rings(a, b, Z, arm * 1.15, [(0.55, 0.2, 2.6, -0.045 * k, 0.016 * k, 0.009 * k), (0.95, 0.5, 2.8, 0.04 * k, 0.016 * k, 0.010 * k), (0.25, 1.6 * s, 2.0, 0.05 * k, 0.016 * k, 0.007 * k), (0.72, -2.2, 2.2, 0.045 * k, 0.015 * k, 0.008 * k)])
        lines += stack(b, c, Z, arm * 1.05, 0.10, 0.74, 3, 0.010 * k, 0.015 * k)
        for ff in (1, -1):
            for dy, ln in ((0.0, 0.62), (-0.16, 0.52)):
                q = np.array([wide * 0.92 * s, hip + long * (0.62 + dy), deep * 0.8 * ff])
                lines.append(fold([q, q + [-ln * 0.5 * wide * s, 0.014, 0.04 * ff], q + [-ln * wide * s, 0.004 - dy * 0.05, 0.05 * ff]], 0.018 * k, 0.0070 * k))
            for x, ln, l2 in ((0.80, 0.24, 0.018), (0.55, 0.17, -0.012), (0.32, 0.24, 0.010)):
                q = np.array([x * wide * s, hip + long * 0.03, deep * 1.15 * ff])
                lines.append(fold([q, q + [l2 * s, ln * long * 0.5, 0], q + [l2 * 0.6 * s, ln * long, 0]], 0.018 * k, 0.0045 * k))
        lines.append(fold([[1.04 * wide * s, hip + long * 0.28, -0.08], [1.1 * wide * s, hip + long * 0.25, 0.02], [0.8 * wide * s, hip + long * 0.22, deep]], 0.018 * k, 0.009 * k))
    strokes(o, lines)
    soften(o, 1)
    strokes(o, [seam(round_limb(side(F.SHOULDER, s), side(F.ELBOW, s), 0.02, arm * 1.4), 0.005, 0.0042) for s in (1, -1)])
    p = points(o)
    # A pouch on the front.
    from parts import inside, push, raised

    y0, y1, y2 = (hip + long * q for q in (0.03, 0.15, 0.40))
    d = np.where(p[:, 2] > 0.04, inside([(-0.70 * wide, y0), (0.70 * wide, y0), (0.70 * wide, y1), (0.42 * wide, y2), (-0.42 * wide, y2), (-0.70 * wide, y1)], p[:, 0], p[:, 1]), -1)
    lift = 0.0090 * raised(d, 0.004) - 0.0018 * np.exp(-((d - 0.011) / 0.002) ** 2)
    c = blend(np.broadcast_to(colour(main), p.shape), dark, np.exp(-((d + 0.002) / 0.006) ** 2) * 0.8)
    if paint:
        c, up = paint(p, c)
        lift = lift + up
    push(o, lift)
    tint(o, c)
    made = [o]
    w, z = wide * 0.90, deep * 0.90
    y = lambda q: hip + long * q
    hem = ribbed('hem', [(0, y(-0.20), 0, w * 0.96, z * 0.96, 2.6), (0, y(-0.17), 0, w * 1.02, z * 1.02, 2.6), (0, y(-0.04), 0, w * 1.03, z * 1.03, 2.6), (0, y(0.02), 0, w * 0.96, z * 0.96, 2.6)], 92, 0.0018, k=552)
    made.append(tint(hem, dark))
    a, b = F.ELBOW, F.WRIST
    at = lambda t: a + (b - a) * t
    r = arm * 0.62
    cuff = ribbed('cuff.l', [(*at(0.72), r * 0.90, r * 0.90, 2.3), (*at(0.78), r * 1.04, r * 1.04, 2.3), (*at(0.98), r * 0.94, r * 0.94, 2.3), (*at(1.04), r * 0.78, r * 0.78, 2.3)], 30, 0.0016, BACK, 20, 210)
    made += both([tint(cuff, dark)])
    if hood:
        n = F.SHOULDER[0]
        h = hood_down(F, 'cowl', y=top + 0.010, wide=n * 0.80, deep=deep * 0.80, thick=0.036, back=0.046, drop=0.022, front=0.060, mid=-0.012, voxel=0.0050)
        fs = []
        for s in (1, -1):
            for g0, g1, up in ((0.5, 1.9, 0.008), (0.9, 2.6, 0.009), (1.6, 3.0, 0.010)):
                g = np.linspace(g0, g1, 12)
                fs.append(fold([[s * np.sin(q) * n * 1.12, top + 0.030 - 0.024 * np.cos(3 * q) - 0.03 * (q > 2) * (q - 2), np.cos(q) * n * 1.12 - 0.03] for q in g], 0.017, up))
        strokes(h, fs)
        q, m = points(h), normals(h)
        tint(h, blend(np.broadcast_to(colour(main), q.shape), inner, step(-(m * unit(q * [1, 0, 1] + [0, 0, 0.02])).sum(1), 0.1, 0.5)))
        made.append(h)
    if cord:
        s_ = tree(join([copy(x, 'a') for x in (o, *made[-1:])], 'tmp'))
        for s, k_ in ((1, 'l'), (-1, 'r')):
            line, _ = on(s_, cord_line(F, s) * [1, 1, 0] + [0, 0, 0.6], 0.0050)
            c_ = limb('c', np.c_[line, np.full((len(line), 2), 0.0058), np.full(len(line), 2.0)], X, 40, 12, 0.003)
            tip = limb('t', [(*(line[-1] + [0, 0.004, 0.001]), 0.0080, 0.0080, 2), (*(line[-1] - [0, 0.028, -0.001]), 0.0074, 0.0074, 2)], X, 8, 14, 0.003)
            made.append(join([tint(c_, cord), tint(tip, cord)], f'cord.{k_}'))
        bpy.data.objects.remove(bpy.data.objects['tmp'])
    return made


def cord_line(F, s):
    y, x = F.NECK[1], F.SHOULDER[0] * 0.34
    return np.array([(s * x, y - q, 0.0) for q in (0.075, 0.105, 0.140, 0.175, 0.205)])


def trousers(F, wide, deep, thigh, shin, main, dark, voxel=0.0046, paint=None):
    """`thigh` and `shin`: how thick the legs are at the top and the ankle."""
    y = F.HIP[1]
    hips = loft('hips', [((0, y + q, -0.002), X, Z, wide * w, deep * d, n) for q, w, d, n in curve([(-0.055, 0.66, 0.80, 2.6), (-0.015, 0.97, 0.98, 2.8), (0.045, 1.0, 1.0, 2.9), (0.115, 0.93, 0.92, 2.9)], 16)])
    legs = [leg(F, s, [(-0.10, thigh * 0.88, thigh * 1.04), (0.15, thigh, thigh * 1.10), (0.55, thigh, thigh * 1.06), (1.0, thigh * 0.97, thigh * 1.03), (1.35, shin * 1.06, shin * 1.12), (1.60, shin * 1.05, shin * 1.12), (1.78, shin * 0.84, shin * 0.92), (1.86, shin * 0.64, shin * 0.72)], 2.9) for s in (1, -1)]
    o = weld([hips, *legs], 'trousers', voxel, 9)
    lines = []
    long = F.KNEE[1] - F.ANKLE[1]
    for s in (1, -1):
        h, k, a = (side(q, s) for q in (F.HIP, F.KNEE, F.ANKLE))
        for ff in (1, -1):
            for dx, dy, ht in ((0.86, 0.045, 0.007), (0.78, -0.004, 0.008), (0.66, -0.050, 0.007)):
                q = np.array([0.016 * s, y - 0.070, deep * ff])
                lines.append(fold([q, q + [dx * wide * 0.55 * s, dy * 0.35 - 0.010, 0], q + [dx * wide * s, dy, 0]], 0.014, ht))
        r = thigh * 1.35
        lines += rings(h, k, Z, r, [(0.80, 3.14, 2.6, 0.03, 0.015, 0.0085), (0.94, 2.7, 2.4, -0.03, 0.015, 0.009), (0.62, 3.5, 2.0, -0.03, 0.013, 0.0065)])
        lines += rings(k, a, Z, r, [(0.12, 3.3, 2.6, 0.03, 0.015, 0.0085), (0.18, 0.5, 1.8, 0.03, 0.014, 0.0065)])
        lines += stack(k, a, Z, r, 0.34, 0.74, max(2, round(long / 0.075)), 0.0095, 0.0135)
    strokes(o, lines)
    soften(o, 1)
    strokes(o, [seam([[thigh * 0.9 * s + F.HIP[0] * s, y + 0.03, 0], [F.KNEE[0] * s + thigh * 1.2 * s, F.KNEE[1], 0], [F.ANKLE[0] * s + shin * 1.2 * s, F.ANKLE[1] + 0.05, 0]]) for s in (1, -1)])
    p = points(o)
    c = np.broadcast_to(colour(main), p.shape).copy()
    if paint:
        c = paint(p, c)
    tint(o, c)
    k, a = F.KNEE, F.ANKLE
    at = lambda t: k + (a - k) * t
    r = shin * 0.66
    cuff = ribbed('ankle.l', [(*at(0.76), r * 0.90, r * 1.02, 2.4), (*at(0.80), r * 1.05, r * 1.17, 2.4), (*at(0.92), r, r * 1.12, 2.4), (*at(0.97), r * 0.86, r * 0.98, 2.4)], 30, 0.0014, Z, 16, 210)
    return [o, *both([tint(cuff, dark)])]
