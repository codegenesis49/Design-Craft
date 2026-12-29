# Purple Ninja

A character modelled from nothing in Blender, by code, with the artwork used
only to look at. Nothing here is made from the picture. It is for inspection:
the games do not load it.

| File | What it makes |
| --- | --- |
| `shape.py` | where the joints are, and the build of the figure |
| `clothes.py`, `gear.py`, `headgear.py` | jacket, trousers, gloves, boots, straps, head, hood, scarf |
| `kit.py` | the modelling tools they share |
| `paint.py` | materials, the lighter mesh and its textures |
| `rig.py` | bones and how the surface follows them |
| `motion.py`, `moves.py` | limbs that reach, the moves, the scarf's movement |

It needs Blender 5 as a Python module (`pip install bpy numpy scipy pillow`).

    python build.py model
    python build.py paint 2048      # about six minutes
    python build.py move ../../../dev/purple-ninja/purple-ninja.glb

The steps pass their work on in `/tmp/ninja` (`NINJA_WORK` changes it), where
`ninja.blend` can be opened in Blender.

To look at the result, run `npm run dev` and open `/dev/purple-ninja/`.
