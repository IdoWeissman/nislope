import { describe, expect, it } from 'vitest';
import type { BookingType } from '../gql/graphql';
import { bookingTimetable, stayingLine } from './bookingTimetable';

const booking = (
  id: string,
  type: BookingType,
  startLocal: string | null,
  endLocal: string | null = null,
  segments: { departLocal: string; arriveLocal?: string | null }[] = [],
  status = 'CONFIRMED',
) => ({ id, type, status, startLocal, endLocal, segments });

// Mid-trip: Tue, Dec 1 at 10:00.
const today = '2026-12-01';
const nowKey = '2026-12-01T10:00';

describe('bookingTimetable', () => {
  const bookings = [
    booking('hotel', 'STAY', '2026-11-29T15:00', '2026-12-04T11:00'),
    booking('flight', 'FLIGHT', null, null, [
      { departLocal: '2026-11-29T06:10', arriveLocal: '2026-11-29T10:05' },
      { departLocal: '2026-12-04T18:00', arriveLocal: '2026-12-04T23:40' },
    ]),
    booking('palace', 'ATTRACTION', '2026-12-01T09:30', '2026-12-01T09:45'),
    booking('fado', 'EVENT', '2026-12-01T20:00'),
    booking('market', 'DINING', '2026-12-01'),
    booking('cancelled', 'TOUR', '2026-12-02T09:00', null, [], 'CANCELLED'),
    booking('undated', 'OTHER', null),
  ];
  const t = bookingTimetable(bookings, today, nowKey);
  const keys = (rows: { key: string }[]) => rows.map((r) => r.key);

  it('pins what is still in effect to Today and folds finished days', () => {
    expect(t.earlier.map((d) => d.date)).toEqual(['2026-11-29']);
    expect(keys(t.earlier[0]!.rows)).toEqual(['flight:0']);
    expect(t.earlierRows).toBe(1);
    expect(t.rest.map((d) => d.date)).toEqual(['2026-12-01', '2026-12-02', '2026-12-04', null]);
    // the stay first, then today's own rows in time order
    expect(keys(t.rest[0]!.rows)).toEqual(['hotel', 'market', 'palace', 'fado']);
    expect(t.isOngoing(t.rest[0]!.rows[0]!)).toBe(true);
  });

  it('marks done rows, and the next one still ahead', () => {
    const byKey = new Map(t.rows.map((r) => [r.key, r]));
    expect(t.isDone(byKey.get('palace')!)).toBe(true);
    expect(t.isDone(byKey.get('fado')!)).toBe(false);
    // a date-only booking today is not done before the day ends
    expect(t.isDone(byKey.get('market')!)).toBe(false);
    expect(t.nextKey).toBe('fado');
  });

  it('skips cancelled bookings when choosing next', () => {
    const later = bookingTimetable(bookings, '2026-12-01', '2026-12-01T21:00');
    expect(later.nextKey).toBe('flight:1');
  });
});

describe('stayingLine', () => {
  it('counts nights for a stay and says until when for anything else', () => {
    const row = { booking: { type: 'STAY' }, start: '2026-11-29T15:00', end: '2026-12-04T11:00' };
    expect(stayingLine(row, today)).toBe('Staying · night 3 of 5 · check-out Fri, Dec 4 · 11:00');
    expect(stayingLine({ ...row, booking: { type: 'TOUR' } }, today)).toBe(
      'In progress · until Fri, Dec 4 · 11:00',
    );
  });
});
