import { useQuery } from '@apollo/client/react';
import { useState } from 'react';
import { Link } from 'react-router';
import { AvatarStack } from '../components/Bits';
import { Button } from '../components/Button';
import { PlusIcon } from '../components/Icons';
import { Segmented } from '../components/Segmented';
import { EmptyState, ErrorState, Skeleton } from '../components/States';
import { graphql } from '../gql';
import { daysUntil, formatDateRange } from '../lib/format';
import { CreateTripDialog } from './CreateTripDialog';
import { useMessages } from '../lib/language';
import { type Messages } from '../lib/i18n/messages';

const TripsQuery = graphql(`
  query Trips {
    trips {
      id
      name
      destination
      startDate
      endDate
      proposalCounts {
        proposed
        scheduled
      }
      members {
        user {
          id
          name
        }
      }
    }
  }
`);

/** Trip plates: the sign blue, its raised tone, and money green — white type on all three. */

const TINTS = ['bg-sign text-white', 'bg-sign-raised text-white', 'bg-money text-white'];

type Filter = 'upcoming' | 'past';

function status(start: string, end: string, tr: Messages['trips']) {
  const toStart = daysUntil(start);
  const toEnd = daysUntil(end);
  if (toEnd < 0) return { past: true, label: tr.past, countdown: '' };
  if (toStart <= 0) return { past: false, label: tr.happeningNow, countdown: '' };
  return {
    past: false,
    label: tr.upcoming,
    countdown: toStart === 1 ? tr.tomorrow : tr.inDays(toStart),
  };
}

/** One tick per trip day — the itinerary's columns in miniature; days already lived are filled. */
function DayStrip({ start, end }: { start: string; end: string }) {
  const total = Math.max(1, daysUntil(end) - daysUntil(start) + 1);
  const lived = Math.min(total, Math.max(0, -daysUntil(start) + 1));
  const t = useMessages();
  return (
    <span className="flex items-center gap-2">
      <span aria-hidden="true" className="flex min-w-0 flex-1 gap-1">
        {Array.from({ length: Math.min(total, 21) }, (_, d) => (
          <span
            key={d}
            className={`h-1.5 flex-1 rounded-full ${d < lived ? 'bg-signal' : 'bg-current opacity-30'}`}
          />
        ))}
      </span>
      <span className="shrink-0 text-xs font-semibold figures">{t.common.days(total)}</span>
    </span>
  );
}

export function TripsPage() {
  const { data, loading, error, refetch } = useQuery(TripsQuery);
  const tr = useMessages().trips;
  const [filter, setFilter] = useState<Filter>('upcoming');
  const [creating, setCreating] = useState(false);
  /** Skeletons only before the first response — refetches update silently. */
  const initialLoading = loading && !data;
  const all = data?.trips ?? [];
  const trips = all.filter((t) => daysUntil(t.endDate) < 0 === (filter === 'past'));
  const upcoming = all.filter((t) => daysUntil(t.endDate) >= 0).length;

  return (
    <main className="mx-auto flex max-w-[1240px] flex-col gap-10 px-4 pt-12 pb-16 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-[32px] font-bold tracking-[-0.02em]">{tr.title}</h1>
          {!initialLoading && (
            <p className="text-[15px] text-ink-muted">
              {tr.counts(upcoming, all.length - upcoming)}
            </p>
          )}
        </div>
        <Button onClick={() => setCreating(true)}>
          <PlusIcon />
          {tr.newTrip}
        </Button>
      </div>

      <Segmented
        label={tr.filter}
        value={filter}
        onChange={setFilter}
        className="self-start"
        options={[
          { value: 'upcoming', label: tr.upcoming },
          { value: 'past', label: tr.past },
        ]}
      />

      {error && <ErrorState message={tr.loadFailed} onRetry={() => void refetch()} />}

      <section
        aria-label={tr.trips}
        className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-6"
      >
        {initialLoading &&
          Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-[280px]" />)}

        {trips.map((trip, i) => {
          const s = status(trip.startDate, trip.endDate, tr);
          return (
            <Link
              key={trip.id}
              to={`/trips/${trip.id}`}
              className="flex flex-col overflow-hidden rounded-card border border-border bg-surface text-ink no-underline hover:border-border-input"
            >
              <div
                className={`flex h-[132px] flex-col justify-between gap-2 p-4 ${TINTS[i % TINTS.length]}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`rounded-full px-3 py-1.5 text-[13px] font-bold ${s.countdown || s.past ? 'bg-white/15' : 'bg-signal text-sign'}`}
                  >
                    {s.label}
                  </span>
                  {s.countdown && <span className="text-[13px] font-semibold">{s.countdown}</span>}
                </div>
                <div className="flex flex-col gap-2">
                  <span className="truncate text-[28px] leading-none font-extrabold tracking-[-0.02em]">
                    {trip.destination.split(',')[0]}
                  </span>
                  <DayStrip start={trip.startDate} end={trip.endDate} />
                </div>
              </div>
              <div className="flex flex-col gap-3.5 p-5">
                <div className="flex flex-col gap-1">
                  <span className="text-lg font-bold">{trip.name}</span>
                  <span className="text-sm text-ink-muted">
                    {trip.destination} · {formatDateRange(trip.startDate, trip.endDate)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <AvatarStack
                    people={trip.members.map((m, index) => ({
                      id: m.user.id,
                      name: m.user.name,
                      index,
                    }))}
                    max={4}
                  />
                  <span className="text-[13px] text-ink-muted">
                    {tr.activities(trip.proposalCounts.scheduled)} ·{' '}
                    {tr.openVotes(trip.proposalCounts.proposed)}
                  </span>
                </div>
              </div>
            </Link>
          );
        })}

        {!initialLoading && filter === 'upcoming' && (
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="flex min-h-[280px] flex-col items-center justify-center gap-2.5 rounded-card border-[1.5px] border-dashed border-border-input text-[15px] font-semibold text-ink-secondary hover:bg-surface"
          >
            <span className="flex size-11 items-center justify-center rounded-full bg-surface-muted">
              <PlusIcon size={20} />
            </span>
            {tr.planNew}
          </button>
        )}
      </section>

      {!initialLoading && !error && filter === 'past' && trips.length === 0 && (
        <EmptyState title={tr.noPast} body={tr.noPastBody} />
      )}

      {creating && <CreateTripDialog onClose={() => setCreating(false)} />}
    </main>
  );
}
