# Nislope features (website)

One file per user-facing feature: how a person reaches it, how to drive it with Playwright through `scripts/session.mjs`, and what proves it works. Routes are in `apps/web/src/App.tsx`.

| Feature | File | Journey |
|---|---|---|
| Sign in (demo account, email and password) | [sign-in.md](sign-in.md) | built into `openSession` |
| Trips: list and create | [trips.md](trips.md) | none yet |
| Expenses: add, edit, delete, budget, home currency, filters | [expenses.md](expenses.md) | `journeys/add-expense.mjs` |
| Bookings: list, add, import a confirmation | [bookings.md](bookings.md) | none yet |
| Settings: name and currency | [settings.md](settings.md) | none yet |

Other screens without a file yet: Overview, Itinerary (with place details), Proposals, Members, the trip assistant ("Ask"), AI assistants (`/settings/ai`), invite links (`/join/:token`), forgot and reset password.
