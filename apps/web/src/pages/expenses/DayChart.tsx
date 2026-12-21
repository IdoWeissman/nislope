import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { barReads, budgetPerDayLine, dayChart, type ChartDays } from '../../lib/spendingStats';
import { formatMoney, toNumber } from '../../lib/format';

/** A small label over a part of the stats, like the other section labels in the app. */
export const statsLabel = 'text-xs font-extrabold tracking-[0.06em] text-ink-muted uppercase';

const pct = (fraction: number) => `${fraction * 100}%`;

/**
 * §2 · 05 · Spending stats · By day: a bar per trip day, what counts against the budget solid and
 * what's left out stacked on it in the tint, with the budget per day as a line over the trip
 * days (drawn over the bars, and never turned into a verdict on a day).
 * Before / After the trip bars sit at the ends when there's such spending; one taller than the
 * trip days is capped at full height with its amount written on it. The bars are one radio group
 * (one Tab stop; arrows, Home and End move): the chosen day's amount shows above the chart
 * (today's to start with), with Back to today once another day is chosen. Today carries the
 * signal mark and, with a budget, a tick at its share of what's left (the Budget card's daily
 * figure, so the bar and Left today read the same way); days still to come sit on a dotted
 * baseline and spending booked for them is outlined, not solid. Wider than the card, it scrolls
 * sideways (by keyboard too) and opens on today, or the last day once the trip is over.
 */
export function DayChart({
  stats,
  currency,
  mine = false,
  leftToday = null,
  todayShare = null,
}: {
  stats: ChartDays;
  currency: string;
  mine?: boolean;
  /** The Budget card's Left today, said beside today's amount. */
  leftToday?: string | null;
  /** The Budget card's daily share of what's left, marked on today's bar. */
  todayShare?: string | null;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const model = dayChart(stats, todayShare);
  const { bars, focus, line, anyLeftOut } = model;
  const hasToday = bars.some((b) => b.today);
  const anyBooked = bars.some((b) => b.future && b.counted + b.leftOut > 0);
  const [picked, setPicked] = useState<string | null>(null);
  const [scrolls, setScrolls] = useState(false);
  const chosen = bars.find((b) => b.key === (picked ?? focus)) ?? bars[0];
  const pick = (index: number) => {
    const bar = bars[Math.max(0, Math.min(bars.length - 1, index))];
    if (!bar) return;
    setPicked(bar.key);
    scroller.current?.querySelector<HTMLElement>(`[data-key="${bar.key}"]`)?.focus();
  };
  const onKey = (e: KeyboardEvent, index: number) => {
    const to = {
      ArrowRight: index + 1,
      ArrowDown: index + 1,
      ArrowLeft: index - 1,
      ArrowUp: index - 1,
      Home: 0,
      End: bars.length - 1,
    }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    pick(to);
  };

  useLayoutEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const wide = box.scrollWidth > box.clientWidth;
    setScrolls(wide);
    const bar = box.querySelector<HTMLElement>(`[data-day="${focus}"]`);
    if (!bar || !wide) return;
    box.scrollLeft = bar.offsetLeft - box.clientWidth / 2 + bar.offsetWidth / 2;
  }, [focus]);

  return (
    <div className="flex flex-col gap-2">
      <h3 className={statsLabel}>By day</h3>
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3">
        <p data-testid="day-readout" className="text-sm font-semibold">
          {chosen && barReads(chosen, currency, leftToday)}
        </p>
        {hasToday && picked !== null && picked !== focus && (
          <button
            type="button"
            onClick={() => setPicked(null)}
            className="min-h-11 text-meta font-semibold text-accent underline-offset-2 hover:underline"
          >
            Back to today
          </button>
        )}
      </div>
      <div
        ref={scroller}
        data-testid="day-chart"
        {...(scrolls && {
          role: 'region',
          'aria-label': 'Spending by day, scrolls sideways',
          tabIndex: 0,
        })}
        className="-mx-2 overflow-x-auto rounded-control px-2 pt-1 pb-1.5"
      >
        <div role="radiogroup" aria-label="Spending by day" className="flex min-w-full">
          {bars.map((b, index) => {
            const active = b.key === chosen?.key;
            return (
              <div
                key={b.key}
                data-day={b.tripDay ? b.key : undefined}
                className={`relative flex ${b.tripDay ? 'min-w-11 flex-1' : 'w-14 flex-none'}`}
              >
                {!b.tripDay && (
                  // A dotted rule sets Before / After apart from the trip days, without widening the chart.
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute top-1 h-32 border-dotted border-border-input lg:h-48 ${b.key === 'before' ? 'right-0 border-r' : 'left-0 border-l'}`}
                  />
                )}
                <button
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-current={b.today ? 'date' : undefined}
                  tabIndex={active ? 0 : -1}
                  data-key={b.key}
                  onClick={() => setPicked(b.key)}
                  onKeyDown={(e) => onKey(e, index)}
                  className={`flex w-full flex-col items-center gap-1 rounded-control px-0.5 pt-1 ${active ? 'bg-bg' : 'hover:bg-bg'}`}
                >
                  <span
                    aria-hidden="true"
                    className={`relative flex h-32 w-full flex-col justify-end lg:h-48 ${b.future ? 'border-b border-dotted border-ink-muted' : ''}`}
                  >
                    <span
                      data-bar
                      className="relative mx-auto flex w-full max-w-8 flex-col overflow-hidden rounded-t-chip"
                      style={{ height: pct(b.height) }}
                    >
                      {b.future ? (
                        b.counted + b.leftOut > 0 && (
                          // Booked ahead: outlined, so it doesn't read as money already spent.
                          <span className="block grow rounded-t-chip border-2 border-b-0 border-money bg-surface" />
                        )
                      ) : (
                        <>
                          {b.leftOut > 0 && (
                            <span
                              className="block rounded-t-chip border border-b-0 border-money bg-money-tint"
                              style={{ flexGrow: b.leftOut }}
                            />
                          )}
                          {b.counted > 0 && (
                            <span className="block bg-money" style={{ flexGrow: b.counted }} />
                          )}
                        </>
                      )}
                    </span>
                    {b.today && model.todayShare !== null && (
                      <span
                        data-testid="today-share"
                        className="absolute inset-x-0 z-20 mx-auto max-w-11 border-t-2 border-ink"
                        style={{ bottom: pct(model.todayShare) }}
                      />
                    )}
                    {b.tripDay && line !== null && (
                      <span
                        className="absolute inset-x-0 z-10 border-t-2 border-dashed border-ink-secondary"
                        style={{ bottom: pct(line) }}
                      />
                    )}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`flex flex-col items-center text-xs figures ${b.today ? 'font-bold text-ink' : active ? 'font-semibold text-ink' : 'text-ink-muted'}`}
                  >
                    {b.label}
                    <span
                      className={`mt-0.5 h-1 w-4 rounded-full ${b.today ? 'bg-signal' : 'bg-transparent'}`}
                    />
                  </span>
                  {b.capped && (
                    <span aria-hidden="true" className="text-xs font-semibold text-ink figures">
                      {formatMoney(b.counted + b.leftOut, currency)}
                    </span>
                  )}
                  <span className="sr-only">{barReads(b, currency, leftToday)}</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>
      <ul aria-label="Key" className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-secondary">
        {hasToday && (
          <li className="flex items-center gap-1.5">
            <span aria-hidden="true" className="h-1 w-4 rounded-full bg-signal" />
            Today
          </li>
        )}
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
        {anyBooked && (
          <li className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="size-2.5 rounded-chip border-2 border-money bg-surface"
            />
            Booked for later days
          </li>
        )}
        {stats.budgetPerDay !== null && (
          <li className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="w-4 border-t-2 border-dashed border-ink-secondary"
            />
            {budgetPerDayLine(stats.budgetPerDay, currency, mine)}
          </li>
        )}
        {model.todayShare !== null && todayShare !== null && (
          <li className="flex items-center gap-1.5">
            <span aria-hidden="true" className="w-4 border-t-2 border-ink" />
            Today’s share of what’s left: {formatMoney(toNumber(todayShare), currency)}
          </li>
        )}
      </ul>
    </div>
  );
}
