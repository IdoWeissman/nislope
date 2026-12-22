import type { PartOfDay } from '../../lib/partOfDay';
import { describe, expect, it } from 'vitest';
import order from '../../../../api/test/fixtures/itinerary-order.fixture.json';
import {
  dayTimeline,
  doneActivityIds,
  entryKey,
  dayRows,
  entryStates,
  orderedActivities,
  shownBookings,
  withEnds,
} from './timeline';

describe('shownBookings', () => {
  const entry = (id: string, kind: 'BOOKING' | 'CHECK_IN' | 'CHECK_OUT', plan?: string) => ({
    kind,
    time: null,
    booking: { id },
    segment: null,
    plan: plan ? { id: plan } : null,
  });

  it('leaves out stay ends and bookings a plan already stands for', () => {
    const day = {
      bookingEntries: [
        entry('hotel', 'CHECK_OUT'),
        entry('show', 'BOOKING'),
        entry('dinner', 'BOOKING', 'dinnerPlan'),
        entry('hotel2', 'CHECK_IN'),
      ],
    };
    // @ts-expect-error: only the fields shownBookings reads
    expect(shownBookings(day).map((e) => e.booking.id)).toEqual(['show']);
  });

  it('keys the legs of a round trip and the ends of a stay apart', () => {
    const b = { id: 'b' };
    expect(entryKey({ kind: 'BOOKING', booking: b, segment: { id: 's1' } } as never)).not.toBe(
      entryKey({ kind: 'BOOKING', booking: b, segment: { id: 's2' } } as never),
    );
    expect(entryKey({ kind: 'CHECK_IN', booking: b, segment: null } as never)).not.toBe(
      entryKey({ kind: 'CHECK_OUT', booking: b, segment: null } as never),
    );
  });
});

describe('dayTimeline', () => {
  const times: Record<string, string | null> = { tram: '10:00', dinner: '19:30', walk: null };
  const planOf = (id: string) => ({ startTime: times[id] });
  const sail = { time: '18:30' };
  const noTime = { time: null };

  it('interleaves bookings and plans by time, untimed plans then untimed bookings last', () => {
    const order = dayTimeline(['walk', 'dinner', 'tram'], planOf, [noTime, sail]);
    expect(order.map((e) => (e.kind === 'booking' ? (e.time ?? 'booking?') : e.id))).toEqual([
      'tram',
      '18:30',
      'dinner',
      'walk',
      'booking?',
    ]);
  });

  it('puts the booking first at the same minute and keeps saved order for untimed plans', () => {
    const t = { a: '18:30', b: null, c: null } as Record<string, string | null>;
    const order = dayTimeline(['c', 'a', 'b'], (id) => ({ startTime: t[id] }), [sail]);
    expect(order.map((e) => (e.kind === 'booking' ? 'sail' : e.id))).toEqual([
      'sail',
      'a',
      'c',
      'b',
    ]);
    expect(orderedActivities(['c', 'a', 'b'], (id) => ({ startTime: t[id] }))).toEqual([
      'a',
      'c',
      'b',
    ]);
  });
});

describe('a day in progress', () => {
  it('knows a part of the day only by its end', () => {
    const list = dayTimeline(
      ['breakfast', 'lunch', 'walk', 'fado'],
      (id) =>
        ({
          breakfast: { partOfDay: 'MORNING' as const },
          lunch: { startTime: '13:00' },
          walk: { partOfDay: 'AFTERNOON' as const },
          fado: { partOfDay: 'EVENING' as const },
        })[id],
      [],
    );
    const at = (now: string) => entryStates(list, { isToday: true }, now);
    // During its part nobody said when: no Now, no Next, and what has a time leads.
    expect(at('10:00')).toEqual(['untimed', 'next', 'ahead', 'ahead']);
    expect(at('12:00')).toEqual(['done', 'next', 'untimed', 'ahead']);
    expect(at('15:30')).toEqual(['done', 'done', 'untimed', 'next']);
    expect(at('23:59')).toEqual(['done', 'done', 'done', 'untimed']);
    expect(entryStates(list, { isPast: true }, '10:00')).toEqual(Array(4).fill('done'));
  });

  const entries = [
    { kind: 'activity' as const, id: 'breakfast', time: '09:00' },
    { kind: 'activity' as const, id: 'palace', time: '12:30' },
    { kind: 'activity' as const, id: 'fado', time: '20:00' },
    { kind: 'activity' as const, id: 'souvenirs', time: null },
  ];

  it('marks done, in progress and next only on today', () => {
    expect(entryStates(entries, { isToday: true }, '14:10')).toEqual([
      'done',
      'now',
      'next',
      'untimed',
    ]);
    // other days have no "now": nothing is done or next there
    expect(entryStates(entries, {}, '14:10')).toEqual(['ahead', 'ahead', 'ahead', 'untimed']);
    // A day gone by is all done, whatever the clock says.
    expect(new Set(entryStates(entries, { isPast: true }, '00:10'))).toEqual(new Set(['done']));
  });

  it('keeps every state when My plans hides a plan', () => {
    const palace = new Set(['palace']);
    const none = new Set<string>();
    const states = (hidden: Set<string>) =>
      dayRows(entries, { isToday: true }, '14:10', palace, hidden).map((r) => [
        r.entry.kind === 'activity' && r.entry.id,
        r.state,
      ]);
    expect(states(none)).toEqual([
      ['breakfast', 'done'],
      ['palace', 'now'],
      ['fado', 'next'],
      ['souvenirs', 'untimed'],
    ]);
    expect(states(palace)).toEqual([
      ['breakfast', 'done'],
      ['fado', 'next'],
      ['souvenirs', 'untimed'],
    ]);
  });

  it('keeps a long plan and a booked show on until they end', () => {
    const day = { date: '2027-05-14T00:00:00.000Z' } as never;
    const byId = new Map([
      ['trip', { durationMinutes: 480 }],
      ['fado', { booking: { type: 'EVENT', endLocal: '2027-05-14T22:30', segments: [] } }],
    ]) as never;
    const sail = {
      time: '18:00',
      booking: { type: 'TOUR', endLocal: '2027-05-14T21:00' },
    } as never;
    const list = withEnds(
      dayTimeline(['trip', 'fado'], (id) => ({ startTime: id === 'trip' ? '09:00' : '20:00' }), [
        sail,
      ]),
      day,
      byId,
    );
    expect(list.map((e) => e.end)).toEqual(['17:00', '21:00', '22:30']);
    expect(entryStates(list, { isToday: true }, '16:30')).toEqual(['now', 'next', 'ahead']);
    expect(entryStates(list, { isToday: true }, '20:30')).toEqual(['done', 'now', 'now']);
  });

  it("collects today's finished plans, so their warnings can expire", () => {
    expect(doneActivityIds(entries, entryStates(entries, { isToday: true }, '14:10'))).toEqual(
      new Set(['breakfast']),
    );
    expect(doneActivityIds(entries, entryStates(entries, {}, '14:10')).size).toBe(0);
  });
});

// The same cases the API's itinerary module runs (docs/adr/0002): the two sort copies can't drift.

describe('dayTimeline: shared itinerary order fixture', () => {
  for (const c of order.cases) {
    it(c.name, () => {
      const bookings = c.items
        .filter((i) => i.kind === 'booking')
        .map((i) => ({ id: i.id, time: i.time }));
      const plans = c.items.filter((i) => i.kind === 'plan');
      const planOf = (id: string) => {
        const p = plans.find((x) => x.id === id) as
          { time: string | null; part?: PartOfDay } | undefined;
        return { startTime: p?.time, partOfDay: p?.part };
      };
      const got = dayTimeline(
        plans.map((p) => p.id),
        planOf,
        bookings,
      ).map((e) => (e.kind === 'booking' ? e.entry.id : e.id));
      expect(got).toEqual(c.expected);
    });
  }
});
