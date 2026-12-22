# The server owns where a booking sits on the itinerary

Deciding which day, which leg, what time and which stay night a booking belongs to used to happen in about nine places across three pipelines (GraphQL resolvers, the planner, the web), and they disagreed: the planner read booking days in the trip's zone while the board read them in the leg's zone, `Trip.agenda` sorted untimed items with `"99:99"`, and `datesToFit` stretched the trip to cover every booking. One pure module, `composeItinerary` in `apps/api/src/itinerary/`, now owns placement and plan↔booking pairing. Every API consumer (agenda, `Day.bookingEntries`, `Day.stay`, `Activity.booking`, the planner, `datesToFit`, MCP) reads slices of its result, computed once per request through the `itineraryByTrip` DataLoader.

Rolled out in three steps: (1) the module, with the agenda, `Day.bookings`, `Day.stay`, `Activity.booking` and the planner reading from it; (2) `Day.bookingEntries` replaces `Day.bookings` and the web stops placing bookings itself; (3) near miss vs outside the trip: the module returns `nearMiss`, `outside` and `datesToFit`, read by `Trip.nearMissBookings`, `Trip.outsideBookings`, `Trip.datesToFit` and MCP `get_itinerary`, and the old `bookingDates`, `outsideTrip` and `datesToFit` helpers are gone from `bookings/service.ts`. `timedParts` stays there for good, because "Up next" needs every leg regardless of the trip's days.

## Considered Options

- **A shared package used by both API and web**: one copy everywhere, but it adds a workspace package and build step, and the web would still need the booking/segment data to place things itself.
- **The web keeps placing, the API copies its rules**: no API change, but the planner and MCP stay separate copies, which is what we have today.
- **The server owns placement; the web keeps only the sort** (chosen): the web receives entries already placed (`bookingEntries`). It keeps `dayTimeline` only to _order_ a day, because Board drag-and-drop reorders optimistic local state before the server answers.

## Consequences

The sort rule (timed items by time, booking before plan at the same minute, a plan for a part of the day at that part's own place, then untimed plans in saved order, then untimed bookings) lives in two places. A shared fixture, `itinerary-order.fixture.json`, is run by both the API and web test suites, so any drift between the copies fails a test. Placement helpers (`stayNight`, `matchBooking`, and the booking days behind near misses) are module internals: new features (ICS feed, reminders) should read the itinerary rather than re-derive days. Bookings more than two days outside the trip are listed as _outside the trip_ and no longer stretch the suggested trip dates.
