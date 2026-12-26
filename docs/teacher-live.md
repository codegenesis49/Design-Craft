# Teacher accounts, FormCraft backend and ITCraft Live

## Database migrations (not yet applied to the live project)

Apply in order with the Supabase CLI or the SQL editor:

1. `supabase/migrations/20261214090000_teacher_profiles.sql`: `public.profiles`,
   teacher onboarding trigger, `public.is_teacher()`, teacher access requests.
2. `supabase/migrations/20261214100000_itcraft_live.sql`: private
   `itcraft_live` schema and the single `public.itcraft_live(action, payload)`
   function.
3. `supabase/migrations/20261214100100_itcraft_live_seed.sql`: qualifications,
   the OCR J277 topic tree and 37 original practice questions saved as
   **drafts awaiting review**. Nothing is published by the seed.

## Manual configuration

- **Content reviewers.** Platform drafts are published only by a content
  reviewer: `insert into itcraft_live.content_admins values ('<user id>');`.
  Teachers can also review a draft and add a published copy to their own bank
  without a reviewer.
- **Retention.** Schedule the clean-up (games and players older than 30 days):
  `select cron.schedule('itcraft-live-retention', '15 3 * * *', 'select itcraft_live.purge()');`
- **Teacher approval for existing learners.** See the comments at the end of
  the teacher profiles migration.
- **Auth.** Add `https://itcraftlab.uk` to the redirect URLs for email
  confirmation and password reset. Leaked password protection is currently
  off in Supabase Auth; turn it on under Authentication, Passwords.

## Security model

- Roles come from `public.profiles`, written only by the trigger and by
  administrators. Later edits to `user_metadata` never change a role.
- ITCraft Live tables have RLS enabled and no client policies. All access
  goes through `public.itcraft_live`, which checks the caller on every call.
- Answers are never sent to students before the reveal; scoring and
  deadlines use the server clock (1.5 second grace for network delay).
- Students join with a PIN and a nickname only. The server issues a random
  participant token and stores only its SHA-256 hash. Joins are rate limited.
- Learner SQL runs only in the browser (SQLite in a web worker), never on the
  production database.

## FormCraft script (ITCraft Script)

A restricted Python-style language run by an interpreter in
`src/learning/formcraft/script.ts`: no `eval`, `Function`, imports, classes or
attribute access outside the documented objects (`form`, `db`, `session`,
controls by identifier). Limits: 5,000 steps, 3 seconds, 20,000 characters of
source. Database calls are parameterised and validated against the learner's
own SQLite schema. The language reference is in the Backend tab.

## Checks

```
npx vitest run
node scripts/review/test-teacher.mjs          # profiles and RLS on PGlite
node scripts/review/test-live.mjs             # ITCraft Live rules on PGlite
# with the dev server on port 4260 (see docs/classroom.md for env values):
CHROME=/usr/bin/google-chrome node scripts/review/formcraft-backend.cjs
CHROME=/usr/bin/google-chrome node scripts/review/live.mjs
CHROME=/usr/bin/google-chrome node scripts/review/project.cjs [--canteen]
```

## Game feel: characters, sound and streaks

- `src/celebrate/` holds what ITCraft Live and SQLCraft share: streak rules
  (`streak.ts`), sounds and tunes (`sound.ts`, all played with Web Audio, no
  files), confetti, and Ember the 3D flame (`flame3d.ts`, loaded on demand
  with a drawn version where WebGL is unavailable).
- Pupils' streaks are counted on their own device and the teacher's screen
  works them out from the existing `report` action. Streaks never change the
  points.
- Pupils build a character in the lobby: 16 characters, 10 colours, 10 hats, 8
  name fonts and 8 moves (`src/live/look.ts`). A look is five small numbers,
  so nothing a pupil types or uploads reaches the big screen. The last look is
  kept on the device. `characters3d.ts` holds the models and moves;
  `troupe.ts` draws every character on a page with one 3D context.
- Pupils start as one of 14 heroes, original fighters and superheroes made for
  this site (`heroes.ts`, files in `public/heroes`, how they were made in
  `scripts/avatars/README.md`). They pick a hero, a colour for the suit or the
  hero's own colours, a power, a move and lettering. The server accepts five
  whole numbers from 0 to 63 and does not know what they mean, so heroes use
  the character numbers from 16 up (`asHero`, `heroOf`) and a power uses the
  number of a hat. No migration was needed. Only the heroes on screen are
  fetched, and a portrait (`hNN.webp`) stands in until each one is ready or
  where 3D is not available. There are no weapons and nobody is hit.
- Capes, scarves and long hair swing by themselves (`cloth3d.ts`), and powers
  burn in the hands and flare up in a move (`powers3d.ts`).
- The join page and the lobbies stand in a 3D hall drawn with CSS only
  (`Arena.tsx`), so it needs no graphics card.
- Characters act (`pose` in `characters3d.ts` and `heroes.ts`): think, look at the answer under
  the pointer, worry when five seconds are left, hope, cheer, and be sad for a
  moment before picking themselves up. `run` is there for other games.
- Streaks light a fire round the character (`flames3d.ts`): orange from 2, blue
  from 5, cosmic from 10.
- Full-screen celebrations (`Gift.tsx`, `gifts3d.ts`; the rules are in
  `gifts.ts`): rocket at 3 in a row, dragon at 5, galaxy at 10, 15 and so on,
  treasure for the winner. They play on the pupil's screen, and once per
  question on the teacher's screen when the leaderboard is switched on. They
  last under five seconds, take no taps and are off with "reduce motion".
- `supabase/migrations/20261226090000_live_characters.sql` stores the look and
  shares it with the teacher's screen. It also holds the new score back until
  the reveal. Until it is applied, the teacher's screen gives each player a
  character worked out from the nickname and plain name lettering.
- The PIN box accepts a pasted code with spaces, or a whole join link.
- Sound starts on for the teacher's screen and off for pupils. Each choice is
  remembered on that device.
- SQLCraft keeps `sqlcraft.streak.v1` with the learner's other local progress.
  A wrong submission ends the run. Weekends do not break the day streak.
- With "reduce motion" on, Ember and the characters are still pictures and
  there is no confetti.

```
CHROME=/usr/bin/google-chrome node scripts/review/live-streaks.mjs
CHROME=/usr/bin/google-chrome node scripts/review/live-class.mjs   # 32 players; BEFORE=1 leaves the migration out
CHROME=/usr/bin/google-chrome node scripts/review/sql-streaks.cjs
```
