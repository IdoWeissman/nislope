import { useMutation } from '@apollo/client/react';
import { useId, useState, type FormEvent } from 'react';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { SelectField } from '../../components/Fields';
import { currencyOptions } from '../../lib/currencies';
import { messageFromError } from '../../lib/errors';
import { SetHomeCurrencyDocument } from './queries';
import { useMessages } from '../../lib/language';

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
  const all = useMessages();
  const t = all.expenses;
  const formId = useId();
  const [value, setValue] = useState(current ?? NONE);
  const [save, { loading, error }] = useMutation(SetHomeCurrencyDocument);
  const options = [
    { value: NONE, label: t.noOther },
    ...currencyOptions(current ?? undefined).filter((o) => o.value !== tripCurrency),
  ];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const currency = value === NONE ? null : value;
    try {
      await save({ variables: { currency } });
      onSaved(currency ? t.alsoShown(currency) : t.tripOnly);
    } catch {
      /* rendered below */
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={t.yourCurrency}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {all.common.cancel}
          </Button>
          <Button type="submit" form={formId} disabled={loading}>
            {loading ? all.common.saving : all.common.save}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} className="flex flex-col gap-5">
        <SelectField
          label={t.alsoShowIn}
          value={value}
          onValueChange={setValue}
          options={options}
          hint={t.homeHint}
        />
        {error && (
          <p role="alert" className="text-sm text-negative-ink">
            {messageFromError(error)}
          </p>
        )}
      </form>
    </Dialog>
  );
}
