"""Makes one character of the collection, step by step.

    python build.py ares model          the finely modelled figure -> work/fine.blend
    python build.py ares paint [size]   the light figure with its surfaces -> work/light.blend
    python build.py ares move OUT       bones and moves -> OUT/<name>.glb, OUT/<name>-school.glb, <name>.blend
"""
import importlib
import json
import os
import sys
from pathlib import Path

import bpy
import numpy as np

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))
import figure  # noqa: E402,F401  (finds the shared tools)

WHO = {'ares': 'ares', 'smiley': 'smiley', 'scout': 'scout'}
SHEETS = ('clothes', 'rest')
CLOTH = {'hoodie', 'cowl', 'hem', 'cuff', 'ankle', 'tee', 'cord', 'trousers', 'pocket', 'lid', 'shirt', 'jacket', 'armstraps', 'belt', 'harness', 'loops', 'thighband', 'buckle', 'holster', 'cape', 'skirt', 'cuirass', 'legs', 'pauldron', 'scarf', 'end', 'sleeve', 'pouch', 'strap', 'bag', 'pack'}


def work(who):
    p = Path(os.environ.get('COLLECTION_WORK', '/tmp/collection')) / who
    p.mkdir(parents=True, exist_ok=True)
    return p


def kinds(who):
    import surface

    return surface.KINDS.get(who, {})


def model(who):
    from surface import STUFF, flat_colours, kind, spec, stuff

    bpy.ops.wm.read_factory_settings(use_empty=True)
    mod = importlib.import_module(who)
    parts = mod.build()
    own = getattr(mod, 'OWN_STUFF', False)  # a finished model has its own materials
    for m in list(bpy.data.materials):
        if not own:
            bpy.data.materials.remove(m)
    made = {k: stuff(k) for k in STUFF}
    flat = flat_colours()
    keep = {o.name for o in parts}
    for o in list(bpy.data.objects):
        if o.name not in keep:
            bpy.data.objects.remove(o)
    for o in parts:
        if own and kind(o) != 'feature':
            print(o.name, len(o.data.polygons))
            continue
        o.data.materials.clear()
        o.data.materials.append(flat if kind(o) == 'feature' else made[spec(o, kinds(who))[0]])
        print(o.name, len(o.data.polygons))
    bpy.ops.wm.save_as_mainfile(filepath=str(work(who) / 'fine.blend'))


def paint(who, size=2048):
    from paint import unwrap
    from surface import bake, finish, kind, lighten, spec

    W = work(who)
    bpy.ops.wm.open_mainfile(filepath=str(W / 'fine.blend'))
    # Eyes open and shut, so they must not leave a shadow painted on the face.
    for o in bpy.data.objects:
        if kind(o) == 'feature':
            o.hide_render = True
    fine = [o for o in bpy.data.objects if o.type == 'MESH' and kind(o) != 'feature']
    for name in SHEETS:
        some = [o for o in fine if (kind(o) in CLOTH) == (name == 'clothes')]
        light = [lighten(o, spec(o, kinds(who))[1]) for o in some]
        print(name, sum(len(o.data.polygons) for o in light), 'triangles', flush=True)
        for o in light:
            o.data.shade_smooth()
        unwrap(light, size * 0.5)  # twice the usual gap, so colours do not run together far away
        for o in light:
            o.hide_render = True
        m, sheets = bake(list(zip(some, light)), name, size)
        finish(m, name, sheets, str(W))
    for o in fine:
        n = o.name
        l = bpy.data.objects['light.' + n]
        bpy.data.objects.remove(o)
        l.name = n
    for o in bpy.data.objects:
        o.hide_render = False
    bpy.ops.outliner.orphans_purge(do_recursive=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(W / 'light.blend'))


def character(who):
    """The module with the shape of a character, and the way it moves."""
    m = importlib.import_module(who)
    m.STYLE = importlib.import_module(who + '_moves').STYLE
    return m


def move(who, out):
    from act import Actor
    from kit import join, points
    from repertoire import animate
    from skeleton import Skeleton
    from surface import dress, kind

    W, name = work(who), WHO[who]
    Path(out).mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(W / 'light.blend'))
    me = character(who)
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    if hasattr(me, 'fitted'):
        me.fitted({o.name: o for o in meshes})
    # Things that hang were laid on the finished cloth, so their bones are too.
    for k, c in me.CHAINS.items():
        if c.get('laid'):
            p = points(bpy.data.objects[k])
            y = np.linspace(p[:, 1].max() - 0.004, p[:, 1].min(), len(c['line']))
            near = np.exp(-(((p[:, 1][None] - y[:, None]) / 0.010) ** 2)) + 1e-9
            c['line'] = near @ p / near.sum(1, keepdims=True)
    sk = Skeleton(me)
    rig = sk.armature('rig')
    for o in meshes:
        sk.weigh(o, rig)
    if hasattr(me, 'EYES'):  # eyes that burn
        e = bpy.data.materials['features'].node_tree.nodes['Principled BSDF']
        e.inputs['Emission Color'].default_value, e.inputs['Emission Strength'].default_value = (*me.EYES, 1), 1.0
    for k, (some, sheet, strength) in getattr(me, 'GLOW', {}).items():
        g = bpy.data.materials.new(k)
        dress(g, sheet, str(W), strength)
        for o in meshes:
            if kind(o) in some:
                o.data.materials.clear()
                o.data.materials.append(g)
    # One mesh for each material, so the games draw each character quickly.
    groups = {}
    for o in meshes:
        groups.setdefault(o.data.materials[0].name, []).append(o)
    for k, some in groups.items():
        bpy.ops.object.select_all(action='DESELECT')
        for o in some:
            o.select_set(True)
        bpy.context.view_layer.objects.active = some[0]
        bpy.ops.object.join()
        some[0].name = some[0].data.name = k
    facts = animate(Actor(me, sk), rig)
    rig.name = name
    tris = {}
    save = lambda path: bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', export_image_format='WEBP', export_image_quality=86, export_animations=True, export_animation_mode='ACTIONS', export_force_sampling=True, export_frame_step=1,
        export_optimize_animation_size=True, export_skins=True, export_def_bones=False, export_tangents=False, export_yup=True, export_extras=True, export_reset_pose_bones=True, export_vertex_color='MATERIAL',
    )
    parts = [bpy.data.objects[k] for k in groups]
    count = lambda: sum(len(p.vertices) - 2 for o in parts for p in o.data.polygons)
    tris['full'] = count()
    bpy.ops.file.pack_all()
    rig['facts'] = json.dumps(facts)
    bpy.ops.wm.save_as_mainfile(filepath=str(W / f'{name}.blend'), compress=True)
    save(f'{out}/{name}.glb')
    # The version for school computers: fewer triangles and smaller pictures.
    for o in parts:
        bpy.context.view_layer.objects.active = o
        d = o.modifiers.new('light', 'DECIMATE')
        d.ratio = 0.30 if o.name != 'features' else 0.35
        while o.modifiers[0].name != 'light':
            bpy.ops.object.modifier_move_up(modifier='light')
        bpy.ops.object.modifier_apply(modifier='light')
    for im in bpy.data.images:
        small = 512 if 'orm' in im.name else 1024
        if im.size[0] > small:
            im.scale(small, small)
    tris['school'] = count()
    save(f'{out}/{name}-school.glb')
    # And one for a whole class on one screen, where each is small.
    for o in parts:
        bpy.context.view_layer.objects.active = o
        d = o.modifiers.new('light', 'DECIMATE')
        d.ratio = 0.45 if o.name != 'features' else 0.8
        while o.modifiers[0].name != 'light':
            bpy.ops.object.modifier_move_up(modifier='light')
        bpy.ops.object.modifier_apply(modifier='light')
    for im in bpy.data.images:
        small = 256 if 'orm' in im.name else 512
        if im.size[0] > small:
            im.scale(small, small)
    tris['class'] = count()
    save(f'{out}/{name}-class.glb')
    (Path(out) / f'{name}.json').write_text(json.dumps({'name': name, 'triangles': tris, 'moves': facts}, indent=1))
    print(json.dumps({'triangles': tris, 'moves': facts}))


if __name__ == '__main__':
    who, what, *rest = sys.argv[1:]
    {'model': model, 'paint': lambda w, *a: paint(w, *map(int, a)), 'move': move}[what](who, *rest)
