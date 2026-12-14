# ITCraft Lab classroom release

## What runs by default

The homepage, guest and independent workspaces, SQLCraft, FormCraft, guided projects and practice checks run without classroom services. The existing Supabase URL and publishable key remain the only required account settings. Leave VITE_FORMCRAFT_URL unset to use the integrated studio. Keep email confirmation enabled. Allow the production site root and the root with the query parameter `?recover=1` as password recovery destinations in Supabase. Email links must finish in the same browser profile.

The bundled FormCraft frame remains sandboxed. Preview runs local simulations. SQLite statements run only in a dedicated browser worker. The connection panel reads the learner’s saved databases and parameterises writes. Protected practice databases must first be duplicated. A saved connection targets one screen and one table per form. Retrieve loads the most recent row into mapped fields. Full application testing discards writes, so a subsequent retrieval reads the saved database, not a previous test insert.

Direct guest launches retain the existing browser workspace. For shared computers use **Create account → Guest** for an isolated temporary tab. End the session before handing the computer to another learner. Session storage capacity depends on the browser. Export important SQLite files. Account work and class designs are stored in a separate local namespace. Class recovery restores access to assignments and submitted progress, not local design files on another device. The separate cloud-saving branches are not part of this release.

## Classroom activation is intentionally off

No production migration or permissions change is part of the release. The classroom SQL file is outside automatic migrations. Do not turn on persistent pupil tracking before school approval and privacy arrangements. Use a staging project for review.

1. Agree on access, retention, deletion, lawful basis, safeguarding and the instructions for fictional nicknames. Only use fictional simulator inputs. Decide how to limit and monitor join attempts at the API boundary. Configure rate limiting before exposing the joining RPC publicly.
2. In a staging Supabase SQL editor apply [the optional schema](../supabase/optional/classroom.sql) once. Keep lab_private outside exposed schemas. Its tables have RLS and no client access. The security-definer RPC uses an empty search path. It checks the authenticated teacher against the confirmed account and administrator-managed app metadata on each privileged request.
3. Approve teachers individually using a trusted server-side Supabase Admin API. Merge `itcraft_role: 'teacher'` into **app_metadata**. Never put the service role key in the web app. The registration choice is only a request. Sign out and back in after approval.
4. Once approved for the target environment, grant execute on the single API function. Anonymous access is required for email-free class sessions. Teacher operations still require an approved teacher. Set `VITE_CLASSROOM_ENABLED=true` in that environment and rebuild.

```sql
grant execute on function public.itcraft_classroom(text,jsonb) to anon, authenticated;
```

The join code is server-generated. Each learner gets a separate private recovery code, shown once. The service stores hashes of the recovery code and eight-hour session credential. Resuming invalidates the old session. Rotate the class code to prevent new joins using the old code. Archive disables class access. Removal deletes that learner’s progress. Class records are not automatically purged. Configure a retention process before enabling the service.

Class submissions include task IDs, attempts, feedback, completion, timestamps, and for SQL exercises the submitted text and device-reported marks. These are formative results, not tamper-proof assessment. Submitted SQL is stored as text only. Projects report requirement and test summaries, not the database, credentials or full design. The monitor polls at 15-second intervals and displays the most recently submitted task. There is no background keystroke monitoring or public ranking.

## Verification and known differences

See the [screenshot index](review/README.md). Classroom accounts and records were created in an isolated development harness with a simulated Supabase session and in-memory PostgreSQL. Live email delivery, password recovery and production classroom authentication were not exercised. The referenced separate master prompt and visual reference images were unavailable. Layout checks used the supplied dimensions and captured browser pages. Responsive checks cover document width and sample panels, not a formal accessibility audit.

The Year 11 workbook uses the canonical 20-track, seven-field library and R&B. The eight SQL questions total 24. Automated checks cover 22 marks. The final explanation needs teacher review for two marks. The cinema theory response is separate. Programming tasks and the Design Tool workbook are excluded. Foundation and intermediate test plans are derived from the corresponding input checks. The advanced plans use the supplied cases. Where no verification was specified for Foundation, review before submit is an extension. The canteen time mask is entered as 00:00. Plan column names without spaces or punctuation. Retrieval checks compare output against current learner data and need suitable fictional records.

The original Mobile Registration preview and legacy tool URLs remain available. Multi-screen navigation uses an ordered list with move controls. A separate thumbnail overview and leaderboard are omitted. Technical tests check individual inputs. Use **Test full application** for isolated button actions and navigation. Project submission without an assigned class is local. Reports reuse the assignment monitor. Teacher review and live screens require the optional service. The SQL editor and mapping table scroll within their panels on smaller screens.

## Reproduce checks

Run from repository root with Node 24 and Chromium at /usr/bin/chromium. Browser scripts use fresh profiles. The classroom fixture intercepts only fixture.invalid. No real pupil accounts are needed.

```sh
npm ci
npm test
npm run build
npm ci --prefix scripts/review
mkdir -p /tmp/shots
node scripts/review/test-classroom.mjs
# In a separate terminal run npm run dev -- --port 4260 --strictPort
node scripts/review/workflows.cjs
node scripts/review/mobile.cjs
node scripts/review/project.cjs
node scripts/review/project.cjs --canteen
# For classroom checks run the following in another terminal
VITE_CLASSROOM_ENABLED=true VITE_SUPABASE_URL=https://fixture.invalid VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_developmentfixture npm run dev -- --port 4261 --strictPort
# Then in the original terminal
node scripts/review/classroom.cjs
```

## Revert

Revert the release merge commit with GitHub’s **Revert** action, then merge that reversal to main. The previous production revision was ae863e8. This restores the previous frontend without deleting browser projects. New artifacts remain on the device and older code cannot display all of them. If classroom services are ever activated, disable the build flag and revoke RPC execution separately. Do not drop classroom data as a side effect of a frontend rollback.

```sql
revoke execute on function public.itcraft_classroom(text,jsonb) from public, anon, authenticated;
```
