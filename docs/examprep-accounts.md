# ExamPrep needs an account

Migration `20270103090100_examprep_accounts`. The database enforces all of this.

| Who | ExamPrep questions, papers, tests | Flashcards | Cache Dash | Questions inside lesson pages |
| --- | --- | --- | --- | --- |
| Visitor or guest (nickname) | none | none | a fixed set, up to 4 a topic | none; the lesson text is open |
| Student | 150 different questions a day | open | open; the fixed set after the limit | open, counted in the 150 |
| Teacher, administrator | no limit | open | open | open |

- `qbank.settings.open_access`: everything for everyone. A tick box in Content management, Questions.
- The limit belongs to an account, not an address. Homework, assessments, live lessons, live quizzes and
  protected papers use their own copies of questions and never read it. A paper already started keeps its copy.
- Flashcard wording no longer ships with the site. The first versions are in `scripts/content/flashcards`, for tests only.
- To undo: `update qbank.settings set open_access = true;`

Checks: `scripts/review/test-examprep-accounts.mjs`, `scripts/review/examprep-accounts.cjs`, `scripts/review/check-bundle.ts`.
