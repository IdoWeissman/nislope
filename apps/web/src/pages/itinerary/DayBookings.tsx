import { Link } from 'react-router';
import { ClockIcon } from '../../components/Icons';
import {
  BOOKING_TYPES,
  dayShift,
  directions,
  localDay,
  localTime,
  type LiveState,
} from '../../lib/bookings';
import type { Day } from './queries';
import { useMessages } from '../../lib/language';
import { DirectionsLink } from './DirectionsLink';
import { StatePill } from './StatePill';
import type { DayBookingEntry } from './timeline';

/** A name inside a sentence keeps its own direction (plain text can't carry a <bdi>). */
const isolate = (name: string) => `\u2068${name}\u2069`;

/** Plan-teal stay strip pinned at the top of a day — rules §2 · 03. Links to the stay. */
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
      className="flex min-h-11 items-start gap-2 rounded-control bg-accent-tint px-2.5 py-3 text-xs font-semibold text-accent-strong no-underline hover:text-accent-strong"
    >
      <span aria-hidden="true" className="font-bold tracking-[0.04em]">
        STAY
      </span>
      <span className="sr-only">{t.stay}</span>
      <span className="min-w-0 break-words">
        {stay.isCheckIn && !checkInPlanned
          ? t.checkIn(localTime(stay.booking.startLocal) ?? '', isolate(stay.booking.title))
          : stay.isCheckOut
            ? t.checkOut(localTime(stay.booking.endLocal) ?? '', isolate(stay.booking.title))
            : t.night(Math.max(stay.night, 1), stay.nights, isolate(stay.booking.title))}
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
      className="flex min-h-11 items-start gap-2 rounded-control bg-accent-tint px-2.5 py-3 text-xs font-semibold text-accent-strong no-underline hover:text-accent-strong"
    >
      <span aria-hidden="true" className="font-bold tracking-[0.04em]">
        CAR
      </span>
      <span className="sr-only">{t.car}</span>
      <span className="min-w-0 break-words">
        {t.carDay(car.day, car.days, isolate(car.booking.title), returns)}
      </span>
    </Link>
  );
}

/** Compact, read-only booking card for one day (edit on the booking). Shows the entry's own leg. */
export function BookingCard({
  entry,
  state,
  done = false,
}: {
  entry: DayBookingEntry;
  /** Today: the booking in progress, or the next thing ahead. */
  state?: LiveState;
  /** Already over (the timeline decides: entryStates). */
  done?: boolean;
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
  const way = state && entry.kind !== 'DROP_OFF' ? directions(b, leg) : null;
  const title =
    leg?.fromCode && leg.toCode
      ? `${leg.fromCode} → ${leg.toCode}`
      : carEnd
        ? `${carEnd} · ${b.title}`
        : b.title;
  return (
    <article
      className={`relative flex flex-col gap-1 rounded-card border bg-surface px-3 py-2.5 hover:border-border-input ${needs ? 'border-[1.5px] border-dashed border-attention-ink' : 'border-border'} ${done ? 'bg-surface/60' : ''}`}
    >
      <span className="flex min-h-7 flex-wrap items-center gap-x-2 gap-y-1">
        {/* the same time, in the same place, as an activity's card */}
        {start ? (
          <span
            className={`flex items-center gap-1.5 figures ${done ? 'text-ink-muted' : 'text-accent-strong'}`}
          >
            <ClockIcon size={14} />
            {/* a time range reads left to right in every language */}
            <bdi dir="ltr" className="whitespace-nowrap">
              <span className="text-base font-extrabold">{start}</span>
              {end && <span className="text-xs font-semibold text-ink-secondary">–{end}</span>}
            </bdi>
          </span>
        ) : (
          <span
            className={`text-xs font-semibold ${needs ? 'text-attention-ink' : 'text-ink-muted'}`}
          >
            {m.timeMissing}
          </span>
        )}
        <span
          className={`rounded-chip px-1.5 py-0.5 text-xs font-bold tracking-[0.04em] ${t.chip}`}
        >
          <span className="sr-only">{m.bookingSr(t.label)}</span>
          {t.code}
        </span>
        {state && !done && <StatePill state={state} />}
      </span>
      <span
        className={`text-sm leading-snug font-semibold text-balance wrap-anywhere ${done ? 'text-ink-muted' : ''}`}
      >
        {done && <span className="sr-only">{m.doneSr}</span>}
        {state === 'now' && <span className="sr-only">{m.nowSr}</span>}
        {state === 'next' && <span className="sr-only">{m.nextSr}</span>}
        {/* the whole card opens the booking */}
        <Link
          to={`../bookings/${b.id}`}
          relative="path"
          className="text-inherit no-underline after:absolute after:inset-0 after:rounded-card focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-accent"
        >
          <bdi dir="auto">{title}</bdi>
        </Link>
      </span>
      <span className="truncate text-xs text-ink-muted">
        {[leg?.number ?? b.provider, b.confirmationCode].filter(Boolean).join(' · ')}
      </span>
      {way && <DirectionsLink href={way.url} title={title} />}
    </article>
  );
}
