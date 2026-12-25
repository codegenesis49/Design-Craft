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
`qbank.settings.open_access`, also a tick box at the top of Content management,
Questions. Off: visitors have three questions a topic, pupils 150 a day.

## Checks
`src/tests/curriculum-lessons.test.tsx`, `scripts/review/test-open-access.mjs`,
`scripts/review/curriculum.cjs` (run `admin` first on a fresh server).
