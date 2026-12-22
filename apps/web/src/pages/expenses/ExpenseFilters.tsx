import { useEffect, useId, useRef, useState } from 'react';
import { categoryColor } from '../../components/categoryColor';
import { CategoryIcon } from '../../components/CategoryIcon';
import { CloseIcon, SearchIcon } from '../../components/Icons';
import { Select } from '../../components/Select';
import {
  categoryOptions,
  filterSummary,
  isFiltered,
  NO_FILTER,
  whoseOptions,
  type ExpenseFilter,
  type FilterableExpense,
} from '../../lib/expenseFilters';
import { categoryLook, firstFew, type TripCategory } from '../../lib/categories';
import { useMessages } from '../../lib/language';

/** How many pills show from `sm`, where they wrap (about two rows); the rest wait behind "more". */
const PILLS = 9;

/** "Payments" is a pill too, though recorded payments aren't a category. */
const pillLook = (value: string, own: readonly TripCategory[]) =>
  value === 'Settlement'
    ? ({ icon: 'PAYMENT', color: 'SLATE' } as const)
    : categoryLook(value, own);

/**
 * The expense list's toolbar (rules §2 · 05 · Filters): search, "Whose expenses" (everyone's or by
 * who paid; Group tab only) and the category pills, then — while anything is filtered — what the
 * list adds up to (on the Mine tab only how many, as its rows show shares), with **Clear filters**.
 * The live line tells screen readers how many match.
 */
export function ExpenseFilters({
  expenses,
  shown,
  filter,
  onChange,
  viewerId,
  currency,
  mine = false,
  categories: own = [],
}: {
  expenses: readonly FilterableExpense[];
  shown: readonly FilterableExpense[];
  filter: ExpenseFilter;
  onChange: (next: ExpenseFilter) => void;
  viewerId: string;
  currency: string;
  /** The Mine tab: no "Whose expenses", and the summary only counts. */
  mine?: boolean;
  /** The trip's own categories, for their icons and colours. */
  categories?: readonly TripCategory[];
}) {
  const t = useMessages().expenses;
  const searchId = useId();
  const set = (patch: Partial<ExpenseFilter>) => onChange({ ...filter, ...patch });
  const categories = categoryOptions(expenses, filter, viewerId);
  // One category alone is nothing to choose between; the chosen one always stays.
  const withAny = categories.filter((c) => c.value && c.count > 0);
  const showPills = withAny.length > 1 || filter.category !== '';
  const filtered = isFiltered(filter);
  const pills = categories.filter((c) => !c.value || c.count > 0 || c.value === filter.category);
  const [allPills, setAllPills] = useState(false);
  const { first, more } = firstFew(pills, PILLS, (c) => c.value === filter.category);

  // The pill can be out of sight on a phone, most of all when Spending stats chose it.
  const track = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = track.current;
    const pill = row?.querySelector<HTMLElement>('[aria-pressed=true]');
    if (!row || !pill) return;
    const [r, b] = [row.getBoundingClientRect(), pill.getBoundingClientRect()];
    row.scrollBy?.({ left: b.left + b.width / 2 - (r.left + r.width / 2) });
  }, [filter.category]);

  return (
    <div className="flex flex-col gap-3 px-5 pb-3">
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-0 flex-[1_1_220px]">
          <label htmlFor={searchId} className="sr-only">
            {t.searchExpenses}
          </label>
          <SearchIcon
            size={16}
            className="pointer-events-none absolute top-1/2 start-3 -translate-y-1/2 text-ink-muted"
          />
          <input
            id={searchId}
            type="search"
            value={filter.query}
            onChange={(e) => set({ query: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && filter.query) {
                e.preventDefault();
                set({ query: '' });
              }
            }}
            placeholder={t.searchExpenses}
            autoComplete="off"
            className="h-11 w-full rounded-control border border-border-input bg-surface pe-11 ps-9 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {filter.query && (
            <button
              type="button"
              aria-label={t.clearSearch}
              onClick={() => set({ query: '' })}
              className="absolute top-0 end-0 flex size-11 items-center justify-center rounded-control text-ink-muted hover:text-ink"
            >
              <CloseIcon size={16} />
            </button>
          )}
        </div>
        {!mine && (
          <Select
            aria-label={t.whose}
            value={filter.whose}
            options={whoseOptions(expenses, viewerId)}
            onValueChange={(whose) => set({ whose })}
            className="flex-[1_1_180px] sm:max-w-60"
          />
        )}
      </div>

      {showPills && (
        // phones: a fade at the right edge says the pill row scrolls (as on Bookings)
        <div className="relative after:pointer-events-none after:absolute after:inset-y-0 after:-end-5 after:w-10 after:bg-linear-to-l rtl:after:bg-linear-to-r after:from-surface after:to-transparent sm:after:hidden">
          <div
            ref={track}
            role="group"
            aria-label={t.byCategory}
            className="-mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0"
          >
            {pills.map((c) => {
              const on = c.value === filter.category;
              // On phones the row scrolls, so every pill is there.
              const later = more > 0 && !allPills && !first.includes(c);
              const look = c.value ? pillLook(c.value, own) : null;
              return (
                <button
                  key={c.value || 'all'}
                  type="button"
                  aria-pressed={on}
                  onClick={() => set({ category: c.value })}
                  className={`relative flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-bold ${later ? 'sm:hidden' : ''} ${
                    on
                      ? 'border-sign bg-sign text-white'
                      : 'border-border-input bg-surface text-ink hover:bg-surface-muted'
                  }`}
                >
                  {look && (
                    <CategoryIcon
                      icon={look.icon}
                      size={16}
                      className={`-ms-1 shrink-0 ${on ? '' : categoryColor(look.color).text}`}
                    />
                  )}
                  {c.label}
                  <span aria-hidden="true" className="figures text-xs opacity-80">
                    {c.count}
                  </span>
                  <span className="sr-only">, {t.expensesCount(c.count)}</span>
                </button>
              );
            })}
            {more > 0 && (
              <button
                type="button"
                aria-expanded={allPills}
                onClick={() => setAllPills(!allPills)}
                className="hidden min-h-11 items-center rounded-full px-3 text-sm font-bold text-accent-strong hover:bg-surface-muted sm:flex"
              >
                {allPills ? t.stats.showFewer : t.stats.showMore(more)}
              </button>
            )}
          </div>
        </div>
      )}

      {filtered && (
        <div className="flex items-center justify-between gap-3">
          <p className="text-[13px] text-ink-secondary figures">
            {mine
              ? t.ofTotal(shown.length, expenses.length)
              : filterSummary(shown, expenses.length, currency)}
          </p>
          <button
            type="button"
            onClick={() => onChange(NO_FILTER)}
            className="-my-2 flex min-h-11 items-center rounded-control px-2 text-sm font-bold text-accent-strong hover:bg-surface-muted"
          >
            {t.clearFilters}
          </button>
        </div>
      )}
      <p aria-live="polite" className="sr-only">
        {filtered && t.shownOf(shown.length, expenses.length)}
      </p>
    </div>
  );
}
