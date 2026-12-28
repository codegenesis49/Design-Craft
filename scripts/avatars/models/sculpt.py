"""Sculpting kit for the ITCraft Live character models.

A character is a set of parts. Each part is a signed distance function (negative
inside, positive outside), so a seam, a fold or a pocket is a small change to
that function and the detail is as fine as we care to sample it. From the parts
this makes a light mesh, unwraps it, and paints base colour, normals, roughness
and glow by asking the functions at every texel. The result is one skinned GLB.

Units: the figure is about 2 tall and stands on y = 0. x is to the viewer's
right, y is up and z comes towards the viewer. Arms hang straight down.
"""
from __future__ import annotations

import io
import json
import struct
from concurrent.futures import ProcessPoolExecutor
from multiprocessing import get_context
from dataclasses import dataclass, replace
from typing import Callable

import numba as nb
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.interpolate import PchipInterpolator

F = np.float32


# ---------------------------------------------------------------- Shapes
def v3(*a):
    return np.array(a, F)


def length(p):
    return np.sqrt((p * p).sum(-1))


def ball(p, c, r):
    return length(p - v3(*c)) - r


def egg(p, c, r):
    """An ellipsoid. Close to a true distance near its surface."""
    q = p - v3(*c)
    r = v3(*r)
    k0, k1 = length(q / r), length(q / (r * r))
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)


def box(p, c, half, r=0.02):
    q = np.abs(p - v3(*c)) - (v3(*half) - r)
    return length(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r


def block(p, c, half, cut=0.03, r=0.008):
    """A box with flat bevels, like a carved toy block."""
    q = np.abs(p - v3(*c))
    h = v3(*half)
    d = (q - h).max(-1)
    s = 1 / np.sqrt(2)
    for a, b in ((0, 1), (1, 2), (0, 2)):
        d = smax(d, (q[..., a] - h[a] + q[..., b] - h[b] + cut) * s, r)
    return d


def capsule(p, a, b, ra, rb=None):
    rb = ra if rb is None else rb
    a, b = v3(*a), v3(*b)
    ab = b - a
    t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return length(p - a - t[..., None] * ab) - (ra + (rb - ra) * t)


def ring(p, c, big, small, squash=1.0):
    """A torus lying flat, narrower in depth by `squash`."""
    q = p - v3(*c)
    d = np.sqrt(q[..., 0] ** 2 + (q[..., 2] / squash) ** 2) - big
    return np.sqrt(d * d + q[..., 1] ** 2) - small


def loft(p, keys, power=2.0, cap=0.02):
    """A tube through ovals: rows of height, middle x, middle z, half width, half depth."""
    k = np.array(keys, float)
    k = k[np.argsort(k[:, 0])]
    y = np.clip(p[:, 1], k[0, 0], k[-1, 0])
    cx, cz, a, b = (PchipInterpolator(k[:, 0], k[:, i])(y) for i in (1, 2, 3, 4))
    x, z = np.abs(p[:, 0] - cx), np.abs(p[:, 2] - cz)
    far = np.sqrt(x * x + z * z) + 1e-6
    q = ((x / a) ** power + (z / b) ** power) ** (1 / power) + 1e-6
    d = (far - far / q) * 0.92
    d = np.maximum(d, -np.minimum(a, b))
    return smax(smax(d, p[:, 1] - k[-1, 0], cap), k[0, 0] - p[:, 1], cap).astype(F)


def umin(a, b, k=0.0):
    if k <= 0:
        return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def smax(a, b, k=0.0):
    return -umin(-a, -b, k)


def turn(p, c, x=0.0, y=0.0, z=0.0):
    """Points as seen by something turned by x, then y, then z about c."""
    q = p - v3(*c)
    for i, j, a in ((0, 1, z), (2, 0, y), (1, 2, x)):
        if a:
            co, si = np.cos(-a), np.sin(-a)
            u, w = q[..., i] * co - q[..., j] * si, q[..., i] * si + q[..., j] * co
            q = q.copy()
            q[..., i], q[..., j] = u, w
    return (q + v3(*c)).astype(F)


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def bump(x, w):
    return np.exp(-((x / w) ** 2))


def line(p, pts, r=0.0):
    """Distance to a line through several points."""
    d = np.full(p.shape[:-1], 9, F)
    for a, b in zip(pts[:-1], pts[1:]):
        d = np.minimum(d, capsule(p, a, b, r))
    return d


# ---------------------------------------------------------------- Noise
@nb.njit(cache=True, fastmath=True)
def _hash(i, j, k):
    h = (i * 374761393 + j * 668265263 + k * 2147483647) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((h ^ (h >> 16)) & 0xFFFFFF) / 16777215.0


@nb.njit(cache=True, fastmath=True)
def _noise(p):
    out = np.empty(len(p), np.float32)
    for n in range(len(p)):
        x, y, z = p[n]
        i, j, k = int(np.floor(x)), int(np.floor(y)), int(np.floor(z))
        u, v, w = x - i, y - j, z - k
        u, v, w = u * u * (3 - 2 * u), v * v * (3 - 2 * v), w * w * (3 - 2 * w)
        t = 0.0
        for a in (0, 1):
            for b in (0, 1):
                for c in (0, 1):
                    t += _hash(i + a, j + b, k + c) * (u if a else 1 - u) * (v if b else 1 - v) * (w if c else 1 - w)
        out[n] = t * 2 - 1
    return out


def noise(p, scale=1.0, seed=0, stretch=(1, 1, 1)):
    q = (p.reshape(-1, 3) * v3(*stretch) * scale + v3(seed * 17.3, seed * 5.1, seed * 9.7)).astype(np.float64)
    return _noise(q).reshape(p.shape[:-1])


def cloudy(p, scale, seed=0, stretch=(1, 1, 1), octaves=3):
    return sum(noise(p, scale * 2**i, seed + i, stretch) / 2**i for i in range(octaves)) / 1.75


def folds(p, scale, seed=0, stretch=(1, 1, 1)):
    """Soft cloth folds: rounded ridges with tighter valleys."""
    q = p + 0.06 * np.stack([noise(p, 5, seed + 3), noise(p, 5, seed + 4), noise(p, 5, seed + 5)], -1)
    return 1 - 2 * np.abs(noise(q.astype(F), scale, seed, stretch))


def creases(p, scale, seed=0, stretch=(1, 1, 1), sharp=5):
    """Thin pinched lines, as where cloth is pulled: near 1 in the line, 0 between."""
    q = p + 0.05 * np.stack([noise(p, 6, seed + 3), noise(p, 6, seed + 4), noise(p, 6, seed + 5)], -1)
    k = 1 - np.abs(noise(q.astype(F), scale, seed, stretch))
    return np.clip(k, 0, 1) ** (sharp * 2) * step(-0.25, 0.35, noise(p, scale * 0.8, seed + 9))


def cell(p, size, seed=0):
    """A random number for each little cube of space."""
    i = np.floor(p / size).astype(np.int64)
    h = (i[..., 0] * 374761393 + i[..., 1] * 668265263 + i[..., 2] * 2147483647 + seed * 97531) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return (((h ^ (h >> 16)) & 0xFFFF) / 65535).astype(F)


# ---------------------------------------------------------------- Colour
def rgb(text):
    """A web colour as linear light."""
    c = np.array([int(text[i : i + 2], 16) for i in (1, 3, 5)], F) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(F)


def mix(a, b, t):
    return a + (b - a) * np.asarray(t)[..., None]


def edge(shape, p, n, r=0.014):
    return np.clip((shape((p - n * r).astype(F)) + r) / (r * 0.55), 0, 1)


@dataclass
class Paint:
    colour: np.ndarray
    rough: np.ndarray | float = 0.8
    metal: np.ndarray | float = 0.0
    glow: np.ndarray | None = None


# ---------------------------------------------------------------- Parts
def sided(f, m):
    return f if m > 0 else lambda p: f(p * v3(-1, 1, 1))


def sided_paint(f, m):
    return f if m > 0 else lambda p, n: f(p * v3(-1, 1, 1), n * v3(-1, 1, 1))


@dataclass
class Part:
    name: str
    shape: Callable  # points -> distance
    paint: Callable  # points, normals -> Paint
    bones: Callable  # points -> [(bone, weight), ...]
    low: tuple
    high: tuple
    tris: int = 1500
    voxel: float = 0.012
    longest: float = 0.09  # longest edge, so that joints have something to bend
    group: str = 'cloth'  # which material of the GLB
    detail: float = 1.0  # share of the texture
    fur: Callable | None = None  # points -> how long the fur is, 0 to 1
    shade: tuple = ()  # names of other parts that shade this one


def only(name):
    return lambda p: [(name, np.ones(len(p), F))]


def along(*stops, axis=1, blend=0.07):
    """Bones one after the other. `stops`: name, joint height, name, joint height, name."""

    def f(p):
        y = p[:, axis]
        names, joints = stops[::2], stops[1::2]
        left = np.ones(len(p), F)
        out = []
        for name, joint in zip(names, joints):
            down = step(joint - blend, joint + blend, y)  # 1 above the joint
            out.append((name, left * down))
            left = left * (1 - down)
        return out + [(names[-1], left)]

    return f


def slope(f, p, e=0.0016):
    n = np.stack([f(p + v3(*(e * np.eye(3)[i]))) - f(p - v3(*(e * np.eye(3)[i]))) for i in range(3)], -1)
    return n / np.maximum(length(n)[..., None], 1e-9)


def settle(f, p, times=3, limit=0.02):
    """Moves points on to the surface."""
    for _ in range(times):
        d = np.clip(f(p), -limit, limit)
        p = (p - slope(f, p) * d[..., None]).astype(F)
    return p


def split(v, t, longest):
    """Halves long edges until there are none, without leaving cracks."""
    for _ in range(6):
        e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1)
        u, back = np.unique(e, axis=0, return_inverse=True)
        back = back.reshape(3, -1).T
        far = length(v[u[:, 0]] - v[u[:, 1]]) > longest
        if not far.any():
            break
        mid = np.full(len(u), -1)
        mid[far] = len(v) + np.arange(far.sum())
        v = np.concatenate([v, (v[u[far, 0]] + v[u[far, 1]]) / 2])
        new = []
        for (a, b, c), (x, y, z) in zip(t, mid[back]):
            n = (x >= 0) + (y >= 0) + (z >= 0)
            if n == 0:
                new.append((a, b, c))
            elif n == 3:
                new += [(a, x, z), (x, b, y), (z, y, c), (x, y, z)]
            else:
                while not (x >= 0 and (n == 1 or y >= 0)):
                    a, b, c, x, y, z = b, c, a, y, z, x
                new += [(a, x, c), (x, b, c)] if n == 1 else [(x, b, y), (a, x, y), (a, y, c)]
        t = np.array(new)
    return v.astype(F), t


# The workers are copies of this process, so they find the parts here.
PARTS: list[Part] = []


def build(i: int):
    """The light mesh of one part."""
    import fast_simplification
    from skimage.measure import marching_cubes

    part = PARTS[i]
    lo, hi = v3(*part.low), v3(*part.high)
    h = part.voxel
    n = np.ceil((hi - lo) / h).astype(int) + 1
    g = np.stack(np.meshgrid(*[lo[i] + h * np.arange(n[i]) for i in range(3)], indexing='ij'), -1).astype(F)
    d = np.concatenate([part.shape(s.reshape(-1, 3)) for s in np.array_split(g, max(1, n[0] // 24))]).reshape(tuple(n))
    d[0], d[-1], d[:, 0], d[:, -1], d[:, :, 0], d[:, :, -1] = (np.maximum(x, h) for x in (d[0], d[-1], d[:, 0], d[:, -1], d[:, :, 0], d[:, :, -1]))
    v, t, _, _ = marching_cubes(d, 0, spacing=(h, h, h))
    v = settle(part.shape, (v + lo).astype(F), 2, h)
    if len(t) > part.tris:
        v, t = fast_simplification.simplify(v.astype(F), t.astype(np.int32), target_count=part.tris, agg=4)
    v, t = split(np.asarray(v, F), np.asarray(t), part.longest)
    v = settle(part.shape, v, 1, h * 0.5)
    # The outside must face out.
    face = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    mid = v[t].mean(1)
    if (face * slope(part.shape, mid)).sum() < 0:
        t = t[:, ::-1]
        face = -face
    nv = np.zeros_like(v)
    for i in range(3):
        np.add.at(nv, t[:, i], face)
    nv /= np.maximum(length(nv)[:, None], 1e-12)
    return v, t.astype(np.uint32), nv.astype(F)


@nb.njit(cache=True)
def _fill(uv, tri, size, who, bary):
    for f in range(len(tri)):
        a, b, c = uv[tri[f, 0]], uv[tri[f, 1]], uv[tri[f, 2]]
        area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(area) < 1e-12:
            continue
        x0, x1 = max(0, int(min(a[0], b[0], c[0]) - 1.5)), min(size - 1, int(max(a[0], b[0], c[0]) + 1.5))
        y0, y1 = max(0, int(min(a[1], b[1], c[1]) - 1.5)), min(size - 1, int(max(a[1], b[1], c[1]) + 1.5))
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                px, py = x + 0.5, y + 0.5
                u = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area
                v = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area
                w = 1 - u - v
                low = min(u, v, w)
                if low >= -1e-4:
                    who[y, x] = f
                    bary[y, x, 0], bary[y, x, 1], bary[y, x, 2] = u, v, w


def _bake(job):
    i, pos, nor, tan, bit = job
    part = PARTS[i]
    others = [o for o in PARTS if o.name in part.shade]
    out = []
    for s in np.array_split(np.arange(len(pos)), max(1, len(pos) // 120000)):
        p = settle(part.shape, pos[s], 3, 0.012)
        n = slope(part.shape, p, 0.0011)
        paint = part.paint(p, n)
        # How much sky each point sees.
        ao = np.ones(len(p), F)
        for k, w in ((0.012, 0.55), (0.03, 0.5), (0.07, 0.5), (0.14, 0.4)):
            q = (p + n * k).astype(F)
            d = part.shape(q)
            for o in others:
                near = ((q > v3(*o.low)) & (q < v3(*o.high))).all(-1)
                if near.any():
                    e = np.full(len(q), 9, F)
                    e[near] = o.shape(q[near])
                    d = np.minimum(d, e)
            ao -= w * np.clip(1 - d / k, 0, 1) * 0.6
        ao = np.clip(ao, 0.12, 1)
        N, T, B = nor[s], tan[s], bit[s]
        tn = np.stack([(n * T).sum(-1), (n * B).sum(-1), np.maximum((n * N).sum(-1), 0.05)], -1)
        tn /= length(tn)[:, None]
        one = np.ones(len(p), F)
        out.append(
            np.concatenate(
                [paint.colour, tn, (ao)[:, None], (paint.rough * one)[:, None], (paint.metal * one)[:, None], np.zeros_like(p) if paint.glow is None else paint.glow],
                -1,
            ).astype(F)
        )
    return np.concatenate(out) if out else np.zeros((0, 12), F)


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


# ---------------------------------------------------------------- The GLB
def export(path, parts: list[Part], skeleton: dict, size=2048, extra=None, share=1.0):
    """`skeleton`: name -> (parent or None, position in the standing figure).
    `share` is how many of the triangles to keep, for lighter copies."""
    import xatlas

    parts = [replace(p, tris=int(p.tris * share), longest=p.longest / share**0.6) for p in parts]
    PARTS[:] = parts
    with ProcessPoolExecutor(mp_context=get_context('fork')) as pool:
        meshes = list(pool.map(build, range(len(parts))))
        atlas = xatlas.Atlas()
        for part, (v, t, n) in zip(parts, meshes):
            atlas.add_mesh(v * np.sqrt(part.detail), t, n)
        pack = xatlas.PackOptions()
        pack.resolution = size
        pack.padding = max(3, size // 400)
        pack.bruteForce = False
        chart = xatlas.ChartOptions()
        chart.max_iterations = 2
        atlas.generate(chart, pack)
        if atlas.atlas_count > 1:
            scale = np.sqrt(atlas.atlas_count) * 1.08
            raise RuntimeError(f'texture overflowed into {atlas.atlas_count} pages, scale {scale}')
        wide = np.array([atlas.width, atlas.height], F)
        side = max(atlas.width, atlas.height)
        print(path, 'atlas', atlas.width, atlas.height, 'use %.0f%%' % (atlas.utilization * 100 if np.isscalar(atlas.utilization) else 0))
        jobs, spots, geo = [], [], []
        for i, part in enumerate(parts):
            v, t, n = meshes[i]
            link, ti, uv = atlas.get_mesh(i)
            uv = uv * wide / side
            v, n = v[link], n[link]
            who = np.full((size, size), -1, np.int32)
            bary = np.zeros((size, size, 3), F)
            _fill((uv * size).astype(np.float64), ti.astype(np.int64), size, who, bary)
            at = np.argwhere(who >= 0)
            f, b = ti[who[at[:, 0], at[:, 1]]], bary[at[:, 0], at[:, 1]]
            pos = (v[f] * b[..., None]).sum(1)
            nor = (n[f] * b[..., None]).sum(1)
            nor /= np.maximum(length(nor)[:, None], 1e-9)
            # The same tangents that three.js works out from the picture coordinates.
            e1, e2 = v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]
            d1, d2 = uv[f[:, 1]] - uv[f[:, 0]], uv[f[:, 2]] - uv[f[:, 0]]
            c2, c1 = np.cross(e2, nor), np.cross(nor, e1)
            tan = c2 * d1[:, :1] + c1 * d2[:, :1]
            bit = c2 * d1[:, 1:] + c1 * d2[:, 1:]
            flip = np.sign((np.cross(e1, e2) * nor).sum(-1, keepdims=True))
            big = np.maximum(np.maximum(length(tan), length(bit)), 1e-12)[:, None]
            jobs.append((i, pos.astype(F), nor.astype(F), (tan / big * flip).astype(F), (bit / big * flip).astype(F)))
            spots.append(at)
            geo.append((v, ti, n, uv))
        baked = list(pool.map(_bake, jobs))
    sheet = np.zeros((size, size, 12), F)
    have = np.zeros((size, size), bool)
    for at, b in zip(spots, baked):
        sheet[at[:, 0], at[:, 1]] = b
        have[at[:, 0], at[:, 1]] = True
    near = ndimage.distance_transform_edt(~have, return_distances=False, return_indices=True)
    sheet = sheet[near[0], near[1]]

    def webp(a, quality):
        f = io.BytesIO()
        Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(f, 'WEBP', quality=quality, method=6)
        return f.getvalue()

    ao = sheet[..., 6]
    # A little of the shading is painted in, as it is on the artwork.
    colour = sheet[..., :3] * (0.55 + 0.45 * ao)[..., None]
    pictures = [
        webp(srgb(colour), 90),
        webp(np.stack([ao, sheet[..., 7], sheet[..., 8]], -1), 86),
        webp(sheet[..., 3:6] * 0.5 + 0.5, 92 if size > 1100 else 84),
        webp(srgb(sheet[..., 9:12]), 88),
    ]

    names = list(skeleton)
    chunks, views, access = [], [], []

    def store(a, kind, target=None, bounds=False):
        data = a.tobytes()
        views.append({'buffer': 0, 'byteOffset': sum(map(len, chunks)), 'byteLength': len(data), **({'target': target} if target else {})})
        chunks.append(data + b'\0' * (-len(data) % 4))
        types = {'float32': 5126, 'uint16': 5123, 'uint32': 5125, 'uint8': 5121}
        access.append({'bufferView': len(views) - 1, 'componentType': types[str(a.dtype)], 'count': len(a) if kind != 'SCALAR' else a.size, 'type': kind})
        if bounds:
            access[-1] |= {'min': a.min(0).tolist(), 'max': a.max(0).tolist()}
        return len(access) - 1

    groups = sorted({p.group for p in parts})
    prims, total = [], 0
    for g in groups:
        V, T, N, U, J, W, L = [], [], [], [], [], [], []
        off = 0
        for part, (v, t, n, uv) in zip(parts, geo):
            if part.group != g:
                continue
            w = np.zeros((len(v), len(names)), F)
            for name, k in part.bones(v):
                w[:, names.index(name)] += k
            best = np.argsort(-w, 1)[:, :4]
            k = np.take_along_axis(w, best, 1)
            V.append(v), N.append(n), U.append(uv), T.append(t + off), J.append(best), W.append(k / k.sum(1, keepdims=True))
            L.append(part.fur(v) if part.fur else np.zeros(len(v), F))
            off += len(v)
        T = np.concatenate(T)
        total += len(T)
        prims.append(
            {
                'attributes': {
                    'POSITION': store(np.concatenate(V).astype(np.float32), 'VEC3', 34962, True),
                    'NORMAL': store(np.concatenate(N).astype(np.float32), 'VEC3', 34962),
                    'TEXCOORD_0': store(np.concatenate(U).astype(np.float32), 'VEC2', 34962),
                    'JOINTS_0': store(np.concatenate(J).astype(np.uint8), 'VEC4', 34962),
                    'WEIGHTS_0': store(np.concatenate(W).astype(np.float32), 'VEC4', 34962),
                    **({'_FUR': store(np.concatenate(L).astype(np.float32), 'SCALAR', 34962)} if g == 'fur' else {}),
                },
                'indices': store(T.reshape(-1).astype(np.uint16 if off < 65536 else np.uint32), 'SCALAR', 34963),
                'material': groups.index(g),
            }
        )
    rest = np.array([np.concatenate([np.eye(4)[:3], [[*(-np.array(p)), 1]]]).reshape(4, 4) if False else np.array([[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [-p[0], -p[1], -p[2], 1]]) for _, p in skeleton.values()], np.float32)
    inverse = store(rest.reshape(-1, 16), 'MAT4')
    images = []
    for data in pictures:
        views.append({'buffer': 0, 'byteOffset': sum(map(len, chunks)), 'byteLength': len(data)})
        chunks.append(data + b'\0' * (-len(data) % 4))
        images.append({'bufferView': len(views) - 1, 'mimeType': 'image/webp'})
    nodes = []
    for name, (parent, p) in skeleton.items():
        base = np.array(skeleton[parent][1]) if parent else np.zeros(3)
        kids = [names.index(k) for k, (q, _) in skeleton.items() if q == name]
        nodes.append({'name': name, 'translation': [float(x) for x in np.array(p) - base], **({'children': kids} if kids else {})})
    roots = [names.index(k) for k, (q, _) in skeleton.items() if q is None]
    nodes.append({'name': 'body', 'mesh': 0, 'skin': 0})
    tex = lambda i: {'index': i}
    doc = {
        'asset': {'version': '2.0', 'generator': 'ITCraft Lab scripts/avatars/models'},
        'extensionsUsed': ['EXT_texture_webp'],
        'extensionsRequired': ['EXT_texture_webp'],
        'scene': 0,
        'scenes': [{'nodes': roots + [len(nodes) - 1], **({'extras': extra} if extra else {})}],
        'nodes': nodes,
        'meshes': [{'name': 'body', 'primitives': prims}],
        'skins': [{'joints': list(range(len(names))), 'inverseBindMatrices': inverse}],
        'materials': [
            {
                'name': g,
                'pbrMetallicRoughness': {'baseColorTexture': tex(0), 'metallicRoughnessTexture': tex(1), 'metallicFactor': 1, 'roughnessFactor': 1},
                'occlusionTexture': tex(1),
                'normalTexture': tex(2),
                'emissiveTexture': tex(3),
                'emissiveFactor': [1, 1, 1],
            }
            for g in groups
        ],
        'textures': [{'extensions': {'EXT_texture_webp': {'source': i}}} for i in range(4)],
        'images': images,
        'accessors': access,
        'bufferViews': views,
        'buffers': [{'byteLength': sum(map(len, chunks))}],
    }
    j = json.dumps(doc, separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    blob = b''.join(chunks)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(j) + 8 + len(blob)))
        f.write(struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(blob), 0x004E4942) + blob)
    print(f'{path}: {total} triangles, {len(names)} bones, {(28 + len(j) + len(blob)) / 1e6:.2f} MB, pictures', [len(x) // 1000 for x in pictures])
