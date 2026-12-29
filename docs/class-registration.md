# Class accounts, approval and assigned ExamPrep work

How it works, how to put it live, how to go back. Teachers should read `class-registration-teacher-guide.md`.

## How it works

- A student account is an ordinary Supabase Auth user. Its address is a random UUID at `students.itcraftlab.invalid`, a domain that cannot receive mail. Students never see it. Supabase Auth stores the password hash. No password is in any table of ours, any log or the browser.
- The Edge Function `classroom` creates accounts, signs students in and resets passwords. It is the only code that holds the secret key. Email confirmation stays on for everyone else.
- `classroom.memberships` holds each student's status in each class: pending, approved, rejected, suspended, removed or blocked. `labs.class_members`, which every older feature reads, holds approved students only. A database trigger refuses anyone else, so homework links and older routes cannot go round approval.
- `public.classroom` is the one function signed-in people call. It checks that a teacher owns the class. Students cannot change their own status.
- Used codes are kept, so an old code still helps a student to sign in, but never to join.
- Guesses are limited. The answer is the same for a wrong password and a name that does not exist.
- Assigned papers use the existing assessment engine and question bank. No question is copied into the code.

## Files

| Part | Files |
| --- | --- |
| Database | `supabase/migrations/20270101090000_class_registration.sql`, `20270101090100_exam_assignments.sql` |
| Server function | `supabase/functions/classroom/index.ts`, `supabase/config.toml` |
| Rollback | `supabase/optional/rollback_class_registration.sql` |
| Joining and signing in | `src/auth/ClassAccount.tsx`, `src/auth/AuthGate.tsx`, `src/auth/auth.css` |
| Class management | `src/classroom/*`, `src/teacher/ClassHome.tsx`, `src/homework/*` |
| Assessments | `src/lessons/assessments/*`, `src/lessons/SetWork.tsx`, `TaskView.tsx`, `Pupil.tsx`, `Attempt.tsx` |
| Reports | `src/examprep/results/*` |
| Menus, settings, privacy | `src/platform.tsx`, `src/platform/Dashboard.tsx`, `src/platform/Privacy.tsx` |
| Tests | `scripts/review/*`, `src/tests/class-accounts.test.tsx` |

## Environment variable names

The website needs nothing new. It uses `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`, as now.

The server function reads these. Supabase sets the first three itself.

| Name | Use |
| --- | --- |
| `SUPABASE_URL` | Set by Supabase |
| `SUPABASE_SECRET_KEYS` | Set by Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Set by Supabase, used only if the one above is missing |
| `CLASSROOM_ACCOUNT_DOMAIN` | Optional. Replaces `students.itcraftlab.invalid` |
| `CLASSROOM_ORIGINS` | Optional. More site addresses that may call the function, separated by commas |

## Putting it live

Do this in order, out of school hours, and only once the owner has approved it. The database comes before the website.

1. Take a database backup.
2. Run the two migrations in order. Each stops without changing anything if a function it edits is not the version it expects. Existing classes keep automatic approval, and nobody registers again.
3. Deploy the `classroom` function with JWT checking off (`supabase/config.toml` sets this). The function does its own checks.
4. In Supabase, open **Authentication, Rate Limits** and turn on **IP address forwarding**. Without it, a whole class signing in at once can share one limit.
5. Leave the "password changed" notification email off, because class accounts have no inbox.
6. **Try one account.** Register a test student on the live project before announcing it. If Supabase refuses the `.invalid` address, set `CLASSROOM_ACCOUNT_DOMAIN` to a subdomain you own that has no mail set up.
7. Deploy the website.
8. Schedule the clean-up once: `select cron.schedule('classroom-retention', '15 4 * * *', 'select classroom.purge()');`

## Going back

1. Put the earlier website back in Netlify.
2. Run `supabase/optional/rollback_class_registration.sql`. It puts every changed function back and deletes nothing.
3. Leave the `classroom` function in place, or delete it. Without the database functions it can do nothing.

While rolled back, students with class accounts cannot sign in. Their accounts and work are kept. Classes with chosen students show that work to the whole class. Running both migrations again brings everything back.
