import { useMutation, useQuery } from '@apollo/client/react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { PageHeader } from '../components/Bits';
import { Button } from '../components/Button';
import { CheckIcon, PlusIcon } from '../components/Icons';
import { Segmented } from '../components/Segmented';
import { useMaps } from '../lib/maps';
import { EmptyState, ErrorState, Skeleton } from '../components/States';
import { useToast } from '../components/Toast';
import { firstFreeSlot, nextFreeTime, type Fitting } from '../lib/activityForm';
import { isOver, liveState, localTime } from '../lib/bookings';
import type { PlanTime } from '../lib/partOfDay';
import { messageFromError } from '../lib/errors';
import { formatDay, nowHHMM, todayIn } from '../lib/format';
import { messagesFor } from '../lib/i18n/messages';
import { asksWho } from '../lib/joining';
import { keepMine, keptMine } from '../lib/myPlans';
import { useMessages } from '../lib/language';
import { useNow } from '../lib/useNow';
import { useMemberIndexOf, useTrip } from '../lib/trip';
import { useIsDesktop } from '../lib/useMediaQuery';
import { ActivityCard } from './itinerary/ActivityCard';
import { ActivityDialog } from './itinerary/ActivityDialog';
import { ActivityFormDialog } from './itinerary/ActivityFormDialog';
import { Board, type Column } from './itinerary/Board';
import { AwayLine, DoneFold, HiddenLine, NothingElse } from './itinerary/DayParts';
import { BookingCard, CarStrip, StayStrip } from './itinerary/DayBookings';
import { dayTitle } from './itinerary/days';
import { DayCheck } from './itinerary/DayCheck';
import { DayPlanDialog } from './itinerary/DayPlanDialog';
import { DayRouteLinks } from './itinerary/DayRouteLinks';
import { PlanningSettings } from './itinerary/PlanningSettings';
import { OutsideDatesNotice, OutsideTripBookings, TripDatesButton } from '../components/TripDates';
import {
  DayPlansDocument,
  ItineraryDocument,
  MoveActivityDocument,
  RemoveActivityDocument,
  RestoreActivityDocument,
  UNPLANNED,
  type DayPlan,
  type ItineraryActivity,
  type PlanIssue,
} from './itinerary/queries';
import { routeOfDay } from './itinerary/routeOfDay';
import {
  dayTimeline,
  doneActivityIds,
  dayRows,
  entryStates,
  entryKey,
  orderedActivities,
  shownBookings,
  visibleItems,
  withEnds,
} from './itinerary/timeline';
import { TripMap } from './itinerary/TripMap';
import { TripRibbon } from './itinerary/TripRibbon';

type Items = Record<string, string[]>;
const NONE = new Set<string>();

export function ItineraryPage() {
  const { trip, canEdit } = useTrip();
  const t = useMessages().itinerary;
  const avatarIndex = useMemberIndexOf();
  const isDesktop = useIsDesktop();
  const toast = useToast();
  const { data, loading, error, refetch } = useQuery(ItineraryDocument, {
    variables: { id: trip.id },
  });
  // Plans (travel, opening hours) load after the board so it never waits on them.
  const plans = useQuery(DayPlansDocument, { variables: { id: trip.id }, skip: !data });
  const [move] = useMutation(MoveActivityDocument);
  const [remove, { loading: removing }] = useMutation(RemoveActivityDocument);
  const [restore] = useMutation(RestoreActivityDocument);
  /** Local order while dragging / until the server confirms. */
  const [pending, setPending] = useState<Items | null>(null);
  const [removeFailed, setRemoveFailed] = useState<string | null>(null);
  const [planFor, setPlanFor] = useState<Column | null>(null);
  const maps = useMaps();
  // Board or Map; kept in the URL so a link (or the back button) returns to the same view.
  const [params, setParams] = useSearchParams();
  const setParam = (change: (p: URLSearchParams) => unknown) =>
    setParams(
      (p) => {
        change(p);
        return p;
      },
      { replace: true },
    );
  // What's open is in the address too, so Back closes it: the opened activity, and the form that
  // edits one (over it, or over the day plan) or adds one.
  const openId = params.get('activity');
  const editId = canEdit ? params.get('edit') : null;
  const show = (key: 'activity' | 'edit' | 'add', value: string) =>
    setParams((p) => {
      p.set(key, value);
      return p;
    });
  const hide = (key: 'activity' | 'edit' | 'add') => setParam((p) => p.delete(key));
  const addOn = (column: Column) => show('add', dayKey(column));
  const view = maps.mapEnabled && params.get('view') === 'map' ? 'map' : 'board';
  // The destination's clock, ticking: today's done / now / next move on their own (rules §2 · 03).
  const nowMs = useNow();
  const today = todayIn(trip.timeZone, new Date(nowMs));
  const nowTime = nowHHMM(trip.timeZone, new Date(nowMs));

  const { columns, serverItems, byId } = useMemo(() => {
    const tr = data?.trip;
    const byId = new Map<string, ItineraryActivity>();
    const serverItems: Items = {};
    const columns: Column[] = [];
    if (!tr) return { columns, serverItems, byId };
    const planOf = (id: string) => byId.get(id);
    if (tr.unplannedActivities.length) {
      columns.push({ id: UNPLANNED, label: t.unplanned, sublabel: t.noDayYet });
      tr.unplannedActivities.forEach((a) => byId.set(a.id, a));
      serverItems[UNPLANNED] = orderedActivities(
        tr.unplannedActivities.map((a) => a.id),
        planOf,
      );
    }
    for (const d of tr.days) {
      columns.push({
        id: d.id,
        label: t.dayN(d.position + 1),
        sublabel: formatDay(d.date),
        day: d,
        isToday: d.date.slice(0, 10) === today,
        isPast: d.date.slice(0, 10) < today,
      });
      d.activities.forEach((a) => byId.set(a.id, a));
      // Kept in the order the day shows them (time first), so drag positions line up.
      serverItems[d.id] = orderedActivities(
        d.activities.map((a) => a.id),
        planOf,
      );
    }
    return { columns, serverItems, byId };
  }, [data, today, t]);

  const items = pending ?? serverItems;

  // My plans leaves out what the viewer said they're out of. The filter is there
  // wherever there's a group to split up, so it can be found before anyone says no.
  const isGroup = trip.members.length > 1;
  const outIds = useMemo(
    () =>
      new Set(
        [...byId.values()]
          .filter((a) => asksWho(a, trip.members.length) && a.viewerJoining === false)
          .map((a) => a.id),
      ),
    [byId, trip.members.length],
  );
  const [mineKept, setMineKept] = useState(() => keptMine(trip.id));
  const mine = isGroup && (params.get('mine') === '1' || mineKept);
  const setMine = (on: boolean) => {
    setMineKept(on);
    keepMine(trip.id, on);
    setParam((p) => (on ? p.set('mine', '1') : p.delete('mine')));
    // it said a plan is hidden
    if (!on) closeLeftOut.current?.();
  };
  const closeLeftOut = useRef<() => void>(undefined);
  const hidden = mine ? outIds : NONE;

  // Plans that are already over: their warnings no longer ask anything of anyone, so they drop
  // out of the day check, the cards and the day plan (rules §2 · 03 Day check).
  const doneIds = useMemo(() => {
    const done = new Set<string>();
    for (const col of columns) {
      if (!col.isToday && !col.isPast) continue;
      const entries = withEnds(
        dayTimeline(
          items[col.id] ?? [],
          (id) => byId.get(id),
          col.day ? shownBookings(col.day) : [],
        ),
        col.day,
        byId,
      );
      doneActivityIds(entries, entryStates(entries, col, nowTime)).forEach((id) => done.add(id));
    }
    return done;
  }, [columns, items, byId, nowTime]);

  /** A day's rows with their states, as the board and the phone's day show them. */
  const rowsOf = (col: Column) =>
    dayRows(
      withEnds(
        dayTimeline(
          items[col.id] ?? [],
          (id) => byId.get(id),
          col.day ? shownBookings(col.day) : [],
        ),
        col.day,
        byId,
      ),
      col,
      nowTime,
      outIds,
      hidden,
    );

  const { planByDay, issuesById } = useMemo(() => {
    const planByDay = new Map<string, DayPlan>();
    const issuesById = new Map<string, PlanIssue[]>();
    const past = new Set(columns.filter((c) => c.isPast).map((c) => c.id));
    for (const d of plans.data?.trip?.days ?? []) {
      const plan = {
        ...d.plan,
        issues: past.has(d.id)
          ? []
          : d.plan.issues.filter((i) => !i.activityId || !doneIds.has(i.activityId)),
      };
      planByDay.set(d.id, plan);
      for (const i of plan.issues)
        if (i.activityId)
          issuesById.set(i.activityId, [...(issuesById.get(i.activityId) ?? []), i]);
    }
    return { planByDay, issuesById };
  }, [plans.data, doneIds, columns]);
  const planSettings = plans.data?.trip;
  // The change is already saved when these run: a failed refresh must not read as a failed save.
  const refreshAll = () => Promise.allSettled([refetch(), plans.refetch()]);
  /** What had focus may have left the page with its card. */
  const keepFocus = () =>
    setTimeout(() => {
      if (document.activeElement !== document.body) return;
      const top = [...document.querySelectorAll<HTMLElement>('dialog[open]')].at(-1);
      (top?.querySelector('button') ?? document.getElementById('main'))?.focus({
        preventScroll: true,
      });
    });
  const refreshBoard = async () => {
    void plans.refetch().catch(() => undefined);
    await refetch().catch(() => undefined);
    keepFocus();
  };

  /** Saved on today at a time that has passed: it goes straight into the folded "done earlier". */
  const foldsAway = (saved: { dayId: string; durationMinutes: number | null } & PlanTime) =>
    !!columns.find((c) => c.id === saved.dayId)?.isToday && isOver(saved, nowTime);
  // Show runs after the form has left the address, so it must change the address as it is then.
  const showRef = useRef(show);
  useEffect(() => {
    showRef.current = show;
  });
  const showPlan = (id: string) => ({
    action: { label: t.joining.show, onAction: () => showRef.current('activity', id) },
  });

  const columnOf = (activityId: string) =>
    columns.find((c) => serverItems[c.id]?.includes(activityId));

  const moveTo = async (
    activityId: string,
    columnId: string,
    position: number,
    undoing = false,
  ) => {
    const from = columnOf(activityId);
    const at = from ? serverItems[from.id]!.indexOf(activityId) : 0;
    const to = columns.find((c) => c.id === columnId);
    const title = byId.get(activityId)?.title ?? '';
    try {
      await move({
        variables: {
          input: { activityId, dayId: columnId === UNPLANNED ? null : columnId, position },
        },
      });
      await refreshBoard();
      setPending(null);
      // A new order within a day shows by itself; a new day may be out of sight.
      if (from && from.id !== columnId)
        toast(
          columnId === UNPLANNED
            ? t.sheet.movedUnplanned(title)
            : t.sheet.moved(title, to ? dayTitle(to) : ''),
          undoing
            ? 'info'
            : {
                action: {
                  label: t.sheet.undo,
                  onAction: () => void undoRef.current(activityId, from.id, at),
                },
              },
        );
    } catch (err) {
      setPending(null); // snap back to the server's order
      toast(messageFromError(err, t.moveFailed), 'error');
    }
  };

  // Undo runs after the refetch, so it must see the days as they are then, not as they were.
  const undoRef = useRef(moveTo);
  useEffect(() => {
    undoRef.current = (id, col, at) => moveTo(id, col, at, true);
  });

  const bringBack = async (a: ItineraryActivity) => {
    try {
      await restore({ variables: { activityId: a.id } });
      await refreshBoard();
      toast(t.sheet.restored(a.title));
    } catch (err) {
      toast(messageFromError(err, t.sheet.restoreFailed), 'error');
    }
  };
  /** Undo of Add. */
  const takeBack = async (id: string) => {
    try {
      await remove({ variables: { activityId: id } });
      await refreshBoard();
    } catch (err) {
      toast(messageFromError(err, t.sheet.removeFailed), 'error');
    }
  };
  const removeActivity = async (a: ItineraryActivity) => {
    setRemoveFailed(null);
    try {
      await remove({ variables: { activityId: a.id } });
      hide('activity');
      await refreshBoard();
      toast(t.sheet.removed(a.title), {
        action: { label: t.sheet.undo, onAction: () => void bringBack(a) },
      });
    } catch (err) {
      setRemoveFailed(messageFromError(err, t.sheet.removeFailed));
    }
  };

  /**
   * Where a day's time list opens: after its last timed thing, or from now on today; with
   * `fitting`, at the first time with room for that plan.
   */
  const nearFor = (columnId: string, fitting?: Fitting) => {
    const col = columns.find((c) => c.id === columnId);
    const date = col?.day?.date.slice(0, 10);
    const timed = [
      ...(items[columnId] ?? []).map((id) => ({
        start: byId.get(id)?.startTime,
        minutes: byId.get(id)?.durationMinutes,
      })),
      ...(col?.day ? shownBookings(col.day) : []).map((e) => {
        const end = e.segment?.arriveLocal ?? e.booking.endLocal;
        return {
          start: e.time,
          end: e.kind === 'BOOKING' && end?.slice(0, 10) === date ? localTime(end) : null,
        };
      }),
    ];
    const now = col?.isToday ? nowTime : null;
    return (fitting && firstFreeSlot(timed, fitting, now)) ?? nextFreeTime(timed, now);
  };

  // Desktop: "Add activity" leads (placing things on days is what this screen is for), with
  // proposing an idea for a vote one step beside it. Phones keep the first screen for the day:
  // no instructions, and both actions sit under the day.
  const addTo =
    columns.find((c) => c.isToday) ?? columns.find((c) => c.id !== UNPLANNED) ?? columns[0];
  const settings = (
    <>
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
    </>
  );
  const header = (
    <PageHeader
      title={t.title}
      subtitle={view === 'map' ? t.subtitleMap : t.subtitleBoard}
      subtitleClassName="max-lg:hidden"
      actions={
        !isDesktop ? (
          settings
        ) : canEdit && addTo ? (
          <>
            <Link to="../proposals" className={SECONDARY_LINK}>
              {t.proposeIdea}
            </Link>
            <Button onClick={() => addOn(addTo)}>
              <PlusIcon />
              {t.addActivity}
            </Button>
          </>
        ) : null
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
        <ErrorState message={t.loadFailed} onRetry={() => void refetch()} />
      </div>
    );
  if (columns.length === 0)
    return (
      <div className="flex flex-col gap-6">
        {header}
        <EmptyState
          title={t.noDays}
          body={t.noDaysBody}
          action={
            <Link
              to="../proposals"
              className="flex min-h-11 items-center text-sm font-bold text-accent-strong"
            >
              {t.goToProposals}
            </Link>
          }
        />
      </div>
    );

  // Phones open on the day in the link (?day=2026-12-22, or unplanned), so Back and a shared link
  // return to it; else on today while the trip is on, otherwise on the first day.
  const dayParam = params.get('day');
  const linked = dayParam && columns.find((c) => dayKey(c) === dayParam || c.id === dayParam);
  // A link to an activity opens it over its own day; gone from the trip (someone else removed it),
  // there's nothing to show.
  const opened = openId ? byId.get(openId) : undefined;
  const openedIn = opened && columnOf(opened.id);
  const pickedDay = linked
    ? linked.id
    : (columns.find((c) => c.isToday)?.id ??
      columns.find((c) => c.id !== UNPLANNED)?.id ??
      columns[0]!.id);
  const selectedDay = openedIn?.id ?? pickedDay;
  /** Closes the opened activity and stays on its day, where focus goes back to. */
  const closeActivity = () =>
    setParam((p) => {
      p.delete('activity');
      if (openedIn && openedIn.id !== pickedDay) p.set('day', dayKey(openedIn));
    });

  const minePill = isGroup && (
    <button
      id="my-plans"
      type="button"
      aria-pressed={mine}
      onClick={() => setMine(!mine)}
      className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-bold ${
        mine
          ? 'border-sign bg-sign text-white'
          : 'border-border-input bg-surface text-ink hover:bg-surface-muted'
      }`}
    >
      {mine && <CheckIcon size={16} />}
      {t.joining.mine}
    </button>
  );

  // The line it was pressed on goes away, so focus lands on the filter it turned off.
  const showHidden = () => {
    setMine(false);
    document.getElementById('my-plans')?.focus();
  };

  const addParam = canEdit ? params.get('add') : null;
  const adding =
    addParam === null ? undefined : (columns.find((c) => dayKey(c) === addParam) ?? addTo);
  const edited = editId ? byId.get(editId) : undefined;

  return (
    <div className="flex flex-col gap-4 md:gap-6">
      {header}

      <OutsideDatesNotice />

      {/* Phones keep the settings beside the title, so the day starts higher up. */}
      {(maps.mapEnabled || isDesktop || minePill) && (
        <div className="flex flex-wrap items-center gap-3">
          {maps.mapEnabled && (
            <Segmented
              label={t.view}
              value={view}
              onChange={(v) =>
                setParam((p) => (v === 'map' ? p.set('view', 'map') : p.delete('view')))
              }
              className="shrink-0 self-start"
              options={[
                { value: 'board', label: t.board },
                { value: 'map', label: t.map },
              ]}
            />
          )}
          {minePill}
          {isDesktop && (
            <div className="ms-auto flex min-w-0 flex-wrap items-center gap-2">{settings}</div>
          )}
        </div>
      )}

      {view === 'map' && maps.browserKey ? (
        <TripMap
          columns={columns}
          items={visibleItems(items, hidden)}
          byId={byId}
          browserKey={maps.browserKey}
          mapId={maps.mapId}
          todayId={columns.find((c) => c.isToday)?.id ?? null}
        />
      ) : isDesktop ? (
        <Board
          columns={columns}
          items={items}
          hidden={hidden}
          out={outIds}
          onShowHidden={showHidden}
          byId={byId}
          currency={trip.currency}
          avatarIndex={avatarIndex}
          canEdit={canEdit}
          onItemsChange={setPending}
          onMove={(id, col, pos) => void moveTo(id, col, pos)}
          onAdd={addOn}
          plans={planByDay}
          plansLoading={plans.loading}
          getAround={planSettings?.getAround}
          issuesById={issuesById}
          onOpenPlan={setPlanFor}
          onOpen={(id) => show('activity', id)}
          nowTime={nowTime}
        />
      ) : (
        <MobileDayList
          columns={columns}
          items={items}
          hidden={hidden}
          out={outIds}
          onShowHidden={showHidden}
          byId={byId}
          selected={selectedDay}
          onSelect={(id) =>
            setParam((p) => p.set('day', dayKey(columns.find((c) => c.id === id)!)))
          }
          currency={trip.currency}
          avatarIndex={avatarIndex}
          canEdit={canEdit}
          onAdd={addOn}
          plans={planByDay}
          plansLoading={plans.loading}
          getAround={planSettings?.getAround}
          issuesById={issuesById}
          onOpenPlan={setPlanFor}
          onOpen={(id) => show('activity', id)}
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
          stayPlace={planFor.day?.stay?.booking.place ?? null}
          route={routeOfDay({
            ...planFor,
            rows: rowsOf(planFor),
            byId,
            outIds,
            getAround: planSettings.getAround,
          })}
          pace={planSettings.pace}
          getAround={planSettings.getAround}
          canEdit={canEdit}
          now={planFor.isToday ? nowTime : null}
          doneIds={doneIds}
          onEdit={(id) => show('edit', id)}
          onClose={() => setPlanFor(null)}
          onChanged={refreshAll}
        />
      )}

      {opened && openedIn && (
        <ActivityDialog
          activity={opened}
          column={openedIn}
          columns={columns}
          issues={issuesById.get(opened.id)}
          canEdit={canEdit}
          movable={canEdit && !opened.booking && !doneIds.has(opened.id)}
          onEdit={() => show('edit', opened.id)}
          onMove={(col) => {
            closeActivity();
            void moveTo(opened.id, col, (items[col] ?? []).length);
          }}
          onRemove={() => void removeActivity(opened)}
          removing={removing}
          failed={removeFailed}
          over={!!openedIn.isPast}
          returnFocus={() =>
            document.querySelector<HTMLElement>(`[data-column="${openedIn.id}"] h2`)
          }
          onClose={() => {
            closeActivity();
            setRemoveFailed(null);
            if (hidden.has(opened.id))
              closeLeftOut.current = toast(t.joining.leftOut(opened.title), {
                action: { label: t.joining.show, onAction: showHidden },
              });
            keepFocus();
          }}
        />
      )}

      {edited && (
        <ActivityFormDialog
          activity={edited}
          noRoom={!!edited.partOfDay && !!issuesById.get(edited.id)?.some((i) => i.blocking)}
          columns={columns}
          dayId={columnOf(edited.id)?.id ?? UNPLANNED}
          nearFor={nearFor}
          onClose={() => hide('edit')}
          onSaved={async (saved) => {
            await refreshBoard();
            hide('edit');
            if (!edited.booking && !doneIds.has(edited.id) && foldsAway(saved))
              toast(t.form.savedOver, showPlan(saved.id));
            else toast(t.form.saved);
          }}
        />
      )}

      {adding && (
        <ActivityFormDialog
          columns={columns}
          dayId={adding.id}
          nearFor={nearFor}
          onClose={() => hide('add')}
          onSaved={async (saved) => {
            await refreshBoard();
            hide('add');
            const col = columns.find((c) => c.id === saved.dayId);
            if (col && foldsAway(saved)) toast(t.form.addedOver(dayTitle(col)), showPlan(saved.id));
            else
              toast(t.form.added(col ? dayTitle(col) : t.unplanned), {
                action: { label: t.sheet.undo, onAction: () => void takeBack(saved.id) },
              });
          }}
        />
      )}
    </div>
  );
}

/** A day in the page's address: its date, which stays right when days are added before it. */
const dayKey = (c: Column) => c.day?.date.slice(0, 10) ?? c.id;

interface MobileProps {
  columns: Column[];
  items: Items;
  /** My plans: activities left out of sight. */
  hidden: Set<string>;
  /** Activities the viewer said they're out of. */
  out: Set<string>;
  /** Turns My plans off. */
  onShowHidden: () => void;
  byId: Map<string, ItineraryActivity>;
  selected: string;
  onSelect: (id: string) => void;
  currency: string;
  avatarIndex: (userId: string) => number;
  canEdit: boolean;
  onAdd: (column: Column) => void;
  plans: Map<string, DayPlan>;
  plansLoading: boolean;
  getAround?: string;
  issuesById: Map<string, PlanIssue[]>;
  onOpenPlan: (column: Column) => void;
  onOpen: (activityId: string) => void;
  /** "HH:MM" at the destination, for today's done / now / next. */
  nowTime: string;
}

const SECONDARY_LINK =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-control border-[1.5px] border-border bg-surface px-5 text-body font-bold text-ink no-underline hover:border-border-input hover:text-ink';

/** "2 bookings · 3 activities" — every card on the day is counted. */
function dayCount(activities: number, bookings: number) {
  const t = messagesFor().itinerary;
  return [bookings ? t.bookings(bookings) : null, activities ? t.activities(activities) : null]
    .filter(Boolean)
    .join(' · ');
}

/** M1 — one day at a time with a day picker. Opening an activity moves it: no drag on phones. */
function MobileDayList({
  columns,
  items,
  hidden,
  out,
  onShowHidden,
  byId,
  selected,
  onSelect,
  currency,
  avatarIndex,
  canEdit,
  onAdd,
  plans,
  plansLoading,
  getAround,
  issuesById,
  onOpenPlan,
  onOpen,
  nowTime,
}: MobileProps) {
  const t = useMessages().itinerary;
  const column = columns.find((c) => c.id === selected)!;
  const bookings = column.day ? shownBookings(column.day) : [];
  const all = items[selected] ?? [];
  const ids = all.filter((id) => !hidden.has(id));
  const hiddenCount = all.length - ids.length;
  const rows = dayRows(
    withEnds(
      dayTimeline(all, (id) => byId.get(id), bookings),
      column.day,
      byId,
    ),
    column,
    nowTime,
    out,
    hidden,
  );
  const way = routeOfDay({ ...column, rows, byId, outIds: out, getAround });
  // Mid-trip the day leads with what's next: what's already over folds into one row.
  const folds = (r: (typeof rows)[number]) => !!column.isToday && r.state === 'done';
  const done = rows.filter(folds);
  const rest = rows.filter((r) => !folds(r));

  const card = ({ entry: e, state: st }: (typeof rows)[number]) => {
    const state = liveState(st);
    if (e.kind === 'booking')
      return (
        <BookingCard key={entryKey(e.entry)} entry={e.entry} state={state} done={st === 'done'} />
      );
    const a = byId.get(e.id);
    if (!a) return null;
    if (st === 'now' && out.has(a.id))
      return <AwayLine key={e.id} title={a.title} end={e.end} onOpen={() => onOpen(a.id)} />;
    return (
      <ActivityCard
        key={e.id}
        activity={a}
        currency={currency}
        avatarIndex={avatarIndex(a.createdBy.id)}
        issues={issuesById.get(a.id)}
        state={state}
        done={st === 'done'}
        onOpen={() => onOpen(a.id)}
      />
    );
  };

  const about: ReactNode = column.day && (
    <>
      {/* it sums up the group's day, so it doesn't fit a day with plans left out */}
      {hiddenCount === 0 && (
        <DayCheck
          plan={plans.get(column.id)}
          loading={plansLoading}
          dayName={`${column.label}, ${column.sublabel}`}
          onOpen={() => onOpenPlan(column)}
        />
      )}
      {way && <DayRouteLinks {...way} today={!!column.isToday} />}
      <StayStrip day={column.day} />
      <CarStrip day={column.day} />
    </>
  );
  const left = <HiddenLine count={hiddenCount} onShow={onShowHidden} />;
  const empty = all.length === 0 && bookings.length === 0 && (
    <EmptyState title={t.nothingPlanned} body={t.nothingPlannedBody} />
  );
  const fold = <DoneFold count={done.length}>{done.map(card)}</DoneFold>;

  // Today leads with what's happening: now and next come right under the day, everything about
  // the day after them. Any other day is read as a plan: how it holds together first.
  return (
    <div data-column={selected} className="flex flex-col gap-3">
      <TripRibbon
        columns={columns}
        items={visibleItems(items, hidden)}
        byId={byId}
        active={new Set([selected])}
        mode="select"
        onPick={onSelect}
      />
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 tabIndex={-1} className="rounded-control text-lg font-extrabold">
          {column.label} · {column.sublabel}
          {column.isToday && <span className="sr-only">{t.todaySuffix}</span>}
        </h2>
        {(ids.length > 0 || bookings.length > 0) && (
          <span className="text-meta text-ink-muted">{dayCount(ids.length, bookings.length)}</span>
        )}
      </div>
      {column.isToday ? (
        <>
          {rest.map(card)}
          {hidden.size > 0 && rest.length === 0 && !empty && <NothingElse />}
          {fold}
          {left}
          {empty}
          {about}
        </>
      ) : (
        <>
          {about}
          {empty}
          {rest.map(card)}
          {left}
        </>
      )}
      {canEdit && (
        <div className="flex flex-col gap-1">
          <button
            type="button"
            onClick={() => onAdd(column)}
            className="flex min-h-12 items-center justify-center gap-2 rounded-control bg-sign text-body font-bold text-white hover:bg-sign-raised"
          >
            <PlusIcon />
            {t.addActivity}
          </button>
          <Link
            to="../proposals"
            className="flex min-h-11 items-center justify-center text-sm font-bold text-accent-strong"
          >
            {t.orPropose}
          </Link>
        </div>
      )}
    </div>
  );
}
