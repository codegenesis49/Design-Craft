# Question bank and content management

Questions, papers and scenarios live in Supabase and are managed at
`/#/content-admin`. ExamPrep loads the list of published
questions when it opens and each question when a learner reaches it.

The website code holds no question wording and no answers, only
`src/examprep/bank/question-index.json` (IDs, topics, types and marks), so menus
and progress work when the database cannot be reached. The original questions
are in `scripts/content/`. Nothing under `src/` except tests may import them, and
`scripts/review/check-bundle.ts` fails if a build contains one.

## Data

Everything is in the private schema `qbank`, which no client role can read or
write. The browser reaches it through four functions:

| Function | Who | What |
| --- | --- | --- |
| `examprep_catalogue(known)` | anyone | which questions and papers exist, without wording or answers; a stamp avoids sending an unchanged copy twice |
| `examprep_questions(ids, original)` | see below | full practice questions with their answers |
| `examprep_secure(action, payload)` | signed-in users | sit a protected paper |
| `question_admin(action, payload)` | content administrators | everything in the dashboard |

Hierarchy: `qualifications` > `courses` > `units` > `topics` > `subtopics`, with
`spec_refs` under each unit. A new qualification is rows, not tables: add it on
the Qualifications tab.

A question keeps what a student may see (`content`) apart from its key
(`answer`, `accepted`, `model_answer`, `marking_points`). `question_types`
describes the fields of each type, and every save is checked against it.
`papers` > `paper_sections` > `paper_questions` refer to questions by ID.
`revisions` keeps the whole record at every change.

Quick Marks tests, terminology and diagrams: see `docs/quick-marks.md`.

Flashcards stay in `public.examprep_flashcards`; they are never exam questions.

## Who can read questions

| Who | Gets |
| --- | --- |
| Visitors, guest sessions, unverified accounts | always the same three questions in each topic |
| Signed-in, verified accounts | up to 150 different questions a day; reopening one that day is free |
| Teachers and administrators | no limit |

`qbank.is_member()` decides who counts as signed in. `qbank.opened` holds the
daily count for a week. A practice question arrives with its answers, because
the browser marks it. Protected papers keep theirs on the server.

This stops one person taking the whole bank at once. It cannot stop someone
copying what is on their own screen, or collecting it over several days.

## Rules the database enforces

- An administrator is a verified account with
  `auth.users.raw_app_meta_data.itcraft_admin = true`. Users cannot set it, and
  the teacher role does not give it.
- IDs are permanent. Import never overwrites one.
- An incomplete question or a paper with the wrong marks cannot be published,
  and a change that would break a published paper is refused.
- `protected` questions never reach the public catalogue. A question that has
  been public cannot become protected. A copy of a public question must be
  reworded, or its answer is still public.
- A protected attempt is a snapshot taken when it starts. Later edits do not
  change it. Answers are sent only after submission or release, as set on the
  paper.

## Granting the role (SQL editor, project owner)

```sql
update auth.users
   set raw_app_meta_data = raw_app_meta_data || '{"itcraft_admin": true}'
 where email = '<the administrator''s address>';
```

The person signs out and in again. Remove the key to take the role away.

## Migrations

1. `20261222090000_question_bank.sql`: schema, functions, image bucket
2. `20261222090100_question_bank_seed.sql`: existing content, same IDs, published
3. `20261222090200_question_bank_papers.sql`: new papers and Quick Marks, drafts

They only add, and can be run again safely. Run them before deploying the
site: without them ExamPrep shows its menus but no questions. Files 2 and 3 are generated: `npx vite-node scripts/content/build-seed.ts`.
After changing the source questions also run
`npx vite-node scripts/content/build-index.ts`.

To roll back the site, redeploy the previous version; it ignores `qbank`.

## Not covered

- Nothing on the server enforces the time limit of a protected paper.
- `qbank.purge()` (attempts older than 120 days) is not scheduled.
- Flashcards, and the short checks inside DesignCraft, are still in the website
  code or readable by anyone.
- Coverage "not mentioned yet" is a word match, not proof.

## Checks

```
npx vitest run
npx vite build --outDir /tmp/dist && npx vite-node scripts/review/check-bundle.ts /tmp/dist
node scripts/review/test-question-bank.mjs        # database rules, PGlite
node scripts/review/question-bank-server.mjs &    # local stand-in for Supabase
VITE_SUPABASE_URL=http://localhost:54399 VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_x npx vite --port 4260 &
CHROME=... node scripts/review/question-bank.cjs           # dashboard
CHROME=... node scripts/review/question-bank-students.cjs  # students (restart the stand-in first)
```
