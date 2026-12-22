import { useMessages } from '../../lib/language';

/**
 * "Now" / "Next" on a day's card (rules §2 · 03 Today): signal yellow is for now and next, so the
 * day being lived reads at a glance. The word carries the state, never the colour alone.
 * `away`: the viewer isn't joining it, so it's what the group is doing, not where they are.
 */
export function StatePill({ state, away = false }: { state: 'now' | 'next'; away?: boolean }) {
  const t = useMessages().itinerary;
  return (
    <span
      className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-extrabold ${
        away ? 'bg-surface-muted text-ink-secondary' : 'bg-signal text-sign'
      }`}
    >
      {state === 'now' ? t.now : t.next}
    </span>
  );
}
