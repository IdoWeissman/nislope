import { Pressable, StyleSheet, View } from 'react-native';
import { dateOptions, timeOptions } from '../lib/pickers';
import {
  BOOKING_TYPE_ORDER,
  BOOKING_TYPES,
  type BookingFormState,
  type CarState,
  type LegState,
} from '../lib/shared';
import { useTrip } from '../lib/trip';
import { colors, font, radius, space, TOUCH } from '../theme/tokens';
import { CloseIcon, PlusIcon } from './Icons';
import { PickerField } from './PickerField';
import { Text } from './Text';
import { TextField } from './TextField';

const CURRENCIES = ['EUR', 'USD', 'GBP', 'ILS', 'CHF', 'JPY'].map((c) => ({ value: c, label: c }));

const emptyLeg = (): LegState => ({
  number: '',
  from: '',
  to: '',
  departDate: '',
  departTime: '',
  arriveDate: '',
  arriveTime: '',
  departTz: null,
  arriveTz: null,
  carrier: null,
});

/** "Read from file", "Check this" or "Not found" beside a field's label on an imported booking. */
function Badge({ kind }: { kind: 'read' | 'check' | 'missing' | null }) {
  if (!kind) return null;
  return (
    <Text
      variant="meta"
      color={kind === 'read' ? colors.accentStrong : colors.attentionInk}
      style={{ fontFamily: font.semibold }}
    >
      {kind === 'read' ? 'Read from file' : kind === 'check' ? 'Check this' : 'Not found'}
    </Text>
  );
}

/**
 * The booking form on the phone (rules §2 · 08 Add booking / Edit, M1–M4 · App add booking): the
 * web's fields in one column, dates and times as option sheets. The state and its mapping to the
 * API are the web's (formState.ts), so both apps save the same thing.
 */
export function BookingForm({
  value: f,
  onChange,
  showProvenance = false,
}: {
  value: BookingFormState;
  onChange: (next: BookingFormState) => void;
  /** Show "Read from file" / "Check this" / "Not found" beside fields. */
  showProvenance?: boolean;
}) {
  const { trip } = useTrip();
  const set = <K extends keyof BookingFormState>(k: K, v: BookingFormState[K]) =>
    onChange({ ...f, [k]: v });
  const badge = (...keys: string[]) =>
    !showProvenance
      ? null
      : keys.some((k) => f.toCheck.includes(k))
        ? 'check'
        : keys.some((k) => f.fromSource.includes(k))
          ? 'read'
          : null;
  const usesLegs = f.type === 'FLIGHT' || f.type === 'TRANSPORT';
  const showLegs = usesLegs && (f.legs.length > 0 || f.type === 'FLIGHT');
  const missingStart = !showLegs && !f.startDate;
  const isStay = f.type === 'STAY';
  const isCar = f.type === 'CAR_RENTAL';
  const startLabel = isStay ? 'Check-in' : isCar ? 'Pick-up' : 'Starts';
  const endLabel = isStay ? 'Check-out' : isCar ? 'Drop-off' : 'Ends';
  const setCar = (patch: Partial<CarState>) => set('car', { ...f.car, ...patch });
  const carText = (
    key: 'car' | 'fuelPolicy' | 'insurance' | 'dropOffLocation' | 'dropOffAddress',
    label: string,
    placeholder: string,
  ) => (
    <TextField
      label={label}
      aside={<Badge kind={badge(`carRental.${key}`)} />}
      value={f.car[key]}
      onChangeText={(v) => setCar({ [key]: v })}
      placeholder={placeholder}
    />
  );
  const chip = (label: string, on: boolean, onPress: () => void, role: 'radio' | 'button') => (
    <Pressable
      key={label}
      accessibilityRole={role}
      accessibilityState={role === 'radio' ? { checked: on } : { selected: on }}
      onPress={onPress}
      style={[styles.typePill, on && styles.typeOn]}
    >
      <Text
        variant="ui"
        color={on ? colors.surface : colors.ink}
        style={{ fontFamily: font.semibold }}
      >
        {label}
      </Text>
    </Pressable>
  );
  const setLeg = (i: number, patch: Partial<LegState>) =>
    set(
      'legs',
      f.legs.map((l, j) => (j === i ? { ...l, ...patch } : l)),
    );
  const dates = (current: string, empty?: string) =>
    dateOptions(trip.startDate, trip.endDate, current, empty);
  const zone =
    f.timeZone && !/^[+-]/.test(f.timeZone)
      ? f.timeZone.replace(/_/g, ' ')
      : f.timeZone
        ? `UTC${f.timeZone}`
        : trip.timeZone.replace(/_/g, ' ');

  return (
    <View style={{ gap: space.l - 4 }}>
      <View style={{ gap: space.s }}>
        <Text variant="strong" nativeID="booking-type">
          Type
        </Text>
        <View accessibilityRole="radiogroup" aria-labelledby="booking-type" style={styles.types}>
          {BOOKING_TYPE_ORDER.map((t) => {
            const on = t === f.type;
            return (
              <Pressable
                key={t}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                onPress={() =>
                  onChange({
                    ...f,
                    type: t,
                    legs: t === 'FLIGHT' && !f.legs.length ? [emptyLeg()] : f.legs,
                  })
                }
                style={[styles.typePill, on && styles.typeOn]}
              >
                <Text
                  variant="ui"
                  color={on ? colors.surface : colors.ink}
                  style={{ fontFamily: font.semibold }}
                >
                  {BOOKING_TYPES[t].label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <TextField
        label="Title"
        aside={<Badge kind={badge('title')} />}
        value={f.title}
        onChangeText={(v) => set('title', v)}
        placeholder="Fado night · Casa da Saudade"
        error={showProvenance && !f.title.trim() ? 'Give it a title to save it.' : null}
      />
      <TextField
        label={f.type === 'FLIGHT' ? 'Airline' : 'Provider'}
        aside={<Badge kind={badge('provider')} />}
        value={f.provider}
        onChangeText={(v) => set('provider', v)}
        placeholder={f.type === 'FLIGHT' ? 'TAP Air Portugal' : 'Company or venue'}
      />

      {showLegs ? (
        <View style={{ gap: space.m - 4 }}>
          <View style={styles.labelRow}>
            <Text variant="strong" accessibilityRole="header">
              {f.type === 'FLIGHT' ? 'Flights' : 'Legs'}
            </Text>
            <Badge kind={badge('segments')} />
          </View>
          {f.legs.map((l, i) => (
            <View key={i} style={styles.leg}>
              <View style={styles.labelRow}>
                <Text variant="ui" color={colors.inkSecondary} style={{ fontFamily: font.bold }}>
                  {f.type === 'FLIGHT' ? 'Flight' : 'Leg'} {i + 1}
                </Text>
                {f.legs.length > 1 && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${f.type === 'FLIGHT' ? 'flight' : 'leg'} ${i + 1}`}
                    onPress={() =>
                      set(
                        'legs',
                        f.legs.filter((_, j) => j !== i),
                      )
                    }
                    style={styles.iconBtn}
                  >
                    <CloseIcon size={16} color={colors.inkMuted} />
                  </Pressable>
                )}
              </View>
              <TextField
                label={f.type === 'FLIGHT' ? 'Flight no.' : 'Number'}
                value={l.number}
                onChangeText={(v) => setLeg(i, { number: v })}
                placeholder={f.type === 'FLIGHT' ? 'TP 1394' : 'Optional'}
                autoCapitalize="characters"
              />
              <View style={styles.pair}>
                <View style={styles.half}>
                  <TextField
                    label="From"
                    value={l.from}
                    onChangeText={(v) => setLeg(i, { from: v })}
                    placeholder={f.type === 'FLIGHT' ? 'TLV' : 'Station'}
                  />
                </View>
                <View style={styles.half}>
                  <TextField
                    label="To"
                    value={l.to}
                    onChangeText={(v) => setLeg(i, { to: v })}
                    placeholder={f.type === 'FLIGHT' ? 'LIS' : 'Station'}
                  />
                </View>
              </View>
              <View style={styles.pair}>
                <View style={styles.wide}>
                  <PickerField
                    label="Departs"
                    value={l.departDate}
                    options={dates(l.departDate)}
                    onChange={(v) => setLeg(i, { departDate: v })}
                    invalid={!l.departDate}
                    hint={!l.departDate ? 'Needed to show it on the itinerary.' : undefined}
                    sheetTitle="Departure date"
                  />
                </View>
                <View style={styles.narrow}>
                  <PickerField
                    label="Time"
                    value={l.departTime}
                    options={timeOptions(l.departTime, 'No time')}
                    onChange={(v) => setLeg(i, { departTime: v })}
                    sheetTitle="Departure time"
                  />
                </View>
              </View>
              <View style={styles.pair}>
                <View style={styles.wide}>
                  <PickerField
                    label="Arrives"
                    value={l.arriveDate}
                    options={dates(l.arriveDate, 'Not set')}
                    onChange={(v) => setLeg(i, { arriveDate: v })}
                    sheetTitle="Arrival date"
                  />
                </View>
                <View style={styles.narrow}>
                  <PickerField
                    label="Time"
                    value={l.arriveTime}
                    options={timeOptions(l.arriveTime, 'No time')}
                    onChange={(v) => setLeg(i, { arriveTime: v })}
                    sheetTitle="Arrival time"
                  />
                </View>
              </View>
            </View>
          ))}
          <Pressable
            accessibilityRole="button"
            onPress={() => set('legs', [...f.legs, emptyLeg()])}
            style={styles.addLeg}
          >
            <PlusIcon size={16} color={colors.inkSecondary} />
            <Text variant="ui" color={colors.inkSecondary} style={{ fontFamily: font.semibold }}>
              Add {f.type === 'FLIGHT' ? 'flight' : 'leg'}
            </Text>
          </Pressable>
        </View>
      ) : (
        <>
          <View style={styles.pair}>
            <View style={styles.wide}>
              <PickerField
                label={startLabel}
                aside={
                  <Badge kind={missingStart && showProvenance ? 'missing' : badge('startLocal')} />
                }
                value={f.startDate}
                options={dates(f.startDate)}
                onChange={(v) => set('startDate', v)}
                invalid={missingStart}
                hint={missingStart ? 'Needed to show it on the itinerary.' : undefined}
              />
            </View>
            <View style={styles.narrow}>
              <PickerField
                label="Time"
                value={f.startTime}
                options={timeOptions(f.startTime, 'No time')}
                onChange={(v) => set('startTime', v)}
                sheetTitle={`${startLabel} time`}
              />
            </View>
          </View>
          <View style={styles.pair}>
            <View style={styles.wide}>
              <PickerField
                label={endLabel}
                aside={<Badge kind={badge('endLocal')} />}
                value={f.endDate}
                options={dates(f.endDate, 'Not set')}
                onChange={(v) => set('endDate', v)}
              />
            </View>
            <View style={styles.narrow}>
              <PickerField
                label="Time"
                value={f.endTime}
                options={timeOptions(f.endTime, 'No time')}
                onChange={(v) => set('endTime', v)}
                sheetTitle={`${endLabel} time`}
              />
            </View>
          </View>
          {usesLegs && (
            <Pressable
              accessibilityRole="button"
              onPress={() => set('legs', [emptyLeg()])}
              style={styles.textBtn}
            >
              <Text variant="ui" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
                Add departure and arrival details
              </Text>
            </Pressable>
          )}
        </>
      )}

      <TextField
        label="Confirmation code"
        aside={<Badge kind={badge('confirmationCode')} />}
        value={f.confirmationCode}
        onChangeText={(v) => set('confirmationCode', v)}
        placeholder="Optional"
        autoCapitalize="characters"
        autoCorrect={false}
        style={{ fontFamily: 'monospace', letterSpacing: 1.5 }}
      />
      <View style={styles.pair}>
        <View style={styles.half}>
          <TextField
            label={f.type === 'DINING' ? 'Party size' : isStay ? 'Guests' : 'Travellers'}
            aside={<Badge kind={badge('travellers')} />}
            value={f.travellers}
            onChangeText={(v) => set('travellers', v.replace(/\D/g, '').slice(0, 2))}
            keyboardType="number-pad"
            placeholder="Optional"
          />
        </View>
        <View style={styles.half}>
          <TextField
            label="Price"
            aside={<Badge kind={badge('price')} />}
            value={f.price}
            onChangeText={(v) => set('price', v)}
            keyboardType="decimal-pad"
            placeholder="0.00"
          />
        </View>
      </View>
      <PickerField
        label="Currency"
        aside={<Badge kind={badge('currency')} />}
        value={f.currency}
        options={CURRENCIES}
        onChange={(v) => set('currency', v)}
      />
      {!showLegs && (
        <TextField
          label={isStay ? 'Address' : 'Location'}
          aside={<Badge kind={badge(isStay ? 'address' : 'location', 'address')} />}
          value={isStay ? f.address : f.location}
          onChangeText={(v) => set(isStay ? 'address' : 'location', v)}
          placeholder={isStay ? 'Street, city' : 'Venue, neighbourhood or address'}
        />
      )}
      {isCar && (
        <View style={styles.car}>
          <Text variant="title" accessibilityRole="header">
            Car
          </Text>
          {carText('car', 'Car', 'Renault Clio or similar')}
          <View style={{ gap: space.s }}>
            <View style={styles.labelRow}>
              <Text variant="strong" nativeID="booking-gearbox">
                Gearbox
              </Text>
              <Badge kind={badge('carRental.gearbox')} />
            </View>
            <View
              accessibilityRole="radiogroup"
              aria-labelledby="booking-gearbox"
              style={styles.types}
            >
              {(['MANUAL', 'AUTOMATIC'] as const).map((g) =>
                chip(
                  g === 'MANUAL' ? 'Manual' : 'Automatic',
                  f.car.gearbox === g,
                  () => setCar({ gearbox: f.car.gearbox === g ? '' : g }),
                  'radio',
                ),
              )}
            </View>
          </View>
          <View style={{ gap: space.s }}>
            <View style={styles.labelRow}>
              <Text variant="strong" nativeID="booking-drivers">
                Drivers
              </Text>
              <Badge kind={badge('carRental.drivers')} />
            </View>
            <View aria-labelledby="booking-drivers" style={styles.types}>
              {trip.members.map(({ user: p }) => {
                const on = f.car.driverIds.includes(p.id);
                return chip(
                  p.name,
                  on,
                  () =>
                    setCar({
                      driverIds: on
                        ? f.car.driverIds.filter((id) => id !== p.id)
                        : [...f.car.driverIds, p.id],
                    }),
                  'button',
                );
              })}
            </View>
            <Text
              variant="meta"
              color={f.car.unmatchedDrivers.length ? colors.attentionInk : colors.inkMuted}
            >
              {f.car.unmatchedDrivers.length
                ? `The file also names ${f.car.unmatchedDrivers.join(', ')}, who isn't on this trip.`
                : 'The main driver first. Only people on this trip can be drivers.'}
            </Text>
          </View>
          {carText('fuelPolicy', 'Fuel policy', 'Full to full')}
          {carText('insurance', 'Insurance', 'Collision damage waiver, excess €1,200')}
          {carText('dropOffLocation', 'Drop-off place', 'Only if it isn’t the pick-up place')}
          {carText('dropOffAddress', 'Drop-off address', 'Street, city')}
          <TextField
            label="Pick-up instructions"
            aside={<Badge kind={badge('carRental.pickUpInstructions')} />}
            value={f.car.pickUpInstructions}
            onChangeText={(v) => setCar({ pickUpInstructions: v })}
            placeholder="Where the desk is, what to bring"
            multiline
            style={styles.notes}
          />
        </View>
      )}
      <TextField
        label="Booking link"
        aside={<Badge kind={badge('bookingUrl')} />}
        value={f.bookingUrl}
        onChangeText={(v) => set('bookingUrl', v)}
        placeholder="https://… (manage or view the booking)"
        keyboardType="url"
        autoCapitalize="none"
        autoCorrect={false}
      />
      <TextField
        label="Notes"
        aside={<Badge kind={badge('notes')} />}
        value={f.notes}
        onChangeText={(v) => set('notes', v)}
        placeholder="Door codes, what to bring, who has the tickets…"
        multiline
        style={styles.notes}
      />
      <Text variant="meta" color={colors.inkMuted}>
        {showLegs && f.legs.some((l) => l.departTz || l.arriveTz)
          ? 'Times are local at each airport or station.'
          : `Times are local to ${zone}.`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  types: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  typePill: {
    minHeight: TOUCH,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.borderInput,
    backgroundColor: colors.surface,
  },
  typeOn: { backgroundColor: colors.sign, borderColor: colors.sign },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.s,
  },
  leg: {
    gap: space.m - 4,
    padding: space.m - 4,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pair: { flexDirection: 'row', gap: space.s + 4 },
  half: { flex: 1, minWidth: 0 },
  wide: { flex: 1.5, minWidth: 0 },
  narrow: { flex: 1, minWidth: 0 },
  iconBtn: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  addLeg: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.s,
    borderRadius: radius.card,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.borderInput,
  },
  textBtn: { minHeight: TOUCH, justifyContent: 'center', alignSelf: 'flex-start' },
  car: {
    gap: space.l - 4,
    paddingTop: space.m,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  notes: { height: 96, paddingTop: 12, textAlignVertical: 'top' },
});
