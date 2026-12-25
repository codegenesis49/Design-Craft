# Development handover: Do Now, lessons, workbooks and planning

Last updated: 25 December 2026.
Branch: `feature/integrated-lessons`, local only, based on `main` at `d231947` (PR 32).

**Nothing here is live.** Nothing has been pushed or deployed, no preview has been made, and no migration has been applied to the production database. No existing data was changed or deleted.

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

- **Akpan's review**, especially the wording of the 68 new questions, three lessons and seven Read and Learn pages. The content migration publishes them.
- **Going live** (steps below). Not started.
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
- A session and its answers are kept for one year after it ends, once the clean-up job below is scheduled.

## Going live, once Akpan agrees

1. Back up the database, then apply the four migrations in order.
2. Schedule the clean-up once: `select cron.schedule('lessons-retention', '50 3 * * *', 'select lessons.purge()');`
3. Push the branch, open a pull request and merge. Apply the migrations first: without them the new pages say lessons have not been set up, and the curriculum page falls back to the earlier one.
4. Check on the live site: start a Do Now, join as a pupil on another device, open the board, end the lesson.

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

1. Get the branch from `integrated-lessons.bundle`: `git fetch integrated-lessons.bundle feature/integrated-lessons:feature/integrated-lessons`. The patches in `patches/` also apply with `git am` on `d231947`.
2. `npm install`, then `node scripts/copy-pyodide.mjs`.
3. Read `src/lessons/model.ts` (what a lesson is), `api.ts` (calls and types), `marking.ts` (marks and patterns). Pages are named after what they show: `DoNow`, `Builder`, `Live`, `Projector`, `Pupil`, `Review`, `Planner`, `Curriculum`.
4. A new activity type needs a row in `lessons.block_types`. A new kind of task needs `TaskView.tsx`, `Tasks.tsx`, `marking.ts` and the item rules in `lessons_live.sql`.
5. House rules: colours from the `--tint-*` variables, pages loaded with `lazyPage`, nothing in `src/` may import `scripts/content`, and any new outside address must be added to the policy in `netlify.toml`.
6. Do not push, deploy, preview or run migrations without Akpan's permission.
