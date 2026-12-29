"""Small modelling tools on top of Blender (bpy).

Everything is written with y up and the character facing +z, like the games.
`to_blender` turns that into Blender's own axes when a mesh is made.
"""
import os

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

# Where a preview is drawn before it is put on its sheet.
SHOT = f'/tmp/_shot-{os.getpid()}.png'
rng = np.random.default_rng(7)


def to_blender(p):
    p = np.asarray(p, float).reshape(-1, 3)
    return np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)


def from_blender(p):
    p = np.asarray(p, float).reshape(-1, 3)
    return np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1)


def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def step(x, a, b):
    k = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return k * k * (3 - 2 * k)


def curve(points, n):
    """A smooth line through `points` (any width of row), as `n` rows."""
    p = np.asarray(points, float)
    if len(p) < 3:
        return p[0] + (p[-1] - p[0]) * np.linspace(0, 1, n)[:, None]
    q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    t = np.linspace(0, len(p) - 1, n)
    i = np.minimum(t.astype(int), len(p) - 2)
    u = (t - i)[:, None]
    a, b, c, d = q[i], q[i + 1], q[i + 2], q[i + 3]
    return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u**2 + (3 * b - a - 3 * c + d) * u**3)


# ------------------------------------------------------------------ Meshes
def mesh(name, v, f, smooth=True):
    m = bpy.data.meshes.new(name)
    m.from_pydata(to_blender(v).tolist(), [], [tuple(int(i) for i in q) for q in f])
    m.validate()
    if smooth:
        m.shade_smooth()
    o = bpy.data.objects.new(name, m)
    bpy.context.collection.objects.link(o)
    return o


def grid_faces(rows, cols, closed=True):
    f = []
    for r in range(rows - 1):
        for c in range(cols if closed else cols - 1):
            d = (c + 1) % cols
            f.append((r * cols + c, r * cols + d, (r + 1) * cols + d, (r + 1) * cols + c))
    return f


def oval(k, rx, ry, n):
    """`k` points on a rounded rectangle: n is 2 for an oval, 5 for a box."""
    t = np.arange(k) / k * 2 * np.pi
    c, s = np.cos(t), np.sin(t)
    r = (np.abs(c) ** n + np.abs(s) ** n) ** (-1 / n)
    return np.stack([rx * r * c, ry * r * s], 1)


def loft(name, rings, k=40, caps=True, wrap=None):
    """`rings`: (centre, side axis, front axis, half width, half depth, n)."""
    v = []
    for c, a, b, rx, ry, n in rings:
        o = oval(k, rx, ry, n)
        v.append(np.asarray(c) + o[:, :1] * np.asarray(a) + o[:, 1:] * np.asarray(b))
    v = np.array(v)
    if wrap:
        v = wrap(v)
    rows = len(v)
    f = grid_faces(rows, k)
    v = v.reshape(-1, 3)
    if caps:
        f += [tuple(range(k))[::-1], tuple(range((rows - 1) * k, rows * k))]
    o = mesh(name, v, f)
    fix_normals(o)
    return o


def limb(name, points, front=(0, 0, 1), rows=30, k=40, ends=0.0):
    """A tube through (x, y, z, half width, half depth, n) rows."""
    p = curve(points, rows)
    if ends:  # rounded ends
        d0, d1 = unit(p[0, :3] - p[1, :3]), unit(p[-1, :3] - p[-2, :3])
        head = [np.r_[p[0, :3] + d0 * ends * np.sin(a), p[0, 3:5] * np.cos(a), p[0, 5]] for a in (1.35, 1, 0.6, 0.3)]
        tail = [np.r_[p[-1, :3] + d1 * ends * np.sin(a), p[-1, 3:5] * np.cos(a), p[-1, 5]] for a in (0.3, 0.6, 1, 1.35)]
        p = np.vstack([head, p, tail])
    d = unit(np.gradient(p[:, :3], axis=0))
    front = np.asarray(front, float)
    rings = []
    for q, t in zip(p, d):
        side = unit(np.cross(front, t))
        fr = unit(np.cross(t, side))
        rings.append((q[:3], side, fr, q[3], q[4], q[5]))
    return loft(name, rings, k)


def fix_normals(o):
    import bmesh

    b = bmesh.new()
    b.from_mesh(o.data)
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    b.to_mesh(o.data)
    b.free()


def box(name, centre, size, axes=np.eye(3), n=5.0, rows=9, k=36, puff=0.0):
    """A pillow-edged block. `axes`: rows for its width, height and depth."""
    a = np.asarray(axes, float)
    c = np.asarray(centre, float)
    w, h, d = np.asarray(size, float) / 2
    rings = []
    for t in np.linspace(-1, 1, rows):
        s = (1 - abs(t) ** n) ** (1 / n) if abs(t) < 1 else 0.0
        s = max(s, 0.55)
        rings.append((c + a[1] * h * t, a[0], a[2], w * s * (1 + puff * (1 - t * t)), d * s * (1 + puff * (1 - t * t)), n))
    return loft(name, rings, k)


# --------------------------------------------------------------- Modifiers
def only(o):
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def bake_down(o):
    """Applies every modifier."""
    deps = bpy.context.evaluated_depsgraph_get()
    m = bpy.data.meshes.new_from_object(o.evaluated_get(deps), preserve_all_data_layers=True, depsgraph=deps)
    o.modifiers.clear()
    old = o.data
    o.data = m
    bpy.data.meshes.remove(old)
    return o


def join(objs, name):
    only(objs[0])
    for o in objs:
        o.select_set(True)
    bpy.ops.object.join()
    objs[0].name = name
    return objs[0]


def weld(objs, name, voxel, smooth=4, amount=0.5):
    """Melts closed shapes into one skin."""
    o = join(objs, name) if len(objs) > 1 else objs[0]
    o.name = name
    r = o.modifiers.new('r', 'REMESH')
    r.mode, r.voxel_size, r.use_smooth_shade = 'VOXEL', voxel, True
    if smooth:
        s = o.modifiers.new('s', 'SMOOTH')
        s.factor, s.iterations = amount, smooth
    return bake_down(o)


def points(o):
    v = np.empty(len(o.data.vertices) * 3)
    o.data.vertices.foreach_get('co', v)
    return from_blender(v)


def place(o, p):
    o.data.vertices.foreach_set('co', to_blender(p).ravel())
    o.data.update()
    return o


def normals(o):
    v = np.empty(len(o.data.vertices) * 3)
    o.data.vertices.foreach_get('normal', v)
    return from_blender(v)


def push(o, amount):
    """Moves every point along its normal by `amount` (a number or an array)."""
    return place(o, points(o) + normals(o) * np.reshape(amount, (-1, 1)))


def copy(o, name):
    c = o.copy()
    c.data = o.data.copy()
    c.name = name
    bpy.context.collection.objects.link(c)
    return c


def mirror(o, name):
    c = copy(o, name)
    p = points(c)
    p[:, 0] *= -1
    place(c, p)
    c.data.flip_normals()
    return c


def tree(o):
    m = o.data
    return BVHTree.FromPolygons([v.co for v in m.vertices], [p.vertices for p in m.polygons])


def on(t, p, lift=0.0):
    """The nearest place on a surface to each point, and the way it faces."""
    out, face = [], []
    for q in to_blender(p):
        c, n, _, _ = t.find_nearest(Vector(q))
        out.append(np.array(c) + np.array(n) * lift)
        face.append(np.array(n))
    return from_blender(out), from_blender(face)


# --------------------------------------------------------------- Strokes
def strokes(o, lines):
    """Works the surface like clay. Each line is a dict: `at` (points near the
    surface), `w` width, `h` height, `kind`: 'fold' (steep on one side),
    'ridge', 'seam' (a groove with puffed edges) or 'cut'; `taper`."""
    from scipy.spatial import cKDTree

    p, n = points(o), normals(o)
    t = tree(o)
    move = np.zeros(len(p))
    for q in lines:
        w, h, kind = q['w'], q['h'], q.get('kind', 'fold')
        at = np.asarray(q['at'], float)
        rows = max(8, int(np.linalg.norm(np.diff(at, axis=0), axis=1).sum() / (w * 0.4)))
        at, _ = on(t, curve(at, rows))
        d, i = cKDTree(at).query(p, distance_upper_bound=w * 4)
        near = np.isfinite(d)
        i, d = i[near], d[near] / w
        # Nothing on the far side of a thin part.
        _, face = on(t, at)
        ok = (n[near] * face[i]).sum(1) > 0.2
        u = i / (rows - 1)
        end = np.sin(np.clip(u, 0.0, 1) * np.pi) ** q.get('taper', 0.7) if q.get('taper', 0.7) else 1.0
        if kind == 'fold':
            along = unit(np.gradient(at, axis=0))[i]
            sign = np.sign(((p[near] - at[i]) * np.cross(face[i], along)).sum(1))
            x = d * sign
            f = np.where(x > 0, np.exp(-(x**2) * 2.6), np.exp(-(x**2) * 0.55)) - 0.55 * np.exp(-((x - 1.25) ** 2) * 2.2)
        elif kind == 'ridge':
            f = np.exp(-(d**2))
        elif kind == 'seam':
            f = -np.exp(-(d**2) * 3) + 0.4 * np.exp(-((d - 1.5) ** 2) * 1.4)
        else:
            f = -np.exp(-(d**2) * 2)
        move[near] += f * h * end * ok
    return push(o, move)


def soften(o, times=1, amount=0.4):
    s = o.modifiers.new('s', 'SMOOTH')
    s.factor, s.iterations = amount, times
    return bake_down(o)


# --------------------------------------------------------------- Ribbons
def ribbon(name, line, face, width, thick, k=9, n=3.0, rows=None):
    """A strap along `line` with its flat side towards `face`."""
    line = np.asarray(line, float)
    d = unit(np.gradient(line, axis=0))
    side = unit(np.cross(d, face))
    up = unit(np.cross(side, d))
    w = np.broadcast_to(width, len(line))
    rings = [(p, s, u, w_ / 2, thick / 2, n) for p, s, u, w_ in zip(line, side, up, w)]
    return loft(name, rings, 20)


# --------------------------------------------------------------- Preview
def look(path, objs=None, azim=(0,), size=(420, 640), centre=(0, 0.97, 0), dist=5.4, el=0.05, samples=12, lens=80):
    from PIL import Image

    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.samples, s.cycles.use_denoising = samples, True
    s.cycles.max_bounces = 2
    s.render.resolution_x, s.render.resolution_y = size
    s.view_settings.view_transform = 'Standard'
    if 'eye' not in bpy.data.objects:
        cam = bpy.data.objects.new('eye', bpy.data.cameras.new('eye'))
        s.collection.objects.link(cam)
        s.camera = cam
        w = bpy.data.worlds.new('w')
        w.use_nodes = True
        w.node_tree.nodes['Background'].inputs[0].default_value = (0.2, 0.19, 0.3, 1)
        w.node_tree.nodes['Background'].inputs[1].default_value = 0.9
        s.world = w
        for n, e, c in (('key', 75, (1, 0.95, 0.88)), ('rim', 170, (0.55, 0.25, 1)), ('rim2', 100, (0.6, 0.4, 1))):
            l = bpy.data.lights.new(n, 'AREA')
            l.energy, l.color, l.size = e, c, 1.6
            s.collection.objects.link(bpy.data.objects.new(n, l))
    cam = bpy.data.objects['eye']
    cam.data.lens = lens
    for o in s.objects:
        if o.type == 'MESH':
            o.hide_render = objs is not None and o not in objs
    if 'clay' not in bpy.data.materials:
        m = bpy.data.materials.new('clay')
        m.use_nodes = True
        m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.16, 0.15, 0.19, 1)
        m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.62
    for o in s.objects:
        if o.type == 'MESH' and not o.data.materials:
            o.data.materials.append(bpy.data.materials['clay'])
    shots = []
    c = np.asarray(centre, float)

    def aim(name, at):
        ob = bpy.data.objects[name]
        ob.location = to_blender(at)[0]
        ob.rotation_euler = (Vector(to_blender(c)[0]) - ob.location).to_track_quat('-Z', 'Y').to_euler()

    for a in azim:
        a, e = a if isinstance(a, tuple) else (a, el)

        def around(da, h, r):
            return c + np.array([np.sin(a + da) * r, h, np.cos(a + da) * r])

        cam.location = to_blender(c + dist * np.array([np.sin(a) * np.cos(e), np.sin(e), np.cos(a) * np.cos(e)]))[0]
        cam.rotation_euler = (Vector(to_blender(c)[0]) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        aim('key', around(0.6, 2.2, 3))
        aim('rim', around(-2.4, 1.2, 2.6))
        aim('rim2', around(2.5, 0.8, 2.6))
        s.render.filepath = SHOT
        bpy.ops.render.render(write_still=True)
        shots.append(Image.open(SHOT).convert('RGB'))
    sheet = Image.new('RGB', (size[0] * len(shots), size[1]))
    for i, im in enumerate(shots):
        sheet.paste(im, (i * size[0], 0))
    sheet.save(path, quality=92)
