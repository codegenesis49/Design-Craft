"""Cutting, thickening and smoothing of meshes, and simple solid shapes."""
import numpy as np

class Mesh:
    """verts, triangles, a material number for each triangle, bone weights."""
    def __init__(s, v, f, w, m=None):
        s.v = np.asarray(v, float); s.f = np.asarray(f, int).reshape(-1, 3); s.w = np.asarray(w, np.float32)
        s.m = np.zeros(len(s.f), int) if m is None else np.asarray(m, int)
        s.extra = {}
    def copy(s):
        o = Mesh(s.v.copy(), s.f.copy(), s.w.copy(), s.m.copy()); o.extra = {k: a.copy() for k, a in s.extra.items()}; return o
    def normals(s, v=None):
        v = s.v if v is None else v
        a, b, c = (v[s.f[:, i]] for i in range(3))
        n = np.cross(b-a, c-a); out = np.zeros_like(v)
        for i in range(3):
            for k in range(3): out[:, k] += np.bincount(s.f[:, i], n[:, k], len(v))
        return out/np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-12)
    def edges(s):
        e = np.sort(np.concatenate([s.f[:, [0, 1]], s.f[:, [1, 2]], s.f[:, [2, 0]]]), 1)
        u, inv, n = np.unique(e, axis=0, return_inverse=True, return_counts=True)
        return u, inv.reshape(3, -1).T, n
    def compact(s):
        used = np.zeros(len(s.v), bool); used[s.f] = True
        to = np.cumsum(used)-1
        s.v, s.w, s.f = s.v[used], s.w[used], to[s.f]
        s.extra = {k: a[used] for k, a in s.extra.items()}
        return s
    def pick(s, keep):
        o = Mesh(s.v, s.f[keep], s.w, s.m[keep]); o.extra = dict(s.extra); return o.compact()
    def smooth(s, times, k=.5, weight=None, rim=True):
        """Laplacian smoothing that keeps the open edges in place (or moves them along themselves)."""
        u, _, n = s.edges(); v = s.v.copy(); N = len(v)
        edge = np.zeros(N, bool); edge[u[n == 1]] = True
        use = u
        if rim: use = u[(~edge[u[:, 0]] & ~edge[u[:, 1]]) | (n == 1) | (edge[u[:, 0]] ^ edge[u[:, 1]])]
        rimpair = n == 1
        d = np.bincount(use.ravel(), minlength=N).astype(float)
        ru = u[rimpair]; rd = np.bincount(ru.ravel(), minlength=N).astype(float)
        kk = np.full(N, k) if weight is None else k*weight
        for _ in range(times):
            a = np.zeros_like(v); r = np.zeros_like(v)
            for c in range(3):
                a[:, c] = np.bincount(use[:, 0], v[use[:, 1], c], N)+np.bincount(use[:, 1], v[use[:, 0], c], N)
                r[:, c] = np.bincount(ru[:, 0], v[ru[:, 1], c], N)+np.bincount(ru[:, 1], v[ru[:, 0], c], N)
            t = a/np.maximum(d, 1)[:, None]
            t[edge] = (r/np.maximum(rd, 1)[:, None])[edge]
            v += (t-v)*kk[:, None]
        return v
    def subdivide(s, pick=None):
        """Loop subdivision, everywhere or where `pick` (per triangle) says so."""
        u, fe, n = s.edges(); N = len(s.v)
        if pick is None: split = np.ones(len(u), bool)
        else: split = np.zeros(len(u), bool); split[fe[pick]] = True
        num = np.full(len(u), -1); num[split] = N+np.arange(split.sum())
        # New points: 3/8 of the ends and 1/8 of the far corners.
        far = np.zeros((len(u), 3)); cnt = np.zeros(len(u))
        for i in range(3):
            o = s.v[s.f[:, (i+2) % 3]]
            for c in range(3): far[:, c] += np.bincount(fe[:, i], o[:, c], len(u))
        ends = s.v[u[:, 0]]+s.v[u[:, 1]]
        mid = np.where((n == 2)[:, None], ends*3/8+far/8, ends/2)
        moved = s.smooth(1, .375, rim=True)
        whole = np.ones(N, bool) if pick is None else np.bincount(s.f[pick].ravel(), minlength=N) >= np.bincount(s.f.ravel(), minlength=N)
        v = np.where(whole[:, None], moved, s.v)
        V = np.concatenate([v, mid[split]]); W = np.concatenate([s.w, ((s.w[u[:, 0]]+s.w[u[:, 1]])/2)[split]])
        ex = {k: np.concatenate([a, ((a[u[:, 0]]+a[u[:, 1]])/2)[split]]) for k, a in s.extra.items()}
        F, M = [], []
        e = num[fe]; on = e >= 0; c = on.sum(1)
        f = s.f
        def add(rows, *tris):
            for t in tris: F.append(np.stack(t, 1)); M.append(s.m[rows])
        r = np.where(c == 0)[0]; add(r, (f[r, 0], f[r, 1], f[r, 2]))
        r = np.where(c == 3)[0]; a, b, d = f[r].T; x, y, z = e[r].T
        add(r, (a, x, z), (x, b, y), (z, y, d), (x, y, z))
        for i in range(3):
            r = np.where((c == 1) & on[:, i])[0]; a, b, d = f[r, i], f[r, (i+1) % 3], f[r, (i+2) % 3]; x = e[r, i]
            add(r, (a, x, d), (x, b, d))
            r = np.where((c == 2) & ~on[:, i])[0]; a, b, d = f[r, i], f[r, (i+1) % 3], f[r, (i+2) % 3]; y, z = e[r, (i+1) % 3], e[r, (i+2) % 3]
            add(r, (a, b, y), (a, y, z), (z, y, d))
        o = Mesh(V, np.concatenate(F), W, np.concatenate(M)); o.extra = ex; return o
    def cut(s, d, snap=.12):
        """Splits triangles where d crosses zero. Returns the mesh, and d for its points."""
        d = np.asarray(d, float).copy()
        u, fe, _ = s.edges()
        a, b = d[u[:, 0]], d[u[:, 1]]; x = a*b < 0
        t = np.where(x, a/np.where(x, a-b, 1), 0)
        d[u[x & (t < snap), 0]] = 0; d[u[x & (t > 1-snap), 1]] = 0
        a, b = d[u[:, 0]], d[u[:, 1]]; x = a*b < 0
        t = np.where(x, a/np.where(x, a-b, 1), 0)
        N = len(s.v); num = np.full(len(u), -1); num[x] = N+np.arange(x.sum()); T = t[x][:, None]; U = u[x]
        mix = lambda q: np.concatenate([q, q[U[:, 0]]*(1-T)+q[U[:, 1]]*T])
        V, W = mix(s.v), mix(s.w).astype(np.float32); D = np.concatenate([d, np.zeros(x.sum())])
        ex = {k: mix(q) if q.ndim > 1 else mix(q[:, None])[:, 0] for k, q in s.extra.items()}
        e = num[fe]; on = e >= 0; c = on.sum(1); f = s.f; F, M = [], []
        def add(rows, *tris):
            for q in tris: F.append(np.stack(q, 1)); M.append(s.m[rows])
        r = np.where(c == 0)[0]; add(r, (f[r, 0], f[r, 1], f[r, 2]))
        for i in range(3):
            r = np.where((c == 1) & on[:, i])[0]; a, b, g = f[r, i], f[r, (i+1) % 3], f[r, (i+2) % 3]; k = e[r, i]
            add(r, (a, k, g), (k, b, g))
            r = np.where((c == 2) & ~on[:, i])[0]; a, b, g = f[r, i], f[r, (i+1) % 3], f[r, (i+2) % 3]; y, z = e[r, (i+1) % 3], e[r, (i+2) % 3]
            add(r, (a, b, y), (a, y, z), (z, y, g))
        o = Mesh(V, np.concatenate(F), W, np.concatenate(M)); o.extra = ex
        return o, D
    def soften(s, d, limit, times=3):
        """Evens out a field, so that a cut along it has no steps."""
        u, _, _ = s.edges(); N = len(s.v); d = np.clip(d, -limit, limit); n = np.maximum(np.bincount(u.ravel(), minlength=N), 1)
        for _ in range(times): d = .4*d+.6*(np.bincount(u[:, 0], d[u[:, 1]], N)+np.bincount(u[:, 1], d[u[:, 0]], N))/n
        return d
    def relax(s, line, times=8):
        """Straightens the line of a cut: small steps go, corners stay nearly where they are."""
        u, _, n = s.edges(); e = u[line[u[:, 0]] & line[u[:, 1]]]; N = len(s.v); c = np.bincount(e.ravel(), minlength=N); ok = c == 2
        for name in ('v', 'rest'):
            v = s.v if name == 'v' else s.extra['rest']
            for i in range(times):
                a = np.stack([np.bincount(e[:, 0], v[e[:, 1], k], N)+np.bincount(e[:, 1], v[e[:, 0], k], N) for k in range(3)], 1)
                v[ok] += (.5 if i % 2 == 0 else -.46)*(a[ok]/2-v[ok])
        return s
    def side(s, D):
        return D[s.f].sum(1) > 0

def join(meshes):
    v, f, w, m, n = [], [], [], [], 0
    keys = set().union(*[set(q.extra) for q in meshes]); ex = {k: [] for k in keys}
    for q in meshes:
        v.append(q.v); f.append(q.f+n); w.append(q.w); m.append(q.m); n += len(q.v)
        for k in keys: ex[k].append(q.extra.get(k, np.zeros(len(q.v))))
    o = Mesh(np.concatenate(v), np.concatenate(f), np.concatenate(w), np.concatenate(m))
    o.extra = {k: np.concatenate(a) for k, a in ex.items()}; return o

def grid(P, closed=False, cap=True):
    """A surface through rows of points: P[row][column]."""
    P = np.asarray(P, float); R, C = P.shape[:2]; f = []
    for r in range(R-1):
        for c in range(C if closed else C-1):
            a, b = r*C+c, r*C+(c+1) % C; f += [(a, b, a+C), (b, b+C, a+C)]
    v = P.reshape(-1, 3)
    if closed and cap:
        v = np.concatenate([v, [P[0].mean(0)], [P[-1].mean(0)]]); n = R*C
        for c in range(C): f += [(n, (c+1) % C, c), (n+1, (R-1)*C+c, (R-1)*C+(c+1) % C)]
    return v, np.array(f)

def sweep(path, size, sides=10, flat=1., up=(0, 0, 1), power=2.):
    """A tube along a path. size: radius at each point; flat: thickness across `up`."""
    P = np.asarray(path, float); size = np.broadcast_to(size, len(P)); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)
    up = np.broadcast_to(np.asarray(up, float), P.shape); rows = []
    for p, t, r, u in zip(P, T, size, up):
        x = np.cross(u, t); x /= np.linalg.norm(x); y = np.cross(t, x)
        a = np.arange(sides)/sides*2*np.pi; c, s_ = np.cos(a), np.sin(a); q = (abs(c)**power+abs(s_)**power)**(-1/power)
        rows.append(p+r*(np.outer(c*q, x)+np.outer(s_*q, y)*flat))
    return grid(rows, True)

def curve(points, n):
    """A smooth line through a few points."""
    P = np.asarray(points, float); P = np.concatenate([[2*P[0]-P[1]], P, [2*P[-1]-P[-2]]]); out = []
    for t in np.linspace(0, len(P)-3, n):
        i = min(int(t), len(P)-4); k = t-i; a, b, c, d = P[i:i+4]
        out.append(.5*(2*b+(c-a)*k+(2*a-5*b+4*c-d)*k*k+(3*b-a-3*c+d)*k**3))
    return np.array(out)

def ball(c, r, n=12, squash=(1, 1, 1)):
    rows = [[np.array(c)+np.array(squash)*r*np.array([np.sin(a)*np.cos(b), np.cos(a), np.sin(a)*np.sin(b)]) for b in np.arange(n)/n*2*np.pi] for a in np.linspace(.02, np.pi-.02, n//2+1)]
    v, f = grid(rows, True); return v, f[:, ::-1]

def gem(c, r, h, sides=6, axis=(0, 1, 0), low=.3, up=(0, 0, 1)):
    """A crystal: a pointed prism."""
    c = np.array(c, float); a = np.array(axis, float); a /= np.linalg.norm(a)
    return sweep([c, c+a*h*low, c+a*h*.75, c+a*h], [r*.7, r, r*.75, r*.02], sides, up=up)
