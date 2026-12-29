"""Everything Purple Ninja does. Times are in seconds."""
import bpy
import numpy as np
from mathutils import Matrix

import shape
from kit import unit
from motion import ANKLE, Recorded, Tails, places, play, pose, spin, turn
from shape import side
from rig import BONES

FPS = 30
REC = Recorded()


def still(t):
    return (0.25 * np.sin(t * 1.3), 0, -0.35 + 0.3 * np.sin(t * 0.9))


def breeze(t):
    """Carries the scarf out to one side, as in the artwork."""
    w = np.pi * 2 / 6
    return (-3.3 + 0.9 * np.sin(2 * w * t), 0.9 + 0.5 * np.sin(3 * w * t), -1.3 + 0.4 * np.sin(w * t))


def rec(clip, seconds=None, start=0, **k):
    long = seconds or (REC.frames(clip) - 1) / REC.fps
    return long, lambda t: REC.pose(clip, (start + t) * REC.fps, **k)


def larger(clip, by, lean):
    """The same movement with a longer reach: every turn of the limbs is taken
    further from the middle of the stride."""
    parts = [f'{k}.{n}' for k in ('arm', 'forearm', 'thigh', 'shin') for n in 'lr']
    n = REC.frames(clip) - 1
    all_ = [REC.pose(clip, i)[0] for i in range(n)]
    mean = {}
    for k in parts:
        u, _, v = np.linalg.svd(sum(G[k] for G in all_))
        mean[k] = u @ v
    tip = turn(pitch=lean)

    def more(G, f):
        G = dict(G)
        for k in parts:
            d = Matrix(mean[k].T @ G[k]).to_quaternion()
            if d.w < 0:
                d.negate()
            axis, a = d.to_axis_angle()
            new = mean[k] @ np.array(Matrix.Rotation(a * by, 3, axis))
            if k[:4] in ('arm.', 'fore'):
                new = tip @ new
            if k.startswith('forearm'):
                # Elbows well bent, as in a sprint.
                e = new @ unit(np.cross(side(shape.ELBOW - shape.SHOULDER, 1 if k[-1] == 'l' else -1), [0, 0, 1]))
                new = spin(e, 26) @ new
                h = 'hand' + k[7:]
                turned = new @ G[k].T
                for b in BONES:
                    if b == h or (b.endswith(k[-2:]) and b[:-3] in ('index', 'middle', 'ring', 'little', 'thumb')):
                        G[b] = turned @ G[b]
            G[k] = new
        for k, part in (('hips', 0.4), ('spine', 0.8), ('chest', 1), ('neck', 0.8), ('head', 0.45), ('collar.l', 1), ('collar.r', 1), ('eye.l', 0.45), ('eye.r', 0.45)):
            G[k] = turn(pitch=lean * part) @ G[k]
        return G

    return more


def both(**k):
    """The same for each side: x is given for the left."""
    out = {}
    for name, v in k.items():
        for n, s in (('l', 1), ('r', -1)):
            w = v
            if name in ('hand', 'elbow', 'palm', 'aim', 'foot', 'knee'):
                w = (v[0] * s, v[1], v[2])
            elif name == 'tilt':
                w = (v[0] * s, v[1], v[2] * s)
            out[f'{name}.{n}'] = w
    return out


AX, AY, AZ = ANKLE
FOLDED = {
    'hand.l': (-0.055, 1.075, 0.205), 'elbow.l': (0.9, -0.55, 0.10), 'palm.l': (0, -0.25, -1), 'aim.l': (-1, 0.22, 0.02), 'curl.l': 0.35,
    'hand.r': (0.075, 1.115, 0.262), 'elbow.r': (-0.9, -0.55, 0.12), 'palm.r': (0, -0.15, -1), 'aim.r': (1, 0.12, -0.18), 'curl.r': 0.30,
    'thumb.l': 0.45, 'thumb.r': 0.5, 'collar.l': (-10, -2), 'collar.r': (10, -2),
}
STAND = both(foot=(0.205, AY, AZ), tilt=(6, 0, 0), knee=(0.2, 0, 1)) | {'at': (0, 0.848, 0)}


def breathing(t):
    """Arms folded, weight shifting from leg to leg, eyes on the room."""
    s, b = np.sin(t * np.pi * 2 / 6), np.sin(t * np.pi * 2 / 3)
    glance = np.sin(t * np.pi * 2 / 6 + 0.9) ** 3
    p = STAND | FOLDED
    p |= {'at': (0.018 * s, 0.846 + 0.003 * b, 0), 'hips': (2 * s, 0, 1.6 * s), 'spine': (0, -1 + 0.8 * b, -1.5 * s), 'chest': (-2 * s, -2.0 + 1.4 * b, -1.0 * s), 'head': (13 * glance, 5 - 1.2 * b, 3 * s)}
    lift = 0.005 * b
    for n in 'lr':
        h = p['hand.' + n]
        p['hand.' + n] = (h[0], h[1] + lift, h[2] + 0.004 * b)
    return pose(p)


READY = STAND | both(hand=(0.31, 0.93, 0.20), elbow=(0.7, -0.3, -0.7), palm=(-0.8, 0, -0.5), curl=0.9, thumb=0.8) | {'at': (0, 0.80, 0), 'spine': (0, 5, 0), 'chest': (0, 5, 0), 'head': (0, -6, 0)}

JUMP = [
    (0.00, READY),
    (0.17, {'at': (0, 0.585, -0.05), 'hips': (0, 24, 0), 'spine': (0, 14, 0), 'chest': (0, 12, 0), 'head': (0, -34, 0)} | both(hand=(0.34, 0.95, -0.36), elbow=(0.6, 0.5, -0.6), palm=(-1, 0, 0), foot=(0.205, AY, AZ))),
    (0.30, {'at': (0, 0.93, 0.02), 'hips': (0, 4, 0), 'spine': (0, -4, 0), 'chest': (0, -6, 0), 'head': (0, -8, 0), 'hand.r': (-0.24, 1.52, 0.26), 'elbow.r': (-0.9, 0, 0.1), 'palm.r': (0.6, 0, -0.6), 'hand.l': (0.42, 1.18, 0.12), 'elbow.l': (0.5, -0.6, -0.5)} | both(foot=(0.19, 0.19, -0.05), tilt=(4, 48, 0), toe=30)),
    (0.50, {'at': (0, 1.36, 0.02), 'hips': (-10, 10, 0), 'spine': (6, 2, 0), 'chest': (10, 0, 4), 'head': (-4, -6, 0), 'hand.r': (-0.30, 1.72, 0.10), 'hand.l': (0.52, 1.10, -0.10), 'palm.l': (0, -1, 0), 'elbow.l': (0.4, -0.5, -0.7),
        'foot.l': (0.17, 1.06, 0.20), 'tilt.l': (0, 18, 0), 'foot.r': (-0.17, 0.77, -0.33), 'tilt.r': (0, 62, 0), 'toe.l': 0, 'toe.r': 0}),
    (0.72, {'at': (0, 1.20, 0.0), 'hips': (0, 6, 0), 'spine': (0, 6, 0), 'chest': (0, 4, 0), 'head': (0, 4, 0), 'hand.r': (-0.50, 1.36, 0.10), 'hand.l': (0.50, 1.33, 0.08), 'elbow.r': (-0.6, -0.5, -0.4), 'palm.r': (0, -1, 0),
        'foot.l': (0.19, 0.52, 0.07), 'tilt.l': (4, 8, 0), 'foot.r': (-0.19, 0.50, 0.0), 'tilt.r': (-4, 16, 0)}),
    (0.86, {'at': (0, 0.835, -0.01), 'hips': (0, 8, 0)} | both(foot=(0.205, AY + 0.015, AZ), tilt=(6, 6, 0), hand=(0.50, 1.18, 0.12))),
    (1.00, {'at': (0, 0.555, -0.05), 'hips': (0, 22, 0), 'spine': (0, 14, 0), 'chest': (0, 10, 0), 'head': (0, -28, 0)} | both(foot=(0.205, AY, AZ), tilt=(6, 0, 0), hand=(0.46, 0.92, 0.22), palm=(0, -1, 0.2), curl=0.35, thumb=0.2)),
    (1.36, READY),
    (1.50, {}),
]

LOW = {
    'at': (0, 0.185, -0.10), 'hips': (-16, -34, 6), 'spine': (4, 8, -2), 'chest': (8, 14, -4), 'head': (6, 14, 0),
    # The leading leg reaches out along the ground, the other is folded under.
    'foot.l': (0.16, 0.128, 0.62), 'tilt.l': (4, -40, 4), 'knee.l': (0.15, 1, 0.2), 'toe.l': 0,
    'foot.r': (-0.12, 0.115, 0.10), 'tilt.r': (55, 52, 30), 'knee.r': (-0.9, 0.55, 0.6), 'toe.r': 0,
    # One hand skims the ground behind, the other keeps the balance.
    'hand.r': (-0.50, 0.88, -0.20), 'elbow.r': (-0.6, 0.2, -0.8), 'palm.r': (0.1, -1, -0.2), 'aim.r': (0, 0, 0), 'curl.r': 0.1, 'thumb.r': 0.0, 'spread.r': 8,
    'hand.l': (0.42, 1.22, 0.24), 'elbow.l': (0.8, -0.5, 0), 'palm.l': (0, -0.8, 0.5), 'curl.l': 0.25, 'thumb.l': 0.1, 'spread.l': 5,
}
RUNNING = {
    'at': (0, 0.80, 0.02), 'hips': (6, 12, 0), 'spine': (-4, 8, 0), 'chest': (-6, 8, 0), 'head': (4, -16, 0),
    'foot.l': (0.13, 0.19, 0.34), 'tilt.l': (0, -14, 0), 'knee.l': (0.1, 0.2, 1), 'foot.r': (-0.13, 0.22, -0.36), 'tilt.r': (0, 50, 0), 'knee.r': (-0.1, 0, 1), 'toe.r': 25, 'toe.l': 0,
    'hand.l': (0.30, 0.96, -0.12), 'elbow.l': (0.5, 0, -1), 'palm.l': (-1, 0, 0), 'hand.r': (-0.20, 1.10, 0.26), 'elbow.r': (-0.6, -0.8, -0.4), 'palm.r': (0.9, 0, -0.4),
    'curl.l': 0.85, 'curl.r': 0.85, 'thumb.l': 0.7, 'thumb.r': 0.7, 'spread.l': 0, 'spread.r': 0,
}
SLIDE = [
    (0.00, RUNNING),
    (0.13, {'at': (0, 0.62, -0.04), 'hips': (-6, -14, 3), 'spine': (0, 8, 0), 'chest': (2, 10, 0), 'head': (4, 0, 0), 'foot.l': (0.16, 0.165, 0.50), 'tilt.l': (2, -28, 0), 'knee.l': (0.12, 0.6, 1),
        'foot.r': (-0.17, 0.20, -0.16), 'tilt.r': (18, 46, 10), 'knee.r': (-0.5, 0.2, 1), 'toe.r': 10, 'hand.r': (-0.42, 1.00, -0.10), 'hand.l': (0.40, 1.12, 0.16), 'curl.l': 0.4, 'curl.r': 0.3, 'palm.r': (0.3, -1, 0), 'palm.l': (-0.3, -0.8, 0.2)}),
    (0.27, LOW),
    (0.48, {'at': (0, 0.190, -0.10), 'chest': (6, 16, -5), 'hand.l': (0.43, 1.25, 0.22)}),
    (0.72, {'at': (0, 0.185, -0.10), 'chest': (9, 13, -3), 'hand.l': (0.42, 1.20, 0.25)}),
    (0.94, {'at': (0, 0.50, 0.04), 'hips': (-6, 10, 0), 'spine': (0, 14, 0), 'chest': (0, 12, 0), 'head': (0, -22, 0), 'foot.l': (0.15, AY, 0.26), 'tilt.l': (0, 0, 0), 'knee.l': (0.15, 0.4, 1), 'foot.r': (-0.16, 0.19, -0.26), 'tilt.r': (6, 46, 4), 'knee.r': (-0.3, 0, 1), 'toe.r': 30,
        'hand.r': (-0.30, 0.93, 0.18), 'elbow.r': (-0.6, -0.3, -0.7), 'palm.r': (0.8, 0, -0.3), 'hand.l': (0.36, 0.95, -0.14), 'elbow.l': (0.5, 0, -1), 'curl.l': 0.8, 'curl.r': 0.8, 'spread.l': 0, 'spread.r': 0}),
    (1.15, RUNNING),
]

HERO = {
    'at': (0, 0.775, 0), 'hips': (-14, 0, 0), 'spine': (4, -4, 0), 'chest': (8, -8, 3), 'head': (2, 4, -3),
    'foot.l': (0.30, AY, 0.08), 'tilt.l': (20, 0, 0), 'foot.r': (-0.29, AY, -0.10), 'tilt.r': (-26, 0, 0), 'knee.l': (0.5, 0, 1), 'knee.r': (-0.6, 0, 1), 'toe.l': 0, 'toe.r': 0,
    'hand.r': (-0.33, 1.72, 0.10), 'elbow.r': (-1, 0.1, 0.2), 'palm.r': (0.3, 0, -1), 'aim.r': (0, 0, 0), 'curl.r': 1.0, 'thumb.r': 1.0,
    'hand.l': (0.27, 0.93, 0.13), 'elbow.l': (1, 0, -0.5), 'palm.l': (-0.7, -0.5, -0.2), 'curl.l': 1.0, 'thumb.l': 1.0,
}
PUMP = {'at': (0, 0.72, 0), 'chest': (4, 6, -2), 'head': (2, -2, 2), 'hand.r': (-0.36, 1.28, 0.26), 'elbow.r': (-0.8, -0.8, 0), 'palm.r': (0.2, 0.2, -1)}
CELEBRATE = [
    (0.00, STAND | FOLDED | {'spine': (0, -1, 0), 'chest': (0, -2, 0), 'head': (0, 5, 0), 'whirl': 0}),
    (0.12, {}),
    (0.40, {'at': (0, 0.60, -0.03), 'hips': (26, 20, 0), 'spine': (12, 12, 0), 'chest': (16, 8, 0), 'head': (-34, -22, 0)} | both(aim=(0, 0, 0), collar=(0, 0)) | {'hand.r': (-0.30, 0.90, 0.24), 'elbow.r': (-0.7, 0, -0.7), 'palm.r': (0.8, 0, -0.4), 'hand.l': (0.42, 0.95, -0.20), 'elbow.l': (0.6, 0.2, -0.7), 'palm.l': (-1, 0, 0), 'curl.l': 1, 'curl.r': 1, 'thumb.l': 1, 'thumb.r': 1}),
    (0.56, {'at': (0, 0.95, 0), 'hips': (0, 0, 0), 'spine': (-4, -4, 0), 'chest': (-8, -6, 0), 'head': (0, 0, 0), 'hand.r': (-0.24, 1.60, 0.24), 'elbow.r': (-0.9, 0, 0.1), 'palm.r': (0.3, 0, -1), 'hand.l': (0.36, 1.02, 0.06), 'whirl': -50} | both(foot=(0.17, 0.21, -0.03), tilt=(2, 50, 0), toe=28)),
    (0.78, {'at': (0, 1.33, 0), 'hand.r': (-0.24, 1.78, 0.05), 'hand.l': (0.28, 0.98, 0.10), 'whirl': -190, 'head': (0, -8, 0), 'foot.l': (0.15, 0.98, 0.10), 'tilt.l': (0, 30, 0), 'foot.r': (-0.14, 0.60, -0.06), 'tilt.r': (0, 58, 0), 'toe.l': 0, 'toe.r': 0}),
    (1.02, {'at': (0, 1.02, 0), 'hand.r': (-0.42, 1.50, 0.10), 'hand.l': (0.46, 1.20, 0.05), 'whirl': -330, 'head': (0, 4, 0), 'foot.l': (0.25, 0.33, 0.06), 'tilt.l': (12, 12, 0), 'foot.r': (-0.24, 0.31, -0.05), 'tilt.r': (-16, 18, 0)}),
    (1.12, {'at': (0, 0.84, 0), 'whirl': -354} | {k: v for k, v in HERO.items() if k.startswith(('foot', 'tilt', 'knee', 'toe'))}),
    (1.26, {'at': (0, 0.60, -0.02), 'hips': (-14, 16, 0), 'spine': (4, 10, 0), 'chest': (4, 10, 0), 'head': (6, -26, 0), 'hand.r': (-0.42, 0.98, 0.24), 'hand.l': (0.42, 0.98, 0.18), 'elbow.r': (-0.9, -0.2, -0.4), 'elbow.l': (0.9, -0.2, -0.4), 'palm.r': (0.6, -0.5, -0.5), 'whirl': -360}),
    (1.58, HERO),
    (1.80, PUMP),
    (2.00, HERO),
    (2.22, PUMP),
    (2.44, HERO),
    (3.05, {'at': (0, 0.780, 0), 'chest': (8, -7, 3), 'head': (-4, 4, -2)}),
    (3.55, STAND | FOLDED | {'hips': (0, 0, 0), 'spine': (0, -1, 0), 'chest': (0, -2, 0), 'head': (0, 5, 0)}),
    (3.70, {}),
]


def keyed(keys):
    f = play(keys)
    return keys[-1][0], lambda t: pose(f(t))


# name: (seconds, time -> pose, loops, wind)
MOVES = {
    'Idle': (6.0, breathing, True, breeze),
    'Run': (*rec('run', more=larger('run', 1.28, 9)), True, lambda t: (0.5 * np.sin(t * 9), 0.2, -5.2)),
    'Jump': (*keyed(JUMP), False, lambda t: (0.2, 0, -1.2)),
    'Slide': (*keyed(SLIDE), False, lambda t: (0, 0.9, -5.0)),
    'Celebrate': (*keyed(CELEBRATE), False, still),
}
MOVES = {k: (a, c, b, d) for k, (a, b, c, d) in MOVES.items()}

C = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float)  # y up to Blender


def frames(name):
    """Every frame of a move, with the scarf worked out for it."""
    long, loops, at, wind = MOVES[name]
    n = max(2, round(long * FPS))
    tails = Tails()
    out = []
    turns = 4 if loops else 1
    if not loops:  # let the scarf settle first
        G, hips = at(0)
        for _ in range(45):
            tails.step(G, places({k: G.get(k, np.eye(3)) for k in BONES}, hips), wind, 1 / FPS)
    for r in range(turns):
        for i in range(n + (r == turns - 1)):
            G, hips = at(i / n * long if not (loops and i == n) else 0)
            tails.step(G, places({k: G.get(k, np.eye(3)) for k in BONES}, hips), wind, 1 / FPS)
            if r == turns - 1:
                out.append((G, hips))
    if loops:  # the scarf has to come back to where it began
        for k in [b for b in BONES if b.startswith('tail')]:
            for i in range(n - 4, n + 1):
                u = (i - (n - 5)) / 5
                m = out[i][0][k] * (1 - u) + out[0][0][k] * u
                a, _, b = np.linalg.svd(m)
                out[i][0][k] = a @ b
    return out


def animate(rig, names=None):
    from shape import HIPS

    rest = {n: np.array(rig.data.bones[n].matrix_local.to_3x3()) for n in BONES}
    for b in rig.pose.bones:
        b.rotation_mode = 'QUATERNION'
    bpy.context.scene.render.fps = FPS
    rig.animation_data_create()
    for name in names or MOVES:
        act = bpy.data.actions.new(name)
        act.use_fake_user = True
        rig.animation_data.action = act
        last = {}
        for f, (G, hips) in enumerate(frames(name)):
            B = {k: C @ v @ C.T for k, v in G.items()}
            for n, (up, *_) in BONES.items():
                g = B[n] if up is None else B[up].T @ B[n]
                q = Matrix(rest[n].T @ g @ rest[n]).to_quaternion()
                if n in last and q.dot(last[n]) < 0:
                    q.negate()
                last[n] = q
                pb = rig.pose.bones[n]
                pb.rotation_quaternion = q
                pb.keyframe_insert('rotation_quaternion', frame=f)
                if up is None:
                    pb.location = Matrix(rest[n].T) @ Matrix(C) @ __import__('mathutils').Vector(np.asarray(hips) - HIPS)
                    pb.keyframe_insert('location', frame=f)
    return rig
