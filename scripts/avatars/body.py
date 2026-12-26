"""The free MakeHuman body: shapes it, and gives it the site's skeleton."""
import json, struct, sys
import numpy as np
from functools import lru_cache

class Base:
    def __init__(s, data):
        s.data = data
        v, f, g, grp = [], [], [], ''
        for line in open(f'{data}/3dobjs/base.obj'):
            p = line.split()
            if not p: continue
            if p[0] == 'v': v.append([float(x) for x in p[1:4]])
            elif p[0] == 'g': grp = p[1]
            elif p[0] == 'f':
                q = [int(x.split('/')[0]) - 1 for x in p[1:]]
                f.append(q); g.append(grp)
        s.v = np.array(v); s.quads = f; s.groups = np.array(g)
        s.rig = json.load(open(f'{data}/rigs/default.mhskel'))
        s.weights = json.load(open(f'{data}/rigs/default_weights.mhw'))['weights']
    @lru_cache(None)
    def target(s, name):
        d = np.zeros_like(s.v)
        for line in open(f'{s.data}/targets/{name}.target'):
            p = line.split()
            if len(p) == 4 and p[0][0] != '#': d[int(p[0])] = [float(x) for x in p[1:]]
        return d
    def shape(s, mix):
        v = s.v.copy()
        for k, w in mix.items(): v += s.target(k) * w
        return v
    def joint(s, v, name):
        return v[s.rig['joints'][name]].mean(0)

def qmul(a, b):
    x, y, z, w = a; X, Y, Z, W = b
    return np.array([w*X+x*W+y*Z-z*Y, w*Y-x*Z+y*W+z*X, w*Z+x*Y-y*X+z*W, w*W-x*X-y*Y-z*Z])
def qinv(a): return np.array([-a[0], -a[1], -a[2], a[3]])
def qrot(q, v):
    u = np.asarray(q[:3]); return v + 2*np.cross(u, np.cross(u, v) + q[3]*np.asarray(v))
def qfrom(a, b):
    a = a/np.linalg.norm(a); b = b/np.linalg.norm(b)
    q = np.append(np.cross(a, b), 1 + a@b); return q/np.linalg.norm(q)

def rocketbox(path):
    d = open(path, 'rb').read(); n = struct.unpack('<I', d[:4])[0]
    return json.loads(d[4:4+n])['bones']

# Where each recorded bone starts and ends on the MakeHuman body.
LIMB = {'Thigh': ('upperleg01', 'lowerleg01'), 'Calf': ('lowerleg01', 'foot'), 'Foot': ('foot', 'toe2-1'),
        'Clavicle': ('clavicle', 'upperarm01'), 'UpperArm': ('upperarm01', 'lowerarm01'), 'Forearm': ('lowerarm01', 'wrist'), 'Hand': ('wrist', 'finger3-1')}
KEEP = ['Bip01', 'Bip01_Pelvis', 'Bip01_Spine', 'Bip01_Spine1', 'Bip01_Spine2', 'Bip01_Neck', 'Bip01_Head']
for S in 'LR':
    KEEP += [f'Bip01_{S}_{b}' for b in ('Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Thigh', 'Calf', 'Foot', 'Toe0')]
    KEEP += [f'Bip01_{S}_Finger{a}{b}' for a in range(5) for b in ('', '1', '2')]

def owner(b):
    """The recorded bone that moves what MakeHuman bone `b` moves."""
    n, S = (b[:-2], b[-1]) if b[-2:] in ('.L', '.R') else (b, '')
    p = f'Bip01_{S}_'
    if n.startswith('finger'):
        a, c = n[6:].split('-'); return f'{p}Finger{int(a)-1}' + ('' if c == '1' else str(int(c)-1))
    for k, r in (('metacarpal', 'Hand'), ('wrist', 'Hand'), ('lowerarm', 'Forearm'), ('upperarm', 'UpperArm'), ('shoulder', 'Clavicle'), ('clavicle', 'Clavicle'),
                 ('lowerleg', 'Calf'), ('upperleg', 'Thigh'), ('foot', 'Foot'), ('toe', 'Toe0')):
        if n.startswith(k): return p + r
    if n in ('root', 'pelvis'): return 'Bip01_Pelvis'
    if n in ('spine05',): return 'Bip01_Spine'
    if n in ('spine04', 'spine03'): return 'Bip01_Spine1'
    if n in ('spine02', 'spine01', 'breast'): return 'Bip01_Spine2'
    if n.startswith('neck'): return 'Bip01_Neck'
    return 'Bip01_Head'

class Body:
    """Verts in cm, y up, feet on the floor, with bones that take the recorded moves."""
    def __init__(s, base, mix, tall, rbones):
        v = base.shape(mix)
        body = np.zeros(len(v), bool)
        for q, g in zip(base.quads, base.groups):
            if g == 'body': body[q] = True
        lo, hi = v[body][:, 1].min(), v[body][:, 1].max()
        k = tall/(hi-lo)
        s.k = k; s.base = base
        s.v = (v - [0, lo, 0])*k
        J = lambda n, e='head': (base.joint(v, f'{n}____{e}') - [0, lo, 0])*k
        s.J = J
        byname = {b['n']: b for b in rbones}
        def world(b):
            if b['p'] < 0: return np.array(b['q'], float), np.array(b['at'], float)
            q, p = world(rbones[b['p']]); return qmul(q, np.array(b['q'], float)), p + qrot(q, np.array(b['at'], float))
        at, rot = {}, {}
        hip = (J('upperleg01.L') + J('upperleg01.R'))/2
        at['Bip01'] = at['Bip01_Pelvis'] = hip + [0, 1.5, 0]
        at['Bip01_Spine'] = J('spine05'); at['Bip01_Spine1'] = J('spine04', 'tail')*.4+J('spine04')*.6; at['Bip01_Spine2'] = J('spine02')
        at['Bip01_Neck'] = J('neck01'); at['Bip01_Head'] = J('head')
        for n in KEEP:
            rot[n] = world(byname[n])[0]
        for S in 'LR':
            for r, (a, b) in LIMB.items():
                n = f'Bip01_{S}_{r}'
                A, B = J(f'{a}.{S}'), J(f'{b}.{S}')
                at[n] = A
                q, p = world(byname[n])
                child = {'Thigh': 'Calf', 'Calf': 'Foot', 'Foot': 'Toe0', 'Clavicle': 'UpperArm', 'UpperArm': 'Forearm', 'Forearm': 'Hand', 'Hand': 'Finger2'}[r]
                P = world(byname[f'Bip01_{S}_{child}'])[1]
                rot[n] = qmul(qfrom(P-p, B-A), q)
            at[f'Bip01_{S}_Toe0'] = J(f'toe2-1.{S}')
            for a in range(5):
                for c in range(3):
                    n = f'Bip01_{S}_Finger{a}' + (str(c) if c else '')
                    m = f'finger{a+1}-{c+1}.{S}'
                    at[n] = J(m)
                    q = world(byname[n])[0]
                    rot[n] = qmul(qfrom(qrot(q, np.array([1., 0, 0])), J(m, 'tail')-J(m)), q)
        s.at, s.rot = at, rot
        s.names = KEEP
        parent = {}
        for n in KEEP:
            p = byname[n]['p']
            while p >= 0 and rbones[p]['n'] not in KEEP: p = rbones[p]['p']
            parent[n] = rbones[p]['n'] if p >= 0 else None
        s.parent = parent
        W = np.zeros((len(v), len(KEEP)))
        for b, l in base.weights.items():
            j = KEEP.index(owner(b))
            for i, w in l: W[int(i), j] += w
        s.W = W/np.maximum(W.sum(1, keepdims=True), 1e-9)
    def bones(s):
        out = []
        for n in s.names:
            p = s.parent[n]
            if p is None: q, t = s.rot[n], s.at[n]
            else: q = qmul(qinv(s.rot[p]), s.rot[n]); t = qrot(qinv(s.rot[p]), s.at[n]-s.at[p])
            out.append({'n': n, 'p': -1 if p is None else s.names.index(p), 'at': [round(float(x), 4) for x in t], 'q': [round(float(x), 5) for x in q]})
        return out
