# Assessment export and paper builder

Built on `feature/assessment-export`, which starts from the unreleased
`feature/class-registration`. Not pushed, not deployed, no live migration applied.

## What it does
- Any full ExamPrep paper: student paper, mark scheme, questions with model answers, or a complete pack (zip), in Word and PDF, with a page preview and print.
- Paper builder (`/teacher/assessments/new`): question bank with filters, automatic generation by topic, marks and difficulty, own questions, whole papers as a starting point, live preview, undo, autosave.
- Print from Do Now, lessons, homework, Quick Marks, flashcards and the assessment library. Two or four copies on a sheet of A4 for short work.
- Marks from paper: a grid per class, by question or total only. They appear in assigned work, results, reports and, if the teacher ticks the box, the student's own page, always labelled "On paper".

## How it works
- `src/paper/build.ts` turns questions and settings into one document model (`doc.ts`). `pdf.ts` and `word.ts` write it. Preview and print show the same PDF. Everything is made in the teacher's browser, so new curriculum content needs no deployment.
- A paper is an ordinary assessment; print options sit in `block.settings`. The server removes them, and all answers, from what students receive.
- Student documents are built without reading stored answers. A test changes every stored answer in the bank and checks that no student paper changes.

## Migrations, in order
1. `20270102090000_paper_export.sql`
2. `20270102090100_paper_builder.sql`
3. `20270102090200_paper_marks.sql`

They come after the class registration migrations and are safe to run twice. They change existing functions in place and stop if a function is not the version they expect. No question is changed.

## Security
- Every function checks the teacher role and class ownership on the server. Mark schemes come only through teacher functions.
- Paper marks can never be opened as online work. Students see them only when shared, and only their own.
- No service key, no new host, no change to the content security policy.

## Tests
| Check | Result |
|---|---|
| Unit tests | 905 of 906 pass. The one failure (`guest-session`, an old heading) is also on the live version |
| Database rules for paper export, 11 groups | pass |
| 14 other database suites (lessons, homework, exam assignments, question bank, classes, results) | pass |
| `test-quick-marks`, `test-teacher-workspace` | fail in the same way on the live version; they replay an old migration |
| Browser: 14 teacher journeys, homework, lessons, live lessons | pass (two of the journeys now start from the older step by step builder) |
| Browser: ExamPrep results | pass once its first step, which looks for wording the dashboard does not have, is skipped |
| Production build with the live security headers: preview, PDF, Word, print | pass |
| Question wording in the published files | none |
| Nine samples and five reading or branding variants | read page by page in PDF and in Word files opened with LibreOffice |

## Known limits
- Word files were checked in LibreOffice, not in Microsoft Word itself. Word sets its own page breaks, so its pages can differ slightly from the PDF.
- The PDF uses Liberation Sans, which has the same letter widths as Arial. Word files name Arial.
- In Word, a bar between words in a word bank can fall at the end of a line.
- Drawing tasks print, and can be marked on paper, but are left out when the paper is assigned online.
- Assigned online, a question uses the bank's current version. A saved paper prints the version it was made with.
- A total only, without question marks, is limited to papers of 100 marks or fewer.
- There are no published J277 full papers yet, so J277 papers are built from bank questions.
- Email-free class accounts were not re-tested in a browser in this round; their database tests pass.
