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
| Challenges | `src/labs/logic/challenges.ts` | 40 challenges, marking over every input combination, diagnostic table, contextual feedback, hint ladder. Registered as `logic.c01`…`logic.c40`. |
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

## Not done yet

- Leaderboard is local and alias-only; a class leaderboard needs a table and teacher controls (no migration written).
- Progress, mastery and projects stay on the device; cloud sync waits for the pupil sign-in decision.
- Explanation questions are keyword-marked as provisional; teacher confirmation is not wired into Teaching Studio.
- Sound is optional and muted by default.
