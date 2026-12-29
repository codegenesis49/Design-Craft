"""Surfaces. The finely modelled figure is baked onto a lighter one, which is
what the games draw: colour, relief, shine and soft shadow."""
import time

import bpy
import numpy as np

from kit import bake_down, copy, only

# Triangles in the light figure, and which sheet each part is on.
BUDGET = {
    'jacket': 9000, 'trousers': 8000, 'hood': 7600, 'pocket': 900, 'lid': 700, 'scarf': 5600, 'knot': 900, 'tail': 2600,
    'glove': 3600, 'guard': 900, 'bracer': 1000, 'plate': 600, 'armstraps': 800, 'sole': 1500, 'boot': 1900, 'toecap': 600,
    'bootstraps': 1100, 'belt': 1500, 'buckle': 500, 'pouches': 1500, 'harness': 1900, 'backplate': 600, 'head': 3200,
}
CLOTH = ('jacket', 'trousers', 'hood', 'pocket', 'lid')

# colour (as seen), roughness, metal, worn edges, how mottled
STUFF = {
    'cloth': ('#474054', 0.84, 0.0, 0.30, 0.16),
    'hood': ('#433b52', 0.82, 0.0, 0.32, 0.16),
    'leather': ('#2f293a', 0.46, 0.0, 0.55, 0.20),
    'strap': ('#393248', 0.55, 0.0, 0.50, 0.16),
    'plate': ('#4a4258', 0.40, 0.25, 0.60, 0.14),
    'rubber': ('#26222b', 0.72, 0.0, 0.40, 0.18),
    'metal': ('#8d86a3', 0.30, 0.95, 0.40, 0.12),
    'silk': ('#7d34f2', 0.60, 0.0, 0.42, 0.12),
    'mask': ('#1b1722', 0.88, 0.0, 0.25, 0.14),
}
MADE_OF = {
    'jacket': 'cloth', 'trousers': 'cloth', 'pocket': 'cloth', 'lid': 'cloth', 'hood': 'hood', 'glove': 'leather', 'bracer': 'leather',
    'boot': 'leather', 'guard': 'plate', 'plate': 'plate', 'toecap': 'plate', 'backplate': 'plate', 'armstraps': 'strap',
    'bootstraps': 'strap', 'belt': 'strap', 'harness': 'strap', 'pouches': 'leather', 'sole': 'rubber', 'buckle': 'metal',
    'scarf': 'silk', 'knot': 'silk', 'tail': 'silk', 'head': 'mask',
}


def kind(o):
    return o.name.split('.')[0]


def linear(h):
    c = np.array([int(h[i : i + 2], 16) for i in (1, 3, 5)]) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def stuff(name):
    """Two node set-ups in one material: `colour` and `shine` (rough, metal)."""
    colour, rough, metal, worn, mottle = STUFF[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    N, L = t.nodes.new, t.links.new
    out = N('ShaderNodeOutputMaterial')
    at = N('ShaderNodeTexCoord')

    def noise(scale, detail):
        n = N('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value, n.inputs['Detail'].default_value = scale, detail
        L(at.outputs['Object'], n.inputs['Vector'])
        return n.outputs['Fac']

    def ramp(x, a, b, c, d):
        r = N('ShaderNodeMapRange')
        for i, v in zip(('From Min', 'From Max', 'To Min', 'To Max'), (a, b, c, d)):
            r.inputs[i].default_value = v
        L(x, r.inputs['Value'])
        return r.outputs['Result']

    def maths(op, a, b):
        k = N('ShaderNodeMath')
        k.operation = op
        for i, v in enumerate((a, b)):
            if isinstance(v, (int, float)):
                k.inputs[i].default_value = v
            else:
                L(v, k.inputs[i])
        return k.outputs[0]

    g = N('ShaderNodeNewGeometry')
    edge = ramp(g.outputs['Pointiness'], 0.505, 0.56, 0.0, 1.0)
    pit = ramp(g.outputs['Pointiness'], 0.44, 0.497, 0.45, 1.0)
    broad = ramp(noise(5.0, 3), 0.3, 0.7, 1 - mottle, 1 + mottle)
    fine = ramp(noise(140.0, 2), 0.3, 0.7, 0.93, 1.07)
    light = maths('MULTIPLY', maths('MULTIPLY', broad, fine), pit)
    light = maths('ADD', light, maths('MULTIPLY', edge, worn * 1.5))
    paint = N('ShaderNodeEmission')
    paint.name = 'colour'
    mix = N('ShaderNodeVectorMath')
    mix.operation = 'SCALE'
    mix.inputs[0].default_value = linear(colour)
    L(light, mix.inputs['Scale'])
    L(mix.outputs[0], paint.inputs['Color'])
    shine = N('ShaderNodeEmission')
    shine.name = 'shine'
    c = N('ShaderNodeCombineColor')
    r = maths('SUBTRACT', maths('MULTIPLY', ramp(noise(9.0, 4), 0.3, 0.7, 0.92, 1.08), rough), maths('MULTIPLY', edge, 0.14))
    L(r, c.inputs['Green'])
    c.inputs['Blue'].default_value = metal
    c.inputs['Red'].default_value = 1
    L(c.outputs[0], shine.inputs['Color'])
    solid = N('ShaderNodeBsdfDiffuse')
    solid.name = 'solid'
    L(solid.outputs[0], out.inputs['Surface'])
    out.name = 'out'
    return m


def wear(objs, which):
    for m in {o.data.materials[0] for o in objs}:
        t = m.node_tree
        t.links.new(t.nodes[which].outputs[0], t.nodes['out'].inputs['Surface'])


def lighten(o):
    """The same shape in fewer triangles."""
    c = copy(o, 'light.' + o.name)
    now = len(c.data.loop_triangles) or sum(len(p.vertices) - 2 for p in c.data.polygons)
    d = c.modifiers.new('d', 'DECIMATE')
    d.ratio = min(1, BUDGET[kind(o)] / now)
    bake_down(c)
    c.data.materials.clear()
    return c


def unwrap(objs, size):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
        while o.data.uv_layers:
            o.data.uv_layers.remove(o.data.uv_layers[0])
        o.data.uv_layers.new(name='uv')
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.0, area_weight=0.6)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(margin_method='FRACTION', margin=3.5 / size, rotate=True, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')


def bake(pairs, name, size):
    """Bakes every fine part onto its light partner, all on one sheet."""
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.use_denoising = False
    s.render.bake.margin = 6
    s.render.bake.use_selected_to_active = True
    s.render.bake.cage_extrusion = 0.010
    s.render.bake.max_ray_distance = 0.024
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    node = t.nodes.new('ShaderNodeTexImage')
    t.nodes.active = node
    fine, light = zip(*pairs)
    for o in light:
        o.data.materials.clear()
        o.data.materials.append(m)
    sheets = {}
    for what, kind_, samples in (('relief', 'NORMAL', 4), ('colour', 'EMIT', 4), ('shine', 'EMIT', 2), ('shadow', 'AO', 24)):
        t0 = time.time()
        im = bpy.data.images.new(f'{name}-{what}', size, size, alpha=False, float_buffer=False)
        im.colorspace_settings.name = 'sRGB' if what == 'colour' else 'Non-Color'
        node.image = im
        s.cycles.samples = samples
        if kind_ == 'EMIT':
            wear(fine, what)
        else:
            wear(fine, 'solid')
        for i, (a, b) in enumerate(pairs):
            bpy.ops.object.select_all(action='DESELECT')
            a.select_set(True)
            b.select_set(True)
            bpy.context.view_layer.objects.active = b
            b.hide_render = False
            s.render.bake.use_clear = i == 0
            bpy.ops.object.bake(type=kind_)
            b.hide_render = True
        px = np.empty(size * size * 4, np.float32)
        im.pixels.foreach_get(px)
        sheets[what] = px.reshape(size, size, 4)[..., :3].copy()
        print('  baked', name, what, round(time.time() - t0, 1), flush=True)
    return m, sheets


def finish(m, name, sheets, size, out):
    """Puts the sheets on the light figure as an ordinary material."""
    from PIL import Image

    ao = sheets['shadow'][..., :1]
    ao = np.clip(ao, 0, 1)
    # A little of the shadow is painted in, so it shows in any light.
    colour = sheets['colour'] * (0.42 + 0.58 * ao**0.8)
    orm = np.concatenate([ao, sheets['shine'][..., 1:2], sheets['shine'][..., 2:3]], 2)
    t = m.node_tree
    t.nodes.clear()
    N, L = t.nodes.new, t.links.new
    b, o = N('ShaderNodeBsdfPrincipled'), N('ShaderNodeOutputMaterial')
    L(b.outputs[0], o.inputs[0])
    made = {}
    for k, px in (('colour', colour), ('orm', orm), ('relief', sheets['relief'])):
        p = f'{out}/{name}-{k}.png'
        Image.fromarray((np.clip(px[::-1], 0, 1) * 255 + 0.5).astype(np.uint8)).save(p)
        i = N('ShaderNodeTexImage')
        i.image = bpy.data.images.load(p, check_existing=False)
        i.image.colorspace_settings.name = 'sRGB' if k == 'colour' else 'Non-Color'
        made[k] = i
    L(made['colour'].outputs[0], b.inputs['Base Color'])
    s = N('ShaderNodeSeparateColor')
    L(made['orm'].outputs[0], s.inputs[0])
    L(s.outputs[1], b.inputs['Roughness'])
    L(s.outputs[2], b.inputs['Metallic'])
    n = N('ShaderNodeNormalMap')
    L(made['relief'].outputs[0], n.inputs['Color'])
    L(n.outputs[0], b.inputs['Normal'])
    return m
