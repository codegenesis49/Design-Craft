# Heroes for ITCraft Live

`public/heroes` holds 14 original fighters and superheroes and their movements.
These scripts are only needed to add or change them. Nothing here runs in the
build. The sources and their licences are in `public/heroes/LICENSE.txt`.

Needs Python 3 with numpy, Node, and `npm i meshoptimizer` in a folder of its own.

1. Clone `makehumancommunity/makehuman` (only its `data` folder is used).
2. `python3 cast.py <makehuman data> <out folder> 1 2 3 …` builds the heroes.
   Each design is one function in `cast.py` or `cast1.py`; `hero.py` has the
   tools for armour, boots, hair and so on.
3. `node slim.mjs <folder of meshoptimizer> <out folder>/h*.bin` makes them
   lighter and adds the small version used for a class of thirty.
4. Moves: `python3 retarget.py skeleton.bin <clips> <file>.bvh …` puts Carnegie
   Mellon recordings on the skeleton (`una-dinosauria/cmu-mocap` has the BVH
   files), and `node anims.mjs <clips> <file>.fbx …` does the same for Rocketbox.
5. `python3 pack_moves.py skeleton.bin <clips> moves.json public/heroes/moves.bin`
6. `hNN.webp` is a portrait of the finished hero, 320 pixels square.
7. List the hero in `src/live/look.ts`. Only add to the end: games store the number.

Rules for new designs: original characters only, no weapons, nothing gory, and
suits without fine anatomy (`hero.py` smooths it away).
