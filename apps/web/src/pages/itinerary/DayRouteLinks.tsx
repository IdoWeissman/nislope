import { ExternalIcon, MapIcon } from '../../components/Icons';
import type { DayRoute } from '../../lib/dayRoute';
import { useMessages } from '../../lib/language';

/**
 * The day's stops as a route in Google Maps (rules §2 · 03 Directions for the day): one 44px row,
 * or one per part on a day with more stops than Google Maps takes at once.
 */
export function DayRouteLinks({
  route,
  out,
  today,
}: {
  route: DayRoute;
  /** Shown stops the viewer is out of: not on their route. */
  out: number;
  today: boolean;
}) {
  const it = useMessages().itinerary;
  const t = it.route;
  const title = today ? t.rest : t.day;
  const about = [
    t.stops(route.stops),
    route.withoutPlace > 0 && t.withoutPlace(route.withoutPlace),
    out > 0 && t.out(out),
  ].filter(Boolean);
  const many = route.parts.length > 1;
  return (
    <div className="flex flex-col divide-y divide-border rounded-control border border-border bg-surface">
      {route.parts.map((part, i) => (
        <a
          key={part.url}
          href={part.url}
          target="_blank"
          rel="noreferrer"
          // on the board, a press here isn't the start of a drag
          onPointerDown={(e) => e.stopPropagation()}
          className="flex min-h-11 items-center gap-2 rounded-control px-3 py-1.5 text-meta text-ink-secondary no-underline hover:bg-surface-muted hover:text-ink-secondary"
        >
          <MapIcon size={16} className="shrink-0 text-accent-strong" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="font-bold text-accent-strong">
              {many ? t.part(title, i + 1, route.parts.length) : title}
            </span>
            <span className="wrap-anywhere">
              {[many && t.to(`\u2068${part.to}\u2069`), ...(i === 0 ? about : [])]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </span>
          <ExternalIcon size={14} className="shrink-0 text-accent-strong" />
          <span className="sr-only">{it.sheet.opensNewTab}</span>
        </a>
      ))}
    </div>
  );
}
