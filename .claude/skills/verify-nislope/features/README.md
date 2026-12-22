# Nislope features (website)

One file per user-facing feature: how a person reaches it, how to drive it with Playwright through `scripts/session.mjs`, and what proves it works. Routes are in `apps/web/src/App.tsx`.

| Feature | File | Journey |
|---|---|---|
| Sign in (demo account, email and password) | [sign-in.md](sign-in.md) | `journeys/sign-in.mjs` |
| Trips: list and create | [trips.md](trips.md) | `journeys/create-trip.mjs` |
| Expenses: add, edit, delete, budget, home currency, filters | [expenses.md](expenses.md) | `journeys/add-expense.mjs` |
| Expenses: Spending stats (Group and Mine tabs, by category, by day and average per day; remembered open/closed, `?stats=open` / `?stats=day`, a bar filters the list) | [spending-stats.md](spending-stats.md) | `journeys/spending-stats.mjs` |
| Bookings: list, add, import a confirmation | [bookings.md](bookings.md) | `journeys/import-booking.mjs` |
| Itinerary: add, open, edit, move and remove an activity, with Undo; day check and day plan | [itinerary.md](itinerary.md) | `journeys/edit-activity.mjs` |
| Settings: name and currency | [settings.md](settings.md) | `journeys/settings-currency.mjs` |
| Members: Remove confirmation (says the member's personal expenses on the trip will be deleted; settles Daniel first, cancels, cleans up) | (this row) | `journeys/remove-member.mjs` |
| Segmented controls: the highlight slides (200ms ease-out), instant under reduced motion; keyboard unchanged (Proposals status tabs) | (this row) | `journeys/segmented-slide.mjs` |
| Switches: the knob slides 18px and the track fades to accent (200ms ease-out), instant under reduced motion (Leave out of budget in Add expense, Starting soon in Calendar & reminders, which it turns back) | (this row) | `journeys/switch-slide.mjs` |

Other screens without a file yet: Overview, Proposals, Members, the trip assistant ("Ask"), AI assistants (`/settings/ai`), invite links (`/join/:token`), forgot and reset password.
