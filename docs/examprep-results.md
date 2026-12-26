# ExamPrep results and leaderboard

Signed-in pupils' ExamPrep marks are saved on their account, shown on their
dashboard and to the teacher of any class they belong to.

| Who | Page |
| --- | --- |
| Teacher | Dashboard, `/teacher/exam-prep`, `/teacher/exam-prep/PUPIL?class=` |
| Pupil | `/dashboard` (results and class leaderboard), `/dashboard/progress` |

## Rules

- `src/examprep/results/sync.ts` sends marks from the browser a few seconds
  after each answer. Marks made before this release are sent the first time the
  pupil opens ExamPrep or their dashboard. Topic practice answers are not sent.
- Percentages and the leaderboard use the **first** answer to each question in
  the period. Self-marked answers and full-support answers are not counted.
- A topic percentage needs three questions.
- Pupils see the top half of their class (3 to 10 places) and their own place,
  as first name and initial. A teacher can switch the leaderboard off for a
  class; a pupil can hide their name. It is on by default.
- Weeks start on Monday, UK time. Marks are deleted after two years.
- Marking happens in the pupil's browser, so marks are practice evidence, not
  an assessment record. The server checks each question and caps its marks.

## Going live

1. Apply `20261229120000_examprep_results.sql` first. It only adds, and
   schedules its own clean-up where pg_cron is installed.
2. Merge and deploy. Without the migration the new cards say results are not
   available yet and the rest of the site works.

## Checks

```
npx vitest run src/tests/examprep-results.test.ts
node scripts/review/test-examprep-results.mjs      # access rules
node scripts/review/examprep-results.cjs           # browser journey, see its header
```
