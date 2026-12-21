# Settings

## Sub-features
- Profile: Name and a read-only email.
- Preferences: **Your currency** (a select; the first option, "Don't show another currency", clears it) and **Language** ("Same as this device (English)", English, עברית; saving switches the page and its direction at once).
- Account: links to AI assistants (`/settings/ai`), Privacy policy and Delete account.
- **Undo changes** and **Save changes**, both disabled until something changes; success shows the toast "Settings saved."

## How to get to it (user POV)
The **Settings** link in the header, next to Sign out: a gear icon on phones, the word "Settings" on wide screens.

## Driving it with Playwright
- `node .claude/skills/verify-nislope/journeys/settings-currency.mjs mobile` checks the demo Name field is disabled, switches Your currency (USD, or GBP if USD is set), saves, checks `me { homeCurrency }`, then restores the old value through `updateProfile`.
- `node .claude/skills/verify-nislope/journeys/settings-language.mjs mobile` picks עברית, saves, checks the page is `dir="rtl"` with the heading "הגדרות" and `me { language }` is HE, shoots Settings, Your trips and a trip's frame in Hebrew, reloads, then restores the old value and clears `localStorage['nislope.language']`.
- `getByRole('link', { name: 'Settings' })`, `getByLabel('Name')`, `getByLabel('Your currency')` then `getByRole('option', { name: /^USD/ })`, `getByRole('button', { name: 'Save changes' })`, `getByText('Settings saved.')`.

## Gotchas
- The demo account's name is locked: the field is disabled with the hint "The Demo account is shared, so its name can't be changed.", and the API refuses the change. Prove name changes with a fresh account from `/sign-up`, and say so in the report.
- Once Hebrew is saved every label is Hebrew ("שמירת השינויים", toast "ההגדרות נשמרו."): look things up by their Hebrew names after saving, and always put the language back.
- Changing the currency changes the Expenses page (converted amounts, "Also in ..."), so always put it back.
- Proposals, Members, AI assistants and what the API writes: `journeys/proposals-members-hebrew.mjs` opens those pages with `?lang=he`, checks a day plan has no English notes, and gets a Hebrew API error from Delete account (refused for the demo account, so nothing is deleted). The API answers in the `Accept-Language` the web and app send.
