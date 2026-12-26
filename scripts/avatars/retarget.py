"""Puts a Carnegie Mellon recording (BVH) on the site's skeleton.
   python3 retarget.py <skeleton .bin> <out folder> file.bvh …"""
import json, sys, os
import numpy as np
from body import rocketbox, qmul, qinv, qrot, qfrom
FPS = 30
MAP = {'Bip01_Pelvis': 'Hips', 'Bip01_Spine': 'LowerBack', 'Bip01_Spine1': 'Spine', 'Bip01_Spine2': 'Spine1', 'Bip01_Neck': 'Neck1', 'Bip01_Head': 'Head'}
for S, N in (('L', 'Left'), ('R', 'Right')):
    for a, b in (('Clavicle', 'Shoulder'), ('UpperArm', 'Arm'), ('Forearm', 'ForeArm'), ('Hand', 'Hand'), ('Thigh', 'UpLeg'), ('Calf', 'Leg'), ('Foot', 'Foot'), ('Toe0', 'ToeBase')): MAP[f'Bip01_{S}_{a}'] = N+b
NEXT = {'Thigh': 'Calf', 'Calf': 'Foot', 'UpperArm': 'Forearm', 'Forearm': 'Hand', 'Clavicle': 'UpperArm'}

def Q(a, b):  # batches of quaternions
    x, y, z, w = np.moveaxis(a, -1, 0); X, Y, Z, W = np.moveaxis(b, -1, 0)
    return np.stack([w*X+x*W+y*Z-z*Y, w*Y-x*Z+y*W+z*X, w*Z+x*Y-y*X+z*W, w*W-x*X-y*Y-z*Z], -1)
def R(q, v):
    u = q[..., :3]; v = np.broadcast_to(v, u.shape); return v + 2*np.cross(u, np.cross(u, v)+q[..., 3:]*v)
inv = lambda q: q*[-1, -1, -1, 1]

def bvh(path):
    names, par, off, chan = [], [], [], []; st = []; last = -1; end = False
    f = open(path)
    for line in f:
        p = line.split()
        if not p: continue
        if p[0] in ('ROOT', 'JOINT'): names.append(p[1]); par.append(st[-1] if st else -1); off.append(None); last = len(names)-1
        elif p[0] == 'End': last = -2
        elif p[0] == '{': st.append(last)
        elif p[0] == '}': st.pop()
        elif p[0] == 'OFFSET' and st[-1] >= 0: off[st[-1]] = [float(x) for x in p[1:]]
        elif p[0] == 'CHANNELS': chan.append(int(p[1]))
        elif p[0] == 'MOTION': break
    next(f); dt = float(next(f).split()[-1]); M = np.array([[float(x) for x in l.split()] for l in f if l.strip()])
    return names, par, np.array(off), M, dt

def world(names, par, off, M):
    n = len(M); at = 3; W = []; P = []
    for j in range(len(names)):
        a = np.radians(M[:, at:at+3])/2; at += 3  # Z, Y, X
        z = np.zeros(n); q = lambda i, k: np.stack([np.sin(a[:, i]) if x == k else z for x in range(3)]+[np.cos(a[:, i])], 1)
        r = Q(Q(q(0, 2), q(1, 1)), q(2, 0))
        if par[j] < 0: W.append(r); P.append(M[:, :3])
        else: W.append(Q(W[par[j]], r)); P.append(P[par[j]]+R(W[par[j]], off[j]))
    return dict(zip(names, W)), dict(zip(names, P))

def bind(bones):
    q, p = [None]*len(bones), [None]*len(bones)
    def go(i):
        if q[i] is None:
            b = bones[i]; a, t = np.array(b['q'], float), np.array(b['at'], float)
            if b['p'] < 0: q[i], p[i] = a, t
            else: go(b['p']); q[i] = qmul(q[b['p']], a); p[i] = p[b['p']]+qrot(q[b['p']], t)
    for i in range(len(bones)): go(i)
    return q, p

def retarget(path, bones, curl=.95):
    names, par, off, M, dt = bvh(path); step = max(1, round(1/FPS/dt)); M = np.concatenate([M[:1], M[1::step]])
    W, P = world(names, par, off, M); bq, bp = bind(bones); ix = {b['n']: i for i, b in enumerate(bones)}
    legs = P['LeftUpLeg'][0, 1]-P['LeftToeBase'][0, 1]; k = bp[ix['Bip01_L_Thigh']][1]/legs/1.02
    full = {}
    for b in bones:
        n = b['n']
        if n not in MAP: continue
        i = ix[n]; g = W[MAP[n]]; D = Q(g[1:], np.broadcast_to(inv(g[0]), g[1:].shape)); part = n.split('_')[-1]; rest = bq[i]
        if part in NEXT:
            m = n.replace(part, NEXT[part]); src = P[MAP[m]][0]-P[MAP[n]][0]; rest = qmul(qfrom(bp[ix[m]]-bp[i], src), rest)
        elif part == 'Hand':
            S = n[6]; f = f'Bip01_{S}_Forearm'; src = P[MAP[n]][0]-P[MAP[f]][0]; rest = qmul(qfrom(bp[i]-bp[ix[f]], src), rest)
        full[n] = Q(D, np.broadcast_to(rest, D.shape))
    n = len(M)-1; out = np.zeros((n, len(bones), 4))
    for i, b in enumerate(bones):
        N = b['n']; p = b['p']
        if N == 'Bip01': full[N] = Q(full['Bip01_Pelvis'], np.broadcast_to(qmul(qinv(bq[ix['Bip01_Pelvis']]), bq[i]), (n, 4)))
    def get(i):
        N = bones[i]['n']
        if N in full: return full[N]
        q = np.array(bones[i]['q'], float)
        if 'Finger' in N:  # loosely closed fists
            S = N[6]; a = bp[ix[f'Bip01_{S}_Finger4']]-bp[ix[f'Bip01_{S}_Finger1']]; a /= np.linalg.norm(a); th = 'Finger0' in N
            d = bp[ix[f'Bip01_{S}_Finger2']]-bp[ix[f'Bip01_{S}_Hand']]
            if np.cross(a, d)[1] > 0: a = -a
            w = (.35 if th else 1.25)*curl
            ax = qrot(qinv(bq[i]), a); q = qmul(q, np.append(ax*np.sin(w/2), np.cos(w/2)))
        full[N] = Q(get(bones[i]['p']), np.broadcast_to(q, (n, 4))); return full[N]
    for i, b in enumerate(bones):
        g = get(i); out[:, i] = g if b['p'] < 0 else Q(inv(get(b['p'])), g)
    root = P['Hips'][1:]*k
    # On the floor, and facing us at the start of each clip (turned when packed).
    low = np.minimum(P['LeftToeBase'][1:, 1], P['RightToeBase'][1:, 1])*k
    root[:, 1] -= np.percentile(low, 5)-bp[ix['Bip01_L_Toe0']][1]
    root[:, 1] += bp[ix['Bip01']][1]-bp[ix['Bip01_L_Thigh']][1]+ (P['LeftUpLeg'][1:, 1]+P['RightUpLeg'][1:, 1]).mean()/2*k - P['Hips'][1:, 1].mean()*k
    return dict(fps=1/dt/step, stand=float(bp[ix['Bip01']][1]), bones=[b['n'] for b in bones], root=np.round(root, 3).tolist(), frames=np.round(out.reshape(n, -1), 5).tolist())

if __name__ == '__main__':
    bones = rocketbox(sys.argv[1])
    for f in sys.argv[3:]:
        d = retarget(f, bones); name = 'c_'+os.path.basename(f)[:-4]; json.dump(d, open(f'{sys.argv[2]}/a_{name}.json', 'w')); print(name, len(d['frames'])/d['fps'], 's')
