# Sign in

## Sub-features
- Explore with the demo account (one button, no password).
- Email and password (`demo@nislope.app` / `nislope-demo` after seeding).
- Create account (`/sign-up`), forgot password (`/forgot-password`), Continue with Google (needs `GOOGLE_OAUTH_CLIENT_ID`; not available here).

## How to get to it (user POV)
Open the site signed out: every page sends you to `/sign-in`. After signing in you land on Your trips (`/`), or `/welcome` for a new account.

## Driving it with Playwright
- Demo: `getByRole('button', { name: /demo account/i }).click()`, then wait for the URL to leave `/sign-in`. `signIn(page)` in `scripts/qa-lib.mjs` does this.
- Password: `getByLabel('Email').fill(...)`, `locator('input[autocomplete="current-password"]').fill(...)`, `getByRole('button', { name: 'Sign in', exact: true }).click()`. `signIn` uses this path when `QA_EMAIL` and `QA_PASSWORD` are set.
- Proof: the URL is `/`, the Your trips heading shows, and `s.gql('{ me { email } }')` returns the account.

## Gotchas
- The session is a cookie on the site's origin, so GraphQL calls must go through `http://localhost:5173/graphql` (the proxy), not port 4000.
