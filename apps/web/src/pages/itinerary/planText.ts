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

/** "3 stops · 40 min travel · 09:30–17:10". */
export const planSummary = (plan: DayPlan) => planSummaryParts(plan).join(' · ');

export function planSummaryParts(plan: DayPlan): string[] {
  const t = pt();
  return [
    t.stops(plan.stops.length),
    plan.travelMinutes ? t.travel(durationText(plan.travelMinutes)) : null,
    plan.startTime && plan.endTime ? `${plan.startTime}–${plan.endTime}` : null,
  ].filter((x): x is string => Boolean(x));
}

/** Lengths offered when setting how long a stop takes. */
export const DURATIONS = [15, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300, 360];

/**
 * Whether "Arrange this day" can change anything: the server moves only stops with a place that
 * don't stand for a booking, and needs two of them (planning/plan.ts arrangeDay).
 */
export function canArrange(
  stops: readonly { activity: { place?: unknown; booking?: unknown } }[],
): boolean {
  return stops.filter((s) => s.activity.place && !s.activity.booking).length >= 2;
}
