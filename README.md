# DesignCraft — Design Lab (Phase 1 MVP)

A classroom-ready web app for OCR Cambridge National in IT (J836), Unit R050, Topic Area 1.
Two complete Design Lab modules — **Mind Maps** and **Flowcharts** — each with the full lesson
journey: Read and Learn → Check Your Understanding → Worked example → (mind-map type selection) →
Support level → Build → Checklist review → Justification → 10-question knowledge check with one
retry → printable evidence.

Part of the wider Craft suite: DesignCraft (plan) → FormCraft (build) → SystemCraft (configure) → CyberCraft (secure).

## Run it

```bash
npm install
npm run dev        # development server
npm test           # 34 unit + smoke tests (Vitest)
npm run build      # type-check + production build into dist/
npm run preview    # serve the production build
```

The production build in `dist/` is fully static — host it on any web server or open it through
`npm run preview`. Designed for school desktops/laptops in Chrome or Edge at 1366×768 and up.

## Architecture notes

- **React 18 + TypeScript + Vite**, canvases built on **React Flow** (`@xyflow/react`), flowchart
  auto-layout via dagre, mind-map auto-layout via a custom radial algorithm.
- **`src/data/dataService.ts`** is the storage abstraction: everything reads/writes `SavedRecord`
  objects (schemaVersion, studentId/classId/assignmentId placeholders, artifactData, checklist
  results, justification, first/retry scores, timestamps). Swap `LocalStorageDataService` for a
  database-backed implementation later without touching the editors. No personal data is collected.
- **`src/logic/`** holds pure, unit-tested validators (Library / Tunnel Timeline / Presentation /
  Flowchart), the quiz engine and layouts.
- **`src/content/`** holds all OCR-aligned teaching content and question banks.

## Not in this phase (by design)

Wireframes, Visualisation Diagrams and Mood Boards are shown as “Coming later” cards only.
No accounts, classes, homework or email invitations.

## Supabase Auth

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in a local
`.env.local` file or in the deployment environment before building.
Vite exposes both values in the browser bundle. Use the project's publishable
key and keep all privileged credentials out of Vite variables.

Enable Email and Confirm email in Supabase Auth. Set the site URL to the app's
origin and allow the exact app root URLs for development and deployment under
Redirect URLs. Email registration uses PKCE. Open the confirmation email in
the same browser, or sign in with the verified address and password afterwards.
Teacher and independent learner are profile labels only.

FormCraft Studio is bundled in public/formcraft and opens at /#/formcraft.
Set VITE_FORMCRAFT_URL only to override the launch link with an external HTTPS address.
FormCraft work stays in the open studio session. DesignCraft, FormCraft and SQLCraft
support guest use. The dashboard at /#/dashboard requires a verified email.
The public library at /#/projects links to the local manager at /#/designcraft/projects.
Existing DesignCraft editor links at /#/projects/:id are unchanged.

Projects, lessons, SQL progress and Studio databases stay on the device.
Each signed-in user has their own browser storage namespace. Existing unowned
data stays in the guest workspace. For shared computers, separate browser
profiles provide protection from direct inspection of browser storage.

### Email confirmation and redirects

- In Supabase Authentication → URL Configuration, use `https://itcraftlab.uk/`
  for Site URL. Allow the exact root of each trusted deployment that handles
  signups in Redirect URLs. A preview can only read a verifier created on
  its own origin. Do not use a hash route as the email redirect.
- Under the Email provider, enable email and password signup and Confirm email.
- In Authentication → Email Templates → Confirm signup, set the subject to
  **Confirm your ITCraft Lab email** and paste the HTML in
  [confirmation.html](supabase/templates/confirmation.html). Save the template.
  The Supabase-hosted confirmation URL must remain intact. The app lets the
  SDK verify the PKCE code before starting HashRouter.
- For students outside the Supabase project team, configure a production SMTP
  provider with a verified sender domain, sender name **ITCraft Lab**, and
  link tracking disabled. Check delivery and rate limits. Supabase's built-in
  email service is restricted to project team addresses.
- Account emails are sent through Supabase Auth. Keep GitHub repository
  notifications and Netlify deploy notifications on developer addresses only.
  Never add student addresses as deployment recipients or project team members
  to enable verification emails.
