# Trips

## Sub-features
- Your trips list (`/`), tabs Upcoming and Past (a trip is past once its end date is before today).
- New trip dialog: Trip name, Destination, Start date, End date, Currency. Opened by **New trip** or the dashed **Plan a new trip** card.
- Creating a trip opens it (`/trips/:tripId`, which redirects to `/overview`).

## How to get to it (user POV)
Sign in, land on Your trips, press **New trip**, fill the form, press **Create trip**.

## Driving it with Playwright
- `node .claude/skills/verify-nislope/journeys/create-trip.mjs mobile` creates "Verify trip <time>" in EUR, checks the Overview URL and the API, then deletes every "Verify trip" it finds.
- `getByRole('button', { name: 'New trip', exact: true })` (exact, or it also matches "Plan a new trip").
- `getByLabel('Trip name').fill(...)`; `getByRole('combobox', { name: 'Destination' }).fill(...)`.
- Dates are calendar popovers, not text inputs: click `getByLabel('Start date')`, then `getByRole('button', { name: 'Today', exact: true })`; click `getByLabel('End date')`, then a day button in the grid. Days before the start are disabled.
- Currency is a select: click `getByLabel('Currency')`, then `getByRole('option', { name: /^EUR/ })` (options read "EUR · Euro"). Picking a destination can change it.
- Proof: the trip in `s.gql('{ trips { id name currency } }')`. Delete it afterwards (`deleteTrip`, owner only) so the demo account keeps one trip.

## Gotchas
- Destination is required. Its suggestions come from Open-Meteo's geocoding API; without internet none appear, but typed text is accepted. Don't press Escape to close the list: it closes the dialog.
- The seeded demo account has one trip, "Lisbon with the crew", happening now; journeys that pick `trips[0]` rely on that.
