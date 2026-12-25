# Itinerary

## Sub-features
- Board (from 768px, day columns) or one day at a time (phones, `?day=YYYY-MM-DD`): bookings and activities in time order, Now / Next on today, day check and day plan.
- Activities: add, open, edit (day, time, length, cost, notes, link, place), move, remove. Adding, moving to another day and removing toast with **Undo**.
- Morning, Afternoon or Evening in place of a time: in the Time list of the activity form, on the card, the sheet, the day plan and Overview. While its part is on it says "Until 18:00"; a plan added for a time that has passed says so in the toast, with Show.
- Who's joining: I'm in / I'm out on an opened activity, faces on the cards, **My plans** (`?mine=1`) hides what you're out of.
- Directions for the day: one row that opens the day's stops as a route in Google Maps (phone day, today's board column, top of the day plan); each travel row of the day plan opens its own leg.
- Map view (needs a Maps key, so it can't be proved in the cloud container).

## How to get to it (user POV)
Open a trip, then **Itinerary**. Press a card to open the activity; **I'm in** / **I'm out** are in its footer (while it isn't over) and **Edit** and **Remove** after its details; on a finished one or a trip of one they take the footer.

## Driving it with Playwright
- `node .claude/skills/verify-ogdan/journeys/edit-activity.mjs mobile` (or `desktop`) adds an activity on Day 5, checks the inline errors, edits notes, link and length, sees the discard question, moves it and undoes, removes it and undoes, and cleans up. Desktop also moves the card with the keyboard. The two can run at the same time.
- `node .claude/skills/verify-ogdan/journeys/whos-joining.mjs mobile` (or `desktop`) says in, out and nothing, filters with My plans, forces a failed save, and looks at both in Hebrew. The seed has Ido out of "Lunch in Sintra village" (neutral Now, no Directions) and yet to answer "Fado night" ("You in?").
- `node .claude/skills/verify-ogdan/journeys/part-of-day.mjs mobile` (or `desktop`) adds a Day 4 activity for the evening (and checks the Time list on a phone held sideways), gives it an exact time, moves it to the morning with the keyboard, opens the day plan and looks at it in Hebrew. It also adds one for 00:00 today and opens it from the toast. The seed has "Coffee at the corner café" for this morning, "Presents at Ribeira market" for this afternoon, "Petiscos before the show" for this evening and "Riverside walk to the tower" for tomorrow afternoon.
- `node .claude/skills/verify-ogdan/journeys/day-directions.mjs mobile` (or `desktop`) reads the Google Maps links of today, Day 4 and its travel rows, adds stops until the day needs two parts on a phone, and looks at it in Hebrew. It checks the addresses, not Google's own page. Day 4 has two real places (Jerónimos and Belém Tower).
- A card: `getByRole('button', { name: '<title>', exact: true })`. The drag handle is a separate button, "Drag to move <title>".
- Phones: pick a day with `getByRole('tab', { name: /^Day 5/ })`.
- Proof: `trip(id) { days { position activities { id title description link durationMinutes startTime } } }`; clean up with `removeActivity(activityId)`.

## Gotchas
- Forms are dialogs over dialogs: use `page.locator('dialog').last()`.
- With `PLACES_DRIVER=demo`, typing in What may open a suggestion list; Escape closes the list first, then asks about discarding.
- What shows as Now / Next follows the clock in Lisbon: the seed puts the trip around today, so re-seed when the database is from another day.
- Hebrew: `journeys/bookings-itinerary-hebrew.mjs`.
