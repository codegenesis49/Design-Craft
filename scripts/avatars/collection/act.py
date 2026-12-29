"""Turns poses into bone rotations for any figure.

Poses are written once, for a body of ordinary size (Purple Ninja's), and are
fitted to each figure: hands by the length of the arm, feet and hips by the
length of the leg. Hands are kept out of the body whatever its shape, soles
never go through the floor, and whatever hangs from a figure swings by itself.
"""
import numpy as np

import motion as ref
from figure import ALONG, BACK, FORE, THUMB, side
from kit import unit
from motion import Recorded, bend, frame, quat, spin, turn, twist_of
from shape import CHEST, HEAD, HIPS, settle
from skeleton import FACE

X, Y, Z = np.eye(3)
I = np.eye(3)
FPS = 30

REST = {
    'at': (0, 0.848, 0), 'hips': (0, 0, 0), 'spine': (0, 0, 0), 'chest': (0, 0, 0), 'head': (0, 0, 0), 'whirl': 0, 'look': 0,
    # Which parts of the face show, and how high the brows are.
    'eyes': 1, 'joy': 0, 'mouth': 1, 'glum': 0, 'brow': 0, 'frown': 0,
    'orange': (0, 0, 0),  # how far it leaves the head
    'spear': 0,  # in the hand, or not there at all
}
_A = ref.ANKLE
for _n, _s in (('l', 1), ('r', -1)):
    REST |= {
        'collar.' + _n: (0, 0), 'hand.' + _n: (0.36 * _s, 0.90, 0.07), 'elbow.' + _n: (0.7 * _s, -0.2, -0.8), 'palm.' + _n: (-_s, 0, 0.1), 'aim.' + _n: (0, 0, 0),
        'curl.' + _n: (0.25,) * 4, 'thumb.' + _n: 0.2, 'spread.' + _n: 0.0, 'free.' + _n: 0,
        'foot.' + _n: (0.205 * _s, _A[1], _A[2]), 'tilt.' + _n: (6 * _s, 0, 0), 'toe.' + _n: 0.0, 'knee.' + _n: (0.2 * _s, 0, 1),
    }


def full(p):
    p = dict(p)
    for n in 'lr':
        if np.isscalar(p.get('curl.' + n, ())):
            p['curl.' + n] = (p['curl.' + n],) * 4
    return p


def both(**k):
    """The same for each side: x is given for the left."""
    out = {}
    for name, v in k.items():
        for n, s in (('l', 1), ('r', -1)):
            w = v
            if name in ('hand', 'elbow', 'palm', 'aim', 'foot', 'knee'):
                w = (v[0] * s, v[1], v[2])
            elif name in ('tilt', 'collar'):
                w = (v[0] * s, v[1], v[2] * s) if name == 'tilt' else v
            out[f'{name}.{n}'] = w
    return out


def flip(p):
    """The same pose in a mirror."""
    out = {}
    for k, v in p.items():
        name, _, n = k.partition('.')
        if n:
            k = f"{name}.{'r' if n == 'l' else 'l'}"
        if name in ('hand', 'elbow', 'palm', 'aim', 'foot', 'knee', 'at', 'orange'):
            v = (-v[0], v[1], v[2])
        elif name in ('hips', 'spine', 'chest', 'head', 'tilt'):
            v = (-v[0], v[1], -v[2])
        elif name == 'whirl':
            v = -v
        out[k] = v
    return out


def play(keys, loop=False):
    """`keys`: (time, pose). What a key leaves out stays as it was."""
    from scipy.interpolate import PchipInterpolator

    rows, last = [], full(REST)
    for t, p in keys:
        last = last | full(p)
        rows.append((t, dict(last)))
    if loop:
        rows[-1] = (rows[-1][0], dict(rows[0][1]))
    T = np.array([t for t, _ in rows])
    made = {}
    for k in last:
        v = np.array([np.atleast_1d(np.asarray(p[k], float)) for _, p in rows])
        t = T
        if loop:
            L = T[-1]
            t, v = np.concatenate([T[:-1] - L, T, T[1:] + L]), np.concatenate([v[:-1], v, v[1:]])
        made[k] = PchipInterpolator(t, v, axis=0)

    def at(t):
        r = {k: f(np.clip(t, T[0], T[-1])) for k, f in made.items()}
        return {k: float(v[0]) if len(v) == 1 else v for k, v in r.items()}

    return at


REC = Recorded()


def settled(want, usual, d):
    """A direction across `d`. Where the wished one runs along `d`, and could
    flip from one frame to the next, the usual one takes over."""
    want, usual = want - d * (want @ d), usual - d * (usual @ d)
    n = np.linalg.norm(want)
    k = np.clip((n - 0.12) / 0.40, 0, 1)
    k = k * k * (3 - 2 * k)
    return want / max(n, 1e-6) * k + usual / max(np.linalg.norm(usual), 1e-6) * (1 - k)


def eased(roll):
    """How far the forearm turns with the hand. An arm cannot turn all the way
    round, so near half a turn it goes back to nothing rather than jump."""
    roll = (roll + 180) % 360 - 180
    a = abs(roll)
    return roll if a < 110 else np.sign(roll) * 110 * (180 - a) / 70


class Actor:
    def __init__(self, who, sk):
        F = self.F = who.F
        self.who, self.sk = who, sk
        self.start, self.up = sk.start, sk.up
        n = np.linalg.norm
        self.arm = n(F.ELBOW - F.SHOULDER), n(F.WRIST - F.ELBOW)
        self.leg = n(F.KNEE - F.HIP), n(F.ANKLE - F.KNEE)
        self.reach = sum(self.arm) / (ref.ARM1 + ref.ARM2)
        self.stride = sum(self.leg) / (ref.LEG1 + ref.LEG2)
        self.leap = getattr(who, 'LEAP', max(self.stride, 0.85))
        # Where the ordinary body has its shoulders, chest and hips.
        self.shoulder0, self.chest0, self.hips0 = ref.SHOULDER, ref.START['chest'], ref.START['hips']
        k, w, t = who.SHOE.get('long', 1), who.SHOE.get('wide', 1), who.SHOE.get('sole', 0.05)
        f = F.foot
        self.soles = [('foot', f(x * w, 0.002, z * k)) for x in (-0.062, 0.062) for z in (-0.105, 0.08)] + [('toe', f(x * w, y, z * k)) for x, y, z in ((-0.06, 0.003, 0.13), (0.06, 0.003, 0.13), (0, 0.016, 0.205))]

    # ---- Fitting
    def fit(self, q):
        """An ordinary pose for this figure."""
        F, q = self.F, dict(q)
        stand = REST['at'][1]
        s = self.stride
        air = max(0.0, q['at'][1] - 0.90)
        extra = air * (self.leap - s)
        q['at'] = np.array([q['at'][0] * s, F.HIPS[1] + (q['at'][1] - self.hips0[1]) * s + extra, q['at'][2] * s])
        for n, k in (('l', 1), ('r', -1)):
            p = np.asarray(q['foot.' + n], float)
            up = min(1.0, max(0.0, (p[1] - _A[1]) / 0.12)) if air else 0
            q['foot.' + n] = np.array([F.ANKLE[0] * k + (p[0] - _A[0] * k) * max(s, 0.55), F.ANKLE[1] + (p[1] - _A[1]) * s + extra * up, F.ANKLE[2] + (p[2] - _A[2]) * s])
            h = np.asarray(q['hand.' + n], float) - self.chest0
            sh = side(self.shoulder0, k) - self.chest0
            q['hand.' + n] = self.F.CHEST + side(F.SHOULDER, k) - F.CHEST + (h - sh) * self.reach
        return q

    def clear(self, p, more):
        """Moves places in the space of the resting body out of the body."""
        r = self.sk.rows[np.argsort(self.sk.rows[:, 0])]
        w, d, f = (np.interp(p[:, 1], r[:, 0], r[:, i]) for i in (1, 2, 3))
        low, high = r[0, 0], r[-1, 0]
        w, d = w + more, d + more
        x, z = p[:, 0], p[:, 2] - f
        g = ((np.abs(x) / w) ** 2.4 + (np.abs(z) / d) ** 2.4) ** (1 / 2.4)
        k = np.where((g < 1) & (p[:, 1] > low - 0.02) & (p[:, 1] < high), 1 / np.maximum(g, 0.15), 1)
        return np.stack([x * k, p[:, 1], z * k + f], 1)

    def places(self, G, hips):
        at = {}
        for n in self.sk.bones:
            u = self.up[n]
            at[n] = np.asarray(hips, float) if u is None else at[u] + G[u] @ (self.start[n] - self.start[u])
        return at

    def limb(self, kind, s, a, m, e):
        F = self.F
        if kind == 'arm':
            d1, d2, z = F.ELBOW - F.SHOULDER, F.WRIST - F.ELBOW, Z
        else:
            d1, d2, z = F.KNEE - F.HIP, F.ANKLE - F.KNEE, -Z
        d1, d2 = side(d1, s), side(d2, s)
        rest = np.cross(d1, z)
        h = np.cross(m - a, e - m)
        return frame(m - a, h) @ frame(d1, rest).T, frame(e - m, h) @ frame(d2, rest).T

    def fingers(self, G, n, hand, curl, thumb=0.2, spread=0.0):
        F = self.F
        s = 1 if n == 'l' else -1
        k = side(np.cross(ALONG, BACK), s) * s
        if (spin(k, 10) @ side(ALONG, s)) @ side(BACK, s) > 0:
            k = -k
        names = [f[0] for f in F.fingers]
        for i, f in enumerate(names):
            c = float(curl[min(i, 3)] if len(names) == 4 else np.mean(curl[1:]) if i else curl[0])
            fan = spin(side(BACK, s), s * spread * (i - (len(names) - 1) / 2))
            a = hand @ fan @ spin(k, 80 * c - 4)
            b = a @ spin(k, 94 * c)
            G[f'{f}1.{n}'], G[f'{f}2.{n}'], G[f'{f}3.{n}'] = a, b, b @ spin(k, 58 * c)
        q = F.thumb_line()
        for i, (al, ba, th) in enumerate(((0.80, -0.58, 0.20), (0.42, -0.62, -0.66), (0.16, -0.30, -0.94))):
            rest = unit(q[i + 1] - q[i])
            want = unit(ALONG * al + BACK * ba + THUMB * th)
            way = unit(rest * (1 - thumb) + want * thumb)
            axis = np.cross(rest, way)
            m = np.linalg.norm(axis)
            R = spin(axis, np.degrees(np.arctan2(m, rest @ way))) if m > 1e-5 else I
            if s < 0:
                M = np.diag([-1.0, 1, 1])
                R = M @ R @ M
            G[f'thumb{i + 1}.{n}'] = hand @ R

    def lowest(self, G, at):
        return min((at[f'{b}.{n}'] + G[f'{b}.{n}'] @ (side(p, s) - self.start[f'{b}.{n}']))[1] for b, p in self.soles for n, s in (('l', 1), ('r', -1)))

    # ---- Poses
    def pose(self, p):
        q = self.fit(full(REST) | full(p))
        F, G = self.F, {}
        H = turn(*q['hips'])
        G['hips'] = H
        G['spine'] = H @ turn(*q['spine'])
        C = G['chest'] = G['spine'] @ turn(*q['chest'])
        head = G['head'] = C @ turn(*q['head']) if q['look'] < 0.5 else turn(*q['head'])
        u, _, v = np.linalg.svd(C + head)
        G['neck'] = u @ v
        hips = q['at']
        for n, s in (('l', 1), ('r', -1)):
            G[f'collar.{n}'] = C @ turn(s * q['collar.' + n][0], 0, s * q['collar.' + n][1])
        for n in FACE:
            G[n] = head
        at = self.places({k: G.get(k, I) for k in self.sk.bones}, hips)
        for n, s in (('l', 1), ('r', -1)):
            a = at[f'arm.{n}']
            goal = q['hand.' + n]
            if q['free.' + n] < 0.5:
                goal = self.clear(goal[None], 0.050 * F.size)[0]
            goal = at['chest'] + C @ (goal - F.CHEST)
            if hasattr(self.who, 'ROUND'):  # hands go round a large head
                c, r = self.who.ROUND
                c = at['head'] + head @ (np.asarray(c) - self.start['head'])
                d = goal - c
                far = np.linalg.norm(d)
                if far < r:
                    goal = c + d / max(far, 1e-6) * r
            pole = settled(C @ unit(np.asarray(q['elbow.' + n], float)), C @ np.array([0.75 * s, -0.35, -0.55]), unit(goal - a))
            m, e = bend(a, None, goal, *self.arm, pole)
            # The elbow stays outside the body too.
            for _ in range(2):
                e0 = C.T @ (m - at['chest']) + F.CHEST
                e1 = self.clear(e0[None], self.sk.sleeve * 0.80)[0]
                if np.allclose(e0, e1):
                    break
                m, e = bend(a, None, goal, *self.arm, at['chest'] + C @ (e1 + (e1 - e0) * 1.5 - F.CHEST) - a)
            A, B = self.limb('arm', s, a, m, e)
            along = np.asarray(q['aim.' + n], float)
            along = C @ along + unit(e - m) * max(0.0, 1 - np.linalg.norm(along))
            W = frame(along, settled(-C @ unit(np.asarray(q['palm.' + n], float)), B @ side(BACK, s), unit(along))) @ frame(side(ALONG, s), side(BACK, s)).T
            axis = unit(side(F.WRIST - F.ELBOW, s))
            roll = eased(twist_of(B.T @ W, axis))
            G[f'arm.{n}'] = A @ spin(unit(side(F.ELBOW - F.SHOULDER, s)), 0.12 * roll)
            G[f'forearm.{n}'], G[f'hand.{n}'] = B @ spin(axis, 0.55 * roll), W
            self.fingers(G, n, W, q['curl.' + n], q['thumb.' + n], q['spread.' + n])
            a = at[f'thigh.{n}']
            ft = turn(*q['tilt.' + n])
            tf = ft @ spin(X, -q['toe.' + n])
            goal = np.array(q['foot.' + n], float)
            ank, ball = side(F.ANKLE, s), side(F.BALL, s)
            under = min((ft @ (side(p_, s) - ank) if b == 'foot' else ft @ (ball - ank) + tf @ (side(p_, s) - ball))[1] for b, p_ in self.soles)
            goal[1] = max(goal[1], -under)
            m, e = bend(a, None, goal, *self.leg, unit(np.asarray(q['knee.' + n], float)))
            G[f'thigh.{n}'], G[f'shin.{n}'] = self.limb('leg', s, a, m, e)
            G[f'foot.{n}'], G[f'toe.{n}'] = ft, tf
        if 'spear' in self.sk.bones:
            G['spear'] = G['hand.r']
        if q['whirl']:
            R = turn(q['whirl'])
            G, hips = {k: R @ v for k, v in G.items()}, R @ hips
        face = {k: q[k] for k in ('eyes', 'joy', 'mouth', 'glum', 'brow', 'frown', 'orange', 'spear')}
        if 'spear' in self.sk.bones:
            # The butt rests on the floor: the shaft slides up through the hand.
            way = G['spear'] @ side(THUMB, -1)
            low = self.places({k: G.get(k, I) for k in self.sk.bones}, hips)['spear'][1] + way[1] * self.who.SPEAR[0]
            face['slip'] = 0.0 if low > 0.06 else -low * min(1, 1 - low / 0.06) / max(way[1], 0.3)
        return G, hips, face

    # ---- Recorded running
    def run(self, by=1.2, lean=8, elbow=22, speed=1.0, bounce=0.0, sway=0.0, wide=0.0, head=0.45, curl=0.8, fist=None, face=None):
        """The recorded run with a longer or shorter reach. Every turn of a
        limb is taken further from, or closer to, the middle of the stride."""
        import copy

        from mathutils import Matrix

        F = self.F
        n_ = REC.frames('run') - 1
        long = n_ / REC.fps / speed
        parts = [f'{k}.{n}' for k in ('arm', 'forearm', 'thigh', 'shin') for n in 'lr']
        raw = [self.recorded(i, curl) for i in range(n_)]
        mean = {}
        for k in parts:
            u, _, v = np.linalg.svd(sum(G[k] for G, _ in raw))
            mean[k] = u @ v
        tip = turn(pitch=lean)

        def at(t):
            f = (t / long * n_) % n_
            G, extra = self.recorded(f, curl)
            for k in parts:
                d = Matrix(mean[k].T @ G[k]).to_quaternion()
                if d.w < 0:
                    d.negate()
                axis, a = d.to_axis_angle()
                new = mean[k] @ np.array(Matrix.Rotation(a * by, 3, axis))
                s = 1 if k[-1] == 'l' else -1
                if 'arm' in k:
                    new = turn(roll=s * wide) @ tip @ new
                if k.startswith('forearm'):
                    e = new @ unit(np.cross(side(F.ELBOW - F.SHOULDER, s), Z))
                    new = spin(e, elbow) @ new
                    turned = new @ G[k].T
                    for b in self.sk.bones:
                        if b == 'hand' + k[7:] or (b.endswith(k[-2:]) and b[:-3] in ('index', 'middle', 'ring', 'little', 'thumb')):
                            G[b] = turned @ G[b]
                G[k] = new
            ph = t / long * 2 * np.pi
            sw = turn(roll=sway * np.sin(ph + 0.6))
            for k, part in (('hips', 0.4), ('spine', 0.8), ('chest', 1), ('neck', 0.8), ('head', head), ('collar.l', 1), ('collar.r', 1)):
                R = turn(pitch=lean * part) @ G[k]
                G[k] = sw @ R if k != 'head' else turn(roll=-sway * 0.5 * np.sin(ph + 0.6)) @ R
            for k in FACE:
                G[k] = G['head']
            for n, s in (('l', 1), ('r', -1)):
                # Arms never pass through the body.
                a0 = {k: G.get(k, I) for k in self.sk.bones}
                p = self.places(a0, (0, 0, 0))
                C = G['chest']
                h = C.T @ (p[f'hand.{n}'] - p['chest']) + F.CHEST
                h1 = self.clear(h[None], 0.055 * F.size)[0]
                el = C.T @ (p[f'forearm.{n}'] - p['chest']) + F.CHEST
                e1 = self.clear(el[None], self.sk.sleeve * 0.80)[0]
                if not (np.allclose(h, h1) and np.allclose(el, e1)):
                    back = lambda q: p['chest'] + C @ (q - F.CHEST)
                    old = G[f'forearm.{n}']
                    m, e = bend(p[f'arm.{n}'], None, back(h1), *self.arm, back(e1 + (e1 - el)) - p[f'arm.{n}'])
                    G[f'arm.{n}'], G[f'forearm.{n}'] = self.limb('arm', s, p[f'arm.{n}'], m, e)
                    turned = G[f'forearm.{n}'] @ old.T
                    for b in self.sk.bones:
                        if b == f'hand.{n}' or (b.endswith('.' + n) and b[:-3] in ('index', 'middle', 'ring', 'little', 'thumb')):
                            G[b] = turned @ G[b]
            if 'spear' in self.sk.bones:
                G['spear'] = G['hand.r']
            low = self.lowest(G, self.places({k: G.get(k, I) for k in self.sk.bones}, (0, 0, 0)))
            k = 0.86 * self.stride
            hop = bounce * (0.5 - 0.5 * np.cos(2 * ph + 0.5))
            hips = np.array([extra[0] * k, extra[3] * k - low + hop, extra[2] * k])
            return G, hips, {'eyes': 1, 'joy': 0, 'mouth': 1, 'glum': 0, 'brow': 0, 'frown': 0, 'orange': (0, 0, 0), 'spear': 0} | (face or {})

        return long, at

    def recorded(self, f, curl):
        extra, q = REC.raw('run', f % (REC.frames('run') - 1))
        W, P = {}, {}
        for b in REC.rest:
            n = b['n']
            if not b['p']:
                W[n], P[n] = q[n], np.zeros(3)
            else:
                W[n], P[n] = W[b['p']] @ q[n], P[b['p']] + W[b['p']] @ np.array(b['at'], float)
        D = lambda n: W['Bip01_' + n] @ REC.bind['Bip01_' + n][0].T
        G = {'hips': D('Pelvis'), 'spine': D('Spine1'), 'chest': D('Spine2'), 'neck': D('Neck'), 'head': D('Head')}
        F = self.F
        for n, s, B in (('l', 1, 'L_'), ('r', -1, 'R_')):
            p = lambda k: P['Bip01_' + B + k]
            G[f'collar.{n}'] = G['chest']
            G[f'arm.{n}'], G[f'forearm.{n}'] = self.limb('arm', s, p('UpperArm'), p('Forearm'), p('Hand'))
            G[f'hand.{n}'] = D(B + 'Hand')
            axis = unit(side(F.WRIST - F.ELBOW, s))
            G[f'forearm.{n}'] = G[f'forearm.{n}'] @ spin(axis, 0.55 * eased(twist_of(G[f'forearm.{n}'].T @ G[f'hand.{n}'], axis)))
            self.fingers(G, n, G[f'hand.{n}'], full({'curl.l': curl})['curl.l'], np.mean(curl) * 0.85)
            G[f'thigh.{n}'], G[f'shin.{n}'] = self.limb('leg', s, p('Thigh'), p('Calf'), p('Foot'))
            G[f'foot.{n}'], G[f'toe.{n}'] = D(B + 'Foot'), D(B + 'Toe0')
        return G, extra


# ------------------------------------------------------------------ Swinging
def between(a, b):
    """The smallest turn that takes direction `a` to `b`."""
    a, b = unit(a), unit(b)
    x = np.cross(a, b)
    n = np.linalg.norm(x)
    return spin(x, np.degrees(np.arctan2(n, a @ b))) if n > 1e-7 else I


class Swing:
    """Everything that hangs from a figure: chains of little weights that keep
    some of their shape, feel the wind and stay outside the body.

    A chain is {'on': bone, 'line': places at rest, 'stiff': how well it keeps
    its shape, 'thick': its radius, 'weight', 'air': how much wind it catches,
    'most': how far a link may turn from its shape, in degrees, 'bulk': round
    things only this chain slides over}."""

    def __init__(self, actor):
        self.a, self.sk = actor, actor.sk
        self.p = None
        self.o = getattr(actor.who, 'WOBBLE', None)
        self.tilt = np.zeros(2)
        self.spin = np.zeros(2)
        self.last = None

    def outside(self, q, G, at, thick, arms=True, bulk=()):
        """Keeps places out of the body, the head and the arms."""
        F, sk = self.a.F, self.sk
        for bone, low, high in (('hips', -9, F.SPINE[1]), ('chest', F.SPINE[1], 9)):
            R, o = G[bone], at[bone]
            x = (q - o) @ R + self.sk.start[bone]
            m = (x[:, 1] >= low) & (x[:, 1] < high)
            if m.any():
                x[m] = self.a.clear(x[m], thick)
                q[m] = (x[m] - self.sk.start[bone]) @ R.T + o
        for bone, c, size in (*self.a.who.BULK, *bulk):
            R = G[bone]
            c = at[bone] + R @ (np.asarray(c) - sk.start[bone])
            size = np.asarray(size) + thick
            x = (q - c) @ R / size
            n = np.linalg.norm(x, axis=1, keepdims=True)
            q[:] = np.where(n < 1, c + (x / np.maximum(n, 1e-6) * size) @ R.T, q)
        for n in 'lr':
            limbs = [(f'thigh.{n}', f'shin.{n}', self.a.who.THIGH)]
            if arms:
                limbs += [(f'arm.{n}', f'forearm.{n}', sk.sleeve), (f'forearm.{n}', f'hand.{n}', sk.sleeve * 0.9)]
            for a, b, r in limbs:
                a, b = at[a], at[b]
                t = np.clip((q - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)[:, None]
                m = a + t * (b - a)
                e = q - m
                d = np.linalg.norm(e, axis=1, keepdims=True)
                q[:] = np.where(d < r + thick, m + e / np.maximum(d, 1e-6) * (r + thick), q)
        q[:, 1] = np.maximum(q[:, 1], thick)

    def step(self, G, hips, wind, dt, lift=(0, 0, 0), times=4):
        sk = self.sk
        at = self.a.places({k: G.get(k, I) for k in sk.bones}, hips)
        if self.o:
            self.balance(G, at, dt, lift)
        rest = {}
        for name, c in sk.chains.items():
            q = np.asarray(c['line'], float)
            rest[name] = at[c['on']] + (q - sk.start[c['on']]) @ G[c['on']].T
        if self.p is None:
            self.p = {k: v.copy() for k, v in rest.items()}
            self.v = {k: np.zeros_like(v) for k, v in rest.items()}
            self.was = {k: v.copy() for k, v in rest.items()}
            self.t = 0.0
        h = dt / times
        for k in range(times):
            self.t += h
            u = (k + 1) / times
            w = np.asarray(wind(self.t), float)
            for j, (name, c) in enumerate(sk.chains.items()):
                p, v = self.p[name], self.v[name]
                R = self.was[name] + (rest[name] - self.was[name]) * u  # its shape, carried along
                n = len(p)
                i = np.arange(n)[:, None]
                g = i / (n - 1)
                lively = 0.30 * np.concatenate([np.sin(self.t * 6.3 + i * 0.9 + j * 1.7), 0.4 * np.sin(self.t * 5.1 - i * 1.1 + j), np.sin(self.t * 5.7 + i * 0.7 + j)], 1) * (0.25 + np.linalg.norm(w) * 0.30)
                carried = (rest[name] - self.was[name]) / dt
                f = (carried - v) * c.get('damp', 5.0) - 9.8 * Y * c.get('weight', 1.0) + (w + lively - v) * c.get('air', 1.6)
                # It holds its shape well at the root and less at the end.
                f = f + (R - p) * c.get('stiff', 60) * (1 - 0.75 * g) + 9.8 * Y * c.get('weight', 1.0) * 0.8 * (1 - g)
                v = v + f * h
                q = p + v * h
                L = np.linalg.norm(np.diff(R, axis=0), axis=1, keepdims=True)
                fixed = c.get('fixed', 1)
                for turn_ in range(8):
                    q[:fixed] = R[:fixed]
                    e = q[1:] - q[:-1]
                    d = np.linalg.norm(e, axis=1, keepdims=True)
                    m = e * (1 - L / np.maximum(d, 1e-6))
                    share = np.full((n - 1, 1), 0.5)
                    share[: fixed] = 0
                    q[:-1] += m * share
                    q[1:] -= m * (1 - share)
                    if turn_ % 4 == 3 and c.get('solid', True):
                        tail = q[fixed:].copy()
                        self.outside(tail, G, at, c.get('thick', 0.01), c.get('arms', False), c.get('bulk', ()))
                        q[fixed:] = tail
                q[:fixed] = R[:fixed]
                most = np.radians(c.get('most', 80))
                for j_ in range(fixed, n):
                    d0, d1 = unit(R[j_] - R[j_ - 1]), unit(q[j_] - q[j_ - 1])
                    if d0 @ d1 < np.cos(most):
                        side_ = unit(d1 - d0 * (d0 @ d1) + 1e-6)
                        d1 = d0 * np.cos(most) + side_ * np.sin(most)
                    q[j_] = q[j_ - 1] + d1 * L[j_ - 1]
                # Whatever it bumps into takes the speed out of it.
                self.v[name] = v + np.clip((q - (p + v * h)) / h, -4, 4) * 0.35
                self.v[name] = np.clip(self.v[name], -6, 6)
                self.p[name] = q
        self.was = {k: v.copy() for k, v in rest.items()}
        for name, c in sk.chains.items():
            line = np.asarray(c['line'], float)
            R = G[c['on']]
            for i in range(len(line) - 1):
                d0 = R @ unit(line[i + 1] - line[i])
                R = between(d0, self.p[name][i + 1] - self.p[name][i]) @ R
                G[f'{name}.{i}'] = R

    def balance(self, G, at, dt, lift):
        """Something round that sits on the head and nearly rolls off."""
        o = self.o
        b, H = o['bone'], G['head']
        p = at[b] + np.asarray(lift, float)
        if self.last is None:
            self.last = [p, np.zeros(3)]
        v = (p - self.last[0]) / dt
        push = np.clip((v - self.last[1]) / dt, -40, 40)
        self.last = [p, v]
        lean = H.T @ Y
        # Pushed back when the head speeds up, and pulled down a slope.
        want = np.array([-push[2] * 0.012 - lean[2] * 0.9, push[0] * 0.012 + lean[0] * 0.9])
        for _ in range(4):
            a = (want - self.tilt) * o['spring'] - self.spin * o['drag'] + np.array([0, 1]) * push[1] * 0.10
            self.spin = self.spin + a * dt / 4
            self.tilt = np.clip(self.tilt + self.spin * dt / 4, -o['most'], o['most'])
        G[b] = H @ spin(X, np.degrees(self.tilt[0])) @ spin(Z, -np.degrees(self.tilt[1]))
