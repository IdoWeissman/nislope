# Itinerary

## Sub-features
- Board (from 768px, day columns) or one day at a time (phones, `?day=YYYY-MM-DD`): bookings and activities in time order, Now / Next on today, day check and day plan.
- Activities: add, open, edit (day, time, length, cost, notes, link, place), move, remove. Adding, moving to another day and removing toast with **Undo**.
- Map view (needs a Maps key, so it can't be proved in the cloud container).

## How to get to it (user POV)
Open a trip, then **Itinerary**. Press a card to open the activity; **Edit** and **Remove** are in its footer.

## Driving it with Playwright
- `node .claude/skills/verify-nislope/journeys/edit-activity.mjs mobile` (or `desktop`) adds an activity on Day 5, checks the inline errors, edits notes, link and length, sees the discard question, moves it and undoes, removes it and undoes, and cleans up. Desktop also moves the card with the keyboard. The two can run at the same time.
- A card: `getByRole('button', { name: '<title>', exact: true })`. The drag handle is a separate button, "Drag to move <title>".
- Phones: pick a day with `getByRole('tab', { name: /^Day 5/ })`.
- Proof: `trip(id) { days { position activities { id title description link durationMinutes startTime } } }`; clean up with `removeActivity(activityId)`.

## Gotchas
- Forms are dialogs over dialogs: use `page.locator('dialog').last()`.
- With `PLACES_DRIVER=demo`, typing in What may open a suggestion list; Escape closes the list first, then asks about discarding.
- What shows as Now / Next follows the clock in Lisbon: the seed puts the trip around today, so re-seed when the database is from another day.
- Hebrew: `journeys/bookings-itinerary-hebrew.mjs`.
