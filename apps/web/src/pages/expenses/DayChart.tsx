import { useLayoutEffect, useRef } from 'react';
import { formatMoney, toNumber } from '../../lib/format';
import { barReads, dayChart, type ChartDays } from '../../lib/spendingStats';

const pct = (fraction: number) => `${fraction * 100}%`;

/**
 * §2 · 05 · Spending stats · By day: a bar per trip day, what counts against the budget solid and
 * what's left out stacked on it in the tint, with the budget's per-day line over the trip days.
 * Before / After the trip bars sit at the ends when there's such spending; one taller than the
 * trip days is capped at full height with its amount written on it. Wider than the card, it
 * scrolls sideways and opens on today (or the last day once the trip is over). Bars aren't buttons.
 */
export function DayChart({ stats, currency }: { stats: ChartDays; currency: string }) {
  const scroller = useRef<HTMLDivElement>(null);
  const { bars, focus, line, anyLeftOut } = dayChart(stats);

  useLayoutEffect(() => {
    const box = scroller.current;
    const bar = box?.querySelector<HTMLElement>(`[data-day="${focus}"]`);
    if (!box || !bar || box.scrollWidth <= box.clientWidth) return;
    box.scrollLeft = bar.offsetLeft - box.clientWidth / 2 + bar.offsetWidth / 2;
  }, [focus]);

  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-xs font-semibold text-ink-muted">By day</h3>
      <div ref={scroller} data-testid="day-chart" className="-mx-1 overflow-x-auto px-1 pb-1">
        <ul aria-label="Spending by day" className="flex min-w-full gap-1">
          {bars.map((b) => (
            <li
              key={b.key}
              data-day={b.tripDay ? b.key : undefined}
              aria-current={b.today ? 'date' : undefined}
              className={`relative flex flex-col items-center gap-1 ${b.tripDay ? 'min-w-5 flex-1' : 'w-14 flex-none'}`}
            >
              <span aria-hidden="true" className="relative flex h-32 w-full flex-col justify-end">
                {b.tripDay && line !== null && (
                  <span
                    className="absolute inset-x-0 border-t-2 border-dashed border-ink-secondary"
                    style={{ bottom: pct(line) }}
                  />
                )}
                <span
                  data-bar
                  className="relative mx-auto flex w-full max-w-8 flex-col overflow-hidden rounded-t-chip"
                  style={{ height: pct(b.height) }}
                >
                  {b.leftOut > 0 && (
                    <span
                      className="block rounded-t-chip border border-b-0 border-money bg-money-tint"
                      style={{ flexGrow: b.leftOut }}
                    />
                  )}
                  {b.counted > 0 && (
                    <span className="block bg-money" style={{ flexGrow: b.counted }} />
                  )}
                </span>
              </span>
              <span
                aria-hidden="true"
                className={`text-xs figures ${b.today ? 'font-bold text-ink underline' : 'text-ink-muted'}`}
              >
                {b.label}
              </span>
              {b.capped && (
                <span aria-hidden="true" className="text-xs font-semibold text-ink figures">
                  {formatMoney(b.counted + b.leftOut, currency)}
                </span>
              )}
              <span className="sr-only">{barReads(b, stats.budgetPerDay, currency)}</span>
            </li>
          ))}
        </ul>
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-secondary">
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2.5 rounded-chip bg-money" />
          In the budget
        </li>
        {anyLeftOut && (
          <li className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="size-2.5 rounded-chip border border-money bg-money-tint"
            />
            Left out of the budget
          </li>
        )}
        {stats.budgetPerDay !== null && (
          <li className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="w-4 border-t-2 border-dashed border-ink-secondary"
            />
            {`Budget line: ${formatMoney(toNumber(stats.budgetPerDay), currency)} a day`}
          </li>
        )}
      </ul>
    </div>
  );
}
