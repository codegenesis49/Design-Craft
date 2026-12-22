# Homework links, classes and pupil accounts

A teacher sets questions or lab activities, chooses when the link expires, and
sends `itcraftlab.uk/#/h/CODE` to pupils. Pupils sign in with their own account
(email, first name, last name), so work and marks appear by name.

| Who | Page |
| --- | --- |
| Teacher | `/teacher/classes`, `/teacher/assignments`, `/teacher/assignments/new` |
| Pupil | `/h/CODE`, `/dashboard`, `/dashboard/class`, `/dashboard/homework`, `/dashboard/classwork` (assignments), `/dashboard/whiteboards` |

## Rules

- **Expiry** uses the server's clock. After it nobody can start, save or hand
  in. Answers already saved are handed in automatically. If the teacher gives
  more time, that work opens again, except for pupils who have seen the answers.
- **Answers** never reach a pupil before results are out. `qbank.redact` removes
  them, and the teacher chooses when they show: at expiry, on hand-in, or on
  release. Questions are copied when homework is set, so later edits to the
  bank do not change it.
- **Marks**: objective questions are marked with ExamPrep's rules in the
  teacher's browser when the results page opens. Until then the pupil sees them
  as waiting. Written answers, and short answers the mark scheme does not
  recognise, wait for the teacher. A teacher's mark always wins. LogicCraft is
  marked again on the server. Other labs are marked in the pupil's browser, so
  the teacher's page says to treat those marks as a guide.
- **Not available for homework**: mind map (hierarchy) and practical design
  questions, and CodeCraft challenges.
- **Classes** use `labs.classes` and `labs.class_members`, shared with the
  Teaching Studio. A class member must be a confirmed, non-guest account.
- **Whiteboards** joined while signed in show on the pupil's dashboard until
  the session's storage time ends. Joining as a guest is unchanged.
- Everything goes through `public.homework(action, payload)`. The `homework`
  schema has no grants. A visitor may only ask for a link's title and expiry.

## Going live

1. Apply, in order, any of these not yet applied: `20261221100000`,
   `20261221160000`, the `20261222090000` question bank group, then
   `20261222110000_homework.sql`. Follow docs/question-bank.md for the order of
   the whole release.
2. Merge. If the homework migration has not run, the new pages say they are not
   available and the rest of the site works.
3. Schedule the clean-up once (work is deleted a year after its link expires):
   `select cron.schedule('homework-retention', '45 3 * * *', 'select homework.purge()');`
4. Check the email settings. Every pupil needs a confirmation email, so the
   project needs its own mail server (SMTP) and a rate limit above the size of
   a class. The built-in sender is only for testing.

## Checks

```
npx vitest run src/tests/homework.test.ts
node scripts/review/test-homework.mjs        # access rules and expiry
node scripts/review/homework.cjs             # browser journey, see its header
```
