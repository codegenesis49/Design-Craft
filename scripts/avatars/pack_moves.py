"""Packs recorded movements into one file for the site. See README.md.
   python3 pack_moves.py <skeleton .bin> <folders of a_<name>.json, separated by commas> <moves.json> <out.bin>"""
import json, os, sys
import numpy as np
from body import rocketbox, KEEP as BODY
from retarget import Q, R, inv, bind
FPS = 20
all_ = rocketbox(sys.argv[1]); bones = [b for b in all_ if b['n'] in BODY]
for b in bones: b['p'] = -1 if b['p'] < 0 else next(i for i, c in enumerate(bones) if c['n'] == all_[b['p']]['n'])
folders = sys.argv[2].split(','); names = [b['n'] for b in bones]
bq, bp = bind(bones); ix = {n: i for i, n in enumerate(names)}
KEEP = names
TOP = ix['Bip01']
# The soles: below the ankle and below the ball of each foot.
SOLE = []
for S in 'LR':
    for n in ('Foot', 'Toe0'):
        i = ix[f'Bip01_{S}_{n}']; SOLE.append((i, R(inv(np.array(bq[i])), np.array([0, -bp[i][1], -4 if n == 'Foot' else 0]))))

def load(name, _={}):
    if name not in _:
        p = next(f'{d}/a_{name}.json' for d in folders if os.path.exists(f'{d}/a_{name}.json')); d = json.load(open(p)); o = [d['bones'].index(n) for n in names]
        F = np.array(d['frames']).reshape(len(d['frames']), -1, 4)[:, o]; F /= np.linalg.norm(F, axis=2, keepdims=True); _[name] = d['fps'], np.array(d['root']), F, d.get('stand') or 90
    return _[name]
def mix(a, b, k):
    s = np.sign((a*b).sum(-1, keepdims=True)); s[s == 0] = 1; q = a*(1-k)+b*s*k; return q/np.linalg.norm(q, axis=-1, keepdims=True)
def sample(name, times):
    fps, P, F, stand = load(name); f = np.clip(np.asarray(times)*fps, 0, len(P)-1); a = f.astype(int); b = np.minimum(a+1, len(P)-1); k = (f-a)
    return (P[a]*(1-k[:, None])+P[b]*k[:, None])/stand, mix(F[a], F[b], k[:, None, None])
def yaw(q):  # which way the hips face
    g = Q(q, np.broadcast_to(inv(np.array(bq[ix['Bip01']])), q.shape)); d = R(g, np.array([0, 0, 1.])); return np.arctan2(d[:, 0], d[:, 2])
def turned(p, q, by):
    r = np.array([0, np.sin(by/2), 0, np.cos(by/2)]); q = q.copy(); q[:, TOP] = Q(np.broadcast_to(r, q[:, TOP].shape), q[:, TOP]); return R(np.broadcast_to(r, (len(p), 4)), p), q
def low(q):
    W = {}; P = {}; n = len(q)
    def go(i):
        if i in W: return
        p = bones[i]['p']
        if p < 0: W[i] = q[:, i]; P[i] = np.zeros((n, 3))
        else: go(p); W[i] = Q(W[p], q[:, i]); P[i] = P[p]+R(W[p], np.array(bones[i]['at'], float))
    out = []
    for i, o in SOLE: go(i); out.append((P[i]+R(W[i], o))[:, 1])
    return np.min(out, 0)/bp[ix['Bip01']][1]

def lower(q, deg):  # brings raised fists down, away from the face
    n = len(q); W = {}
    def go(i):
        if i not in W: W[i] = q[:, i] if bones[i]['p'] < 0 else Q(go(bones[i]['p']), q[:, i])
        return W[i]
    g = go(ix['Bip01_Spine2']); g = Q(g, np.broadcast_to(inv(np.array(bq[ix['Bip01_Spine2']])), g.shape)); a = np.radians(deg)/2
    r = Q(Q(g, np.broadcast_to([np.sin(a), 0, 0, np.cos(a)], g.shape)), inv(g)); q = q.copy()
    for S in 'LR':
        i = ix[f'Bip01_{S}_UpperArm']; p = go(bones[i]['p']); q[:, i] = Q(Q(inv(p), Q(r, p)), q[:, i])
    return q

def flat(q):  # both feet square on the floor, turned out as recorded
    n = len(q); W = {}
    def go(i):
        if i not in W: W[i] = q[:, i] if bones[i]['p'] < 0 else Q(go(bones[i]['p']), q[:, i])
        return W[i]
    out = q.copy()
    for S in 'LR':
        i, t = ix[f'Bip01_{S}_Foot'], ix[f'Bip01_{S}_Toe0']; g = Q(go(i), np.broadcast_to(inv(np.array(bq[i])), (n, 4))); d = R(g, np.array([0, 0, 1.])); a = np.arctan2(d[:, 0], d[:, 2])/2; z = a*0
        out[:, i] = Q(inv(go(bones[i]['p'])), Q(np.stack([z, np.sin(a), z, np.cos(a)], 1), np.broadcast_to(np.array(bq[i]), (n, 4)))); out[:, t] = Q(inv(np.array(bq[i])), np.array(bq[t]))
    return out

head = {'fps': FPS, 'bones': KEEP, 'clips': {}}; blobs = []; at = 0
for c in json.load(open(sys.argv[3])):
    if 'keys' in c:
        K = c['keys']; T = np.arange(int(K[-1]['t']*FPS)+1)/FPS; poses = []
        for k in K:
            p, q = sample(k['from'], [k['at']]); q = flat(q) if k.get('flat') else q; poses.append((*turned(p*0, q, np.radians(k['turn'])-yaw(q[:, TOP])[0]), k['lift']))
        p = np.zeros((len(T), 3)); q = np.zeros((len(T), len(names), 4)); lift = np.zeros(len(T))
        for i, t in enumerate(T):
            j = min(len(K)-2, int(np.searchsorted([k['t'] for k in K], t, 'right'))-1); u = (t-K[j]['t'])/(K[j+1]['t']-K[j]['t']); e = u*u*(3-2*u)
            q[i] = mix(poses[j][1], poses[j+1][1], e); lift[i] = poses[j][2]*(1-u*u)+poses[j+1][2]*u*u
    else:
        v = c.get('speed', 1); T = np.arange(max(2, round((c['end']-c['start'])/v*FPS)))/FPS*v+c['start']; p, q = sample(c['from'], T)
        if 'turn' in c:
            y = yaw(q[:, TOP]); y = y[-1] if c.get('ends') else np.angle(np.exp(1j*y).mean()); p, q = turned(p, q, np.radians(c['turn'])-y)
        if 'arms' in c: q = lower(q, c['arms'])
        if c.get('flat'): q = flat(q)
        rel = low(q); lift = p[:, 1]+rel; lift -= np.percentile(lift, 15); lift = np.maximum(0, lift-.02)
        p = p-[*([p[:, 0].mean(), 0, p[:, 2].mean()])]
        if c.get('still'): p[:, [0, 2]] = 0
        if 'turn' in c: p[:, [0, 2]] *= .5  # they stay in the middle of the picture
    q = q[:, [ix[n] for n in KEEP]]; q = q*np.where(q[..., 3:] < 0, -1, 1)
    row = np.concatenate([p*10000, lift[:, None]*10000, (q[..., :3]*32767).reshape(len(q), -1)], 1).round().astype('<i2')
    head['clips'][c['name']] = {'frames': len(row), 'offset': at, **({'seat': 1} if c.get('seat') else {})}; blobs.append(row.tobytes()); at += row.nbytes
    print(c['name'], len(row)/FPS, 'lift', lift.max().round(2))
j = json.dumps(head, separators=(',', ':')).encode(); j += b' '*(-len(j) % 4)
open(sys.argv[4], 'wb').write(len(j).to_bytes(4, 'little')+j+b''.join(blobs)); print(len(KEEP), 'bones', (at+len(j))//1024, 'KB')
