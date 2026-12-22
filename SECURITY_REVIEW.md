# ITCraft Lab security review

22 December 2026. Reviewed version: `main` at `3b2e4e2`, the version live on itcraftlab.uk.
All changes are on the local branch `security/hardening-dec-22`.

**State:** the security migration was applied to the live database on 22 December 2026, after the owner approved it. The website changes are in a pull request and are not live until it is merged. The usage counts migration is not applied. During the review itself, production was only read.

## Summary

No way was found for a pupil, guest or stranger to read another person's work, become a teacher or open the answer keys of an exam that has not been released. The odd requests in the hosting logs are ordinary internet scanning. The paths checked (`/.env`, `/wp-login.php`) return "not found".

The most useful fixes are for classrooms:

1. **ITCraft Live allowed only 30 joins a minute from one school address.** A second class joining at the same time was refused.
2. **"Not found" answers for missing page files were cached for a year.** With no recovery for tabs left open during an update, a tool could stay broken in that browser.
3. **A whiteboard seat stayed in the browser**, so the next pupil at a shared computer opened the last pupil's board.

### Decisions needed from you

| Decision | Recommendation |
| --- | --- |
| Merge the pull request | Yes, after checking the free deploy preview. |
| Turn on usage counts (section 3.7) | Only when you are happy with the new privacy wording. Off until then. |
| Raise the sign-in limits in Supabase (section 5.3) | Yes, before several classes sign in together. |

Each finding below is marked **Confirmed** (reproduced, or read directly in the code or live settings). Section 8 holds recommendations, which are judgement rather than faults.

## 1. Existing security controls

These were checked and are working. They were left as they are.

| Area | What is in place |
| --- | --- |
| Data access | Whiteboard, Live, ExamPrep, labs, homework and question data sit in private schemas. Browser roles have no access to them. Every table has row level security. |
| Database functions | Browsers go through a small set of functions that check the caller. All fix their `search_path`. Their helper functions cannot be called from a browser. |
| Repository and live match | All live functions in the private schemas, and the main public ones, are the same as the repository. Three differ only in comments. |
| Teacher role | Comes only from a verified email plus a role set by an administrator. The sign-up form and profile edits cannot grant it. |
| Administrator role | A separate server-side flag, checked again on every call. |
| Guests | Can host temporary whiteboards and control only their own. They cannot host ITCraft Live, create classes or see teacher functions. |
| Answer keys | Stay on the server until release. None of the 597 questions is in the website files. |
| Storage | One bucket, for question pictures. Public to read, administrators only to upload, 2 MB, pictures only. |
| Realtime | Messages say only "something changed", on long random channel names. The data itself is fetched through the checked functions. |
| Credentials | Only the project address and the publishable key are in the site. Both are meant to be public. No secret key was found in the current files or in any of the 150 commits checked, including old branches. |
| Repository | GitHub secret scanning and push protection are on. Nobody has forked the repository. |
| Domain | `http://itcraftlab.uk` and `https://www` each reach the main address in one step. `http://www` takes two, which is normal when each step stays secure. No loops. HSTS is on for one year. |

## 2. Confirmed configuration issues

| # | Issue | Severity | Status |
| --- | --- | --- | --- |
| 1 | ITCraft Live: 30 joins a minute, and 15 wrong PINs in 10 minutes, for a whole school address | High (classroom) | Fixed, live |
| 2 | Missing `/assets/` files answered 404 with a one-year cache | High (reliability) | Fixed |
| 3 | No recovery when a tab needs a file that an update removed. The page went blank | High (reliability) | Fixed |
| 4 | Whiteboard seat offered to the next pupil on a shared computer without asking | Medium (privacy) | Fixed |
| 5 | Signing out while offline failed and left the pupil signed in | Medium (privacy) | Fixed |
| 6 | Join limits counted the first address in `x-forwarded-for`, which the caller can write. Someone could dodge a limit or use up a school's allowance | Medium | Fixed, live |
| 7 | `projects` and `project_artifacts` are live but unused. Any guest sign-in could store unlimited 2 MB rows and fill the 500 MB database | Medium | Fixed, live |
| 8 | No Content-Security-Policy, framing or permissions headers | Medium | Fixed |
| 9 | If an exam was reopened after release, a pupil who had started but not handed in could request the answer key. The site never makes this request | Low | Fixed, live |
| 10 | A guest host could raise the 40-pupil limit to 100 | Low | Fixed, live |
| 11 | Unverified and guest users could send teacher access requests, and declined users could resend at once | Low | Fixed, live |
| 12 | The older class-code function had no limit on guesses. The site uses the newer one, which has | Low | Fixed, live |
| 13 | The CyberCraft ransomware mission loaded fonts from Google, which sent pupils' addresses there | Low (privacy) | Fixed |
| 14 | Browser roles held TRUNCATE on some public tables. It cannot be reached through the web API | Low | Fixed, live |
| 15 | The `projects` migration is live but missing from the repository | Low | Reported |
| 16 | The ransomware mission asks for two sound files that were never added to the repository. The ringtone and phone call are silent | Not security | Reported |
| 17 | `react-router` 6 has published advisories, fixed only in version 7 | Low here | Reported (8.2) |

## 3. Changes implemented

### 3.1 Production build

- The build now fails if it contains an `.env` file, source map, source code, SQL or anything shaped like a secret key (`scripts/check-dist.mjs`).
- Source maps are switched off explicitly. They were already absent.
- Compatible package updates from `npm audit fix`.

### 3.2 Caching and missing files

- Each real file in `/assets/` gets its own one-year cache rule, written by the build into `dist/_headers`. A missing file matches no rule, so its 404 is not kept.

### 3.3 Recovery after an update

- If part of the site is missing, it is tried again. If it is still missing, only that part is replaced by a short message and the rest of the page stays.
- A whole page may refresh itself **once**, and only when a newer version is really published and no page reports unsaved work. It never refreshes when offline. It cannot loop.
- An unexpected error now shows a message and a way back instead of a blank page.

### 3.4 Security headers

The policy is enforced, because every tool was run with it. To try it without blocking anything first, rename the header to `Content-Security-Policy-Report-Only` in `netlify.toml`. Problems then appear in the browser console only.

| Where | Main rules |
| --- | --- |
| The app | Scripts only from this site. Connections only to this site and the database, including its live connection. No plug-ins. Only this site may frame it. |
| Python worker | May load only the Python runtime, from jsDelivr or this site. |
| SQLite worker | May load only its own file. |
| FormCraft frame | No network access at all. |
| CyberCraft missions | Inline scripts allowed here only, because each mission is one file. No network access. |

Inline styles stay allowed, because the diagram and code editors need them. Camera and microphone are kept available to this site for future activities, and the browser still asks the user. Location, payment, USB and screen capture are off.

### 3.5 Shared computers

- A refresh returns to the same whiteboard. A **new tab** asks "Are you Ada L?" first, for up to three hours.
- Signing out clears whiteboard seats, live-game seats, draft answers and the return page. So does a different account signing in.
- Signing out works offline.
- A guest host's temporary sign-in ends with "End session", or after 12 hours.
- Saved work is **not** deleted. It is stored under each account and opens only for that account.

### 3.6 Database (migration, applied 22 December 2026)

`20261222140000_security_hardening.sql` fixes issues 1, 6, 7, 9 to 12 and 14. It deletes no rows and drops no tables. Join limits become 600 a minute and 150 wrong codes in 10 minutes for one address, for both Live and Whiteboard.

It changes only the exact lines listed in the file. If a live function is not the version it expects, it stops without changing anything.

### 3.7 Usage summary (built, switched off)

A new **Usage** tab in Content management, for administrators only, with daily, weekly and monthly figures.

| Figure | How it is counted |
| --- | --- |
| Visitors (estimate) | A browser where someone clicked or typed, first time that day, week or month |
| Sessions, page views, tools opened | Added up in the browser and sent in one small message when the page is hidden |
| Automated | Sessions that say they are robots |
| No interaction | Sessions where nobody clicked or typed |
| Registered users, class sessions, completed work | Counted from existing records, with no extra writing during lessons |

- It stores totals only. There is no name, account, address, device id or page address. The message is sent without the person's sign-in.
- It keeps one date in the browser. UK rules allow this for statistics if people are told and can say no, so the privacy page gains a paragraph and a tick box. Browsers that send Global Privacy Control are not counted.
- A computer shared by five pupils counts as one visitor. Guest practice is not counted as "completed", because it never reaches the server.
- Robots that only request files, like the ones in your logs, never run the page. They appear only in the hosting logs.

## 4. Changes requiring manual Netlify configuration

**None are required.** The headers and cache rules are in the repository.

After the preview or deploy, run these three checks. The rules were tested on a local copy of Netlify's behaviour, not on Netlify itself.

```
curl -sI https://itcraftlab.uk/ | grep -i content-security-policy        # present
curl -sI https://itcraftlab.uk/assets/none.js | grep -i cache-control    # max-age=0
curl -sI https://itcraftlab.uk/assets/<a real file> | grep -i cache      # immutable
```

### Traffic protection on the Free plan

| Feature | On Free | Advice |
| --- | --- | --- |
| Automatic DDoS protection | Yes | Nothing to do |
| [Rate limiting](https://docs.netlify.com/manage/security/secure-access-to-sites/rate-limiting/) | 2 rules per project, per address | **Do not use.** A class loading the site looks the same as a flood from one address |
| [Firewall traffic rules](https://docs.netlify.com/manage/security/secure-access-to-sites/traffic-rules) | 2 rules, by address or country | Use only against a specific address that causes real trouble |

Sign-in, joining and uploads go straight to Supabase and never pass through Netlify, so Netlify rules cannot protect them. Their limits are in the database and in Supabase settings.

The scanning costs very little. [Netlify charges](https://docs.netlify.com/manage/billing/billing-for-credit-based-plans/how-credits-work/) 2 credits for 10,000 requests, and the 404 page is under 2 KB.

**Future AI marking:** call it from a server function, never from the browser. Limit it per signed-in teacher and per day, not per address, and set a spending cap with the AI provider.

## 5. Changes requiring Supabase

### 5.1 Migrations, in this order

1. `20261222140000_security_hardening.sql`. **Applied.** It works with both the current site and the new one.
2. `20261222150000_usage_counts.sql`. Only if you want usage counts. Then set `VITE_USAGE_COUNTS = "true"` in `netlify.toml`.

Checked after applying: one join with a wrong code was sent to the live site and an ordinary address was recorded, so each school is counted separately. To repeat the check, join a test whiteboard and run this. If it ever shows `unknown`, everyone shares one limit, so use the rollback in section 10.

```sql
select client, at from whiteboard.join_attempts order by at desc limit 1;
```

The `cf-connecting-ip` header it relies on is described in a [Supabase community report](https://github.com/orgs/supabase/discussions/34647), not in official documentation. This is why the check was made.

### 5.2 Optional clean-up

`supabase/optional/retention.sql` removes empty guest records after 30 days. It deletes data, so it is separate and needs your decision.

### 5.3 Dashboard settings (Authentication, Rate Limits)

[Supabase limits sign-ins per address](https://supabase.com/docs/guides/auth/rate-limits), so a whole school shares them. Current values were not visible to this review. The defaults are below.

| Setting | Default | Suggested |
| --- | --- | --- |
| Sign-ups and password resets | 30 in 5 minutes | 150 |
| Sign-in and session refresh | 150 in 5 minutes | 1,000 |
| Guest hosts | 30 an hour | 100 |
| Emails with the built-in sender | 2 an hour for the whole site | Connect an email service (SMTP). **A class cannot register without it** |

Leave CAPTCHA off. The site has no support for it, so turning it on would stop sign-in. Leaked-password checking needs the paid plan.

## 6. Features potentially affected

| Feature | What could change |
| --- | --- |
| Pages embedding ITCraft Lab (school VLE, Google Sites) | Will no longer show the site in a frame. Links still work. Tell me if a school does this |
| iPads older than iOS 16 | SQLCraft and CodeCraft may not start, because those browsers do not know the newer rule. Not tested |
| Any new outside service, font or script | Must be added to the policy in `netlify.toml` or it will be blocked |
| Joining a whiteboard in a new tab | One extra tap to confirm the name |
| Moving to another Supabase project | Its address must also be changed in `netlify.toml` |
| Reviving the December cloud-saving work | Needs its write access granted again (the line is in the migration) |

## 7. Regression test results

All tests used made-up people and throwaway local databases. The browser was Chrome only. Safari and Firefox were not tested.

| Check | Result |
| --- | --- |
| Type check, production build, build contents | Pass |
| Unit tests | 487 of 487 pass (18 new) |
| Database rules (12 scripts, 2 new) | Pass |
| 300 pupils joining whiteboards and 120 joining Live from one address | All join |
| 80 pupils working at once on local PostgreSQL | Pass. Slowest call 0.12 s |
| Every tool, dashboard and admin page with the new headers | 200 checks pass, nothing blocked |
| Tab left open during an update | Refreshes once, then explains |
| Rollback script | Restores the functions and their permissions exactly |

| Area | Covered by |
| --- | --- |
| Guests, pupils, teachers, administrators | Permission tests and browser checks as each role |
| Digital Whiteboard, ITCraft Live | Full teacher and pupil journeys |
| ExamPrep, Flashcards, homework, question bank | Full journeys, including a protected exam |
| LogicCraft, SystemsCraft, NetworkCraft, CodeCraft, SQLCraft, FormCraft | Full journeys |
| CyberCraft | Every mission opens. The firewall mission was run |
| DesignCraft, saved projects, files | Create, reopen, add a picture, export PNG and SVG |
| IoTCraft | Opens and draws in 3D. Its long journey was not run |

**Two old browser scripts still fail** (`labs-studio.cjs`, `networkcraft.cjs`). They fail at the same step on the current live version, because they look for buttons that have since changed. They need updating.

Test files changed: a timing race in the whiteboard test was removed, one labs test now expects the new message for a wrong code, and three older scripts had out-of-date test accounts.

Not tested: real email, Supabase's live connection service, and Netlify itself.

## 8. Outstanding recommendations

### 8.1 Worth doing soon

1. **Slow the whiteboard's background checking.** Pupils' browsers ask for updates every 3 seconds even when the live connection works. A class of 30 uses very roughly 100 MB an hour, against 5 GB a month on the free plan. That is about 50 class hours a month. Checking every 10 to 15 seconds while live messages work would cut most of it.
2. **Plan for 200 live connections.** The [free plan allows 200 at once](https://supabase.com/docs/guides/realtime/limits). Beyond that, boards should fall back to the 3-second check, which still works but uses more data.
3. **Decide on the public GitHub repository.** Anyone can read the original questions and answers there. You already have a card open for this.
4. **Connect an email service** for pupil sign-ups.

### 8.2 Later

- **Upgrade React Router to version 7.** The advisories cover links built from untrusted text and server rendering. This site checks its return links and does not render on a server.
- **Upgrade Vite and Vitest.** Their advisories affect developers' computers, not visitors.
- **Sign out after inactivity** on shared computers. Not added, because it could interrupt a long exam.
- **Teaching Studio's local practice classes** are kept in the browser for anyone who uses it. Move them to the account, or tell teachers to use invented names.
- **Set a retention period** for ExamPrep attempts and protected exams. The clean-up functions exist but are not scheduled.
- **Remove `dist/` and `tsconfig.tsbuildinfo` from git.** They are old build output.
- **Add the missing `projects` migration** to the repository, so it matches production.
- **Add the two missing sound files** to the ransomware mission.

## 9. Estimated recurring infrastructure costs

**These changes add no subscription and no monthly charge.**

| Item | Cost now | Effect of this work |
| --- | --- | --- |
| Netlify Free | £0. 300 credits a month, and the site **pauses** when they run out | One deploy, 15 credits. Previews are free |
| Supabase Free | £0. 500 MB database (18 MB used), 5 GB data a month | None from the security migration |
| Usage counts, if turned on | £0 | Usually 1 to 3 small messages per session, 12 at most. Around 10,000 short rows a year |

Netlify charges 20 credits for each GB. A first visit is very roughly 1 MB, so 1,000 new visitors use about 20 credits.

Only if you outgrow the free plans, and only with your approval: [Netlify Personal is $9 a month](https://www.netlify.com/pricing/) and [Supabase Pro is from $25 a month](https://supabase.com/pricing).

## 10. Rollback instructions

| To undo | Do this |
| --- | --- |
| The website changes | In Netlify, open Deploys, choose the previous deploy and select **Publish deploy**. It costs no credits |
| Only the content policy | In `netlify.toml`, rename `Content-Security-Policy` to `Content-Security-Policy-Report-Only`, then deploy. The two worker policies are in `vite.config.ts` |
| The security migration | Run `supabase/optional/rollback_security_hardening.sql`. It restores the earlier functions and deletes no data |
| Usage counts | Set `VITE_USAGE_COUNTS` to `"false"` and deploy |
| Usage counts, including the stored totals | Also run the SQL below |

```sql
select cron.unschedule('usage-roll');
drop function public.usage_ping(jsonb), public.usage_report(integer);
drop schema usage cascade;  -- deletes the totals
```

The website and the security migration do not depend on each other, so either can be undone alone.

## How to repeat the checks

```
npm test && npm run build
node scripts/review/test-hardening.mjs
node scripts/review/test-usage.mjs
```

The browser check is `scripts/review/security-headers.cjs`. Its first lines explain how to start it. No script contacts production.

### Sources

Netlify: [rate limiting](https://docs.netlify.com/manage/security/secure-access-to-sites/rate-limiting/), [traffic rules](https://docs.netlify.com/manage/security/secure-access-to-sites/traffic-rules), [headers](https://docs.netlify.com/manage/routing/headers/), [credits](https://docs.netlify.com/manage/billing/billing-for-credit-based-plans/how-credits-work/). Supabase: [auth limits](https://supabase.com/docs/guides/auth/rate-limits), [realtime limits](https://supabase.com/docs/guides/realtime/limits), [password security](https://supabase.com/docs/guides/auth/password-security), [pricing](https://supabase.com/pricing). UK rules on statistics storage: [summary of the ICO guidance](https://www.womblebonddickinson.com/uk/insights/articles-and-briefings/new-exceptions-non-intrusive-cookies-icos-updated-guidance-has).
