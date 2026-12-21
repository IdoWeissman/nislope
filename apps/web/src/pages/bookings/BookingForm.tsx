import { useId, type ReactNode } from 'react';
import { DateField } from '../../components/DateField';
import { CloseIcon, PlusIcon } from '../../components/Icons';
import { Select } from '../../components/Select';
import { TimeField } from '../../components/TimeField';
import { BOOKING_TYPE_ORDER, BOOKING_TYPES } from '../../lib/bookings';
import { useMessages } from '../../lib/language';
import type { BookingFormState, CarState, LegState, TripPerson } from './formState';

const inputCls =
  'h-11 w-full rounded-control border border-border-input bg-surface px-3 text-sm text-ink placeholder:text-ink-muted aria-[invalid=true]:border-negative aria-[invalid=true]:bg-tint-orange';

function Field({
  label,
  badge,
  error,
  hint,
  wide,
  children,
}: {
  label: string;
  badge?: 'read' | 'check' | 'missing' | null;
  error?: boolean;
  hint?: string;
  wide?: boolean;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  const t = useMessages().bookings.form;
  return (
    <div className={`flex flex-col gap-1.5 ${wide ? 'col-span-2' : ''}`}>
      <span className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm font-semibold">
          {label}
        </label>
        {badge === 'read' && (
          <span className="text-xs font-semibold text-accent-strong">{t.readFromFile}</span>
        )}
        {badge === 'check' && (
          <span className="text-xs font-semibold text-attention-ink">{t.checkThis}</span>
        )}
        {badge === 'missing' && (
          <span className="text-xs font-semibold text-attention-ink">{t.notFound}</span>
        )}
      </span>
      {children(id)}
      {hint && (
        <span className={`text-[13px] ${error ? 'text-attention-ink' : 'text-ink-muted'}`}>
          {hint}
        </span>
      )}
    </div>
  );
}

function ProvenanceTag({ value }: { value: 'read' | 'check' | null }) {
  const t = useMessages().bookings.form;
  if (value === 'read')
    return <span className="text-xs font-semibold text-accent-strong">{t.readFromFile}</span>;
  if (value === 'check')
    return <span className="text-xs font-semibold text-attention-ink">{t.checkThis}</span>;
  return null;
}

const CURRENCIES = ['EUR', 'USD', 'GBP', 'ILS', 'CHF', 'JPY'].map((c) => ({ value: c, label: c }));

interface Props {
  value: BookingFormState;
  onChange: (next: BookingFormState) => void;
  /** Show "Read from file" / "Not found" badges. */
  showProvenance?: boolean;
  tripTimeZone: string;
  /** Trip members, the people who can be drivers. */
  people?: TripPerson[];
}

const chipCls = (on: boolean) =>
  `min-h-11 rounded-full border px-3.5 text-[13px] font-semibold ${on ? 'border-sign bg-sign text-white' : 'border-border-input bg-surface text-ink hover:bg-surface-muted'}`;

export function BookingForm({
  value: f,
  onChange,
  showProvenance = false,
  tripTimeZone,
  people = [],
}: Props) {
  const m = useMessages().bookings.form;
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
  const startLabel = isStay ? m.checkIn : isCar ? m.pickUp : m.starts;
  const endLabel = isStay ? m.checkOut : isCar ? m.dropOff : m.ends;
  const uid = useId();
  const setCar = (patch: Partial<CarState>) => set('car', { ...f.car, ...patch });
  const carText = (
    key: 'car' | 'fuelPolicy' | 'insurance' | 'dropOffLocation' | 'dropOffAddress',
    label: string,
    placeholder: string,
    hint?: string,
  ) => (
    <Field label={label} wide badge={badge(`carRental.${key}`)} hint={hint}>
      {(id) => (
        <input
          id={id}
          className={inputCls}
          value={f.car[key]}
          onChange={(e) => setCar({ [key]: e.target.value })}
          placeholder={placeholder}
        />
      )}
    </Field>
  );
  const setLeg = (i: number, patch: Partial<LegState>) =>
    set(
      'legs',
      f.legs.map((l, j) => (j === i ? { ...l, ...patch } : l)),
    );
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

  return (
    <div className="flex flex-col gap-5">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-semibold">{m.type}</legend>
        <div role="radiogroup" aria-label={m.bookingType} className="flex flex-wrap gap-1.5">
          {BOOKING_TYPE_ORDER.map((t) => {
            const on = t === f.type;
            return (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() =>
                  onChange({
                    ...f,
                    type: t,
                    legs:
                      (t === 'FLIGHT' || t === 'TRANSPORT') && !f.legs.length && t === 'FLIGHT'
                        ? [emptyLeg()]
                        : f.legs,
                  })
                }
                className={`min-h-10 rounded-full border px-3.5 text-[13px] font-semibold ${on ? 'border-sign bg-sign text-white' : 'border-border-input bg-surface text-ink hover:bg-surface-muted'}`}
              >
                {BOOKING_TYPES[t].label}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="grid grid-cols-2 gap-x-3 gap-y-4">
        <Field label={m.title} wide badge={badge('title')}>
          {(id) => (
            <input
              id={id}
              className={inputCls}
              value={f.title}
              onChange={(e) => set('title', e.target.value)}
              placeholder={m.titlePlaceholder}
            />
          )}
        </Field>
        <Field label={f.type === 'FLIGHT' ? m.airline : m.provider} wide badge={badge('provider')}>
          {(id) => (
            <input
              id={id}
              className={inputCls}
              value={f.provider}
              onChange={(e) => set('provider', e.target.value)}
              placeholder={f.type === 'FLIGHT' ? m.airlinePlaceholder : m.providerPlaceholder}
            />
          )}
        </Field>

        {showLegs ? (
          <div className="col-span-2 flex flex-col gap-3">
            <span className="flex items-center justify-between text-sm font-semibold">
              {f.type === 'FLIGHT' ? m.flights : m.legs}
              {badge('segments') === 'check' ? (
                <span className="text-xs font-semibold text-attention-ink">{m.checkThis}</span>
              ) : (
                badge('segments') && (
                  <span className="text-xs font-semibold text-accent-strong">{m.readFromFile}</span>
                )
              )}
            </span>
            {f.legs.map((l, i) => (
              <div
                key={i}
                className="grid grid-cols-2 gap-3 rounded-card border border-border p-3 sm:grid-cols-4"
              >
                <label className="col-span-2 flex flex-col gap-1.5 text-[13px] font-semibold sm:col-span-1">
                  {f.type === 'FLIGHT' ? m.flightNo : m.number}
                  <input
                    className={inputCls}
                    value={l.number}
                    onChange={(e) => setLeg(i, { number: e.target.value })}
                    placeholder={f.type === 'FLIGHT' ? 'TP 1394' : m.optional}
                  />
                </label>
                <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
                  {m.from}
                  <input
                    className={inputCls}
                    value={l.from}
                    onChange={(e) => setLeg(i, { from: e.target.value })}
                    placeholder={f.type === 'FLIGHT' ? 'TLV' : m.station}
                  />
                </label>
                <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
                  {m.to}
                  <input
                    className={inputCls}
                    value={l.to}
                    onChange={(e) => setLeg(i, { to: e.target.value })}
                    placeholder={f.type === 'FLIGHT' ? 'LIS' : m.station}
                  />
                </label>
                <div className="col-span-2 flex items-end justify-end sm:col-span-1">
                  {f.legs.length > 1 && (
                    <button
                      type="button"
                      aria-label={m.removeLeg(i + 1)}
                      onClick={() =>
                        set(
                          'legs',
                          f.legs.filter((_, j) => j !== i),
                        )
                      }
                      className="flex size-11 items-center justify-center rounded-control text-ink-muted hover:bg-surface-muted"
                    >
                      <CloseIcon size={16} />
                    </button>
                  )}
                </div>
                <div className="col-span-2 flex flex-col gap-1.5 text-[13px] font-semibold">
                  {m.departs}
                  <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-2">
                    <DateField
                      value={l.departDate}
                      onChange={(v) => setLeg(i, { departDate: v })}
                      aria-invalid={!l.departDate}
                    />
                    <TimeField
                      value={l.departTime}
                      onChange={(v) => setLeg(i, { departTime: v })}
                    />
                  </div>
                </div>
                <div className="col-span-2 flex flex-col gap-1.5 text-[13px] font-semibold">
                  {m.arrives}
                  <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-2">
                    <DateField
                      value={l.arriveDate}
                      min={l.departDate || undefined}
                      onChange={(v) => setLeg(i, { arriveDate: v })}
                    />
                    <TimeField
                      value={l.arriveTime}
                      onChange={(v) => setLeg(i, { arriveTime: v })}
                    />
                  </div>
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={() => set('legs', [...f.legs, emptyLeg()])}
              className="flex min-h-11 items-center justify-center gap-2 rounded-card border-[1.5px] border-dashed border-border-input text-sm font-semibold text-ink-secondary hover:bg-surface-muted"
            >
              <PlusIcon size={16} />
              {f.type === 'FLIGHT' ? m.addFlight : m.addLeg}
            </button>
          </div>
        ) : (
          <>
            <Field
              label={m.date(startLabel)}
              badge={missingStart && showProvenance ? 'missing' : badge('startLocal')}
              error={missingStart}
              hint={missingStart ? m.neededForItinerary : undefined}
            >
              {(id) => (
                <DateField
                  id={id}
                  value={f.startDate}
                  onChange={(v) => set('startDate', v)}
                  aria-invalid={missingStart}
                />
              )}
            </Field>
            <Field label={m.time(startLabel)}>
              {(id) => (
                <TimeField id={id} value={f.startTime} onChange={(v) => set('startTime', v)} />
              )}
            </Field>
            <Field label={m.date(endLabel)} badge={badge('endLocal')}>
              {(id) => (
                <DateField
                  id={id}
                  value={f.endDate}
                  min={f.startDate || undefined}
                  onChange={(v) => set('endDate', v)}
                />
              )}
            </Field>
            <Field label={m.time(endLabel)}>
              {(id) => <TimeField id={id} value={f.endTime} onChange={(v) => set('endTime', v)} />}
            </Field>
            {usesLegs && (
              <button
                type="button"
                onClick={() => set('legs', [emptyLeg()])}
                className="col-span-2 justify-self-start text-sm font-semibold text-accent"
              >
                {m.addLegDetails}
              </button>
            )}
          </>
        )}

        <Field label={m.confirmationCode} badge={badge('confirmationCode')}>
          {(id) => (
            <input
              id={id}
              className={`${inputCls} font-mono tracking-wider uppercase`}
              value={f.confirmationCode}
              onChange={(e) => set('confirmationCode', e.target.value)}
              placeholder={m.optional}
            />
          )}
        </Field>
        <Field
          label={f.type === 'DINING' ? m.partySize : f.type === 'STAY' ? m.guests : m.travellers}
          badge={badge('travellers')}
        >
          {(id) => (
            <input
              id={id}
              className={inputCls}
              inputMode="numeric"
              value={f.travellers}
              onChange={(e) => set('travellers', e.target.value.replace(/\D/g, '').slice(0, 2))}
              placeholder={m.optional}
            />
          )}
        </Field>
        <Field label={m.price} badge={badge('price')}>
          {(id) => (
            <input
              id={id}
              className={`${inputCls} figures`}
              inputMode="decimal"
              value={f.price}
              onChange={(e) => set('price', e.target.value)}
              placeholder="0.00"
            />
          )}
        </Field>
        <Field label={m.currency} badge={badge('currency')}>
          {(id) => (
            <Select
              id={id}
              value={f.currency}
              onValueChange={(v) => set('currency', v)}
              options={CURRENCIES}
            />
          )}
        </Field>
        {!showLegs && (
          <Field
            label={isStay ? m.address : m.location}
            wide
            badge={badge(isStay ? 'address' : 'location', 'address')}
          >
            {(id) =>
              isStay ? (
                <input
                  id={id}
                  className={inputCls}
                  value={f.address}
                  onChange={(e) => set('address', e.target.value)}
                  placeholder={m.addressPlaceholder}
                />
              ) : (
                <input
                  id={id}
                  className={inputCls}
                  value={f.location}
                  onChange={(e) => set('location', e.target.value)}
                  placeholder={m.locationPlaceholder}
                />
              )
            }
          </Field>
        )}
        {isCar && (
          <section
            aria-label={m.car}
            className="col-span-2 flex flex-col gap-4 border-t border-border pt-4"
          >
            <h3 className="text-[15px] font-bold">{m.car}</h3>
            <div className="grid grid-cols-2 gap-x-3 gap-y-4">
              {carText('car', m.car, m.carPlaceholder)}
              <div className="col-span-2 flex flex-col gap-1.5">
                <span className="flex items-center justify-between gap-2">
                  <span id={`${uid}-gearbox`} className="text-sm font-semibold">
                    {m.gearbox}
                  </span>
                  <ProvenanceTag value={badge('carRental.gearbox')} />
                </span>
                <div role="radiogroup" aria-labelledby={`${uid}-gearbox`} className="flex gap-1.5">
                  {(['MANUAL', 'AUTOMATIC'] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      role="radio"
                      aria-checked={f.car.gearbox === g}
                      onClick={() => setCar({ gearbox: f.car.gearbox === g ? '' : g })}
                      className={chipCls(f.car.gearbox === g)}
                    >
                      {g === 'MANUAL' ? m.manual : m.automatic}
                    </button>
                  ))}
                </div>
              </div>
              <div className="col-span-2 flex flex-col gap-1.5">
                <span className="flex items-center justify-between gap-2">
                  <span id={`${uid}-drivers`} className="text-sm font-semibold">
                    {m.drivers}
                  </span>
                  <ProvenanceTag value={badge('carRental.drivers')} />
                </span>
                <div
                  role="group"
                  aria-labelledby={`${uid}-drivers`}
                  className="flex flex-wrap gap-1.5"
                >
                  {people.map((p) => {
                    const on = f.car.driverIds.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() =>
                          setCar({
                            driverIds: on
                              ? f.car.driverIds.filter((id) => id !== p.id)
                              : [...f.car.driverIds, p.id],
                          })
                        }
                        className={chipCls(on)}
                      >
                        <bdi>{p.name}</bdi>
                      </button>
                    );
                  })}
                </div>
                <span
                  className={`text-[13px] ${f.car.unmatchedDrivers.length ? 'text-attention-ink' : 'text-ink-muted'}`}
                >
                  {f.car.unmatchedDrivers.length
                    ? m.unmatchedDrivers(f.car.unmatchedDrivers.join(', '))
                    : m.driversHint}
                </span>
              </div>
              {carText('fuelPolicy', m.fuelPolicy, m.fuelPlaceholder)}
              {carText('insurance', m.insurance, m.insurancePlaceholder)}
              {carText('dropOffLocation', m.dropOffPlace, m.dropOffPlaceHint)}
              {carText('dropOffAddress', m.dropOffAddress, m.addressPlaceholder)}
              <Field
                label={m.pickUpInstructions}
                wide
                badge={badge('carRental.pickUpInstructions')}
              >
                {(id) => (
                  <textarea
                    id={id}
                    rows={3}
                    className={`${inputCls} h-auto resize-y py-2.5`}
                    value={f.car.pickUpInstructions}
                    onChange={(e) => setCar({ pickUpInstructions: e.target.value })}
                    placeholder={m.pickUpPlaceholder}
                  />
                )}
              </Field>
            </div>
          </section>
        )}
        <Field label={m.bookingLink} wide badge={badge('bookingUrl')}>
          {(id) => (
            <input
              id={id}
              type="url"
              className={inputCls}
              value={f.bookingUrl}
              onChange={(e) => set('bookingUrl', e.target.value)}
              placeholder={m.bookingLinkPlaceholder}
            />
          )}
        </Field>
        <Field label={m.notes} wide badge={badge('notes')}>
          {(id) => (
            <textarea
              id={id}
              rows={2}
              className={`${inputCls} h-auto resize-y py-2.5`}
              value={f.notes}
              onChange={(e) => set('notes', e.target.value)}
              placeholder={m.notesPlaceholder}
            />
          )}
        </Field>
      </div>
      <p className="text-[13px] text-ink-muted">
        {showLegs && f.legs.some((l) => l.departTz || l.arriveTz)
          ? m.timesLocalEach
          : m.timesLocalTo(
              f.timeZone && !/^[+-]/.test(f.timeZone)
                ? f.timeZone.replace(/_/g, ' ')
                : f.timeZone
                  ? `UTC${f.timeZone}`
                  : tripTimeZone.replace(/_/g, ' '),
            )}
      </p>
    </div>
  );
}
