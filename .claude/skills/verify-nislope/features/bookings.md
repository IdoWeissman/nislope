# Bookings

## Sub-features
- Bookings list (`/trips/:tripId/bookings`) with **Filter by type**, and booking details (`/trips/:tripId/bookings/:bookingId`) with Edit, Move to another trip and Delete booking.
- Add booking, in two steps. Collect: drop or choose files, **Paste email text**, or **Enter manually**. Review: each found booking as a form, then **Save N booking(s)**.
- **Calendar & reminders**: the calendar feed link, reminder switches and resetting the link.

## How to get to it (user POV)
Open a trip, then **Bookings**, then **Add booking** in the header (a second one shows when the list is empty).

## Driving it with Playwright
- `node .claude/skills/verify-nislope/journeys/import-booking.mjs mobile` pastes an invented confirmation, saves the booking, checks its confirmation code in the API, then deletes every booking whose code starts with `VF-`.
- Paste path: `getByRole('button', { name: 'Add booking' }).first()`, `getByRole('button', { name: 'Paste email text' })`, `getByRole('textbox', { name: 'Confirmation email' }).fill(text)`, **Read text**, `getByRole('button', { name: /^Review 1 booking/ })`, `getByRole('button', { name: /^Save 1 booking/ })`. Saving one booking opens its details page.
- Text the rule-based parser reads (no AI key needed): `Subject: Booking confirmation for <title>` then `Tickets x4 · 16 May 2027 at 20:00 · Order #<CODE> · Total €120.00`.
- Proof: `trip(id) { bookings { id title confirmationCode } }`. Delete with `deleteBooking(id)`.

## Gotchas
- "Confirmation email" names both a hidden file input and the paste textarea: select by role `textbox`.
- Without `ANTHROPIC_API_KEY` the importer uses only its rule-based parsers (JSON-LD and text rules); a format they don't know returns nothing. Invented examples live in `apps/api/test/parse.test.ts`; never paste a real person's email.
- Files are stored in memory (`STORAGE_DRIVER=memory`, set by `up.sh`) and vanish when the API stops.
- Hebrew: `journeys/bookings-itinerary-hebrew.mjs` opens Bookings, a booking, Add booking, the Itinerary board and a day plan with `?lang=he` and checks the page is right to left.
