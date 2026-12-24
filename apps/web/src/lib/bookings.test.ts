import { describe, expect, it } from 'vitest';
import {
  bookingPrice,
  directions,
  agendaStates,
  bookingRows,
  bookingWhen,
  countdown,
  dayHeading,
  dayShift,
  endsAt,
  duration,
  duringPart,
  isOver,
  fileExt,
  groupByDay,
  groupRowsByDay,
  untilTime,
  localDayTime,
  reminderWhen,
  splitReminders,
  inDays,
} from './bookings';

describe('plans for a part of the day', () => {
  it('says the ones that are on now once, without what the viewer is out of', () => {
    const row = (title: string, partOfDay: 'MORNING' | 'AFTERNOON') => ({
      title,
      activity: { partOfDay },
    });
    const rows = [row('Coffee', 'MORNING'), row('Market', 'AFTERNOON'), row('Walk', 'AFTERNOON')];
    const states = agendaStates(
      rows.map((r) => ({ part: r.activity.partOfDay })),
      '15:00',
    );
    expect(states).toEqual(['done', 'during', 'during']);
    expect(duringPart(rows, states, [])).toEqual({ end: '18:00', plans: rows.slice(1), more: 0 });
    expect(duringPart(rows, states, [false, true, false])?.plans).toEqual([rows[2]]);
    const many = [...rows, row('Swim', 'AFTERNOON')];
    expect(duringPart(many, [...states, 'during'], [])).toMatchObject({ more: 1 });
    expect(duringPart(rows, states, [false, true, true])).toBeNull();
  });

  it('knows a plan saved for earlier today', () => {
    expect(isOver({ partOfDay: 'MORNING' }, '12:00')).toBe(true);
    expect(isOver({ partOfDay: 'EVENING' }, '23:59')).toBe(false);
    expect(isOver({ startTime: '10:00', durationMinutes: 30 }, '10:30')).toBe(true);
    // no length: two hours
    expect(isOver({ startTime: '10:00' }, '11:59')).toBe(false);
    expect(isOver({}, '23:59')).toBe(false);
  });
});

describe('booking formatting', () => {
  it('formats wall-clock strings without time-zone math', () => {
    expect(localDayTime('2027-05-14T06:10')).toBe('Fri, May 14 · 06:10');
    expect(localDayTime('2027-05-14')).toBe('Fri, May 14');
    expect(dayShift('2027-05-19T17:40', '2027-05-20T00:25')).toBe(' +1');
  });
  it('formats durations and countdowns', () => {
    expect(duration('2027-05-14T03:10:00Z', '2027-05-14T09:05:00Z')).toBe('5 h 55 min');
    const now = Date.parse('2027-05-14T01:35:00Z');
    expect(countdown('2027-05-14T03:10:00Z', now)).toBe('in 1 h 35 min');
    expect(countdown('2027-05-20T03:10:00Z', now)).toBe('in 6 days');
    expect(countdown('2027-05-14T01:00:00Z', now)).toBe('passed');
  });
  it('labels files', () => {
    expect(fileExt('TAP e-ticket.pdf', 'application/pdf')).toBe('PDF');
    expect(fileExt('message', 'message/rfc822')).toBe('EML');
    expect(fileExt('message', 'application/vnd.ms-outlook')).toBe('MSG');
  });
});

describe('booking cards', () => {
  const flight = {
    type: 'FLIGHT' as const,
    travellers: 4,
    segments: [{ departLocal: '2027-05-19T17:40', arriveLocal: '2027-05-20T00:25' }],
  };
  it('describes when a booking happens', () => {
    expect(bookingWhen(flight)).toBe('17:40 – 00:25 +1 · 4 passengers');
    const car = { type: 'CAR_RENTAL' as const, travellers: 4, segments: [] };
    expect(
      bookingWhen({ ...car, startLocal: '2026-12-11T10:00', endLocal: '2026-12-13T14:00' }),
    ).toBe('10:00 → return Sun, Dec 13 · 14:00 · 4 people');
    expect(
      bookingWhen({ ...car, startLocal: '2026-12-11T10:00', endLocal: '2026-12-11T18:00' }),
    ).toBe('10:00 – 18:00 · 4 people');
    expect(
      bookingWhen({
        type: 'STAY',
        startLocal: '2027-05-14T14:00',
        endLocal: '2027-05-19T11:00',
        segments: [],
      }),
    ).toBe('Check-in Fri, May 14 · 14:00 → check-out Wed, May 19 · 11:00');
    expect(bookingWhen({ type: 'TRANSPORT', segments: [] })).toBe('Date and time missing');
  });
  it('groups by start day with undated bookings last', () => {
    const groups = groupByDay([
      { type: 'OTHER' as const, segments: [] },
      flight,
      { type: 'EVENT' as const, startLocal: '2027-05-16T20:00', segments: [] },
    ]);
    expect(groups.map((g) => g.date)).toEqual(['2027-05-16', '2027-05-19', null]);
    expect(dayHeading('2027-05-16', '2027-05-14', '2027-05-19')).toBe('Sun, May 16 · Day 3');
    expect(dayHeading('2027-05-21', '2027-05-14', '2027-05-19')).toBe('Fri, May 21');
  });
  it('splits multi-leg bookings into one row per leg, each on its own day', () => {
    const roundTrip = {
      id: 'f1',
      type: 'FLIGHT' as const,
      segments: [
        { departLocal: '2027-05-14T06:10', arriveLocal: '2027-05-14T10:05' },
        { departLocal: '2027-05-19T17:40', arriveLocal: '2027-05-20T00:25' },
      ],
    };
    const show = { id: 's1', type: 'EVENT' as const, startLocal: '2027-05-16T20:00', segments: [] };
    const undated = { id: 'o1', type: 'OTHER' as const, segments: [] };
    const rows = bookingRows([undated, roundTrip, show]);
    expect(rows.map((r) => [r.key, r.legNo, r.legCount, r.end])).toEqual([
      ['f1:0', 1, 2, '2027-05-14T10:05'],
      ['s1', 0, 0, '2027-05-16T20:00'],
      ['f1:1', 2, 2, '2027-05-20T00:25'],
      ['o1', 0, 0, null],
    ]);
    expect(groupRowsByDay(rows).map((g) => [g.date, g.items.length])).toEqual([
      ['2027-05-14', 1],
      ['2027-05-16', 1],
      ['2027-05-19', 1],
      [null, 1],
    ]);
  });
  it('reads a day as done / now / next', () => {
    // A day trip that lasts all day, a timed entry, no time, lunch, and a show that ends at 22:30.
    const rows = [
      { time: '09:00', end: '17:00' },
      { time: '09:30' },
      { time: null },
      { time: '13:00' },
      { time: '20:00', end: '22:30' },
    ];
    // Two at once: the trip goes on while the palace is visited.
    expect(agendaStates(rows, '10:00')).toEqual(['now', 'now', 'untimed', 'next', 'ahead']);
    // With no end of its own, something lasts two hours, whatever starts next.
    expect(agendaStates(rows, '12:00')).toEqual(['now', 'done', 'untimed', 'next', 'ahead']);
    expect(agendaStates(rows, '16:00')).toEqual(['now', 'done', 'untimed', 'done', 'next']);
    expect(agendaStates(rows, '17:00')[0]).toBe('done');
    expect(agendaStates(rows, '22:29').at(-1)).toBe('now');
    expect(agendaStates(rows, '22:30').at(-1)).toBe('done');
    expect(agendaStates([{ time: '23:00' }], '23:59')).toEqual(['now']);
    expect(agendaStates(rows, '08:00')).toEqual(['next', 'ahead', 'untimed', 'ahead', 'ahead']);
    expect(agendaStates(rows, 'past')).toEqual(['done', 'done', 'untimed', 'done', 'done']);
    // Out of the 13:00 lunch: it's still what's on, but next is the evening.
    const out = [false, false, false, true, false];
    expect(agendaStates(rows, '12:00', out)).toEqual(['now', 'done', 'untimed', 'ahead', 'next']);
    expect(agendaStates(rows, '14:45', out)).toEqual(['now', 'done', 'untimed', 'now', 'next']);
    expect(untilTime('10:00', '13:00')).toBe('in 3 h');
    expect(untilTime('12:20', '13:00')).toBe('in 40 min');
  });
  it('knows when a plan, a booking or a leg ends', () => {
    const day = '2027-05-14';
    const at = (time: string, booking: object) =>
      endsAt({ time, booking: { type: 'EVENT', ...booking } }, day);
    expect(endsAt({ time: '13:00', activity: { durationMinutes: 90 } }, day)).toBe('14:30');
    expect(endsAt({ time: '23:00', activity: { durationMinutes: 120 } }, day)).toBe('24:00');
    expect(endsAt({ time: '13:00', activity: { durationMinutes: null } }, day)).toBeNull();
    expect(endsAt({ time: null, activity: { durationMinutes: 90 } }, day)).toBeNull();
    expect(at('20:00', { endLocal: '2027-05-14T22:30' })).toBe('22:30');
    expect(at('20:00', { endLocal: '2027-05-15T00:30' })).toBe('24:00');
    // an end before the start (or with no time) says nothing
    expect(at('20:00', { endLocal: '2027-05-14T19:00' })).toBeNull();
    expect(at('20:00', { endLocal: '2027-05-15' })).toBeNull();
    // a round trip: this leg's arrival, not the way home
    const segments = [
      { departLocal: '2027-05-14T06:10', arriveLocal: '2027-05-14T10:05' },
      { departLocal: '2027-05-19T17:40', arriveLocal: '2027-05-20T00:25' },
    ];
    expect(at('06:10', { type: 'FLIGHT', segments, endLocal: '2027-05-20T00:25' })).toBe('10:05');
    // checking in is not the whole stay
    expect(at('14:00', { type: 'STAY', endLocal: '2027-05-19T11:00' })).toBeNull();
  });
  it('formats prices', () => {
    expect(bookingPrice('1248', 'EUR')).toBe('€1,248.00');
    expect(bookingPrice(null, 'EUR')).toBeNull();
  });
});

describe('directions', () => {
  it('goes to the departure airport for flights and the venue otherwise', () => {
    expect(
      directions({ type: 'FLIGHT' }, { fromCode: 'TLV', fromName: 'Ben Gurion Intl Arpt' }),
    ).toEqual({
      url: 'https://www.google.com/maps/dir/?api=1&destination=Ben%20Gurion%20Intl%20Arpt%20TLV',
      label: 'Directions to TLV',
    });
    expect(directions({ type: 'FLIGHT' }, { fromCode: 'FCO' })!.url).toContain('FCO%20airport');
    expect(
      directions({ type: 'TOUR', location: 'Caffe Example', address: 'Piazza Example 5, Roma' })!
        .url,
    ).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=Caffe%20Example%2C%20Piazza%20Example%205%2C%20Roma',
    );
    expect(directions({ type: 'EVENT' })).toBeNull();
  });
});

describe('reminders on Today', () => {
  // Tue, May 18 2027, 14:10 in Lisbon (UTC+1 in May).
  const now = Date.parse('2027-05-18T13:10:00Z');
  const tz = 'Europe/Lisbon';
  const leave = {
    kind: 'LEAVE_FOR_AIRPORT',
    fireAt: '2027-05-20T13:10:00Z',
    targetAt: '2027-05-20T14:10:00Z',
  };
  const checkIn = {
    kind: 'CHECK_IN_OPENS',
    fireAt: '2027-05-19T15:40:00Z',
    targetAt: '2027-05-20T16:40:00Z',
  };

  it('names the day instead of a long countdown, and the time only when the title lacks it', () => {
    expect(reminderWhen(leave, tz, now)).toBe('Thu, May 20');
    expect(reminderWhen(checkIn, tz, now)).toBe('Tomorrow · 16:40');
    expect(reminderWhen({ ...checkIn, fireAt: '2027-05-18T16:00:00Z' }, tz, now)).toBe(
      'in 2 h 50 min',
    );
    expect(reminderWhen({ ...checkIn, fireAt: '2027-05-18T12:00:00Z' }, tz, now)).toBe('Open now');
    expect(reminderWhen({ ...leave, targetAt: '2027-05-18T22:30:00Z' }, tz, now)).toBe(
      'in 9 h 20 min',
    );
    expect(reminderWhen({ ...leave, targetAt: '2027-05-19T03:00:00Z' }, tz, now)).toBe('Tomorrow');
  });

  it("splits reminders: the board's booking keeps its own, the rest go to the strip and panel", () => {
    const checkOut = {
      kind: 'CHECK_OUT',
      fireAt: '2027-05-20T07:00:00Z',
      targetAt: '2027-05-20T10:00:00Z',
      booking: { id: 's1' },
    };
    const rs = [
      { ...checkIn, booking: { id: 'f1' } },
      checkOut,
      { ...leave, booking: { id: 'f1' } },
    ];
    const split = splitReminders(rs, 'f1');
    // the board already shows Leave by, so only check-in folds into it
    expect(split.board?.kind).toBe('CHECK_IN_OPENS');
    expect(split.others).toEqual([checkOut]);
    // nothing on the board: every reminder is the panel's
    expect(splitReminders(rs, null)).toEqual({ board: undefined, others: rs });
    expect(splitReminders([{ ...leave, booking: { id: 'f1' } }], 'f1')).toEqual({
      board: undefined,
      others: [],
    });
  });

  it('counts whole days to the trip', () => {
    expect(inDays('2027-05-18', '2027-05-18')).toBe('today');
    expect(inDays('2027-05-18', '2027-05-19')).toBe('tomorrow');
    expect(inDays('2027-05-18', '2027-05-30')).toBe('in 12 days');
  });
});
