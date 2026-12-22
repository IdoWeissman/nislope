import { useEffect, useRef } from 'react';
import { formatDayShort } from '../../lib/format';
import { useMessages } from '../../lib/language';
import type { Column } from './Board';
import type { ItineraryActivity } from './queries';
import { dayTimeline, shownBookings } from './timeline';

/**
 * Ribbon marks tell bookings from plans by form, not by two near-identical blues: a booking is a
 * solid sign-blue mark, a plan an outlined Plan-blue one (booked = solid, planned = drawn).
 */
const BOOKING_MARK = 'bg-sign';
const PLAN_MARK = 'border-[1.5px] border-accent bg-surface';
const MAX_MARKS = 6;

interface Props {
  columns: Column[];
  items: Record<string, string[]>;
  byId: Map<string, ItineraryActivity>;
  /** Days currently shown: the chosen day on phones, the days in view on the board. */
  active: Set<string>;
  onPick: (columnId: string) => void;
  /** Phones: the ribbon chooses the one day shown (tabs). Desktop: it scrolls the board. */
  mode: 'select' | 'scroll';
}

/**
 * The whole trip in one row — rules §2 · 03. One cell per day: date, "Today", and a mark for
 * every booking and plan in time order, so the shape of the trip (busy days, empty days) reads
 * before any card. The dashboard's day strip, at full strength, doubling as the day navigator.
 */
export function TripRibbon({ columns, items, byId, active, onPick, mode }: Props) {
  const t = useMessages().itinerary;
  const track = useRef<HTMLDivElement>(null);
  const first = [...active][0];
  // Keep the active day visible inside the ribbon. Scrolls only the ribbon's own track,
  // never the page (scrollIntoView would yank a scrolled-down page back up).
  useEffect(() => {
    const el = track.current;
    const cell = el?.querySelector<HTMLElement>(`[data-ribbon="${first}"]`);
    if (!el || !cell || el.scrollWidth <= el.clientWidth) return;
    // Rects, not offsets: right to left, scrollLeft counts down from 0.
    const box = el.getBoundingClientRect();
    const at = cell.getBoundingClientRect();
    if (at.left < box.left || at.right > box.right)
      el.scrollBy({ left: at.left + at.width / 2 - (box.left + box.width / 2) });
  }, [first]);

  // One Tab stop for the whole ribbon: arrows / Home / End move between days, the way they read.
  const tabStop =
    mode === 'select' ? first : (columns.find((c) => c.isToday)?.id ?? columns[0]?.id);
  const onKeyDown = (e: React.KeyboardEvent, index: number) => {
    const forward =
      getComputedStyle(e.currentTarget).direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
    const last = columns.length - 1;
    const next =
      e.key === forward
        ? Math.min(last, index + 1)
        : e.key === 'ArrowLeft' || e.key === 'ArrowRight'
          ? Math.max(0, index - 1)
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? last
              : null;
    if (next === null) return;
    e.preventDefault();
    const id = columns[next]!.id;
    if (mode === 'select') onPick(id);
    track.current?.querySelector<HTMLElement>(`[data-ribbon="${id}"]`)?.focus();
  };

  return (
    <div
      ref={track}
      role={mode === 'select' ? 'tablist' : 'toolbar'}
      aria-label={t.ribbon.label}
      className="relative -mx-4 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0"
    >
      <div className="flex w-max min-w-full gap-0.5 rounded-card bg-surface-muted p-1 md:gap-1">
        {columns.map((c, index) => {
          const bookings = c.day ? shownBookings(c.day) : [];
          const ids = items[c.id] ?? [];
          const entries = dayTimeline(ids, (id) => byId.get(id)?.startTime, bookings);
          const on = active.has(c.id);
          const summary = [
            bookings.length && t.ribbon.bookings(bookings.length),
            ids.length && t.ribbon.activities(ids.length),
          ]
            .filter(Boolean)
            .join(', ');
          return (
            <button
              key={c.id}
              type="button"
              data-ribbon={c.id}
              role={mode === 'select' ? 'tab' : undefined}
              aria-selected={mode === 'select' ? on : undefined}
              tabIndex={c.id === tabStop ? 0 : -1}
              onKeyDown={(e) => onKeyDown(e, index)}
              aria-current={c.isToday ? 'date' : undefined}
              aria-label={`${c.day ? `${c.label}, ${c.sublabel}` : c.label}${c.isToday ? t.todaySuffix : ''}${
                mode === 'scroll' && on ? t.ribbon.onScreen : ''
              }. ${summary || t.ribbon.nothingPlanned}.`}
              onClick={() => onPick(c.id)}
              className={`flex min-h-11 flex-1 ${
                c.day ? 'min-w-14' : 'min-w-20'
              } flex-col items-start gap-1 rounded-control px-2 py-2 text-start transition-colors md:min-w-[60px] md:px-2.5 ${
                on
                  ? 'bg-surface shadow-segment'
                  : // days off screen stay legible: a lighter panel, not a greyed-out "disabled" look
                    'bg-surface/55 hover:bg-surface'
              }`}
            >
              <span
                className={`text-xs ${c.isToday ? 'font-bold text-accent-strong' : 'font-medium text-ink-muted'}`}
              >
                {c.isToday ? t.today : c.day ? c.label : t.ribbon.noDay}
              </span>
              <span className="text-sm leading-none font-bold whitespace-nowrap figures md:text-body">
                {c.day ? formatDayShort(c.day.date) : t.unplanned}
              </span>
              <span aria-hidden="true" className="flex h-1.5 w-full gap-0.5">
                {entries.length === 0 ? (
                  <span className="h-full w-3 rounded-full bg-border-input" />
                ) : (
                  entries
                    .slice(0, MAX_MARKS)
                    .map((e, i) => (
                      <span
                        key={i}
                        className={`h-full max-w-3 min-w-0 flex-1 rounded-full ${
                          e.kind === 'booking' ? BOOKING_MARK : PLAN_MARK
                        }`}
                      />
                    ))
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
