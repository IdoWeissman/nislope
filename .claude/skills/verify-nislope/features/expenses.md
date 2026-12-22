# Expenses

## Sub-features
- **Group | Mine** tabs (`role="tab"`, tablist "Expenses to show"; `?tab=mine` opens Mine). Group is the group's list and never holds a personal expense. Mine ("My expenses" section) lists the viewer's personal expenses ("Personal · date · category") and their share of shared ones ("of €X" under the share).
- Mine totals: stat tiles **Personal**, **My share of group**, **My trip** (`Trip.mySpending`), and the **My budget** card (region "My budget", **Change my budget** / **Set my budget**; dialog "Change my budget" at `?tab=mine&my-budget`, toasts "Your budget is set/updated/removed."). Overview's balance panel adds "Your budget" · "€N left today" under the group's Left today (alone without a group budget).
- Add expense dialog opens with **Shared | Personal** (`role="radio"`, group "Expense type"); it starts on Personal from Mine. Personal hides Paid by and the split. Viewers only get Personal.
- Add expense dialog: Amount, Paid in (currency), Description, Paid by, Category, Split method.
- Edit (`Edit <description>`) and delete (`Delete <description>`, then confirm **Delete** in "Delete expense?").
- Summary: Your balance, Trip total, You paid; Budget card with Left today; Settle up; Balances.
- Home currency ("Also in ILS" / "Your currency").
- Filters above the list: **Search expenses** (with **Clear search**), a whose-expenses select on Group only ("Everyone's expenses", "Paid by …"; no "Ones you're in"), category pills starting with **All**, and **Clear filters**.
- **Categories** (`?categories`, or **Categories** in the list's heading, editors only): dialog with the trip's own (name and how many expenses use it, a button that closes the dialog and filters the list by it, `Edit category <name>`, `Delete category <name>`, **New category**) and the usual five. New/Edit category is a dialog with Name, Colour and Icon radios (named "Blue-green", "Beach umbrella"…; the icon follows the name until picked; a taken name is refused under the field, and "Looks the same as Transport." warns of a look that is used). It opens as `&category=new` / `&category=<id>` (delete: `&delete=<id>`), so Back closes only it. Delete asks where its expenses go (**Move its expenses to**). The form's Category select ends with **New category…**. The seed has Groceries and Souvenirs.
- Leave out of budget: a switch row (`getByRole('switch', { name: 'Leave out of budget' })`) at the end of the form (hidden on Personal; a personal expense is never left out); such rows wear a "Not in budget" pill. They count in Trip total, balances and Settle up, not in the Budget card. The seed's "Flights to Lisbon" (Maya, €640, day 0) is one.
- **Spending stats** above the list (Group and Mine tabs): see [spending-stats.md](spending-stats.md).
- Who can do what: a personal expense is only its payer's (any role, viewers too) and nobody else ever sees it; adding a shared one needs edit rights on the trip; deleting and editing also need you to be the trip owner or the payer. Settlement payments can't be edited.

## How to get to it (user POV)
Open a trip, then the **Expenses** tab (`/trips/:tripId/expenses`). **Add expense** is in the page header for members who can edit.

## Driving it with Playwright
- `node .claude/skills/verify-nislope/journeys/add-expense.mjs mobile` adds "Verify coffee <time>" for 12.50, proves it is listed and stored with amount `"12.50"`, deletes it and checks it is gone.
- `node .claude/skills/verify-nislope/journeys/personal-expense.mjs mobile` opens `?tab=mine` (screenshot of Mine), adds "Verify souvenir <time>" for 9.90 from it (checks the form starts on Personal with no Paid by), proves it's on Mine, stored in `myExpenses` as personal and absent from `expenses` and the Group tab, then deletes it.
- `node .claude/skills/verify-nislope/journeys/personal-budget.mjs mobile|desktop` checks Mine's totals and the seeded My budget card, changes the budget to 900 in its dialog, checks the Overview's "Your budget … left today", proves a €5 personal expense today takes €5 off left today, then restores the budget.
- `node .claude/skills/verify-nislope/journeys/out-of-budget.mjs mobile|desktop` checks the seeded flight's marker, adds "Verify out of budget <time>" for 200 with the switch on, proves Trip total rose by 200 while `budget.spent` stayed, sees its marker, and deletes it.
- `node .claude/skills/verify-nislope/journeys/switch-expense.mjs mobile|desktop` adds "Verify switch <time>" (48.00, everyone, paid by the demo account), opens `?edit=<id>`, picks Personal and saves: screenshots the "Make this expense personal?" confirmation, confirms, and proves it left `expenses` for `myExpenses` (and shows on Mine). Then shares it again (Paid by and "Split equally, everyone" come back, no confirmation) and proves it's back in the group list. Last, opens someone else's expense as the owner and checks Shared | Personal is disabled with "Only {payer}, who paid, can make this personal." Deletes what it added.
- `node .claude/skills/verify-nislope/journeys/trip-categories.mjs mobile|desktop` adds a category from the expense form, sees it on the expense, filters by it, renames it (the expense and the filter follow), deletes it into Transport (the filter clears), checks focus, the keyboard and Back on the way, and cleans up.
- Dialog: `getByRole('button', { name: 'Add expense' })`, `getByLabel(/^Amount/)`, `getByLabel(/Description/)`, `getByRole('combobox', { name: 'Paid in' })`, `getByRole('button', { name: 'Save expense' })`.
- List: `getByLabel('Expense list').getByText(description).filter({ visible: true })`.
- API proof: `trip(id) { expenses { description amount currency } myExpenses { description personal } }`. Amounts are decimal strings ("12.50"), never numbers.

## Gotchas
- The demo account (Ido) has three seeded personal expenses on Lisbon (tiles, pastéis de nata, a fado CD; two of them today) and a personal budget of €800.
- The Group list renders twice (phone rows and a desktop table), so locators need `.filter({ visible: true })`.
- The Budget card shows **Left today** only once a budget is set; without one, editors see **Set a budget** and viewers see no card.
- With no exchange-rate key, a user with a home currency sees that there's no published rate from EUR to ILS today and shows no converted amounts. Expenses in another currency need a rate typed by hand.
- Toasts: "Expense added." and "Expense updated."; deleting shows none. The toast covers the bottom of the phone screen for a few seconds.

- Hebrew: `journeys/overview-expenses-hebrew.mjs` opens Overview, Expenses (Group with stats, Add expense, Mine) with `?lang=he` and checks the page is right to left.
