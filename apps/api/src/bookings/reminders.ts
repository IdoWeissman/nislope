import type { ReminderPreference } from '../generated/prisma/client.js';
import type { BookingModel, ReminderModel } from '../graphql/models.js';
import { readCarRental } from './carRental.js';
import { instantToLocal, localTime, localToInstant } from '../lib/time.js';
import { intlTag, type Locale } from '../i18n/locale.js';
import { textFor } from '../i18n/text.js';

const dayFormat = (locale: Locale) =>
  new Intl.DateTimeFormat(intlTag(locale), {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

/** "2027-05-14T06:10" → "Fri, May 14 at 06:10" (the string is already in the place's local time). */
export const friendlyLocal = (local: string, locale: Locale = 'en') =>
  textFor(locale).reminders.at(
    dayFormat(locale).format(new Date(`${local.slice(0, 10)}T00:00:00Z`)),
    local.slice(11, 16),
  );

const HOUR = 3_600_000;
export const DEFAULT_PREFS = {
  checkIn: true,
  leaveForAirport: true,
  checkOut: true,
  startingSoon: false,
  email: false,
} as const;

type Prefs = Pick<ReminderPreference, keyof typeof DEFAULT_PREFS>;

const STARTING_SOON_TYPES = new Set([
  'EVENT',
  'ATTRACTION',
  'TOUR',
  'DINING',
  'TRANSPORT',
  'CAR_RENTAL',
  'OTHER',
]);

/**
 * Reminders for one person, derived from bookings — nothing is stored except what was emailed.
 * - Online check-in opens: 24 h before each flight leg
 * - Leave for the airport: 2 h 30 min before a flight that isn't a short connection
 * - Check-out: 08:00 local on check-out day (or 1 h before, if earlier)
 * - Return the car: 2 h before a rental car's drop-off, naming a flight that leaves the same day
 * - Starting soon: 1 h before events, tours, attractions, restaurants, trains and car pick-ups
 */
export function computeReminders(
  bookings: BookingModel[],
  prefs: Prefs,
  tripZone: string,
  locale: Locale = 'en',
): ReminderModel[] {
  const t = textFor(locale).reminders;
  const out: ReminderModel[] = [];
  for (const b of bookings) {
    if (b.status === 'CANCELLED') continue;
    const tz = b.timeZone ?? tripZone;

    if (b.type === 'FLIGHT') {
      const legs = b.segments ?? [];
      legs.forEach((s, i) => {
        const route = [s.fromCode ?? s.fromName, s.toCode ?? s.toName].filter(Boolean).join(' → ');
        const label = [s.number, route].filter(Boolean).join(' · ');
        const dz = s.departTz ?? tz;
        if (prefs.checkIn) {
          out.push({
            key: `${b.id}:${s.id}:checkin`,
            kind: 'CHECK_IN_OPENS',
            title: t.checkInOpens,
            body: t.departs(label, friendlyLocal(instantToLocal(s.departsAt, dz), locale)),
            fireAt: new Date(s.departsAt.getTime() - 24 * HOUR),
            targetAt: s.departsAt,
            booking: b,
          });
        }
        const prev = legs[i - 1];
        const isConnection =
          prev?.arrivesAt && s.departsAt.getTime() - prev.arrivesAt.getTime() < 6 * HOUR;
        if (prefs.leaveForAirport && !isConnection) {
          const leaveAt = new Date(s.departsAt.getTime() - 2.5 * HOUR);
          out.push({
            key: `${b.id}:${s.id}:leave`,
            kind: 'LEAVE_FOR_AIRPORT',
            title: t.leaveForAirport(localTime(leaveAt, dz)),
            body: t.leaveBody(label, localTime(s.departsAt, dz)),
            fireAt: new Date(leaveAt.getTime() - HOUR),
            targetAt: leaveAt,
            booking: b,
          });
        }
      });
    }

    if (b.type === 'STAY' && b.endsAt && prefs.checkOut) {
      const morning = localToInstant(`${instantToLocal(b.endsAt, tz).slice(0, 10)}T08:00`, tz);
      const fireAt = new Date(Math.min(morning.getTime(), b.endsAt.getTime() - HOUR));
      out.push({
        key: `${b.id}:checkout`,
        kind: 'CHECK_OUT',
        title: t.checkOut(localTime(b.endsAt, tz)),
        body: b.title,
        fireAt,
        targetAt: b.endsAt,
        booking: b,
      });
    }

    if (b.type === 'CAR_RENTAL' && b.endsAt && prefs.checkOut) {
      const flight = flightAfter(bookings, b.endsAt, tz, locale);
      // Where the car goes back: the drop-off when it isn't the pick-up place.
      const car = readCarRental(b.details);
      const place = car?.dropOffAddress ?? car?.dropOffLocation ?? b.address ?? b.location;
      out.push({
        key: `${b.id}:return`,
        kind: 'RETURN_CAR',
        title: t.returnCar(localTime(b.endsAt, tz)),
        body: [[b.title, place].filter(Boolean).join(' · '), flight && t.flightSameDay(flight)]
          .filter(Boolean)
          .join('. '),
        fireAt: new Date(b.endsAt.getTime() - 2 * HOUR),
        targetAt: b.endsAt,
        booking: b,
      });
    }

    if (STARTING_SOON_TYPES.has(b.type) && b.startsAt && prefs.startingSoon) {
      out.push({
        key: `${b.id}:soon`,
        kind: 'STARTING_SOON',
        title:
          b.type === 'CAR_RENTAL'
            ? t.pickUpCar(localTime(b.startsAt, tz))
            : t.startsAt(b.title, localTime(b.startsAt, tz)),
        body:
          [b.location, b.confirmationCode && t.ref(b.confirmationCode)]
            .filter(Boolean)
            .join(' · ') || b.title,
        fireAt: new Date(b.startsAt.getTime() - HOUR),
        targetAt: b.startsAt,
        booking: b,
      });
    }
  }
  return out.sort((a, b) => a.fireAt.getTime() - b.fireAt.getTime());
}

/**
 * The first flight leg departing after a car is returned, on the same local day:
 * "TP 1350 departs at 21:05" — so the return reminder says what it is for.
 */
function flightAfter(
  bookings: BookingModel[],
  returnAt: Date,
  tz: string,
  locale: Locale,
): string | null {
  const day = instantToLocal(returnAt, tz).slice(0, 10);
  const legs = bookings
    .filter((x) => x.type === 'FLIGHT' && x.status !== 'CANCELLED')
    .flatMap((x) => x.segments ?? [])
    .filter(
      (s) =>
        s.departsAt > returnAt &&
        instantToLocal(s.departsAt, s.departTz ?? tz).slice(0, 10) === day,
    )
    .sort((a, b) => a.departsAt.getTime() - b.departsAt.getTime());
  const s = legs[0];
  if (!s) return null;
  return textFor(locale).reminders.flightDeparts(
    s.number ?? null,
    localTime(s.departsAt, s.departTz ?? tz),
  );
}

/** Reminders that are still relevant (the thing hasn't happened yet). */
export const upcoming = (rs: ReminderModel[], now = new Date()) =>
  rs.filter((r) => r.targetAt > now);
