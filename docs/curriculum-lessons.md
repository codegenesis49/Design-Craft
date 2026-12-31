# Curriculum lessons

One lesson per specification point, kept in `lessons.topic_pages` and used
everywhere: Curriculum library, ExamPrep, Quick Marks, Flashcards, homework
results, Show to class and DesignCraft.

## How a lesson is built
Sections hold typed blocks (`lessons.content_blocks` lists them): paragraph,
scenario, definition, key points, picture, diagram, table, worked example,
common misconception, question, activity, exam-style question, summary,
practical link. Definitions name a term, so the wording is kept once, in
Terminology. Questions name a question in the bank. A `continuous` page is read
as one lesson with a contents list. `group` splits a point into lessons, such as
Mind maps and Flowcharts in 1.1; a group is never a new specification reference.

Order: real-world context, definition, illustrated explanation, worked example,
diagnostic question, application, evaluation, exam practice.

## Changing content
Content management: Lesson pages, Terminology, Questions, DesignCraft. Publishing
a page also publishes its draft questions, terms and DesignCraft activities. New
flashcards are published in Flashcards.

The first version comes from `scripts/content/curriculum` (`build.ts` writes the
two content migrations). Never edit those files after the migrations are live.

## Going live
Apply, in order: `20261228090000_curriculum_blocks`, `20261228090100_ta6_lesson`,
`20261228090200_ta1_lessons`, `20261228090300_examprep_open_access`. New content
arrives as drafts. Corrections apply only to questions still at version 1, so
later edits are kept. The TA6 pictures ship with the site;
`upload-pictures.mjs` copies them to Storage.

## ExamPrep without an account
Changed on 30 December 2026: ExamPrep needs an account. See `examprep-accounts.md`.

## Checks
`src/tests/curriculum-lessons.test.tsx`, `scripts/review/test-examprep-accounts.mjs`,
`scripts/review/curriculum.cjs` (run `admin` first on a fresh server).

## Topics 2 to 5 (26 December 2026)

Apply, in order: `20261229090000_ta2_lessons`, `20261229090100_ta3_lessons`,
`20261229090200_ta4_lessons`, `20261229090300_ta5_lessons`,
`20261229090400_question_context`. The first four add 24 lessons, 17 diagrams and
83 questions as drafts. The last one changes questions that pupils can already see.
Run the build again with `npx vite-node scripts/content/curriculum/build.ts`; the
TA1 and TA6 migrations are live, so it checks those units but never writes them.

- **Readable text.** Sentences have at most 22 words and paragraphs at most 45
  (`src/tests/curriculum-ta2-5.test.tsx` checks this). `**word**` is shown in bold.
  Text is 18px with wide line spacing and no italics. The point is a filled band,
  a section heading is coloured with a bar, and a smaller heading is underlined
  (`src/lessons/read.css`).
- **Long topics.** When a topic has more than two points, only the points under the
  same heading (3.2.1 to 3.2.4) open together, with a link to the next.
- **Context.** `question-context.ts` puts one or two sentences in front of questions
  that named an organisation without saying what it is. An edited question keeps its
  wording unless its exact text is listed there.
- **Similar questions.** The same file puts them in families. Quick Marks does not ask
  two from one family in a test while there is something else to ask. Give every new
  question a family if it is close to an older one.
- **Names of the Acts.** `acts.ts` lists what a pupil may type. The marker also
  forgives one or two wrong letters.

## One subtopic at a time (26 December 2026)

- The library shows a card for each topic, then the lessons of one topic
  (`?course=…&topic=…`).
- Every Read and Learn page opens one section at a time with Previous and Next
  (`?at=section-id`). A section with three or more `heading` blocks is split at
  them. Key words are the last step. Print still gives the whole lesson.
- `fresh.ts`: a tab that was open during a release loads the new version when
  the reader moves to another lesson.
- `20261229130000_mind_map_pictures.sql` replaces the three mind map pictures
  and three sentences in 1.1, and one hint. It is written by `map-pictures.ts`
  from `src/examprep/art/maps.ts`. `ta1-lesson.ts` and
  `quick-marks/diagrams.ts` keep the earlier versions, because their
  migrations are applied. DesignCraft uses the same pictures, and tidies a
  presentation mind map into the same menu shape.

## Simulations (30 December 2026)

- `src/lessons/simulationList.ts` names every simulation and its place: a topic, and for a
  Read and Learn page the sections it follows. No database change. A page that is added
  goes in `public/simulators` (or `public/cybercraft`), which may use inline scripts but
  cannot contact any server (`netlify.toml`).
- `cpu`, `computer`, `ram` and `tcpip` are Akpan's own classroom simulators, as taught. Only
  the fonts and the 3D library now come from this site. Do not redesign them.
- `images-sound`, `translators` and `connectivity` were made for the lessons and share
  `sim.css`.
- A simulation opens over the lesson, also from Show to class. A lab opens as its own page.
  Teachers can add any of them to a lesson under Open a Craft.
- Nothing a pupil does in a simulation is saved.
- Lessons are edited on the site, so a step can be renamed or removed. A simulation whose step has gone
  shows in the lesson's last step. J277 lessons live only in the database: test against their live steps.
- Checks: `src/tests/simulations.test.ts`, `scripts/review/simulations.cjs`.

## J277 Paper 1 and 2 (31 December 2026)

`scripts/content/j277` holds the source: `before.json` (the lessons as they were),
`terms.txt` (239 definitions), `pictures.ts` (the drawings) and `lessons.ts` (what
each lesson keeps, changes and adds). `npx vite-node scripts/content/j277/build.ts`
writes the pictures, the test data and `20270104090000_j277_lessons`.

- **Order.** Put the site live first, then apply the migration: the pictures are in
  `public/curriculum/j277`. A lesson edited since then is left alone.
- **Introductions** are the first lesson of their topic, numbered 1.3.0 before 1.3.1
  (`introNumber` in `WholeLesson.tsx`).
- **Definitions** have IDs that start with `cs-`. They are for lessons only and are
  not offered as help in exam questions, because words such as cost are everyday words.
- **Step IDs** stay the same, because the simulations and bookmarks use them.
- **Checks.** `src/tests/j277-lessons.test.tsx`, `scripts/review/j277-lessons.cjs`
  (also works against the live site).
- **To go back:** each old version is in History in Content management.
