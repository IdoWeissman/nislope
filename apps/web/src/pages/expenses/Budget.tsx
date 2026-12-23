import { useMutation } from '@apollo/client/react';
import { useId, useState, type FormEvent } from 'react';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { TextField } from '../../components/Fields';
import { PencilIcon } from '../../components/Icons';
import { messageFromError } from '../../lib/errors';
import { formatMoney, toNumber } from '../../lib/format';
import { centsToDecimal, parseCents } from '../../lib/money';
import { inHome, type HomeRate } from '../../lib/home';
import { SetMyBudgetDocument, SetTripBudgetDocument, type ExpensesTrip } from './queries';
import { useMessages } from '../../lib/language';

type BudgetStatus = NonNullable<ExpensesTrip['expenseSummary']['budget']>;

/**
 * §2 · 05 · Budget: what's left of the trip's budget, a bar of what's been spent, and what can
 * still be spent each day (and today, while the trip is on). Editors set or change it; viewers only
 * see the card once there is a budget. `personal` is the viewer's own budget on the Mine tab
 * (§2 · 05 · Personal budget), which every member may set.
 */
export function BudgetCard({
  budget,
  currency,
  home,
  canEdit,
  onEdit,
  personal = false,
}: {
  budget: BudgetStatus | null | undefined;
  currency: string;
  /** Also show what's left in the viewer's home currency (at today's rate). */
  home?: HomeRate | null;
  canEdit: boolean;
  onEdit: () => void;
  personal?: boolean;
}) {
  const b = useMessages().expenses.budget;
  const copy = b[personal ? 'personal' : 'group'];
  const money = (decimal: string) => formatMoney(toNumber(decimal), currency);
  if (!budget) {
    if (!canEdit) return null;
    return (
      <section
        aria-label={copy.title}
        className="flex flex-col gap-3 rounded-card border border-border bg-surface p-5"
      >
        <div className="flex flex-col gap-1">
          <h2 className="text-card-title font-bold">{copy.title}</h2>
          <p className="text-[13px] text-ink-muted">{copy.empty}</p>
        </div>
        <Button variant="secondary" className="self-start px-3.5 text-sm" onClick={onEdit}>
          {copy.set}
        </Button>
      </section>
    );
  }

  const total = toNumber(budget.total);
  const spent = toNumber(budget.spent);
  const over = toNumber(budget.remaining) < 0;
  const leftToday = budget.leftToday === null ? null : toNumber(budget.leftToday);
  const filled = `${Math.min(100, total ? Math.round((spent / total) * 100) : 100)}%`;

  return (
    <section
      aria-label={copy.title}
      className="flex flex-col gap-3.5 rounded-card border border-border bg-surface p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-card-title font-bold">{copy.title}</h2>
        {canEdit && (
          <Button
            variant="ghost"
            className="-my-2 -me-3 px-3 text-sm"
            aria-label={copy.change}
            onClick={onEdit}
          >
            <PencilIcon size={16} />
            {b.edit}
          </Button>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <p className={`text-2xl font-extrabold figures ${over ? 'text-negative-ink' : 'text-ink'}`}>
          {over
            ? b.over(formatMoney(Math.abs(toNumber(budget.remaining)), currency))
            : b.left(money(budget.remaining))}
        </p>
        <p className="text-[13px] text-ink-secondary figures">
          {b.spentOf(money(budget.spent), money(budget.total))}
          {inHome(budget.remaining.replace(/^-/, ''), home) &&
            ` · ${(over ? b.homeOver : b.homeLeft)(inHome(budget.remaining.replace(/^-/, ''), home)!)}`}
        </p>
      </div>
      <div
        role="progressbar"
        aria-label={b.spentLabel}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={Math.min(spent, total)}
        aria-valuetext={b.ofTotal(money(budget.spent), money(budget.total))}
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
              <span className="text-sm font-semibold">{b.leftToday}</span>
              <span className="text-[13px] text-ink-secondary figures">
                {b.perDayFor(money(budget.perDay), budget.daysLeft)}
                {budget.leftToday !== null && inHome(budget.leftToday, home)
                  ? ` · ${b.homeToday(inHome(budget.leftToday, home, leftToday! < 0)!)}`
                  : ''}
              </span>
            </span>
            <span
              className={`text-card-title font-bold figures ${leftToday < 0 ? 'text-negative-ink' : 'text-money'}`}
            >
              {formatMoney(leftToday, currency, leftToday < 0)}
            </span>
          </div>
        ) : (
          <p className="text-sm text-ink-secondary figures">
            <span className="font-semibold text-ink">{b.perDay(money(budget.perDay))}</span>{' '}
            {b.forTheTrip(budget.daysLeft)}
          </p>
        ))}
      {budget.daysLeft === 0 && <p className="text-[13px] text-ink-muted">{b.ended}</p>}
    </section>
  );
}

/**
 * Set, change or remove the trip's budget (one amount in the trip's currency, for everyone), or with
 * `personal` the viewer's own budget for the trip.
 */
export function BudgetDialog({
  tripId,
  currency,
  current,
  onClose,
  onSaved,
  personal = false,
}: {
  tripId: string;
  currency: string;
  current: string | null | undefined;
  onClose: () => void;
  onSaved: (message: string) => void;
  personal?: boolean;
}) {
  const all = useMessages();
  const b = all.expenses.budget;
  const copy = b[personal ? 'personal' : 'group'];
  const [saved] = useState(() => (current ? current.replace(/\.00$/, '') : ''));
  const [value, setValue] = useState(saved);
  const formId = useId();
  const [tried, setTried] = useState(false);
  const group = useMutation(SetTripBudgetDocument);
  const mine = useMutation(SetMyBudgetDocument);
  const [save, { loading, error }] = personal ? mine : group;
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
    if (!invalid) void run(centsToDecimal(cents), current ? copy.savedUpdated : copy.savedSet);
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={current ? copy.change : copy.set}
      dirty={value !== saved && !loading}
      footer={
        <>
          {current && (
            <Button
              variant="ghost"
              className="me-auto text-negative-ink max-sm:w-full"
              disabled={loading}
              onClick={() => void run(null, copy.savedRemoved)}
            >
              {copy.remove}
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            {all.common.cancel}
          </Button>
          <Button type="submit" form={formId} disabled={loading}>
            {loading ? all.common.saving : b.save}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} className="flex flex-col gap-5">
        <TextField
          label={b.amountLabel(currency)}
          inputMode="decimal"
          placeholder={b.placeholder}
          value={value}
          onChange={(e) => setValue(e.target.value.replace(',', '.'))}
          error={tried && invalid ? b.invalid : null}
          hint={copy.hint(currency)}
          autoFocus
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
