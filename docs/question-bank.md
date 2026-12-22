# Question bank and content management

Questions, papers and scenarios live in Supabase and are managed at
`/#/content-admin`. ExamPrep loads the published content when it opens and
falls back to the copy bundled with the app if the database cannot be reached.

## Data

Everything is in the private schema `qbank`, which no client role can read or
write. The browser reaches it through three functions:

| Function | Who | What |
| --- | --- | --- |
| `examprep_catalogue(known)` | anyone | published practice content; a stamp avoids sending an unchanged copy twice |
| `examprep_secure(action, payload)` | signed-in users and guests | sit a protected paper |
| `question_admin(action, payload)` | content administrators | everything in the dashboard |

Hierarchy: `qualifications` > `courses` > `units` > `topics` > `subtopics`, with
`spec_refs` under each unit. A new qualification is rows, not tables: add it on
the Qualifications tab.

A question keeps what a student may see (`content`) apart from its key
(`answer`, `accepted`, `model_answer`, `marking_points`). `question_types`
describes the fields of each type, and every save is checked against it.
`papers` > `paper_sections` > `paper_questions` refer to questions by ID.
`revisions` keeps the whole record at every change.

Flashcards stay in `public.examprep_flashcards`; they are never exam questions.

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

They only add, and can be run again safely. The site works before and after
them. Files 2 and 3 are generated: `npx vite-node scripts/content/build-seed.ts`.

To roll back the site, redeploy the previous version; it ignores `qbank`.

## Not covered

- Nothing on the server enforces the time limit of a protected paper.
- A guest can clear the browser and sit a protected paper again.
- `qbank.purge()` (attempts older than 120 days) is not scheduled.
- An unpublished question that is in the bundled copy can still appear while
  the database is unreachable.
- Coverage "not mentioned yet" is a word match, not proof.

## Checks

```
npx vitest run
node scripts/review/test-question-bank.mjs        # database rules, PGlite
node scripts/review/question-bank-server.mjs &    # local stand-in for Supabase
VITE_SUPABASE_URL=http://localhost:54399 VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_x npx vite --port 4260 &
CHROME=... node scripts/review/question-bank.cjs           # dashboard
CHROME=... node scripts/review/question-bank-students.cjs  # students (restart the stand-in first)
```
