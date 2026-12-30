# Set assessments on the ExamPrep paper

A student's set assessment (`data.mode === 'set'`, `kind === 'assessment'`) opens in `src/lessons/AssessmentPaper.tsx`. It gives ExamPrep's `Player` a `paper` prop, so other question pages can reuse the same parts later.

## Parts
- `src/lessons/paper.ts`: turns the lesson's blocks into numbered questions, and works out what is saved, handed in, marked and where the student was.
- `src/lessons/PracticeAgain.tsx`: similar questions and a retry. Practice only: nothing is sent and the mark never changes.
- `src/examprep/ui/Viewer.tsx`: `Shown` wraps every figure, `Enlarge` opens it with zoom, pan and close.
- `src/examprep/ui/Asked.tsx`: facts in normal text, the question in bold. No word is removed.
- `src/examprep/ui/MarkCard.tsx`: "Correct · 1/1", "Review your answer", or waiting for the teacher.
- `Pointer` in `src/examprep/ui/Art.tsx` and `pointer` in `src/examprep/art/kit.ts`: a letter in clear space, a dashed line and a dot on the exact part. Use one of them for every lettered figure.

## Answer states
Not answered yet, Saved (not handed in), Handed in. "Check answer" shows only when the teacher chose marks after each answer.

## Teacher setting
`delivery.feedback = 'on_finish'`: no marks or answers until every main question is handed in, the time runs out or the work closes. Needs `supabase/migrations/20270103090000_answers_after_submit.sql`. Ship it with the site: without it the server treats the choice as "When I reveal them".

`supabase/optional/figure_letter_lines.sql` redraws the letters on seven pictures stored in `qbank.diagrams`. Only the drawing changes.

## Limits
- Flags and the current time are kept inside the saved answer (`flag`, `at`). Better: `flags jsonb` and `place text` on `lessons.tries`, written by a `place` action in `lesson_live`. Until then a question that is only flagged counts as handed in and blank when time runs out, and an exact position on another device needs Save and exit or an answer.
- Self-marking controls exist in `MarkCard` but are not offered: there is no teacher permission. It needs `delivery.self_marking` in `lessons.clean_delivery` and `lessons.my_try`, and an action that stores the student's own mark apart from the teacher's.

## Checks
- `npx vitest run src/tests/assessment-paper.test.tsx`
- `node scripts/review/assessment-paper.cjs` (fresh test API and dev server, see the top of the file)

## Timer
Hidden until the student presses Show timer. Practice papers (`Countdown`): the clock starts then, stops while the paper is closed, hidden or asleep, and belongs to one sitting. Set assessments with a limit (`TimeLeft`): the server's limit always applies; hidden, the button says "Last 5 minutes" and "Last minute".

## Several figures
Use `.ep-figures` (two by two, one per row on phones), or `Images` in `Viewer.tsx` for uploaded pictures. Posters beside other figures use `visualisation(name, { big: true })`.
