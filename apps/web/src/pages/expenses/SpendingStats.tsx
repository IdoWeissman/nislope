import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDownIcon } from '../../components/Icons';
import { categoryLabel } from '../../lib/expenseFilters';
import { formatMoney, toNumber } from '../../lib/format';
import { inHome, type HomeRate } from '../../lib/home';
import { averageCompare } from '../../lib/spendingStats';
import { loadStatsOpen, saveStatsOpen } from '../../lib/statsSection';
import { DayChart } from './DayChart';
import type { ExpensesTrip } from './queries';

type Stats = ExpensesTrip['expenseSummary']['stats'];

/**
 * §2 · 05 · Spending stats: where the tab's money went, at the top of the tab. Collapsed it names
 * the top category; open it has a bar per category that filters the list below. Open or closed is
 * remembered on this device; `startOpen` (the page's `?stats=open`) opens it without changing that,
 * and `showDays` (`?stats=day`) also scrolls the page to the day chart.
 */
export function SpendingStats({
  stats,
  currency,
  home,
  category,
  onCategory,
  startOpen = false,
  showDays = false,
}: {
  stats: Stats;
  currency: string;
  /** Also give the total in the viewer's home currency (at today's rate). */
  home?: HomeRate | null;
  /** The list's category filter ('' for all). */
  category: string;
  onCategory: (category: string) => void;
  startOpen?: boolean;
  /** Open with the day chart scrolled into view (links and PR screenshots). */
  showDays?: boolean;
}) {
  const [open, setOpen] = useState(() => startOpen || showDays || loadStatsOpen());
  const bodyId = useId();
  const days = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (showDays) days.current?.scrollIntoView?.({ block: 'center' });
  }, [showDays]);
  const top = stats.byCategory[0];
  if (!top) return null;

  const money = (decimal: string) => formatMoney(toNumber(decimal), currency);
  const largest = Math.max(1, toNumber(top.amount));
  const toggle = () => {
    saveStatsOpen(!open);
    setOpen(!open);
  };
  const totalInHome = inHome(stats.total, home);

  return (
    <section aria-label="Spending stats" className="rounded-card border border-border bg-surface">
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={toggle}
          className="flex min-h-14 w-full items-center gap-3 rounded-card px-5 py-2 text-left hover:bg-bg"
        >
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-[17px] font-bold">Spending stats</span>
            <span className="text-meta font-normal text-ink-muted">
              Most on {categoryLabel(top.category)}, {top.percent}%
            </span>
          </span>
          <ChevronDownIcon
            size={20}
            className={`shrink-0 text-ink-muted ${open ? 'rotate-180' : ''}`}
          />
        </button>
      </h2>
      {open && (
        <div id={bodyId} className="flex flex-col gap-3 px-5 pt-1 pb-4">
          <p className="text-meta text-ink-secondary figures">
            {money(stats.total)} in all{totalInHome && ` · ${totalInHome}`}
          </p>
          {stats.averagePerDay !== null && <AveragePerDay stats={stats} currency={currency} />}
          <div className="flex flex-col gap-1">
            <h3 className="text-xs font-semibold text-ink-muted">By category</h3>
            <ul className="-mx-2 flex flex-col">
              {stats.byCategory.map((c) => {
                const active = category === c.category;
                return (
                  <li key={c.category}>
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => onCategory(active ? '' : c.category)}
                      className={`grid min-h-11 w-full grid-cols-[minmax(0,7rem)_minmax(0,1fr)_auto] items-center gap-3 rounded-control px-2 text-left text-sm sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)_auto] ${active ? 'bg-money-tint' : 'hover:bg-bg'}`}
                    >
                      <span className={`truncate ${active ? 'font-bold' : 'font-semibold'}`}>
                        {categoryLabel(c.category)}
                      </span>
                      <span
                        aria-hidden="true"
                        className="h-2.5 overflow-hidden rounded-full bg-surface-muted"
                      >
                        <span
                          className="block h-full rounded-full bg-money"
                          style={{ width: `${(toNumber(c.amount) / largest) * 100}%` }}
                        />
                      </span>
                      <span className="text-right figures">
                        <span className="font-bold">{money(c.amount)}</span>{' '}
                        <span className="inline-block w-10 text-ink-muted">{c.percent}%</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="text-xs text-ink-muted">Tap a category to show only its expenses.</p>
          </div>
          <div ref={days}>
            <DayChart stats={stats} currency={currency} />
          </div>
        </div>
      )}
    </section>
  );
}

/**
 * Average per day (counted spending on trip days so far), next to the budget line's per-day amount
 * when the tab has a budget. The API leaves it null before the trip, and then it isn't shown.
 */
function AveragePerDay({ stats, currency }: { stats: Stats; currency: string }) {
  const compare = averageCompare(stats.averageVsBudget, stats.budgetPerDay, currency);
  return (
    <div
      role="group"
      aria-label="Average per day"
      className="flex flex-wrap items-baseline justify-between gap-x-3 rounded-control bg-bg px-3 py-2"
    >
      <span className="text-sm font-semibold">Average per day</span>
      <span className="text-[17px] font-bold figures">
        {formatMoney(toNumber(stats.averagePerDay), currency)}
      </span>
      {compare && (
        <p
          className={`w-full text-meta figures ${compare.over ? 'text-negative-ink' : 'text-ink-secondary'}`}
        >
          {compare.text}
        </p>
      )}
    </div>
  );
}
