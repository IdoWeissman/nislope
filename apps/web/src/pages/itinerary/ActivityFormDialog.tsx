import { useMutation } from '@apollo/client/react';
import { useId, useRef, useState, type FormEvent } from 'react';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { SelectField, TextAreaField, TextField, TimeInputField } from '../../components/Fields';
import { PlusIcon } from '../../components/Icons';
import { PlaceSearchField, type PlaceMatch } from '../../components/PlaceSearchField';
import {
  activityInput,
  checkActivity,
  durationsWith,
  type Fitting,
  type ActivityValues,
} from '../../lib/activityForm';
import { messageFromError } from '../../lib/errors';
import { currencySymbol } from '../../lib/format';
import { useMessages } from '../../lib/language';
import { useMaps } from '../../lib/maps';
import { PART_OF_DAY, type PlanTime } from '../../lib/partOfDay';
import { useTrip } from '../../lib/trip';
import type { Column } from './Board';
import { dayOptions } from './days';
import { durationText } from './planText';
import {
  AddActivityDocument,
  UNPLANNED,
  UpdateActivityDocument,
  type ItineraryActivity,
} from './queries';

interface Props {
  columns: Column[];
  /** The day it starts on: where Add was pressed, or where the plan is. */
  dayId: string;
  /** Edit this one; without it the form adds a new one. */
  activity?: ItineraryActivity;
  /** Where each day's time list opens. */
  nearFor: (columnId: string, fitting?: Fitting) => string;
  /** Its part of the day has a problem: starts on Time, whose list opens where it would fit. */
  noRoom?: boolean;
  onClose: () => void;
  onSaved: (
    saved: { id: string; dayId: string; durationMinutes: number | null } & PlanTime,
  ) => Promise<unknown>;
}

const NOT_SET = 'none';

/** Add or edit an activity — rules §2 · 03 Activity form. One form for both, day included. */
export function ActivityFormDialog({
  columns,
  dayId,
  activity: a,
  nearFor,
  noRoom = false,
  onClose,
  onSaved,
}: Props) {
  const msgs = useMessages();
  const t = msgs.itinerary.form;
  const { currency, id: tripId } = useTrip().trip;
  const { placesEnabled } = useMaps();
  const [initial] = useState<ActivityValues>({
    title: a?.title ?? '',
    dayId: dayId === UNPLANNED ? null : dayId,
    when: a?.startTime ?? a?.partOfDay ?? '',
    durationMinutes: a?.durationMinutes ?? null,
    cost: a?.costPerPerson ?? '',
    location: a?.location ?? '',
    notes: a?.description ?? '',
    link: a?.link ?? '',
  });
  const [values, setValues] = useState(initial);
  const set = <K extends keyof ActivityValues>(key: K, value: ActivityValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));
  /** Newly picked place; undefined = the one it had, null = taken off. */
  const [place, setPlace] = useState<PlaceMatch | null | undefined>(undefined);
  const hadPlace: PlaceMatch | null = a?.place
    ? {
        __typename: 'PlaceMatch',
        googlePlaceId: '',
        name: a.location ?? a.title,
        address: '',
        kind: null,
      }
    : null;
  const shownPlace = place === undefined ? hadPlace : place;
  const [more, setMore] = useState(Boolean(initial.notes || initial.link));
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [add] = useMutation(AddActivityDocument);
  const [update] = useMutation(UpdateActivityDocument);
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);

  const problems = checkActivity(values);
  // Cost and link say so as soon as they can't be right; an empty title only once Add is pressed.
  const errors = {
    title: tried && problems.title ? t[problems.title] : null,
    cost: problems.cost ? t[problems.cost] : null,
    link: problems.link && (tried || values.link.length > 3) ? t[problems.link] : null,
  };
  const dirty = place !== undefined || JSON.stringify(values) !== JSON.stringify(initial);
  const booked = Boolean(a?.booking);
  const column = values.dayId ?? UNPLANNED;
  const stuck = noRoom && !booked && values.when === initial.when && a?.partOfDay;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setTried(true);
    setFailed(null);
    if (Object.keys(problems).length) {
      if (problems.link) setMore(true);
      requestAnimationFrame(() =>
        formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      );
      return;
    }
    const { dayId: day, startTime, partOfDay, ...rest } = activityInput(values);
    const where = {
      // A picked place brings its own address; otherwise the typed location stands.
      location: place ? place.address || place.name : values.location.trim() || null,
      ...(place !== undefined && { googlePlaceId: place?.googlePlaceId ?? null }),
    };
    setSaving(true);
    try {
      let id = a?.id;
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
              tripId,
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
      await onSaved({
        id,
        dayId: day ?? UNPLANNED,
        startTime,
        partOfDay,
        durationMinutes: values.durationMinutes,
      });
    } catch (err) {
      setFailed(messageFromError(err, a ? t.saveFailed : undefined));
      setSaving(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      dirty={dirty && !saving}
      title={a ? t.editTitle : t.addTitle}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {msgs.common.cancel}
          </Button>
          <Button type="submit" form={formId} disabled={saving}>
            {a ? (saving ? msgs.common.saving : t.save) : saving ? t.adding : t.add}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        ref={formRef}
        noValidate
        onSubmit={(e) => void submit(e)}
        className="flex flex-col gap-4"
      >
        <PlaceSearchField
          tripId={tripId}
          label={t.what}
          value={values.title}
          onChange={(v) => set('title', v)}
          place={shownPlace}
          onPick={setPlace}
          enabled={placesEnabled}
          placeholder={t.whatPlaceholder}
          error={errors.title}
          autoFocus={!noRoom || booked}
        />
        {booked ? (
          <p className="text-meta text-ink-muted">{t.bookedFixed}</p>
        ) : (
          <SelectField
            label={t.day}
            value={values.dayId ?? UNPLANNED}
            onValueChange={(v) => set('dayId', v === UNPLANNED ? null : v)}
            options={dayOptions(columns, values.dayId ?? UNPLANNED)}
          />
        )}
        <div className="grid grid-cols-2 gap-3">
          {!booked && (
            <TimeInputField
              label={t.time}
              value={values.when}
              onChange={(v) => set('when', v)}
              parts
              near={nearFor(column)}
              openAt={
                stuck
                  ? nearFor(column, {
                      from: PART_OF_DAY[stuck].from,
                      minutes: values.durationMinutes,
                    })
                  : undefined
              }
              autoFocus={noRoom}
            />
          )}
          <SelectField
            label={t.takes}
            value={String(values.durationMinutes ?? NOT_SET)}
            onValueChange={(v) => set('durationMinutes', v === NOT_SET ? null : Number(v))}
            options={[
              { value: NOT_SET, label: t.lengthNotSet },
              ...durationsWith(a?.durationMinutes).map((m) => ({
                value: String(m),
                label: durationText(m),
              })),
            ]}
          />
        </div>
        <TextField
          label={t.costPp(currencySymbol(currency))}
          inputMode="decimal"
          placeholder="0.00"
          value={values.cost}
          onChange={(e) => set('cost', e.target.value)}
          error={errors.cost}
        />
        {!shownPlace && (
          <TextField
            label={t.location}
            value={values.location}
            onChange={(e) => set('location', e.target.value)}
            placeholder={t.locationPlaceholder}
          />
        )}
        {more ? (
          <>
            <TextAreaField
              label={t.notes}
              rows={3}
              dir="auto"
              value={values.notes}
              onChange={(e) => set('notes', e.target.value)}
              placeholder={t.notesPlaceholder}
            />
            <TextField
              label={t.link}
              type="url"
              dir={values.link ? 'ltr' : undefined}
              inputMode="url"
              value={values.link}
              onChange={(e) => set('link', e.target.value)}
              placeholder={t.linkPlaceholder}
              error={errors.link}
            />
          </>
        ) : (
          <Button
            variant="ghost"
            className="self-start px-2 text-sm text-accent-strong!"
            onClick={() => {
              setMore(true);
              requestAnimationFrame(() => formRef.current?.querySelector('textarea')?.focus());
            }}
          >
            <PlusIcon size={16} />
            {t.addDetails}
          </Button>
        )}
        {failed && (
          <p role="alert" className="text-sm text-negative-ink">
            {failed}
          </p>
        )}
      </form>
    </Dialog>
  );
}
