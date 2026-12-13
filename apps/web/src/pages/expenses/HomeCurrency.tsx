import { useMutation } from '@apollo/client/react';
import { useState, type FormEvent } from 'react';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { SelectField } from '../../components/Fields';
import { currencyOptions } from '../../lib/currencies';
import { messageFromError } from '../../lib/errors';
import { SetHomeCurrencyDocument } from './queries';

const NONE = 'NONE';

/**
 * §2 · 05 · Your currency: pick the currency you think in, and Expenses also shows its amounts in
 * it. Personal (only you see it) and kept for every trip.
 */
export function HomeCurrencyDialog({
  current,
  tripCurrency,
  onClose,
  onSaved,
}: {
  current: string | null | undefined;
  tripCurrency: string;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [value, setValue] = useState(current ?? NONE);
  const [save, { loading, error }] = useMutation(SetHomeCurrencyDocument);
  const options = [
    { value: NONE, label: 'Don’t show another currency' },
    ...currencyOptions(current ?? undefined).filter((o) => o.value !== tripCurrency),
  ];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const currency = value === NONE ? null : value;
    try {
      await save({ variables: { currency } });
      onSaved(
        currency
          ? `Amounts also show in ${currency}.`
          : 'Amounts show in the trip’s currency only.',
      );
    } catch {
      /* rendered below */
    }
  };

  return (
    <Dialog open onClose={onClose} title="Your currency">
      <form onSubmit={submit} className="flex flex-col gap-5">
        <SelectField
          label="Also show amounts in"
          value={value}
          onValueChange={setValue}
          options={options}
          hint={`Each expense at the rate of the day it was spent, and totals at today’s rate. Only you see this, on every trip.`}
        />
        {error && (
          <p role="alert" className="text-sm text-negative-ink">
            {messageFromError(error)}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={loading}>
            {loading ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
