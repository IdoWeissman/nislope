import { describe, expect, it } from 'vitest';
import { averageCompare, barReads, dayChart, type ChartDays } from './spendingStats';

/** A 3-day trip on its second day, with a €30.00 line. */
const stats = (over: Partial<ChartDays> = {}): ChartDays => ({
  byDay: [
    { day: '2027-03-01', counted: '20.00', leftOut: '0.00' },
    { day: '2027-03-02', counted: '45.00', leftOut: '10.00' },
    { day: '2027-03-03', counted: '0.00', leftOut: '0.00' },
  ],
  before: null,
  after: null,
  budgetPerDay: '30.00',
  today: '2027-03-02',
  ...over,
});

describe('dayChart', () => {
  it('has a bar per trip day, Before / After at the ends, and opens on today', () => {
    const chart = dayChart(
      stats({
        before: { counted: '5.00', leftOut: '0.00' },
        after: { counted: '0.00', leftOut: '3.00' },
      }),
    );
    expect(chart.bars.map((b) => [b.key, b.label, b.tripDay])).toEqual([
      ['before', 'Before', false],
      ['2027-03-01', '1', true],
      ['2027-03-02', '2', true],
      ['2027-03-03', '3', true],
      ['after', 'After', false],
    ]);
    expect(chart.bars.find((b) => b.today)?.key).toBe('2027-03-02');
    expect(chart.focus).toBe('2027-03-02');
    expect(chart.anyLeftOut).toBe(true);
  });

  it('opens on the last day after the trip and the first before it', () => {
    expect(dayChart(stats({ today: '2027-04-01' })).focus).toBe('2027-03-03');
    expect(dayChart(stats({ today: '2027-02-01' })).focus).toBe('2027-03-01');
  });

  it('scales to the tallest trip day or the line, so a big deposit before the trip does not flatten the days', () => {
    const chart = dayChart(stats({ before: { counted: '640.00', leftOut: '0.00' } }));
    const [before, first, second] = chart.bars;
    // The tallest trip day (€55.00) is full height.
    expect(second!.height).toBe(1);
    expect(first!.height).toBeCloseTo(20 / 55);
    // Before the trip is taller than that: capped at full height and marked.
    expect(before!.height).toBe(1);
    expect(before!.capped).toBe(true);
    expect(first!.capped).toBe(false);
    expect(chart.line).toBeCloseTo(30 / 55);
  });

  it('reaches up to the line when every day is under it', () => {
    const chart = dayChart(
      stats({
        byDay: [{ day: '2027-03-01', counted: '15.00', leftOut: '0.00' }],
        today: '2027-03-01',
      }),
    );
    expect(chart.line).toBe(1);
    expect(chart.bars[0]!.height).toBe(0.5);
  });

  it('has no line without a budget', () => {
    expect(dayChart(stats({ budgetPerDay: null })).line).toBeNull();
  });
});

describe('barReads', () => {
  const [, first, second, third] = dayChart(
    stats({ before: { counted: '640.00', leftOut: '0.00' } }),
  ).bars;

  it('says a trip day is under or over the line', () => {
    expect(barReads(first!, '30.00', 'EUR')).toBe('Mon, Mar 1: €20.00, under the line');
    expect(barReads(second!, '30.00', 'EUR')).toBe(
      'Tue, Mar 2: €55.00, of which €10.00 left out of the budget, over the line',
    );
  });

  it('says nothing about a line there isn’t', () => {
    expect(barReads(first!, null, 'EUR')).toBe('Mon, Mar 1: €20.00');
  });

  it('says when nothing was spent', () => {
    expect(barReads(third!, '30.00', 'EUR')).toBe('Wed, Mar 3: nothing spent');
  });

  it('gives a capped Before the trip bar its real amount, with no line', () => {
    const before = dayChart(stats({ before: { counted: '640.00', leftOut: '0.00' } })).bars[0]!;
    expect(barReads(before, '30.00', 'EUR')).toBe('Before the trip: €640.00');
  });

  it('says right on the line', () => {
    const [day] = dayChart(
      stats({ byDay: [{ day: '2027-03-01', counted: '30.00', leftOut: '0.00' }] }),
    ).bars;
    expect(barReads(day!, '30.00', 'EUR')).toBe('Mon, Mar 1: €30.00, on the line');
  });
});

describe('averageCompare', () => {
  it('says how far over or under the budget’s daily amount the average is, from the API’s gap', () => {
    expect(averageCompare('4.50', '30.00', 'EUR')).toEqual({
      text: '€4.50 over the budget’s €30.00 a day',
      over: true,
    });
    expect(averageCompare('-12.00', '30.00', 'EUR')).toEqual({
      text: '€12.00 under the budget’s €30.00 a day',
      over: false,
    });
    expect(averageCompare('0.00', '30.00', 'EUR')).toEqual({
      text: 'Right on the budget’s €30.00 a day',
      over: false,
    });
  });

  it('says nothing without a budget', () => {
    expect(averageCompare(null, null, 'EUR')).toBeNull();
  });
});
