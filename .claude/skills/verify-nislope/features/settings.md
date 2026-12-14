# Settings

## Sub-features
- Profile: Name and a read-only email.
- Preferences: **Your currency** (a select; the first option, "Don't show another currency", clears it).
- Account: links to AI assistants (`/settings/ai`), Privacy policy and Delete account.
- **Undo changes** and **Save changes**, both disabled until something changes; success shows the toast "Settings saved."

## How to get to it (user POV)
The **Settings** link in the header, next to Sign out: a gear icon on phones, the word "Settings" on wide screens.

## Driving it with Playwright
- `node .claude/skills/verify-nislope/journeys/settings-currency.mjs mobile` checks the demo Name field is disabled, switches Your currency (USD, or GBP if USD is set), saves, checks `me { homeCurrency }`, then restores the old value through `updateProfile`.
- `getByRole('link', { name: 'Settings' })`, `getByLabel('Name')`, `getByLabel('Your currency')` then `getByRole('option', { name: /^USD/ })`, `getByRole('button', { name: 'Save changes' })`, `getByText('Settings saved.')`.

## Gotchas
- The demo account's name is locked: the field is disabled with the hint "The Demo account is shared, so its name can't be changed.", and the API refuses the change. Prove name changes with a fresh account from `/sign-up`, and say so in the report.
- Changing the currency changes the Expenses page (converted amounts, "Also in ..."), so always put it back.
