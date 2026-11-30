import { useQuery } from '@apollo/client/react';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { EmptyBlock, ErrorBlock, Skeleton } from '../../../../src/components/States';
import { Text } from '../../../../src/components/Text';
import { graphql } from '../../../../src/gql';
import type { DayAgendaQuery, TripOverviewQuery } from '../../../../src/gql/graphql';
import { formatMoney, nowHHMM, todayIn, toNumber } from '../../../../src/lib/format';
import {
  BOOKING_TYPES,
  agendaStates,
  countdown,
  dayShift,
  daysFrom,
  directions,
  duration,
  inDays,
  leaveBy,
  localDay,
  localTime,
  reminderWhen,
  splitReminders,
  untilTime,
  type AgendaState,
} from '../../../../src/lib/shared';
import { useTrip } from '../../../../src/lib/trip';
import { useNow } from '../../../../src/lib/useNow';
import { colors, font, radius, space, TOUCH } from '../../../../src/theme/tokens';

const TripOverviewDocument = graphql(`
  query TripOverview($id: ID!) {
    trip(id: $id) {
      id
      days {
        id
        date
        position
      }
      upNext {
        startsAt
        booking {
          id
          type
          title
          provider
          confirmationCode
          bookingUrl
          startLocal
          location
          address
        }
        segment {
          id
          number
          fromCode
          fromName
          toCode
          toName
          departsAt
          arrivesAt
          departLocal
          arriveLocal
        }
      }
      reminders(limit: 6) {
        key
        kind
        title
        fireAt
        targetAt
        booking {
          id
        }
      }
      expenseSummary {
        total
        viewerBalance
        viewerPaid
        expenseCount
      }
    }
  }
`);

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
        }
        activity {
          id
        }
      }
    }
  }
`);

type UpNext = NonNullable<NonNullable<TripOverviewQuery['trip']>['upNext']>;

const utcDay = (date: string) => new Date(`${date}T00:00:00Z`);
const WEEKDAY = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' });
const MONTH_DAY = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
const LEAVE_BEFORE_MS = 150 * 60_000;

function greeting(timeZone: string, nowMs: number) {
  let hour = new Date(nowMs).getHours();
  try {
    hour = Number(
      new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone }).format(
        new Date(nowMs),
      ),
    );
  } catch {
    /* keep the phone's own hour */
  }
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
}

/** Overview (rules §2 · 10): the day as the headline, the departure board, today, the money. */
export default function OverviewScreen() {
  const { trip, viewerId, canEdit } = useTrip();
  const nowMs = useNow();
  const today = todayIn(trip.timeZone, new Date(nowMs));
  const me = trip.members.find((m) => m.user.id === viewerId)?.user.name.split(' ')[0] ?? '';
  const { data, loading, error, refetch } = useQuery(TripOverviewDocument, {
    variables: { id: trip.id },
  });
  const [refreshing, setRefreshing] = useState(false);

  const days = useMemo(() => data?.trip?.days ?? [], [data]);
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

  const startDate = trip.startDate.slice(0, 10);
  const endDate = trip.endDate.slice(0, 10);
  const tripDays = daysFrom(startDate, endDate) + 1;
  const phase = today < startDate ? 'before' : today > endDate ? 'ended' : 'during';
  const hello = `${greeting(trip.timeZone, nowMs)}${me ? `, ${me}` : ''}`;
  const title =
    phase === 'during'
      ? `${WEEKDAY.format(utcDay(today))} · Day ${daysFrom(startDate, today) + 1} of ${tripDays}`
      : hello;
  const status =
    phase === 'during'
      ? `${hello} · ${MONTH_DAY.format(utcDay(today))} · ${trip.destination}`
      : phase === 'before'
        ? `Starts ${inDays(today, startDate)} · ${tripDays} days · ${trip.destination}`
        : `Trip ended · ${tripDays} days · ${trip.destination}`;

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([refetch(), day ? agendaQuery.refetch() : null]).catch(() => undefined);
    setRefreshing(false);
  };

  const header = (
    <View style={{ gap: space.xs }}>
      <Text variant="headline" accessibilityRole="header" numberOfLines={1}>
        {title}
      </Text>
      <Text variant="ui" color={colors.inkMuted}>
        {status}
      </Text>
    </View>
  );

  const t = data?.trip;
  let body: React.ReactNode;
  if (!t && (loading || !error)) {
    body = (
      <View style={{ gap: space.l }} accessibilityLabel="Loading today…">
        <Skeleton tone={colors.signRaised} style={{ height: 196, borderRadius: radius.card }} />
        <Skeleton style={{ height: 220, borderRadius: radius.card }} />
        <Skeleton tone={colors.moneyTint} style={{ height: 132, borderRadius: radius.card }} />
      </View>
    );
  } else if (!t) {
    body = (
      <ErrorBlock message="We couldn't load the trip overview." onRetry={() => void refetch()} />
    );
  } else {
    const agenda = agendaQuery.data?.trip?.agenda ?? [];
    const dayDate = day?.date.slice(0, 10);
    const isToday = dayDate === today;
    const now = isToday
      ? nowHHMM(trip.timeZone, new Date(nowMs))
      : dayDate && dayDate < today
        ? 'past'
        : '';
    const states = agendaStates(
      agenda.map((a) => a.time),
      now,
    );
    const nextIdx = isToday ? states.indexOf('next') : -1;
    const nextToday = nextIdx >= 0 ? agenda[nextIdx]! : null;
    const upNext = t.upNext && Date.parse(t.upNext.startsAt) > nowMs ? t.upNext : null;
    const upNextDay = upNext
      ? (upNext.segment?.departLocal ?? upNext.booking.startLocal ?? '').slice(0, 10)
      : '';
    const reminders = t.reminders.filter((r) => Date.parse(r.targetAt) > nowMs);
    const boardBooking =
      nextToday && !(nextToday.booking && upNext && nextToday.booking.id === upNext.booking.id)
        ? null
        : upNext;
    const split = splitReminders(reminders, boardBooking?.booking.id ?? null);
    const later = !nextToday && !!upNext && upNextDay !== today;
    const balance = toNumber(t.expenseSummary.viewerBalance);
    const strip = split.others[0];

    const board =
      nextToday && !boardBooking ? (
        <PlanBoard
          time={nextToday.time!}
          title={nextToday.title}
          subtitle={nextToday.subtitle}
          until={untilTime(now, nextToday.time!)}
        />
      ) : boardBooking ? (
        <BookingBoard
          upNext={boardBooking}
          label={later ? `Next booking · ${localDay(upNextDay) ?? ''}` : 'Up next'}
          later={later}
          nowMs={nowMs}
          reminder={
            split.board && {
              title: split.board.title,
              when: reminderWhen(split.board, trip.timeZone, nowMs),
            }
          }
        />
      ) : phase === 'ended' ? (
        <SignPanel
          title={`That was ${tripDays} ${tripDays === 1 ? 'day' : 'days'} in ${trip.destination.split(',')[0]}`}
          body={
            balance > 0
              ? `You're owed ${formatMoney(balance, trip.currency)}.`
              : balance < 0
                ? `You owe ${formatMoney(-balance, trip.currency)}.`
                : "Everyone's settled up."
          }
        />
      ) : (
        <SignPanel
          title={isToday && agenda.length > 0 ? "That's everything for today" : 'No departures yet'}
          body={
            isToday && agenda.length > 0
              ? 'Nothing else is booked or planned for today.'
              : 'Flights, stays and tickets you add show up here, next one first.'
          }
        />
      );

    body = (
      <View style={{ gap: space.l }}>
        {strip && (
          <View style={styles.strip} accessible>
            <Text variant="ui" color={colors.signalInk} style={{ fontFamily: font.bold }}>
              {strip.title} · {reminderWhen(strip, trip.timeZone, nowMs)}.
            </Text>
          </View>
        )}
        {!later && board}
        <Timetable
          heading={
            isToday ? 'Today' : day ? `Day ${day.position + 1} · ${localDay(dayDate)}` : 'Today'
          }
          agenda={agenda}
          states={states}
          loading={agendaQuery.loading && !agendaQuery.data}
          error={!!agendaQuery.error && !agendaQuery.data}
          onRetry={() => void agendaQuery.refetch()}
          dayDone={isToday && agenda.length > 0 && states.every((s) => s === 'done')}
          openIdeas={trip.proposalCounts.proposed}
          canEdit={canEdit}
          tripId={trip.id}
        />
        {later && board}
        {phase !== 'ended' && (
          <>
            <BalancePanel
              balance={balance}
              currency={trip.currency}
              summary={`${t.expenseSummary.expenseCount} ${t.expenseSummary.expenseCount === 1 ? 'expense' : 'expenses'} · ${formatMoney(toNumber(t.expenseSummary.total), trip.currency)} spent`}
              onPress={() => router.navigate(`/trips/${trip.id}/expenses`)}
            />
            <WaitingPanel tripId={trip.id} />
          </>
        )}
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
    >
      {header}
      {body}
    </ScrollView>
  );
}

function SignPanel({ title, body }: { title: string; body: string }) {
  return (
    <View style={[styles.board, styles.pad]}>
      <Text variant="timetable" color={colors.surface} accessibilityRole="header">
        {title}
      </Text>
      <Text variant="ui" color={colors.signInkSoft}>
        {body}
      </Text>
    </View>
  );
}

function PlanBoard({
  time,
  title,
  subtitle,
  until,
}: {
  time: string;
  title: string;
  subtitle?: string | null;
  until: string;
}) {
  return (
    <View style={styles.board}>
      <View style={styles.boardHead}>
        <Text variant="meta" color={colors.signInkSoft} style={{ fontFamily: font.bold }}>
          Up next · Plan
        </Text>
        <Text variant="meta" color={colors.signal} style={{ fontFamily: font.bold }}>
          Starts {until}
        </Text>
      </View>
      <View style={[styles.pad, styles.boardRow]}>
        <Text variant="board" color={colors.signal}>
          {time}
        </Text>
        <View style={{ flex: 1, gap: 4 }}>
          <Text variant="timetable" color={colors.surface} style={{ fontFamily: font.extrabold }}>
            {title}
          </Text>
          {subtitle ? (
            <Text variant="ui" color={colors.signInkSoft}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>
    </View>
  );
}

function BookingBoard({
  upNext,
  label,
  later,
  nowMs,
  reminder,
}: {
  upNext: UpNext;
  label: string;
  later: boolean;
  nowMs: number;
  reminder?: { title: string; when: string } | undefined;
}) {
  const { booking: b, segment: s } = upNext;
  const type = BOOKING_TYPES[b.type];
  const route = directions(b, s);
  const verb = b.type === 'FLIGHT' ? 'Departs' : b.type === 'STAY' ? 'Check-in' : 'Starts';
  const time = s ? localTime(s.departLocal) : localTime(b.startLocal);
  const flightTime = s?.arrivesAt ? duration(s.departsAt, s.arrivesAt) : null;
  const leaveAhead = s ? Date.parse(s.departsAt) - LEAVE_BEFORE_MS > nowMs : false;
  const leave = b.type === 'FLIGHT' && s && leaveAhead ? leaveBy(s.departLocal) : null;
  const routeTitle = s
    ? `${s.fromName ?? s.fromCode ?? ''} → ${s.toName ?? s.toCode ?? ''}`
    : b.title;
  const meta = (
    s
      ? [
          [s.number, b.provider].filter(Boolean).join(' · '),
          s.arriveLocal &&
            `arrives ${localTime(s.arriveLocal)}${dayShift(s.departLocal, s.arriveLocal)}`,
          flightTime,
        ]
      : [localDay(b.startLocal), b.location ?? b.provider]
  )
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={styles.board} accessibilityLabel={`${label}, ${type.label}`}>
      <View style={styles.boardHead}>
        <Text variant="meta" color={colors.signInkSoft} style={{ fontFamily: font.bold }}>
          {label} · {type.label}
        </Text>
        <Text
          variant="meta"
          color={later ? colors.signInkSoft : colors.signal}
          style={{ fontFamily: font.bold }}
        >
          {verb} {countdown(upNext.startsAt, nowMs)}
        </Text>
      </View>
      <View style={[styles.pad, { gap: space.m }]}>
        <View style={styles.boardRow}>
          <Text
            variant={later ? 'timetable' : 'board'}
            color={later ? colors.surface : colors.signal}
            style={{ fontFamily: font.extrabold }}
          >
            {time ?? '—'}
          </Text>
          <View style={{ flex: 1, gap: 4 }}>
            <Text variant="timetable" color={colors.surface} style={{ fontFamily: font.extrabold }}>
              {routeTitle}
            </Text>
            {meta ? (
              <Text variant="ui" color={colors.signInkSoft}>
                {meta}
              </Text>
            ) : null}
            {reminder && (
              <Text variant="ui" color={colors.surface}>
                {reminder.title} · {reminder.when}
              </Text>
            )}
          </View>
        </View>
        {(b.confirmationCode || leave) && (
          <View style={styles.codeRow}>
            {b.confirmationCode ? (
              <View
                style={styles.code}
                accessible
                accessibilityLabel={`Confirmation code ${b.confirmationCode.split('').join(' ')}`}
              >
                <Text selectable style={styles.codeText}>
                  {b.confirmationCode}
                </Text>
              </View>
            ) : (
              <View />
            )}
            {leave && (
              <View style={{ alignItems: 'flex-end' }}>
                <Text variant="label" color={colors.signInkSoft} style={{ letterSpacing: 0 }}>
                  Leave by
                </Text>
                <Text variant={later ? 'timetable' : 'headline'} color={colors.surface}>
                  {later ? `${localDay(s?.departLocal)?.split(',')[0] ?? ''} ` : ''}
                  {leave}
                </Text>
              </View>
            )}
          </View>
        )}
      </View>
      <View style={styles.boardFoot}>
        {route && (
          <SignLink
            label="Directions"
            hint="Opens Google Maps"
            onPress={() => void Linking.openURL(route.url)}
          />
        )}
        {b.bookingUrl && (
          <SignLink
            label="Manage"
            hint="Opens the booking site"
            onPress={() => void Linking.openURL(b.bookingUrl!)}
          />
        )}
      </View>
    </View>
  );
}

function SignLink({ label, hint, onPress }: { label: string; hint: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityHint={hint}
      onPress={onPress}
      style={{ minHeight: TOUCH, justifyContent: 'center', paddingHorizontal: space.s }}
    >
      <Text variant="ui" color={colors.surface} style={{ fontFamily: font.bold }}>
        {label}
      </Text>
    </Pressable>
  );
}

const STATE_SR: Record<AgendaState, string> = {
  done: 'Done, ',
  now: 'Happening now, ',
  next: 'Next, ',
  ahead: '',
  untimed: '',
};

function Timetable({
  heading,
  agenda,
  states,
  loading,
  error,
  onRetry,
  dayDone,
  openIdeas,
  canEdit,
  tripId,
}: {
  heading: string;
  agenda: NonNullable<DayAgendaQuery['trip']>['agenda'];
  states: AgendaState[];
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  dayDone: boolean;
  openIdeas: number;
  canEdit: boolean;
  tripId: string;
}) {
  const free =
    openIdeas > 0
      ? {
          label: `${openIdeas} ${openIdeas === 1 ? 'idea is' : 'ideas are'} waiting for votes`,
          onPress: () => router.navigate(`/trips/${tripId}/proposals`),
        }
      : canEdit
        ? {
            label: 'Add to the itinerary',
            onPress: () => router.navigate(`/trips/${tripId}/itinerary`),
          }
        : undefined;
  return (
    <View style={styles.panel}>
      <Text variant="title" accessibilityRole="header" style={styles.panelHead}>
        {heading}
      </Text>
      {loading ? (
        [0, 1, 2].map((i) => (
          <View key={i} style={styles.row}>
            <Skeleton style={{ width: 56, height: 22 }} />
            <Skeleton style={{ flex: 1, height: 36 }} />
          </View>
        ))
      ) : error ? (
        <View style={{ padding: space.m }}>
          <ErrorBlock message="We couldn't load this day's plan." onRetry={onRetry} />
        </View>
      ) : agenda.length === 0 ? (
        <View style={{ padding: space.m }}>
          <EmptyBlock message="Nothing planned for this day yet." action={free} />
        </View>
      ) : (
        <>
          {agenda.map((a, i) => {
            const state = states[i] ?? 'untimed';
            const done = state === 'done';
            const type = a.booking ? BOOKING_TYPES[a.booking.type] : null;
            return (
              <View
                key={`${a.kind}-${a.booking?.id ?? a.activity?.id ?? i}`}
                accessible
                accessibilityLabel={`${STATE_SR[state]}${a.time ?? 'Any time'}, ${type ? type.label : 'Plan'}: ${a.title}`}
                style={[styles.row, i > 0 && styles.hairline, state === 'now' && styles.nowRow]}
              >
                <Text
                  variant="timetable"
                  color={
                    done ? colors.inkMuted : state === 'next' ? colors.accentStrong : colors.ink
                  }
                  style={[styles.time, done && styles.struck]}
                >
                  {a.time ?? '—'}
                </Text>
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={styles.chips}>
                    <View
                      style={[
                        styles.chip,
                        type ? styles.chipBooked : styles.chipPlan,
                        done && { opacity: 0.6 },
                      ]}
                    >
                      <Text
                        variant="label"
                        color={colors.accentStrong}
                        style={{ letterSpacing: 0.4 }}
                      >
                        {type ? type.code : 'PLAN'}
                      </Text>
                    </View>
                    {(state === 'now' || state === 'next') && (
                      <View
                        style={[styles.pill, state === 'now' ? styles.pillNow : styles.pillNext]}
                      >
                        <Text
                          variant="label"
                          color={state === 'now' ? colors.sign : colors.accentStrong}
                          style={{ letterSpacing: 0 }}
                        >
                          {state === 'now' ? 'Now' : 'Next'}
                        </Text>
                      </View>
                    )}
                  </View>
                  <Text
                    variant="strong"
                    color={done ? colors.inkMuted : colors.ink}
                    style={done && styles.struck}
                  >
                    {a.title}
                  </Text>
                  {a.subtitle ? (
                    <Text variant="meta" color={colors.inkMuted}>
                      {a.subtitle}
                    </Text>
                  ) : null}
                </View>
              </View>
            );
          })}
          {dayDone && (
            <View
              style={[
                styles.row,
                styles.hairline,
                { flexDirection: 'column', alignItems: 'flex-start' },
              ]}
            >
              <Text variant="strong">The rest of the day is free.</Text>
              {free && (
                <Pressable
                  accessibilityRole="link"
                  onPress={free.onPress}
                  style={{ minHeight: TOUCH, justifyContent: 'center' }}
                >
                  <Text variant="ui" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
                    {free.label}
                  </Text>
                </Pressable>
              )}
            </View>
          )}
        </>
      )}
    </View>
  );
}

function BalancePanel({
  balance,
  currency,
  summary,
  onPress,
}: {
  balance: number;
  currency: string;
  summary: string;
  onPress: () => void;
}) {
  const owe = balance < 0;
  const figure = formatMoney(balance, currency, true);
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`Your balance, ${figure}`}
      accessibilityHint={summary}
      onPress={onPress}
      style={[styles.balance, { backgroundColor: owe ? colors.negativeInk : colors.money }]}
    >
      <Text variant="ui" color={colors.surface} style={{ fontFamily: font.bold }}>
        Your balance
      </Text>
      <Text variant="count" color={colors.surface}>
        {figure}
      </Text>
      <Text variant="ui" color={colors.surface}>
        {owe ? 'You owe the group' : balance > 0 ? 'The group owes you' : "You're settled up"} ·{' '}
        {summary}
      </Text>
    </Pressable>
  );
}

function WaitingPanel({ tripId }: { tripId: string }) {
  const { trip } = useTrip();
  const ideas = trip.proposalCounts.proposed;
  const { total, needsDetails } = trip.bookingStats;
  return (
    <View style={[styles.panel, { paddingHorizontal: space.m }]}>
      <Text variant="title" accessibilityRole="header" style={{ paddingVertical: space.m - 4 }}>
        Waiting on the group
      </Text>
      <WaitingRow
        mark={colors.vote}
        label="Open ideas"
        note={ideas ? 'Vote to put them on the plan' : 'Nothing to vote on'}
        count={ideas}
        countColor={colors.vote}
        onPress={() => router.navigate(`/trips/${tripId}/proposals`)}
      />
      {total > 0 && (
        <WaitingRow
          mark={needsDetails ? colors.negative : colors.accent}
          label="Bookings"
          note={needsDetails ? 'Missing details' : 'All confirmed'}
          count={needsDetails || total}
          countColor={needsDetails ? colors.negativeInk : colors.accentStrong}
          onPress={() => router.navigate(`/trips/${tripId}/bookings`)}
        />
      )}
    </View>
  );
}

function WaitingRow({
  mark,
  label,
  note,
  count,
  countColor,
  onPress,
}: {
  mark: string;
  label: string;
  note: string;
  count: number;
  countColor: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${label}, ${count}, ${note}`}
      onPress={onPress}
      style={[styles.waiting, styles.hairline]}
    >
      <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: mark }} />
      <View style={{ flex: 1 }}>
        <Text variant="strong" style={{ fontFamily: font.extrabold }}>
          {label}
        </Text>
        <Text variant="meta" color={colors.inkMuted}>
          {note}
        </Text>
      </View>
      <Text variant="timetable" color={countColor} style={{ fontFamily: font.extrabold }}>
        {count}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.m, paddingTop: space.l, paddingBottom: space.xl, gap: space.l },
  strip: { backgroundColor: colors.signalTint, borderRadius: radius.card, padding: space.m - 4 },
  board: { backgroundColor: colors.sign, borderRadius: radius.card, overflow: 'hidden' },
  boardHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: space.s,
    paddingHorizontal: space.m + 4,
    paddingVertical: space.m - 4,
    borderBottomWidth: 1,
    borderBottomColor: colors.signRaised,
  },
  pad: { paddingHorizontal: space.m + 4, paddingVertical: space.m + 4, gap: space.s },
  boardRow: { flexDirection: 'row', alignItems: 'center', gap: space.m + 4 },
  codeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  code: {
    backgroundColor: colors.surface,
    borderRadius: radius.chip,
    minHeight: TOUCH,
    justifyContent: 'center',
    paddingHorizontal: space.m - 4,
  },
  codeText: {
    fontFamily: 'monospace',
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 1.8,
    color: colors.sign,
  },
  boardFoot: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: space.s,
    paddingHorizontal: space.s,
    borderTopWidth: 1,
    borderTopColor: colors.signRaised,
  },
  panel: { backgroundColor: colors.surface, borderRadius: radius.card, paddingVertical: 4 },
  panelHead: { paddingHorizontal: space.m, paddingVertical: space.m - 4 },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.m,
    paddingHorizontal: space.m,
    paddingVertical: space.m - 4,
  },
  hairline: { borderTopWidth: 1, borderTopColor: colors.border },
  nowRow: { backgroundColor: colors.signalTint },
  time: { width: 64 },
  struck: { textDecorationLine: 'line-through' },
  chips: { flexDirection: 'row', gap: space.s, alignItems: 'center' },
  chip: { borderRadius: radius.chip, paddingHorizontal: 6, paddingVertical: 2 },
  chipBooked: { backgroundColor: colors.accentTint },
  chipPlan: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.accentStrong },
  pill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  pillNow: { backgroundColor: colors.signal },
  pillNext: { borderWidth: 1, borderColor: colors.accentStrong },
  balance: { borderRadius: radius.card, padding: space.m + 4, gap: space.xs },
  waiting: { flexDirection: 'row', alignItems: 'center', gap: space.m - 4, minHeight: 64 },
});
