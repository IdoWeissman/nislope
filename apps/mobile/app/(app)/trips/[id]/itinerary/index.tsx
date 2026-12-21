import { useMutation, useQuery } from '@apollo/client/react';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { AgendaRow, AgendaSkeleton } from '../../../../../src/components/AgendaRow';
import { Button } from '../../../../../src/components/Button';
import { Segmented } from '../../../../../src/components/Segmented';
import { OptionSheet, Sheet } from '../../../../../src/components/Sheet';
import { DayStrips } from '../../../../../src/components/DayStrips';
import { EmptyBlock, ErrorBlock, Skeleton } from '../../../../../src/components/States';
import { Text } from '../../../../../src/components/Text';
import { TextField } from '../../../../../src/components/TextField';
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
import { messageFromError } from '../../../../../src/lib/errors';
import { formatDay, nowHHMM, todayIn } from '../../../../../src/lib/format';
import { mapStops } from '../../../../../src/lib/mapStops';
import { agendaStates } from '../../../../../src/lib/shared';
import { useTrip } from '../../../../../src/lib/trip';
import { useMessages } from '../../../../../src/lib/language';
import { useNow } from '../../../../../src/lib/useNow';
import { colors, font, radius, space, TOUCH } from '../../../../../src/theme/tokens';

export const ItineraryDaysDocument = graphql(`
  query ItineraryDays($id: ID!) {
    trip(id: $id) {
      id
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
    location
    startTime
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
          place {
            ...MobilePlace
          }
        }
        activity {
          id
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

const MovePlanDocument = graphql(`
  mutation MovePlan($input: MoveActivityInput!) {
    moveActivity(input: $input) {
      id
      position
    }
  }
`);

const AddPlanDocument = graphql(`
  mutation AddPlan($input: ProposeActivityInput!) {
    proposeActivity(input: $input) {
      id
    }
  }
`);

type Days = NonNullable<ItineraryDaysQuery['trip']>['days'];
type Plan = Days[number]['activities'][number];
const UNPLANNED = 'unplanned';

/** "Any time" plus the day in 15-minute steps (the web's Time field). */
const STEPS = Array.from({ length: 96 }, (_, i) => {
  const v = `${String(Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`;
  return { value: v, label: v };
});

/**
 * Itinerary on the phone (rules §2 · 03 and M1–M4): the trip ribbon picks the day, the day reads
 * as one timetable, and editors move a plan with "Move to…" instead of dragging it.
 */
export default function ItineraryScreen() {
  const { trip, canEdit } = useTrip();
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
  const dayId = picked ?? (days.find((d) => d.date.slice(0, 10) === today) ?? days[0])?.id;
  const day = days.find((d) => d.id === dayId);

  const agendaQuery = useQuery(ItineraryAgendaDocument, {
    variables: { id: trip.id, dayId: dayId ?? '' },
    skip: !dayId,
  });
  const [move] = useMutation(MovePlanDocument, { refetchQueries: 'active' });
  const [moving, setMoving] = useState<Plan | null>(null);
  const [adding, setAdding] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [view, setView] = useState<'day' | 'map'>('day');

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
            .map((e) => ({ kind: 'booking' as const, time: e.time ?? '99:99' })),
          ...d.activities.map((a) => ({ kind: 'plan' as const, time: a.startTime ?? '99:99' })),
        ].sort((a, b) => a.time.localeCompare(b.time));
        return { id: d.id, date: d.date, position: d.position, marks: entries.map((e) => e.kind) };
      }),
    [days],
  );

  const plansById = useMemo(
    () => new Map([...days.flatMap((d) => d.activities), ...unplanned].map((a) => [a.id, a])),
    [days, unplanned],
  );

  const moveTo = async (plan: Plan, target: string) => {
    const toDay = target === UNPLANNED ? null : days.find((d) => d.id === target);
    const position = toDay ? toDay.activities.length : unplanned.length;
    try {
      await move({
        variables: { input: { activityId: plan.id, dayId: toDay?.id ?? null, position } },
      });
      toast(
        toDay ? t.movedTo(t.dayLabel(toDay.position + 1, formatDay(toDay.date))) : t.movedUnplanned,
      );
    } catch (err) {
      toast(messageFromError(err, t.moveFailed), 'error');
    }
  };

  const refetchTripDates = useRefetchTripDates();
  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([refetch(), dayId ? agendaQuery.refetch() : null, refetchTripDates()]).catch(
      () => undefined,
    );
    setRefreshing(false);
  };

  const agenda = useMemo(() => agendaQuery.data?.trip?.agenda ?? [], [agendaQuery.data]);
  const dayDate = day?.date.slice(0, 10);
  const states = agendaStates(
    agenda.map((a) => a.time),
    dayDate === today
      ? nowHHMM(trip.timeZone, new Date(nowMs))
      : dayDate && dayDate < today
        ? 'past'
        : '',
  );
  const planCount = days.reduce((n, d) => n + d.activities.length, 0);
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
    ideas: unplanned,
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

  const moveButton = (plan: Plan) =>
    canEdit ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={it.moveTo(plan.title)}
        onPress={() => setMoving(plan)}
        style={({ pressed }) => [styles.moveBtn, pressed && { borderColor: colors.borderInput }]}
      >
        <Text variant="ui" style={{ fontFamily: font.bold }}>
          {t.moveTo}
        </Text>
      </Pressable>
    ) : undefined;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
      >
        <View style={{ gap: space.xs }}>
          <View style={styles.headRow}>
            <Text variant="headline" accessibilityRole="header" style={styles.heading}>
              {it.title}
            </Text>
            {canEdit && day && <Button label={t.addPlan} onPress={() => setAdding(true)} />}
          </View>
          {data?.trip && (
            <Text variant="ui" color={colors.inkMuted}>
              {t.summary(days.length, planCount, canEdit)}
            </Text>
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
            <Segmented
              label={t.showAs}
              value={view}
              onChange={setView}
              options={[
                { value: 'day', label: t.day },
                { value: 'map', label: it.map },
              ]}
            />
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
                  <Text variant="title" accessibilityRole="header" style={styles.panelHead}>
                    {dayLabel}
                  </Text>
                  <DayStrips tripId={trip.id} day={day} />
                  {agendaQuery.loading && !agendaQuery.data ? (
                    <AgendaSkeleton />
                  ) : agendaQuery.error && !agendaQuery.data ? (
                    <View style={{ padding: space.m }}>
                      <ErrorBlock
                        message={t.planFailed}
                        onRetry={() => void agendaQuery.refetch()}
                      />
                    </View>
                  ) : agenda.length === 0 ? (
                    <View style={{ padding: space.m }}>
                      <EmptyBlock
                        message={t.nothingForDay}
                        action={
                          canEdit
                            ? { label: t.addAPlan, onPress: () => setAdding(true) }
                            : undefined
                        }
                      />
                    </View>
                  ) : (
                    agenda.map((a, i) => {
                      // A booked plan reads as its booking's row, and still moves like any plan.
                      const plan = a.activity ? plansById.get(a.activity.id) : undefined;
                      return (
                        <AgendaRow
                          key={`${a.kind}-${a.booking?.id ?? a.activity?.id ?? i}`}
                          item={a}
                          state={states[i]}
                          first={i === 0}
                          action={plan ? moveButton(plan) : undefined}
                          onOpenPlace={openPlace(
                            a.booking?.place ?? a.activity?.place ?? a.activity?.booking?.place,
                            a.title,
                          )}
                        />
                      );
                    })
                  )}
                </View>

                {unplanned.length > 0 && (
                  <View style={styles.panel}>
                    <View style={styles.panelHead}>
                      <Text variant="title" accessibilityRole="header">
                        {t.unplannedCount(unplanned.length)}
                      </Text>
                      <Text variant="meta" color={colors.inkMuted}>
                        {t.unplannedBody}
                      </Text>
                    </View>
                    {unplanned.map((p, i) => (
                      <AgendaRow
                        key={p.id}
                        item={{ time: p.startTime, title: p.title, subtitle: p.location }}
                        first={i === 0}
                        action={moveButton(p)}
                        onOpenPlace={openPlace(p.place ?? p.booking?.place, p.title)}
                      />
                    ))}
                  </View>
                )}
              </>
            )}
            <OutsideTripBookings />
          </>
        )}
      </ScrollView>

      {moving && (
        <OptionSheet
          title={t.moveTitle(moving.title)}
          value={days.find((d) => d.activities.some((a) => a.id === moving.id))?.id ?? UNPLANNED}
          options={[
            ...days.map((d) => ({
              value: d.id,
              label: t.dayLabel(d.position + 1, formatDay(d.date)),
              detail: d.date.slice(0, 10) === today ? it.today : undefined,
            })),
            { value: UNPLANNED, label: it.unplanned, detail: t.keepWithoutDay },
          ]}
          onPick={(target) => void moveTo(moving, target)}
          onClose={() => setMoving(null)}
        />
      )}
      {adding && day && (
        <AddPlanSheet
          tripId={trip.id}
          day={{ id: day.id, label: t.dayLabel(day.position + 1, formatDay(day.date)) }}
          onClose={() => setAdding(false)}
        />
      )}
    </View>
  );
}

/** Add a plan straight to the chosen day (editors): what, where, and when. */
function AddPlanSheet({
  tripId,
  day,
  onClose,
}: {
  tripId: string;
  day: { id: string; label: string };
  onClose: () => void;
}) {
  const it = useMessages().itinerary;
  const t = it.app;
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [time, setTime] = useState('');
  const [picking, setPicking] = useState(false);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [add, { loading }] = useMutation(AddPlanDocument, { refetchQueries: 'active' });

  const submit = async () => {
    if (!title.trim()) {
      setTitleError(t.sayWhat);
      return;
    }
    try {
      await add({
        variables: {
          input: {
            tripId,
            title: title.trim(),
            location: location.trim() || null,
            dayId: day.id,
            startTime: time || null,
            scheduleNow: true,
          },
        },
      });
      toast(t.addedTo(day.label));
      onClose();
    } catch (err) {
      toast(messageFromError(err, t.addFailed), 'error');
    }
  };

  return (
    <>
      <Sheet
        title={t.addTo(day.label)}
        onClose={onClose}
        footer={
          <Button
            label={loading ? it.add.adding : t.addPlan}
            busy={loading}
            onPress={() => void submit()}
          />
        }
      >
        <TextField
          label={it.add.what}
          value={title}
          onChangeText={(v) => {
            setTitle(v);
            if (v.trim()) setTitleError(null);
          }}
          error={titleError}
          placeholder={t.whatPlaceholder}
          returnKeyType="next"
        />
        <TextField
          label={t.whereOptional}
          value={location}
          onChangeText={setLocation}
          placeholder={t.wherePlaceholder}
        />
        <View style={{ gap: 6 }}>
          <Text variant="strong">{t.time}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.timeA11y(time || it.anyTime)}
            onPress={() => setPicking(true)}
            style={styles.field}
          >
            <Text>{time || it.anyTime}</Text>
            <Text variant="ui" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
              {t.change}
            </Text>
          </Pressable>
        </View>
      </Sheet>
      {picking && (
        <OptionSheet
          title={t.time}
          value={time}
          options={[{ value: '', label: it.anyTime }, ...STEPS]}
          onPick={setTime}
          onClose={() => setPicking(false)}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.m, paddingTop: space.l, paddingBottom: space.xl, gap: space.l },
  headRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: space.m,
    rowGap: space.s,
  },
  // never squeezed: when the button doesn't fit beside it, the row wraps (§1.6)
  heading: { flexGrow: 1, flexShrink: 0 },
  panel: { backgroundColor: colors.surface, borderRadius: radius.card, paddingVertical: 4 },
  panelHead: { paddingHorizontal: space.m, paddingVertical: space.m - 4, gap: 2 },
  moveBtn: {
    minHeight: TOUCH,
    justifyContent: 'center',
    paddingHorizontal: space.m - 4,
    borderRadius: radius.control,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  field: {
    height: 48,
    borderWidth: 1,
    borderColor: colors.borderInput,
    borderRadius: radius.control,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
