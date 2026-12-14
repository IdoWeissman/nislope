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
  return (
    <button
      type="button"
      role="switch"
      aria-checked={value}
      aria-labelledby="out-of-budget-title"
      aria-describedby="out-of-budget-hint"
      onClick={() => onChange(!value)}
      className="flex min-h-14 w-full items-center gap-3 rounded-control text-left"
    >
      <span className="flex flex-1 flex-col">
        <span id="out-of-budget-title" className="text-sm font-semibold">
          Leave out of budget
        </span>
        <span id="out-of-budget-hint" className="text-xs text-ink-muted">
          Still split and settled, but the budget and Left today ignore it.
        </span>
      </span>
      <span className="flex h-11 w-14 shrink-0 items-center justify-center">
        <span
          className={`flex h-[26px] w-11 rounded-full p-[3px] transition-colors ${value ? 'justify-end bg-accent' : 'justify-start bg-border-input'}`}
        >
          <span className="size-5 rounded-full bg-surface shadow-segment" />
        </span>
      </span>
    </button>
  );
}

/** The list's marker on an expense left out of the budget. */
export function NotInBudget() {
  return (
    <span className="shrink-0 rounded-chip bg-surface-muted px-2 py-0.5 text-xs font-bold text-ink-secondary">
      Not in budget
    </span>
  );
}
