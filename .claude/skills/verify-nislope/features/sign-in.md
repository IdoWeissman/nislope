# Sign in

## Sub-features
- Explore with the demo account (one button, no password).
- Email and password (`demo@nislope.app` / `nislope-demo` after seeding).
- Create account (`/sign-up`, the same page with a Name field), forgot password (`/forgot-password`), Continue with Google (shown only when the API has `GOOGLE_OAUTH_CLIENT_ID`; not available here).

## How to get to it (user POV)
Open a private page signed out: it sends you to `/sign-in?next=<that page>`. Seven pages are public: `/sign-in`, `/sign-up`, `/forgot-password`, `/reset-password/:token`, `/join/:token`, `/privacy` and `/delete-account`. After signing in you go to `next`, or to Your trips (`/`); a new account without `next` goes to `/welcome`.

## Driving it with Playwright
- `node .claude/skills/verify-nislope/journeys/sign-in.mjs mobile` opens `/settings` signed out, checks the redirect, signs in with email and password, and checks it lands on `/settings` with `me { email }` = the demo account.
- Demo button: `getByRole('button', { name: /demo account/i }).click()`, then wait for the URL to leave `/sign-in`. `signIn(page)` in `scripts/qa-lib.mjs` does this.
- Password: `getByLabel('Email')`, `locator('input[autocomplete="current-password"]')`, `getByRole('button', { name: 'Sign in', exact: true })`.

## Gotchas
- The session is an httpOnly cookie on the site's origin, so GraphQL calls must go through `http://localhost:5173/graphql` (the proxy), not port 4000.
