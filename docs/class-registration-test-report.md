# Test report: class accounts and assigned ExamPrep work

29 December 2026. Branch `feature/class-registration`. Only made-up accounts were used. Nothing was run against the live project except read-only checks of its structure.

**Real Auth** is Supabase Auth and the server function, running on a test machine. **Database** is every migration applied to an empty test database. **Browser** is Chrome using the site against real Auth.

| # | What was tested | Real Auth | Database | Browser |
| --- | --- | --- | --- | --- |
| 1 | Registering without an email address | Pass | Pass | Pass |
| 2 | Automatic approval | Pass | Pass | Pass |
| 3 | Manual approval | Pass | Pass | Pass |
| 4 | Rejected student | | Pass | Pass |
| 5 | Two students with the same name | Pass | Pass | |
| 6 | Wrong password | Pass | Pass | Pass |
| 7 | Forgotten password | Pass | Pass | Pass |
| 8 | Closed registration | Pass | Pass | Pass |
| 9 | Expired invitation | Pass | Pass | |
| 10 | New class code | Pass | Pass | Pass |
| 11 | Removing a student | Pass | Pass | Pass |
| 12 | Suspending and restoring | Pass | Pass | Pass |
| 13 | More than one class | Pass | Pass | |
| 14 | Another computer | Pass | | Pass |
| 15 | Completing Quick Marks | | Pass | Pass |
| 16 | Teacher views one student's Quick Marks | | Pass | Pass |
| 17 | Assigning a full paper | | Pass | Pass |
| 18 | Submitting an assessment | | Pass (full paper) | Pass (Quick Marks test) |
| 19 | Teacher views individual answers | | Pass | Pass |
| 20 | Other classes and teachers refused | | Pass | |
| 21 | Teachers and independent learners as before | Pass | | Pass |
| 22 | Guests as before | Pass | | Pass |

Also passed: 32 students registering at the same moment from one address; password guessing stopped after ten tries; no password or reset code in any table or log; rollback, then running the migrations again; the older homework journey and the 14 teacher journeys.

- Type check and production build: pass. The build check found no secrets.
- Unit tests: 78 of 79 files passed in the full run. The five new tests were added afterwards and pass.

## Known failures that are also on the current main branch

- `guest-session.test.tsx`: one test expects an older heading on the guest dashboard.
- `scripts/review/test-quick-marks.mjs` and `test-teacher-workspace.mjs`: they run old migrations over newer ones and stop.

## Not tested

- The hosted Supabase project. It must accept the `.invalid` address. Try one account before announcing it.
- A real class on school computers, and Safari.
- On a phone, wide table questions scroll sideways, as they already do in ExamPrep.
