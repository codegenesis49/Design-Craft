# ITCraft Lab: simulation labs architecture (phase 12 foundations)

This branch adds the shared foundations for the interactive Computing and IT
laboratory and six end-to-end demonstrations that prove them. Existing labs
(DesignCraft, SQLCraft, FormCraft, NetworkCraft, CyberCraft, Whiteboard,
ITCraft Live) are unchanged apart from two new tiles in the lab catalogue.

## Routes

| Route | What it is |
| --- | --- |
| `/systemscraft` | SystemsCraft computer systems lab (see `docs/systemscraft.md`) |
| `/systemscraft/logic` | LogicCraft hub, free-build editor (`/sandbox`) and 5 scenarios |
| `/systemscraft/embedded/thermostat` | Embedded Systems Lab: smart thermostat |
| `/codecraft` | CodeCraft home. `/learn/:slug` lessons, `/challenges`, `/challenge/:slug`, `/traffic/:slug`, `/python` editor |
| `/emerging/iot/greenhouse` | IoT Lab: connected greenhouse |
| `/studio` | Teaching Studio: classes, assignment builder, progress |
| `/assignment/:id` | Pupil view of an assignment |
| `/missions` | Smart City Engineer mission pathway (optional) |

All are lazily loaded from `src/labs/LabsApp.tsx`; the Python runtime is only
fetched when a CodeCraft page opens.

## Layers

```
src/labs/core/        shared, pure TypeScript (no DOM)
  curriculum.ts       qualifications, topics (ids = itcraft_live.topics), learning objectives
  activity.ts         activity registry, modes, feedback policies, mark results
  sim.ts              simulation engine: signal graphs + timed worlds, traces, logs
  store.ts            local artefacts and practice progress (workspace-scoped)
  CheckPanel.tsx      brief, requirements, criteria and feedback, shared by every lab
  Chart.tsx, playback.ts
src/labs/logic/       LogicCraft: component library, equivalence marking, editor, scenes
src/labs/code/        CodeCraft: Pyodide worker sandbox, lessons (lessons.ts), challenges, traffic activities
src/labs/embedded/    Embedded Systems Lab: thermostat world, controller, activity
src/labs/iot/         IoT Lab: greenhouse world, rule engine, activity
src/labs/studio/      Teaching Studio: model, storage adapters, builder, progress, pupil view
src/labs/Missions.tsx Smart City Engineer pathway
```

### Activity registry

An activity is written once (`register({...})`) with an id and **version**,
pupil-facing requirements, learning objectives, allowed tools, criteria with
marks, default mode and feedback policy, an `initial()` artefact and a pure
`mark(artefact)` function. The same definition is used:

* standalone in its lab,
* as a mission step,
* as an item in an assignment (the teacher chooses mode, feedback policy and lesson stage).

Modes: demonstration (may reveal answers), guided, independent, exam.
Feedback policies: full (with hints), criteria (no hints), score only, none
(held until released). `visibleFeedback()` applies the policy on the client;
the server applies the same policy in `labs.pupil_result()`.

Marking returns criteria with feedback written for pupils, a hint, and a
**misconception tag** (for example `and-or-confusion`, `no-hysteresis`,
`default-credentials`). Teacher reports group by these tags and recommend
practice activities (`NEXT_STEPS`).

### Simulation engine

* **Signal graphs** (`settle`): components with typed ports and wires,
  propagated until stable (oscillation detected). LogicCraft uses it; any
  wire carrying a 1 lights up because the colour comes from the settled value.
* **Timed worlds** (`run`): a `World` (room, greenhouse) stepped in fixed
  ticks under a `Controller` (thermostat settings, IoT rules). The run
  records a trace of frames plus an execution log of every actuator change.
  The UI replays the trace (play, pause, reset), and the marker reads the
  same trace, so the animation always shows what was computed.
* **Programs** (CodeCraft): the pupil's Python runs against a simulated clock
  and records an event trace (light changes, prints, sensor reads, each with
  the source line and a variable snapshot). The UI replays it with the current
  line highlighted, variables and an event log; Step moves event by event.

### CodeCraft sandbox

* Pyodide 314 is self-hosted under `/pyodide/` (copied from `node_modules`
  by `scripts/copy-pyodide.mjs` in `predev`/`prebuild`), so no CDN is needed on
  school networks. About 13 MB, loaded only on CodeCraft pages.
* Code runs in a module **Web Worker**: no DOM, cookies or localStorage
  (where the Supabase session lives). `fetch`, `XMLHttpRequest`, `WebSocket`,
  `indexedDB`, `caches`, `importScripts` and `navigator` are removed before
  pupil code runs. Pupil code gets its own builtins: `import js`,
  `pyodide`, `micropip` are refused.
* Limits: simulated time cap, 200k executed lines (endless loops), 300 output
  lines, and a 6-second wall clock after which the worker is terminated and
  restarted.
* `junction` API: `lights.show(pattern)`, `red.on()/off()/is_on()`,
  `wait(seconds)`, `car_waiting()`, `button_pressed()`; `time.sleep` maps to
  simulated time. Exam mode turns off autocompletion.

## Demonstrations

1. **LogicCraft streetlight**: darkness and motion sensors, AND gate, lamp.
   The cat walks through the PIR beam; wires carrying 1 glow; the lamp
   lights only at night with movement. Every combination the circuit has run
   under counts as tested. Marked by logical equivalence over all input
   combinations (De Morgan versions pass). Also: alarm (3 inputs), shop door
   (NOT), two-key press, greenhouse vent. Free-build editor with AND, OR, NOT,
   XOR (marked "Beyond GCSE"), live truth table and Boolean expression.
2. **CodeCraft traffic lights**: UK sequence with PRIMM steps (prediction
   recorded), and a sensor-controlled junction tested against two scenarios
   (quiet road, cars at 10 s and 40 s).
3. **Embedded thermostat**: sort parts into input/process/output, configure
   day/night targets, switching margin and schedule, simulate a winter day.
4. **IoT greenhouse**: add and connect sensors, actuators, gateway and cloud
   dashboard; write IF/THEN rules; secure the gateway; classify IoE pillars.
5. **Teacher assignment**: Teaching Studio builds one assignment from all
   four labs (template "smart city"), with lesson stages (Do now, I do,
   We do, You do, Exit, Homework), modes and feedback per item, optional XP.
6. **Submission, feedback, monitoring**: pupils' checks are saved as
   submissions with the structured artefact (circuit graph, code,
   configuration), results per criterion, and attempts. The progress page
   shows pupils × activities, objective mastery, common misconceptions with
   suggested practice, and each pupil's latest submission.

## Storage and backend

* Practice work and progress: `itcraft.labs.work.v1:*` and
  `itcraft.labs.progress.v1` in workspace storage (per account when signed in,
  this browser for guests).
* Teaching Studio: `LocalStudio` (this browser) by default. `CloudStudio`
  calls `public.labs(action, payload)` and is used only when
  `VITE_LABS_CLOUD=1` and the user is signed in.

### Proposed migration (not applied)

`supabase/migrations/20261221100000_labs_assignments.sql`, additive only:

* new schema `labs`: `objectives`, `activities` (id + version, public
  definition), `activity_keys` (private), `classes`, `class_members`,
  `assignments`, `assignment_items` (pinned activity version, mode, feedback,
  stage), `submissions` (artefact jsonb ≤ 200 KB, result, score, marked_by,
  attempt);
* new topic rows for J836 R050 TA5/TA6 and KS3 in `itcraft_live.topics`;
* RLS on, no policies, schema not granted: access only through the
  SECURITY DEFINER `public.labs()` RPC, which checks teacher ownership and
  class membership on every action; pupils never see join codes, classmates or
  other pupils' work; drafts are hidden; activities lock once work is
  submitted; 50 attempts per activity;
* LogicCraft submissions are **re-marked on the server** from the circuit
  graph against the private truth table (`labs.mark_logic`); a client claiming
  full marks for a wrong circuit is corrected. Other labs are stored as
  `marked_by = 'client'` for now.

Tested on PGlite: `node scripts/review/test-labs.mjs`.

Before applying: approve the migration, decide how pupils sign in (accounts
or anonymous sign-in with CAPTCHA, see the security review), then set
`VITE_LABS_CLOUD=1`.

## Tests

* `npx vitest run src/tests/labs-*.test.ts` (logic marking and equivalence,
  CodeCraft marking with the real harness in Node Pyodide, thermostat,
  greenhouse, studio summaries, migration seed drift).
* `node scripts/review/test-labs.mjs` (migration rules on PGlite).
* UI journeys with the dev server on :4260 and `CHROME=...`:
  `labs-logic.cjs`, `labs-code.cjs`, `labs-learn.cjs`, `labs-embedded.cjs`, `labs-iot.cjs`,
  `labs-studio.cjs`, `labs-gallery.cjs`.
* Regenerate the activity seed after changing an activity:
  `npx vite-node scripts/labs/seed.ts` (bump the activity version first).

## Next steps

* Server-side marking for CodeCraft (re-run pupil code in an isolated
  function) and the timed labs (port the world models to SQL or an edge
  function), so assessments do not trust client scores.
* Teacher presentation mode (slides, whiteboard responses and simulations in
  one sequence) and releasing held results.
* More labs on the same engine: CPU/FDE, memory, BinaryCraft, OS, utilities,
  robot maze, AR/VR/AI; NetworkCraft and CyberCraft activities registered as
  assignment items.
