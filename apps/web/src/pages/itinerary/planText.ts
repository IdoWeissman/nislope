import type { GetAround, Pace, TravelMode } from '../../gql/graphql';
import { messagesFor } from '../../lib/i18n/messages';
import type { DayPlan } from './queries';

const pt = () => messagesFor().itinerary.plan;
const PACE_ORDER: Pace[] = ['RELAXED', 'BALANCED', 'PACKED'];
const GET_AROUND_ORDER: GetAround[] = ['WALK_TRANSIT', 'DRIVE'];

/** The paces, in the current language (a getter: the language can change while the app runs). */
export const paces = () => PACE_ORDER.map((value) => ({ value, ...pt().paces[value] }));
export const getAroundOptions = () =>
  GET_AROUND_ORDER.map((value) => ({ value, label: pt().getAround[value] }));
export const paceLabel = (p: Pace) => pt().paces[p]?.label ?? p;
export const getAroundLabel = (g: GetAround) => pt().getAround[g] ?? g;

/** "1 h 20 min", "45 min" (rules §1.7: figures, no abbreviations beyond h/min). */
export function durationText(minutes: number) {
  return pt().duration(Math.floor(minutes / 60), minutes % 60);
}

export const legText = (leg: { minutes: number; mode: TravelMode; estimated: boolean }) =>
  pt().leg(durationText(leg.minutes), pt().modes[leg.mode], leg.estimated);

/** "23:00–01:45 +1": the +1 says it ends after midnight, as on bookings. */
export const timeRange = (start: string, end: string) =>
  `${start}–${end}${end < start ? ' +1' : ''}`;

/** "3 activities · 40 min travel · 09:30–17:10", counted like the day's own header. */
export const planSummary = (plan: DayPlan) => planSummaryParts(plan).join(' · ');

export function planSummaryParts(plan: DayPlan): string[] {
  const t = pt();
  return [
    messagesFor().itinerary.activities(plan.stops.length),
    plan.travelMinutes ? t.travel(durationText(plan.travelMinutes)) : null,
    plan.startTime &&
      plan.endTime &&
      // A guessed length is not an end time: say when the day starts and leave it there.
      (plan.stops.findLast((s) => !s.activity.partOfDay)?.durationEstimated
        ? t.from(plan.startTime)
        : timeRange(plan.startTime, plan.endTime)),
  ].filter((x): x is string => Boolean(x));
}

/**
 * Whether "Arrange this day" can change anything: the server moves only stops with a place that
 * don't stand for a booking or have a part of the day, and needs two of them (planning/plan.ts arrangeDay).
 */
export function canArrange(
  stops: readonly { activity: { place?: unknown; booking?: unknown; partOfDay?: unknown } }[],
): boolean {
  return (
    stops.filter((s) => s.activity.place && !s.activity.booking && !s.activity.partOfDay).length >=
    2
  );
}
