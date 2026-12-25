import type { RoutePlace } from '../../lib/dayRoute';

interface PlannedStop {
  start: string;
  end: string;
  travel?: unknown;
  activity: { place?: RoutePlace | null; partOfDay?: unknown };
}

/**
 * Where each stop's travel row starts, and where the way back to the stay does. The API sends only
 * how long a leg takes; this follows its rule (planning/plan.ts): from the stop before, or the stay
 * for the first, and from nowhere known after a stop without a place.
 */
export function legEnds(
  stops: readonly PlannedStop[],
  stay: RoutePlace | null,
): { from: (RoutePlace | null)[]; last: RoutePlace | null } {
  let at = stay;
  const from = stops.map((s) => {
    const before = at;
    // no room left in its part of the day: the plan goes on as if it weren't there
    const skipped = !!s.activity.partOfDay && !s.travel && s.start === s.end;
    if (!skipped) at = s.activity.place ?? null;
    return before;
  });
  return { from, last: at };
}
