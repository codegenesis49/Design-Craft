# Development handover: lessons built around the teacher's own slides

Last updated: 25 December 2026.

**The first lesson system (PR 33) is live. Everything in Part 1 is on a local branch, `feature/slide-lessons`. It has not been pushed, deployed, previewed, or applied to the production database.** Part 2 is the earlier handover for what is already live.

# Part 1: slide lessons (local, waiting for review)

## What the reference lesson taught us

The reference is "Flat-file and Relational Databases L2": 17 slides, Year 8, Lesson 2 of 4.

| Stage | Slides | What the teacher does | What the site now does |
| --- | --- | --- | --- |
| Retrieve | 1 to 2 | Title, then a five-minute silent Do Now. Each click shows one answer. | Keeps all nine clicks. "Turn this slide into an activity" finds the five questions, answers and the data type table. |
| Set the goal | 3 | Objective, success criteria, four key words. | Stays a slide for showing. |
| Recap | 4 to 5 | A labelled table with whiteboard questions beside it. | One press asks each question on every pupil's whiteboard. The expected answer stays private. |
| Explain | 6 to 9, 11 | One idea a slide: definition strip, the same student table, a whiteboard check, answer on a click. | Speaker notes sit beside the slide, with what the next click shows. |
| Check | 10, 12 | New table, or PK or FK. | Can stay as shown, or become a self-marking table. |
| Model | 13 to 14 | I Do in four steps, then We Do. | Clicks step through it on every screen. |
| Practise | 15 to 16 | You Do in the workbook, six minutes each. | Workbook tasks linked to the slide, released with Launch. |
| Close | 17 | Three plenary questions, answers revealed at the end. | Can become an exit ticket. |

The old builder was a list of forms, so it lost the slides, the clicks and the notes. A lesson is now its slides. Nothing becomes interactive unless the teacher chooses it.

## Completed

1. **My Lessons.** Six ways to start, nine lists (Recent, My lessons, Drafts, Favourites, Shared with me, Templates, Curriculum lessons, Taught, Archived), search, filters, folders, cover pictures and a menu on each lesson.
2. **PowerPoint and PDF import.** Read in the browser, with a review page before anything is saved. Choose "Editable slides" or "Keep the exact look", for all slides or one at a time. The original file is stored privately and can be downloaded or compared at any time.
3. **Slide editor.** Text, pictures, shapes, lines, tables, code, maths, diagrams and links. Move, resize, turn, group, align, lock, layer, undo, zoom, guides, copy between slides, keyboard shortcuts, autosave.
4. **Activities.** Fourteen kinds, added after a slide or made from the slide itself. The teacher checks every question, answer type and answer before it is used. No AI service is involved.
5. **Workbook tab.** Tasks from slides, the question bank, Word or PDF, labs and Crafts. Each part can be linked to a slide.
6. **Teaching.** Teacher screen, board and pupil devices in step. Reveal, timer, ask, whiteboard, draw, responses, launch, freeze, time spent on each slide. Drawings never change the lesson.
7. **Set a lesson** for a class to do alone by a date.
8. **Looking back.** The teacher chooses: what was shown, everything, or only their own work.
9. **Templates and themes.** 11 lesson structures, 33 slide layouts, 6 themes, own colours, fonts and logo. A copy never changes its template.
10. **Export.** Editable PowerPoint, PDF of the slides, pupil workbook, teacher workbook with answers. Activities become instruction slides with a link and a QR code.
11. **Sharing** with named colleagues, who can teach and copy a lesson but not change it.
12. **Curriculum page.** Opening a specification lists its subtopics.

No new sample lesson was added. The brief asked for one on J277 1.5, and also asked for no more sample lessons at this stage. The second was followed. The live 1.5.1 lesson still works in the new editor.

## Remaining

- **Akpan's review** with the reference lesson.
- **A real class.** Tested with up to five pretend pupils on one computer, without live Supabase realtime.
- **Live comments between teachers** on a shared lesson, and two people editing at once, are not built.
- **Craft results** other than LogicCraft, CodeCraft labs and SQLCraft still rely on the pupil ticking "finished", as before.

## PowerPoint compatibility

| Item | What happens |
| --- | --- |
| Text, fonts, colours, bullets, tables, pictures, shapes, lines, groups, backgrounds, layouts, notes, links | Editable |
| Appear-on-click animations | Kept as numbered clicks. They play as a simple appearance. |
| Entrance style, exit effects, motion paths, timings, slide transitions | Not played. The object is kept. |
| Charts, SmartArt without a saved drawing, video, sound, embedded files, 3D | A labelled box holds the place and the import page lists it. Saving the PowerPoint as a PDF first gives an exact picture, including charts. |
| Equations | The equation layout is lost. The import page flags it. |
| Freeform and unusual shapes | Some are drawn as the nearest simple shape. The import page flags it. |
| Fonts not on the computer | The nearest font is shown. The original name is kept for export. |
| "Keep the exact look" | Drawn by the same reader, so a chart is missing here too. |
| Macros and scripts | Never run. Files are checked for type, size and unpacked size. Outside content is not loaded. |
| Old `.ppt` files | Not supported. Save as `.pptx` first. |

Limits: 40 MB and 120 slides a file. Moving a slide back to PowerPoint keeps text, tables and shapes editable. Animations are not written back, so answers show at once in the exported file.

## Database changes (not applied to production)

| File in `supabase/migrations/` | What it adds |
| --- | --- |
| `20261225120000_curriculum_points.sql` | Lists the subtopics of each specification section. |
| `20261225130000_slide_lessons.sql` | Lesson design, folders, favourites, shares, drawings, held activities, set lessons, what pupils may look back at. New poll and flashcards types. The live functions are kept and wrapped, not replaced. |

- Both add to what is there. No table, lesson or answer is removed, and both can be run twice.
- A slide is stored as a versioned document with fixed object ids, in the existing `content` column. Pictures and original files are in the private `lesson-files` bucket, never in the database.
- Hidden parts of a slide are removed on the server. They do not reach a pupil's device or the board until the teacher reveals them.
- **Going live needs Akpan's permission.** Apply the two files in order, then merge the website.

## Tests

| Check | Result on 25 December 2026 |
| --- | --- |
| Unit tests: `npx vitest run` | 600 passed. 4 need the reference deck: `DECK=file.pptx npx vitest run src/tests/slide-lessons.test.ts`, 13 of 13 passed. |
| Database: each `scripts/review/test-*.mjs` | All 14 files passed, including the new `test-slide-lessons.mjs`. |
| Browser: `scripts/review/lessons.cjs` | `donow`, `builder`, `tools`, `slides`, `live`, `craft`, `planner`, `looks` passed. |
| Built site with the live security rules | `builder` and `slides` passed with nothing blocked. |

Screens were checked at 1366 by 768, on a phone, and in dark mode.

## Continuing the work

1. `src/lessons/canvas/`: `doc.ts` (what a slide is), `fromPptx.ts` (import), `toPptx.tsx` (export), `extract.ts` (finds questions), `SlideEditor.tsx`, `SlideView.tsx`, `templates.ts`.
2. `src/lessons/studio/`: the editor page around the slide. `activities.ts` lists the activities.
3. `Present.tsx` is the teacher's screen, `Projector.tsx` the board, `Pupil.tsx` the pupil's device, `Print.tsx` paper and PDF.
4. Older lessons made of boxes still open, and "Make this an editable slide" converts one at a time.
5. Do not push, deploy, preview or run migrations without Akpan's permission.

# Part 2: the lesson system that is already live
**Live since 25 December 2026, 07:30 UTC.** Pull request 33, merged into `main` as `4604a07`. All four migrations are applied to the production database and the `lessons-retention` clean-up is scheduled. No existing data was changed or deleted.

## Where to find things

| Teachers | Address |
| --- | --- |
| Dashboard: today's lessons and quick starts | `/teacher` |
| Do Now | `/teacher/do-now` |
| My Lessons and the lesson builder | `/teacher/lessons`, `/teacher/lessons/edit/:id` |
| Live lesson, board view | `/teacher/lessons/live/:id`, `/teacher/lessons/project/:id` |
| Printable workbook, with or without answers | `/teacher/lessons/print/:id` |
| Planner, class progress | `/teacher/planner`, `/teacher/lessons/class/:id` |
| Curriculum library | `/teacher/curriculum` |

| Pupils | Address |
| --- | --- |
| Dashboard: My classroom, Independent learning | `/dashboard` |
| Join with a code, live lesson | `/lesson`, `/lesson/:id` |
| Past lessons and feedback | `/dashboard/lessons` |
| Curriculum library | `/dashboard/curriculum` (also `/curriculum` for visitors) |

## Completed

1. **Do Now.** Start from a topic, past mistakes, mixed retrieval, the saved list, an earlier starter or from scratch. Ten question forms, plus SQL, labs, Crafts, files and diagrams.
2. **Live results and question review.** Accuracy, common wrong answers, anonymous answers, reveal answer, reveal explanation, reattempt, unseen variant, flag for reteaching, add to retrieval. Nothing is revealed until the teacher asks.
3. **Explain further.** Opens the existing Digital Whiteboard inside the lesson. Pupils need no other code.
4. **Question families and variants.** First tries, repeats and variants are recorded and reported apart. No AI service is used.
5. **Lesson builder.** 24 activity types, drag and buttons to reorder, autosave, earlier versions, templates, and a warning when the lesson is too long.
6. **PowerPoint and PDF import.** Done in the teacher's browser. Nothing is sent to a conversion service.
7. **Timers.** The server holds the end time, so every screen shows the same clock. Includes Think, Pair, Share.
8. **Live lesson.** Teacher, board and pupil views. Pupils recover after a refresh or a lost connection.
9. **Workbooks.** Autosave, live wall, comments, "improve this", corrections, printing.
10. **Craft links.** Every Craft can be opened from a lesson.
11. **Curriculum library.** By key stage, qualification, unit, topic and specification point. Teaching advice is never sent to pupils.
12. **Planner.** Half-term plans, dragging, homework, revision and assessment weeks, carry forward, copying to another class, coverage.
13. **Dashboards.** Teacher and pupil pages reorganised. Independent practice is kept apart from class work.
14. **Three 50-minute lessons.** Operating systems (Year 11, J277 1.5.1), Boolean logic (Year 9), Introduction to SQL (Year 8).

## Remaining

- **Akpan's review**, especially the wording of the 68 new questions, three lessons and seven Read and Learn pages. They are already published.
- **More Read and Learn pages.** Seven topics have one. The other topics show questions and links, or "Coming soon".
- **More question families.** Ten exist. Other bank questions work, but have no matched variants until they are put in a family.
- **Craft results.** LogicCraft activities, CodeCraft lab activities and SQLCraft challenges report back by themselves. For the other Crafts the pupil ticks "I have finished this activity".
- **Real school test.** Tested with up to five pretend pupils on one computer. Not tested with a full class, on school wifi, or with live Supabase realtime. Screens also refresh every four seconds, so they work without realtime.

## Database changes

Apply in this order. All four can be run twice safely.

| File in `supabase/migrations/` | What it adds |
| --- | --- |
| `20261225090000_lessons.sql` | Private `lessons` schema: block types, lessons, blocks, versions, uploaded files, retrieval list. `qbank.families`, and two new columns on `qbank.questions` (`family_id`, `variant`). Replaces the `qbank.question_touch` trigger function so labels do not create a new question version. |
| `20261225090100_lessons_live.sql` | Sessions, activities, items, participants, answers. `public.lesson_live(action, payload)`. Private `lesson-files` storage bucket (40 MB a file) and its policies. |
| `20261225090200_lessons_planner.sql` | Plans, plan items, topic pages. `public.lessons(action, payload)` and `public.curriculum(unit, spec)`. |
| `20261225090300_lessons_content.sql` | **Publishes** 68 questions in 10 families, the KS3 unit and topics, 7 topic pages and 3 lessons. Replaces `public.examprep_catalogue` so ExamPrep does not list KS3 questions. |

- Existing classes, question bank, homework, whiteboard and accounts are reused.
- Every new table has row level security and no direct access. The website uses only the functions above. Teacher notes and answers are left out of what pupils and the board receive.
- The content file is generated. Edit `scripts/content/lessons/`, then run `npx vite-node scripts/content/lessons/build.ts`. It only adds missing rows, so it will not undo later edits, and it will not update rows that already exist.
- A session and its answers are kept for one year after it ends.

## Still to check on the live site

Start a Do Now, join as a pupil on another device, open the board and end the lesson. This needs a teacher sign-in.

Pupil sign-up emails still need SMTP in Supabase. This was already open. Pupils can join a lesson by code without an account.

## Known issues and limits

- PowerPoint charts, animations and some effects cannot be drawn. The builder names what is missing on each slide. Exporting the PowerPoint as a PDF gives an exact copy.
- Craft progress is kept in the pupil's browser, so a result comes back only if the Craft is opened on the same device.
- Written answers are never marked by the computer. The teacher marks them.
- The small "TA1" style badges on the existing dashboards have low contrast (about 3.4 to 1). They were there before this work and were not changed.
- New packages: `pdfjs-dist` 4 and `fflate`. Both are free, and load only when a teacher imports a file.

## Tests

All passed on 25 December 2026 on this branch.

| Check | Command |
| --- | --- |
| Types | `npx tsc -p tsconfig.json --noEmit` |
| Unit tests (591) | `npx vitest run` |
| Database rules | `node scripts/review/test-lessons.mjs`, and the other `test-*.mjs` files |
| Build, private files, question text | `npx vite build --outDir /tmp/dist`, `node scripts/check-dist.mjs /tmp/dist`, `npx vite-node scripts/review/check-bundle.ts /tmp/dist` |
| Browser journeys | `scripts/review/lessons.cjs`, one part at a time: `donow`, `builder`, `live`, `craft`, `planner`, `looks` |

The top of `scripts/review/lessons.cjs` says how to start the test server. Restart it before each part. It uses a throwaway database and never touches Supabase.

## Continuing the work

1. Start a new branch from `main`.
2. `npm install`, then `node scripts/copy-pyodide.mjs`.
3. Read `src/lessons/model.ts` (what a lesson is), `api.ts` (calls and types), `marking.ts` (marks and patterns). Pages are named after what they show: `DoNow`, `Builder`, `Live`, `Projector`, `Pupil`, `Review`, `Planner`, `Curriculum`.
4. A new activity type needs a row in `lessons.block_types`. A new kind of task needs `TaskView.tsx`, `Tasks.tsx`, `marking.ts` and the item rules in `lessons_live.sql`.
5. House rules: colours from the `--tint-*` variables, pages loaded with `lazyPage`, nothing in `src/` may import `scripts/content`, and any new outside address must be added to the policy in `netlify.toml`.
6. Do not push, deploy, preview or run migrations without Akpan's permission.
