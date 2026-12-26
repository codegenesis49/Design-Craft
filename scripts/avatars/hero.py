"""Dresses a body as a hero: painted suits, thick armour cut from the body's own shape, and solid parts."""
import json
import numpy as np
from body import *
from mesh import *

ss = lambda a, b, x: (lambda t: t*t*(3-2*t))(np.clip((x-a)/(b-a), 0, 1))
def lin(h):
    c = np.array([int(h[i:i+2], 16) for i in (1, 3, 5)])/255
    return np.where(c <= .04045, c/12.92, ((c+.055)/1.055)**2.4)
PLAIN, WEAVE, SCALES, WORN, LAVA, STARS, CIRCUIT, SKIN, ICE, FUR = range(10)
def mat(colour, metal=0., rough=.55, glow=0., look=PLAIN, paint=False):
    return dict(c=colour, metal=metal, rough=rough, glow=glow, look=look, paint=paint)
FACES = ['smile', 'blink', 'sad', 'open', 'brow', 'frown']
UNITS = {'smile': {'mouth-corner-puller': .8, 'mouth-elevation': .15}, 'sad': {'mouth-depression': .9}, 'open': {'mouth-open': .55}, 'frown': {'mouth-compression': .7}, 'brow': {}, 'blink': {}}

class View:
    """Handy measurements of the points of a mesh, in the pose the body was made in."""
    def __init__(s, h, m):
        p = m.extra['rest']; b = h.b; at = b.at
        s.p = p; s.x, s.y, s.z = p.T; s.ax = abs(s.x)
        s.arm_, s.leg_, s.head_, s.foot_, s.hand_ = (m.extra[k] for k in ('arm', 'leg', 'head', 'foot', 'hand'))
        q = p*[1, 1, 1]; q[:, 0] = s.ax
        A = [at['Bip01_L_'+n] for n in ('UpperArm', 'Forearm', 'Hand', 'Finger22')]
        s.arm = s.along(q, A); s.arm = np.where(s.arm_ > .45, s.arm, -1)
        # Hands hold their own shape: 0 shoulder, 1 elbow, 2 wrist.
        G = [at['Bip01_L_'+n] for n in ('Thigh', 'Calf', 'Foot')]
        s.leg = s.along(q, G); s.leg = np.where(s.leg_ > .5, s.leg, np.where(s.y < at['Bip01_L_Calf'][1], s.leg, -1))
        hip, neck = at['Bip01_L_Thigh'][1], at['Bip01_Neck'][1]
        s.t = (s.y-hip)/(neck-hip)
        s.sh = at['Bip01_L_UpperArm'][0]
        s.n = m.extra['norm']; s.front = s.n[:, 2]
        # The face, in units of the distance from the nose to an eye.
        e = h.eye; s.ex = s.ax/e[0]; s.ey = (s.y-e[1])/e[0]; s.ez = (s.z-e[2])/e[0]; s.e = e
        s.at = at
        s.cy = s.y-(hip+.8*(neck-hip)); s.torso = (s.arm_ < .5) & (s.leg_ < .5) & (s.head_ < .5); s.S = np.sign(s.x)
    def along(s, q, A):
        best = np.full(len(q), 1e9); out = np.zeros(len(q))
        for i in range(len(A)-1):
            d = A[i+1]-A[i]; l = np.linalg.norm(d); t = (q-A[i])@d/(l*l)
            tt = np.clip(t, -1 if i == 0 else 0, 2 if i == len(A)-2 else 1); r = np.linalg.norm(q-A[i]-tt[:, None]*d, axis=1)
            k = r < best; out[k] = (i+tt)[k]; best[k] = r[k]
        return out
    def near(s, c, r, squash=(1, 1, 1)):
        q = s.p.copy(); q[:, 0] = s.ax
        return 1-np.linalg.norm((q-np.asarray(c))/(np.asarray(squash)*r), axis=1)

class Hero:
    def __init__(s, base, rbones, shape, tall, head=1.06, ears=True, cut=.7, shoes=True):
        s.b = b = Body(base, shape, tall, rbones); s.base = base
        quads = np.array([q for q, g in zip(base.quads, base.groups) if g == 'body'])
        eye = np.unique([q for q, g in zip(base.quads, base.groups) if g == 'helper-l-eye'])
        J = b.names.index
        if head != 1:
            k = 1+(head-1)*b.W[:, [J('Bip01_Head')]]; c = b.at['Bip01_Head']; b.v = c+(b.v-c)*k
        s.eye = b.v[eye].mean(0)+[0, 0, 1.2]
        f = np.concatenate([quads[:, [0, 1, 2]], quads[:, [0, 2, 3]]])
        m = Mesh(b.v, f, b.W)
        # A suit has no fine anatomy: the front of the chest and the belly are smoothed.
        t = (b.v[:, 1]-b.at['Bip01_L_Thigh'][1])/(b.at['Bip01_Neck'][1]-b.at['Bip01_L_Thigh'][1]); arm = b.W[:, [i for i, n in enumerate(b.names) if 'Arm' in n or 'arm' in n]].sum(1)
        plain = np.clip((t-.02)/.1, 0, 1)*np.clip((.86-t)/.08, 0, 1)*np.clip(1-arm*2, 0, 1)*np.clip(m.normals()[:, 2]*3, 0, 1); keep = b.v.copy()
        soft = m.smooth(18, .5, plain); out = np.clip(((keep-soft)*m.normals()).sum(1), -9, 9)[:, None]
        # Only what is finer than a muscle goes.
        fine = out.copy(); u = m.edges()[0]
        for _ in range(10): fine = (np.stack([np.bincount(u[:, 0], fine[u[:, 1], 0], len(fine))+np.bincount(u[:, 1], fine[u[:, 0], 0], len(fine))], 1)/np.maximum(np.bincount(u.ravel(), minlength=len(fine)), 1)[:, None]+fine)/2
        b.v = m.v = soft+m.normals()*fine*plain[:, None]
        g = lambda *k: b.W[:, [i for i, n in enumerate(b.names) if any(x in n for x in k)]].sum(1)
        m.extra = {'rest': b.v.copy(), 'norm': m.normals(), 'arm': g('UpperArm', 'Forearm', 'Hand', 'Finger'), 'leg': g('Thigh', 'Calf', 'Foot', 'Toe'), 'head': g('Head'),
                   'foot': g('Foot', 'Toe'), 'hand': g('Hand', 'Finger')}
        for n in FACES:
            d = np.zeros_like(b.v)
            for u, w in UNITS[n].items(): d += base.target('expression/units/caucasian/'+u)*b.k*head*w
            m.extra['m_'+n] = d
        # Muscles stand out more than in life; ears and toes go under masks and boots.
        q = Mesh(m.v, m.f, m.w); body = 1-np.clip(m.extra['head']+m.extra['hand']+m.extra['foot'], 0, 1)
        m.v = m.v+(m.v-q.smooth(10, .5))*(cut*body)[:, None]
        if not ears:
            ear = ss(1.75, 2.05, abs(m.v[:, 0])/s.eye[0])*(m.extra['head'] > .5)*ss(-3.6, -2.6, (m.v[:, 1]-s.eye[1])/s.eye[0])*ss(2.4, 1.6, (m.v[:, 1]-s.eye[1])/s.eye[0])
            m.v = Mesh(m.v, m.f, m.w).smooth(60, .7, weight=ear); m.v[:, 0] += np.sign(m.v[:, 0])*ear*.9
        if 0:
            t = np.clip(m.extra['foot']*1.5-.3, 0, 1)*ss(17, 9, m.v[:, 1])*(m.v[:, 1] < 40)
            m.v = Mesh(m.v, m.f, m.w).smooth(70, .6, weight=t); m.v += Mesh(m.v, m.f, m.w).normals()*(t*1.5)[:, None]; m.v[:, 1] = np.maximum(m.v[:, 1], .1*0)
        m.extra['rest'] = m.v.copy(); m.extra['norm'] = m.normals()
        # Inside the mouth and other hidden parts are not needed.
        s.skin = m.compact(); s.parts = []; s.mats = []; s.hide = []; s.cloth = []; s.fx = {}
    def view(s, m): return View(s, m)
    def mat(s, d):
        if isinstance(d, int): return d
        if d not in s.mats: s.mats.append(d)
        return s.mats.index(d)
    def refine(s, field):
        m = s.skin; f = field(View(s, m)); s.skin = m.subdivide((f[m.f] > 0).any(1))
    def paint(s, field, material, on=None, where=None):
        """Colours the part of the suit (or of a shell) where the field is above zero."""
        m = s.skin if on is None else on
        d = field(View(s, m)); near = abs(d[m.f]).min(1); size = np.linalg.norm(m.v[m.f[:, 0]]-m.v[m.f[:, 1]], axis=1).mean()
        # A step in the field (from one part of the body to another) counts as an ordinary slope.
        u, _, _ = m.edges(); g = abs(d[u[:, 0]]-d[u[:, 1]]); x = d[u[:, 0]]*d[u[:, 1]] < 0; lim = np.median(g[x]) if x.any() else 1
        o, d = m.cut(np.clip(d, -lim*1.5, lim*1.5)); o.relax(d == 0)
        hit = o.side(d)
        if where is not None: hit &= np.isin(o.m, [s.mat(w) for w in where])
        o.m[hit] = s.mat(material)
        if on is None: s.skin = o
        else: on.__dict__ = o.__dict__
        return o
    def shell(s, field, material, thick=1., bevel=1.2, smooth=4, sub=1, scale=30., lift=0., hide=True, src=None, puff=None):
        """Armour: the body's own surface where the field is above zero, smoothed and made thicker, with rolled edges."""
        m = (s.skin if src is None else src).copy(); d = field(View(s, m))
        near = (d[m.f] > -.15).any(1); m = m.pick(near)
        for _ in range(sub):
            d = field(View(s, m)); m = m.subdivide((d[m.f] > -.05).any(1))
        sn = Mesh(m.v, m.f, m.w); sn = Mesh(sn.normals(sn.smooth(smooth, .5) if smooth else m.v), m.f, m.w).smooth(4, .5); m.extra['sn'] = sn
        d = field(View(s, m)); m, d = m.cut(np.clip(d, -2.5/scale, 99)); m.relax(d == 0, 14); keep = m.side(d)
        used = np.zeros(len(m.v), bool); used[m.f[keep]] = True; m.extra['_d'] = d; m = m.pick(keep); d = m.extra.pop('_d')
        v = m.smooth(smooth, .5) if smooth else m.v
        n = m.extra.pop('sn'); n = n/np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        h = ss(0, min(bevel, 2.6), d*scale)
        v = v+n*np.maximum(0, ((m.v-v)*n).sum(1))[:, None]  # never below the body
        k = (lift+thick*h) if puff is None else (lift+thick*h)*puff(View(s, m))
        m.v = v+n*(k-.25*(1-h))[:, None]
        m.v = Mesh(m.v, m.f, m.w).smooth(3, .45)
        m.m[:] = s.mat(material); s.parts.append(m)
        if hide: s.hide.append(lambda V, f=field, b=bevel/scale: f(V)-b*1.6-.02)
        return m
    def solid(s, vf, bone, material, mirror=False):
        for S in ((1, -1) if mirror else (1,)):
            v, f = np.array(vf[0], float), np.array(vf[1])
            B = bone
            if S < 0: v = v*[-1, 1, 1]; f = f[:, ::-1]; B = bone.replace('_L_', '_R_')
            w = np.zeros((len(v), len(s.b.names)), np.float32); w[:, s.b.names.index(B)] = 1
            s.parts.append(Mesh(v, f, w, np.full(len(f), s.mat(material))))
    def finish(s):
        m = s.skin
        for h in s.hide:
            d = h(View(s, m)); m = m.pick(~(d[m.f] > 0).all(1))
        out = []
        for q in [m]+s.parts:
            if not len(q.f): continue
            n = q.normals()
            # Creases are darker, ridges a little lighter: it brings out the muscles.
            soft = q.smooth(9, .5); crease = ((q.v-soft)*n).sum(1); ao = np.clip(1+crease*(1.3 if q is m else .5), .6, 1.12)/1.12
            # One copy of a point for each material it touches.
            key = np.stack([q.f.ravel(), np.repeat(q.m, 3)], 1); u, inv = np.unique(key, axis=0, return_inverse=True)
            o = Mesh(q.v[u[:, 0]], inv.reshape(-1, 3), q.w[u[:, 0]]); o.extra = {'n': n[u[:, 0]], 'ao': ao[u[:, 0]], 'mat': u[:, 1].astype(float)}
            for k in FACES: o.extra['m_'+k] = q.extra['m_'+k][u[:, 0]] if 'm_'+k in q.extra else np.zeros((len(u), 3))
            out.append(o)
        keys = out[0].extra.keys()
        a = join(out); return a
    def save(s, path, **info):
        m = s.finish(); N = len(m.v); parts = []; blob = bytearray()
        def put(name, arr):
            while len(blob) % 4: blob.append(0)
            parts.append([name, {'int16': 'Int16Array', 'uint16': 'Uint16Array', 'int8': 'Int8Array', 'uint8': 'Uint8Array', 'uint32': 'Uint32Array'}[arr.dtype.name], len(blob), arr.size]); blob.extend(arr.tobytes())
        put('position', np.round(m.v*100).astype(np.int16).ravel())
        n4 = np.zeros((N, 4), np.int8); n4[:, :3] = np.round(m.extra['n']*127); put('normal', n4.ravel())
        idx = np.argsort(-m.w, 1)[:, :4]; w = np.take_along_axis(m.w, idx, 1); w /= w.sum(1, keepdims=True)
        wi = np.round(w*255).astype(int); wi[:, 0] += 255-wi.sum(1)
        put('skinIndex', idx.astype(np.uint8).ravel()); put('skinWeight', wi.astype(np.uint8).ravel())
        k = m.extra['mat'].astype(int)
        c = np.array([lin(d['c']) for d in s.mats])**(1/2.2); C = np.zeros((N, 4)); C[:, :3] = c[k]; C[:, 3] = m.extra['ao']; put('colour', np.round(np.clip(C, 0, 1)*255).astype(np.uint8).ravel())
        t = np.array([[d['metal']*255, d['rough']*255, min(d['glow'], 4)/4*255, d['look']+(128 if d['paint'] else 0)] for d in s.mats]); put('mat', np.round(t[k]).astype(np.uint8).ravel())
        put('index', m.f.astype(np.uint16 if N < 65536 else np.uint32).ravel())
        for f in FACES:
            d = m.extra['m_'+f]; l = np.where(np.linalg.norm(d, axis=1) > .02)[0]
            put('list:'+f, l.astype(np.uint16)); put('by:'+f, np.round(d[l]*1000).clip(-32767, 32767).astype(np.int16).ravel())
        head = dict(n=N, bones=s.b.bones(), parts=parts, tall=float(s.b.v[:13380, 1].max()), eye=[round(float(x), 3) for x in s.eye], cloth=s.cloth, fx=s.fx, **info)
        j = json.dumps(head, separators=(',', ':')).encode(); j += b' '*((4-len(j) % 4) % 4)
        open(path, 'wb').write(len(j).to_bytes(4, 'little')+j+bytes(blob))
        print(path.split('/')[-1], N, 'points', len(m.f), 'triangles', (len(j)+len(blob))//1024, 'KB'); return m

    # ---- Parts most heroes wear. Lengths are in centimetres.
    def suit(s, material): s.skin.m[:] = s.mat(material)
    def face(s, material, jaw=-1.0, cheek=.35, nose=.0, top=None):
        """Shows the face below the mask: `jaw` is the edge of the mask in eye widths."""
        def f(V):
            line = jaw+cheek*np.clip(V.ex-1, 0, 3)-nose*np.exp(-(V.ex/.45)**2)
            d = np.minimum(line-V.ey, 2.75-V.ex-.25*np.clip(-V.ey-3, 0, 9))
            if top is not None: d = np.maximum(d, np.minimum(V.ey-top, 2.6-V.ex))
            low = V.y-(V.at['Bip01_Neck'][1]+1.5)+np.clip(V.z-4, -9, 9)*.12
            return np.where(V.head_ > .25, np.minimum(d*2.6, np.minimum(low, V.z-1)), -1.)
        s.refine(lambda V: np.where((V.head_ > .3) & (V.z > 0), 1, -1))
        s.paint(f, material)
        lip = mat(shade(material['c'], .72, .78, .8), 0, .38, look=SKIN) if isinstance(material, dict) else material
        s.paint(lambda V: np.where((V.head_ > .5) & (V.front > .1), .62-np.hypot(V.ex*.62, (V.ey+3.02)*1.55), -1), lip, where=[material])
    def boots(s, material, top=1.4, thick=.7, cuff=None, sole=None):
        b = s.shell(lambda V: np.where(V.leg_ > .5, np.minimum(V.leg-top, (V.y-7.5)/44), -.5), material, thick, 1.3, 14, scale=44)
        s.shoes(material, sole or mat('#14121c', 0, .6), 1+.05*thick, cuff)
        if cuff: s.shell(lambda V: np.where(V.leg_ > .5, .055-abs(V.leg-top-.05), -.5), cuff, thick+.9, 1., 14, scale=44, hide=False)
        return b
    def shoes(s, material, sole, big=1., tip=None):
        """Solid boots in place of the bare feet."""
        a, t = s.b.at['Bip01_L_Foot'], s.b.at['Bip01_L_Toe0']; d = t-a; d[1] = 0; L = np.linalg.norm(d); d /= L; x = np.cross([0, 1, 0], d); f = s.skin
        S = np.array([-.62, -.58, -.42, -.15, .15, .45, .75, 1.0, 1.22, 1.38, 1.46]); W = np.array([2.2, 3.6, 4.4, 4.6, 4.7, 5., 5.5, 5.8, 5.3, 3.9, 1.6])*big; H = np.array([7, 9.5, 11.5, 13., 12.6, 10.3, 8.4, 7.2, 6.2, 4.9, 3.])*big**.5
        for name, lo, hi, m, wide in (('up', 1.6, 1, material, 1.), ('sole', 0, 0, sole, 1.13)):
            rows = []; n = 22
            for q, w, h in zip(S*L*1.02, W, H):
                c = np.arange(n)/n*2*np.pi; y0, y1 = (1.6, h) if name == 'up' else (0, 2.6)
                cx, cy = np.cos(c), np.sin(c); k = (abs(cx)**(3.2 if name == 'up' else 6)+abs(cy)**(2.3 if name == 'up' else 6))**(-1/(2.7 if name == 'up' else 6))
                rows.append([a*[1, 0, 1]+d*(q*(1.0 if name == 'up' else 1.03))+x*(cx[i]*k[i]*w*wide)+np.array([0, (y0+y1)/2+cy[i]*k[i]*(y1-y0)/2, 0]) for i in range(n)])
            v, F = grid(rows, True); F = F
            for S_ in (1, -1):
                V = v*[S_, 1, 1]; w = np.zeros((len(V), len(s.b.names)), np.float32); z = (v-a)@d/L; toe = ss(.75, 1.05, z); N = 'L' if S_ > 0 else 'R'
                w[:, s.b.names.index(f'Bip01_{N}_Foot')] = 1-toe; w[:, s.b.names.index(f'Bip01_{N}_Toe0')] = toe
                mm = np.full(len(F), s.mat(m))
                if tip and name == 'up': mm[z[F].mean(1) > 1.0] = s.mat(tip)
                q = Mesh(V, F[:, ::-1] if S_ > 0 else F, w, mm)
                # Faces must look outwards.
                if (np.einsum('ij,ij->i', np.cross(q.v[q.f[:, 1]]-q.v[q.f[:, 0]], q.v[q.f[:, 2]]-q.v[q.f[:, 0]]), q.v[q.f].mean(1)-q.v.mean(0)).sum()) < 0: q.f = q.f[:, ::-1]
                s.parts.append(q)
        s.hide.append(lambda V: np.where((V.foot_ > .3), 9.5-V.y, -1))
    def gloves(s, material, top=1.3, thick=.35, cuff=None):
        s.paint(lambda V: V.arm-top, material)
        g = s.shell(lambda V: np.where(V.arm > 0, np.minimum(V.arm-top, 1.93-V.arm), -.3), material, thick, 1., 6, scale=30)
        if cuff: s.shell(lambda V: np.where(V.arm > 0, .07-abs(V.arm-top-.06), -.5), cuff, thick+.9, .8, 8, scale=30, hide=False)
        return g
    def bracers(s, material, a=1.28, b=1.9, thick=1.1, trim=None):
        g = s.shell(lambda V: np.where(V.arm > 0, np.minimum(V.arm-a, b-V.arm), -.3), material, thick, 1.2, 10, scale=30)
        if trim: s.paint(lambda V: np.where(V.arm > 0, .05-np.minimum(V.arm-a, b-V.arm), -1), trim, on=g)
        return g
    def greaves(s, material, a=1.05, b=1.86, thick=1.2, trim=None):
        g = s.shell(lambda V: np.where(V.leg_ > .5, np.minimum(np.minimum(V.leg-a, b-V.leg)*44, (V.front+.35)*12), -9)/44, material, thick, 1.4, 12, scale=44)
        if trim: s.paint(lambda V: np.where(V.leg_ > .5, 1.4-np.minimum(np.minimum(V.leg-a, b-V.leg)*44, (V.front+.35)*12), -9), trim, on=g)
        return g
    def ring(s, field, y, material, wide=3., thick=1.2, tilt=.0, bone='Bip01_Pelvis', arm=False):
        """A band all the way round, as far out as the body goes."""
        V = View(s, s.skin); f = field(V) & (abs(V.y-y-V.z*tilt) < wide*.6); p = V.p[f]; c = np.array([p[:, 0].min()+p[:, 0].max(), 0, p[:, 2].min()+p[:, 2].max()])/2
        a = np.arctan2(p[:, 0]-c[0], p[:, 2]-c[2]); r = np.hypot(p[:, 0]-c[0], p[:, 2]-c[2]); n = 48; th = np.arange(n)/n*2*np.pi
        R = np.array([np.percentile(r[abs(np.angle(np.exp(1j*(a-t)))) < .16], 97) if (abs(np.angle(np.exp(1j*(a-t)))) < .16).any() else 0 for t in th]); R[R == 0] = np.median(r)
        for _ in range(3): R = np.maximum(R, (np.roll(R, 1)+np.roll(R, -1))/2)
        for _ in range(3): R = (np.roll(R, 1)+R+np.roll(R, -1))/3
        rows = []
        for u in np.linspace(0, 2*np.pi, 13)[:-1]:
            x, h = np.cos(u), np.sin(u); k = (abs(x)**4+abs(h)**4)**-.25
            rr = R+thick*.3+x*k*thick; z = c[2]+rr*np.cos(th)
            rows.append(np.stack([c[0]+rr*np.sin(th), y+h*k*wide+z*tilt, z], 1))
        rows.append(rows[0]); v, F = grid(rows, True, False); q = Mesh(v, F, np.zeros((len(v), 1)))
        if (np.einsum('ij,ij->i', q.normals(), v-np.array([c[0], y, c[2]])-0)).sum() < 0: F = F[:, ::-1]
        s.solid((v, F), bone, material)
    def belt(s, material, at=.03, wide=3.2, thick=1.1, buckle=None):
        y = s.b.at['Bip01_L_Thigh'][1]+at*50+3
        s.ring(lambda V: V.arm_ < .4, y, material, wide*.8, thick, .12)
        if buckle:
            z = View(s, s.skin); f = (abs(z.x) < 3) & (abs(z.y-y) < 3) & (z.front > .3); q = z.z[f].max()
            vv, ff = ball((0, y+q*.12, q+thick*1.3+.6), 4.2, 16, (1, .82, .42)); s.solid((vv, np.asarray(ff)[:, ::-1]), 'Bip01_Pelvis', buckle)
    def band(s, material, at=.55, wide=1.6, thick=.9):
        """A band round each upper arm."""
        b = s.b; A, E = b.at['Bip01_L_UpperArm'], b.at['Bip01_L_Forearm']; d = E-A; L = np.linalg.norm(d); d /= L; V = View(s, s.skin); q = V.p-A; t = q@d
        f = (V.arm_ > .5) & (V.x > 0) & (abs(t-at*L) < 3.5); r = q-t[:, None]*d; x = np.cross(d, [0, 0, 1.]); x /= np.linalg.norm(x); z = np.cross(d, x); c = r[f].mean(0); r = r-c
        R = np.percentile(np.linalg.norm(r[f], axis=1), 96)+.5; rows = []
        for u in np.linspace(0, 2*np.pi, 11): rows.append([A+d*(at*L+np.sin(u)*wide)+c+(x*np.cos(g)+z*np.sin(g))*(R+np.cos(u)*thick) for g in np.arange(32)/32*2*np.pi])
        v, F = grid(rows, True, False); s.solid((v, F), 'Bip01_L_UpperArm', material, True)
    def pauldron(s, material, r=11.5, thick=2, at=(1.5, 1.5, 0), squash=(1, 1, 1.12), trim=None, smooth=14, bevel=2.2):
        c = s.b.at['Bip01_L_UpperArm']+np.array(at, float)
        g = s.shell(lambda V: V.near(c, r, squash), material, thick, bevel, smooth, scale=r)
        if trim: s.paint(lambda V: .16-V.near(c, r, squash), trim, on=g)
        return g
    def emblem(s, sdf, material, thick=0.):
        """A sign on the chest: sdf(x, y) in centimetres from its middle, above zero inside."""
        f = lambda V: np.where((V.arm_ < .5) & (V.front > .05) & (V.head_ < .3), sdf(V.x, V.cy), -5)
        for _ in range(2): s.refine(lambda V: f(V)+1.6)
        if thick: s.shell(lambda V: f(V)/10, material, thick, .7, 2, 0, scale=10, hide=False)
        else: s.paint(f, material)
    def plate(s, field, material, thick=1.4, trim=None, wide=1.2, smooth=10, bevel=1.5):
        """Body armour where a field in centimetres is above zero."""
        g = s.shell(lambda V: field(V)/20, material, thick, bevel, smooth, scale=20)
        if trim: s.paint(lambda V: wide-field(V), trim, on=g)
        return g
    def skirt(s, material, rows=7, long=26, flare=9, top=0, panels=0, trim=None, wave=0.):
        """A kilt or skirt of plates that follows the legs."""
        b = s.b; y0 = b.at['Bip01_L_Thigh'][1]+5+top; V = View(s, s.skin); f = (abs(V.y-y0) < 2) & (V.arm_ < .3); a, c = abs(V.x[f]).max()+1.2, np.ptp(V.z[f])/2+2.4; zc = (V.z[f].max()+V.z[f].min())/2
        # The thighs give a little, so they stay under the cloth.
        T, K = b.at['Bip01_L_Thigh'], b.at['Bip01_L_Calf']; u = np.clip((T[1]-V.y)/(T[1]-K[1]), 0, 1); m = np.clip((y0-V.y)/5, 0, 1)*np.clip((V.y-(y0-long+3))/6, 0, 1)*(V.arm_ < .5)*np.where(V.front > 0, .34, .2)
        ax = np.stack([np.sign(V.x)*(T[0]+(K[0]-T[0])*u), V.y, T[2]+(K[2]-T[2])*u], 1); s.skin.v = s.skin.v+(ax-s.skin.v)*m[:, None]
        n = 72; th = np.arange(n)/n*2*np.pi; P = []; W = []
        for r in range(rows):
            k = r/(rows-1); out = flare*k**1.2; ln = long*k
            zig = 1+wave*np.cos(th*12)*k
            P.append(np.stack([(a+out+wave*2*np.cos(th*12)*k)*np.sin(th), np.full(n, y0-ln)*1.+0*zig, zc+(c+out+wave*2*np.cos(th*12)*k)*np.cos(th)], 1))
            side = np.clip(np.sin(th)*3.5, -1, 1); leg = min(1, k*2.4)*.97
            w = np.zeros((n, len(b.names)), np.float32); J = b.names.index
            L = np.clip(.5+side/2, 0, 1); w[:, J('Bip01_Pelvis')] = 1-leg; w[:, J('Bip01_L_Thigh')] = leg*L; w[:, J('Bip01_R_Thigh')] = leg*(1-L); W.append(w)
        P = np.array(P)
        if panels:
            u = (np.arange(n)*panels/n) % 1; P[1:, :, [0, 2]] += (np.stack([np.sin(th), np.cos(th)], 1)*(1.6*np.sin(u*np.pi))[:, None])[None]
        v, f = grid(P, True, False); f = f[:, ::-1]; w = np.concatenate(W); N = len(v)
        if panels: gap = (f % n % (n//panels) == 0).any(1) & (f % n % (n//panels) == 1).any(1) & (f.min(1)//n > 0); f = f[~gap]
        # An inside, so it is solid from below.
        q = v.copy(); q[:, 0] *= .97; q[:, 2] = zc+(q[:, 2]-zc)*.97
        F = np.concatenate([f, f[:, ::-1]+N]); mats = np.zeros(len(F), int); mats[:] = s.mat(material)
        if trim:
            row = f.min(1)//n; mats[:len(f)][row == rows-2] = s.mat(trim)
        s.parts.append(Mesh(np.concatenate([v, q]), F, np.concatenate([w, w]), mats))
    def locks(s, material, n=26, long=16, wide=2.6, lift=.5, down=0., front=1.5, seed=1, curl=.3, bone='Bip01_Head'):
        """Thick pointed locks of hair, swept back from the forehead."""
        r = np.random.default_rng(seed); e = s.eye; k = e[0]; c = np.array([0, e[1]+k*1.2, e[2]-9.5]); R = np.array([k*2.45, k*2.75, 11])
        for i in range(n):
            u = (i+.5)/n; a = u*n*2.39996; up = 1-u*1.05  # a spiral from the crown down
            d = np.array([np.sin(a)*np.sqrt(max(0, 1-up*up)), up, np.cos(a)*np.sqrt(max(0, 1-up*up))])
            p = c+d*R
            if (p[2] > e[2]-4.2 and p[1] < e[1]+k*front) or (d[2] > .55 and up < .5): continue
            t = np.array([d[0]*.5, lift*max(up, .1)-down*(1-up), -1.]); t /= np.linalg.norm(t); l = long*(.75+.5*r.random())
            q = curve([p-t*2.5-d*1.2, p+d*1., p+t*l*.45+d*(1.6+curl*3), p+t*l+d*(1.2-curl*4)+[0, -down*3, 0]], 9)
            s.solid(sweep(q, wide*np.array([.55, .95, 1.1, 1.1, 1., .85, .62, .35, .03]), 7, .55, d), bone, material)
    def curls(s, material, r=1.32, seed=2):
        """A full round head of curls."""
        g = np.random.default_rng(seed); e = s.eye; k = e[0]; c = np.array([0, e[1]+k*1.9, e[2]-11.5]); n = 170
        for i in range(n):
            y = 1-2*(i+.5)/n; a = i*2.39996; d = np.array([np.sin(a)*np.sqrt(1-y*y), y, np.cos(a)*np.sqrt(1-y*y)])
            p = c+d*np.array([k*3.35, k*3.2, 12.5])*r*.8
            if p[2] > e[2]-3.6 and p[1] < e[1]+k*2.5: continue
            if y < -.55: continue
            s.solid(ball(p, 3.1+g.random()*.9, 7), 'Bip01_Head', material)
    def hair(s, material, front=.9, thick=1.6, back=-6., smooth=12, side=0.):
        """Hair combed back over the skull."""
        return s.shell(lambda V: np.where(V.head_ > .4, np.minimum(np.maximum(V.ey-2.1-front+.35*np.clip(V.ex-1, 0, 9), (-.6+side)-V.ez-.0), np.where(V.ez < -2.8, 9, V.ey+.2)+9*(V.ez < -2.2))-np.where((V.ez < -2.2) & (V.ey < back), 20, 0), -5)/5, material, thick, 1.5, smooth, scale=16)

def shade(h, r, g=None, b=None):
    g = r if g is None else g; b = r if b is None else b
    return '#%02x%02x%02x' % tuple(int(min(255, int(h[i:i+2], 16)*k)) for i, k in zip((1, 3, 5), (r, g, b)))
