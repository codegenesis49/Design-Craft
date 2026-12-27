# Cache Dash

A 3D running game at `/#/cache-dash`, linked from the Games page and
every Challenges page. `?mode=race` or `?mode=endless` opens it on that game. The
player runs along a circuit board, collects coins, jumps, slides and changes
lane, then runs through the gate with the right answer. Original name, world and
artwork; everything is modelled in code.

- `src/runner/engine.ts`: the rules, with no drawing. Two games: a race against
  three computer racers (eight questions) and an endless run with three hearts.
- `src/runner/world.ts`: the 3D scene. One WebGL context, about 100 draw calls.
  It lowers its resolution by itself on slow computers.
- `src/runner/questions.ts`: turns ExamPrep questions into gates. Multiple
  choice is used as it is, with at most two wrong answers. Linking and sorting
  questions give one gate question per line. Questions that need a scenario or a
  picture, and long answers, are left out. New bank questions join by themselves
  once published.
- `src/runner/save.ts`: best runs and choices, on this device only.

Characters are the ITCraft Live ones (`buildCharacter`, `Picker`) and the choice
is shared with ITCraft Live. `buildCharacter` returns `limbs` so the game can
move a creature's arms and feet. Avatars run, jump and cheer by themselves
(`rig.pose`); a slide lays them on one side.

Reading never costs places: everyone jogs while a question is on screen, time is
set from the length of the wording, it can be switched off, and "Read aloud"
stops the clock. A wrong answer pauses the game and explains the right one.
"Reduce motion" on the device turns off camera shake and most sparks.

Game answers are practice only. They are not saved to ExamPrep progress or shown
to teachers. There is no database change.

Checks: `src/tests/cache-dash.test.ts` and `scripts/review/cache-dash.cjs`.
