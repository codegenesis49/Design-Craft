"""Scout: Akpan's own model (`Scout-Woodland.blend`), made ready to move.

The model came as a standing figure with its hands in its pockets and no bones.
Nothing about its look is changed here. The sleeves are laid out along straight
arms, the parts that move together are joined, and it gets a pair of gloves,
because the hands in the pockets were only stubs.
"""
from pathlib import Path

import bpy
import numpy as np

from figure import ALONG, BACK, FORE, Figure, side
from kit import curve, from_blender, normals, points, step, to_blender, unit
from parts import both, hand

K = 0.26  # the model is 6.1 high
v = lambda *p: np.array(p, float) * K


class Chunky(Figure):
    @property
    def fingers(self):  # short and thick, like the rest of him
        return [('index', 0.088, 0.041, 0.066, 0.0178, 0.10), ('middle', 0.094, 0.014, 0.071, 0.0182, 0.02), ('ring', 0.092, -0.014, 0.067, 0.0178, -0.05), ('little', 0.082, -0.040, 0.056, 0.0166, -0.14)]


F = Chunky(
    'scout', hips=2.93 * K, spine=3.16 * K, chest=3.66 * K, neck=4.42 * K, head=4.76 * K, shoulder=v(0.70, 4.20, -0.01), arm=(0.212, 0.196), hand=1.28,
    hip=v(0.36, 2.78, 0), knee=v(0.60, 1.58, 0.02), ankle=v(0.82, 0.50, 0.0), ball=0.100,
)
SHOE = {'long': 0.92, 'wide': 1.30, 'sole': 0.052}

L, R = 'l', 'r'
form = lambda *n: [f'form.{i:03d}' if i else 'form' for i in n]
ball = lambda *n: [f'Sphere.{i:03d}' if i else 'Sphere' for i in n]
box = lambda *n: [f'Cube.{i:03d}' if i else 'Cube' for i in n]
# What moves as one. The mouth and nose under the mask are never seen.
PARTS = {
    'head': ['Astra | facial sculpt ', *ball(0, 4), *form(34, 4, 6, 13, 15)], 'hair': ball(*range(8, 21)),
    'mask': ['Full nose mask', *form(27, 28, 29, 30, 31, 32, 33)], 'cap': [*form(22, 23, 24, 25, 26), 'Patrol cap visor', *box(0)],
    'hoodie': form(35), 'cowl': ['Torus'], 'pack': box(1), 'bag': box(2, 3, 4, 5, 6), 'strap.l': form(50), 'strap.r': form(36),
    'sleeve.l': form(51, 52, 53), 'sleeve.r': form(37, 38, 39), 'trousers.l': form(54), 'trousers.r': form(40), 'pouch.l': box(10, 11, 12), 'pouch.r': box(7, 8, 9),
    'cord.l': form(55), 'cord.r': form(41),
    'sole.l': [*form(56, 57), *ball(24)], 'sole.r': [*form(42, 43), *ball(22)], 'upper.l': form(58, 59), 'upper.r': form(44, 45), 'laces.l': form(60, 61, 62, 63), 'laces.r': form(46, 47, 48, 49),
}
FEATURES = {
    'eye.l': [*form(9, 10, 11, 12), *ball(5, 6), *form(14, 16)], 'eye.r': [*form(0, 1, 2, 3), *ball(1, 2), *form(5, 7)], 'brow.l': form(17), 'brow.r': form(8), 'joy.l': form(16), 'joy.r': form(7),
}

# ------------------------------------------------------------------ Sleeves
OLD = v([0.52, 4.28, -0.02], [0.80, 4.20, 0], [1.02, 3.69, 0.03], [1.05, 3.50, 0.15], [0.83, 3.24, 0.32], [0.60, 3.06, 0.42])


def line(p, n=240):
    """A curve at even steps, and a frame carried along it without twisting."""
    q = curve(p, n * 4)
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
    t = np.linspace(0, d[-1], n)
    q = np.stack([np.interp(t, d, q[:, i]) for i in range(3)], 1)
    T = unit(np.gradient(q, axis=0))
    N = [unit(np.cross(T[0], [0, 0, 1]))]
    for a in T[1:]:
        N.append(unit(N[-1] - a * (N[-1] @ a)))
    N = np.array(N)
    return q, t, np.stack([T, N, np.cross(T, N)], 2)


def straighten(p):
    """From an arm in a pocket to an arm held out."""
    a, ta, A = line(OLD)
    j = F.WRIST + (F.WRIST - F.ELBOW) * 0.05
    b, tb, B = line(np.array([OLD[0], F.SHOULDER + [0.012, -0.004, 0], F.along(F.SHOULDER, F.ELBOW, 0.55), F.ELBOW, F.along(F.ELBOW, F.WRIST, 0.5), j]))
    i = np.linalg.norm(p[:, None] - a[None], axis=2).argmin(1)
    off = np.einsum('nij,ni->nj', A[i], p - a[i])
    # The same frame to begin with, so that the stripe stays on the outside.
    return b[i] + np.einsum('nij,nj->ni', B[i], off)


# ------------------------------------------------------------------- Making
def stuff(m):
    """The model's own material, set out for `surface.bake`."""
    t = m.node_tree
    N, link = t.nodes.new, t.links.new
    p = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
    out = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL')
    out.name = 'out'
    for n in [n for n in t.nodes if n.type == 'TEX_COORD']:  # the pattern stays on the cloth
        at = N('ShaderNodeAttribute')
        at.attribute_name = 'woven'
        for l in list(n.outputs['Object'].links):
            link(at.outputs['Vector'], l.to_socket)
    c, s, d = N('ShaderNodeEmission'), N('ShaderNodeEmission'), N('ShaderNodeBsdfDiffuse')
    c.name, s.name, d.name = 'colour', 'shine', 'solid'
    base = p.inputs['Base Color']
    if base.is_linked:
        link(base.links[0].from_socket, c.inputs['Color'])
    else:
        c.inputs['Color'].default_value = base.default_value
    # Half of the shine: nothing in the games mirrors the studio lights.
    s.inputs['Color'].default_value = (1, p.inputs['Roughness'].default_value, p.inputs['Metallic'].default_value * 0.5, 1)
    if p.inputs['Normal'].is_linked:
        link(p.inputs['Normal'].links[0].from_socket, d.inputs['Normal'])


def flat(m):
    p = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    return np.array(p.inputs['Base Color'].default_value[:3])


def build():
    path = str(Path(__file__).parent / 'Scout-Woodland.blend')
    with bpy.data.libraries.load(path) as (there, here):
        here.objects = [n for n in there.objects]
    for o in here.objects:
        bpy.context.collection.objects.link(o)
    bpy.context.view_layer.update()
    back = np.array(bpy.data.objects['Scout'].matrix_world.inverted())
    find = {o.name.strip(): o for o in here.objects}

    def take(name, smooth, feature=False):
        o = find[name.strip()]
        for m in o.modifiers:
            if m.type == 'SUBSURF':
                m.levels = 0 if feature else max(smooth, m.levels)
        e = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
        m = bpy.data.meshes.new_from_object(e)
        q = np.empty(len(m.vertices) * 3)
        m.vertices.foreach_get('co', q)
        q = q.reshape(-1, 3)
        m.attributes.new('woven', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', q.ravel().astype(np.float32))
        M = back @ np.array(o.matrix_world)
        p = from_blender(q @ M[:3, :3].T + M[:3, 3]) * K
        if name in PARTS['sleeve.l'] or name in PARTS['sleeve.r']:
            s = 1 if name in PARTS['sleeve.l'] else -1
            p = side(straighten(side(p, s)), s)
        m.vertices.foreach_set('co', to_blender(p).ravel())
        m.shade_smooth()
        if np.linalg.det(M[:3, :3]) < 0:
            m.flip_normals()
        n = bpy.data.objects.new('part', m)
        bpy.context.collection.objects.link(n)
        return n

    def joined(name, some):
        bpy.ops.object.select_all(action='DESELECT')
        for o in some:
            o.select_set(True)
        bpy.context.view_layer.objects.active = some[0]
        if len(some) > 1:
            bpy.ops.object.join()
        some[0].name = some[0].data.name = name
        return some[0]

    made = [joined(k, [take(n, 2) for n in names]) for k, names in PARTS.items()]
    for k, names in FEATURES.items():
        some = []
        for n in names:
            o = take(n, 0, True)
            tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
            d = o.modifiers.new('d', 'DECIMATE')
            d.ratio = min(1, (260 if 'form' in n else 40) / tris)
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.modifier_apply(modifier='d')
            c = flat(o.data.materials[0])
            a = o.data.color_attributes.new('tint', 'FLOAT_COLOR', 'POINT')
            a.data.foreach_set('color', np.tile(np.r_[c, 1], len(o.data.vertices)).astype(np.float32))
            o.data.materials.clear()
            some.append(o)
        o = joined('feature.' + k, some)
        if k.startswith('joy'):  # shut, and smiling
            p = points(o)
            m = p.mean(0)
            p = p + normals(o) * 0.0042  # a thicker line
            o.data.vertices.foreach_set('co', to_blender(m + (p - m) * [1.0, 0.9, 1.0] + np.array([0, -0.045, 0.035]) * K).ravel())
        made.append(o)
    g = hand(F, 0.0026, 12, skin='#0d0c18', creases=False)
    gloves = both([g])
    m = bpy.data.materials.new('glove')
    m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value, p.inputs['Roughness'].default_value = (*flat(bpy.data.materials['0d0c18']), 1), 0.6
    for o in gloves:
        o.data.materials.clear()
        o.data.materials.append(m)
    made += gloves
    for m in {m for o in made for m in o.data.materials if m}:
        stuff(m)
    return made


OWN_STUFF = True  # `build` brings its own materials

# ------------------------------------------------------------ Bones and swing
# height, half width, half depth, forward: the body with its two bags
BODY_SHAPE = [(y * K, w * K, d * K, f * K) for y, w, d, f in (
    (2.60, 0.62, 0.42, 0.0), (2.85, 0.68, 0.44, 0.0), (3.05, 0.72, 0.47, 0.0), (3.25, 0.72, 0.70, 0.0), (3.80, 0.70, 0.74, 0.0), (4.20, 0.64, 0.66, -0.06), (4.45, 0.52, 0.50, -0.05), (4.60, 0.40, 0.40, -0.05))]
CHAINS = {f'cord.{n}': {'on': 'hips', 'line': curve(v([s * 0.13, 3.05, 0.45], [s * 0.13, 2.53, 0.45]), 4), 'laid': True, 'stiff': 60, 'air': 1.0, 'thick': 0.008, 'most': 50} for s, n in ((1, L), (-1, R))}
FACE_AT = {'eye.l': v(0.23, 5.28, 0.45), 'eye.r': v(-0.18, 5.30, 0.47), 'joy.l': v(0.23, 5.26, 0.47), 'joy.r': v(-0.18, 5.28, 0.49), 'brow.l': v(0.25, 5.40, 0.46), 'brow.r': v(-0.19, 5.41, 0.48)}


def sleeve(sk, p, n):
    q = side(p, 1 if n == L else -1)
    out = sk.past(q, F.SHOULDER + [0.004, 0, 0], np.array([0.92, -0.38, 0]), 0.050)
    low = sk.past(q, F.ELBOW, F.WRIST - F.SHOULDER, 0.075) * out
    return {f'arm.{n}': out - low, f'forearm.{n}': low, f'collar.{n}': (1 - out) * 0.55, 'chest': (1 - out) * 0.45}


def body(sk, p, n):
    y = p[:, 1]
    g = F.CHEST[1] - F.SPINE[1]
    spine = step(y, F.SPINE[1] - g * 0.45, F.SPINE[1] + g * 0.35)
    chest = step(y, F.CHEST[1] - g * 0.5, F.CHEST[1] + g * 0.3)
    return {'hips': 1 - spine, 'spine': spine * (1 - chest), 'chest': chest}


WORN = {'hair': 'head', 'mask': 'head', 'cap': 'head', 'pack': 'chest', 'bag': 'chest', 'strap': 'chest', 'pouch': 'thigh.?', 'sleeve': sleeve, 'hoodie': body}
SLEEVE, THIGH = 0.078, 0.105
BULK = [('head', v(0, 5.3, 0.02), v(0.64, 0.75, 0.68))]
