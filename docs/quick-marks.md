# Quick Marks

`/#/examprep/quick`. Self-marking tests with results, history, help beside each
question and content that administrators can edit.

## Where things are

| Part | Files |
| --- | --- |
| Choosing questions, marking, results (pure functions) | `src/examprep/quick/session.ts` |
| Saving on the computer and on the account | `src/examprep/quick/store.ts` |
| Set-up, test, results, review | `src/examprep/quick/pages.tsx` |
| History in Progress | `src/examprep/quick/History.tsx` |
| Help area, drawers, terminology buttons | `src/examprep/ui/Help.tsx`, `ui/Terms.tsx`, `ui/LessonView.tsx` |
| Shuffled answers | `src/examprep/ui/order.tsx` |
| Diagrams from the database | `src/examprep/content/learning.ts`, `ui/Art.tsx` |
| Admin tabs | `src/content-admin/Terminology.tsx`, `Diagrams.tsx`, `LessonPages.tsx`, `HelpFields.tsx` |
| New content | `scripts/content/quick-marks/`; `npx vite-node scripts/content/quick-marks/build.ts` writes the content migration |

## How a test behaves

- A test keeps its own answers. A new test never shows old ones, and a finished
  test never changes, in the browser or in the database.
- The first checked answer gives the marks. "Improve my answer" is practice.
- Specification points take turns, least practised first. No question is asked
  twice. A question listed in another's "replaces" is left out of Quick Marks
  once the newer one is published; papers keep using it.
- Time counts while the page is visible, and stops after 3 minutes without
  activity.
- Marks achieved and questions fully correct are shown as separate percentages.
- Signed-in learners get a private copy in `qbank.quick_sessions`. A visitor's
  test stays in the browser. The limit of 150 different questions a day still
  applies.
- A question edited after a test is shown in review as it was asked, from the
  revision history.
- Full papers have no help unless "Allow the help area" is ticked on the paper.
  Protected papers never have it.

## Database

`20261227090000_quick_marks.sql` adds `qbank.terms`, `qbank.diagrams`,
`qbank.quick_sessions`, `questions.extras`, `papers.allow_help`,
`topic_pages.version`, and three functions: `examprep_learning` and
`examprep_diagrams` (anyone, published content), `examprep_quick` (own tests
only). `learning_admin` is for content administrators.
`20261227090100_quick_marks_content.sql` adds the content as drafts. Both only
add, and can be run again without replacing an edit. The site works without
them: tests stay in the browser and terms have no information button.

Diagrams have no draft state. An SVG with scripts, links or outside images is
refused, and it is shown as a picture, so nothing in it can run.

## Checks

```
npx vitest run src/tests/quick-marks.test.ts
node scripts/review/test-quick-marks.mjs                    # database rules
CHROME=... node scripts/review/quick-marks.cjs [part]       # whole journey, four screen sizes
```

## Not covered

- Only OCR J836 R050 has new questions, terms and pages.
- Most older questions have no hint of their own. "Show a hint" then gives a
  tip for that type of question. Lesson pages lists how many are missing.
- Lesson pages were written from the specification and need a teacher's review.
