import { useMutation, useQuery } from '@apollo/client/react';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { AgendaRow, AgendaSkeleton } from '../../../../../src/components/AgendaRow';
import { Segmented } from '../../../../../src/components/Segmented';
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  PlusIcon,
} from '../../../../../src/components/Icons';
import { PlanForm } from '../../../../../src/components/itinerary/PlanForm';
import { dayTitle, UNPLANNED } from '../../../../../src/components/itinerary/planDays';
import { IssueNotes } from '../../../../../src/components/itinerary/IssueNotes';
import { PlanSheet } from '../../../../../src/components/itinerary/PlanSheet';
import { DayRouteLinks } from '../../../../../src/components/itinerary/DayRouteLinks';
import { DayStrips } from '../../../../../src/components/DayStrips';
import { EmptyBlock, ErrorBlock, Skeleton } from '../../../../../src/components/States';
import { Text } from '../../../../../src/components/Text';
import { useToast } from '../../../../../src/components/Toast';
import {
  NearMissNotice,
  OutsideTripBookings,
  useRefetchTripDates,
} from '../../../../../src/components/TripDates';
import { TripMap } from '../../../../../src/components/TripMap';
import { TripRibbon, type RibbonDay } from '../../../../../src/components/TripRibbon';
import { graphql } from '../../../../../src/gql';
import type { ItineraryDaysQuery } from '../../../../../src/gql/graphql';
import { readPref, writePref } from '../../../../../src/lib/devicePrefs';
import { isLargeText } from '../../../../../src/lib/textScale';
import { messageFromError } from '../../../../../src/lib/errors';
import { formatDay, nowHHMM, todayIn } from '../../../../../src/lib/format';
import { mapStops } from '../../../../../src/lib/mapStops';
import {
  activityDirections,
  agendaStates,
  PART_OF_DAY,
  endsAt,
  asksWho,
  bookingStop,
  dayRoute,
  directions,
  isOver,
  liveState,
  localTime,
  MAX_STOPS,
  nameList,
  firstFreeSlot,
  nextFreeTime,
  planStop,
  type Fitting,
  type PlanTime,
  type RoutePoint,
} from '../../../../../src/lib/shared';
import { useTrip } from '../../../../../src/lib/trip';
import { useMessages } from '../../../../../src/lib/language';
import { useNow } from '../../../../../src/lib/useNow';
import { colors, font, radius, space, TOUCH } from '../../../../../src/theme/tokens';

export const ItineraryDaysDocument = graphql(`
  query ItineraryDays($id: ID!) {
    trip(id: $id) {
      id
      getAround
      days {
        id
        date
        position
        activities {
          ...MobilePlan
        }
        stay {
          night
          nights
          isCheckIn
          isCheckOut
          booking {
            id
            title
            place {
              ...MobilePlace
            }
          }
        }
        carRental {
          day
          days
          isPickUp
          isDropOff
          booking {
            id
            title
            endLocal
          }
        }
        bookingEntries {
          kind
          time
          plan {
            id
          }
        }
      }
      unplannedActivities {
        ...MobilePlan
      }
    }
  }

  fragment MobilePlan on Activity {
    id
    title
    description
    link
    location
    startTime
    partOfDay
    durationMinutes
    costPerPerson
    createdBy {
      id
      name
    }
    ...MobilePlanJoining
    place {
      ...MobilePlace
    }
    booking {
      id
      type
      location
      address
      segments {
        id
      }
      place {
        ...MobilePlace
      }
    }
  }

  fragment MobilePlace on Place {
    id
    googlePlaceId
    lat
    lng
  }
`);

/** The chosen day in time order, as the server lays it out (same order as the board). */
export const ItineraryAgendaDocument = graphql(`
  query ItineraryAgenda($id: ID!, $dayId: ID!) {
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
          location
          address
          confirmationCode
          endLocal
          segments {
            id
            departLocal
            arriveLocal
          }
          place {
            ...MobilePlace
          }
        }
        activity {
          id
          durationMinutes
          partOfDay
          place {
            ...MobilePlace
          }
          booking {
            id
            place {
              ...MobilePlace
            }
          }
        }
      }
    }
  }
`);

/** What doesn't work about the chosen day; loads after it, as travel and opening hours take longer. */
export const ItineraryIssuesDocument = graphql(`
  query ItineraryIssues($id: ID!, $dayId: ID!) {
    trip(id: $id) {
      id
      day(id: $dayId) {
        id
        plan {
          issues {
            message
            activityId
            blocking
          }
        }
      }
    }
  }
`);

const MovePlanDocument = graphql(`
  mutation MovePlan($input: MoveActivityInput!) {
    moveActivity(input: $input) {
      id
      position
    }
  }
`);

export const RemovePlanDocument = graphql(`
  mutation RemovePlan($activityId: ID!) {
    removeActivity(activityId: $activityId)
  }
`);

const RestorePlanDocument = graphql(`
  mutation RestorePlan($activityId: ID!) {
    restoreActivity(activityId: $activityId) {
      id
    }
  }
`);

type Days = NonNullable<ItineraryDaysQuery['trip']>['days'];
type Plan = Days[number]['activities'][number];
const NONE: ReadonlySet<string> = new Set();
/** What's on top of the day: an opened plan, its edit form, or a new plan. */
type Open =
  | { kind: 'plan'; id: string }
  /** `time`: opened to change the time. */
  | { kind: 'edit'; id: string; time?: boolean }
  | { kind: 'add' }
  | null;

/**
 * Itinerary on the phone (rules §2 · 03 and M1–M4): the trip ribbon picks the day, the day reads
 * as one timetable led by what's on now and next, and a plan opens to its details, Edit, Move and
 * Remove (no dragging on a phone).
 */
export default function ItineraryScreen() {
  const { trip, canEdit, viewerId } = useTrip();
  const it = useMessages().itinerary;
  const t = it.app;
  const toast = useToast();
  const nowMs = useNow();
  const today = todayIn(trip.timeZone, new Date(nowMs));
  const { data, loading, refetch } = useQuery(ItineraryDaysDocument, {
    variables: { id: trip.id },
  });
  const days = useMemo(() => data?.trip?.days ?? [], [data]);
  const unplanned = useMemo(() => data?.trip?.unplannedActivities ?? [], [data]);
  const [picked, setPicked] = useState<string>();
  // Opens on today while the trip is on, otherwise the first day.
  const dayId = (
    days.find((d) => d.id === picked) ??
    days.find((d) => d.date.slice(0, 10) === today) ??
    days[0]
  )?.id;
  const day = days.find((d) => d.id === dayId);

  const agendaQuery = useQuery(ItineraryAgendaDocument, {
    variables: { id: trip.id, dayId: dayId ?? '' },
    skip: !dayId,
  });
  const issuesQuery = useQuery(ItineraryIssuesDocument, {
    variables: { id: trip.id, dayId: dayId ?? '' },
    skip: !dayId || !agendaQuery.data,
  });
  const [move] = useMutation(MovePlanDocument, { refetchQueries: 'active' });
  const [remove, { loading: removing }] = useMutation(RemovePlanDocument, {
    refetchQueries: 'active',
  });
  const [restore] = useMutation(RestorePlanDocument, { refetchQueries: 'active' });
  // A link can open a plan over the day (?activity=…).
  const {
    activity: linkedPlan,
    mine,
    day: linkedDay,
  } = useLocalSearchParams<{
    activity?: string;
    mine?: string;
    /** Opens on that day: its id. */
    day?: string;
  }>();
  const [lastDay, setLastDay] = useState<string>();
  if (linkedDay !== lastDay) {
    setLastDay(linkedDay);
    if (linkedDay) setPicked(linkedDay);
  }
  const [open, setOpen] = useState<Open>(linkedPlan ? { kind: 'plan', id: linkedPlan } : null);
  const [lastLink, setLastLink] = useState(linkedPlan);
  if (linkedPlan !== lastLink) {
    // the screen was already open when the link came
    setLastLink(linkedPlan);
    if (linkedPlan) setOpen({ kind: 'plan', id: linkedPlan });
  }
  const [removeFailed, setRemoveFailed] = useState<string | null>(null);
  const [showDone, setShowDone] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [view, setView] = useState<'day' | 'map'>('day');
  // My plans leaves out what the viewer said they're out of. It's there wherever
  // there's a group to split up, so it can be found before anyone says no.
  const large = isLargeText(useWindowDimensions().fontScale);
  const [mineOn, setMineOn] = useState(mine === '1');
  const [lastMine, setLastMine] = useState(mine);
  if (mine !== lastMine) {
    // the screen was already open when the link came
    setLastMine(mine);
    if (mine === '1') setMineOn(true);
  }
  // Left on, it's on again the next time this trip opens.
  const mineKey = `my-plans-${trip.id}`;
  useEffect(() => {
    let live = true;
    void readPref(mineKey).then((kept) => live && kept === '1' && setMineOn(true));
    return () => {
      live = false;
    };
  }, [mineKey]);
  const closeLeftOut = useRef<() => void>(undefined);
  const chooseMine = (on: boolean) => {
    setMineOn(on);
    writePref(mineKey, on ? '1' : '0').catch(() => undefined);
    // it said a plan is hidden
    if (!on) closeLeftOut.current?.();
  };
  const isGroup = trip.members.length > 1;
  const mineShown = isGroup && mineOn;

  const plansById = useMemo(
    () => new Map([...days.flatMap((d) => d.activities), ...unplanned].map((a) => [a.id, a])),
    [days, unplanned],
  );
  const outIds = useMemo(
    () =>
      new Set(
        [...plansById.values()]
          .filter((a) => asksWho(a, trip.members.length) && a.viewerJoining === false)
          .map((a) => a.id),
      ),
    [plansById, trip.members.length],
  );
  const hidden = mineShown ? outIds : NONE;

  const ribbon: RibbonDay[] = useMemo(
    () =>
      days.map((d) => {
        // Same marks as the web ribbon: every plan, plus booking entries no plan already stands
        // for, a car's pick-up and return included (stays show as nights, not marks).
        const entries = [
          ...d.bookingEntries
            .filter(
              (e) =>
                (e.kind === 'BOOKING' || e.kind === 'PICK_UP' || e.kind === 'DROP_OFF') && !e.plan,
            )
            .map((e) => ({ kind: 'booking' as const, time: e.time ?? '99:99', tie: 1 })),
          ...d.activities
            .filter((a) => !hidden.has(a.id))
            .map((a) => ({
              kind: 'plan' as const,
              time: a.startTime ?? (a.partOfDay ? PART_OF_DAY[a.partOfDay].sort : null) ?? '99:99',
              // the order the day itself shows (the server's inOrder)
              tie: !a.startTime && a.partOfDay ? 0 : 2,
            })),
        ].sort((a, b) => a.time.localeCompare(b.time) || a.tie - b.tie);
        return { id: d.id, date: d.date, position: d.position, marks: entries.map((e) => e.kind) };
      }),
    [days, hidden],
  );

  const dayOf = (planId: string) => days.find((d) => d.activities.some((a) => a.id === planId));
  const undo = (onPress: () => void) => ({ action: { label: it.sheet.undo, onPress } });

  const moveTo = async (plan: Plan, target: string, at?: number) => {
    const from = dayOf(plan.id);
    const was = (from?.activities ?? unplanned).findIndex((a) => a.id === plan.id);
    const toDay = days.find((d) => d.id === target);
    const position = at ?? (toDay ? toDay.activities.length : unplanned.length);
    try {
      await move({
        variables: { input: { activityId: plan.id, dayId: toDay?.id ?? null, position } },
      });
      toast(
        toDay
          ? it.sheet.moved(plan.title, dayTitle(toDay, today))
          : it.sheet.movedUnplanned(plan.title),
        // `at` = this is the Undo itself
        at === undefined
          ? undo(() => void undoMove.current(plan, from?.id ?? UNPLANNED, Math.max(was, 0)))
          : 'info',
      );
    } catch (err) {
      toast(messageFromError(err, it.moveFailed), 'error');
    }
  };
  // Undo is pressed after the refetch, so it must see the days as they are then.
  /** Saved on today at a time that has passed: it goes straight into the folded "done earlier". */
  const foldsAway = (saved: { dayId: string; durationMinutes: number | null } & PlanTime) =>
    days.find((d) => d.id === saved.dayId)?.date.slice(0, 10) === today &&
    isOver(saved, nowHHMM(trip.timeZone, new Date(nowMs)));
  const showPlan = (id: string) => ({
    action: { label: it.joining.show, onPress: () => setOpen({ kind: 'plan', id }) },
  });
  const undoMove = useRef(moveTo);
  useEffect(() => {
    undoMove.current = moveTo;
  });

  const removePlan = async (id: string, title: string) => {
    setRemoveFailed(null);
    try {
      await remove({ variables: { activityId: id } });
      setOpen(null);
      toast(
        it.sheet.removed(title),
        undo(() => {
          restore({ variables: { activityId: id } }).then(
            () => toast(it.sheet.restored(title)),
            (err) => toast(messageFromError(err, it.sheet.restoreFailed), 'error'),
          );
        }),
      );
    } catch (err) {
      setRemoveFailed(messageFromError(err, it.sheet.removeFailed));
    }
  };

  const refetchTripDates = useRefetchTripDates();
  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([
      refetch(),
      dayId ? agendaQuery.refetch() : null,
      dayId ? issuesQuery.refetch() : null,
      refetchTripDates(),
    ]).catch(() => undefined);
    setRefreshing(false);
  };

  const fullAgenda = useMemo(() => agendaQuery.data?.trip?.agenda ?? [], [agendaQuery.data]);
  const agenda = fullAgenda.filter((a) => !a.activity || !hidden.has(a.activity.id));
  const hiddenCount = fullAgenda.length - agenda.length;
  const unplannedShown = unplanned.filter((a) => !hidden.has(a.id));
  const dayDate = day?.date.slice(0, 10);
  // A day gone by is all done, plans without a time included (the web's entryStates).
  // Worked out from the whole day, so leaving a plan out of sight never changes another's state.
  const fullStates =
    dayDate && dayDate < today
      ? fullAgenda.map(() => 'done' as const)
      : agendaStates(
          fullAgenda.map((a) => ({
            time: a.time,
            end: endsAt(a, dayDate ?? ''),
            part: a.activity?.partOfDay,
          })),
          dayDate === today ? nowHHMM(trip.timeZone, new Date(nowMs)) : '',
          fullAgenda.map((a) => !!a.activity && outIds.has(a.activity.id)),
        );
  const states = fullStates.filter((_, i) => agenda.includes(fullAgenda[i]!));
  const dayLabel = day ? t.dayLabel(day.position + 1, formatDay(day.date)) : t.noDaysYet;

  // The React Compiler memoizes this; a manual useMemo can't keep the day label's dependencies.
  const onMap = mapStops({
    dayLabel,
    agenda,
    // The day's stay, or the trip's first stay with a place: home base anchors the map.
    stay:
      (day?.stay?.booking.place ? day.stay.booking : null) ??
      days.map((d) => d.stay?.booking).find((b) => b?.place) ??
      null,
    ideas: unplannedShown,
  });

  // A row at a real place opens its details (App place details), over the day.
  const openPlace = (place: { id: string } | null | undefined, title: string) =>
    place
      ? () =>
          router.push({
            pathname: '/trips/[id]/itinerary/place/[placeId]',
            params: { id: trip.id, placeId: place.id, title },
          })
      : undefined;

  /**
   * Where a day's time list opens: after its last timed thing, or from now on today; with
   * `fitting`, at the first time with room for that plan.
   */
  const nearFor = (id: string, fitting?: Fitting) => {
    const d = days.find((x) => x.id === id);
    const date = d?.date.slice(0, 10);
    const timed = (d?.activities ?? []).map((a) => ({
      start: a.startTime,
      minutes: a.durationMinutes,
    }));
    // The open day also knows when its bookings end.
    const booked =
      id === dayId
        ? fullAgenda.flatMap((a) =>
            a.kind === 'BOOKING' && a.booking
              ? [
                  {
                    start: a.time,
                    end:
                      a.booking.endLocal?.slice(0, 10) === date
                        ? localTime(a.booking.endLocal)
                        : null,
                  },
                ]
              : [],
          )
        : (d?.bookingEntries ?? []).map((e) => ({ start: e.time }));
    const all = [...timed, ...booked];
    const now = date === today ? nowHHMM(trip.timeZone, new Date(nowMs)) : null;
    return (fitting && firstFreeSlot(all, fitting, now)) ?? nextFreeTime(all, now);
  };

  const isToday = dayDate === today;
  // What's already over asks nothing of anyone (the web's day check).
  const doneIds = new Set(agenda.flatMap((a, i) => (states[i] === 'done' ? [a.activity?.id] : [])));
  const issues =
    dayDate && dayDate < today
      ? []
      : (issuesQuery.data?.trip?.day?.plan.issues ?? []).filter(
          // My plans: what's said about the whole day doesn't fit a day with plans left out
          (i) =>
            i.activityId
              ? !doneIds.has(i.activityId) && !hidden.has(i.activityId)
              : hiddenCount === 0,
        );
  const problems = issues.filter((i) => i.blocking);
  /** Its part of the day doesn't work out: the way on is another time. */
  const noRoomFor = (p: { id: string; partOfDay?: string | null }) =>
    !!p.partOfDay && problems.some((i) => i.activityId === p.id);
  // Problems first and named; advice only speaks when nothing is wrong.
  const worth = problems.length ? problems : issues;
  // "No room left for it" says which plan it is about, and opens it.
  const about = worth[0]?.activityId ? plansById.get(worth[0].activityId) : undefined;
  const dayCheck = worth[0] && (
    <Pressable
      disabled={!about}
      accessibilityRole={about ? 'button' : undefined}
      onPress={() => about && setOpen({ kind: 'plan', id: about.id })}
      style={[styles.check, problems.length > 0 && styles.checkBad]}
    >
      <IssueNotes
        issues={[
          about ? { ...worth[0], message: `${about.title}: ${worth[0].message}` } : worth[0],
        ]}
        more={worth.length > 1 ? it.moreIssues(worth.length - 1) : undefined}
      />
    </Pressable>
  );
  // The way through the day for the viewer: without what's over and what they're out of.
  const routeStops: RoutePoint[] = [];
  let routeOut = 0;
  agenda.forEach((a, i) => {
    if (states[i] === 'done') return;
    const plan = a.activity ? plansById.get(a.activity.id) : undefined;
    if (plan) {
      const stop = planStop(plan);
      if (stop && outIds.has(plan.id)) routeOut++;
      else if (stop) routeStops.push(stop);
      return;
    }
    // Where the group sleeps is the route's end; a car may go back somewhere else than its desk.
    if (!a.booking || (a.kind !== 'BOOKING' && a.kind !== 'PICK_UP')) return;
    const stop = bookingStop({ ...a.booking, title: a.title }, a.booking.segments.length > 0);
    if (stop) routeStops.push(stop);
  });
  const route =
    dayDate && dayDate >= today
      ? dayRoute({
          stops: routeStops,
          stay: day?.stay && {
            ...day.stay,
            title: day.stay.booking.title,
            place: day.stay.booking.place,
          },
          fromHere: isToday,
          getAround: data?.trip?.getAround,
          maxStops: MAX_STOPS,
        })
      : null;
  const wayThrough = route && <DayRouteLinks route={route} out={routeOut} today={isToday} />;
  const openBooking = (bookingId: string) =>
    router.push({
      pathname: '/trips/[id]/bookings/[bookingId]',
      params: { id: trip.id, bookingId },
    });
  /** Who's in, for a plan's row; nobody is asked on a trip of one, or about where the group sleeps. */
  const joiningOf = (p: Plan) =>
    asksWho(p, trip.members.length)
      ? {
          people: p.joining,
          names: nameList(p.joining, viewerId, it.joining.you),
          unanswered: p.viewerJoining === null,
        }
      : undefined;
  const agendaRow = (a: (typeof agenda)[number], i: number, first: boolean) => {
    // A booked plan reads as its booking's row, and still opens like any plan.
    const plan = a.activity ? plansById.get(a.activity.id) : undefined;
    const soon = !!liveState(states[i]);
    const way =
      !soon || (plan && outIds.has(plan.id))
        ? null
        : plan
          ? activityDirections(plan)
          : a.booking && a.kind !== 'DROP_OFF'
            ? (directions(a.booking)?.url ?? null)
            : null;
    return (
      <AgendaRow
        key={`${a.kind}-${a.booking?.id ?? a.activity?.id ?? i}`}
        item={a}
        state={states[i]}
        first={first}
        leads
        end={endsAt(a, dayDate ?? '')}
        note={plan?.description}
        joining={plan && joiningOf(plan)}
        out={!!plan && outIds.has(plan.id)}
        issues={plan && problems.filter((p) => p.activityId === plan.id)}
        onOpen={
          plan
            ? () => setOpen({ kind: 'plan', id: plan.id })
            : a.booking
              ? () => openBooking(a.booking!.id)
              : undefined
        }
        onOpenPlace={plan ? undefined : openPlace(a.booking?.place, a.title)}
        onDirections={way ? () => void Linking.openURL(way) : undefined}
      />
    );
  };
  /** What My plans left out, and the way to see it. */
  const hiddenLine = (count: number) => (
    <Pressable
      accessibilityRole="button"
      onPress={() => chooseMine(false)}
      style={({ pressed }) => [styles.hiddenLine, pressed && { opacity: 0.7 }]}
    >
      <Text variant="meta" color={colors.inkSecondary} style={{ flex: 1 }}>
        {it.joining.hidden(count)}
      </Text>
      <Text variant="ui" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
        {it.joining.show}
      </Text>
    </Pressable>
  );
  // Today leads with what's on now and next: what's already over folds into one row under it.
  const rows = agenda.map((a, i) => ({ a, i }));
  const over = isToday ? rows.filter(({ i }) => states[i] === 'done') : [];
  const ahead = isToday ? rows.filter(({ i }) => states[i] !== 'done') : rows;

  const opened = open && open.kind !== 'add' ? plansById.get(open.id) : undefined;
  const openedDay = opened && dayOf(opened.id);
  const openedAt = opened ? fullAgenda.findIndex((a) => a.activity?.id === opened.id) : -1;
  const openedPast = !!openedDay && openedDay.date.slice(0, 10) < today;
  const openedDone = openedPast || fullStates[openedAt] === 'done';
  const openedPlace = opened?.place ?? opened?.booking?.place;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={[styles.content, large && styles.contentLarge]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
      >
        <View style={styles.headRow}>
          <Text variant="headline" accessibilityRole="header" style={styles.heading}>
            {it.title}
          </Text>
          {canEdit && day && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.addPlan}
              onPress={() => setOpen({ kind: 'add' })}
              style={({ pressed }) => [
                styles.add,
                pressed && { backgroundColor: colors.signRaised },
              ]}
            >
              <PlusIcon size={20} color={colors.surface} />
            </Pressable>
          )}
        </View>

        {loading && !data ? (
          <>
            <Skeleton style={{ height: 68, borderRadius: radius.card }} />
            <Skeleton style={{ height: 240, borderRadius: radius.card }} />
          </>
        ) : !data?.trip ? (
          <ErrorBlock message={it.loadFailed} onRetry={() => void refetch()} />
        ) : (
          <>
            <NearMissNotice />
            <View style={styles.viewRow}>
              <View>
                <Segmented
                  label={t.showAs}
                  value={view}
                  onChange={setView}
                  options={[
                    { value: 'day', label: t.day },
                    { value: 'map', label: it.map },
                  ]}
                />
              </View>
              {isGroup && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: mineShown }}
                  onPress={() => chooseMine(!mineShown)}
                  style={[styles.minePill, mineShown && styles.mineOn]}
                >
                  {mineShown && <CheckIcon size={16} color={colors.surface} />}
                  <Text
                    variant="ui"
                    color={mineShown ? colors.surface : colors.ink}
                    style={{ fontFamily: font.bold }}
                  >
                    {it.joining.mine}
                  </Text>
                </Pressable>
              )}
            </View>
            <TripRibbon days={ribbon} selected={dayId} today={today} onPick={setPicked} />
            {view === 'map' ? (
              agendaQuery.loading && !agendaQuery.data ? (
                <Skeleton style={{ height: 320, borderRadius: radius.card }} />
              ) : agendaQuery.error && !agendaQuery.data ? (
                <ErrorBlock message={t.placesFailed} onRetry={() => void agendaQuery.refetch()} />
              ) : (
                <TripMap
                  key={dayId}
                  {...onMap}
                  onOpenPlace={(s) => openPlace(s.place, s.title)?.()}
                />
              )
            ) : (
              <>
                <View style={styles.panel}>
                  <Text
                    variant="title"
                    accessibilityRole="header"
                    style={[styles.panelHead, large && isToday && styles.panelHeadLeads]}
                  >
                    {dayLabel}
                  </Text>
                  {!isToday && dayCheck}
                  {!isToday && wayThrough}
                  {!isToday && <DayStrips tripId={trip.id} day={day} />}
                  {agendaQuery.loading && !agendaQuery.data ? (
                    <AgendaSkeleton />
                  ) : agendaQuery.error && !agendaQuery.data ? (
                    <View style={{ padding: space.m }}>
                      <ErrorBlock
                        message={t.planFailed}
                        onRetry={() => void agendaQuery.refetch()}
                      />
                    </View>
                  ) : fullAgenda.length === 0 ? (
                    <View style={{ padding: space.m }}>
                      <EmptyBlock
                        message={t.nothingForDay}
                        action={
                          canEdit
                            ? { label: t.addAPlan, onPress: () => setOpen({ kind: 'add' }) }
                            : undefined
                        }
                      />
                    </View>
                  ) : (
                    <>
                      {ahead.map(({ a, i }, n) => agendaRow(a, i, n === 0))}
                      {isToday && hidden.size > 0 && ahead.length === 0 && (
                        <Text variant="ui" color={colors.inkSecondary} style={styles.nothingElse}>
                          {it.joining.nothingElse}
                        </Text>
                      )}
                      {over.length > 0 && (
                        <View style={(ahead.length > 0 || hidden.size > 0) && styles.hairline}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityState={{ expanded: showDone }}
                            onPress={() => setShowDone((v) => !v)}
                            style={styles.fold}
                          >
                            <Text variant="ui" color={colors.inkSecondary} style={styles.foldText}>
                              {it.doneEarlier(over.length)}
                            </Text>
                            {showDone ? (
                              <ChevronUpIcon size={18} color={colors.inkSecondary} />
                            ) : (
                              <ChevronDownIcon size={18} color={colors.inkSecondary} />
                            )}
                          </Pressable>
                          {showDone && over.map(({ a, i }) => agendaRow(a, i, false))}
                        </View>
                      )}
                      {hiddenCount > 0 && (
                        <View style={agenda.length > 0 && styles.hairline}>
                          {hiddenLine(hiddenCount)}
                        </View>
                      )}
                    </>
                  )}
                  {isToday && (
                    <View style={styles.stripsBelow}>
                      {dayCheck}
                      {wayThrough}
                      <DayStrips tripId={trip.id} day={day} />
                    </View>
                  )}
                </View>

                {unplanned.length > 0 && (
                  <View style={styles.panel}>
                    <View style={styles.panelHead}>
                      <Text variant="title" accessibilityRole="header">
                        {t.unplannedCount(unplannedShown.length)}
                      </Text>
                      <Text variant="meta" color={colors.inkMuted}>
                        {t.unplannedBody}
                      </Text>
                    </View>
                    {unplannedShown.map((p, i) => (
                      <AgendaRow
                        key={p.id}
                        item={{
                          time: p.startTime,
                          title: p.title,
                          subtitle: p.location,
                          activity: p,
                        }}
                        first={i === 0}
                        note={p.description}
                        joining={joiningOf(p)}
                        out={outIds.has(p.id)}
                        onOpen={() => setOpen({ kind: 'plan', id: p.id })}
                      />
                    ))}
                    {unplannedShown.length < unplanned.length &&
                      hiddenLine(unplanned.length - unplannedShown.length)}
                  </View>
                )}
              </>
            )}
            <OutsideTripBookings />
          </>
        )}
      </ScrollView>

      {open?.kind === 'plan' && opened && (
        <PlanSheet
          plan={opened}
          days={days}
          today={today}
          dayId={openedDay?.id ?? UNPLANNED}
          dayTitle={openedDay ? dayTitle(openedDay, today) : it.unplanned}
          canEdit={canEdit}
          movable={canEdit && !opened.booking && !openedDone}
          over={openedPast}
          removing={removing}
          failed={removeFailed}
          issues={issues.filter((i) => i.activityId === opened.id)}
          onEdit={() => setOpen({ kind: 'edit', id: opened.id })}
          onChangeTime={
            canEdit && !opened.booking && noRoomFor(opened)
              ? () => setOpen({ kind: 'edit', id: opened.id, time: true })
              : undefined
          }
          onMove={(target) => {
            setOpen(null);
            void moveTo(opened, target);
          }}
          onRemove={() => void removePlan(opened.id, opened.title)}
          onOpenPlace={
            openedPlace
              ? () => {
                  setOpen(null);
                  openPlace(openedPlace, opened.title)?.();
                }
              : undefined
          }
          onOpenBooking={
            opened.booking
              ? () => {
                  setOpen(null);
                  openBooking(opened.booking!.id);
                }
              : undefined
          }
          onClose={() => {
            setOpen(null);
            setRemoveFailed(null);
            if (hidden.has(opened.id))
              closeLeftOut.current = toast(it.joining.leftOut(opened.title), {
                action: { label: it.joining.show, onPress: () => chooseMine(false) },
              });
          }}
        />
      )}
      {open?.kind === 'edit' && opened && (
        <PlanForm
          plan={opened}
          days={days}
          today={today}
          dayId={openedDay?.id ?? UNPLANNED}
          nearFor={nearFor}
          noRoom={noRoomFor(opened)}
          changeTime={open.time}
          onClose={() => setOpen({ kind: 'plan', id: opened.id })}
          onSaved={(saved) => {
            setOpen(null);
            if (!opened.booking && !openedDone && foldsAway(saved))
              toast(it.form.savedOver, showPlan(saved.id));
            else toast(it.form.saved);
          }}
        />
      )}
      {open?.kind === 'add' && day && (
        <PlanForm
          days={days}
          today={today}
          dayId={day.id}
          nearFor={nearFor}
          onClose={() => setOpen(null)}
          onSaved={(saved) => {
            setOpen(null);
            const { id } = saved;
            const on = days.find((d) => d.id === saved.dayId);
            if (on && foldsAway(saved)) {
              toast(it.form.addedOver(dayTitle(on, today)), showPlan(id));
              return;
            }
            toast(
              it.form.added(on ? dayTitle(on, today) : it.unplanned),
              undo(() => {
                remove({ variables: { activityId: id } }).catch((err) =>
                  toast(messageFromError(err, it.sheet.removeFailed), 'error'),
                );
              }),
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // tight at the top: Now and Next must fit a small phone's first screen
  content: { padding: space.m, paddingBottom: space.xl, gap: space.m - 4 },
  add: {
    width: TOUCH,
    height: TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    backgroundColor: colors.sign,
  },
  headRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: space.m,
    rowGap: space.s,
  },
  // never squeezed: when the button doesn't fit beside it, the row wraps (§1.6)
  heading: { flexGrow: 1, flexShrink: 0 },
  panel: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 4,
  },
  panelHead: { paddingHorizontal: space.m, paddingVertical: space.m - 4, gap: 2 },
  hairline: { borderTopWidth: 1, borderTopColor: colors.border },
  fold: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.s,
    paddingHorizontal: space.m,
  },
  foldText: { fontFamily: font.semibold, flex: 1 },
  check: {
    minHeight: TOUCH,
    justifyContent: 'center',
    marginHorizontal: space.m,
    marginBottom: space.s,
    paddingHorizontal: space.s,
    paddingVertical: space.s,
    borderRadius: radius.control,
  },
  checkBad: { backgroundColor: colors.tintOrange },
  // the pill drops under Day · Map when large text leaves no room beside it (§1.6)
  viewRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.s,
  },
  minePill: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.m - 4,
    borderWidth: 1,
    borderColor: colors.borderInput,
    borderRadius: 999,
    backgroundColor: colors.surface,
  },
  mineOn: { backgroundColor: colors.sign, borderColor: colors.sign },
  nothingElse: { paddingHorizontal: space.m, paddingBottom: space.m },
  // Next's title stays on a small phone's first screen at the largest text
  contentLarge: { gap: space.s },
  panelHeadLeads: { paddingBottom: 0 },
  hiddenLine: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    paddingHorizontal: space.m,
    paddingVertical: space.s,
  },
  stripsBelow: { paddingTop: space.s },
});
