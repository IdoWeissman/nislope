import { describe, expect, it } from 'vitest';
import { canArrange, planSummaryParts } from './planText';
import type { DayPlan } from './queries';

const stop = (opts: { place?: boolean; booked?: boolean; part?: boolean }) => ({
  activity: {
    place: opts.place ? { id: 'p' } : null,
    booking: opts.booked ? { id: 'b' } : null,
    partOfDay: opts.part ? 'MORNING' : null,
  },
});

describe('Arrange this day', () => {
  it('needs two stops it can move: with a place, and not standing for a booking', () => {
    expect(canArrange([stop({ place: true }), stop({ place: true })])).toBe(true);
    // the dead end the server answers with "nothing to re-order"
    expect(canArrange([stop({ place: true }), stop({})])).toBe(false);
    expect(canArrange([stop({ place: true }), stop({ place: true, booked: true })])).toBe(false);
    // it stays in its part of the day
    expect(canArrange([stop({ place: true }), stop({ place: true, part: true })])).toBe(false);
    expect(canArrange([])).toBe(false);
  });
});

it('ends the day with its last timed stop, not with a part of the day after it', () => {
  const plan = {
    stops: [
      { durationEstimated: false, activity: { partOfDay: null } },
      { durationEstimated: true, activity: { partOfDay: 'EVENING' } },
    ],
    travelMinutes: 0,
    startTime: '10:00',
    endTime: '11:00',
  } as unknown as DayPlan;
  expect(planSummaryParts(plan)).toEqual(['2 activities', '10:00–11:00']);
  expect(planSummaryParts({ ...plan, startTime: null, endTime: null })).toEqual(['2 activities']);
});
