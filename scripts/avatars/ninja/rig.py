"""The skeleton, and which bones move which points."""
import bpy
import numpy as np

from gear import FINGERS, FORE, finger_line, foot, thumb_line
from headgear import EYE, TAILS
from kit import place, points, step, to_blender, unit
from shape import settle, ANKLE, BALL, CHEST, COLLAR, ELBOW, HAND, HEAD, HIP, HIPS, KNEE, NECK, SHOULDER, SPINE, WRIST, side

LINKS = 7  # in each end of the scarf


def bones():
    """name: (parent, start, end)"""
    b = {
        'hips': (None, HIPS, SPINE),
        'spine': ('hips', SPINE, CHEST),
        'chest': ('spine', CHEST, NECK),
        'neck': ('chest', NECK, HEAD),
        'head': ('neck', HEAD, HEAD + [0, 0.4, 0]),
    }
    for s, n in ((1, 'l'), (-1, 'r')):
        S = lambda p: side(p, s)
        b |= {
            f'collar.{n}': ('chest', S(COLLAR), S(SHOULDER)),
            f'arm.{n}': (f'collar.{n}', S(SHOULDER), S(ELBOW)),
            f'forearm.{n}': (f'arm.{n}', S(ELBOW), S(WRIST)),
            f'hand.{n}': (f'forearm.{n}', S(WRIST), S(WRIST + HAND * 0.1)),
            f'thigh.{n}': ('hips', S(HIP), S(KNEE)),
            f'shin.{n}': (f'thigh.{n}', S(KNEE), S(ANKLE)),
            f'foot.{n}': (f'shin.{n}', S(ANKLE), S(BALL)),
            f'toe.{n}': (f'foot.{n}', S(BALL), S(BALL + FORE * 0.09)),
            f'eye.{n}': ('head', S(EYE), S(EYE + [0, 0, 0.03])),
        }
        for name, base, t, long, r, fan in FINGERS:
            q = finger_line(base, t, long, fan)
            for i in range(3):
                b[f'{name}{i + 1}.{n}'] = (f'{name}{i}.{n}' if i else f'hand.{n}', S(q[i]), S(q[i + 1]))
        q = thumb_line()
        for i in range(3):
            b[f'thumb{i + 1}.{n}'] = (f'thumb{i}.{n}' if i else f'hand.{n}', S(q[i]), S(q[i + 1]))
    for name, at, d, long, *_ in TAILS:
        for i in range(LINKS):
            b[f'tail.{name}{i}'] = (f'tail.{name}{i - 1}' if i else 'chest', at + d * long * i / LINKS, at + d * long * (i + 1) / LINKS)
    return b


BONES = {k: (up, settle(a), settle(b)) for k, (up, a, b) in bones().items()}


def armature():
    a = bpy.data.objects.new('ninja', bpy.data.armatures.new('ninja'))
    bpy.context.collection.objects.link(a)
    bpy.context.view_layer.objects.active = a
    bpy.ops.object.mode_set(mode='EDIT')
    for n, (up, p, q) in BONES.items():
        e = a.data.edit_bones.new(n)
        e.head, e.tail = to_blender(p)[0], to_blender(q)[0]
        e.roll = 0
        if up:
            e.parent = a.data.edit_bones[up]
    bpy.ops.object.mode_set(mode='OBJECT')
    return a


# ----------------------------------------------------------------- Weights
def past(p, joint, way, soft):
    """0 before a joint and 1 beyond it, going `way`."""
    return step((p - joint) @ unit(way), -soft, soft)


def upper(p):
    """The jacket, and anything worn on it."""
    w = {}
    y = p[:, 1]
    spine, chest = step(y, 0.95, 1.06), step(y, 1.08, 1.22)
    body = {'hips': 1 - spine, 'spine': spine * (1 - chest), 'chest': chest}
    arms = np.zeros(len(p))
    for s, n in ((1, 'l'), (-1, 'r')):
        S = lambda q: side(q, s)
        x = p[:, 0] * s
        # Across the armhole, tilted so that the armpit stays with the body.
        out = past(p, S(SHOULDER + [0.004, -0.004, 0]), S(np.array([0.90, -0.30, 0])), 0.062) * (x > 0.1)
        # Below the armpit only the sleeve is arm.
        out = out * np.maximum(step(y, 1.165, 1.225), step(x, 0.222, 0.246))
        lift = step(x, 0.05, 0.19) * step(y, 1.20, 1.31) * (1 - out)
        low = past(p, S(ELBOW), S(WRIST - SHOULDER), 0.052) * out
        w[f'arm.{n}'] = out - low
        w[f'forearm.{n}'] = low
        w[f'collar.{n}'] = lift * 0.75
        arms += out + lift * 0.75
    for k, v in body.items():
        w[k] = v * np.clip(1 - arms, 0, 1)
    return w


def lower(p):
    w = {}
    y = p[:, 1]
    legs = np.zeros(len(p))
    for s, n in ((1, 'l'), (-1, 'r')):
        S = lambda q: side(q, s)
        half = step(p[:, 0] * s, -0.018, 0.018)
        out = past(p, S(HIP + [0, -0.030, 0]), S(np.array([0.28, -0.96, 0])), 0.085) * half
        low = past(p, S(KNEE), S(ANKLE - HIP), 0.060) * out
        w[f'thigh.{n}'], w[f'shin.{n}'] = out - low, low
        legs += out
    w['hips'] = np.clip(1 - legs, 0, 1)
    return w


def boot(p, n):
    s = 1 if n == 'l' else -1
    q = side(p, s)
    up = step(q[:, 1], 0.105, 0.185)
    toe = step((q - BALL) @ FORE, -0.03, 0.03) * (1 - up)
    return {f'shin.{n}': up, f'toe.{n}': toe, f'foot.{n}': 1 - up - toe}


def glove(p, n):
    s = 1 if n == 'l' else -1
    q = side(p, s)
    lines = {name: finger_line(base, t, long, fan) for name, base, t, long, r, fan in FINGERS}
    lines['thumb'] = thumb_line()
    best = np.full(len(q), 1e9)
    which = np.zeros(len(q), int)
    names = list(lines)
    for i, k in enumerate(names):
        for a, b in zip(lines[k][:-1], lines[k][1:]):
            t = np.clip((q - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
            d = np.linalg.norm(q - a - t[:, None] * (b - a), axis=1)
            which[d < best] = i
            best = np.minimum(best, d)
    w = {f'hand.{n}': np.ones(len(q))}
    for i, k in enumerate(names):
        mine = which == i
        l = lines[k]
        on = [past(q, l[j], l[j + 1] - (l[j - 1] if j else l[0] - (l[1] - l[0])), (0.014, 0.008, 0.007)[j]) * mine for j in range(3)]
        on[1] = np.minimum(on[1], on[0])
        on[2] = np.minimum(on[2], on[1])
        w[f'{k}1.{n}'], w[f'{k}2.{n}'], w[f'{k}3.{n}'] = on[0] - on[1], on[1] - on[2], on[2]
        w[f'hand.{n}'] = w[f'hand.{n}'] - on[0]
    return w


def tail(p, name):
    at, d, long = next((a, d, l) for k, a, d, l, *_ in TAILS if k == name)
    t = np.clip((p - at) @ d / long * LINKS - 0.5, 0, LINKS - 1)
    # A smooth hand-over keeps the ribbon from kinking at the joints.
    w = np.stack([np.exp(-((t - i) ** 2) / 0.42) for i in range(LINKS)], 1)
    w /= w.sum(1, keepdims=True)
    return {f'tail.{name}{i}': w[:, i] for i in range(LINKS)}


def weigh(o, rig):
    kind, _, n = o.name.partition('.')
    p = points(o)
    one = np.ones(len(p))
    if kind in ('jacket', 'harness', 'backplate'):
        w = upper(p)
    elif kind == 'trousers':
        w = lower(p)
    elif kind in ('pocket', 'lid'):
        w = {f'thigh.{n}': one}
    elif kind in ('belt', 'buckle', 'pouches'):
        w = {'hips': one}
    elif kind == 'glove':
        w = glove(p, n)
    elif kind == 'guard':
        # Each finger's plate sits just behind its knuckle.
        w = {f'hand.{n}': one}
    elif kind in ('bracer', 'plate', 'armstraps'):
        w = {f'forearm.{n}': one}
    elif kind in ('sole', 'boot', 'toecap', 'bootstraps'):
        w = boot(p, n)
    elif kind == 'eye':
        w = {f'eye.{n}': one}
    elif kind == 'head':
        w = {'head': step(p[:, 1], 1.42, 1.48), 'neck': 1 - step(p[:, 1], 1.42, 1.48)}
    elif kind == 'hood':
        h, k = step(p[:, 1], 1.40, 1.485), step(p[:, 1], 1.335, 1.40)
        w = {'head': h, 'neck': (1 - h) * k, 'chest': (1 - h) * (1 - k)}
    elif kind == 'scarf':
        h, k = 0.40 * step(p[:, 1], 1.39, 1.46), step(p[:, 1], 1.33, 1.42)
        w = {'head': h, 'neck': (1 - h) * k * 0.75, 'chest': (1 - h) * (1 - k * 0.75)}
    elif kind == 'knot':
        w = {'chest': one}
    elif kind == 'tail':
        w = tail(p, n)
    else:
        raise ValueError(o.name)
    if kind in ('jacket', 'trousers', 'hood', 'scarf'):
        # Share each point's weights with its neighbours, so nothing tears.
        e = np.array([tuple(x.vertices) for x in o.data.edges])
        names, W = list(w), np.stack(list(w.values()), 1)
        n_ = np.bincount(e.ravel(), minlength=len(p))[:, None]
        for _ in range(10):
            t = np.zeros_like(W)
            np.add.at(t, e[:, 0], W[e[:, 1]])
            np.add.at(t, e[:, 1], W[e[:, 0]])
            W = 0.5 * W + 0.5 * t / np.maximum(n_, 1)
        # Four bones at most, as the games allow.
        if W.shape[1] > 4:
            W[W < np.sort(W, 1)[:, -4:-3]] = 0
        W /= W.sum(1, keepdims=True)
        w = dict(zip(names, W.T))
    for name, v in w.items():
        g = o.vertex_groups.new(name=name)
        for i in np.flatnonzero(v > 0.004):
            g.add([int(i)], float(v[i]), 'REPLACE')
    place(o, settle(p))
    m = o.modifiers.new('rig', 'ARMATURE')
    m.object = rig
    o.parent = rig
