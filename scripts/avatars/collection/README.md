# The character collection

Ares, Smiley and Scout: real 3D characters, modelled, painted,
rigged and animated by these scripts in Blender. Nobody edits a model by hand,
so any of them can be made again, or changed, from the numbers in its file.

Scout is different: his shape and colours are the site owner's own model,
`Scout-Woodland.blend`. `scout.py` only frees his arms from his pockets, gives
him gloves and bones. To change his look, edit that file and build him again.

They build on `../ninja` (Purple Ninja): the same modelling tools (`kit.py`) and
the same recorded run. Nothing of the ninja's body or clothes is reused.

## Making one

Needs Python 3.13 with `bpy` (Blender 5.3 as a module), `numpy`, `scipy`, `pillow`.

```
python build.py ares model        # about 1 minute
python build.py ares paint        # about 10 minutes: bakes folds, stitching, fur
python build.py ares move OUT     # about 2 minutes: bones, moves, GLB files
node pack.mjs OUT/*.glb           # smaller files that look the same
```

`ares`, `smiley` or `scout`. Work files go to `/tmp/collection` (`COLLECTION_WORK`).
`OUT` gets `<name>.glb`, `<name>-school.glb` (about a third of the triangles and
smaller pictures, for Chromebooks and full lobbies) and `<name>.json` with the
length of each move and how fast the ground goes by in `Run` and `Sprint`.
`<name>-class.glb` is lighter still, for a whole class on one screen.

## Into the games

```
node game.mjs OUT ares 36 ../../../public/avatars
```

writes `36m.glb` (one on the screen), `36s.glb` (a class) and `36a.bin` (the
moves, shared by both). Add a 320 px picture `36p.webp`, a line at the END of
`AVATARS` in `src/live/look.ts` and one in `CLIPS` in `src/live/models/clips.ts`,
which decides when each move is used in the quiz and in Cache Dash.

## Files

| File | What it does |
| --- | --- |
| `figure.py` | Joints and proportions of one body |
| `parts.py` | Tools for faces, sleeves, trousers, trainers, hands, seams |
| `street.py` | Hoodies and trousers that fit any body |
| `ares.py`, `smiley.py` | Each character's shape, colours and loose parts |
| `scout.py`, `Scout-Woodland.blend` | A finished model made ready to move |
| `*_moves.py` | How that character stands, runs, celebrates and loses |
| `surface.py` | Bakes the fine model on to the light one |
| `skeleton.py` | Bones, and which points follow them |
| `act.py` | Poses to bone rotations, recorded running, everything that swings |
| `repertoire.py` | The twelve moves with the same names for everyone |
| `dances.py` | The eight dances of the quiz (`Dance0` to `Dance7`), and `Sit` |

## The twelve moves

`Idle`, `Run`, `Sprint` (loops), `Jump` (ends as the feet touch), `Land`,
`Slide`, `Left`, `Right`, `Stumble`, `Victory`, `Defeat`, `Select`. All are made
on the spot. The run is recorded human movement (see `../ninja/LICENSE.txt`),
fitted to each body; the rest are posed by hand in the files above.

The way a character moves never changes the game: collision boxes belong to the
Cache Dash engine and are the same for everyone.

## A special move

Scout's `Victory` is the leaf storm. Pupils can also pick it as his ninth move
(`SPECIAL_MOVES` in `look.ts`). The leaves are drawn by
`src/live/models/leaves.ts`, whose times (`STORM`) must match `scout_moves.py`.

## Adding a character

Copy the layout of `smiley.py`. It needs `F`, `SHOE`, `build()`, `BODY_SHAPE`,
`CHAINS`, `FACE_AT`, `SLEEVE`, `THIGH`, `BULK`, and a `<name>_moves.py` with
`STYLE`. Add it to `WHO` in `build.py`.

Something carried, such as the spear of Ares, is a bone of its own listed in
`EXTRA`. It shrinks to nothing in the running moves so the hands are free.
