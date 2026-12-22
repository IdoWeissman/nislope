import type { ReactNode } from 'react';
import { ChevronDownIcon, ChevronRightIcon } from '../../components/Icons';
import { shownEnd } from '../../lib/bookings';
import { useMessages } from '../../lib/language';

/** Today's finished stops, folded into one row so Now and Next lead (rules §2 · 03 Today). */
export function DoneFold({ count, children }: { count: number; children: ReactNode }) {
  const t = useMessages().itinerary;
  if (count === 0) return null;
  return (
    <details className="group rounded-card bg-surface-muted">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 text-sm font-semibold text-ink-secondary">
        {t.doneEarlier(count)}
        <ChevronDownIcon size={16} className="transition-transform group-open:rotate-180" />
      </summary>
      <div className="flex flex-col gap-2.5 px-2 pb-2">{children}</div>
    </details>
  );
}

/**
 * What's on now without the viewer (they said they're out): one line, so their own Next leads.
 * `end` as `endsAt` gives it; past midnight there's no time worth saying.
 */
export function AwayLine({
  title,
  end,
  onOpen,
}: {
  title: string;
  end?: string | null;
  onOpen: () => void;
}) {
  const t = useMessages().itinerary.joining;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex min-h-11 w-full items-center justify-between gap-2 rounded-card border border-border bg-surface px-3 py-2 text-start text-sm text-ink-secondary hover:border-border-input"
    >
      <span className="min-w-0 wrap-anywhere">{t.nowWithoutYou(title, shownEnd(end))}</span>
      <ChevronRightIcon size={16} className="shrink-0" />
    </button>
  );
}

/** My plans, today: nothing the viewer is in on is left. */
export function NothingElse() {
  const t = useMessages().itinerary.joining;
  return <p className="px-1 py-2 text-sm text-ink-secondary">{t.nothingElse}</p>;
}

/** What My plans left out of a day, and the way to see it. */
export function HiddenLine({ count, onShow }: { count: number; onShow: () => void }) {
  const t = useMessages().itinerary.joining;
  if (count === 0) return null;
  return (
    <button
      type="button"
      onClick={onShow}
      className="flex min-h-11 w-full items-center justify-between gap-3 rounded-control px-1 text-start text-meta text-ink-secondary hover:bg-surface-muted"
    >
      <span>{t.hidden(count)}</span>
      <span className="text-sm font-bold text-accent-strong">{t.show}</span>
    </button>
  );
}
