# Trips

## Sub-features
- Your trips list (`/`), Upcoming and Past tabs.
- New trip dialog: Trip name, Destination, Start date, End date, Currency.
- Opening a trip goes to its Overview (`/trips/:tripId/overview`).

## How to get to it (user POV)
Sign in, land on Your trips, press **New trip**, fill the form, press **Create trip**. You land in the new trip.

## Driving it with Playwright
- `getByRole('button', { name: 'New trip' }).click()`, then `getByLabel('Trip name')`, `getByLabel('Destination')`, `getByLabel('Start date')`, `getByLabel('End date')` (custom date inputs: type the date as shown in the field), `getByLabel('Currency')` (a combobox: press Enter, then pick the option).
- `getByRole('button', { name: 'Create trip' }).click()`, then wait for the URL to match `/trips/<id>/overview`.
- Proof: the trip appears in `s.gql('{ trips { id name } }')` and on Your trips. Delete it afterwards (`deleteTrip`) so the demo account keeps one trip.

## Gotchas
- The seeded demo account has one trip, "Lisbon with the crew", happening now; journeys that pick `trips[0]` rely on that.
