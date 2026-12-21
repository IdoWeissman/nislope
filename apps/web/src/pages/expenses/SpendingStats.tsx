import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDownIcon } from '../../components/Icons';
import { categoryLabel } from '../../lib/expenseFilters';
import { formatMoney, toNumber } from '../../lib/format';
import { averageNote, budgetPerDayLine, leftOutNote, statsSummary } from '../../lib/spendingStats';
import { loadStatsOpen, saveStatsOpen } from '../../lib/statsSection';
import { DayChart, statsLabel } from './DayChart';
import type { ExpensesTrip } from './queries';

type Stats = ExpensesTrip['expenseSummary']['stats'];

/**
 * §2 · 05 · Spending stats: where the tab's money went. Collapsed it gives the pace while the trip
 * is on (else the top category); open it has a bar per category that filters the list, Average
 * per day beside the budget per day, and the day chart. Open or closed is remembered on this device;
 * `startOpen` (the page's `?stats=open`) opens it without changing that, and `showDays`
 * (`?stats=day`) also scrolls the page to the day chart.
 */
export function SpendingStats({
  stats,
  currency,
  category,
  onCategory,
  matching = 0,
  onShowList,
  onClearFilters,
  mine = false,
  leftToday = null,
  startOpen = false,
  showDays = false,
}: {
  stats: Stats;
  currency: string;
  /** The list's category filter ('' for all). */
  category: string;
  onCategory: (category: string) => void;
  /** How many expenses the list shows for the chosen category. */
  matching?: number;
  /** Bring the list into view (after choosing a category). */
  onShowList?: () => void;
  /** Clear the list's search and other filters, keeping the category. */
  onClearFilters?: () => void;
  /** The Mine tab: the budget is the viewer’s own. */
  mine?: boolean;
  /** The tab's Left today from its budget (the Budget card's verdict), repeated here; null without one. */
  leftToday?: string | null;
  startOpen?: boolean;
  /** Open with the day chart scrolled into view (links and PR screenshots). */
  showDays?: boolean;
}) {
  const [open, setOpen] = useState(() => startOpen || showDays || loadStatsOpen());
  const bodyId = useId();
  const hintId = useId();
  // The body fades in when opened by hand, not when the page loads with it open.
  const [toggled, setToggled] = useState(false);
  const days = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLElement>(null);
  // A link that opens the section brings it into view: on a phone it sits below the side column.
  useEffect(() => {
    if (showDays) days.current?.scrollIntoView?.({ block: 'center' });
    else if (startOpen) card.current?.scrollIntoView?.({ block: 'nearest' });
  }, [showDays, startOpen]);
  const top = stats.byCategory[0];
  if (!top) return null;

  const money = (decimal: string) => formatMoney(toNumber(decimal), currency);
  const largest = Math.max(1, toNumber(top.amount));
  const toggle = () => {
    saveStatsOpen(!open);
    setOpen(!open);
    setToggled(true);
  };
  const leftOut = leftOutNote(stats.leftOut, stats.total, currency);
  const chosen = category ? categoryLabel(category) : '';

  return (
    <section
      ref={card}
      aria-label="Spending stats"
      className="scroll-mt-4 rounded-card border border-border bg-surface"
    >
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={toggle}
          className="flex min-h-14 w-full items-center gap-3 rounded-card px-5 py-2 text-left hover:bg-bg"
        >
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-card-title font-bold">Spending stats</span>
            <span className="text-meta font-normal text-ink-muted">
              {statsSummary(stats, currency, mine, leftToday)}
            </span>
          </span>
          <ChevronDownIcon
            size={20}
            className={`shrink-0 text-ink-muted motion-safe:transition-transform motion-safe:duration-(--duration-slide) motion-safe:ease-slide ${open ? 'rotate-180' : ''}`}
          />
        </button>
      </h2>
      {open && (
        <div
          id={bodyId}
          className={`grid gap-x-8 gap-y-4 px-5 pt-1 pb-4 lg:grid-cols-2 ${toggled ? 'motion-safe:transition-opacity motion-safe:duration-(--duration-slide) motion-safe:ease-slide motion-safe:starting:opacity-0' : ''}`}
        >
          <div className="flex min-w-0 flex-col gap-4">
            {stats.averagePerDay !== null && (
              <AveragePerDay stats={stats} currency={currency} mine={mine} />
            )}
            <div className="flex flex-col gap-1">
              <h3 className={statsLabel}>By category</h3>
              <ul className="-mx-2 flex flex-col">
                {stats.byCategory.map((c) => {
                  const active = category === c.category;
                  return (
                    <li key={c.category}>
                      <button
                        type="button"
                        aria-pressed={active}
                        aria-describedby={chosen ? undefined : hintId}
                        onClick={() => onCategory(active ? '' : c.category)}
                        className={`grid min-h-11 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-control px-2 py-1.5 text-left text-sm sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)_7rem] sm:py-0 ${active ? 'bg-money-tint' : 'hover:bg-bg'}`}
                      >
                        <span className={`truncate ${active ? 'font-bold' : 'font-semibold'}`}>
                          {categoryLabel(c.category)}
                        </span>
                        <span
                          aria-hidden="true"
                          className="order-last col-span-2 h-2.5 overflow-hidden rounded-full bg-surface-muted sm:order-none sm:col-span-1"
                        >
                          <span
                            className="block h-full rounded-full bg-ink-secondary"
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
              {/* The sentence alone is announced; its button sits beside it. */}
              <div className="flex flex-wrap items-center gap-x-2 text-meta">
                <p role="status" className="text-ink-secondary">
                  {chosen &&
                    (matching === 0
                      ? `Your search or filters hide every ${chosen} expense`
                      : `${matching} ${chosen} ${matching === 1 ? 'expense' : 'expenses'} in the list below`)}
                </p>
                {chosen && matching > 0 && onShowList && (
                  <button
                    type="button"
                    onClick={onShowList}
                    className="min-h-11 font-semibold text-accent underline-offset-2 hover:underline"
                  >
                    Show them
                  </button>
                )}
                {chosen && matching === 0 && onClearFilters && (
                  <button
                    type="button"
                    onClick={onClearFilters}
                    className="min-h-11 font-semibold text-accent underline-offset-2 hover:underline"
                  >
                    Clear search and filters
                  </button>
                )}
              </div>
              {!chosen && (
                <p id={hintId} className="text-xs text-ink-muted">
                  Choose a category to show only its expenses.
                </p>
              )}
            </div>
            {leftOut && <p className="text-meta text-ink-secondary">{leftOut}</p>}
          </div>
          <div ref={days} className="min-w-0">
            <DayChart stats={stats} currency={currency} mine={mine} leftToday={leftToday} />
          </div>
        </div>
      )}
    </section>
  );
}

/**
 * Average per day (counted spending on trip days so far), what it counts, the budget per day
 * under it, and the budget spending it leaves out (before the trip, booked for later days, after
 * it) so it squares with Left today. Plain figures, no verdict: Left today on the Budget card is
 * the one that says how the budget is doing. The API leaves the average null before the trip.
 */
function AveragePerDay({
  stats,
  currency,
  mine,
}: {
  stats: Stats;
  currency: string;
  mine: boolean;
}) {
  const plan = budgetPerDayLine(stats.budgetPerDay, currency, mine);
  return (
    <div role="group" aria-label="Average per day" className="flex flex-col">
      <h3 className={statsLabel}>Average per day</h3>
      <span className="text-card-title font-bold figures">
        {formatMoney(toNumber(stats.averagePerDay), currency)}
      </span>
      <p className="text-meta text-ink-muted">{averageNote(stats, currency)}</p>
      {plan && <p className="text-meta text-ink-secondary">{plan}</p>}
    </div>
  );
}
