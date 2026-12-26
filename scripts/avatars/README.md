# People for ITCraft Live

`public/people` holds 24 realistic people and their movements, made from the
[Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) library
(MIT licence, copied to `public/people/LICENSE.txt`). These scripts are only
needed to add or change people. Nothing here runs in the build.

1. Download `Export/*_facial.fbx` and the `color` and `normal` textures of each
   person to `src/<Name>/`, and the animations named in `moves.json` to `anim/`.
2. `node scripts/avatars/people.mjs src out Business_Female_01 <names>`
3. `python3 scripts/avatars/pictures.py src out <names>`
4. `node scripts/avatars/anims.mjs out anim/*.fbx`
5. `node scripts/avatars/pack-clips.mjs out scripts/avatars/moves.json public/people/moves.bin`
6. Copy `out/<Name>.bin` to `public/people/pNN/model.bin` and the pictures beside
   it. `face.webp` is a picture of the finished person, 240 pixels square.
7. List the person in `src/live/look.ts`. `light` comes from `out/<Name>/info.json`,
   changed from sRGB to linear. Only add to the end: games store the number.

- p01: Female_Child_01
- p02: Male_Child_02
- p03: Female_Party_02
- p04: Male_Child_01
- p05: Female_Child_02
- p06: Male_Adult_04
- p07: Female_Adult_12
- p08: Male_Adult_12
- p09: Business_Female_01
- p10: Male_Adult_17
- p11: Female_Adult_17
- p12: Male_Adult_10
- p13: Female_Adult_06
- p14: Male_Adult_18
- p15: Female_Adult_08
- p16: Male_Adult_06
- p17: Female_Adult_05
- p18: Male_Adult_15
- p19: Female_Adult_01
- p20: Male_Adult_16
- p21: Female_Adult_07
- p22: Male_Adult_20
- p23: Female_Adult_13
- p24: Male_Adult_01
