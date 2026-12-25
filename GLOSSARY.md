# Ogdan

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

**Part of the day**:
Morning (until 12:00), afternoon (until 18:00) or evening: a planned activity's rough time, in place of an exact one. It sits among the timed entries. While its part is on it is neither now nor next; it says until when. A plan with neither can be any time.
_Avoid_: Time slot, period, time of day

**Joining**:
One member's own answer on a planned activity: in, out, or not said yet. Any member answers for themselves, viewers included. Voting for an idea counts as in once the idea is on the itinerary. Bookings that no planned activity stands for have no answers.
_Avoid_: RSVP, attendance (in product copy), going

**Directions for the day**:
A day's stops as one route in Google Maps, in time order, from the stay and back; today, the rest of the day from where the viewer is. Without what the viewer is out of.
_Avoid_: Day route (in product copy), navigation, day plan

**My plans**:
The itinerary without the planned activities the viewer is out of. Ones they haven't answered stay.
_Avoid_: My itinerary, my day (it covers every day)

**Stay night**:
A night covered by a stay booking ("night 2 of 4"), or its check-out morning.

**Car rental**:
A booking for a hired car, picked up at one time and place and returned at another. It shows on the itinerary as two entries, the pick-up and the return, and the days between read "Car · day 2 of 4". An airport transfer, taxi or shuttle is transport, not a car rental.
_Avoid_: Car hire (in product copy), vehicle

**Booking day**:
The local date a booking shows on, in the time zone where it happens: a leg's departure zone, else the booking's own zone, else the trip's. A flight or train shows once per leg, on the day that leg departs; arriving the next day does not make it an entry there.

**Near miss**:
A booking whose booking day falls at most 2 days before the trip starts or after it ends. Probably the trip's dates are wrong, so Ogdan suggests changing them to fit.
_Avoid_: Out of range

**Outside the trip**:
A booking whose booking day is more than 2 days from the trip's dates. It is listed apart from the itinerary, and the date-change suggestion ignores it.
_Avoid_: Orphan booking

## Accounts

**Account**:
A person's way into Ogdan — an email address and a password. One account can belong to many trips.
_Avoid_: User (in product copy), login, profile

**Demo account**:
The single shared account any visitor can explore with, without signing up. Its password can never be reset or changed.
_Avoid_: Test account, guest account

**Password reset**:
Replacing a forgotten password through a reset link sent to the account's email address, without knowing the old one. Completing it signs the account out everywhere else.
_Avoid_: Password recovery, forgot password (except as the link label)

**Linked Google account**:
A Google account that can sign in to an Ogdan account (Continue with Google). Linked the first time it's used: a new account when nobody has its email; an account with that email that has a password links only after that password is entered once. One Google account belongs to one Ogdan account. An account made with Google has no password until one is set through a reset link.
_Avoid_: Social login, SSO (in product copy)

**Reset link**:
The one-time link in a password-reset email. It stops working after 30 minutes, or as soon as the password changes.
_Avoid_: Reset token (in product copy), magic link

## Expenses

**Shared expense**:
An expense split between trip members. It counts in the trip's total, its balances, settle-up and the group budget, and every member sees it. Every expense was shared before personal expenses existed.
_Avoid_: Group expense (in product copy, say "Shared")

**Personal expense**:
An expense only the member who logged it can see. They are its sole payer and owe all of it, so it never appears in the group's list, totals, balances, settle-up or group budget. Any member, viewers included, can keep personal expenses on a trip.
_Avoid_: Private expense, solo expense

**My share**:
What one member owes of an expense: their part of a shared expense's split, or all of a personal one.
_Avoid_: My part, my portion

**Group tab**:
The Expenses page tab with the group's list: every shared expense, never anyone's personal ones.
_Avoid_: All, Everyone

**Mine tab**:
The Expenses page tab with the viewer's own spending: their personal expenses plus the shared expenses they have a share in, each shown at their share.
_Avoid_: My expenses (as a tab name), Personal tab

**Personal budget**:
One member's own budget for a trip, in the trip's currency. Their personal expenses plus their share of shared ones count against it, minus expenses left out of the budget. Only they see it; any member, viewers included, can set one.
_Avoid_: Private budget, my group budget

**Captured payment**:
A card payment Ogdan read from the phone's wallet (Google Wallet's payment notification, or Apple Pay through a Shortcuts automation) that is not an expense yet. It stays on that phone until its owner files it as a shared or personal expense, or dismisses it as not a trip expense, which deletes it. Only payments made during one of the owner's trips are captured.
_Avoid_: Wallet payment, card payment, transaction, pending expense

**To review**:
The list on the Mine tab of a trip's captured payments that are not filed yet. It lives on the phone that captured them, and empties itself 7 days after the trip ends.
_Avoid_: Inbox, pending, unconfirmed

**Auto-confirm**:
A per-phone setting that files each captured payment as soon as it arrives, as shared or personal by the same suggestion the confirmation would show. Payments it can't be sure of (an unclear currency, a likely duplicate, overlapping trips) wait in To review instead.
_Avoid_: Auto-add, automatic mode

**Category**:
What an expense was for, one per expense: one of the usual five on every trip (Food, Stay, Transport, Activities, Other) or a trip category. Each has an icon and a colour.
_Avoid_: Tag, label, type

**Trip category**:
A category an editor added to one trip, with a name, an icon and a colour. Everyone on that trip sees and can use it, on personal expenses too. Renaming it renames it on its expenses; deleting it moves them to Other or to another category the editor picks.
_Avoid_: Custom category, my category

**Spending stats**:
Where the money went on a trip: spending by category and by day, and the average per day beside the budget per day. Each Expenses tab shows its own: the Group tab's count shared expenses at their full amount, the Mine tab's count the viewer's share. Settlements never count. Expenses left out of the budget still count, except in the average per day.
_Avoid_: Analytics, reports, insights

**Before the trip / After the trip**:
In spending by day, the spending dated before the trip's first day, or after its last, each shown as one bar instead of a bar per day.
_Avoid_: Pre-trip, post-trip

**Average per day**:
In spending stats, the spending that counts against the budget on trip days so far, divided by the trip days so far, today included. There is none before the trip starts; after it ends, it covers every trip day. It is shown beside the budget per day, with the spending it leaves out that still counts against the budget (before the trip, on later trip days, after the trip), so it squares with Left today.
_Avoid_: Daily average, burn rate

**Budget per day**:
A budget divided by all the trip's days: the group budget on the Group tab, the viewer's personal budget on the Mine tab. Spending stats show it beside the average per day, as a reference, never a judgement (the day chart marks only today’s share of what is left); the judgement is Left today, which the stats repeat beside it. It differs from the daily share behind Left today, which divides what is left over the days left.
_Avoid_: Even split, plan, budget line, daily budget
