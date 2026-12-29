"""Models Purple Ninja, paints it, gives it bones and moves, and saves it.

    python build.py model            the finely modelled figure -> work/fine.blend
    python build.py paint [size]     the light figure with its surfaces -> work/light.blend
    python build.py move out.glb     bones, weights and moves -> out.glb and ninja.blend
"""
import os
import sys
from pathlib import Path

import bpy

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))
WORK = Path(os.environ.get('NINJA_WORK', '/tmp/ninja'))
WORK.mkdir(parents=True, exist_ok=True)


def model():
    import clothes
    import gear
    import headgear
    from kit import copy, join
    from paint import MADE_OF, STUFF, kind, stuff

    bpy.ops.wm.read_factory_settings(use_empty=True)
    j, t = clothes.jacket(), clothes.trousers()
    under = join([copy(j, 'a'), copy(t, 'b')], 'under')
    parts = [j, t]
    parts += gear.both(gear.glove() + gear.bracer() + gear.boot())
    parts += gear.belt(under) + gear.both(gear.cargo(t)) + gear.harness(j)
    head = headgear.head()
    parts += [head, *headgear.eyes(head), headgear.hood(), *headgear.scarf()]
    bpy.data.objects.remove(under)
    for m in list(bpy.data.materials):
        bpy.data.materials.remove(m)
    made = {k: stuff(k) for k in STUFF}
    glow = bpy.data.materials.new('eyes')
    for o in parts:
        o.data.materials.clear()
        o.data.materials.append(glow if kind(o) == 'eye' else made[MADE_OF[kind(o)]])
    bpy.ops.wm.save_as_mainfile(filepath=str(WORK / 'fine.blend'))


def paint(size=2048):
    from paint import BUDGET, CLOTH, bake, finish, kind, lighten, unwrap

    bpy.ops.wm.open_mainfile(filepath=str(WORK / 'fine.blend'))
    fine = [o for o in bpy.data.objects if kind(o) in BUDGET]
    for name, some in (('clothes', [o for o in fine if kind(o) in CLOTH]), ('gear', [o for o in fine if kind(o) not in CLOTH])):
        light = [lighten(o) for o in some]
        print(name, sum(len(o.data.polygons) for o in light), 'triangles', flush=True)
        unwrap(light, size)
        for o in light:
            o.hide_render = True
        m, sheets = bake(list(zip(some, light)), name, size)
        finish(m, name, sheets, size, str(WORK))
        for o in light:
            o['light'] = 1
    for o in fine:
        n = o.name
        l = bpy.data.objects['light.' + n]
        bpy.data.objects.remove(o)
        l.name = n
        l.hide_render = False
    bpy.ops.outliner.orphans_purge(do_recursive=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(WORK / 'light.blend'))


def move(out):
    from moves import animate
    from rig import armature, weigh

    bpy.ops.wm.open_mainfile(filepath=str(WORK / 'light.blend'))
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    a = armature()
    for o in meshes:
        weigh(o, a)
    e = bpy.data.materials['eyes']
    e.use_nodes = True
    b = e.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (0.02, 0.0, 0.05, 1)
    b.inputs['Emission Color'].default_value = (0.62, 0.30, 1.0, 1)
    b.inputs['Emission Strength'].default_value = 1.0
    animate(a)
    bpy.ops.wm.save_as_mainfile(filepath=str(WORK / 'ninja.blend'))
    bpy.ops.export_scene.gltf(
        filepath=out, export_format='GLB', export_image_format='WEBP', export_image_quality=88, export_animations=True,
        export_animation_mode='ACTIONS', export_force_sampling=True, export_frame_step=1, export_optimize_animation_size=True,
        export_skins=True, export_def_bones=False, export_tangents=False, export_yup=True, export_extras=False,
        export_reset_pose_bones=True,
    )


if __name__ == '__main__':
    what, *rest = sys.argv[1:]
    {'model': model, 'paint': lambda *a: paint(*map(int, a)), 'move': move}[what](*rest)
