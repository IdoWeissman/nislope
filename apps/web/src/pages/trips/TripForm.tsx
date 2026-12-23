import type { ReactNode } from 'react';
import { DateInputField, SelectField, TextField } from '../../components/Fields';
import { PlaceField } from '../../components/PlaceField';
import { currencyOptions } from '../../lib/currencies';
import { messageFromError } from '../../lib/errors';
import { useMessages } from '../../lib/language';
import { intlLocale } from '../../lib/i18n/locale';
import type { useTripForm } from './useTripForm';

/** "Japan Time" for Asia/Tokyo — the zone people know, not its database id. */
const zoneName = (timeZone: string) => {
  try {
    const part = new Intl.DateTimeFormat(intlLocale(), { timeZone, timeZoneName: 'longGeneric' })
      .formatToParts(new Date())
      .find((p) => p.type === 'timeZoneName');
    return part?.value ?? timeZone;
  } catch {
    return timeZone;
  }
};

/** The trip fields. The submit button is a `type="submit"` child, or names the form's `id`. */
export function TripForm({
  form,
  id,
  children,
}: {
  form: ReturnType<typeof useTripForm>;
  id?: string;
  children?: ReactNode;
}) {
  const tr = useMessages().trips;
  const currencies = currencyOptions(); // names in the current language
  return (
    <form id={id} onSubmit={form.submit} className="flex flex-col gap-4">
      <TextField
        label={tr.name}
        required
        value={form.name}
        onChange={(e) => form.setName(e.target.value)}
        placeholder={tr.namePlaceholder}
        autoFocus
      />
      <PlaceField
        label={tr.destination}
        required
        value={form.destination}
        onChange={form.typeDestination}
        onPick={form.pickPlace}
        placeholder={tr.destinationPlaceholder}
        hint={form.place ? tr.timesUse(zoneName(form.place.timeZone)) : undefined}
      />
      <div className="grid grid-cols-2 gap-3">
        <DateInputField label={tr.startDate} value={form.startDate} onChange={form.setStartDate} />
        <DateInputField
          label={tr.endDate}
          min={form.startDate || undefined}
          value={form.endDate}
          onChange={form.setEndDate}
          error={form.datesInvalid ? tr.endBeforeStart : null}
        />
      </div>
      <SelectField
        label={tr.currency}
        value={form.currency}
        onValueChange={form.pickCurrency}
        options={currencies}
        hint={form.currencyNote ?? undefined}
      />
      {form.error && (
        <p role="alert" className="text-sm text-negative-ink">
          {messageFromError(form.error)}
        </p>
      )}
      {children}
    </form>
  );
}
