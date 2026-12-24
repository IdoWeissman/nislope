import type { LiveState } from '../../lib/bookings';
import { useMessages } from '../../lib/language';
import { partUntil, type PartOfDay } from '../../lib/partOfDay';

/**
 * "Now" / "Next" on a day's card (rules §2 · 03 Today): signal yellow is for now and next, so the
 * day being lived reads at a glance. The word carries the state, never the colour alone.
 * `away`: the viewer isn't joining it, so it's what the group is doing, not where they are.
 * A plan for a part of the day that's on says "Until 18:00", quietly: nobody said it's now.
 */
export function StatePill({
  state,
  part,
  away = false,
}: {
  state: LiveState;
  part?: PartOfDay | null;
  away?: boolean;
}) {
  const t = useMessages().itinerary;
  return (
    <span
      className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-extrabold ${
        away || state === 'during' ? 'bg-surface-muted text-ink-secondary' : 'bg-signal text-sign'
      }`}
    >
      {state === 'during' ? part && partUntil(part) : state === 'now' ? t.now : t.next}
    </span>
  );
}
