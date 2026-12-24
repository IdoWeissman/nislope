import { useMutation } from '@apollo/client/react';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { graphql } from '../../gql';
import type { MobilePlanFragment } from '../../gql/graphql';
import { currencySymbol } from '../../lib/format';
import { messageFromError } from '../../lib/errors';
import { useMessages } from '../../lib/language';
import {
  activityInput,
  checkActivity,
  durationsWith,
  PART_OF_DAY,
  partOptions,
  timeListOpensAt,
  type Fitting,
  type PlanTime,
  type ActivityValues,
} from '../../lib/shared';
import { useTrip } from '../../lib/trip';
import { colors, font, space, TOUCH } from '../../theme/tokens';
import { Button } from '../Button';
import { PlusIcon } from '../Icons';
import { PickerField } from '../PickerField';
import { Sheet } from '../Sheet';
import { Text } from '../Text';
import { TextField } from '../TextField';
import { dayOptions, UNPLANNED, type PlanDay } from './planDays';
import { TripPlaceField, type TripPlace } from './TripPlaceField';

export const AddPlanDocument = graphql(`
  mutation AddPlan($input: ProposeActivityInput!) {
    proposeActivity(input: $input) {
      id
    }
  }
`);

export const UpdatePlanDocument = graphql(`
  mutation UpdatePlan($input: UpdateActivityInput!) {
    updateActivity(input: $input) {
      id
    }
  }
`);

/** The day in 15-minute steps, under Any time and the parts of the day (the web's Time field). */
const STEPS = Array.from({ length: 96 }, (_, i) => {
  const v = `${String(Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`;
  return { value: v, label: v };
});

/** Add or edit a plan (rules M1–M4 · App Itinerary), the same fields and checks as the web's form. */
export function PlanForm({
  days,
  today,
  dayId,
  plan,
  nearFor,
  noRoom = false,
  changeTime = false,
  onClose,
  onSaved,
}: {
  days: PlanDay[];
  today: string;
  /** The day it starts on; UNPLANNED for a plan without one. */
  dayId: string;
  /** Edit this one; without it the form adds a new one. */
  plan?: MobilePlanFragment;
  /** Where a day's time list opens. */
  nearFor: (dayId: string, fitting?: Fitting) => string;
  /** Its part of the day has a problem: the time list opens where it would fit. */
  noRoom?: boolean;
  /** Opened to change the time: that list is open from the start. */
  changeTime?: boolean;
  onClose: () => void;
  onSaved: (
    saved: { id: string; dayId: string; durationMinutes: number | null } & PlanTime,
  ) => void;
}) {
  const msgs = useMessages();
  const it = msgs.itinerary;
  const t = it.form;
  const { trip } = useTrip();
  const [initial] = useState<ActivityValues>({
    title: plan?.title ?? '',
    dayId: dayId === UNPLANNED ? null : dayId,
    when: plan?.startTime ?? plan?.partOfDay ?? '',
    durationMinutes: plan?.durationMinutes ?? null,
    cost: plan?.costPerPerson ?? '',
    location: plan?.location ?? '',
    notes: plan?.description ?? '',
    link: plan?.link ?? '',
  });
  const [values, setValues] = useState(initial);
  const set = <K extends keyof ActivityValues>(key: K, value: ActivityValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));
  /** Newly picked place; undefined = the one it had, null = taken off. */
  const [place, setPlace] = useState<TripPlace | null | undefined>(undefined);
  const shownPlace =
    place === undefined
      ? plan?.place
        ? { name: plan.location ?? plan.title, address: null }
        : null
      : place;
  const [more, setMore] = useState(Boolean(initial.notes || initial.link));
  const [tried, setTried] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [add, adding] = useMutation(AddPlanDocument, { refetchQueries: 'active' });
  const [update, updating] = useMutation(UpdatePlanDocument, { refetchQueries: 'active' });
  const saving = adding.loading || updating.loading;

  const problems = checkActivity(values);
  const booked = Boolean(plan?.booking);
  const stuck = noRoom && values.when === initial.when && plan?.partOfDay;
  const dirty = place !== undefined || JSON.stringify(values) !== JSON.stringify(initial);

  const submit = async () => {
    setTried(true);
    setFailed(null);
    if (Object.keys(problems).length) {
      if (problems.link) setMore(true);
      return;
    }
    const { dayId: day, startTime, partOfDay, ...rest } = activityInput(values);
    const where = {
      // A picked place brings its own address; otherwise the typed location stands.
      location: place ? place.address || place.name : values.location.trim() || null,
      ...(place !== undefined && { googlePlaceId: place?.googlePlaceId ?? null }),
    };
    try {
      let id = plan?.id;
      if (id)
        await update({
          variables: {
            input: {
              activityId: id,
              ...rest,
              ...where,
              ...(!booked && { dayId: day, startTime, partOfDay }),
            },
          },
        });
      else {
        const { data } = await add({
          variables: {
            input: {
              tripId: trip.id,
              ...rest,
              dayId: day,
              startTime,
              partOfDay,
              ...where,
              scheduleNow: true,
            },
          },
        });
        id = data!.proposeActivity.id;
      }
      onSaved({
        id,
        dayId: day ?? UNPLANNED,
        startTime,
        partOfDay,
        durationMinutes: values.durationMinutes,
      });
    } catch (err) {
      setFailed(messageFromError(err, t.saveFailed));
    }
  };

  return (
    <Sheet
      title={plan ? it.app.editPlan : it.app.addPlan}
      onClose={onClose}
      dirty={dirty && !saving}
      footer={
        <View style={{ gap: space.s }}>
          {failed && (
            <Text variant="ui" color={colors.negativeInk} accessibilityRole="alert">
              {failed}
            </Text>
          )}
          <Button
            label={plan ? (saving ? msgs.common.saving : t.save) : saving ? t.adding : t.add}
            busy={saving}
            onPress={() => void submit()}
          />
        </View>
      }
    >
      <TripPlaceField
        tripId={trip.id}
        label={t.what}
        value={values.title}
        onChange={(v) => set('title', v)}
        place={shownPlace}
        onPick={setPlace}
        placeholder={it.app.whatPlaceholder}
        error={tried && problems.title ? it.app.sayWhat : null}
      />
      {booked ? (
        <Text variant="meta" color={colors.inkMuted}>
          {t.bookedFixed}
        </Text>
      ) : (
        <PickerField
          label={t.day}
          value={values.dayId ?? UNPLANNED}
          options={dayOptions(days, today, values.dayId ?? UNPLANNED)}
          onChange={(v) => set('dayId', v === UNPLANNED ? null : v)}
        />
      )}
      <View style={styles.pair}>
        {!booked && (
          <View style={styles.half}>
            <PickerField
              label={t.time}
              value={values.when}
              options={[
                ...[{ value: '', label: it.anyTime }, ...partOptions()].map((o) => ({
                  ...o,
                  pinned: true,
                })),
                ...STEPS,
              ]}
              openAt={
                stuck
                  ? nearFor(values.dayId ?? UNPLANNED, {
                      from: PART_OF_DAY[stuck].from,
                      minutes: values.durationMinutes,
                    })
                  : timeListOpensAt(values.when, nearFor(values.dayId ?? UNPLANNED))
              }
              startOpen={changeTime}
              onChange={(v) => set('when', v)}
            />
          </View>
        )}
        <View style={styles.half}>
          <PickerField
            label={t.takes}
            value={String(values.durationMinutes ?? '')}
            options={[
              { value: '', label: t.lengthNotSet },
              ...durationsWith(plan?.durationMinutes).map((m) => ({
                value: String(m),
                label: it.plan.duration(Math.floor(m / 60), m % 60),
              })),
            ]}
            onChange={(v) => set('durationMinutes', v ? Number(v) : null)}
          />
        </View>
      </View>
      <TextField
        testID="plan-cost"
        label={t.costPp(currencySymbol(trip.currency))}
        value={values.cost}
        onChangeText={(v) => set('cost', v)}
        keyboardType="decimal-pad"
        placeholder="0.00"
        error={problems.cost ? t.badCost : null}
      />
      {!shownPlace && (
        <TextField
          label={t.location}
          value={values.location}
          onChangeText={(v) => set('location', v)}
          placeholder={t.locationPlaceholder}
        />
      )}
      {more ? (
        <>
          <TextField
            label={t.notes}
            value={values.notes}
            onChangeText={(v) => set('notes', v)}
            placeholder={t.notesPlaceholder}
            multiline
            style={styles.notes}
          />
          <TextField
            label={t.link}
            value={values.link}
            onChangeText={(v) => set('link', v)}
            placeholder={t.linkPlaceholder}
            keyboardType="url"
            autoCapitalize="none"
            autoCorrect={false}
            error={problems.link && (tried || values.link.length > 3) ? t.badLink : null}
          />
        </>
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={() => setMore(true)}
          style={({ pressed }) => [styles.more, pressed && { opacity: 0.7 }]}
        >
          <PlusIcon size={16} color={colors.accentStrong} />
          <Text variant="ui" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
            {t.addDetails}
          </Text>
        </Pressable>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  // wraps to one column when large text needs the width
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: space.m - 4 },
  half: { flexGrow: 1, flexBasis: 140 },
  notes: { height: 96, paddingTop: space.s + 4, textAlignVertical: 'top' },
  more: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.xs,
  },
});
