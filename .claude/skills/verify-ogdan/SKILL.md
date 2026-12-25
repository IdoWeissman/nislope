---
name: verify-ogdan
description: Drive the real Ogdan web app (React site + API + Postgres, seeded demo account) in a headless browser to prove a feature works end to end, with screenshots and a JSON report as evidence. Use after changing a web screen or an API behaviour a screen shows, before saying "it works". The phone app is covered by the Mobile smoke test in CI, not here.
---

# Verify Ogdan

You prove a feature by using the website the way a person would: sign in, click through it, and check what changed on screen and in the API. Everything here was run end to end in a cloud container on 2026-12-14, every journey included.

**Surfaces.** The website (`apps/web`, port 5173) is the one this skill drives. It talks to the API (`apps/api`, port 4000) through Vite's proxy. The phone app (`apps/mobile`) needs an Android emulator; CI's Mobile smoke test drives it with Maestro (`apps/mobile/.maestro/smoke.yaml`) and posts screenshots on the PR. Don't try to drive the phone app from this skill.

**Isolation.** One instance per machine: the ports are fixed (the website's proxy always points at API port 4000). `up.sh` refuses to start when 4000 or 5173 is taken. On Ido's PC those ports are often his own `pnpm dev`: never stop it. Ask, or drive his instance only if he says so.

## Launch

1. Database.
   - Cloud container (no Docker): `.claude/skills/verify-ogdan/scripts/db-cloud.sh`. It installs pgvector if needed, starts PostgreSQL 16 and creates user and database `ogdan`.
   - PC with Docker: `pnpm db:up`.
   - Another database: export `DATABASE_URL` first. Never read `.env` files.
2. App: `.claude/skills/verify-ogdan/scripts/up.sh`. It installs dependencies if missing, generates the Prisma client and GraphQL types, migrates, seeds the demo account, starts the API and the website, and waits until the sign-in page and `/graphql` both answer through port 5173. Ready prints `Ogdan is up`. Logs and PID files are in `qa-output/verify/run/`. It takes about 30 seconds from an installed checkout.

`up.sh` sets defaults the app needs to start without outside services: `JWT_SECRET` (a throwaway), `STORAGE_DRIVER=memory` (uploaded files live in memory; the app's own default is S3) and `PLACES_DRIVER=demo` (place details from fixed data, on branches whose API has that driver). Override any of them by exporting it first. Destination suggestions in the New trip dialog come straight from Open-Meteo's geocoding API: in a sandbox without internet they never appear, but typed text is accepted.

## Doctor

`.claude/skills/verify-ogdan/scripts/doctor.sh` is read-only. It checks that the API and website processes this skill started are alive, `/health` answers, the website serves `/sign-in`, GraphQL answers through the proxy, and the demo account can sign in. It prints the checked-out commit. Exit 0 means the instance is worth driving. Run it first whenever anything looks off.

## Drive

Write journeys in Node with Playwright (already installed; `require('playwright')` works and needs no browser download in the cloud container). Start from `scripts/session.mjs`:

```js
import { openSession } from '../scripts/session.mjs'; // path from journeys/
const s = await openSession({ run: 'my-feature', viewport: 'mobile' }); // or 'desktop'
await s.page.goto(`${s.base}/trips/${tripId}/expenses`);
await s.shot('01-before');                           // evidence screenshot
const data = await s.gql('{ trips { id name } }');   // the API, with the page's own session
s.note('stored', data);                              // goes into the report
await s.close('pass');                               // report.<viewport>.json
```

`openSession` launches Chromium with visible scrollbars (`scripts/qa-lib.mjs`), signs in with the demo account (the "Explore with the demo account" button), and records page errors and console errors as problems. Pass `signedIn: false` to start signed out.

Rules for selectors:
- Use roles and labels: `getByRole('button', { name: 'Add expense' })`, `getByLabel(/^Amount/)`, `getByLabel('Expense list')`. If you can't reach a control that way, report it as an accessibility problem.
- Some fields carry the same label twice (a hidden file input and a textarea both named "Confirmation email"; a combobox and its list both named "Destination"). Name the role: `getByRole('textbox', { name: 'Confirmation email' })`, `getByRole('combobox', { name: 'Destination' })`.
- Many lists render twice, a phone layout and a desktop table, and CSS hides one. Add `.filter({ visible: true })` to any locator inside such a list.
- Get ids from the API (`s.gql('{ trips { id } }')`), not from URLs you guessed.

Ready-made journeys in `journeys/` (run from the repo root):

| Journey | Command |
|---|---|
| Sign in with email and password from a private page | `node .claude/skills/verify-ogdan/journeys/sign-in.mjs mobile` |
| Create a trip, then delete it | `node .claude/skills/verify-ogdan/journeys/create-trip.mjs mobile` |
| Add, list and delete an expense | `node .claude/skills/verify-ogdan/journeys/add-expense.mjs mobile` |
| Add a trip category from the expense form, rename it, delete it | `node .claude/skills/verify-ogdan/journeys/trip-categories.mjs mobile` |
| Import a booking from pasted email text, then delete it | `node .claude/skills/verify-ogdan/journeys/import-booking.mjs mobile` |
| Add, edit, move and remove an itinerary activity, with Undo | `node .claude/skills/verify-ogdan/journeys/edit-activity.mjs mobile` |
| Plan an activity for the morning or evening, then for an exact time | `node .claude/skills/verify-ogdan/journeys/part-of-day.mjs mobile` |
| Directions for the day and for each travel row (links to Google Maps) | `node .claude/skills/verify-ogdan/journeys/day-directions.mjs mobile` |
| Say in or out on an activity, and filter with My plans | `node .claude/skills/verify-ogdan/journeys/whos-joining.mjs mobile` |
| Change Your currency in Settings, then put it back | `node .claude/skills/verify-ogdan/journeys/settings-currency.mjs mobile` |
| Switch the language to Hebrew (right to left), then put it back | `node .claude/skills/verify-ogdan/journeys/settings-language.mjs mobile` |
| Overview and Expenses in Hebrew (one page view, nothing saved) | `node .claude/skills/verify-ogdan/journeys/overview-expenses-hebrew.mjs mobile` |
| Bookings and Itinerary in Hebrew (one page view, nothing saved) | `node .claude/skills/verify-ogdan/journeys/bookings-itinerary-hebrew.mjs mobile` |
| Proposals, Members, AI assistants and API messages in Hebrew (nothing saved) | `node .claude/skills/verify-ogdan/journeys/proposals-members-hebrew.mjs mobile` |

Each takes `mobile` (390×844) or `desktop` (1440×900), prints PASS or FAIL with the evidence folder, and exits 1 on a failure or any page or console error.

`features/README.md` lists the features and how to drive each one. Add a journey file when you prove a feature that has none.

## Evidence

Evidence goes to `qa-output/verify/<run>/` (gitignored): numbered screenshots `NN-step.<viewport>.png` and `report.<viewport>.json` with the verdict, the steps, the values you noted and any page or console errors.

A proof must:
- go through the real user path in the UI, not a test-only endpoint or a direct database write;
- capture the action and the resulting state: a screenshot of the filled form or the click, then one of the result, scrolled into view;
- check the side effect in the API too (the row exists with the right amount), not just the screen;
- look at the screenshots with the Read tool before calling it a pass;
- leave the demo data as it was: delete what the journey created, also after a failure (see the `finally` block in `add-expense.mjs`).

Mocks only exist where the app already isolates an outside system (`STORAGE_DRIVER=memory`, `PLACES_DRIVER=demo`). Exchange rates, AI imports and email are off or empty without their keys; a feature that needs them can't be proved here, so say so.

## Cleanup

`.claude/skills/verify-ogdan/scripts/down.sh` stops the API and website that `up.sh` started, by PID and their child processes (never by name), and reports whether 4000 and 5173 are free. It keeps `qa-output/verify/<run>/` and the logs. The cloud container's PostgreSQL can stay running; `service postgresql stop` if you need it gone. Run `down.sh` after every failed attempt too.
