import type { ReactNode } from 'react';
import { Button } from '../../components/Button';
import { ExpenseTile } from '../../components/CategoryIcon';
import type { TripCategory } from '../../lib/categories';
import { PlusIcon } from '../../components/Icons';
import { EmptyState } from '../../components/States';
import {
  categoryLabel,
  filterExpenses,
  NO_FILTER,
  type ExpenseFilter,
} from '../../lib/expenseFilters';
import { intlLocale } from '../../lib/i18n/locale';
import { formatMoney, toNumber } from '../../lib/format';
import { shareInHome, type HomeRate } from '../../lib/home';
import { ExpenseFilters } from './ExpenseFilters';
import { NotInBudget } from './OutOfBudget';
import type { ExpenseRow } from './queries';
import { useMessages } from '../../lib/language';

const shortDate = (iso: string) =>
  new Intl.DateTimeFormat(intlLocale(), { month: 'short', day: 'numeric' }).format(new Date(iso));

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
  categories = [],
  headAction,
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
  /** The trip's own categories, for their icons and colours. */
  categories?: readonly TripCategory[];
  /** Beside the list's count (Categories, for editors). */
  headAction?: ReactNode;
  /** What the full amount counts as in the trip's and the viewer's home currency. */
  converted: (e: ExpenseRow) => ReactNode;
  /** The row's edit and delete buttons, when the viewer may use them. */
  actions: (e: ExpenseRow) => ReactNode;
  onAdd: () => void;
}) {
  const all = useMessages();
  const t = all.expenses;
  const shown = filterExpenses(expenses, filter, viewerId);
  const money = (decimal: string, c: string) => formatMoney(toNumber(decimal), c);

  return (
    <section
      aria-label={t.myExpenses}
      className="min-w-0 rounded-card border border-border bg-surface py-2"
    >
      <div className="flex items-center justify-between px-5 py-3">
        <h2 className="text-card-title font-bold">{t.myExpenses}</h2>
        <span className="flex items-center gap-2">
          {headAction}
          <span className="text-[13px] text-ink-muted">{t.countTotal(expenses.length)}</span>
        </span>
      </div>
      {expenses.length === 0 ? (
        <div className="px-5 pb-4">
          <EmptyState
            title={t.nothingYet}
            body={t.nothingYetBody}
            action={
              <Button className="mt-2" onClick={onAdd}>
                <PlusIcon />
                {t.addPersonal}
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
            categories={categories}
          />
          {shown.length === 0 && (
            <div className="px-5 pb-4">
              <EmptyState
                title={t.noMatch}
                body={t.noMatchMineBody}
                action={
                  <Button variant="secondary" onClick={() => onFilter(NO_FILTER)}>
                    {t.clearFilters}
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
                <ExpenseTile expense={e} categories={categories} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-sm font-semibold wrap-anywhere">{e.description}</span>
                  <span className="text-xs wrap-anywhere text-ink-muted">
                    {e.personal ? (
                      <span className="font-semibold text-ink-secondary">{t.personal}</span>
                    ) : (
                      t.paid(
                        e.paidBy.id === viewerId ? t.you : e.paidBy.name,
                        e.paidBy.id === viewerId,
                      )
                    )}{' '}
                    · {shortDate(e.spentAt)} · {categoryLabel(e.category)}
                  </span>
                  {e.excludeFromBudget && (
                    <span className="flex">
                      <NotInBudget />
                    </span>
                  )}
                </span>
                <span className="text-end text-sm font-bold figures">
                  {e.personal ? (
                    <>
                      {money(e.amount, e.currency)}
                      {converted(e)}
                    </>
                  ) : (
                    <>
                      <span className="sr-only">{t.yourShareSr}</span>
                      {money(e.viewerShare, e.currency)}
                      <span className="block text-xs font-normal text-ink-muted">
                        {t.ofAmount(money(e.amount, e.currency))}
                      </span>
                      {shareInHome(e, home) && (
                        <span className="block text-xs font-normal text-ink-muted">
                          {shareInHome(e, home)}
                        </span>
                      )}
                    </>
                  )}
                </span>
                <span className="-me-2 flex max-[379px]:flex-col">{actions(e)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
