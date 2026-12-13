import { useMutation } from '@apollo/client/react';
import { useState, type FormEvent } from 'react';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { TextField } from '../../components/Fields';
import { PencilIcon } from '../../components/Icons';
import { messageFromError } from '../../lib/errors';
import { formatMoney, toNumber } from '../../lib/format';
import { centsToDecimal, parseCents } from '../../lib/money';
import { inHome, type HomeRate } from '../../lib/home';
import { SetTripBudgetDocument, type ExpensesTrip } from './queries';

type BudgetStatus = NonNullable<ExpensesTrip['expenseSummary']['budget']>;

/**
 * §2 · 05 · Budget: what's left of the trip's budget, a bar of what's been spent, and what can
 * still be spent each day (and today, while the trip is on). Editors set or change it; viewers only
 * see the card once there is a budget.
 */
export function BudgetCard({
  budget,
  currency,
  home,
  canEdit,
  onEdit,
}: {
  budget: BudgetStatus | null | undefined;
  currency: string;
  /** Also show what's left in the viewer's home currency (at today's rate). */
  home?: HomeRate | null;
  canEdit: boolean;
  onEdit: () => void;
}) {
  const money = (decimal: string) => formatMoney(toNumber(decimal), currency);
  if (!budget) {
    if (!canEdit) return null;
    return (
      <section
        aria-label="Budget"
        className="flex flex-col gap-3 rounded-card border border-border bg-surface p-5"
      >
        <div className="flex flex-col gap-1">
          <h2 className="text-[17px] font-bold">Budget</h2>
          <p className="text-[13px] text-ink-muted">
            Set what the group plans to spend, and see what’s left each day.
          </p>
        </div>
        <Button variant="secondary" className="self-start px-3.5 text-sm" onClick={onEdit}>
          Set a budget
        </Button>
      </section>
    );
  }

  const total = toNumber(budget.total);
  const spent = toNumber(budget.spent);
  const over = toNumber(budget.remaining) < 0;
  const leftToday = budget.leftToday === null ? null : toNumber(budget.leftToday);
  const filled = `${Math.min(100, total ? Math.round((spent / total) * 100) : 100)}%`;
  const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

  return (
    <section
      aria-label="Budget"
      className="flex flex-col gap-3.5 rounded-card border border-border bg-surface p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[17px] font-bold">Budget</h2>
        {canEdit && (
          <Button
            variant="ghost"
            className="-my-2 -mr-3 px-3 text-sm"
            aria-label="Change the budget"
            onClick={onEdit}
          >
            <PencilIcon size={16} />
            Edit
          </Button>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <p className={`text-2xl font-extrabold figures ${over ? 'text-negative-ink' : 'text-ink'}`}>
          {over
            ? `${formatMoney(Math.abs(toNumber(budget.remaining)), currency)} over budget`
            : `${money(budget.remaining)} left`}
        </p>
        <p className="text-[13px] text-ink-secondary figures">
          {money(budget.spent)} spent of {money(budget.total)}
          {inHome(budget.remaining.replace(/^-/, ''), home) &&
            ` · ${inHome(budget.remaining.replace(/^-/, ''), home)} ${over ? 'over' : 'left'}`}
        </p>
      </div>
      <div
        role="progressbar"
        aria-label="Budget spent"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={Math.min(spent, total)}
        aria-valuetext={`${money(budget.spent)} of ${money(budget.total)}`}
        className="h-2.5 overflow-hidden rounded-full bg-surface-muted"
      >
        <div
          className={`h-full rounded-full ${over ? 'bg-negative' : 'bg-money'}`}
          style={{ width: filled }}
        />
      </div>
      {budget.perDay !== null &&
        (leftToday !== null ? (
          <div
            className={`flex items-center justify-between gap-3 rounded-card p-3 ${leftToday < 0 ? 'bg-bg' : 'bg-money-tint'}`}
          >
            <span className="flex flex-col">
              <span className="text-sm font-semibold">Left today</span>
              <span className="text-[13px] text-ink-secondary figures">
                {money(budget.perDay)} a day · {days(budget.daysLeft)} left
                {budget.leftToday !== null && inHome(budget.leftToday, home)
                  ? ` · ${inHome(budget.leftToday, home, leftToday! < 0)} today`
                  : ''}
              </span>
            </span>
            <span
              className={`text-[17px] font-bold figures ${leftToday < 0 ? 'text-negative-ink' : 'text-money'}`}
            >
              {formatMoney(leftToday, currency, leftToday < 0)}
            </span>
          </div>
        ) : (
          <p className="text-sm text-ink-secondary figures">
            <span className="font-semibold text-ink">{money(budget.perDay)} a day</span> for the{' '}
            {days(budget.daysLeft)} of the trip
          </p>
        ))}
      {budget.daysLeft === 0 && <p className="text-[13px] text-ink-muted">The trip has ended.</p>}
    </section>
  );
}

/** Set, change or remove the trip's budget (one amount in the trip's currency, for everyone). */
export function BudgetDialog({
  tripId,
  currency,
  current,
  onClose,
  onSaved,
}: {
  tripId: string;
  currency: string;
  current: string | null | undefined;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [value, setValue] = useState(() => (current ? current.replace(/\.00$/, '') : ''));
  const [tried, setTried] = useState(false);
  const [save, { loading, error }] = useMutation(SetTripBudgetDocument);
  const cents = parseCents(value);
  const invalid = cents === null || cents <= 0;

  const run = async (budget: string | null, message: string) => {
    try {
      await save({ variables: { tripId, budget } });
      onSaved(message);
    } catch {
      /* rendered below */
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!invalid) void run(centsToDecimal(cents), current ? 'Budget updated.' : 'Budget set.');
  };

  return (
    <Dialog open onClose={onClose} title={current ? 'Change the budget' : 'Set a budget'}>
      <form onSubmit={submit} className="flex flex-col gap-5">
        <TextField
          label={`Budget (${currency})`}
          inputMode="decimal"
          placeholder="e.g. 2500"
          value={value}
          onChange={(e) => setValue(e.target.value.replace(',', '.'))}
          error={tried && invalid ? 'Enter an amount like 2500.' : null}
          hint={`For the whole group, in ${currency}. Expenses in other currencies count at their converted amount.`}
          autoFocus
        />
        {error && (
          <p role="alert" className="text-sm text-negative-ink">
            {messageFromError(error)}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end sm:gap-3">
          {current && (
            <Button
              variant="ghost"
              className="text-negative-ink sm:mr-auto"
              disabled={loading}
              onClick={() => void run(null, 'Budget removed.')}
            >
              Remove budget
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={loading}>
            {loading ? 'Saving…' : 'Save budget'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
