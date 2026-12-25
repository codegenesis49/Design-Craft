# SystemsCraft: computer systems laboratory

Route `/systemscraft` (lazy loaded from `src/labs/LabsApp.tsx`). Code in
`src/labs/systems/`. LogicCraft stays at `/systemscraft/logic` and the
Embedded Systems Lab at `/systemscraft/embedded`; both are linked from the
SystemsCraft homepage.

## Sections and specification mapping

Checked against the OCR J277 specification, version 3.1 (May 2026).

| Section | Route | J277 | Notes |
| --- | --- | --- | --- |
| Homepage | `/systemscraft` | | Clickable illustrated computer, level, next challenge, ten lab tiles |
| Computer Builder | `/systemscraft/builder` | KS3, 1.1, 1.2 | Drag and drop, inspector, boot sequence, diagnostics |
| CPU Lab | `/systemscraft/cpu` | 1.1.1 | Clickable CU, ALU, cache, PC, MAR, MDR, ACC |
| Fetch–Decode–Execute | `/systemscraft/fde` | 1.1.1 | Micro-step simulator, predict mode |
| Performance Lab | `/systemscraft/performance` | 1.1.2 | Clock speed, cores, cache race |
| Memory Lab | `/systemscraft/memory` | 1.2.1 (cache 1.1.1) | RAM/ROM power cut, virtual memory, cache hits |
| Storage Lab | `/systemscraft/storage` | 1.2.2 | Six characteristics, copy and knock tests |
| Embedded Systems | `/systemscraft/embedded` | 1.1.3 | Existing thermostat + new classification |
| Operating Systems | `/systemscraft/os` | 1.5.1 | Simulated desktop with OS activity monitor |
| Utility Software | `/systemscraft/utility` | 1.5.2 | Defragmentation, compression (RLE), encryption |
| Troubleshooting | `/systemscraft/troubleshoot` | KS3, 1.2, 1.5 | Seven fault tickets with tests |
| Challenges | `/systemscraft/challenges` | all | 12 marked activities |
| Sandbox | `/systemscraft/sandbox` | | Free CPU programming and building |

### Examinable versus enrichment

Marked "Beyond GCSE" in the interface:

* address, data and control buses (J277 does not require them);
* the current instruction register (CIR);
* detailed register transfers at each stage (the specification says
  passing data between registers is not required; the simulator shows them
  as the visual explanation, but marking only asks what each stage does
  and the roles of the registers);
* the instruction set itself, labelled "Educational abstraction";
* heat and instructions per cycle in the Performance Lab;
* most of the Computer Builder (motherboard, PSU, GPU, boot sequence) is KS3
  or wider knowledge. Each part shows the spec point it relates to.

### Learning levels

KS3 Explorer, GCSE Core, GCSE Challenge (stored in
`itcraft.systems.level.v1`). The level changes wording of part
explanations, hides binary at KS3, shows enrichment notes at Challenge, the
fault tickets offered and the recommended challenges.

## Page layout

Kept deliberately plain, in line with the simplified LogicCraft:

* `SysShell` has three links (Labs, Challenges, Sandbox). The ten labs are
  listed once, in `SECTION_GROUPS` (`common.tsx`), and shown on the homepage.
* Every lab starts with `Intro`: one instruction and one challenge button.
* Every marked activity starts with `TaskBar`: the task, one Check button and
  the result. Requirements, criteria, objectives and the feedback setting are
  under Details.
* Controls that are not needed all the time go in `More`; reference text goes
  in a `details.sx-fold`.

## Educational CPU (`cpu.ts`)

16 addresses of 8 bits, accumulator machine, 4-bit opcode + 4-bit address:
HALT 0, LOAD 1, STORE 2, ADD 3, SUB 4, INPUT 5 (into ACC), OUTPUT n 6,
JUMP 7, JUMP IF ZERO 8. Values wrap at 256 with an overflow flag. `cycle()`
returns every micro-step state of one cycle, so the UI steps back exactly
and marking runs the same code. Data that is not a valid opcode stops the
CPU with an explanation (a program running into its data).

## Activities

Registered in `activities.ts` (lab `systemscraft`, plus `embedded.classify`
under `embedded`), rendered by `ActivityViews.tsx` and available in the
Teaching Studio: build office PC, build video workstation, predict the
cycle, program the CPU (sum, three times), choose the upgrade, RAM/ROM and
virtual memory, choose the storage, which OS function, pick the utility,
IT support desk, embedded or general purpose.

## Database

`supabase/migrations/20261221160000_systemscraft_activities.sql`, NOT
applied. Runs after the labs migration: adds topic `ks3-sys`, widens the
`labs.activities.lab` check to include `systemscraft`, and seeds the new
objectives and activities. Regenerate with
`npx vite-node scripts/labs/seed-systems.ts`. Applies cleanly on PGlite with
the existing migrations (`node scripts/review/test-labs.mjs`).

## Tests

* `src/tests/systems-cpu.test.ts`, `systems-builder.test.ts`,
  `systems-activities.test.ts`, and the seed check in `labs-migration.test.ts`.
* Browser journey: `CHROME=/usr/bin/google-chrome SHOTS=/tmp node scripts/review/systemscraft.cjs`
  (dev server on :4260).
