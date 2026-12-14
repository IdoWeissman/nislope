# Bookings

## Sub-features
- Bookings list (`/trips/:tripId/bookings`) and booking details (`/trips/:tripId/bookings/:bookingId`).
- Add booking: a form, or import from a confirmation (paste the email text into **Confirmation email**, or attach files).
- Calendar and reminders (`CalendarDialog`).

## How to get to it (user POV)
Open a trip, then **Bookings**. **Add booking** opens the dialog with the form and the import area.

## Driving it with Playwright
- `getByRole('button', { name: 'Add booking' }).first().click()` (there are two when the list is empty).
- Import: `getByLabel('Confirmation email').fill(text)`, then read what it found in `getByLabel('Found bookings')`.
- Proof: the new booking appears in the list and in `trip(id) { bookings { id title } }`; delete it afterwards.

## Gotchas
- Without `ANTHROPIC_API_KEY` the importer uses only its rule-based parsers; a format they don't know returns nothing. Use an invented confirmation like the fixtures in `apps/api/src/bookings/parse/`, never a real person's email.
- Files are stored in memory (`STORAGE_DRIVER=memory`) and vanish when the API stops.
