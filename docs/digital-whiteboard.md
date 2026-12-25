# Digital Whiteboard

Live classroom mini-whiteboards for diagnostic questioning.
Tagline: Think. Respond. Discuss. Improve.

## Routes

| Route | Who | What |
| --- | --- | --- |
| `/whiteboard` | everyone | Landing page: Create Whiteboard, Join Whiteboard; teachers also see recent sessions |
| `/whiteboard/join` | pupils (guest or signed in) | Code + name, then the pupil whiteboard |
| `/teacher/whiteboard` | teachers | Create a session, recent sessions, delete records |
| `/teacher/whiteboard/host/:id` | teachers (full screen) | Live teacher dashboard |
| `/teacher/whiteboard/project/:id` | teachers (full screen) | Classroom display for the projector |
| `/teacher/whiteboard/report/:id` | teachers | Session record (printable) |

Entry points: the "Whiteboards" button in the site header (opens
`/whiteboard`, where pupils join and teachers create), the teacher sidebar and
a card on the teacher dashboard.

## The teacher's screen

- **New question** has two sources: "Write my own" and "Question bank". The
  bank is the same one ExamPrep and lessons use, read through the teacher-only
  `lessons` function (`bank` and `question`), so no question text is in the
  app. `bank.ts` fits a question to a board: choice becomes tiles; several
  right answers become letters to write; short and written answers bring their
  model answer; a scenario goes in front of the question. Tables, matching,
  labelling and questions with pictures are left out. Guests who host write
  their own.
- **Opening a pupil's board** shows it full size, like the pupil's own screen,
  with the marking tools beside it, and follows live writing. There is no side
  panel. Ticking boards offers a follow-up for all of them.
- **Show to class** puts the class screen on every pupil's device or in a
  window for the projector, and sets what it includes.
- Lock, clear, hide answers and the extension challenge are under **More**.

Checks: `scripts/review/whiteboard-bank.cjs` and `scripts/review/whiteboard.mjs`.

## Architecture

Same pattern as ITCraft Live:

- Migration `supabase/migrations/20261216090000_digital_whiteboard.sql`
  creates the private `whiteboard` schema (not exposed through the Data API).
  RLS is enabled with no client policies; the only entry point is
  `public.whiteboard(action, payload)`, a `SECURITY DEFINER` function with an
  empty search path that checks the caller on every request.
- Teachers are identified by `public.is_teacher()` (existing teacher
  profiles). No new auth system.
- Pupils join with a six-digit code and a name. The server returns a random
  token; only its SHA-256 hash is stored. The display name is never an
  identity. A signed-in pupil who rejoins gets their existing board back.
- Tables: `sessions`, `participants`, `questions`, `answer_keys` (kept apart
  from questions), `rounds` (each Clear Boards / new question / follow-up is a
  round), `round_recipients` (follow-up audience), `responses` (one row per
  pupil, round and attempt; drafts are updated in place, not per keystroke),
  `feedback`, `join_attempts`.
- Real time: after each change the function sends a small broadcast with
  `realtime.send(..., private => false)` on an unguessable channel name (one
  for the class, one for the teacher). The message carries no classroom data;
  clients only re-fetch their own state through the function. Clients also
  poll (teacher every 2 s, pupils every 3 s), so a missed message or a
  blocked WebSocket costs at most one interval. Pupil drafts are saved at most
  every 1.2 s. Connection status comes from `last_seen`.

## Security rules enforced by the server

- Only teachers create sessions; a teacher can only read or control their own.
- Pupils get only: the current published question, their own response and
  feedback, and the model answer once it is revealed (or per reveal policy).
  Draft questions, answer keys, other pupils' answers and assessment labels
  never reach a pupil.
- Submissions are refused for closed rounds, locked boards, ended or expired
  sessions, removed pupils, pending (unapproved) pupils, and follow-ups not
  addressed to that pupil. A late write for an old question is refused, never
  attached to the new one.
- Repeated submit clicks or retries are acknowledged once (idempotent).
- Revisions create a new attempt; the original is never overwritten.
- Projection is anonymous by default and never includes feedback or
  assessments.
- Multiple choice (migration `20261216120000_whiteboard_multiple_choice.sql`):
  2 to 6 options, each with a "correct" tick and an optional explanation.
  Correct ticks and explanations live in `answer_keys.option_keys`, never in
  `questions`. Before reveal pupils get only the option texts; after reveal
  each pupil gets the correct options and only the explanation for the
  option they chose. The teacher sees an automatic correct/incorrect chip
  (labelled "auto") once an answer is submitted.
- Live writing is the default for new sessions; pupils are told their board
  is visible as they type and may be shown to the class without their name.
  The teacher can put any visible board on the display, submitted or not.
- "Show on pupils' screens" pushes the class display (question, options,
  chosen boards, and the answer and per-option counts once revealed and
  "Include the model answer" is on) to every pupil's device. It is the same data as
  the projector minus the join code; it is not a screen share.
- Timer (migration `20261216150000_whiteboard_timer.sql`): each round can
  carry a countdown (`timer` action: start, add, stop). Every screen shows
  the time of day and the countdown, corrected for the device clock with the
  server time. Past zero it turns red and shows the overrun (e.g. -0:12).
- Extension challenge (`extension` action): a follow-up round, question
  origin `extension`, sent to pupils whose latest answer was submitted
  before the timer ended (or to every pupil who submitted, with no timer).
  Pupils see follow-ups and extensions beside their original board.
- From this migration on, `public.whiteboard` is a small dispatcher for new
  actions; everything else goes to `whiteboard.core` (not callable by
  clients).
- Join rate limits per network address: 200 attempts a minute and 60 failed
  attempts per 10 minutes (a school can share one address).
- Pupil text is stored as typed (control characters removed, length capped)
  and rendered as plain text by React. Nothing pupils type is executed.

## Manual configuration

1. **Apply the migrations** (need approval for production):
   `supabase/migrations/20261216090000_digital_whiteboard.sql` (applied
   2026-12-16), `20261216120000_whiteboard_multiple_choice.sql` (applied
   2026-12-16) and `20261216150000_whiteboard_timer.sql`.
2. **Realtime public channels.** In Supabase, Realtime settings, keep
   "Allow public access" on so the browser can listen for the change
   messages. If it is off, the app still works by polling.
3. **Retention.** Schedule the clean-up so responses are not kept
   indefinitely (default 30 days after a session ends, set per session):
   `select cron.schedule('whiteboard-retention', '30 3 * * *', 'select whiteboard.purge()');`
4. No new environment variables.

## Checks

```
npm ci --prefix scripts/review
node scripts/review/test-whiteboard.mjs            # server rules on PGlite
# Real PostgreSQL (throwaway database is created and dropped):
PGURL=postgres://postgres@localhost:5432/postgres node scripts/review/load-whiteboard.mjs
PUPILS=90 PGURL=... node scripts/review/load-whiteboard.mjs
# Browser check, dev server on 4260 with the fixture Supabase URL:
VITE_SUPABASE_URL=https://fixture.invalid VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_developmentfixture npm run dev -- --port 4260 --strictPort
PGURL=... CHROME=/usr/bin/google-chrome node scripts/review/whiteboard.mjs
```

## Phase 1 scope

Done: homepage and dashboard integration, teacher-only creation, six-digit
codes with copy code, copy link, QR code and join instructions, lock session,
end session, approval/rename/remove, guest pupil identity, real-time grid
with connection, writing and submission status, Quick Whiteboard, published
questions, free text with code formatting, Show My Answer, Live Writing,
Show Me, lock and unlock, clear for a new round, model answer and explanation,
three reveal policies, private feedback, request revision with original kept,
individual and selected-group follow-ups with probing templates, anonymous
projection with side-by-side responses, session history and printable report,
reconnection and refresh recovery, layouts (auto, 3 to 6 columns), compact
and expanded views, collapsible panel, light and dark modes.

Not yet: timers, question bank and saved sets, multiple choice and other
response types, specialist SQL/Python/drawing boards, misconception tags and
analytics, CSV export, self-paced mode, integrations with the other labs
(Phases 2 to 5).
