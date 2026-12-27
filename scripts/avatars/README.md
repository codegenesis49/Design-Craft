# The avatars

The 35 avatars are pictures supplied by the owner of ITCraft Lab (the ITCraft KS4
pack, 560 px PNG files with clear backgrounds). These scripts turn each picture
into a figure that can move. The artwork is not redrawn: the site shows the
picture on a thin body that has depth, a skeleton and a painted back.

Files in `public/avatars`, for each number `NN`:

- `NN.webp` the front, `NNb.webp` the back
- `NN.bin` the mesh, its bones and how far each point follows each bone
- `NNf.webp` the light effects, for the seven that have them
- `NNp.webp` the picture as supplied, for the picker and without 3D

`src/live/puppets.ts` reads them and holds every movement.

## Adding an avatar

1. Put `ks4-NN-name.png` with the others. Keep the whole figure in the picture.
2. `python3 upscaler.py` once, then `python3 prep.py <png folder> <work>`.
3. Add the number to the END of `CAST` in `cast.py`: where the head, neck, hips,
   elbows and knees are, in dots of a 560 px picture. `face`, `chest` and `back`
   say what to paint over on the back; `hair`, `coat` and `wings` are chains that
   swing; `style` is for figures that do not walk (`slide`, `stand`, `hop`,
   `skate`).
4. `python3 build.py <work> public/avatars NN` and copy the 320 px picture to
   `NNp.webp`.
5. Add the name to the END of `AVATARS` in `src/live/look.ts`. Games store the
   number, so never reorder the list. There is room for 48 in all.

## Tools used on the pictures, not part of the site

- Real-ESRGAN (BSD 3-Clause) to sharpen: `upscaler.py` writes it as `up.onnx`
- Depth Anything V2 Small (Apache 2.0) for depth: `da2_s.onnx`
- U2-Net human segmentation (Apache 2.0) to part body and light: `human.onnx`

Python packages: numpy, scipy, pillow, onnx, onnxruntime.
