# Settings

## Sub-features
- Name and Your currency (`/settings`).
- AI assistants (`/settings/ai`).

## How to get to it (user POV)
The gear icon in the header, next to Sign out.

## Driving it with Playwright
- `page.goto(`${s.base}/settings`)`, then `getByLabel('Name')` and `getByLabel('Your currency')`; save with the form's button and wait for the toast.
- Proof: `s.gql('{ me { name homeCurrency } }')` shows the new values. Put the old values back afterwards.

## Gotchas
- The demo account's name is locked (it stays "Ido" for portfolio visitors). Prove name changes with a fresh account from `/sign-up`, and say so in the report.
