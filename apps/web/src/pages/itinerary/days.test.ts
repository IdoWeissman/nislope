import { expect, it } from 'vitest';
import type { Column } from './Board';
import { dayOptions, firstDayAhead } from './days';

const column = (n: number, today: number) =>
  ({
    id: `d${n}`,
    label: `Day ${n}`,
    sublabel: `Dec ${21 + n}`,
    day: {},
    isToday: n === today,
    isPast: n < today,
  }) as unknown as Column;
const unplanned = { id: 'unplanned', label: 'Unplanned', sublabel: 'No day yet' } as Column;
const trip = [unplanned, ...[1, 2, 3, 4].map((n) => column(n, 3))];

it('lists the days in order, with Unplanned after them all', () => {
  expect(dayOptions(trip).map((o) => o.value)).toEqual(['d1', 'd2', 'd3', 'd4', 'unplanned']);
});

it('opens at the first day that is not over, other than its own', () => {
  expect(firstDayAhead(trip, 'd3')).toBe('d4');
  expect(firstDayAhead(trip, 'unplanned')).toBe('d3');
  expect(firstDayAhead([column(1, 3)], 'unplanned')).toBeUndefined();
});
