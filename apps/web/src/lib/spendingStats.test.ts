import { describe, expect, it } from 'vitest';
import {
  averagePlan,
  barReads,
  dayChart,
  leftOutNote,
  lineLegend,
  statsSummary,
  type ChartDays,
} from './spendingStats';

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
      'Today, Tue, Mar 2: €55.00, of which €10.00 left out of the budget, over the line',
    );
  });

  it('says nothing about a line there isn’t', () => {
    expect(barReads(first!, null, 'EUR')).toBe('Mon, Mar 1: €20.00');
  });

  it('says when nothing was spent', () => {
    expect(barReads(third!, '30.00', 'EUR')).toBe('Wed, Mar 3, still to come: nothing spent');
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

describe('today and the days still to come', () => {
  it('marks today and the trip days after it', () => {
    const chart = dayChart(stats({ before: { counted: '5.00', leftOut: '0.00' } }));
    expect(chart.bars.map((b) => [b.key, b.today, b.future])).toEqual([
      ['before', false, false],
      ['2027-03-01', false, false],
      ['2027-03-02', true, false],
      ['2027-03-03', false, true],
    ]);
  });

  it('says a day still to come already has spending booked on it', () => {
    const [, , later] = dayChart(
      stats({
        byDay: [
          { day: '2027-03-01', counted: '0.00', leftOut: '0.00' },
          { day: '2027-03-02', counted: '0.00', leftOut: '0.00' },
          { day: '2027-03-03', counted: '80.00', leftOut: '0.00' },
        ],
      }),
    ).bars;
    expect(barReads(later!, '30.00', 'EUR')).toBe(
      'Wed, Mar 3, still to come: €80.00, over the line',
    );
  });
});

describe('averagePlan', () => {
  it('names the plan, not a verdict: the budget shared over every trip day', () => {
    expect(averagePlan('416.66', 'EUR', false)).toBe('Plan: €416.66 a day');
  });

  it('says it is yours on Mine', () => {
    expect(averagePlan('133.33', 'EUR', true)).toBe('Your plan: €133.33 a day');
  });

  it('says nothing without a budget', () => {
    expect(averagePlan(null, 'EUR', false)).toBeNull();
  });
});

describe('lineLegend', () => {
  it('labels the budget line, yours on Mine', () => {
    expect(lineLegend('416.66', 'EUR', false)).toBe('Budget line: €416.66 a day');
    expect(lineLegend('133.33', 'EUR', true)).toBe('Your budget line: €133.33 a day');
  });
});

describe('statsSummary (the collapsed line)', () => {
  const summary = (over: Partial<Parameters<typeof statsSummary>[0]> = {}, mine = false) =>
    statsSummary(
      {
        ...stats(),
        averagePerDay: '372.10',
        budgetPerDay: '416.66',
        byCategory: [{ category: 'Transport', percent: 45 }],
        ...over,
      },
      'EUR',
      mine,
    );

  it('gives the pace while the trip is on', () => {
    expect(summary()).toBe('€372.10 a day so far · plan €416.66');
    expect(summary({ budgetPerDay: '133.33' }, true)).toBe(
      '€372.10 a day so far · your plan €133.33',
    );
    expect(summary({ budgetPerDay: null })).toBe('€372.10 a day so far');
  });

  it('names the top category before the trip starts and once it is over', () => {
    expect(summary({ averagePerDay: null, today: '2027-02-01' })).toBe('Most on Transport, 45%');
    expect(summary({ today: '2027-04-01' })).toBe('Most on Transport, 45%');
  });
});

describe('leftOutNote', () => {
  it('says how much of the spending is left out of the budget', () => {
    expect(leftOutNote('640.00', 'EUR')).toBe('€640.00 of it left out of the budget');
  });

  it('says nothing when none is', () => {
    expect(leftOutNote('0.00', 'EUR')).toBeNull();
  });
});
