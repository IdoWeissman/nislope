import type { ReactNode } from 'react';
import { ChevronDownIcon } from '../../components/Icons';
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
