import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { useId, useState } from 'react';
import { Link } from 'react-router';
import { graphql } from '../gql';
import { BOOKING_TYPES } from '../lib/bookings';
import { formatDateRange, formatDay } from '../lib/format';
import { messageFromError } from '../lib/errors';
import { useMessages } from '../lib/language';
import { useTrip } from '../lib/trip';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { DateInputField } from './Fields';
import { MoveBookingDialog } from './MoveBookingDialog';
import { AlertIcon, CalendarIcon } from './Icons';
import { useToast } from './Toast';

const TripDatesCheckDocument = graphql(`
  query TripDatesCheck($id: ID!) {
    trip(id: $id) {
      id
      startDate
      endDate
      nearMissBookings {
        id
        title
      }
      outsideBookings {
        id
        type
        title
        startLocal
      }
      datesToFit {
        startDate
        endDate
      }
    }
  }
`);

const UpdateTripDatesDocument = graphql(`
  mutation UpdateTripDates($tripId: ID!, $startDate: Date!, $endDate: Date!) {
    updateTripDates(tripId: $tripId, startDate: $startDate, endDate: $endDate) {
      unplannedCount
      trip {
        id
        startDate
        endDate
      }
    }
  }
`);

const day = (iso: string) => iso.slice(0, 10);
const DAY_MS = 24 * 60 * 60 * 1000;
const dayCount = (start: string, end: string) =>
  Math.round((Date.parse(end) - Date.parse(start)) / DAY_MS) + 1;

/** Changes the trip's dates; every screen refetches what it shows. */
function useChangeDates() {
  const { trip } = useTrip();
  const toast = useToast();
  const t = useMessages().overview.dates;
  const [mutate, { loading }] = useMutation(UpdateTripDatesDocument, {
    refetchQueries: 'active',
    awaitRefetchQueries: true,
  });
  const change = async (startDate: string, endDate: string) => {
    try {
      const res = await mutate({ variables: { tripId: trip.id, startDate, endDate } });
      const moved = res.data?.updateTripDates.unplannedCount ?? 0;
      toast(t.changed(formatDateRange(startDate, endDate)) + (moved ? t.moved(moved) : ''));
      return true;
    } catch (err) {
      toast(messageFromError(err, t.changeFailed), 'error');
      return false;
    }
  };
  return { change, loading };
}

/**
 * Near misses (GLOSSARY): bookings just outside the trip's dates have no day on the itinerary
 * (rules §2 · 03 Outside the dates). This says which, and offers the dates that fit them in one click.
 */
export function OutsideDatesNotice() {
  const { trip, canEdit } = useTrip();
  const { data } = useQuery(TripDatesCheckDocument, { variables: { id: trip.id } });
  const { change, loading } = useChangeDates();
  const [picking, setPicking] = useState(false);
  const m = useMessages().overview.dates;
  const t = data?.trip;
  if (!t || t.nearMissBookings.length === 0) return null;
  const names = t.nearMissBookings.map((b) => b.title);
  const fit = t.datesToFit;
  const range = formatDateRange(t.startDate, t.endDate);

  return (
    <section
      aria-label={m.nearMissLabel}
      className="flex flex-col gap-3 rounded-card border border-attention bg-tint-orange px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="flex items-start gap-2.5 text-sm text-attention-ink">
        <AlertIcon size={20} className="mt-px shrink-0" />
        <span>
          {names.length === 1 ? (
            <>
              <strong>
                <bdi>{names[0]}</bdi>
              </strong>
              {m.oneOutside(range)}
            </>
          ) : (
            <>
              <strong>{m.manyOutside(names.length, range)}</strong>
              {m.manyTail(names.join(' · '))}
            </>
          )}
        </span>
      </p>
      {canEdit && fit && (
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button
            variant="secondary"
            disabled={loading}
            onClick={() => void change(day(fit.startDate), day(fit.endDate))}
          >
            {loading ? m.changing : m.changeTo(formatDateRange(fit.startDate, fit.endDate))}
          </Button>
          <Button variant="ghost" onClick={() => setPicking(true)}>
            {m.otherDates}
          </Button>
        </div>
      )}
      {picking && <TripDatesDialog onClose={() => setPicking(false)} />}
    </section>
  );
}

/**
 * Bookings more than 2 days from the trip's dates (GLOSSARY "Outside the trip"), listed apart
 * from the itinerary. They don't look like a date mistake, so editors get Move (to another trip)
 * instead of a dates suggestion (rules §2 · 03).
 * Says nothing while loading, on an error, or when there are none.
 */
export function OutsideTripBookings() {
  const { trip, canEdit } = useTrip();
  const client = useApolloClient();
  const [moving, setMoving] = useState<{ id: string; title: string } | null>(null);
  const { data } = useQuery(TripDatesCheckDocument, { variables: { id: trip.id } });
  const m = useMessages().overview.dates;
  const t = data?.trip;
  if (!t || t.outsideBookings.length === 0) return null;
  return (
    <section
      aria-labelledby="outside-trip"
      className="flex min-w-0 flex-col rounded-card border border-border bg-surface px-5 pt-3 pb-2"
    >
      <h2 id="outside-trip" className="text-base font-extrabold">
        {m.outsideTitle}
      </h2>
      <p className="pb-2 text-meta text-ink-muted">
        {m.outsideBody(formatDateRange(t.startDate, t.endDate))}
      </p>
      <ul>
        {t.outsideBookings.map((b) => {
          const type = BOOKING_TYPES[b.type];
          return (
            <li key={b.id} className="flex items-center gap-2 border-t border-border">
              <Link
                to={`../bookings/${b.id}`}
                relative="path"
                className="flex min-h-11 min-w-0 flex-1 items-center gap-3 py-2.5 text-ink no-underline hover:text-accent-strong"
              >
                <span
                  className={`shrink-0 rounded-chip px-1.5 py-0.5 text-xs font-bold tracking-[0.04em] ${type.chip}`}
                >
                  <span className="sr-only">{m.typeBooking(type.label)}</span>
                  {type.code}
                </span>
                <span className="flex min-w-0 flex-col">
                  <bdi dir="auto" className="block truncate text-sm font-bold">
                    {b.title}
                  </bdi>
                  {b.startLocal && (
                    <span className="text-meta text-ink-muted figures">
                      {formatDay(b.startLocal.slice(0, 10))}
                    </span>
                  )}
                </span>
              </Link>
              {canEdit && (
                <Button
                  variant="ghost"
                  className="shrink-0 px-3 text-sm"
                  onClick={() => setMoving({ id: b.id, title: b.title })}
                >
                  {m.move}
                  <span className="sr-only">{m.moveSr(b.title)}</span>
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {moving && (
        <MoveBookingDialog
          tripId={trip.id}
          bookingId={moving.id}
          title={moving.title}
          onClose={() => setMoving(null)}
          onMoved={() => client.refetchQueries({ include: 'active' }).then(() => undefined)}
        />
      )}
    </section>
  );
}

/** "Nov 21 – 24" with a calendar icon: opens the trip-dates dialog (editors). */
/** Editors: the trip's dates, opening Trip dates. `compact` (phones) shows just the calendar icon. */
export function TripDatesButton({ compact = false }: { compact?: boolean } = {}) {
  const { trip, canEdit } = useTrip();
  const [open, setOpen] = useState(false);
  const m = useMessages().overview.dates;
  if (!canEdit) return null;
  const range = formatDateRange(trip.startDate, trip.endDate);
  return (
    <>
      <Button
        variant="secondary"
        className={compact ? 'size-11 shrink-0 px-0!' : 'px-4 text-sm'}
        onClick={() => setOpen(true)}
        aria-label={compact ? m.buttonLabel(range) : undefined}
      >
        <CalendarIcon size={16} />
        {!compact && (
          <>
            {range}
            <span className="sr-only">{m.buttonSr}</span>
          </>
        )}
      </Button>
      {open && <TripDatesDialog onClose={() => setOpen(false)} />}
    </>
  );
}

export function TripDatesDialog({ onClose }: { onClose: () => void }) {
  const { trip } = useTrip();
  const { data } = useQuery(TripDatesCheckDocument, { variables: { id: trip.id } });
  const { change, loading } = useChangeDates();
  const [start, setStart] = useState(day(trip.startDate));
  const [end, setEnd] = useState(day(trip.endDate));
  const all = useMessages();
  const m = all.overview.dates;
  const fit = data?.trip?.datesToFit;
  const error =
    !start || !end
      ? m.pickBoth
      : end < start
        ? m.endAfterStart
        : dayCount(start, end) > 60
          ? m.tooLong
          : null;
  const formId = useId();
  const shorter = !error && (start > day(trip.startDate) || end < day(trip.endDate));

  return (
    <Dialog
      open
      onClose={onClose}
      title={m.dialogTitle}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {all.common.cancel}
          </Button>
          <Button type="submit" form={formId} disabled={loading || !!error}>
            {loading ? all.common.saving : m.save}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!error) void change(start, end).then((ok) => ok && onClose());
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <DateInputField label={m.starts} value={start} onChange={setStart} />
          <DateInputField label={m.ends} value={end} onChange={setEnd} min={start} error={error} />
        </div>
        {fit && (
          <p className="text-[13px] text-ink-secondary">
            {m.bookingsRun(formatDateRange(fit.startDate, fit.endDate))}{' '}
            <button
              type="button"
              className="min-h-11 font-semibold text-accent-strong underline"
              onClick={() => {
                setStart(day(fit.startDate));
                setEnd(day(fit.endDate));
              }}
            >
              {m.useThose}
            </button>
          </p>
        )}
        {shorter && <p className="text-[13px] text-ink-muted">{m.shorter}</p>}
      </form>
    </Dialog>
  );
}
