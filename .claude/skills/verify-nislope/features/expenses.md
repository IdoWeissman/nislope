# Expenses

## Sub-features
- Add expense dialog: Amount, Paid in (currency), Description, Paid by, Category, Split method.
- Edit (`Edit <description>`) and delete (`Delete <description>`, then confirm **Delete** in "Delete expense?").
- Summary: Your balance, Trip total, You paid; Budget card with Left today; Settle up; Balances.
- Home currency ("Also in ILS" / "Your currency").
- Filters above the list: **Search expenses** (with **Clear search**), a whose-expenses select ("Everyone's expenses"), category pills starting with **All**, and **Clear filters**.
- Leave out of budget: a switch row (`getByRole('switch', { name: 'Leave out of budget' })`) at the end of the form; such rows wear a "Not in budget" pill. They count in Trip total, balances and Settle up, not in the Budget card. The seed's "Flights to Lisbon" (Maya, €640, day 0) is one.
- Who can do what: adding needs edit rights on the trip; deleting and editing also need you to be the trip owner or the payer. Settlement payments can't be edited.

## How to get to it (user POV)
Open a trip, then the **Expenses** tab (`/trips/:tripId/expenses`). **Add expense** is in the page header for members who can edit.

## Driving it with Playwright
- `node .claude/skills/verify-nislope/journeys/add-expense.mjs mobile` adds "Verify coffee <time>" for 12.50, proves it is listed and stored with amount `"12.50"`, deletes it and checks it is gone.
- `node .claude/skills/verify-nislope/journeys/out-of-budget.mjs mobile|desktop` checks the seeded flight's marker, adds "Verify out of budget <time>" for 200 with the switch on, proves Trip total rose by 200 while `budget.spent` stayed, sees its marker, and deletes it.
- Dialog: `getByRole('button', { name: 'Add expense' })`, `getByLabel(/^Amount/)`, `getByLabel(/Description/)`, `getByRole('combobox', { name: 'Paid in' })`, `getByRole('button', { name: 'Save expense' })`.
- List: `getByLabel('Expense list').getByText(description).filter({ visible: true })`.
- API proof: `trip(id) { expenses { description amount currency } }`. Amounts are decimal strings ("12.50"), never numbers.

## Gotchas
- The list renders twice (phone rows and a desktop table), so locators need `.filter({ visible: true })`.
- The Budget card shows **Left today** only once a budget is set; without one, editors see **Set a budget** and viewers see no card.
- With no exchange-rate key, a user with a home currency sees that there's no published rate from EUR to ILS today and shows no converted amounts. Expenses in another currency need a rate typed by hand.
- Toasts: "Expense added." and "Expense updated."; deleting shows none. The toast covers the bottom of the phone screen for a few seconds.
