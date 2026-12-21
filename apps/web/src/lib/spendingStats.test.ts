import { describe, expect, it } from 'vitest';
import {
  averageNote,
  barReads,
  dayChart,
  dayReadout,
  budgetPerDayLine,
  leftOutNote,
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

  it('scales to the tallest trip day, so a big deposit before the trip does not flatten the days', () => {
    const chart = dayChart(stats({ before: { counted: '640.00', leftOut: '0.00' } }));
    const [before, first, second] = chart.bars;
    // The tallest trip day (€55.00) is full height.
    expect(second!.height).toBe(1);
    expect(first!.height).toBeCloseTo(20 / 55);
    // Before the trip is taller than that: capped at full height and marked.
    expect(before!.height).toBe(1);
    expect(before!.capped).toBe(true);
    expect(first!.capped).toBe(false);
  });

  it('draws no whole-trip budget line: today’s share is the only budget mark', () => {
    const chart = dayChart(
      stats({
        byDay: [{ day: '2027-03-01', counted: '15.00', leftOut: '0.00' }],
        today: '2027-03-01',
      }),
    );
    expect(chart).not.toHaveProperty('line');
    // The €30.00 budget per day doesn't set the scale either.
    expect(chart.bars[0]!.height).toBe(1);
  });
});

describe('barReads', () => {
  const [, first, second, third] = dayChart(
    stats({ before: { counted: '640.00', leftOut: '0.00' } }),
  ).bars;

  it('gives a day its amount and the part left out, never a verdict against the even split', () => {
    expect(barReads(first!, 'EUR')).toBe('Mon, Mar 1: €20.00');
    expect(barReads(second!, 'EUR')).toBe(
      'Today, Tue, Mar 2: €55.00, of which €10.00 left out of the budget',
    );
  });

  it('says when nothing was spent', () => {
    expect(barReads(third!, 'EUR')).toBe('Wed, Mar 3, still to come: nothing spent');
  });

  it('gives a capped Before the trip bar its real amount', () => {
    const before = dayChart(stats({ before: { counted: '640.00', leftOut: '0.00' } })).bars[0]!;
    expect(barReads(before, 'EUR')).toBe('Before the trip: €640.00');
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
    expect(barReads(later!, 'EUR')).toBe('Wed, Mar 3, still to come: €80.00');
  });
});

describe('Left today in the stats', () => {
  const [, today, later] = dayChart(
    stats({
      byDay: [
        { day: '2027-03-01', counted: '10.00', leftOut: '0.00' },
        { day: '2027-03-02', counted: '36.96', leftOut: '0.00' },
        { day: '2027-03-03', counted: '0.00', leftOut: '0.00' },
      ],
    }),
  ).bars;

  it('says today’s Left today beside today’s amount, the same verdict as the Budget card', () => {
    expect(barReads(today!, 'EUR', '-22.20')).toBe(
      'Today, Tue, Mar 2: €36.96 · Left\u00a0today\u00a0−\u2060€22.20',
    );
    expect(barReads(today!, 'EUR', '5.00')).toBe(
      'Today, Tue, Mar 2: €36.96 · Left\u00a0today\u00a0€5.00',
    );
  });

  it('keeps other days and tabs without a budget to their amount', () => {
    expect(barReads(later!, 'EUR', '-22.20')).toBe('Wed, Mar 3, still to come: nothing spent');
    expect(barReads(today!, 'EUR', null)).toBe('Today, Tue, Mar 2: €36.96');
  });
});

describe('budgetPerDayLine', () => {
  it('names the budget over every trip day apart from Left today’s share of what is left', () => {
    expect(budgetPerDayLine('416.66', 'EUR', false)).toBe('Budget per day, whole trip: €416.66');
  });

  it('says it is your budget on Mine', () => {
    expect(budgetPerDayLine('133.33', 'EUR', true)).toBe(
      'Your budget per day, whole trip: €133.33',
    );
  });

  it('says nothing without a budget', () => {
    expect(budgetPerDayLine(null, 'EUR', false)).toBeNull();
  });
});

describe('averageNote (two short lines under the average)', () => {
  const none = { beforeTrip: '0.00', laterDays: '0.00', afterTrip: '0.00' };
  const trip = { ...stats(), notInAverage: none };

  it('says what the average counts, with the days it covers so far', () => {
    expect(averageNote(trip, 'EUR')).toEqual({
      basis: 'Spending in the budget over 2 trip days so far (Mar\u00a01–\u20602)',
      notIn: null,
    });
    expect(averageNote({ ...trip, today: '2027-03-01' }, 'EUR').basis).toBe(
      'Spending in the budget over 1 trip day so far (Mar\u00a01)',
    );
  });

  it('covers every trip day once the trip is over', () => {
    expect(averageNote({ ...trip, today: '2027-03-09' }, 'EUR').basis).toBe(
      'Spending in the budget over all 3 trip days (Mar\u00a01–\u20603)',
    );
  });

  it('names the budget spending it leaves out on a line of its own, so it squares with Left today', () => {
    expect(
      averageNote(
        { ...trip, notInAverage: { ...none, beforeTrip: '200.00', laterDays: '163.70' } },
        'EUR',
      ).notIn,
    ).toBe('Not in it: €200.00 before the trip · €163.70 booked for later days');
    expect(
      averageNote({ ...trip, notInAverage: { ...none, afterTrip: '45.00' } }, 'EUR').notIn,
    ).toBe('Not in it: €45.00 after the trip');
  });
});

describe('dayReadout (the two lines above the chart)', () => {
  const [first, today, later] = dayChart(
    stats({
      byDay: [
        { day: '2027-03-01', counted: '300.00', leftOut: '640.00' },
        { day: '2027-03-02', counted: '369.60', leftOut: '0.00' },
        { day: '2027-03-03', counted: '0.00', leftOut: '0.00' },
      ],
    }),
  ).bars;

  it('puts the day and its amount first, and the part left out under it', () => {
    expect(dayReadout(first!, 'EUR')).toEqual({
      main: 'Mon, Mar 1: €940.00',
      detail: '€640.00 left out of the budget',
    });
    expect(dayReadout(later!, 'EUR', '-22.20', '347.40')).toEqual({
      main: 'Wed, Mar 3, still to come: nothing spent',
      detail: null,
    });
  });

  it('gives today its share of what’s left and the Budget card’s Left today, each held together', () => {
    expect(dayReadout(today!, 'EUR', '-22.20', '347.40')).toEqual({
      main: 'Today, Tue, Mar 2: €369.60',
      detail: 'Today’s\u00a0share\u00a0€347.40 · Left\u00a0today\u00a0−\u2060€22.20',
    });
    expect(dayReadout(today!, 'EUR', null, null)).toEqual({
      main: 'Today, Tue, Mar 2: €369.60',
      detail: null,
    });
  });
});

describe('today’s share on the day chart', () => {
  it('marks the Budget card’s daily share on today’s bar, scaled with the bars', () => {
    const chart = dayChart(stats(), '40.00');
    // The tallest trip day is €55.00.
    expect(chart.todayShare).toBeCloseTo(40 / 55);
  });

  it('reaches up to the share when it is above every bar', () => {
    expect(dayChart(stats(), '110.00').todayShare).toBe(1);
  });

  it('has none without a budget or when no bar is today', () => {
    expect(dayChart(stats()).todayShare).toBeNull();
    expect(dayChart(stats({ today: '2027-04-01' }), '40.00').todayShare).toBeNull();
  });
});

describe('statsSummary (the collapsed line)', () => {
  const summary = (
    over: Partial<Parameters<typeof statsSummary>[0]> = {},
    leftToday: string | null = null,
  ) =>
    statsSummary(
      {
        ...stats(),
        averagePerDay: '372.10',
        budgetPerDay: '416.66',
        byCategory: [{ category: 'Transport', percent: 45 }],
        ...over,
      },
      'EUR',
      leftToday,
    );

  it('leads with the Budget card’s Left today while the trip is on, then the pace', () => {
    expect(summary({}, '-22.20')).toEqual({
      verdict: 'Left\u00a0today\u00a0−\u2060€22.20',
      over: true,
      text: '€372.10 a day so far',
    });
    expect(summary({}, '3.79')).toEqual({
      verdict: 'Left\u00a0today\u00a0€3.79',
      over: false,
      text: '€372.10 a day so far',
    });
  });

  it('gives the pace alone without a budget', () => {
    expect(summary({ budgetPerDay: null })).toEqual({
      verdict: null,
      over: false,
      text: '€372.10 a day so far',
    });
  });

  it('names the top category before the trip starts and once it is over', () => {
    expect(summary({ averagePerDay: null, today: '2027-02-01' }, '5.00').text).toBe(
      'Most on Transport, 45%',
    );
    expect(summary({ today: '2027-04-01' }).text).toBe('Most on Transport, 45%');
    expect(summary({ today: '2027-04-01' }).verdict).toBeNull();
  });
});

describe('leftOutNote', () => {
  it('says how much of the spending is left out of the budget', () => {
    expect(leftOutNote('640.00', '2120.00', 'EUR')).toBe(
      '€640.00 of the €2,120.00 is left out of the budget',
    );
  });

  it('says nothing when none is', () => {
    expect(leftOutNote('0.00', '2120.00', 'EUR')).toBeNull();
  });
});
