import { useLayoutEffect, useRef } from 'react';
import { formatDay, formatMoney, toNumber } from '../../lib/format';
import type { ExpensesTrip } from './queries';

type Stats = ExpensesTrip['expenseSummary']['stats'];
interface Bar {
  key: string;
  /** What the bar is, for screen readers ("Mon, Mar 1", "Before the trip"). */
  name: string;
  /** Under the bar ("1", "Before"). */
  label: string;
  counted: number;
  leftOut: number;
  /** A trip day (the budget line only judges those). */
  tripDay: boolean;
  today?: boolean;
}

/**
 * §2 · 05 · Spending stats · By day: a bar per trip day, what counts against the budget solid and
 * what's left out stacked on it in the tint, with the budget's per-day line over the trip days.
 * Before / After the trip bars sit at the ends when there's such spending. Wider than the card, it
 * scrolls sideways and opens on today (or the last day once the trip is over). Bars aren't buttons.
 */
export function DayChart({ stats, currency }: { stats: Stats; currency: string }) {
  const scroller = useRef<HTMLDivElement>(null);
  const money = (n: number) => formatMoney(n, currency);
  const line = stats.budgetPerDay === null ? null : toNumber(stats.budgetPerDay);
  const first = stats.byDay[0]?.day ?? '';
  const last = stats.byDay[stats.byDay.length - 1]?.day ?? '';
  // Where it opens: today, the last day after the trip, the first before it.
  const focus = stats.today > last ? last : stats.today < first ? first : stats.today;

  const outside = (key: string, name: string, b: Stats['before']): Bar[] =>
    b
      ? [
          {
            key,
            name,
            label: name.split(' ')[0]!,
            counted: toNumber(b.counted),
            leftOut: toNumber(b.leftOut),
            tripDay: false,
          },
        ]
      : [];
  const bars: Bar[] = [
    ...outside('before', 'Before the trip', stats.before),
    ...stats.byDay.map((d) => ({
      key: d.day,
      name: formatDay(d.day),
      label: String(Number(d.day.slice(8, 10))),
      counted: toNumber(d.counted),
      leftOut: toNumber(d.leftOut),
      tripDay: true,
      today: d.day === stats.today,
    })),
    ...outside('after', 'After the trip', stats.after),
  ];
  const top = Math.max(1, line ?? 0, ...bars.map((b) => b.counted + b.leftOut));
  const pct = (n: number) => `${(n / top) * 100}%`;
  const anyLeftOut = bars.some((b) => b.leftOut > 0);

  useLayoutEffect(() => {
    const box = scroller.current;
    const bar = box?.querySelector<HTMLElement>(`[data-day="${focus}"]`);
    if (!box || !bar || box.scrollWidth <= box.clientWidth) return;
    box.scrollLeft = bar.offsetLeft - box.clientWidth / 2 + bar.offsetWidth / 2;
  }, [focus]);

  const reads = (b: Bar) => {
    const spent = b.counted + b.leftOut;
    if (spent === 0) return `${b.name}: nothing spent`;
    let text = `${b.name}: ${money(spent)}`;
    if (b.leftOut > 0) text += `, of which ${money(b.leftOut)} left out of the budget`;
    if (b.tripDay && line !== null && b.counted > line) text += ', over the line';
    return text;
  };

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
                  className="mx-auto flex w-full max-w-8 flex-col overflow-hidden rounded-t-chip"
                  style={{ height: pct(b.counted + b.leftOut) }}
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
              <span className="sr-only">{reads(b)}</span>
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
        {line !== null && (
          <li className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="w-4 border-t-2 border-dashed border-ink-secondary"
            />
            {`Budget line: ${money(line)} a day`}
          </li>
        )}
      </ul>
    </div>
  );
}
