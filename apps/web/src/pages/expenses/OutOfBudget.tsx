import { Switch } from '../../components/Switch';
import { useMessages } from '../../lib/language';

/**
 * Leave out of budget (rules §2 · 05): a shared expense that's still split and settled, but that
 * the group budget and its "Left today" ignore.
 */

/** The form's switch row: the whole row is one 44px-tall `switch`. */
export function OutOfBudgetSwitch({
  value,
  onChange,
}: {
  value: boolean;
  onChange: (next: boolean) => void;
}) {
  const t = useMessages().expenses;
  return (
    <Switch
      checked={value}
      onChange={onChange}
      aria-labelledby="out-of-budget-title"
      aria-describedby="out-of-budget-hint"
      className="min-h-14 w-full gap-3 rounded-control text-start"
    >
      <span className="flex flex-1 flex-col">
        <span id="out-of-budget-title" className="text-sm font-semibold">
          {t.leaveOut}
        </span>
        <span id="out-of-budget-hint" className="text-xs text-ink-muted">
          {t.leaveOutHint}
        </span>
      </span>
    </Switch>
  );
}

/** The list's marker on an expense left out of the budget. */
export function NotInBudget() {
  const t = useMessages().expenses;
  return (
    <span className="shrink-0 rounded-chip bg-surface-muted px-2 py-0.5 text-xs font-bold text-ink-secondary">
      {t.notInBudget}
    </span>
  );
}
