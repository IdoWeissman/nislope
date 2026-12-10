import { useMutation, useQuery } from '@apollo/client/react';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { PageHeader } from '../components/Bits';
import { Button } from '../components/Button';
import { ChevronDownIcon, PlusIcon } from '../components/Icons';
import { Segmented } from '../components/Segmented';
import { useMaps } from '../lib/maps';
import { Select } from '../components/Select';
import { EmptyState, ErrorState, Skeleton } from '../components/States';
import { useToast } from '../components/Toast';
import { messageFromError } from '../lib/errors';
import { formatDay, nowHHMM, todayIn } from '../lib/format';
import { useNow } from '../lib/useNow';
import { useMemberIndexOf, useTrip } from '../lib/trip';
import { useIsDesktop } from '../lib/useMediaQuery';
import { ActivityCard } from './itinerary/ActivityCard';
import { DayDateContext } from './itinerary/dayDate';
import { AddActivityDialog } from './itinerary/AddActivityDialog';
import { Board, type Column } from './itinerary/Board';
import { BookingCard, CarStrip, StayStrip } from './itinerary/DayBookings';
import { DayCheck } from './itinerary/DayCheck';
import { DayPlanDialog } from './itinerary/DayPlanDialog';
import { PlanningSettings } from './itinerary/PlanningSettings';
import { OutsideDatesNotice, OutsideTripBookings, TripDatesButton } from '../components/TripDates';
import {
  DayPlansDocument,
  ItineraryDocument,
  MoveActivityDocument,
  UNPLANNED,
  type DayPlan,
  type ItineraryActivity,
} from './itinerary/queries';
import {
  dayTimeline,
  doneActivityIds,
  entryStates,
  entryKey,
  orderedActivities,
  shownBookings,
} from './itinerary/timeline';
import { TripMap } from './itinerary/TripMap';
import { TripRibbon } from './itinerary/TripRibbon';

type Items = Record<string, string[]>;

export function ItineraryPage() {
  const { trip, canEdit } = useTrip();
  const avatarIndex = useMemberIndexOf();
  const isDesktop = useIsDesktop();
  const toast = useToast();
  const { data, loading, error, refetch } = useQuery(ItineraryDocument, {
    variables: { id: trip.id },
  });
  // Plans (travel, opening hours) load after the board so it never waits on them.
  const plans = useQuery(DayPlansDocument, { variables: { id: trip.id }, skip: !data });
  const [move] = useMutation(MoveActivityDocument);
  /** Local order while dragging / until the server confirms. */
  const [pending, setPending] = useState<Items | null>(null);
  const [adding, setAdding] = useState<Column | null>(null);
  const [mobileDay, setMobileDay] = useState<string | null>(null);
  const [planFor, setPlanFor] = useState<Column | null>(null);
  const maps = useMaps();
  // Board or Map; kept in the URL so a link (or the back button) returns to the same view.
  const [params, setParams] = useSearchParams();
  const view = maps.mapEnabled && params.get('view') === 'map' ? 'map' : 'board';
  // The destination's clock, ticking: today's done / now / next move on their own (rules §2 · 03).
  const nowMs = useNow();
  const today = todayIn(trip.timeZone, new Date(nowMs));
  const nowTime = nowHHMM(trip.timeZone, new Date(nowMs));

  const { columns, serverItems, byId } = useMemo(() => {
    const t = data?.trip;
    const byId = new Map<string, ItineraryActivity>();
    const serverItems: Items = {};
    const columns: Column[] = [];
    if (!t) return { columns, serverItems, byId };
    const timeOf = (id: string) => byId.get(id)?.startTime;
    if (t.unplannedActivities.length) {
      columns.push({ id: UNPLANNED, label: 'Unplanned', sublabel: 'No day yet' });
      t.unplannedActivities.forEach((a) => byId.set(a.id, a));
      serverItems[UNPLANNED] = orderedActivities(
        t.unplannedActivities.map((a) => a.id),
        timeOf,
      );
    }
    for (const d of t.days) {
      columns.push({
        id: d.id,
        label: `Day ${d.position + 1}`,
        sublabel: formatDay(d.date),
        day: d,
        isToday: d.date.slice(0, 10) === today,
      });
      d.activities.forEach((a) => byId.set(a.id, a));
      // Kept in the order the day shows them (time first), so drag positions line up.
      serverItems[d.id] = orderedActivities(
        d.activities.map((a) => a.id),
        timeOf,
      );
    }
    return { columns, serverItems, byId };
  }, [data, today]);

  const items = pending ?? serverItems;

  // Today's plans that are already over: their warnings no longer ask anything of anyone, so they
  // drop out of the day check, the cards and the day plan (rules §2 · 03 Day check).
  const doneToday = useMemo(() => {
    const col = columns.find((c) => c.isToday);
    if (!col?.day) return new Set<string>();
    const entries = dayTimeline(
      items[col.id] ?? [],
      (id) => byId.get(id)?.startTime,
      shownBookings(col.day),
    );
    return doneActivityIds(entries, entryStates(entries, true, nowTime));
  }, [columns, items, byId, nowTime]);

  const { planByDay, issuesById } = useMemo(() => {
    const planByDay = new Map<string, DayPlan>();
    const issuesById = new Map<string, string[]>();
    for (const d of plans.data?.trip?.days ?? []) {
      const plan = d.plan.issues.some((i) => i.activityId && doneToday.has(i.activityId))
        ? {
            ...d.plan,
            issues: d.plan.issues.filter((i) => !i.activityId || !doneToday.has(i.activityId)),
          }
        : d.plan;
      planByDay.set(d.id, plan);
      for (const i of plan.issues)
        if (i.activityId)
          issuesById.set(i.activityId, [...(issuesById.get(i.activityId) ?? []), i.message]);
    }
    return { planByDay, issuesById };
  }, [plans.data, doneToday]);
  const planSettings = plans.data?.trip;
  const refreshAll = () => Promise.all([refetch(), plans.refetch()]);

  const moveTo = async (activityId: string, columnId: string, position: number) => {
    try {
      await move({
        variables: {
          input: { activityId, dayId: columnId === UNPLANNED ? null : columnId, position },
        },
      });
      await refetch();
      setPending(null);
      void plans.refetch();
    } catch (err) {
      setPending(null); // snap back to the server's order
      toast(
        messageFromError(err, "Couldn't move that activity — it's back where it was."),
        'error',
      );
    }
  };

  // Desktop: "Add activity" leads (placing things on days is what this screen is for), with
  // proposing an idea for a vote one step beside it. Phones keep the first screen for the day:
  // no instructions, and both actions sit under the day.
  const addTo =
    columns.find((c) => c.isToday) ?? columns.find((c) => c.id !== UNPLANNED) ?? columns[0];
  const header = (
    <PageHeader
      title="Itinerary"
      subtitle={
        view === 'map'
          ? 'Where everything is. Pick a day to see its stops in order.'
          : 'Each day runs in time order. Drag an activity to another day; ones without a time can be reordered.'
      }
      subtitleClassName="max-lg:hidden"
      actions={
        canEdit &&
        isDesktop &&
        addTo && (
          <>
            <Link to="../proposals" className={SECONDARY_LINK}>
              Propose an idea
            </Link>
            <Button onClick={() => setAdding(addTo)}>
              <PlusIcon />
              Add activity
            </Button>
          </>
        )
      }
    />
  );

  if (loading && !data) {
    return (
      <div className="flex flex-col gap-6" aria-busy="true">
        {header}
        {/* ribbon placeholder, so nothing shifts when the days arrive */}
        <Skeleton className="-mb-2 h-[69px] rounded-card" />
        <div className="flex gap-4 overflow-hidden">
          {Array.from({ length: isDesktop ? 4 : 1 }, (_, i) => (
            <div
              key={i}
              className="flex w-full flex-none flex-col gap-2.5 rounded-card bg-surface-column p-3 md:w-68"
            >
              <Skeleton className="h-6 w-24 rounded-control" />
              <Skeleton className="h-11 rounded-control" />
              <Skeleton className="h-23 rounded-card" />
              <Skeleton className="h-23 rounded-card" />
            </div>
          ))}
        </div>
      </div>
    );
  }
  if (error)
    return (
      <div className="flex flex-col gap-6">
        {header}
        <ErrorState message="We couldn't load the itinerary." onRetry={() => void refetch()} />
      </div>
    );
  if (columns.length === 0)
    return (
      <div className="flex flex-col gap-6">
        {header}
        <EmptyState
          title="No days yet"
          body="This trip has no dates, so there's nothing to lay out by day. Ideas can still be proposed and voted on."
          action={
            <Link to="../proposals" className="flex min-h-11 items-center text-sm font-semibold">
              Go to proposals
            </Link>
          }
        />
      </div>
    );

  // Phones open on today while the trip is on, otherwise on the first day.
  const selectedDay =
    mobileDay && items[mobileDay]
      ? mobileDay
      : (columns.find((c) => c.isToday)?.id ??
        columns.find((c) => c.id !== UNPLANNED)?.id ??
        columns[0]!.id);

  return (
    <div className="flex flex-col gap-6">
      {header}

      <OutsideDatesNotice />

      {/* one row on phones too: the view, then the trip's planning settings, compact */}
      <div className="flex items-center justify-between gap-2 lg:flex-wrap lg:gap-3">
        {maps.mapEnabled && (
          <Segmented
            label="Itinerary view"
            value={view}
            onChange={(v) =>
              setParams(
                (p) => {
                  if (v === 'map') p.set('view', 'map');
                  else p.delete('view');
                  return p;
                },
                { replace: true },
              )
            }
            className="shrink-0 self-start"
            options={[
              { value: 'board', label: 'Board' },
              { value: 'map', label: 'Map' },
            ]}
          />
        )}
        <div className="flex min-w-0 items-center gap-2 lg:flex-wrap">
          {planSettings && (
            <PlanningSettings
              tripId={trip.id}
              pace={planSettings.pace}
              getAround={planSettings.getAround}
              canEdit={canEdit}
              onChanged={() => plans.refetch()}
              compact={!isDesktop}
            />
          )}
          <TripDatesButton compact={!isDesktop} />
        </div>
      </div>

      {view === 'map' && maps.browserKey ? (
        <TripMap
          columns={columns}
          items={items}
          byId={byId}
          browserKey={maps.browserKey}
          mapId={maps.mapId}
          todayId={columns.find((c) => c.isToday)?.id ?? null}
        />
      ) : isDesktop ? (
        <Board
          columns={columns}
          items={items}
          byId={byId}
          currency={trip.currency}
          avatarIndex={avatarIndex}
          canEdit={canEdit}
          onItemsChange={setPending}
          onMove={(id, col, pos) => void moveTo(id, col, pos)}
          onAdd={setAdding}
          plans={planByDay}
          plansLoading={plans.loading}
          issuesById={issuesById}
          onOpenPlan={setPlanFor}
          nowTime={nowTime}
        />
      ) : (
        <MobileDayList
          columns={columns}
          items={items}
          byId={byId}
          selected={selectedDay}
          onSelect={setMobileDay}
          currency={trip.currency}
          avatarIndex={avatarIndex}
          canEdit={canEdit}
          onMove={(id, col) => {
            const next = Object.fromEntries(
              Object.entries(items).map(([k, v]) => [k, v.filter((x) => x !== id)]),
            );
            next[col] = [...(next[col] ?? []), id];
            setPending(next);
            void moveTo(id, col, next[col]!.length - 1);
          }}
          onAdd={setAdding}
          plans={planByDay}
          plansLoading={plans.loading}
          issuesById={issuesById}
          onOpenPlan={setPlanFor}
          nowTime={nowTime}
        />
      )}

      <OutsideTripBookings />

      {planFor && planSettings && planByDay.get(planFor.id) && (
        <DayPlanDialog
          tripId={trip.id}
          dayId={planFor.id}
          dayName={`${planFor.label} · ${planFor.sublabel}`}
          plan={planByDay.get(planFor.id)!}
          bookings={planFor.day ? shownBookings(planFor.day) : []}
          pace={planSettings.pace}
          getAround={planSettings.getAround}
          canEdit={canEdit}
          onClose={() => setPlanFor(null)}
          onChanged={refreshAll}
        />
      )}

      {adding && (
        <AddActivityDialog
          tripId={trip.id}
          dayId={adding.id === UNPLANNED ? null : adding.id}
          dayLabel={adding.label}
          onClose={() => setAdding(null)}
        />
      )}
    </div>
  );
}

interface MobileProps {
  columns: Column[];
  items: Items;
  byId: Map<string, ItineraryActivity>;
  selected: string;
  onSelect: (id: string) => void;
  currency: string;
  avatarIndex: (userId: string) => number;
  canEdit: boolean;
  onMove: (activityId: string, columnId: string) => void;
  onAdd: (column: Column) => void;
  plans: Map<string, DayPlan>;
  plansLoading: boolean;
  issuesById: Map<string, string[]>;
  onOpenPlan: (column: Column) => void;
  /** "HH:MM" at the destination, for today's done / now / next. */
  nowTime: string;
}

const SECONDARY_LINK =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-control border-[1.5px] border-border bg-surface px-5 text-body font-bold text-ink no-underline hover:border-border-input hover:text-ink';

/** "2 bookings · 3 activities" — every card on the day is counted. */
function dayCount(activities: number, bookings: number) {
  const part = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  return [
    bookings ? part(bookings, 'booking', 'bookings') : null,
    activities ? part(activities, 'activity', 'activities') : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** M1 — one day at a time with a day picker; "Move to" replaces drag on touch. */
function MobileDayList({
  columns,
  items,
  byId,
  selected,
  onSelect,
  currency,
  avatarIndex,
  canEdit,
  onMove,
  onAdd,
  plans,
  plansLoading,
  issuesById,
  onOpenPlan,
  nowTime,
}: MobileProps) {
  const column = columns.find((c) => c.id === selected)!;
  const date = column.day?.date.slice(0, 10) ?? '';
  const bookings = column.day ? shownBookings(column.day) : [];
  const ids = items[selected] ?? [];
  const entries = dayTimeline(ids, (id) => byId.get(id)?.startTime, bookings);
  const states = entryStates(entries, !!column.isToday, nowTime);
  // Mid-trip the day leads with what's next: what's already over folds into one row.
  const done = entries.flatMap((e, i) => (states[i] === 'done' ? [{ e, i }] : []));
  const rest = entries.flatMap((e, i) => (states[i] === 'done' ? [] : [{ e, i }]));

  const card = ({ e, i }: { e: (typeof entries)[number]; i: number }) => {
    const st = states[i];
    const state = st === 'now' || st === 'next' ? st : undefined;
    if (e.kind === 'booking')
      return <BookingCard key={entryKey(e.entry)} entry={e.entry} date={date} state={state} />;
    const a = byId.get(e.id);
    if (!a) return null;
    // A booked plan moves with its booking, and a finished one stays where it happened.
    const movable = canEdit && !a.booking && st !== 'done';
    return (
      <ActivityCard
        key={e.id}
        activity={a}
        currency={currency}
        avatarIndex={avatarIndex(a.createdBy.id)}
        issues={issuesById.get(a.id)}
        state={state}
        control={
          movable && (
            <span className="w-36 shrink-0">
              <Select
                aria-label={`Move ${a.title} to another day`}
                placeholder="Move to…"
                value={undefined}
                onValueChange={(col) => onMove(e.id, col)}
                options={columns
                  .filter((c) => c.id !== selected)
                  .map((c) => ({
                    value: c.id,
                    label: c.id === UNPLANNED ? 'Unplanned' : `${c.label} · ${c.sublabel}`,
                  }))}
              />
            </span>
          )
        }
      />
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <TripRibbon
        columns={columns}
        items={items}
        byId={byId}
        active={new Set([selected])}
        mode="select"
        onPick={onSelect}
      />
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 className="text-lg font-extrabold">
          {column.label} · {column.sublabel}
          {column.isToday && <span className="sr-only">, today</span>}
        </h2>
        {(ids.length > 0 || bookings.length > 0) && (
          <span className="text-meta text-ink-muted">{dayCount(ids.length, bookings.length)}</span>
        )}
      </div>
      {column.day && <StayStrip day={column.day} />}
      {column.day && <CarStrip day={column.day} />}
      {column.day && (
        <DayCheck
          plan={plans.get(column.id)}
          loading={plansLoading}
          dayName={`${column.label}, ${column.sublabel}`}
          onOpen={() => onOpenPlan(column)}
        />
      )}
      {ids.length === 0 && bookings.length === 0 && (
        <EmptyState
          title="Nothing planned yet"
          body="Add an activity, or propose an idea for the group to vote on."
        />
      )}
      <DayDateContext.Provider value={date}>
        {done.length > 0 && (
          <details className="group rounded-card bg-surface-column">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 text-sm font-semibold text-ink-secondary">
              {done.length} done earlier
              <ChevronDownIcon size={16} className="transition-transform group-open:rotate-180" />
            </summary>
            <div className="flex flex-col gap-2.5 px-2 pb-2">{done.map(card)}</div>
          </details>
        )}
        {rest.map(card)}
      </DayDateContext.Provider>
      {canEdit && (
        <div className="flex flex-col gap-1">
          <button
            type="button"
            onClick={() => onAdd(column)}
            className="flex min-h-12 items-center justify-center gap-2 rounded-control bg-sign text-body font-bold text-white hover:bg-sign-raised"
          >
            <PlusIcon />
            Add activity
          </button>
          <Link
            to="../proposals"
            className="flex min-h-11 items-center justify-center text-sm font-bold"
          >
            Or propose an idea for the group
          </Link>
        </div>
      )}
    </div>
  );
}
