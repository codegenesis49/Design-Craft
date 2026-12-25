# LogicCraft

Boolean logic and automation studio for KS3 and OCR J277 2.4. Routes live under
`/systemscraft/logic/*` (see `src/labs/logic/LogicCraft.tsx`).

## Layers

| Layer | Files | Notes |
| --- | --- | --- |
| Device catalogue | `src/labs/core/devices.ts` | Sensors (meaning of 1 and 0, optional numeric threshold) and actuators. Shared with SystemsCraft / IoTCraft. |
| Circuit model | `src/labs/logic/model.ts` | Components built from the catalogue + 7 gates. Settles with the shared `settle()` engine. |
| Expressions | `src/labs/logic/expr.ts` | Safe recursive-descent parser (words or symbols, no `eval`), spans for highlighting, truth tables, equivalence, expression ⇄ circuit. |
| Analysis | `src/labs/logic/analyse.ts` | Connection rules, feedback-loop prevention, validation, propagation levels, gate-column truth tables. |
| Routing | `src/labs/logic/routing.ts` | Right-angle wires attached to ports, rotation, lanes. |
| Environments | `src/labs/logic/environments.ts` | 9 environments; streetlight, supermarket and greenhouse are pure timed worlds (cat walks through the beam, door safety edge, plant health). |
| Challenges | `src/labs/logic/challenges.ts` | 58 challenges, marking over every input combination, diagnostic table, contextual feedback, hint ladder. Registered as `logic.c01`…`logic.c58`. |
| Progress | `mastery.ts`, `projects.ts` | XP, stars, streaks, statuses, topic mastery (3 correct, 2 contexts, 4 of last 5); projects in local storage. |
| Questions | `questions.ts` | 18 exam-style questions with full metadata and marking. |
| UI | `src/labs/logic/ui/*` | Studio (toolbar, library, canvas, scene, sidebar), labs, arcade, teacher demonstration. |

Animation never changes the logic: `propagation.ts` blends two settled
snapshots by gate level, so the display can be stepped, slowed or paused.

## Tests

- Unit: `src/tests/logiccraft-*.test.ts(x)` (engine, challenges, extras, UI).
- Essential acceptance test in Chrome: `scripts/review/logiccraft-acceptance.cjs`
  (dev server on :4260).
- Server marker (PGlite): `scripts/review/test-labs.mjs` checks NAND/NOR/XNOR.

- Story scenes in Chrome: `scripts/review/logiccraft-stories.cjs` builds, plays and checks challenges 51-58 (dev server on :4260).

## Story scenes (challenges 51-58)

Traffic light with a duck family, traffic light timer, zebra crossing, train barrier, castle rescue and the corridor at night (challenge 2). Models are in `worlds/storyModels.ts`, drawings in `worlds/storyScenes.tsx`; the shared contract is `worlds/kit.ts` and the shared frame and sky `worlds/stage.tsx`. All characters are original (the dogs Bella, Max and Biscuit). A signal takes about a second to travel through a circuit, so these worlds report a wrong output only after `GRACE` seconds. In the timer scene, lamps the pupil has not built are run by the controller, so the Circuit Editor can be used to build all three.

## Not done yet

- Leaderboard is local and alias-only; a class leaderboard needs a table and teacher controls (no migration written).
- Progress, mastery and projects stay on the device; cloud sync waits for the pupil sign-in decision.
- Explanation questions are keyword-marked as provisional; teacher confirmation is not wired into Teaching Studio.
- Sound is optional and muted by default.

## Challenges from the database

Migration `supabase/migrations/20261222100000_logiccraft_challenges.sql` (not applied yet) adds a private `logicbank` schema with `challenges` and `revisions`, and two functions:

- `public.logiccraft_challenges(known)`: anyone; published and hidden rows only.
- `public.logiccraft_admin(action, payload)`: content administrators only (`app_metadata.itcraft_admin`); actions `list`, `save` (with the version the editor opened), `status` (`draft`, `published`, `hidden`, `archived`) and `history`. Nothing is deleted.

The 58 built-in challenges stay in `src/labs/logic/challenges.ts`. `src/labs/logic/remote.ts` loads the rows when LogicCraft opens and merges them: a new number adds a challenge (at the end of its level, or after the number in `after`), a built-in number replaces that challenge, and `hidden` removes it. Rows that name an unknown scene, input or output, or an expression the app cannot read, are skipped. Before the migration is applied, or when the database cannot be reached, pupils get the built-in list.

Administrators edit challenges in Content management → LogicCraft (`src/content-admin/LogicChallenges.tsx`): scene, inputs, output, expected behaviour written with the letters pupils see, hints, an optional exit question, a live truth table, Preview in LogicCraft (this browser tab only), Publish, Hide, Archive and History. A challenge can use any of the existing animated scenes; a new kind of scene needs code in `src/labs/logic/worlds/`.

Tests: `src/tests/logiccraft-remote.test.ts`, and on PGlite `node scripts/review/test-logiccraft-challenges.mjs`.
