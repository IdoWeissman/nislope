import type { ReactNode } from 'react';
import { Avatar } from '../../components/Avatar';
import { Button } from '../../components/Button';
import { PlusIcon } from '../../components/Icons';
import { EmptyState } from '../../components/States';
import { filterExpenses, NO_FILTER, type ExpenseFilter } from '../../lib/expenseFilters';
import { formatMoney, toNumber } from '../../lib/format';
import { shareInHome, type HomeRate } from '../../lib/home';
import { ExpenseFilters } from './ExpenseFilters';
import { NotInBudget } from './OutOfBudget';
import type { ExpenseRow } from './queries';

const DATE = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });

/**
 * The Mine tab's list (rules §2 · 05 · Mine tab): the viewer's personal expenses and the shared
 * ones they have a share in, newest first. A row shows what it cost the viewer — all of a personal
 * expense, their share of a shared one with the full amount in small text under it, and either in the
 * viewer's home currency too.
 */
export function MineList({
  expenses,
  filter,
  onFilter,
  viewerId,
  currency,
  home,
  avatarIndex,
  converted,
  actions,
  onAdd,
}: {
  expenses: readonly ExpenseRow[];
  filter: ExpenseFilter;
  onFilter: (next: ExpenseFilter) => void;
  viewerId: string;
  currency: string;
  /** Today's rate into the viewer's home currency, if they chose one. */
  home: HomeRate | null;
  avatarIndex: (userId: string) => number;
  /** What the full amount counts as in the trip's and the viewer's home currency. */
  converted: (e: ExpenseRow) => ReactNode;
  /** The row's edit and delete buttons, when the viewer may use them. */
  actions: (e: ExpenseRow) => ReactNode;
  onAdd: () => void;
}) {
  const shown = filterExpenses(expenses, filter, viewerId);
  const money = (decimal: string, c: string) => formatMoney(toNumber(decimal), c);

  return (
    <section
      aria-label="My expenses"
      className="min-w-0 rounded-card border border-border bg-surface py-2"
    >
      <div className="flex items-center justify-between px-5 py-3">
        <h2 className="text-card-title font-bold">My expenses</h2>
        <span className="text-[13px] text-ink-muted">{expenses.length} total</span>
      </div>
      {expenses.length === 0 ? (
        <div className="px-5 pb-4">
          <EmptyState
            title="Nothing of yours yet"
            body="Add your first personal expense: only you see it. Shared expenses you’re part of show here too."
            action={
              <Button className="mt-2" onClick={onAdd}>
                <PlusIcon />
                Add personal expense
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <ExpenseFilters
            expenses={expenses}
            shown={shown}
            filter={filter}
            onChange={onFilter}
            viewerId={viewerId}
            currency={currency}
            mine
          />
          {shown.length === 0 && (
            <div className="px-5 pb-4">
              <EmptyState
                title="No expenses match"
                body="Try another word, or clear the filters to see all of yours."
                action={
                  <Button variant="secondary" onClick={() => onFilter(NO_FILTER)}>
                    Clear filters
                  </Button>
                }
              />
            </div>
          )}
          <ul className="flex flex-col">
            {shown.map((e) => (
              <li
                key={e.id}
                className="flex items-center gap-3 border-t border-surface-muted px-4 py-3 md:px-5"
              >
                <Avatar name={e.paidBy.name} index={avatarIndex(e.paidBy.id)} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-sm font-semibold">{e.description}</span>
                  <span className="text-xs text-ink-muted">
                    {e.personal ? (
                      <span className="font-semibold text-ink-secondary">Personal</span>
                    ) : (
                      `${e.paidBy.id === viewerId ? 'You' : e.paidBy.name} paid`
                    )}{' '}
                    · {DATE.format(new Date(e.spentAt))} · {e.category}
                  </span>
                  {e.excludeFromBudget && (
                    <span className="flex">
                      <NotInBudget />
                    </span>
                  )}
                </span>
                <span className="text-right text-sm font-bold figures">
                  {e.personal ? (
                    <>
                      {money(e.amount, e.currency)}
                      {converted(e)}
                    </>
                  ) : (
                    <>
                      <span className="sr-only">Your share </span>
                      {money(e.viewerShare, e.currency)}
                      <span className="block text-xs font-normal text-ink-muted">
                        of {money(e.amount, e.currency)}
                      </span>
                      {shareInHome(e, home) && (
                        <span className="block text-xs font-normal text-ink-muted">
                          {shareInHome(e, home)}
                        </span>
                      )}
                    </>
                  )}
                </span>
                <span className="-mr-2 flex">{actions(e)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
