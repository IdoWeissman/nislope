# Nislope

A group trip planner: friends share one itinerary, vote on ideas, keep their bookings in one place and split costs.

## Itinerary

**Itinerary**:
The trip's days, each with its entries in time order. One module composes it; the board, Overview, the day planner and the assistant all read the same itinerary.
_Avoid_: Agenda, timeline, day arrangement (the GraphQL field `agenda` keeps its name for now)

**Itinerary day**:
One date of the trip and the entries on it.
_Avoid_: Day plan (that is the planner's suggested route for a day)

**Entry**:
One thing on an itinerary day: a booking leg, a check-in, a check-out, a car pick-up, a car return or a planned activity. A booking that a planned activity stands for is one entry, not two.
_Avoid_: Item, row, stop

**Stay night**:
A night covered by a stay booking ("night 2 of 4"), or its check-out morning.

**Car rental**:
A booking for a hired car, picked up at one time and place and returned at another. It shows on the itinerary as two entries, the pick-up and the return, and the days between read "Car · day 2 of 4". An airport transfer, taxi or shuttle is transport, not a car rental.
_Avoid_: Car hire (in product copy), vehicle

**Booking day**:
The local date a booking shows on, in the time zone where it happens: a leg's departure zone, else the booking's own zone, else the trip's. A flight or train shows once per leg, on the day that leg departs; arriving the next day does not make it an entry there.

**Near miss**:
A booking whose booking day falls at most 2 days before the trip starts or after it ends. Probably the trip's dates are wrong, so Nislope suggests changing them to fit.
_Avoid_: Out of range

**Outside the trip**:
A booking whose booking day is more than 2 days from the trip's dates. It is listed apart from the itinerary, and the date-change suggestion ignores it.
_Avoid_: Orphan booking

## Accounts

**Account**:
A person's way into Nislope — an email address and a password. One account can belong to many trips.
_Avoid_: User (in product copy), login, profile

**Demo account**:
The single shared account any visitor can explore with, without signing up. Its password can never be reset or changed.
_Avoid_: Test account, guest account

**Password reset**:
Replacing a forgotten password through a reset link sent to the account's email address, without knowing the old one. Completing it signs the account out everywhere else.
_Avoid_: Password recovery, forgot password (except as the link label)

**Linked Google account**:
A Google account that can sign in to a Nislope account (Continue with Google). Linked the first time it's used: a new account when nobody has its email; an account with that email that has a password links only after that password is entered once. One Google account belongs to one Nislope account. An account made with Google has no password until one is set through a reset link.
_Avoid_: Social login, SSO (in product copy)

**Reset link**:
The one-time link in a password-reset email. It stops working after 30 minutes, or as soon as the password changes.
_Avoid_: Reset token (in product copy), magic link
