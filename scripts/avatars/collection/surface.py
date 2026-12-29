"""Surfaces: the finely modelled parts are baked on to light ones, which is what
the games draw. Every point already has its colour (`tint`); this adds what the
stuff is like: how rough, its weave or grain, wear on the edges, soft shadow."""
import time

import bpy
import numpy as np

from kit import bake_down, copy

# kind of part: (stuff, triangles in the light figure)
PARTS = {
    'head': ('skin', 5200), 'hand': ('skin', 2300), 'cap': ('hair', 2600), 'hair': ('hair', 7000), 'braid': ('hair', 1000), 'fur': ('fur', 4200), 'claws': ('shell', 260),
    'band': ('shell', 420), 'pad': ('rubber', 220), 'cushion': ('rubber', 420), 'shell': ('shell', 620),
    'hoodie': ('fleece', 6400), 'cowl': ('fleece', 1900), 'hem': ('knit', 700), 'cuff': ('knit', 420), 'ankle': ('knit', 420), 'tee': ('knit', 300), 'cord': ('knit', 200),
    'trousers': ('cotton', 6400), 'pocket': ('cotton', 520), 'lid': ('cotton', 420), 'shirt': ('knit', 5200), 'jacket': ('nylon', 7600),
    'armstraps': ('strap', 220), 'belt': ('strap', 420), 'harness': ('strap', 620), 'loops': ('strap', 320), 'thighband': ('strap', 380), 'buckle': ('metal', 260), 'holster': ('shell', 700),
    'guard': ('ice', 1300), 'ice': ('ice', 591),
    'sole': ('rubber', 1300), 'tread': ('rubber', 700), 'upper': ('leather', 2100), 'tongue': ('cotton', 260), 'laces': ('knit', 900),
    'orange': ('peel', 700), 'stalk': ('strap', 60), 'leaf': ('leather', 300),
}
ARES = {
    'head': ('bronze', 900), 'helmet': ('bronze', 7600), 'rail': ('bronze', 700), 'plume': ('plume', 5200), 'flesh': ('hide', 3600), 'legs': ('hide', 3400), 'cuirass': ('bronze', 5600),
    'pauldron': ('bronze', 2400), 'bracer': ('bronze', 1400), 'greave': ('bronze', 1900), 'hand': ('hide', 2300), 'boot': ('leather', 1600), 'sole': ('rubber', 700), 'belt': ('leather', 700),
    'buckle': ('bronze', 500), 'skirt': ('leather', 5400), 'cape': ('wool', 7000), 'cowl': ('wool', 3000), 'shaft': ('leather', 600), 'socket': ('bronze', 800), 'blade': ('shell', 320),
}
SMILEY = {'ball': ('shell', 5200), 'hand': ('rubber', 2300), 'roll': ('rubber', 500)}
SCOUT = {
    'head': ('skin', 3600), 'hair': ('hair', 2600), 'mask': ('cotton', 2200), 'cap': ('cotton', 3600), 'hoodie': ('fleece', 2400), 'cowl': ('fleece', 900), 'pack': ('nylon', 500), 'bag': ('nylon', 900), 'strap': ('strap', 360),
    'sleeve': ('fleece', 3000), 'trousers': ('cotton', 3400), 'pouch': ('cotton', 600), 'cord': ('knit', 160), 'sole': ('rubber', 1100), 'upper': ('leather', 1100), 'laces': ('knit', 420), 'hand': ('rubber', 2300),
}
KINDS = {'ares': ARES, 'smiley': SMILEY, 'scout': SCOUT}
# roughness, metal, worn edges, how mottled, bumps: (kind, size, strength)
STUFF = {
    'skin': (0.56, 0.0, 0.02, 0.03, None), 'hair': (0.46, 0.0, 0.16, 0.08, ('strands', 520, 0.12)), 'fur': (0.86, 0.0, 0.10, 0.10, ('strands', 420, 0.35)),
    'fleece': (0.90, 0.0, 0.10, 0.05, ('fleece', 900, 0.10)), 'knit': (0.88, 0.0, 0.10, 0.05, ('fleece', 1100, 0.10)), 'cotton': (0.84, 0.0, 0.10, 0.05, ('twill', 900, 0.10)),
    'nylon': (0.58, 0.0, 0.18, 0.05, ('fleece', 700, 0.05)), 'strap': (0.62, 0.0, 0.25, 0.05, ('twill', 1100, 0.18)), 'shell': (0.34, 0.0, 0.10, 0.02, None), 'metal': (0.28, 0.9, 0.2, 0.05, None),
    'rubber': (0.70, 0.0, 0.10, 0.04, None), 'leather': (0.48, 0.0, 0.14, 0.04, ('grain', 260, 0.05)), 'ice': (0.22, 0.0, 0.50, 0.10, None), 'peel': (0.42, 0.0, 0.06, 0.05, None),
    'bronze': (0.40, 0.30, 0.34, 0.12, ('grain', 60, 0.05)), 'hide': (0.58, 0.0, 0.10, 0.08, ('grain', 200, 0.06)), 'wool': (0.84, 0.0, 0.14, 0.08, ('twill', 700, 0.14)), 'plume': (0.60, 0.0, 0.16, 0.10, ('strands', 420, 0.20)),
}


def kind(o):
    return o.name.split('.')[0]


def spec(o, more):
    k = kind(o)
    return more.get(k) or PARTS[k]


def stuff(name):
    """Two set-ups in one material: `colour` and `shine` (rough, metal). The
    `solid` one carries the bumps for the relief."""
    rough, metal, worn, mottle, bumps = STUFF[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    N, L = t.nodes.new, t.links.new
    out = N('ShaderNodeOutputMaterial')
    out.name = 'out'
    at = N('ShaderNodeTexCoord')

    def noise(scale, detail, stretch=None):
        n = N('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value, n.inputs['Detail'].default_value = scale, detail
        src = at.outputs['Object']
        if stretch:
            k = N('ShaderNodeMapping')
            k.inputs['Scale'].default_value = stretch
            L(src, k.inputs['Vector'])
            src = k.outputs[0]
        L(src, n.inputs['Vector'])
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
    pit = ramp(g.outputs['Pointiness'], 0.44, 0.497, 0.70 if name == 'skin' else 0.55, 1.0)
    light = maths('MULTIPLY', ramp(noise(6.0, 3), 0.3, 0.7, 1 - mottle, 1 + mottle), pit)
    light = maths('ADD', light, maths('MULTIPLY', edge, worn))
    if name in ('hair', 'fur'):
        light = maths('MULTIPLY', light, ramp(noise(330.0, 2, (1, 1, 0.10)), 0.3, 0.7, 0.86, 1.14))
    paint = N('ShaderNodeEmission')
    paint.name = 'colour'
    tint = N('ShaderNodeAttribute')
    tint.attribute_name = 'tint'
    mix = N('ShaderNodeVectorMath')
    mix.operation = 'SCALE'
    L(tint.outputs['Color'], mix.inputs[0])
    L(light, mix.inputs['Scale'])
    L(mix.outputs[0], paint.inputs['Color'])
    shine = N('ShaderNodeEmission')
    shine.name = 'shine'
    c = N('ShaderNodeCombineColor')
    L(maths('SUBTRACT', maths('MULTIPLY', ramp(noise(9.0, 4), 0.3, 0.7, 0.93, 1.07), rough), maths('MULTIPLY', edge, 0.10)), c.inputs['Green'])
    c.inputs['Blue'].default_value = metal
    c.inputs['Red'].default_value = 1
    L(c.outputs[0], shine.inputs['Color'])
    solid = N('ShaderNodeBsdfDiffuse')
    solid.name = 'solid'
    if bumps:
        what, scale, strength = bumps
        h = noise(scale, 2, {'strands': (1, 1, 0.10), 'twill': (1, 1, 0.35)}.get(what))
        b = N('ShaderNodeBump')
        b.inputs['Strength'].default_value, b.inputs['Distance'].default_value = strength, 0.0016
        L(h, b.inputs['Height'])
        L(b.outputs[0], solid.inputs['Normal'])
    L(solid.outputs[0], out.inputs['Surface'])
    return m


def wear(objs, which):
    for m in {m for o in objs for m in o.data.materials}:
        t = m.node_tree
        t.links.new(t.nodes[which].outputs[0], t.nodes['out'].inputs['Surface'])


def lighten(o, budget):
    """The same shape in fewer triangles."""
    c = copy(o, 'light.' + o.name)
    now = sum(len(p.vertices) - 2 for p in c.data.polygons)
    if budget < now:
        d = c.modifiers.new('d', 'DECIMATE')
        d.ratio = budget / now
        bake_down(c)
    c.data.materials.clear()
    a = c.data.color_attributes.get('tint')
    if a:
        c.data.color_attributes.remove(a)
    return c


def bake(pairs, name, size):
    """Bakes every fine part on to its light partner, all on one sheet."""
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.use_denoising = False
    s.render.bake.margin = 6
    s.render.bake.use_selected_to_active = True
    s.render.bake.cage_extrusion = 0.008
    s.render.bake.max_ray_distance = 0.020
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    node = m.node_tree.nodes.new('ShaderNodeTexImage')
    m.node_tree.nodes.active = node
    fine, light = zip(*pairs)
    for o in light:
        o.data.materials.clear()
        o.data.materials.append(m)
    sheets = {}
    for what, kind_, samples in (('relief', 'NORMAL', 4), ('colour', 'EMIT', 4), ('shine', 'EMIT', 1), ('shadow', 'AO', 20)):
        t0 = time.time()
        im = bpy.data.images.new(f'{name}-{what}', size, size, alpha=False, float_buffer=False)
        im.colorspace_settings.name = 'sRGB' if what == 'colour' else 'Non-Color'
        node.image = im
        s.cycles.samples = samples
        wear(fine, what if kind_ == 'EMIT' else 'solid')
        shown = [o for o in bpy.data.objects if o.type == 'MESH' and not o.hide_render]
        for i, (a, b) in enumerate(pairs):
            for o in shown:  # only the shadows need the other parts
                o.hide_render = kind_ != 'AO' and o is not a
            bpy.ops.object.select_all(action='DESELECT')
            a.select_set(True)
            b.select_set(True)
            bpy.context.view_layer.objects.active = b
            b.hide_render = False
            s.render.bake.use_clear = i == 0
            bpy.ops.object.bake(type=kind_)
            b.hide_render = True
        for o in shown:
            o.hide_render = False
        px = np.empty(size * size * 4, np.float32)
        im.pixels.foreach_get(px)
        sheets[what] = px.reshape(size, size, 4)[..., :3].copy()
        print('  baked', name, what, round(time.time() - t0, 1), flush=True)
    return m, sheets


def finish(m, name, sheets, out):
    """Saves the sheets and puts them on the light figure."""
    from PIL import Image

    ao = np.clip(sheets['shadow'][..., :1], 0, 1)
    c = np.clip(sheets['colour'], 0, 1)
    # Shadows are painted in a richer version of the colour, not in grey.
    c = c ** (1 + 0.30 * (1 - ao)) * (0.52 + 0.48 * ao**0.8)
    orm = np.concatenate([ao, sheets['shine'][..., 1:3]], 2)
    for k, px in (('colour', c), ('orm', orm), ('relief', sheets['relief'])):
        Image.fromarray((np.clip(px[::-1], 0, 1) * 255 + 0.5).astype(np.uint8)).save(f'{out}/{name}-{k}.png')
    dress(m, name, out)
    return m


def dress(m, name, out, glow=0.0):
    """An ordinary material from saved sheets. `glow` makes it shine."""
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    N, L = t.nodes.new, t.links.new
    b, o = N('ShaderNodeBsdfPrincipled'), N('ShaderNodeOutputMaterial')
    L(b.outputs[0], o.inputs[0])
    made = {}
    for k in ('colour', 'orm', 'relief'):
        i = N('ShaderNodeTexImage')
        i.image = bpy.data.images.load(f'{out}/{name}-{k}.png', check_existing=True)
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
    if glow:
        L(made['colour'].outputs[0], b.inputs['Emission Color'])
        b.inputs['Emission Strength'].default_value = glow
    return m


def flat_colours(name='features'):
    """Eyes, brows and mouths: clean colours straight from their points."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    b = t.nodes['Principled BSDF']
    a = t.nodes.new('ShaderNodeVertexColor')
    a.layer_name = 'tint'
    t.links.new(a.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.30
    return m
