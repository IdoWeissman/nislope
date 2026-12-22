import type { PartOfDay } from '../generated/prisma/client.js';

/**
 * The parts of the day a plan can have in place of a time. `sort` is where it sits among the timed
 * entries (after an early flight, after lunch, before a show); the web keeps the same three
 * (apps/web/src/lib/partOfDay.ts) and the shared order fixture tests both.
 */
export const PART_OF_DAY: Record<PartOfDay, { from: string; sort: string; until: string }> = {
  MORNING: { from: '06:00', sort: '08:00', until: '12:00' },
  AFTERNOON: { from: '12:00', sort: '14:00', until: '18:00' },
  EVENING: { from: '18:00', sort: '18:00', until: '24:00' },
};

/** Where a plan for a part of the day sorts, "HH:mm"; null without one. */
export const placedAt = (part: PartOfDay | null | undefined) =>
  part ? PART_OF_DAY[part].sort : null;
