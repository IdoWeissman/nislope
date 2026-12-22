/**
 * Morning, afternoon or evening in place of an exact time (rules §2 · 03 Parts of the day), shared
 * with the phone app. `sort` is where such a plan sits among the timed ones; the API keeps the same
 * hours (apps/api/src/itinerary/partOfDay.ts) and the shared order fixture tests both.
 */
import type { PartOfDay } from '../gql/graphql';
import { messagesFor } from './i18n/messages';

export type { PartOfDay };

export const PART_OF_DAY: Record<PartOfDay, { from: string; sort: string; until: string }> = {
  MORNING: { from: '06:00', sort: '08:00', until: '12:00' },
  AFTERNOON: { from: '12:00', sort: '14:00', until: '18:00' },
  EVENING: { from: '18:00', sort: '18:00', until: '24:00' },
};

export const PARTS_OF_DAY = ['MORNING', 'AFTERNOON', 'EVENING'] as const satisfies PartOfDay[];

export const isPartOfDay = (value: string): value is PartOfDay => value in PART_OF_DAY;

export const partLabel = (part: PartOfDay): string => messagesFor().itinerary.parts[part];

/** The parts as choices of a time list, in the current language. */
export const partOptions = () => PARTS_OF_DAY.map((value) => ({ value, label: partLabel(value) }));

/** When a plan is, as fields of the API. */
export interface PlanTime {
  startTime?: string | null;
  partOfDay?: PartOfDay | null;
}

/** "20:00", "Evening", or null when it can be any time. */
export const whenText = (plan: PlanTime): string | null =>
  plan.startTime ?? (plan.partOfDay ? partLabel(plan.partOfDay) : null);
