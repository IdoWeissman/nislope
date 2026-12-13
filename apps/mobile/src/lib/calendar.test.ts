import { describe, expect, it } from 'vitest';
import { addMonths, localToday, longDate, monthGrid, monthOf, monthTitle } from './calendar';

describe('calendar', () => {
  it('lays a month out in Sunday-first weeks', () => {
    // December 2026 starts on a Tuesday and has 31 days.
    const weeks = monthGrid(2026, 11);
    expect(weeks).toHaveLength(5);
    expect(weeks[0]).toEqual([
      null,
      null,
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
    ]);
    expect(weeks[4]).toEqual([
      '2026-12-27',
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      null,
      null,
    ]);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
  });

  it('knows leap years', () => {
    expect(monthGrid(2028, 1).flat().filter(Boolean)).toHaveLength(29);
    expect(monthGrid(2027, 1).flat().filter(Boolean)).toHaveLength(28);
  });

  it('moves across years', () => {
    expect(addMonths({ year: 2026, month: 11 }, 1)).toEqual({ year: 2027, month: 0 });
    expect(addMonths({ year: 2027, month: 0 }, -1)).toEqual({ year: 2026, month: 11 });
    expect(monthOf('2027-03-09')).toEqual({ year: 2027, month: 2 });
  });

  it('reads dates the way the web does', () => {
    expect(longDate('2026-11-20')).toBe('Fri, Nov 20, 2026');
    expect(monthTitle(2026, 11)).toBe('December 2026');
    expect(localToday(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
  });
});
