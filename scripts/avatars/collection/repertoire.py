"""The twelve moves that every character has. The names are the same for all of
them; how each one moves is their own (`STYLE` in the character's file)."""
import numpy as np
from mathutils import Matrix

import motion as ref
from act import FPS, REST, Swing, both, flip, full, play
from figure import THUMB, side
from kit import unit

AX, AY, AZ = ref.ANKLE
STAND = both(foot=(0.190, AY, AZ), tilt=(6, 0, 0), knee=(0.2, 0, 1), toe=0) | {'at': (0, 0.848, 0), 'hips': (0, 0, 0), 'spine': (0, 0, 0), 'chest': (0, 0, 0), 'head': (0, 0, 0)}
READY = STAND | both(hand=(0.32, 0.93, 0.18), elbow=(0.7, -0.3, -0.7), palm=(-0.8, 0, -0.5), aim=(0, 0, 0), curl=0.6, thumb=0.5, collar=(0, 0), spread=0) | {'at': (0, 0.815, 0), 'spine': (0, 4, 0), 'chest': (0, 4, 0), 'head': (0, -5, 0)}
RUNNING = {
    'at': (0, 0.80, 0.02), 'hips': (6, 12, 0), 'spine': (-4, 8, 0), 'chest': (-6, 8, 0), 'head': (4, -16, 0),
    'foot.l': (0.13, 0.19, 0.34), 'tilt.l': (0, -14, 0), 'knee.l': (0.1, 0.2, 1), 'foot.r': (-0.13, 0.22, -0.36), 'tilt.r': (0, 50, 0), 'knee.r': (-0.1, 0, 1), 'toe.r': 25, 'toe.l': 0,
    'hand.l': (0.30, 0.96, -0.12), 'elbow.l': (0.5, 0, -1), 'palm.l': (-1, 0, 0), 'hand.r': (-0.20, 1.10, 0.26), 'elbow.r': (-0.6, -0.8, -0.4), 'palm.r': (0.9, 0, -0.4),
    'curl.l': 0.8, 'curl.r': 0.8, 'thumb.l': 0.6, 'thumb.r': 0.6, 'spread.l': 0, 'spread.r': 0,
}
FALLING = {
    'at': (0, 0.87, -0.01), 'hips': (0, 8, 0), 'spine': (0, 6, 0), 'chest': (0, 4, 0), 'head': (0, 2, 0),
} | both(foot=(0.200, AY + 0.03, AZ), tilt=(6, 10, 0), toe=0, knee=(0.2, 0, 1), hand=(0.50, 1.24, 0.12), elbow=(0.7, -0.5, -0.4), palm=(0, -1, 0), curl=0.3, thumb=0.2)

JUMP = [
    (0.00, READY),
    (0.15, {'at': (0, 0.600, -0.05), 'hips': (0, 24, 0), 'spine': (0, 14, 0), 'chest': (0, 12, 0), 'head': (0, -34, 0)} | both(hand=(0.36, 0.95, -0.34), elbow=(0.6, 0.5, -0.6), palm=(-1, 0, 0), foot=(0.190, AY, AZ))),
    (0.27, {'at': (0, 0.93, 0.02), 'hips': (0, 4, 0), 'spine': (0, -4, 0), 'chest': (0, -6, 0), 'head': (0, -8, 0), 'hand.r': (-0.26, 1.52, 0.26), 'elbow.r': (-0.9, 0, 0.1), 'palm.r': (0.6, 0, -0.6), 'hand.l': (0.44, 1.18, 0.12), 'elbow.l': (0.5, -0.6, -0.5)} | both(foot=(0.17, 0.19, -0.05), tilt=(4, 48, 0), toe=30)),
    (0.47, {'at': (0, 1.36, 0.02), 'hips': (-10, 10, 0), 'spine': (6, 2, 0), 'chest': (10, 0, 4), 'head': (-4, -6, 0), 'hand.r': (-0.32, 1.72, 0.10), 'hand.l': (0.54, 1.10, -0.08), 'palm.l': (0, -1, 0), 'elbow.l': (0.4, -0.5, -0.7),
        'foot.l': (0.17, 1.02, 0.22), 'tilt.l': (0, 18, 0), 'foot.r': (-0.17, 0.77, -0.33), 'tilt.r': (0, 62, 0), 'toe.l': 0, 'toe.r': 0}),
    (0.69, {'at': (0, 1.20, 0.0), 'hips': (0, 6, 0), 'spine': (0, 6, 0), 'chest': (0, 4, 0), 'head': (0, 4, 0), 'hand.r': (-0.50, 1.38, 0.10), 'hand.l': (0.50, 1.36, 0.08), 'elbow.r': (-0.6, -0.5, -0.4), 'palm.r': (0, -1, 0),
        'foot.l': (0.19, 0.52, 0.07), 'tilt.l': (4, 10, 0), 'foot.r': (-0.19, 0.50, 0.0), 'tilt.r': (-4, 18, 0)}),
    (0.84, FALLING),
]
LAND = [
    (0.00, FALLING),
    (0.13, {'at': (0, 0.560, -0.05), 'hips': (0, 22, 0), 'spine': (0, 14, 0), 'chest': (0, 10, 0), 'head': (0, -28, 0)} | both(foot=(0.200, AY, AZ), tilt=(6, 0, 0), hand=(0.48, 0.92, 0.22), palm=(0, -1, 0.2), curl=0.35, thumb=0.2)),
    (0.22, {'at': (0, 0.575, -0.05), 'head': (0, -24, 0)}),
    (0.52, READY | {'at': (0, 0.86, 0)}),
    (0.70, READY | {'at': (0, 0.835, 0)}),
]
LOW = {
    'at': (0, 0.200, -0.10), 'hips': (-16, -34, 6), 'spine': (4, 8, -2), 'chest': (8, 14, -4), 'head': (6, 14, 0),
    'foot.l': (0.16, 0.128, 0.62), 'tilt.l': (4, -40, 4), 'knee.l': (0.15, 1, 0.2), 'toe.l': 0,
    'foot.r': (-0.12, 0.115, 0.10), 'tilt.r': (55, 52, 30), 'knee.r': (-0.9, 0.55, 0.6), 'toe.r': 0,
    'hand.r': (-0.50, 0.88, -0.20), 'elbow.r': (-0.6, 0.2, -0.8), 'palm.r': (0.1, -1, -0.2), 'curl.r': 0.1, 'thumb.r': 0.0, 'spread.r': 8,
    'hand.l': (0.42, 1.22, 0.24), 'elbow.l': (0.8, -0.5, 0), 'palm.l': (0, -0.8, 0.5), 'curl.l': 0.25, 'thumb.l': 0.1, 'spread.l': 5,
}
SLIDE = [
    (0.00, RUNNING),
    (0.13, {'at': (0, 0.62, -0.04), 'hips': (-6, -14, 3), 'spine': (0, 8, 0), 'chest': (2, 10, 0), 'head': (4, 0, 0), 'foot.l': (0.16, 0.165, 0.50), 'tilt.l': (2, -28, 0), 'knee.l': (0.12, 0.6, 1),
        'foot.r': (-0.17, 0.20, -0.16), 'tilt.r': (18, 46, 10), 'knee.r': (-0.5, 0.2, 1), 'toe.r': 10, 'hand.r': (-0.42, 1.00, -0.10), 'hand.l': (0.40, 1.12, 0.16), 'curl.l': 0.4, 'curl.r': 0.3, 'palm.r': (0.3, -1, 0), 'palm.l': (-0.3, -0.8, 0.2)}),
    (0.27, LOW),
    (0.48, {'at': (0, 0.205, -0.10), 'chest': (6, 16, -5), 'hand.l': (0.43, 1.25, 0.22)}),
    (0.72, {'at': (0, 0.200, -0.10), 'chest': (9, 13, -3), 'hand.l': (0.42, 1.20, 0.25)}),
    (0.94, {'at': (0, 0.50, 0.04), 'hips': (-6, 10, 0), 'spine': (0, 14, 0), 'chest': (0, 12, 0), 'head': (0, -22, 0), 'foot.l': (0.15, AY, 0.26), 'tilt.l': (0, 0, 0), 'knee.l': (0.15, 0.4, 1), 'foot.r': (-0.16, 0.19, -0.26), 'tilt.r': (6, 46, 4), 'knee.r': (-0.3, 0, 1), 'toe.r': 30,
        'hand.r': (-0.30, 0.93, 0.18), 'elbow.r': (-0.6, -0.3, -0.7), 'palm.r': (0.8, 0, -0.3), 'hand.l': (0.36, 0.95, -0.14), 'elbow.l': (0.5, 0, -1), 'curl.l': 0.8, 'curl.r': 0.8, 'spread.l': 0, 'spread.r': 0}),
    (1.15, RUNNING),
]
# A push off the right foot and a light landing on the left one.
LEFT = [
    (0.00, RUNNING),
    (0.10, {'at': (-0.03, 0.74, 0.0), 'hips': (10, 12, -10), 'spine': (4, 8, -4), 'chest': (6, 6, -4), 'head': (8, -14, 9), 'foot.r': (-0.30, AY, -0.05), 'tilt.r': (-10, 8, 0), 'toe.r': 0, 'knee.r': (-0.2, 0, 1), 'foot.l': (0.20, 0.30, 0.16), 'tilt.l': (12, 10, 0),
        'hand.l': (0.44, 1.10, 0.10), 'elbow.l': (0.7, -0.5, -0.5), 'hand.r': (-0.36, 1.02, 0.10), 'elbow.r': (-0.8, -0.4, -0.4)}),
    (0.22, {'at': (0.04, 0.88, 0.0), 'hips': (14, 8, -14), 'chest': (8, 4, -5), 'head': (6, -10, 12), 'foot.r': (-0.34, 0.30, -0.18), 'tilt.r': (-6, 40, -8), 'toe.r': 15, 'foot.l': (0.32, 0.24, 0.12), 'tilt.l': (12, 0, 6), 'hand.l': (0.52, 1.20, 0.06), 'hand.r': (-0.30, 0.95, 0.20)}),
    (0.34, {'at': (0.05, 0.745, 0.0), 'hips': (4, 12, 4), 'spine': (0, 8, 2), 'chest': (0, 8, 2), 'head': (2, -14, -4), 'foot.l': (0.26, AY, 0.10), 'tilt.l': (8, 0, 0), 'foot.r': (-0.14, 0.34, -0.22), 'tilt.r': (0, 44, 0), 'hand.l': (0.40, 1.00, 0.10), 'hand.r': (-0.34, 1.05, 0.16)}),
    (0.52, RUNNING),
]
RIGHT = [(t, flip(p)) for t, p in LEFT[:-1]] + [(LEFT[-1][0], flip(RUNNING))]
STUMBLE = [
    (0.00, RUNNING),
    (0.12, {'at': (0, 0.74, 0.10), 'hips': (8, 30, 4), 'spine': (4, 16, 0), 'chest': (6, 12, 4), 'head': (0, -30, 0), 'foot.r': (-0.14, 0.24, -0.38), 'tilt.r': (0, 62, 0), 'foot.l': (0.15, AY, 0.10), 'tilt.l': (0, 0, 0),
        'hand.l': (0.48, 1.30, 0.20), 'elbow.l': (0.8, -0.2, -0.4), 'palm.l': (0, -1, 0), 'hand.r': (-0.50, 1.36, 0.10), 'elbow.r': (-0.8, -0.2, -0.4), 'palm.r': (0, -1, 0), 'eyes': 1, 'mouth': 0, 'glum': 1, 'brow': 1} | {f'{k}.{n}': v for n in 'lr' for k, v in (('curl', 0.1), ('thumb', 0.0), ('spread', 9))}),
    (0.30, {'at': (0.03, 0.66, 0.16), 'hips': (-6, 40, -6), 'spine': (-6, 14, -4), 'chest': (-8, 10, -6), 'head': (4, -40, 4), 'foot.r': (-0.17, AY, 0.42), 'tilt.r': (-4, -6, 0), 'toe.r': 0, 'foot.l': (0.16, 0.22, -0.24), 'tilt.l': (4, 52, 0), 'toe.l': 20,
        'hand.l': (0.46, 1.44, -0.16), 'hand.r': (-0.46, 1.12, 0.34)}),
    (0.50, {'at': (-0.03, 0.70, 0.10), 'hips': (6, 22, 6), 'spine': (4, 10, 4), 'chest': (6, 8, 5), 'head': (-2, -26, -4), 'foot.l': (0.18, AY, 0.36), 'tilt.l': (4, 0, 0), 'toe.l': 0, 'foot.r': (-0.15, 0.24, -0.22), 'tilt.r': (-2, 50, 0), 'toe.r': 20,
        'hand.l': (0.50, 1.10, 0.28), 'hand.r': (-0.50, 1.40, -0.14)}),
    (0.70, {'at': (0, 0.77, 0.04), 'hips': (0, 14, 0), 'spine': (0, 9, 0), 'chest': (0, 8, 0), 'head': (0, -18, 0), 'foot.r': (-0.14, AY, 0.20), 'tilt.r': (0, 0, 0), 'foot.l': (0.14, 0.24, -0.30), 'tilt.l': (0, 50, 0), 'hand.l': (0.40, 1.05, 0.14), 'hand.r': (-0.40, 1.08, 0.02), 'brow': 0.4}),
    (0.95, RUNNING | {'mouth': 1, 'glum': 0, 'brow': 0, 'aim.l': (0, 0, 0)}),
]


def still(t):
    return (0.20 * np.sin(t * 1.3), 0, -0.25 + 0.25 * np.sin(t * 0.9))


def ahead(v, up=0.2):
    return lambda t: (0.5 * np.sin(t * 9), up, -v)


def keyed(actor, keys, loop=False):
    f = play(keys, loop)
    return keys[-1][0], lambda t: actor.pose(f(t))


def held(actor, keys, sway, start):
    """Keys, and then breathing in the last pose for as long as wanted."""
    f = play(keys)

    def at(t):
        p = f(t)
        k = np.clip((t - start) / 0.6, 0, 1)
        for n, v in sway(t).items():
            p[n] = np.asarray(p[n], float) + np.asarray(v, float) * k
        return actor.pose(p)

    return keys[-1][0], at


def moves(actor):
    """name: (seconds, time -> pose, loops, wind)"""
    s = actor.who.STYLE
    run, sprint = actor.run(**s['run']), actor.run(**s['sprint'])
    small = s.get('small', {})  # what the character changes in the shared moves
    fix = lambda keys, name: [(t, p | small.get(name, {}).get(i, {}) | small.get('always', {})) for i, (t, p) in enumerate(keys)]
    out = {
        'Idle': (*s['idle'](actor), True, s.get('idle_wind', still)),
        'Run': (*run, True, ahead(4.2)),
        'Sprint': (*sprint, True, ahead(6.6, 0.4)),
        'Jump': (*keyed(actor, fix(JUMP, 'Jump')), False, lambda t: (0.2, 1.4 * np.cos(t * 4.2), -1.2)),
        'Land': (*keyed(actor, fix(LAND, 'Land')), False, lambda t: (0, 1.2 * max(0, 1 - t * 6), -0.6)),
        'Slide': (*keyed(actor, fix(SLIDE, 'Slide')), False, lambda t: (0, 0.9, -4.2)),
        'Left': (*keyed(actor, fix(LEFT, 'Left')), False, lambda t: (-2.6 * np.sin(min(t / 0.45, 1) * np.pi), 0.2, -4.0)),
        'Right': (*keyed(actor, fix(RIGHT, 'Right')), False, lambda t: (2.6 * np.sin(min(t / 0.45, 1) * np.pi), 0.2, -4.0)),
        'Stumble': (*keyed(actor, fix(STUMBLE, 'Stumble')), False, ahead(3.0)),
        'Victory': (*s['victory'](actor), False, still),
        'Defeat': (*s['defeat'](actor), False, still),
        'Select': (*s['select'](actor), False, s.get('select_wind', still)),
    }
    from dances import dances

    return out | {k: (long, at, True, wind) for k, (long, at, wind) in dances(actor, small.get('always', {})).items()}


def unhurried(actor, was, G, most=40):
    """No joint turns further than this between two frames. Where an arm passes
    straight through its shoulder the elbow would otherwise flick round."""
    up = actor.up
    local = lambda A, n: A[n] if up[n] is None else A[up[n]].T @ A[n]
    out = {}
    for n in actor.sk.bones:
        if n not in G:
            continue
        a, b = local(was, n), local(G, n)
        d = a.T @ b
        turn = np.degrees(np.arccos(np.clip((np.trace(d) - 1) / 2, -1, 1)))
        if turn > most:
            b = a @ np.array(Matrix.Identity(3).to_quaternion().slerp(Matrix(d).to_quaternion(), most / turn).to_matrix())
            b = np.linalg.svd(b)
            b = b[0] @ b[2]
        out[n] = b if up[n] is None else out[up[n]] @ b
    return out


def frames(actor, move):
    """Every frame of a move, with everything that swings worked out for it."""
    long, at, loops, wind = move
    n = max(2, round(long * FPS))
    w = Swing(actor)
    out = []
    for _ in range(60 if not loops else 0):  # hanging still to begin with
        G, hips, face = at(0)
        w.step(G, hips, wind, 1 / FPS, face['orange'])
    was = None
    turns = max(3, int(np.ceil(4.0 / long))) if loops else 1
    for r in range(turns):
        for i in range(n + (r == turns - 1)):
            G, hips, face = at(i / n * long if not (loops and i == n) else 0)
            if not loops:
                was = G = unhurried(actor, was, dict(G)) if was else dict(G)
                G = dict(G)
                low = actor.lowest(G, actor.places({k: G.get(k, np.eye(3)) for k in actor.sk.bones}, hips))
                hips = np.asarray(hips, float) + [0, max(0.0, -low), 0]
            w.step(G, hips, wind, 1 / FPS, face['orange'])
            if r == turns - 1:
                out.append((G, hips, face))
    if loops:  # whatever swings has to come back to where it began
        loose = [b for b in actor.sk.bones if '.' in b and b.rsplit('.', 1)[0] in actor.sk.chains] + ([w.o['bone']] if w.o else [])
        m = min(8, n // 3)
        for k in loose:
            for i in range(n - m, n + 1):
                u = (i - (n - m)) / m
                u = u * u * (3 - 2 * u)
                a, _, b = np.linalg.svd(out[i][0][k] * (1 - u) + out[0][0][k] * u)
                out[i][0][k] = a @ b
    return out


C = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float)  # y up to Blender


def animate(actor, rig):
    import bpy
    from mathutils import Vector

    sk = actor.sk
    rest = {n: np.array(rig.data.bones[n].matrix_local.to_3x3()) for n in sk.bones}
    for b in rig.pose.bones:
        b.rotation_mode = 'QUATERNION'
    bpy.context.scene.render.fps = FPS
    rig.animation_data_create()
    facts = {}
    for name, move in moves(actor).items():
        act = bpy.data.actions.new(name)
        act.use_fake_user = True
        rig.animation_data.action = act
        rows = frames(actor, move)
        q = {n: [] for n in sk.bones}
        soles = []
        for G, hips, face in rows:
            B = {k: C @ G.get(k, G['head']) @ C.T for k in sk.bones}
            for n, u in sk.up.items():
                g = B[n] if u is None else B[u].T @ B[n]
                r = Matrix(rest[n].T @ g @ rest[n]).to_quaternion()
                if q[n] and r.dot(q[n][-1]) < 0:
                    r.negate()
                q[n].append(r)
            at = actor.places({k: G.get(k, np.eye(3)) for k in sk.bones}, hips)
            soles.append([(at[f'toe.{n}'] - G[f'toe.{n}'] @ (0.03 * np.array([0, 1, 0]))) for n in 'lr'])
        put = lambda bone, what, values: _keys(rig, act, bone, what, np.array(values)) if bone in sk.bones else None
        for n in sk.bones:
            put(n, 'rotation_quaternion', q[n])
        put('hips', 'location', [Matrix(rest['hips'].T) @ Matrix(C) @ Vector(np.asarray(h) - actor.F.HIPS) for _, h, _ in rows])
        # Bones of the face point forwards, so their own z is up.
        f = lambda k: np.array([r[2][k] for r in rows], float)
        for n in 'lr':
            show = np.maximum(f('eyes'), 0.001)
            put(f'eye.{n}', 'scale', np.stack([np.where(show < 0.05, 0.001, 1), np.where(show < 0.05, 0.001, 1), show], 1))
            put(f'joy.{n}', 'scale', np.repeat(np.maximum(f('joy'), 0.001)[:, None], 3, 1))
            put(f'brow.{n}', 'location', np.stack([0 * f('brow'), 0 * f('brow'), f('brow') * 0.012 - f('frown') * 0.006], 1))
        for k in ('mouth', 'glum', 'spear'):
            put(k, 'scale', np.repeat(np.maximum(f(k), 0.001)[:, None], 3, 1))
        if 'spear' in sk.bones:
            put('spear', 'location', [rest['spear'].T @ C @ side(THUMB, -1) * r[2].get('slip', 0.0) for r in rows])
        if actor.sk.bones.get('orange'):
            up = [rest['orange'].T @ C @ rows[i][0]['head'].T @ np.asarray(rows[i][2]['orange'], float) for i in range(len(rows))]
            put('orange', 'location', up)
        s = np.array(soles)
        facts[name] = {'seconds': round(move[0], 3), 'loop': bool(move[2])}
        if name in ('Run', 'Sprint'):
            # How fast the ground passes under the foot that is on it.
            v = []
            for k in range(2):
                low = s[:, k, 1] < s[:, k, 1].min() + 0.022
                z = np.diff(s[:, k, 2]) * FPS
                v += list(-z[low[:-1] & low[1:]])
            facts[name]['speed'] = round(float(np.median(v)), 3)
    return facts


def _keys(rig, act, bone, what, v):
    """Writes a whole channel at once; one key is enough if it never moves."""
    path = f'pose.bones["{bone}"].{what}'
    if np.ptp(v, axis=0).max() < 1e-5:
        v = v[:1]
    slot = rig.animation_data.action_slot
    if slot is None:
        slot = act.slots[0] if act.slots else act.slots.new('OBJECT', rig.name)
        rig.animation_data.action_slot = slot
    if not act.layers:
        act.layers.new('all').strips.new(type='KEYFRAME')
    bag = act.layers[0].strips[0].channelbag(slot, ensure=True)
    t = np.arange(len(v), dtype=float)
    for i in range(v.shape[1]):
        c = bag.fcurves.new(path, index=i)
        c.keyframe_points.add(len(v))
        c.keyframe_points.foreach_set('co', np.stack([t, v[:, i]], 1).ravel())
        c.update()
