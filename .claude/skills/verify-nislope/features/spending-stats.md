# Spending stats

## Sub-features
- A **Spending stats** card (region "Spending stats") under the stat tiles on the Group tab, above the list. Collapsed by default; its header is one button (`aria-expanded`) reading "Spending stats" · "Most on Transport, 39%".
- Open: "€N in all" (plus "≈ ₪…" with a home currency), then a 44px button per category, biggest first, each reading "Food €420.00 42%" (bar `aria-hidden`). Numbers come from `trip.expenseSummary.stats { total byCategory { category amount percent } }`; `stats.total` equals Trip total (settlements out, left-out-of-budget expenses in).
- Tapping a bar sets the list's category filter (`aria-pressed="true"`, the "N of M · €…" line appears); tapping it again clears it.
- Open or closed is remembered per device in `localStorage` key `nislope:spending-stats` (`open` / `closed`), one choice for every trip. `?stats=open` opens it without changing that (PR screenshots use it).
- The **Mine tab** has the same card under its stat tiles, counting the viewer's **My share** (personal expenses whole plus their share of shared ones) from `trip.mySpending.stats`; its total equals "My trip". Tapping a bar filters My expenses (the "N of M" line appears). Nobody's personal expenses show in another member's stats or on Group.
- Hidden while the tab has no spending.

## How to get to it (user POV)
Open a trip, **Expenses** (`/trips/:tripId/expenses`), and tap **Spending stats** under the totals. For Mine, pick the **Mine** tab first (`?tab=mine`, or `?tab=mine&stats=open` to open it).

## Driving it with Playwright
- `node .claude/skills/verify-nislope/journeys/spending-stats.mjs mobile|desktop` clears the stored choice, checks the collapsed line against the API's top category (Transport in the seed, thanks to the €640 flight), opens it and checks every bar's amount and percent against the API, reloads to prove it stays open, taps **Food** and proves the list is filtered, closes it, then proves `?stats=open` opens it without changing the remembered (closed) choice. Then it opens `?tab=mine&stats=open`, checks every Mine bar against `mySpending.stats` (total = My trip), taps **Other** (Ido's personal souvenirs in the seed) and proves My expenses shows only Other.
- Locators: `getByRole('region', { name: 'Spending stats' })`, inside it `getByRole('button', { name: /Spending stats/ })` and `getByRole('button', { name: /^Food/ })`.

## Gotchas
- The category pills under the list also have "Food" buttons: scope bar locators to the section.
- The seed's categories: Transport (incl. the left-out flight), Stay, Food, Activities. Today is always day index 2 of the 6-day demo trip.
