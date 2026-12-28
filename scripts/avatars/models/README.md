# Characters as 3D models

Purple Ninja, Glitch and Capy Chill are real 3D figures. Each one is written
as code: the shape is sculpted from simple solids that melt into each other,
the surface is painted by rules (cloth, seams, fur, light), and the result is
saved as a GLB with a skeleton and four pictures (colour, roughness, bumps,
glow). The original artwork is the reference and is never enlarged into a
surface.

| File | What it is |
| --- | --- |
| `sculpt.py` | The tools: solids, folds, paint, unwrapping, saving |
| `shoe.py` | The trainers Glitch and Capy Chill wear |
| `ninja.py`, `glitch.py`, `capy.py` | One character each |
| `make.py` | Saves three sizes of each one |

    pip install numpy scipy pillow numba scikit-image xatlas fast-simplification
    cd scripts/avatars/models
    python make.py ninja glitch capy

Moves and effects are in `src/live/models/actor.ts`; `rig.ts` beside it plugs
the characters into the games. The other 32 are still moving drawings
(`src/live/puppets.ts`).

To add one: write its file here, add its number to `make.py` and to `MODELS`
in `rig.ts`, and give it a stance and moves in `CAST` in `actor.ts`.

## Viewer (development only, never part of the site)

With `npm run dev` running, open `/dev/characters/`. To make a copy that runs
on its own: `npx vite build -c dev/characters/vite.config.ts --outDir /tmp/viewer`.
