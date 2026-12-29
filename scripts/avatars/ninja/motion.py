"""Turns poses into rotations: arms and legs that reach for a place, recorded
movement from people, and a scarf that swings by itself.

A pose is a dictionary of 3x3 turns, one for each bone, measured from the
standing figure in the axes of the world (y up, facing +z)."""
import json
import struct
from pathlib import Path

import numpy as np

import gear
import headgear
import shape
from headgear import tail_axes
from kit import unit
from rig import BONES, LINKS
from shape import settle, settle_way, side

ANKLE, BALL, ELBOW, HIP, KNEE, SHOULDER, WRIST = (settle(getattr(shape, k)) for k in ('ANKLE', 'BALL', 'ELBOW', 'HIP', 'KNEE', 'SHOULDER', 'WRIST'))
ALONG = settle_way(shape.WRIST, gear.ALONG)
BACK = unit(gear.BACK - ALONG * (ALONG @ gear.BACK))
TAILS = [(n, settle(a), settle_way(a, d), np.linalg.norm(settle(a + d * l) - settle(a))) for n, a, d, l, *_ in headgear.TAILS]


def foot(x, y, z):
    return settle(gear.foot(x, y, z))


X, Y, Z = np.eye(3)
I = np.eye(3)
START = {k: np.asarray(v[1], float) for k, v in BONES.items()}
UP = {k: v[0] for k, v in BONES.items()}


def spin(axis, deg):
    a = np.radians(deg)
    x, y, z = unit(axis)
    K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
    return I + np.sin(a) * K + (1 - np.cos(a)) * K @ K


def turn(yaw=0, pitch=0, roll=0):
    """Pitch leans forward, yaw turns to the left, roll tips to the right."""
    return spin(Y, yaw) @ spin(X, pitch) @ spin(Z, roll)


def frame(d, h):
    d = unit(d)
    h = unit(h - d * (d @ h))
    return np.stack([d, h, np.cross(d, h)], 1)


def places(G, hips):
    """Where every bone starts."""
    at = {}
    for n in BONES:
        u = UP[n]
        at[n] = np.asarray(hips, float) if u is None else at[u] + G[u] @ (START[n] - START[u])
    return at


def bend(a, b, target, l1, l2, pole):
    """The middle joint of a limb that reaches from `a` towards `target`."""
    d = target - a
    r = np.clip(np.linalg.norm(d), abs(l1 - l2) + 1e-3, (l1 + l2) * 0.9985)
    d = unit(d)
    x = (l1 * l1 - l2 * l2 + r * r) / (2 * r)
    h = np.sqrt(max(l1 * l1 - x * x, 1e-8))
    p = unit(pole - d * (pole @ d))
    return a + d * x + p * h, a + d * r


ARM1, ARM2 = np.linalg.norm(ELBOW - SHOULDER), np.linalg.norm(WRIST - ELBOW)
LEG1, LEG2 = np.linalg.norm(KNEE - HIP), np.linalg.norm(ANKLE - KNEE)


def limb_turns(kind, s, a, m, e):
    """How the two bones of a limb turned, from where its joints are."""
    if kind == 'arm':
        d1, d2 = side(ELBOW - SHOULDER, s), side(WRIST - ELBOW, s)
        rest = np.cross(d1, Z)
    else:
        d1, d2 = side(KNEE - HIP, s), side(ANKLE - KNEE, s)
        rest = np.cross(d1, -Z)
    h = np.cross(m - a, e - m)
    return frame(m - a, h) @ frame(d1, rest).T, frame(e - m, h) @ frame(d2, rest).T


def twist_of(R, axis):
    """How far `R` turns about `axis`, in degrees."""
    q = np.array([R[2, 1] - R[1, 2], R[0, 2] - R[2, 0], R[1, 0] - R[0, 1]])
    return np.degrees(2 * np.arctan2(q @ axis, 1 + np.trace(R)))


def fingers(G, n, hand, curl, thumb=None, spread=0.0):
    """0 is a relaxed open hand and 1 a fist."""
    s = 1 if n == 'l' else -1
    k = side(np.cross(ALONG, BACK), s) * s  # about the knuckles
    # Which way round closes the hand: the tips go towards the palm.
    if (spin(k, 10) @ side(ALONG, s)) @ side(BACK, s) > 0:
        k = -k
    for i, f in enumerate(('index', 'middle', 'ring', 'little')):
        c = curl if np.isscalar(curl) else curl[i]
        fan = spin(side(BACK, s), s * spread * (i - 1.4))
        a = hand @ fan @ spin(k, 74 * c - 6)
        b = a @ spin(k, 92 * c)
        G[f'{f}1.{n}'], G[f'{f}2.{n}'], G[f'{f}3.{n}'] = a, b, b @ spin(k, 58 * c)
    # The thumb folds over the front of the fist.
    t = curl if thumb is None else thumb
    q = [settle(p) for p in gear.thumb_line()]
    for i, (al, ba, th) in enumerate(((0.80, -0.58, 0.20), (0.42, -0.62, -0.66), (0.16, -0.30, -0.94))):
        rest = unit(q[i + 1] - q[i])
        want = unit(ALONG * al + BACK * ba + gear.THUMB * th)
        way = unit(rest * (1 - t) + want * t)
        axis = np.cross(rest, way)
        n_ = np.linalg.norm(axis)
        R = spin(axis, np.degrees(np.arcsin(np.clip(n_, 0, 1)) if rest @ way > 0 else np.pi - np.arcsin(np.clip(n_, 0, 1)))) if n_ > 1e-5 else I
        if s < 0:  # mirrored for the right hand
            M = np.diag([-1.0, 1, 1])
            R = M @ R @ M
        G[f'thumb{i + 1}.{n}'] = hand @ R


SOLES = [('foot', foot(x, 0, z)) for x in (-0.07, 0.07) for z in (-0.105, 0.10)] + [('toe', foot(x, 0, 0.205)) for x in (-0.05, 0.05)]


def lowest(G, at):
    return min((at[f'{b}.{n}'] + G[f'{b}.{n}'] @ (side(p, s) - START[f'{b}.{n}']))[1] for b, p in SOLES for n, s in (('l', 1), ('r', -1)))


def pose(p):
    """A pose from a few numbers. See `REST` for what each of them means."""
    q = REST | p
    G = {}
    H = turn(*q['hips'])
    G['hips'] = H
    G['spine'] = H @ turn(*q['spine'])
    G['chest'] = G['spine'] @ turn(*q['chest'])
    head = G['chest'] @ turn(*q['head']) if not q.get('look') else turn(*q['head'])
    G['head'] = head
    # The neck shares the turn of the head.
    mid = G['chest'] + head
    u, _, v = np.linalg.svd(mid)
    G['neck'] = u @ v
    hips = np.asarray(q['at'], float)
    for n, s in (('l', 1), ('r', -1)):
        G[f'collar.{n}'] = G['chest'] @ turn(s * q['collar.' + n][0], 0, s * q['collar.' + n][1])
        G[f'eye.{n}'] = head
    base = {k: G.get(k, I) for k in BONES}
    at = places(base, hips)
    for n, s in (('l', 1), ('r', -1)):
        C = G['chest']
        a = at[f'arm.{n}']
        goal = at['chest'] + C @ (np.asarray(q['hand.' + n], float) - START['chest'])
        m, e = bend(a, None, goal, ARM1, ARM2, C @ unit(np.asarray(q['elbow.' + n], float)))
        A, F = limb_turns('arm', s, a, m, e)
        # The palm faces where it is asked to, and the forearm rolls with it.
        along = np.asarray(q['aim.' + n], float)
        along = C @ along if np.any(along) else e - m
        back = -C @ np.asarray(q['palm.' + n], float)
        W = frame(along, back) @ frame(side(ALONG, s), side(BACK, s)).T
        axis = unit(side(WRIST - ELBOW, s))
        roll = twist_of(F.T @ W, axis)
        F = F @ spin(axis, 0.55 * roll)
        A = A @ spin(unit(side(ELBOW - SHOULDER, s)), 0.12 * roll)
        G[f'arm.{n}'], G[f'forearm.{n}'], G[f'hand.{n}'] = A, F, W
        fingers(G, n, W, q['curl.' + n], q['thumb.' + n], q['spread.' + n])
        a = at[f'thigh.{n}']
        ft = turn(*q['tilt.' + n])
        goal = np.array(q['foot.' + n], float)
        # No part of the boot goes through the floor.
        tf = ft @ spin(X, -q['toe.' + n])
        ball = side(BALL, s) - side(ANKLE, s)
        under = min((ft @ (side(p, s) - side(ANKLE, s)) if b == 'foot' else ft @ ball + tf @ (side(p, s) - side(BALL, s)))[1] for b, p in SOLES)
        goal[1] = max(goal[1], -under)
        m, e = bend(a, None, goal, LEG1, LEG2, unit(np.asarray(q['knee.' + n], float)))
        G[f'thigh.{n}'], G[f'shin.{n}'] = limb_turns('leg', s, a, m, e)
        G[f'foot.{n}'] = ft
        G[f'toe.{n}'] = ft @ spin(X, -q['toe.' + n])
    if q['whirl']:
        R = turn(q['whirl'])
        G, hips = {k: R @ v for k, v in G.items()}, R @ hips
    return G, hips


REST = {
    'at': (0, 0.855, 0), 'hips': (0, 0, 0), 'spine': (0, 0, 0), 'chest': (0, 0, 0), 'head': (0, 0, 0),
    'whirl': 0,  # the whole figure turns, in degrees
    'look': 0,  # 1 when the head's turn is measured from the world
}
for _n, _s in (('l', 1), ('r', -1)):
    REST |= {
        'collar.' + _n: (0, 0),  # forward, up
        'hand.' + _n: (0.36 * _s, 0.90, 0.07), 'elbow.' + _n: (0.7 * _s, -0.2, -0.8), 'palm.' + _n: (-_s, 0, 0.1), 'aim.' + _n: (0, 0, 0),
        'curl.' + _n: 0.25, 'thumb.' + _n: 0.2, 'spread.' + _n: 0.0,
        'foot.' + _n: (ANKLE[0] * _s, ANKLE[1], ANKLE[2]), 'tilt.' + _n: (0, 0, 0), 'toe.' + _n: 0.0, 'knee.' + _n: (0.10 * _s, 0, 1),
    }


def play(keys, loop=False):
    """`keys`: (time, pose) pairs. Returns a function from time to pose. Things
    left out of a key stay as they were in the one before."""
    from scipy.interpolate import Akima1DInterpolator, PchipInterpolator

    full, last = [], dict(REST)
    for t, p in keys:
        last = last | p
        full.append((t, dict(last)))
    if loop:
        full[-1] = (full[-1][0], dict(full[0][1]))
    T = np.array([t for t, _ in full])
    out = {}
    for k in REST:
        v = np.array([np.atleast_1d(np.asarray(p[k], float)) for _, p in full])
        if loop:
            L = T[-1]
            t3, v3 = np.concatenate([T[:-1] - L, T, T[1:] + L]), np.concatenate([v[:-1], v, v[1:]])
        else:
            t3, v3 = T, v
        out[k] = PchipInterpolator(t3, v3, axis=0)

    def at(t):
        r = {k: f(t) for k, f in out.items()}
        r['look'] = float(r['look'][0]) > 0.5
        r['whirl'] = float(r['whirl'][0])
        for n in 'lr':
            for k in ('curl.', 'thumb.', 'spread.', 'toe.'):
                r[k + n] = float(r[k + n][0])
        return r

    return at


# ------------------------------------------------------- Recorded movement
def quat(q):
    x, y, z, w = np.moveaxis(np.asarray(q, float), -1, 0)
    return np.stack([np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], -1), np.stack([2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], -1), np.stack([2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], -1)], -2)


class Recorded:
    """A person running. See LICENSE.txt for the source."""

    def __init__(self, here=Path(__file__).parent):
        raw = (here / 'recorded.bin').read_bytes()
        n = struct.unpack('<I', raw[:4])[0]
        self.head = json.loads(raw[4 : 4 + n])
        self.data = np.frombuffer(raw[4 + n :], '<i2')
        self.fps = self.head['fps']
        self.names = self.head['bones']
        self.rest = json.loads((here / 'recorded-bones.json').read_text())
        self.bind = {}
        for b in self.rest:
            R, a = quat(b['q']), np.array(b['at'], float)
            if b['p']:
                W, o = self.bind[b['p']]
                R, a = W @ R, o + W @ a
            self.bind[b['n']] = (R, a)

    def frames(self, clip):
        return self.head['clips'][clip]['frames']

    def raw(self, clip, f):
        c = self.head['clips'][clip]
        row = 4 + 3 * len(self.names)
        d = self.data[c['offset'] // 2 :][: c['frames'] * row].reshape(-1, row).astype(float)
        last = c['frames'] - 1
        a = int(np.clip(np.floor(f), 0, last))
        b, k = min(a + 1, last), f - a

        def read(i):
            v = d[i, 4:].reshape(-1, 3) / 32767
            return np.concatenate([v, np.sqrt(np.clip(1 - (v**2).sum(1, keepdims=True), 0, 1))], 1)

        qa, qb = read(a), read(b)
        qb = qb * np.where((qa * qb).sum(1, keepdims=True) < 0, -1, 1)
        q = qa * (1 - k) + qb * k
        q /= np.linalg.norm(q, axis=1, keepdims=True)
        return (d[a, :4] * (1 - k) + d[b, :4] * k) / 10000, dict(zip(self.names, quat(q)))

    def pose(self, clip, f, curl=0.8, more=None):
        extra, q = self.raw(clip, f)
        W, P = {}, {}
        for b in self.rest:
            n = b['n']
            if not b['p']:
                W[n], P[n] = q[n], np.zeros(3)
            else:
                W[n], P[n] = W[b['p']] @ q[n], P[b['p']] + W[b['p']] @ np.array(b['at'], float)
        D = lambda n: W['Bip01_' + n if n else 'Bip01'] @ self.bind['Bip01_' + n if n else 'Bip01'][0].T
        G = {'hips': D('Pelvis'), 'spine': D('Spine1'), 'chest': D('Spine2'), 'neck': D('Neck'), 'head': D('Head')}
        for n, s, B in (('l', 1, 'L_'), ('r', -1, 'R_')):
            p = lambda k: P['Bip01_' + B + k]
            G[f'collar.{n}'] = G['chest']
            G[f'eye.{n}'] = G['head']
            G[f'arm.{n}'], G[f'forearm.{n}'] = limb_turns('arm', s, p('UpperArm'), p('Forearm'), p('Hand'))
            G[f'hand.{n}'] = D(B + 'Hand')
            axis = unit(side(WRIST - ELBOW, s))
            roll = twist_of(G[f'forearm.{n}'].T @ G[f'hand.{n}'], axis)
            G[f'forearm.{n}'] = G[f'forearm.{n}'] @ spin(axis, 0.55 * roll)
            fingers(G, n, G[f'hand.{n}'], curl)
            G[f'thigh.{n}'], G[f'shin.{n}'] = limb_turns('leg', s, p('Thigh'), p('Calf'), p('Foot'))
            G[f'foot.{n}'], G[f'toe.{n}'] = D(B + 'Foot'), D(B + 'Toe0')
        if more:
            G = more(G, f)
        at = places({k: G.get(k, I) for k in BONES}, (0, 0, 0))
        hips = np.array([extra[0] * 0.86, extra[3] * 0.86 - lowest(G, at), extra[2] * 0.86])
        return G, hips


# ------------------------------------------------------------------- Scarf
class Tails:
    """The two loose ends, as chains of little weights with air round them."""

    def __init__(self):
        self.p = None

    def step(self, G, at, wind, dt, times=4):
        C, o = G['chest'], at['chest']
        roots = [o + C @ (a - START['chest']) for _, a, *_ in TAILS]
        rest = [C @ d for _, _, d, *_ in TAILS]
        long = [t[3] / LINKS for t in TAILS]
        if self.p is None:
            self.p = [r + d * l * np.arange(LINKS + 1)[:, None] for r, d, l in zip(roots, rest, long)]
            self.v = [np.zeros_like(p) for p in self.p]
            self.t = 0.0
            self.was = [r.copy() for r in roots]
        h = dt / times
        head, hips = at['head'] + G['head'] @ np.array([0, 0.2, -0.05]), at['hips']
        for k in range(times):
            self.t += h
            for j, (r, d, l) in enumerate(zip(roots, rest, long)):
                p, v = self.p[j], self.v[j]
                root = self.was[j] + (r - self.was[j]) * (k + 1) / times
                i = np.arange(LINKS + 1)[:, None]
                flow = np.asarray(wind(self.t), float) + 0.35 * np.concatenate([np.sin(self.t * 7.1 + i * 0.9 + j * 1.7), 0.6 * np.sin(self.t * 5.3 - i * 1.1 + j), 0.4 * np.sin(self.t * 6.2 + i * 0.7)], 1) * (0.3 + np.linalg.norm(wind(self.t)) * 0.32)
                f = -9.8 * Y * 0.55 + (flow - v) * 3.4
                v = v + f * h
                q = p + v * h
                q[0] = root
                q[1] = q[1] * 0.45 + (root + d * l) * 0.55
                for _ in range(10):
                    e = q[1:] - q[:-1]
                    n = np.linalg.norm(e, axis=1, keepdims=True)
                    c = e * (1 - l / np.maximum(n, 1e-6))
                    w = np.full((LINKS, 1), 0.5)
                    w[0] = 0
                    q[:-1] += c * w
                    q[1:] -= c * (1 - w)
                    q[0] = root
                    # Never sharply folded.
                    m = (q[:-2] + q[2:]) / 2
                    q[1:-1] += (m - q[1:-1]) * 0.08
                    q[0] = root
                    self.clear(q, C, o, at, head, G)
                self.v[j] = (q - p) / h * 0.997
                self.p[j] = q
        self.was = [r.copy() for r in roots]
        side_ = C @ X
        for j, (name, a, d, *_) in enumerate(TAILS):
            e = unit(np.diff(self.p[j], axis=0))
            s0, u0 = tail_axes(d)
            s = C @ s0
            for i in range(LINKS):
                s = unit(s - e[i] * (s @ e[i]))
                G[f'tail.{name}{i}'] = frame(e[i], s) @ frame(d, s0).T

    @staticmethod
    def clear(q, C, o, at, head, G):
        """Keeps the cloth outside the back, the hood and the ground."""
        for c, R, size in ((o + C @ np.array([0, 0.09, 0.0]), C, (0.23, 0.26, 0.170)), (at['hips'] + G['hips'] @ np.array([0, 0.03, 0]), G['hips'], (0.21, 0.17, 0.185)), (head, G['head'], (0.225, 0.25, 0.27))):
            x = (q[1:] - c) @ R / size
            n = np.linalg.norm(x, axis=1, keepdims=True)
            q[1:] = np.where(n < 1, c + (x / np.maximum(n, 1e-6) * size) @ R.T, q[1:])
        for n_ in 'lr':
            a, b = at['thigh.' + n_], at['shin.' + n_]
            t = np.clip((q[1:] - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)[:, None]
            m = a + t * (b - a)
            e = q[1:] - m
            r = np.linalg.norm(e, axis=1, keepdims=True)
            q[1:] = np.where(r < 0.13, m + e / np.maximum(r, 1e-6) * 0.13, q[1:])
        q[:, 1] = np.maximum(q[:, 1], 0.015)
