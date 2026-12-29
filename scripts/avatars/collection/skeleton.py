"""The skeleton of any figure, and which bones move which points.

Every character has the same bones for its body. On top of those come chains of
small bones for whatever swings (`CHAINS` in the character's file) and bones
that show, hide and squash the parts of the face."""
import bpy
import numpy as np

from figure import ALONG, FORE, side
from kit import curve, place, points, step, to_blender, unit

FACE = ('eye.l', 'eye.r', 'joy.l', 'joy.r', 'brow.l', 'brow.r', 'mouth', 'glum')


class Skeleton:
    def __init__(self, who):
        """`who`: the character's module."""
        F = self.F = who.F
        self.rows = np.array(who.BODY_SHAPE, float)  # height, half width, half depth, forward
        self.chains = who.CHAINS
        self.kinds = getattr(who, 'WORN', {})
        self.sleeve = getattr(who, 'SLEEVE', 0.08)
        b = {
            'hips': (None, F.HIPS, F.SPINE), 'spine': ('hips', F.SPINE, F.CHEST), 'chest': ('spine', F.CHEST, F.NECK),
            'neck': ('chest', F.NECK, F.HEAD), 'head': ('neck', F.HEAD, F.HEAD + [0, 0.25, 0]),
        }
        for s, n in ((1, 'l'), (-1, 'r')):
            S = lambda p: side(p, s)
            b |= {
                f'collar.{n}': ('chest', S(F.COLLAR), S(F.SHOULDER)), f'arm.{n}': (f'collar.{n}', S(F.SHOULDER), S(F.ELBOW)),
                f'forearm.{n}': (f'arm.{n}', S(F.ELBOW), S(F.WRIST)), f'hand.{n}': (f'forearm.{n}', S(F.WRIST), S(F.WRIST + ALONG * 0.08)),
                f'thigh.{n}': ('hips', S(F.HIP), S(F.KNEE)), f'shin.{n}': (f'thigh.{n}', S(F.KNEE), S(F.ANKLE)),
                f'foot.{n}': (f'shin.{n}', S(F.ANKLE), S(F.BALL)), f'toe.{n}': (f'foot.{n}', S(F.BALL), S(F.BALL + FORE * 0.08)),
            }
            lines = [(name, F.finger_line(base, t, long, fan)) for name, base, t, long, r, fan in F.fingers] + [('thumb', F.thumb_line())]
            for name, q in lines:
                for i in range(3):
                    b[f'{name}{i + 1}.{n}'] = (f'{name}{i}.{n}' if i else f'hand.{n}', S(q[i]), S(q[i + 1]))
        for name, p in who.FACE_AT.items():
            p = np.asarray(p, float)
            b[name] = ('head', p, p + [0, 0, 0.03])
        for name, c in self.chains.items():
            q = c['line']
            for i in range(len(q) - 1):
                b[f'{name}.{i}'] = (f'{name}.{i - 1}' if i else c['on'], q[i], q[i + 1])
        b |= {k: (up, np.asarray(p, float), np.asarray(q, float)) for k, (up, p, q) in getattr(who, 'EXTRA', {}).items()}
        self.bones = b
        self.start = {k: np.asarray(v[1], float) for k, v in b.items()}
        self.up = {k: v[0] for k, v in b.items()}

    def armature(self, name):
        a = bpy.data.objects.new(name, bpy.data.armatures.new(name))
        bpy.context.collection.objects.link(a)
        bpy.context.view_layer.objects.active = a
        bpy.ops.object.mode_set(mode='EDIT')
        for n, (up, p, q) in self.bones.items():
            e = a.data.edit_bones.new(n)
            e.head, e.tail = to_blender(p)[0], to_blender(q)[0]
            e.roll = 0
            if up:
                e.parent = a.data.edit_bones[up]
        bpy.ops.object.mode_set(mode='OBJECT')
        return a

    # ------------------------------------------------------------- Weights
    def girth(self, p, more=0.0):
        """How far out of the body a place is: 1 on its surface."""
        r = self.rows[np.argsort(self.rows[:, 0])]
        w, d, f = (np.interp(p[:, 1], r[:, 0], r[:, i]) for i in (1, 2, 3))
        n = 2.7
        return ((np.abs(p[:, 0]) / (w + more)) ** n + (np.abs(p[:, 2] - f) / (d + more)) ** n) ** (1 / n)

    @staticmethod
    def past(p, joint, way, soft):
        """0 before a joint and 1 beyond it, going `way`."""
        return step((p - joint) @ unit(way), -soft, soft)

    def upper(self, p, more=0.0):
        """Anything worn on the body and the arms, `more` thick."""
        F = self.F
        w, y = {}, p[:, 1]
        k = F.SHOULDER[0] / 0.222
        g = F.CHEST[1] - F.SPINE[1]
        spine = step(y, F.SPINE[1] - g * 0.33, F.SPINE[1] + g * 0.40)
        chest = step(y, F.CHEST[1] - g * 0.45, F.CHEST[1] + g * 0.45)
        neck = step(y, F.NECK[1] + 0.005, F.HEAD[1] + 0.01) * (np.hypot(p[:, 0], p[:, 2]) < F.SHOULDER[0] * 0.62)
        body = {'hips': 1 - spine, 'spine': spine * (1 - chest), 'chest': chest * (1 - neck), 'neck': neck}
        arms = np.zeros(len(p))
        out_of = self.girth(p, more)
        r = self.sleeve
        for s, n in ((1, 'l'), (-1, 'r')):
            S = lambda q: side(q, s)
            x = p[:, 0] * s
            out = self.past(p, S(F.SHOULDER + [0.002, -0.002, 0]), S(np.array([0.90, -0.30, 0])), 0.055 * k) * (x > F.SHOULDER[0] * 0.45)
            pit = F.SHOULDER[1] - r * 1.25
            out = out * np.maximum(step(y, pit - 0.03, pit + 0.03), step(out_of, 1.04, 1.16))
            lift = step(x, F.SHOULDER[0] * 0.22, F.SHOULDER[0] * 0.86) * step(y, F.SHOULDER[1] - 0.10, F.SHOULDER[1] + 0.02) * (1 - out)
            low = self.past(p, S(F.ELBOW), S(F.WRIST - F.SHOULDER), 0.050) * out
            w[f'arm.{n}'], w[f'forearm.{n}'] = out - low, low
            w[f'collar.{n}'] = lift * 0.75
            arms += out + lift * 0.75
        for name, v in body.items():
            w[name] = v * np.clip(1 - arms, 0, 1)
        return w

    def lower(self, p):
        F = self.F
        w = {}
        legs = np.zeros(len(p))
        long = np.linalg.norm(F.KNEE - F.HIP)
        for s, n in ((1, 'l'), (-1, 'r')):
            S = lambda q: side(q, s)
            half = step(p[:, 0] * s, -0.018, 0.018)
            out = self.past(p, S(F.HIP + [0, -0.07 * long, 0]), S(np.array([0.28, -0.96, 0])), min(0.080, long * 0.42)) * half
            low = self.past(p, S(F.KNEE), S(F.ANKLE - F.HIP), min(0.060, long * 0.36)) * out
            w[f'thigh.{n}'], w[f'shin.{n}'] = out - low, low
            legs += out
        w['hips'] = np.clip(1 - legs, 0, 1)
        return w

    def shoe(self, p, n):
        F = self.F
        q = side(p, 1 if n == 'l' else -1)
        up = step(q[:, 1], F.ANKLE[1] + 0.005, F.ANKLE[1] + 0.075)
        toe = step((q - F.BALL) @ FORE, -0.035, 0.035) * (1 - up)
        return {f'shin.{n}': up * 0.7, f'toe.{n}': toe, f'foot.{n}': 1 - up * 0.7 - toe}

    def hand(self, p, n):
        F = self.F
        q = side(p, 1 if n == 'l' else -1)
        lines = {name: F.finger_line(base, t, long, fan) for name, base, t, long, r, fan in F.fingers}
        lines['thumb'] = F.thumb_line()
        best, which = np.full(len(q), 1e9), np.zeros(len(q), int)
        for i, l in enumerate(lines.values()):
            for a, b in zip(l[:-1], l[1:]):
                t = np.clip((q - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
                d = np.linalg.norm(q - a - t[:, None] * (b - a), axis=1)
                which[d < best] = i
                best = np.minimum(best, d)
        low = self.past(q, F.WRIST - ALONG * 0.012, ALONG, 0.022)
        w = {f'forearm.{n}': 1 - low, f'hand.{n}': low.copy()}
        for i, (k, l) in enumerate(lines.items()):
            on = [self.past(q, l[j], l[j + 1] - (l[j - 1] if j else l[0] - (l[1] - l[0])), (0.012, 0.007, 0.006)[j] * F.size) * (which == i) for j in range(3)]
            on[0] = np.minimum(on[0], low)
            on[1] = np.minimum(on[1], on[0])
            on[2] = np.minimum(on[2], on[1])
            w[f'{k}1.{n}'], w[f'{k}2.{n}'], w[f'{k}3.{n}'] = on[0] - on[1], on[1] - on[2], on[2]
            w[f'hand.{n}'] -= on[0]
        return w

    def chain(self, p, name, spread=0.42):
        """Handed from link to link along a hanging thing."""
        q = np.asarray(self.chains[name]['line'])
        n = len(q) - 1
        fine = curve(q, n * 12 + 1)
        d = np.linalg.norm(p[:, None] - fine[None], axis=2)
        t = np.clip(d.argmin(1) / 12 - 0.5, 0, n - 1)
        w = np.stack([np.exp(-((t - i) ** 2) / spread) for i in range(n)], 1)
        w /= w.sum(1, keepdims=True)
        return {f'{name}.{i}': w[:, i] for i in range(n)}

    def part(self, o, p):
        kind, _, n = o.name.partition('.')
        F, one = self.F, np.ones(len(p))
        how = self.kinds.get(kind)
        if callable(how):
            return how(self, p, n)
        if how:
            return {how.replace('?', n): one}
        if kind == 'feature':
            return {n: one}
        if kind in ('braid', 'cord'):
            return self.chain(p, o.name)
        if kind in ('hoodie', 'hem', 'shirt', 'harness', 'jacket', 'tee'):
            return self.upper(p)
        if kind in ('trousers', 'fur'):
            return self.lower(p)
        if kind in ('sole', 'tread', 'upper', 'tongue', 'laces'):
            return self.shoe(p, n)
        if kind == 'hand':
            return self.hand(p, n)
        if kind == 'cowl':
            return {'chest': 0.85 * one, 'neck': 0.15 * one}
        if kind == 'head':
            a, b = F.HEAD[1] - 0.03, F.HEAD[1] + 0.05
            h = step(p[:, 1], a, b)
            c = step(-p[:, 1], -F.NECK[1] - 0.02, -F.NECK[1] + 0.06)
            return {'head': h, 'neck': (1 - h) * (1 - c), 'chest': (1 - h) * c}
        fixed = {
            'cap': 'head', 'hair': 'head', 'band': 'head', 'pad': 'head', 'cushion': 'head', 'shell': 'head', 'cuff': f'forearm.{n}', 'pocket': f'thigh.{n}', 'lid': f'thigh.{n}',
            'ankle': f'shin.{n}', 'armstraps': f'arm.{n}', 'belt': 'hips', 'buckle': 'hips', 'guard': f'hand.{n}', 'ice': f'forearm.{n}', 'holster': 'thigh.l', 'thighband': 'thigh.l',
        }
        return {fixed[kind]: one}

    def weigh(self, o, rig):
        p = points(o)
        w = self.part(o, p)
        if o.name.split('.')[0] in ('hoodie', 'hem', 'shirt', 'harness', 'jacket', 'trousers', 'fur', 'cowl', 'head', 'flesh', 'legs', 'cuirass', 'plume'):
            # Share each point's weights with its neighbours, so nothing tears.
            e = np.empty(len(o.data.edges) * 2, int)
            o.data.edges.foreach_get('vertices', e)
            e = e.reshape(-1, 2)
            names, W = list(w), np.stack(list(w.values()), 1)
            count = np.bincount(e.ravel(), minlength=len(p))[:, None]
            for _ in range(8):
                t = np.zeros_like(W)
                np.add.at(t, e[:, 0], W[e[:, 1]])
                np.add.at(t, e[:, 1], W[e[:, 0]])
                W = 0.5 * W + 0.5 * t / np.maximum(count, 1)
            w = dict(zip(names, W.T))
        names, W = list(w), np.stack(list(w.values()), 1)
        if W.shape[1] > 4:  # four bones at most, as the games allow
            W = np.where(W < np.sort(W, 1)[:, -4:-3], 0, W)
        W = W / np.maximum(W.sum(1, keepdims=True), 1e-9)
        for name, v in zip(names, W.T):
            if v.max() < 0.004:
                continue
            g = o.vertex_groups.get(name) or o.vertex_groups.new(name=name)
            for i in np.flatnonzero(v > 0.004):
                g.add([int(i)], float(v[i]), 'REPLACE')
        m = o.modifiers.new('rig', 'ARMATURE')
        m.object = rig
        o.parent = rig
