import { Link } from 'react-router';
import { BOOKING_TYPES, dayShift, localDay, localTime } from '../../lib/bookings';
import type { Day } from './queries';
import { isPast } from '../../lib/format';
import { useMessages } from '../../lib/language';
import { useTrip } from '../../lib/trip';
import { StatePill } from './StatePill';
import type { DayBookingEntry } from './timeline';

/** Plan-blue stay strip pinned at the top of a day — rules §2 · 03. Links to the stay. */
export function StayStrip({ day }: { day: Day }) {
  const t = useMessages().itinerary.strips;
  const { stay } = day;
  if (!stay) return null;
  // When a plan already covers the check-in, the strip just says which night it is.
  const checkInPlanned =
    stay.isCheckIn &&
    day.bookingEntries.some(
      (e) => e.kind === 'CHECK_IN' && e.booking.id === stay.booking.id && e.plan,
    );
  return (
    <Link
      to={`../bookings/${stay.booking.id}`}
      relative="path"
      title={stay.booking.title}
      className="flex min-h-11 items-center gap-2 rounded-control bg-accent-tint px-2.5 py-1.5 text-xs font-semibold text-accent-strong no-underline hover:text-accent-strong"
    >
      <span aria-hidden="true" className="font-bold tracking-[0.04em]">
        STAY
      </span>
      <span className="sr-only">{t.stay}</span>
      <span className="min-w-0 truncate">
        {stay.isCheckIn && !checkInPlanned
          ? t.checkIn(localTime(stay.booking.startLocal) ?? '', stay.booking.title)
          : stay.isCheckOut
            ? t.checkOut(localTime(stay.booking.endLocal) ?? '', stay.booking.title)
            : t.night(Math.max(stay.night, 1), stay.nights, stay.booking.title)}
      </span>
    </Link>
  );
}

/**
 * The rental car on a day between pick-up and return (those two days have their own entries):
 * "Day 2 of 4 · Car rental · Hertz · return Thu, Nov 19". Links to the booking.
 */
export function CarStrip({ day }: { day: Day }) {
  const t = useMessages().itinerary.strips;
  const car = day.carRental;
  if (!car || car.isPickUp || car.isDropOff) return null;
  const returns = localDay(car.booking.endLocal);
  return (
    <Link
      to={`../bookings/${car.booking.id}`}
      relative="path"
      title={car.booking.title}
      className="flex min-h-11 items-center gap-2 rounded-control bg-accent-tint px-2.5 py-1.5 text-xs font-semibold text-accent-strong no-underline hover:text-accent-strong"
    >
      <span aria-hidden="true" className="font-bold tracking-[0.04em]">
        CAR
      </span>
      <span className="sr-only">{t.car}</span>
      <span className="min-w-0 truncate">
        {t.carDay(car.day, car.days, car.booking.title, returns)}
      </span>
    </Link>
  );
}

/** Compact, read-only booking card for one day (edit on the booking). Shows the entry's own leg. */
export function BookingCard({
  entry,
  date,
  state,
}: {
  entry: DayBookingEntry;
  date: string;
  /** Today: the booking in progress, or the next thing ahead. */
  state?: 'now' | 'next';
}) {
  const { booking: b, segment: leg, time: start } = entry;
  const t = BOOKING_TYPES[b.type];
  const m = useMessages().itinerary;
  // A car rental's pick-up or return is one moment, not a span.
  const carEnd =
    entry.kind === 'PICK_UP' ? m.strips.pickUp : entry.kind === 'DROP_OFF' ? m.strips.return : null;
  const endLocal = carEnd ? null : (leg?.arriveLocal ?? b.endLocal);
  // "00:25 +1" when it ends after midnight, as on the booking page.
  const end =
    localTime(endLocal) &&
    `${localTime(endLocal)}${dayShift(leg?.departLocal ?? b.startLocal, endLocal)}`;
  const needs = b.missingFields.length > 0;
  const { trip } = useTrip();
  // Done once it has ended (or started, when it has no end) on this day — same rule as Bookings.
  const doneAt =
    entry.kind === 'DROP_OFF'
      ? b.endLocal
      : endLocal?.slice(0, 10) === date
        ? endLocal
        : (leg?.departLocal ?? b.startLocal);
  const done = isPast(date, localTime(doneAt), trip.timeZone);
  return (
    <Link
      to={`../bookings/${b.id}`}
      relative="path"
      className={`flex flex-col gap-1 rounded-card border bg-surface px-3 py-2.5 text-ink no-underline hover:text-ink ${needs ? 'border-[1.5px] border-dashed border-attention-ink' : 'border-border'} ${done ? 'bg-surface/60' : ''}`}
    >
      <span className="flex min-h-7 items-center justify-between gap-2">
        <span
          className={`rounded-chip px-1.5 py-0.5 text-xs font-bold tracking-[0.04em] ${t.chip}`}
        >
          <span className="sr-only">{m.bookingSr(t.label)}</span>
          {t.code}
        </span>
        {state && !done && <StatePill state={state} />}
        <span className="flex-1" />
        <span
          className={`text-xs font-semibold figures ${needs ? 'text-attention-ink' : 'text-ink-secondary'}`}
        >
          {start ? (end ? `${start}–${end}` : start) : m.timeMissing}
        </span>
      </span>
      <span
        className={`text-sm leading-snug font-semibold text-balance ${done ? 'text-ink-muted' : ''}`}
      >
        {done && <span className="sr-only">{m.doneSr}</span>}
        {state === 'now' && <span className="sr-only">{m.nowSr}</span>}
        {state === 'next' && <span className="sr-only">{m.nextSr}</span>}
        <bdi dir="auto">
          {leg?.fromCode && leg.toCode
            ? `${leg.fromCode} → ${leg.toCode}`
            : carEnd
              ? `${carEnd} · ${b.title}`
              : b.title}
        </bdi>
      </span>
      <span className="truncate text-xs text-ink-muted">
        {[leg?.number ?? b.provider, b.confirmationCode].filter(Boolean).join(' · ')}
      </span>
    </Link>
  );
}
