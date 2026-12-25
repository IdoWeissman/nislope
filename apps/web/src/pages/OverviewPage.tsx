import { useQuery } from '@apollo/client/react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../components/Button';
import {
  BellIcon,
  CalendarIcon,
  CheckIcon,
  CopyIcon,
  PinIcon,
  PlusIcon,
} from '../components/Icons';
import { ErrorState, Skeleton } from '../components/States';
import { useToast } from '../components/Toast';
import { OutsideTripBookings } from '../components/TripDates';
import { graphql } from '../gql';
import type { DayAgendaQuery, TripOverviewQuery } from '../gql/graphql';
import {
  agendaStates,
  endsAt,
  BOOKING_END,
  BOOKING_TYPES,
  type BookingEnd,
  countdown,
  dayShift,
  daysFrom,
  directions,
  duration,
  duringPart,
  inDays,
  leaveBy,
  localDay,
  localTime,
  wallClock,
  reminderWhen,
  splitReminders,
  untilTime,
  type AgendaState,
} from '../lib/bookings';
import { activityDirections } from '../lib/activityForm';
import { budgetLine, myBudgetLine } from '../lib/budget';
import { formatMoney, nowHHMM, todayIn, toNumber } from '../lib/format';
import { intlLocale } from '../lib/i18n/locale';
import { messagesFor, type Messages } from '../lib/i18n/messages';
import { asksWho } from '../lib/joining';
import { useMessages } from '../lib/language';
import { partUntil, whenText } from '../lib/partOfDay';
import { useTrip } from '../lib/trip';
import { loadSnapshot, saveSnapshot } from '../lib/overviewSnapshot';
import { useNow } from '../lib/useNow';
import { TripOverviewDocument } from './overview/queries';
import { SetupChecklist } from './overview/SetupChecklist';

const DayAgendaDocument = graphql(`
  query DayAgenda($id: ID!, $dayId: ID!) {
    trip(id: $id) {
      id
      agenda(dayId: $dayId) {
        kind
        time
        title
        subtitle
        booking {
          id
          type
          endLocal
          segments {
            id
            departLocal
            arriveLocal
          }
        }
        activity {
          id
          viewerJoining
          durationMinutes
          partOfDay
          location
          place {
            id
            lat
            lng
          }
        }
      }
    }
  }
`);

type Overview = NonNullable<TripOverviewQuery['trip']>;
type Agenda = NonNullable<DayAgendaQuery['trip']>['agenda'];

/** A row's time, or its plan's part of the day; null when it can be any time. */
const rowWhen = (a: Agenda[number]) =>
  whenText({ startTime: a.time, partOfDay: a.activity?.partOfDay });

function greeting(timeZone: string, nowMs: number, o: Messages['overview']) {
  let hour = new Date(nowMs).getHours();
  try {
    hour = Number(
      new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone }).format(
        new Date(nowMs),
      ),
    );
  } catch {
    /* keep the viewer's local hour */
  }
  return hour < 12 ? o.morning : hour < 18 ? o.afternoon : o.evening;
}

const weekdayName = (d: Date) =>
  new Intl.DateTimeFormat(intlLocale(), { weekday: 'long', timeZone: 'UTC' }).format(d);
const monthDay = (d: Date) =>
  new Intl.DateTimeFormat(intlLocale(), { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(
    d,
  );
const utcDay = (date: string) => new Date(`${date}T00:00:00Z`);

/** Trip overview — the station: departure board, timetable, money panel. Rules §2 · 10. */
export function OverviewPage() {
  const { trip, viewerId, canEdit, isOwner } = useTrip();
  const o = useMessages().overview;
  const tryAgain = useMessages().common.tryAgain;
  const me = trip.members.find((m) => m.user.id === viewerId)?.user.name.split(' ')[0] ?? '';
  const nowMs = useNow();
  const today = todayIn(trip.timeZone, new Date(nowMs));

  const { data, loading, error, refetch } = useQuery(TripOverviewDocument, {
    variables: { id: trip.id },
    // Always revalidate on arrival: coming back from a setup step must show its tick.
    fetchPolicy: 'cache-and-network',
  });
  // The last overview that loaded, kept on this device: on flaky airport Wi-Fi a failed load
  // still shows the next departure and its code instead of a blank error.
  const [snapshot] = useState(() => loadSnapshot<TripOverviewQuery>(trip.id));
  useEffect(() => {
    if (data?.trip) saveSnapshot(trip.id, data);
  }, [data, trip.id]);
  const offline = !data?.trip && !!error && !!snapshot?.data.trip;
  const view = data?.trip ? data : offline ? snapshot!.data : undefined;

  const days = useMemo(() => view?.trip?.days ?? [], [view]);
  // The day that matters: today during the trip, otherwise the first (before) or last (after) day.
  const day = useMemo(() => {
    if (!days.length) return undefined;
    return (
      days.find((x) => x.date.slice(0, 10) === today) ??
      (today < days[0]!.date.slice(0, 10) ? days[0] : days.at(-1))
    );
  }, [days, today]);
  const agendaQuery = useQuery(DayAgendaDocument, {
    variables: { id: trip.id, dayId: day?.id ?? '' },
    skip: !day,
  });
  const dayDate = day?.date.slice(0, 10);
  // From the trip's own dates (already loaded), so the lines don't change once the page's data
  // arrives; whole calendar days in the trip's time zone, never hours from UTC midnight.
  const startDate = trip.startDate.slice(0, 10);
  const endDate = trip.endDate.slice(0, 10);
  const tripDays = daysFrom(startDate, endDate) + 1;
  const phase = today < startDate ? 'before' : today > endDate ? 'ended' : 'during';
  const hello = o.hello(greeting(trip.timeZone, nowMs, o), me);
  // On trip days the headline is the day itself; the greeting steps down to the status line.
  const title =
    phase === 'during'
      ? o.dayOf(weekdayName(utcDay(today)), daysFrom(startDate, today) + 1, tripDays)
      : hello;
  const status =
    phase === 'during'
      ? `${hello} · ${monthDay(utcDay(today))} · ${trip.destination}`
      : phase === 'before'
        ? o.starts(inDays(today, startDate), tripDays, trip.destination)
        : o.ended(tripDays, trip.destination);

  // On phones the first screen belongs to the day: the day as the headline, one row of the two
  // actions people take mid-trip. Add to calendar lives with the reminders. Add booking steps
  // aside when the board already offers it (no departures yet) and once the trip is over.
  const header = (showAddBooking: boolean) => (
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="truncate text-headline-sm font-extrabold tracking-[-0.02em] md:text-headline">
          {title}
        </h1>
        <p className="text-sm text-ink-muted md:text-body">
          <bdi>{status}</bdi>
        </p>
      </div>
      {canEdit && (
        <div className="flex w-full gap-3 sm:w-auto">
          <Link
            to="../expenses?add"
            relative="path"
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-control bg-sign px-5 text-body font-bold text-white no-underline hover:bg-sign-raised hover:text-white sm:flex-none"
          >
            <PlusIcon />
            {o.addExpense}
          </Link>
          {showAddBooking && (
            <Link
              to="../bookings?add"
              relative="path"
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-control border-[1.5px] border-border bg-surface px-5 text-body font-bold text-ink no-underline hover:border-border-input hover:text-ink sm:flex-none"
            >
              <PlusIcon />
              {o.addBooking}
            </Link>
          )}
        </div>
      )}
    </div>
  );

  if (loading && !view) {
    return (
      <div className="flex flex-col gap-6" aria-busy="true">
        {header(phase !== 'ended')}
        <p className="sr-only" role="status">
          {o.loadingToday}
        </p>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="flex flex-col gap-6">
            <div className="h-48 animate-pulse rounded-card bg-sign/80" />
            <section className="rounded-card border border-border bg-surface py-1">
              <div className="px-5 py-3 md:px-6">
                <Skeleton className="h-6 w-40" />
              </div>
              <TimetableSkeleton />
            </section>
          </div>
          <div className="flex flex-col gap-4">
            <div className="h-36 animate-pulse rounded-card bg-money/80" />
            <Skeleton className="h-40" />
          </div>
        </div>
      </div>
    );
  }
  // Only with nothing to show at all: a failed refresh keeps the page that's here, and a failed
  // first load shows the copy saved on this device.
  if (!view?.trip) {
    return (
      <div className="flex flex-col gap-6">
        {header(phase !== 'ended')}
        <ErrorState message={o.loadFailed} onRetry={() => void refetch()} />
      </div>
    );
  }

  const t = view.trip;
  const balance = toNumber(t.expenseSummary.viewerBalance);
  const budget = budgetLine(t.expenseSummary.budget, trip.currency);
  // The viewer's own budget sits under the group's, or alone when the group has none.
  const myBudget = myBudgetLine(t.mySpending.budget, trip.currency);
  const budgetLines = [budget, myBudget].filter((l) => l !== null);
  const showSetup = isOwner && !t.setup.hidden;
  // The server already drops spent reminders; a page left open must too.
  const reminders = t.reminders.filter((r) => Date.parse(r.targetAt) > nowMs);

  // One "next" for the whole screen: the next thing today (plan or booking). When today has
  // nothing left, the board falls back to the next booking, labelled with its day.
  const agenda = agendaQuery.data?.trip?.agenda ?? [];
  const isToday = dayDate === today;
  const now = isToday
    ? nowHHMM(trip.timeZone, new Date(nowMs))
    : dayDate && dayDate < today
      ? 'past'
      : '';
  const out = agenda.map(
    (a) => asksWho(a, trip.members.length) && a.activity?.viewerJoining === false,
  );
  const states = agendaStates(
    agenda.map((a) => ({
      time: a.time,
      end: endsAt(a, dayDate ?? ''),
      part: a.activity?.partOfDay,
    })),
    now,
    // what the viewer isn't joining is never their next thing
    out,
  );
  const nextIdx = isToday ? states.indexOf('next') : -1;
  const nextToday = nextIdx >= 0 ? agenda[nextIdx]! : null;
  const during = isToday ? duringPart(agenda, states, out) : null;
  const upNext = t.upNext && Date.parse(t.upNext.startsAt) > nowMs ? t.upNext : null;
  const upNextDay = upNext
    ? (upNext.segment?.departLocal ?? upNext.booking.startLocal ?? '').slice(0, 10)
    : '';
  const board: BoardContent = nextToday
    ? nextToday.booking && upNext && nextToday.booking.id === upNext.booking.id
      ? { kind: 'booking', upNext, label: o.upNext, later: false }
      : {
          kind: 'plan',
          item: nextToday,
          until: nextToday.time ? untilTime(now, nextToday.time) : null,
        }
    : upNext
      ? {
          kind: 'booking',
          upNext,
          label: o.nextBooking(localDay(upNextDay) ?? ''),
          // a booking on another day doesn't get today's board: compact, no sand, after the day
          later: upNextDay !== today,
        }
      : phase === 'ended'
        ? { kind: 'ended', balance }
        : { kind: 'none', todayDone: isToday && agenda.length > 0 };
  const boardOffersBooking = board.kind === 'none';
  const later = board.kind === 'booking' && board.later;
  const boardBookingId =
    board.kind === 'booking'
      ? board.upNext.booking.id
      : board.kind === 'plan'
        ? (board.item.booking?.id ?? null)
        : null;
  // Each booking said once: the board's own reminder folds into it; the rest are for the phone
  // strip (the soonest) and the Reminders panel (the next three).
  const split = splitReminders(reminders, boardBookingId);
  const boardReminder = split.board && {
    title: split.board.title,
    when: reminderWhen(split.board, trip.timeZone, nowMs),
  };
  const stripReminder = split.others[0];
  const panelReminders = split.others.slice(0, 3);
  // Today's plans all behind us: the timetable says what's free next instead of ending on a
  // muted row.
  const dayDone = isToday && agenda.length > 0 && states.every((s) => s === 'done');
  const ended = phase === 'ended';

  const setup = showSetup && (
    <SetupChecklist tripId={trip.id} setup={t.setup} started={today >= startDate} />
  );
  // Before the trip the checklist leads; once it has started the day comes first.
  const setupFirst = phase === 'before';

  const departureBoard = !(
    showSetup &&
    board.kind === 'none' &&
    !board.todayDone &&
    !t.setup.hasBookings
  ) && (
    // An empty board would only repeat the checklist's first row, so it waits.
    <DepartureBoard
      board={board}
      canEdit={canEdit}
      nowMs={nowMs}
      currency={trip.currency}
      tripDays={tripDays}
      destination={trip.destination}
      reminder={boardReminder}
      during={during}
    />
  );
  const timetable = ended ? (
    <Recap
      days={tripDays}
      dates={`${monthDay(utcDay(startDate))} – ${monthDay(utcDay(endDate))}`}
      bookings={trip.bookingStats.total}
      planned={trip.proposalCounts.scheduled}
      expenses={t.expenseSummary.expenseCount}
      total={formatMoney(toNumber(t.expenseSummary.total), trip.currency)}
      // what you used = what you paid − what you're owed, in whole cents (money is exact)
      share={formatMoney(
        (Math.round(toNumber(t.expenseSummary.viewerPaid) * 100) - Math.round(balance * 100)) / 100,
        trip.currency,
      )}
    />
  ) : (
    <Timetable
      loading={agendaQuery.loading && !agendaQuery.data}
      error={!!agendaQuery.error && !agendaQuery.data}
      onRetry={() => void agendaQuery.refetch()}
      agenda={agenda}
      states={states}
      out={out}
      heading={
        // the status line above already carries today's date
        isToday ? o.today : day ? o.dayHeading(day.position + 1, localDay(dayDate) ?? '') : o.today
      }
      dayDone={dayDone}
      openIdeas={trip.proposalCounts.proposed}
      canEdit={canEdit}
    />
  );

  return (
    <div className="flex flex-col gap-6">
      {header(!ended && !boardOffersBooking)}
      {offline && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-card bg-surface-muted px-4 py-2 md:px-5"
        >
          <p className="py-2 text-sm text-ink-secondary">
            <strong className="text-ink">{o.offline}</strong>{' '}
            {o.offlineBody(savedAt(snapshot!.at, trip.timeZone, today))}
          </p>
          <Button variant="secondary" onClick={() => void refetch()}>
            {tryAgain}
          </Button>
        </div>
      )}
      <div
        className={`grid items-start gap-6 lg:gap-8 ${
          ended ? 'max-w-3xl' : 'lg:grid-cols-[minmax(0,1fr)_360px]'
        }`}
      >
        <div className="flex min-w-0 flex-col gap-6">
          {/* first-run checklist for the organiser; gone once hidden */}
          {setupFirst && setup}
          {/* a booking on another day waits under today's plan */}
          {/* ...but what's on now leads the page */}
          {later && during && <DuringBoard during={during} />}
          {later ? timetable : departureBoard}
          {stripReminder && !ended && (
            <Link
              to={`../bookings/${stripReminder.booking.id}`}
              relative="path"
              className="flex items-start gap-3 rounded-card border border-border bg-surface px-4 py-3 text-ink no-underline hover:text-ink md:hidden"
            >
              <BellIcon size={18} className="mt-0.5 shrink-0 text-signal-ink" />
              <span className="text-sm" dir="auto">
                <strong>
                  {stripReminder.title} · {reminderWhen(stripReminder, trip.timeZone, nowMs)}.
                </strong>{' '}
                {stripReminder.body}
              </span>
            </Link>
          )}
          {later ? departureBoard : timetable}
          {!setupFirst && setup}
        </div>

        {/* after the trip the board and recap say it all: no balance twice, no stale panels */}
        {!ended && (
          // tablets: the side panels sit two-up under the day; desktop: a column beside it
          <div className="grid min-w-0 gap-4 md:grid-cols-2 lg:flex lg:flex-col">
            <Link
              to="../expenses"
              relative="path"
              aria-labelledby="ov-bal"
              aria-describedby={`ov-bal-amount ov-bal-note${budgetLines.length ? ' ov-bal-budget' : ''}`}
              className={`flex flex-col gap-1 rounded-card px-6 py-5 text-white no-underline hover:text-white ${
                balance < 0 ? 'bg-negative-ink' : 'bg-money'
              }`}
            >
              {/* one short name for the link; the figures read as its description */}
              <span id="ov-bal" className="text-body font-bold">
                {o.yourBalance}
              </span>
              {/* a step under the board time at every width, so the board stays the headline */}
              <span
                id="ov-bal-amount"
                className="figures text-count leading-[1.1] font-extrabold tracking-[-0.02em] md:text-board-sm"
              >
                {formatMoney(balance, trip.currency, true)}
              </span>
              <span id="ov-bal-note" className="text-sm text-white/90">
                {balance < 0 ? o.youOwe : balance > 0 ? o.youAreOwed : o.allSettled} ·{' '}
                {o.groupSpent(formatMoney(toNumber(t.expenseSummary.total), trip.currency))}
              </span>
              {budgetLines.length > 0 && (
                // The budgets' one number for today, so nobody has to open Expenses for it.
                <span
                  id="ov-bal-budget"
                  className="mt-2 flex flex-col gap-1 border-t border-white/30 pt-2.5 text-sm"
                >
                  {budgetLines.map((line) => (
                    <span key={line.label} className="flex items-baseline justify-between gap-3">
                      <span className="font-semibold">{line.label}</span>
                      <span className="figures text-[17px] font-extrabold">{line.value}</span>
                    </span>
                  ))}
                </span>
              )}
            </Link>

            <section
              aria-labelledby="ov-wait"
              className="flex flex-col rounded-card border border-border bg-surface px-5 pt-3 pb-1"
            >
              <h2 id="ov-wait" className="text-base font-extrabold">
                {o.waitingOnGroup}
              </h2>
              <Waiting
                to="../proposals"
                mark="bg-vote"
                label={o.openIdeas}
                note={trip.proposalCounts.proposed ? o.waitingForVotes : o.nothingToVote}
                count={trip.proposalCounts.proposed}
                countClass="text-vote"
              />
              {trip.bookingStats.needsDetails > 0 ? (
                <Waiting
                  to="../bookings"
                  mark="bg-negative"
                  label={o.bookings}
                  note={o.missingDetails}
                  count={trip.bookingStats.needsDetails}
                  countClass="text-negative-ink"
                />
              ) : (
                // no bookings yet is the board's (and the checklist's) to say, not a zero here
                trip.bookingStats.total > 0 && (
                  <Waiting
                    to="../bookings"
                    mark="bg-accent"
                    label={o.bookings}
                    note={o.allConfirmed}
                    count={trip.bookingStats.total}
                    countClass="text-accent-strong"
                  />
                )
              )}
            </section>

            <OutsideTripBookings />

            <section
              aria-labelledby="ov-rem"
              className="hidden flex-col rounded-card border border-border bg-surface px-5 pt-3 pb-2 md:flex"
            >
              <div className="flex items-center justify-between gap-3">
                <h2 id="ov-rem" className="text-base font-extrabold">
                  {o.reminders}
                </h2>
                <Link
                  to="../bookings?calendar"
                  relative="path"
                  className="flex min-h-11 items-center gap-1.5 text-sm font-bold"
                >
                  <CalendarIcon size={16} />
                  {o.addToCalendar}
                </Link>
              </div>
              {panelReminders.length === 0 ? (
                <p className="pb-3 text-sm text-ink-muted">
                  {split.board ? o.remindersOnBoard : o.remindersNone}
                </p>
              ) : (
                panelReminders.map((r) => (
                  <Link
                    key={r.key}
                    to={`../bookings/${r.booking.id}`}
                    relative="path"
                    className="flex flex-col border-t border-border py-3 text-ink no-underline first-of-type:border-t-0 hover:text-accent-strong"
                  >
                    <span className="text-sm font-bold" dir="auto">
                      {r.title}
                    </span>
                    <span className="text-meta text-ink-muted" dir="auto">
                      {reminderWhen(r, trip.timeZone, nowMs)} · {r.body}
                    </span>
                  </Link>
                ))
              )}
            </section>
            {/* phones: the reminders panel is hidden, so the calendar link moves here */}
            <Link
              to="../bookings?calendar"
              relative="path"
              className="flex min-h-11 items-center justify-center gap-2 rounded-card border-[1.5px] border-border bg-surface text-sm font-bold text-ink no-underline hover:text-ink md:hidden"
            >
              <CalendarIcon size={16} />
              {o.calendarReminders}
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

/** "at 14:32", or "Mon at 14:32" when it wasn't saved today. */
function savedAt(at: number, timeZone: string, today: string) {
  const local = wallClock(new Date(at).toISOString(), timeZone);
  const day = local.slice(0, 10);
  const o = messagesFor().overview;
  return day === today
    ? o.savedAtTime(local.slice(11, 16))
    : o.savedAtDay(localDay(day) ?? '', local.slice(11, 16));
}

type AgendaItem = Agenda[number];
type BoardContent =
  | {
      kind: 'booking';
      upNext: NonNullable<Overview['upNext']>;
      label: string;
      /** On another day than today: a compact board without the sand time. */
      later: boolean;
    }
  | { kind: 'plan'; item: AgendaItem; until: string | null }
  | { kind: 'none'; todayDone: boolean }
  | { kind: 'ended'; balance: number };

function Waiting({
  to,
  mark,
  label,
  note,
  count,
  countClass,
}: {
  to: string;
  mark: string;
  label: string;
  note: string;
  count: number;
  countClass: string;
}) {
  return (
    <Link
      to={to}
      relative="path"
      className="flex min-h-16 items-center gap-3 border-t border-border py-3 text-ink no-underline first-of-type:border-t-0 hover:text-ink"
    >
      <span aria-hidden="true" className={`size-3 shrink-0 rounded-[3px] ${mark}`} />
      <span className="flex flex-1 flex-col">
        <span className="text-base font-extrabold">{label}</span>
        <span className="text-meta text-ink-muted">{note}</span>
      </span>
      {/* timetable size: the board's time stays the biggest figure on the screen */}
      <span className={`figures text-timetable leading-none font-extrabold ${countClass}`}>
        {count}
      </span>
    </Link>
  );
}

/** A white action on the sign: the board's own next step (sand stays for now and next). */
const SIGN_ACTION =
  'mt-2 flex min-h-11 items-center gap-2 rounded-control bg-white px-4 text-sm font-bold text-sign no-underline hover:bg-accent-tint hover:text-sign';

function DepartureBoard({
  board,
  canEdit,
  nowMs,
  currency,
  tripDays,
  destination,
  reminder,
  during,
}: {
  board: BoardContent;
  canEdit: boolean;
  nowMs: number;
  currency: string;
  tripDays: number;
  destination: string;
  /** The board's own booking's next reminder, folded in as one line. */
  reminder?: BoardReminder;
  /** Today's plans for the part of the day that's on. */
  during: During | null;
}) {
  const o = useMessages().overview;
  if (board.kind === 'ended') {
    const { balance } = board;
    const amount = formatMoney(Math.abs(balance), currency);
    return (
      <section
        aria-labelledby="ov-next"
        className="flex flex-col items-start gap-2 rounded-card bg-sign px-6 py-5 text-white"
      >
        <h2 id="ov-next" className="text-timetable font-extrabold" dir="auto">
          {o.endedTitle(tripDays, destination.split(',')[0] ?? destination)}
        </h2>
        <p className="text-sm text-sign-ink-soft">
          {balance > 0 ? o.endedOwed(amount) : balance < 0 ? o.endedOwe(amount) : o.endedSettled}
        </p>
        <Link to={balance ? '../expenses' : '../itinerary'} relative="path" className={SIGN_ACTION}>
          {balance > 0 ? o.seeWhoOwes : balance < 0 ? o.settleUp : o.openItinerary}
        </Link>
      </section>
    );
  }
  if (board.kind === 'none' && during) return <DuringBoard during={during} />;
  if (board.kind === 'none') {
    return (
      <section
        aria-labelledby="ov-next"
        className="flex flex-col items-start gap-2 rounded-card bg-sign px-6 py-5 text-white"
      >
        <h2 id="ov-next" className="text-timetable font-extrabold">
          {board.todayDone ? o.todayDone : o.noDepartures}
        </h2>
        <p className="text-sm text-sign-ink-soft">
          {board.todayDone ? o.todayDoneBody : o.noDeparturesBody}
        </p>
        {canEdit && (
          <Link to="../bookings?add" relative="path" className={SIGN_ACTION}>
            <PlusIcon size={16} />
            {o.addABooking}
          </Link>
        )}
      </section>
    );
  }
  if (board.kind === 'plan')
    return <PlanBoard item={board.item} until={board.until} reminder={reminder} during={during} />;
  return (
    <BookingBoard
      upNext={board.upNext}
      label={board.label}
      later={board.later}
      nowMs={nowMs}
      reminder={reminder}
      during={board.later ? null : during}
    />
  );
}

type BoardReminder = { title: string; when: string };

/** One line on the board for its booking's next reminder ("Online check-in opens · Tomorrow · 17:40"). */
function ReminderLine({ reminder }: { reminder: BoardReminder }) {
  return (
    <span className="flex items-center gap-1.5 text-sm font-bold text-white" dir="auto">
      <BellIcon size={16} className="shrink-0 text-sign-ink-soft" />
      {reminder.title} · {reminder.when}
    </span>
  );
}

type During = NonNullable<ReturnType<typeof duringPart<AgendaItem>>>;

/** The board with nothing next today: what the part of the day that's on still holds. */
function DuringBoard({ during }: { during: During }) {
  const o = useMessages().overview;
  return (
    <section
      aria-labelledby="ov-now"
      className="overflow-hidden rounded-card bg-sign pt-5 text-white"
    >
      <h2 id="ov-now" className="px-5 pb-3 text-timetable font-extrabold md:px-6">
        {o.anyTimeUntil(during.end)}
      </h2>
      <DuringPlans during={during} />
    </section>
  );
}

/** Google Maps to a plan, on the sign. */
function SignDirections({ to, title }: { to: string; title: string }) {
  const o = useMessages().overview;
  return (
    <a
      href={to}
      target="_blank"
      rel="noreferrer"
      className="flex min-h-11 shrink-0 items-center gap-1.5 text-sm font-bold text-white hover:text-white hover:underline"
    >
      <PinIcon size={16} />
      {o.directions}
      <span className="sr-only">
        , {title} {o.newTab}
      </span>
    </a>
  );
}

/** On the board: plans for the part of the day that's on. Nobody said when, so any time until it ends. */
function DuringPlans({ during, label }: { during: During; label?: string }) {
  const o = useMessages().overview;
  return (
    <div className="border-t border-white/15 px-5 py-2 md:px-6">
      {label && <p className="pt-1 text-meta font-bold text-sign-ink-soft">{label}</p>}
      <ul>
        {during.plans.map((p) => {
          const way = p.activity && activityDirections(p.activity);
          return (
            <li key={p.activity?.id} className="flex items-center justify-between gap-4">
              <Link
                to={`../itinerary?activity=${p.activity?.id}`}
                relative="path"
                className="flex min-h-11 min-w-0 items-center text-base font-bold text-white hover:text-white hover:underline"
              >
                <span dir="auto" className="min-w-0 wrap-anywhere rtl:text-right">
                  {p.title}
                </span>
              </Link>
              {way && <SignDirections to={way} title={p.title} />}
            </li>
          );
        })}
      </ul>
      {during.more > 0 && (
        <Link
          to="../itinerary"
          relative="path"
          className="flex min-h-11 items-center text-sm font-bold text-sign-ink-soft hover:text-white hover:underline"
        >
          {o.moreToday(during.more)}
        </Link>
      )}
    </div>
  );
}

/** The board when the next thing today is a plan (or a booking without leg details). */
function PlanBoard({
  item: a,
  until,
  reminder,
  during,
}: {
  item: AgendaItem;
  /** Null for a part of the day: nobody said when it starts. */
  until: string | null;
  reminder?: BoardReminder;
  during: During | null;
}) {
  const type = a.booking ? BOOKING_TYPES[a.booking.type] : null;
  const o = useMessages().overview;
  const way = a.activity && activityDirections(a.activity);
  return (
    <section
      aria-labelledby="ov-next"
      className="overflow-hidden rounded-card bg-sign text-white [perspective:800px]"
    >
      <div className="flex flex-wrap justify-between gap-2 border-b border-white/15 px-5 py-3 text-meta font-bold md:px-6">
        <h2 id="ov-next" className="text-sign-ink-soft">
          {o.upNext} · {type?.label ?? o.plan}
        </h2>
        {until && <span className="text-signal">{o.startsIn(until)}</span>}
      </div>
      <div
        key={`${a.kind}-${a.booking?.id ?? a.activity?.id ?? a.title}`}
        className="grid origin-top grid-cols-[auto_minmax(0,1fr)] items-center gap-x-5 px-5 py-5 motion-safe:animate-flap-in md:px-6"
      >
        <span
          className={`figures leading-none font-extrabold text-signal ${
            // a word is wider than a time: it steps down so the title keeps its room
            a.time ? 'text-board-sm md:text-board' : 'text-headline-sm md:text-headline'
          }`}
        >
          {rowWhen(a)}
        </span>
        <span className="flex min-w-0 flex-col gap-1">
          <span
            dir="auto"
            title={a.title}
            className="text-timetable leading-tight font-extrabold tracking-[-0.01em] rtl:text-right md:truncate md:text-headline-sm"
          >
            {a.activity ? (
              <Link
                to={`../itinerary?activity=${a.activity.id}`}
                relative="path"
                className="text-white hover:text-white hover:underline max-md:-my-2.5 max-md:block max-md:py-2.5"
              >
                {a.title}
              </Link>
            ) : (
              a.title
            )}
          </span>
          {a.subtitle && (
            <span className="text-sm text-sign-ink-soft rtl:text-right" dir="auto">
              {a.subtitle}
            </span>
          )}
          {reminder && <ReminderLine reminder={reminder} />}
          {way && (
            <span className="-mb-2 flex">
              <SignDirections to={way} title={a.title} />
            </span>
          )}
        </span>
      </div>
      {during && <DuringPlans during={during} label={o.alsoUntil(during.end)} />}
      <div className="flex flex-wrap items-center justify-end gap-x-4 border-t border-white/15 px-5 py-1.5 md:px-6">
        <Link
          to={a.booking ? `../bookings/${a.booking.id}` : '../itinerary'}
          relative="path"
          className="flex min-h-11 items-center text-sm font-bold text-white hover:text-white hover:underline"
        >
          {a.booking ? o.details : o.openItinerary}
        </Link>
      </div>
    </section>
  );
}

function BookingBoard({
  upNext,
  label,
  later,
  nowMs,
  reminder,
  during,
}: {
  upNext: NonNullable<Overview['upNext']>;
  label: string;
  later: boolean;
  nowMs: number;
  reminder?: BoardReminder;
  during: During | null;
}) {
  const toast = useToast();
  const o = useMessages().overview;
  const [copied, setCopied] = useState(false);
  const { booking: b, segment: s } = upNext;
  const t = BOOKING_TYPES[b.type];
  const route = directions(b, s);
  const verb = b.type === 'FLIGHT' ? o.departs : b.type === 'STAY' ? o.checkIn : o.startsVerb;
  const time = s ? localTime(s.departLocal) : localTime(b.startLocal);
  const flightTime = s?.arrivesAt ? duration(s.departsAt, s.arrivesAt) : null;
  // Leave by goes once it has passed: a missed time is not an instruction.
  const leaveStillAhead = s ? Date.parse(s.departsAt) - LEAVE_BEFORE_MS > nowMs : false;
  const leave = b.type === 'FLIGHT' && s && leaveStillAhead ? leaveBy(s.departLocal) : null;
  const routeTitle = s
    ? `${s.fromName ?? s.fromCode ?? ''} → ${s.toName ?? s.toCode ?? ''}`
    : b.title;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(b.confirmationCode ?? '');
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast(o.copyFailed, 'error');
    }
  };
  return (
    <section
      aria-labelledby="ov-next"
      className="overflow-hidden rounded-card bg-sign text-white [perspective:800px]"
    >
      <div className="flex flex-wrap justify-between gap-2 border-b border-white/15 px-5 py-3 text-meta font-bold md:px-6">
        <h2 id="ov-next" className="text-sign-ink-soft">
          {label} · {t.label}
        </h2>
        {/* sand is for today's next; a later day's countdown stays quiet */}
        <span className={later ? 'text-sign-ink-soft' : 'text-signal'}>
          {o.verbWhen(verb, countdown(upNext.startsAt, nowMs))}
        </span>
      </div>
      <div
        key={b.id}
        className={`grid origin-top grid-cols-[auto_minmax(0,1fr)] items-center gap-x-5 gap-y-4 px-5 motion-safe:animate-flap-in md:grid-cols-[auto_minmax(0,1fr)_auto_auto] md:px-6 ${
          later ? 'py-4' : 'py-5'
        }`}
      >
        <span
          className={
            later
              ? 'figures text-timetable leading-none font-extrabold text-white md:text-headline-sm'
              : 'figures text-board-sm leading-none font-extrabold text-signal md:text-board'
          }
        >
          {time ?? '—'}
        </span>
        <span className="flex min-w-0 flex-col gap-1">
          <span
            dir="auto"
            title={routeTitle}
            className="text-timetable leading-tight font-extrabold tracking-[-0.01em] md:truncate md:text-headline-sm"
          >
            {routeTitle}
          </span>
          <span className="text-sm text-sign-ink-soft" dir="auto">
            {(s
              ? [
                  [s.number, b.provider].filter(Boolean).join(' · '),
                  s.arriveLocal &&
                    o.arrives(
                      `${localTime(s.arriveLocal)}${dayShift(s.departLocal, s.arriveLocal)}`,
                    ),
                  flightTime,
                ]
              : [localDay(b.startLocal), b.location ?? b.provider]
            )
              .filter(Boolean)
              .join(' · ')}
          </span>
          {reminder && <ReminderLine reminder={reminder} />}
        </span>
        <span className="col-span-2 flex items-center justify-between gap-4 md:contents">
          {b.confirmationCode && (
            <button
              type="button"
              aria-label={o.copyCode(b.confirmationCode)}
              onClick={() => void copy()}
              className="flex min-h-11 items-center gap-2 rounded-chip bg-white px-3 font-mono text-lg font-extrabold tracking-[0.1em] text-sign hover:bg-accent-tint"
            >
              {b.confirmationCode}
              {copied ? (
                <span className="flex items-center gap-1 font-sans text-xs font-extrabold tracking-normal text-money">
                  <CheckIcon size={16} />
                  {o.copied}
                </span>
              ) : (
                <CopyIcon size={16} className="text-ink-muted" />
              )}
            </button>
          )}
          <span className="sr-only" aria-live="polite">
            {copied ? o.copied : ''}
          </span>
          {leave && (
            <span className="flex flex-col items-end md:items-center md:ps-2">
              <span className="text-xs font-bold text-sign-ink-soft">{o.leaveBy}</span>
              {/* on another day the time carries its day, or it reads as today */}
              <span
                className={`figures leading-tight font-extrabold ${later ? 'text-timetable' : 'text-headline-sm'}`}
              >
                {later && `${localDay(s?.departLocal)?.split(',')[0] ?? ''} `}
                {leave}
              </span>
            </span>
          )}
        </span>
      </div>
      {during && <DuringPlans during={during} label={o.alsoUntil(during.end)} />}
      <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1 border-t border-white/15 px-5 py-1.5 md:px-6">
        {b.attachments.length > 0 && (
          <span className="me-auto text-meta text-sign-ink-soft">
            {o.documents(b.attachments.length)}
          </span>
        )}
        <Link
          to={`../bookings/${b.id}`}
          relative="path"
          className="flex min-h-11 items-center text-sm font-bold text-white hover:text-white hover:underline"
        >
          {o.details}
        </Link>
        {route && (
          <a
            href={route.url}
            target="_blank"
            rel="noreferrer"
            className="flex min-h-11 items-center gap-1.5 text-sm font-bold text-white hover:text-white hover:underline"
          >
            <PinIcon size={16} />
            <span className="max-sm:hidden">{route.label}</span>
            <span className="sm:hidden">{o.directions}</span>
            <span className="sr-only">{o.newTab}</span>
          </a>
        )}
        {b.bookingUrl && (
          <a
            href={b.bookingUrl}
            target="_blank"
            rel="noreferrer"
            className="flex min-h-11 items-center text-sm font-bold text-white hover:text-white hover:underline"
          >
            {o.manage}
            <span className="max-sm:sr-only">{o.manageBooking.replace(' ', '\u00a0')}</span>
            <span className="sr-only">{o.newTab}</span>
          </a>
        )}
      </div>
    </section>
  );
}

/** The server's "leave for the airport" rule: 2 h 30 min before departure. */
const LEAVE_BEFORE_MS = 150 * 60_000;

const stateSr = (state: AgendaState, o: Messages['overview']) =>
  state === 'done'
    ? o.stateDone
    : state === 'now'
      ? o.stateNow
      : state === 'next'
        ? o.stateNext
        : '';

function Timetable({
  agenda,
  states,
  out,
  heading,
  loading,
  error,
  onRetry,
  dayDone,
  openIdeas,
  canEdit,
}: {
  agenda: Agenda;
  states: AgendaState[];
  /** Per row: the viewer said they're not joining. */
  out: boolean[];
  heading: string;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  /** Today, with every plan behind us. */
  dayDone: boolean;
  openIdeas: number;
  canEdit: boolean;
}) {
  const o = useMessages().overview;
  const { youreOut } = useMessages().itinerary.joining;
  const tryAgain = useMessages().common.tryAgain;
  // A free day (or the rest of one) points at the group's open ideas, or at the itinerary.
  const freeAction =
    openIdeas > 0 ? (
      <Link
        to="../proposals"
        relative="path"
        className="flex min-h-11 items-center text-sm font-bold"
      >
        {o.ideasWaiting(openIdeas)}
      </Link>
    ) : canEdit ? (
      <Link
        to="../itinerary"
        relative="path"
        className="flex min-h-11 items-center text-sm font-bold"
      >
        {o.addToItinerary}
      </Link>
    ) : null;
  return (
    <section
      aria-labelledby="ov-today"
      className="rounded-card border border-border bg-surface py-1"
    >
      <div className="flex items-center justify-between px-5 md:px-6">
        <h2 id="ov-today" className="text-lg font-extrabold">
          {heading}
        </h2>
        <Link
          to="../itinerary"
          relative="path"
          className="flex min-h-11 items-center text-sm font-bold"
        >
          {o.fullItinerary}
        </Link>
      </div>
      {loading ? (
        <TimetableSkeleton />
      ) : error ? (
        // Never let a failed load pass for an empty day.
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-4 md:px-6">
          <p className="text-sm text-negative-ink">{o.dayLoadFailed}</p>
          <Button variant="secondary" onClick={onRetry}>
            {tryAgain}
          </Button>
        </div>
      ) : agenda.length === 0 ? (
        <div className="mx-5 mt-1 mb-4 flex flex-wrap items-center justify-between gap-x-4 rounded-card border-[1.5px] border-dashed border-border-input px-4 py-2 md:mx-6">
          <p className="py-2 text-sm text-ink-secondary">{o.nothingPlanned}</p>
          {freeAction}
        </div>
      ) : (
        <ol>
          {agenda.map((a, i) => {
            const state = states[i] ?? 'untimed';
            const type = a.booking ? BOOKING_TYPES[a.booking.type] : null;
            const end = a.kind in BOOKING_END ? BOOKING_END[a.kind as BookingEnd] : null;
            const code = end?.code ?? type?.code ?? 'PLAN';
            const label = end?.label ?? type?.label ?? o.planNotBooked;
            const done = state === 'done';
            const away = !!out[i];
            // Booked = solid chip; a plan nobody has booked yet = dashed.
            const chip = done
              ? 'bg-surface-muted text-ink-muted'
              : type
                ? type.chip
                : 'border-[1.5px] border-dashed border-ink-muted text-ink-secondary';
            const sr = [stateSr(state, o), rowWhen(a) ?? o.anyTime, label]
              .filter(Boolean)
              .join(', ');
            const inner = (
              <>
                <span
                  aria-hidden="true"
                  className={`figures text-timetable font-extrabold ${
                    done ? 'text-ink-muted' : state === 'next' ? 'text-accent-strong' : 'text-ink'
                  }`}
                >
                  {a.time ?? (
                    <span
                      className={`block font-bold ${rowWhen(a) ? 'text-sm leading-tight' : 'text-xs text-ink-muted'}`}
                    >
                      {rowWhen(a) ?? o.anyTime}
                    </span>
                  )}
                </span>
                <span
                  aria-hidden="true"
                  className={`flex h-7 items-center justify-center rounded-chip text-xs font-extrabold tracking-[0.06em] ${chip}`}
                >
                  {code}
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 md:flex-nowrap">
                    <span
                      title={a.title}
                      className={`min-w-0 text-base font-bold wrap-anywhere ${done ? 'text-ink-muted' : ''}`}
                    >
                      <span className="sr-only">{sr}: </span>
                      {/* its own run and direction, so a long title is cut at its own end */}
                      <bdi dir="auto" className="md:block md:truncate">
                        {a.title}
                      </bdi>
                    </span>
                    {state === 'now' && (
                      <span
                        aria-hidden="true"
                        className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-extrabold ${
                          away ? 'bg-surface-muted text-ink-secondary' : 'bg-signal text-sign'
                        }`}
                      >
                        {o.now}
                      </span>
                    )}
                    {state === 'next' && (
                      <span
                        aria-hidden="true"
                        className="shrink-0 rounded-full border-[1.5px] border-sign px-2 py-px text-xs font-extrabold text-sign"
                      >
                        {o.next}
                      </span>
                    )}
                    {state === 'during' && a.activity?.partOfDay && (
                      <span className="shrink-0 rounded-full bg-surface-muted px-2 py-0.5 text-xs font-extrabold text-ink-secondary">
                        {partUntil(a.activity.partOfDay)}
                      </span>
                    )}
                    {away && (
                      <span className="shrink-0 rounded-full bg-surface-muted px-2 py-0.5 text-xs font-bold text-ink-secondary">
                        {youreOut}
                      </span>
                    )}
                  </span>
                  {a.subtitle && (
                    <span className="truncate text-meta text-ink-muted" dir="auto">
                      {a.subtitle}
                    </span>
                  )}
                </span>
              </>
            );
            const cls = `grid min-h-16 grid-cols-[64px_56px_minmax(0,1fr)] items-center gap-3 border-t border-border px-5 py-3 text-ink no-underline hover:bg-accent-tint/40 hover:text-ink md:grid-cols-[88px_64px_minmax(0,1fr)] md:gap-4 md:px-6 ${
              state === 'now' && !away ? 'bg-signal-tint' : ''
            }`;
            return (
              <li key={`${a.kind}-${a.booking?.id ?? a.activity?.id ?? i}`}>
                {/* bookings open their detail; plans open the itinerary */}
                <Link
                  to={a.booking ? `../bookings/${a.booking.id}` : '../itinerary'}
                  relative="path"
                  className={cls}
                >
                  {inner}
                </Link>
              </li>
            );
          })}
          {dayDone && (
            <li className="flex flex-wrap items-center justify-between gap-x-4 border-t border-border px-5 py-2 md:px-6">
              <span className="py-2 text-sm text-ink-secondary">{o.restFree}</span>
              {freeAction}
            </li>
          )}
        </ol>
      )}
    </section>
  );
}

/** Loading rows in the timetable's own shape: time · chip · title. */
function TimetableSkeleton() {
  return (
    <div aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="grid min-h-16 grid-cols-[64px_56px_minmax(0,1fr)] items-center gap-3 border-t border-border px-5 py-3 md:grid-cols-[88px_64px_minmax(0,1fr)] md:gap-4 md:px-6"
        >
          <Skeleton className="h-6 w-14" />
          <Skeleton className="h-7" />
          <span className="flex flex-col gap-1.5">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </span>
        </div>
      ))}
    </div>
  );
}

/**
 * After the trip, the last day's muted rows give way to the trip in a few lines: a
 * timetable-style panel of what the group did and what it cost.
 */
function Recap({
  days,
  dates,
  bookings,
  planned,
  expenses,
  total,
  share,
}: {
  days: number;
  dates: string;
  bookings: number;
  planned: number;
  expenses: number;
  total: string;
  share: string;
}) {
  const o = useMessages().overview;
  const r = o.recap;
  const rows: [string, string][] = [
    [r.days, `${days} · ${dates}`],
    [r.bookings, String(bookings)],
    [r.planned, String(planned)],
    [r.groupSpent, `${total}${expenses ? ` · ${r.expenses(expenses)}` : ''}`],
    [r.yourShare, share],
  ];
  return (
    <section
      aria-labelledby="ov-recap"
      className="rounded-card border border-border bg-surface py-1"
    >
      <div className="flex items-center justify-between px-5 md:px-6">
        <h2 id="ov-recap" className="text-lg font-extrabold">
          {r.title}
        </h2>
        <Link
          to="../itinerary"
          relative="path"
          className="flex min-h-11 items-center text-sm font-bold"
        >
          {o.fullItinerary}
        </Link>
      </div>
      <dl>
        {rows.map(([label, value]) => (
          <div
            key={label}
            className="flex min-h-14 items-center justify-between gap-4 border-t border-border px-5 py-3 md:px-6"
          >
            <dt className="text-sm text-ink-secondary">{label}</dt>
            <dd className="figures text-end text-base font-extrabold">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
